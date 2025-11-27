import { Router, Request, Response } from 'express';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';
import { broadcastMessage } from '../socket';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const { userId } = req.query;
    const update = req.body;

    if (!userId) {
      return res.sendStatus(400);
    }

    logger.debug('Telegram webhook received', { userId, update });

    // Handle message
    if (update.message) {
      const message = update.message;

      // Find the connected account
      const account = await prisma.connectedAccount.findFirst({
        where: {
          userId: userId as string,
          platform: 'telegram',
        },
      });

      if (!account) {
        logger.warn('No connected Telegram account found', { userId });
        return res.sendStatus(404);
      }

      // Determine message type and content
      let content = '';
      let messageType = 'text';

      if (message.text) {
        content = message.text;
        messageType = 'text';
      } else if (message.photo) {
        content = '[Photo]';
        messageType = 'image';
      } else if (message.video) {
        content = '[Video]';
        messageType = 'video';
      } else if (message.document) {
        content = '[Document]';
        messageType = 'file';
      }

      // Save to database
      const savedMessage = await prisma.message.create({
        data: {
          userId: userId as string,
          channel: 'telegram',
          externalId: message.message_id.toString(),
          senderId: message.from.id.toString(),
          senderName: message.from.first_name + (message.from.last_name ? ` ${message.from.last_name}` : ''),
          content,
          messageType,
          direction: 'incoming',
          rawPayload: message,
        },
      });

      // Broadcast to connected clients
      broadcastMessage(userId as string, savedMessage);

      logger.info('Telegram message processed', { messageId: savedMessage.id });
    }

    res.sendStatus(200);
  } catch (error) {
    logger.error('Error processing Telegram webhook', error);
    res.sendStatus(500);
  }
});

export default router;
