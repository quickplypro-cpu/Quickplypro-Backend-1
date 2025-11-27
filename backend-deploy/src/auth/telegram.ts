import { Router, Request, Response } from 'express';
import TelegramBot from 'node-telegram-bot-api';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';

const router = Router();

// Connect Telegram bot
router.post('/connect', async (req: Request, res: Response) => {
  try {
    const { userId, botToken } = req.body;

    if (!userId || !botToken) {
      return res.status(400).json({ error: 'User ID and bot token are required' });
    }

    // Validate the bot token
    const bot = new TelegramBot(botToken);
    const botInfo = await bot.getMe();

    logger.info('Telegram bot validated', {
      userId,
      botUsername: botInfo.username,
    });

    // Set webhook
    const webhookUrl = `${process.env.APP_URL || 'http://localhost:5000'}/webhooks/telegram`;
    await bot.setWebHook(`${webhookUrl}?userId=${userId}`);

    // Store the connection
    await prisma.connectedAccount.create({
      data: {
        userId,
        platform: 'telegram',
        accessToken: botToken,
        details: {
          botUsername: botInfo.username,
          botId: botInfo.id,
        },
      },
    });

    logger.info('Telegram bot connected successfully', { userId, botUsername: botInfo.username });

    res.json({
      success: true,
      botInfo: {
        username: botInfo.username,
        firstName: botInfo.first_name,
      },
    });
  } catch (error) {
    logger.error('Error connecting Telegram bot', error);
    res.status(500).json({ error: 'Failed to connect Telegram bot' });
  }
});

export default router;
