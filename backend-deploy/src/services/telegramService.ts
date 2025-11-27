import TelegramBot from 'node-telegram-bot-api';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';

export async function sendTelegramMessage(userId: string, chatId: string, message: string) {
  try {
    const account = await prisma.connectedAccount.findFirst({
      where: { userId, platform: 'telegram' },
    });

    if (!account || !account.accessToken) {
      throw new Error('Telegram account not connected');
    }

    const bot = new TelegramBot(account.accessToken);
    const response = await bot.sendMessage(chatId, message);

    logger.info('Telegram message sent', { chatId, messageId: response.message_id });
    return response;
  } catch (error) {
    logger.error('Error sending Telegram message', error);
    throw error;
  }
}
