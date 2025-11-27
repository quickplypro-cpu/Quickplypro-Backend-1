import { Router, Request, Response } from 'express';
import { storage } from '../../server/storage';
import { logger } from '../utils/logger';
import { sendWhatsAppMessage, sendFacebookMessage, sendInstagramMessage } from '../services/metaService';
import { sendGmailMessage, sendOutlookMessage } from '../services/emailService';
import { sendTelegramMessage } from '../services/telegramService';
import { sendWebsiteMessage } from '../services/websiteService';
import { isAuthenticated, type AuthenticatedRequest } from '../../server/auth';

const router = Router();

// Apply authentication middleware to all routes
router.use(isAuthenticated);

// Get unified messages for a user
router.get('/', async (req: Request, res: Response) => {
  try {
    // Get authenticated user ID from session
    const userId = (req as AuthenticatedRequest).session.userId!;
    const { channel, limit = 50 } = req.query;

    let messages;
    if (channel) {
      messages = await storage.getUnifiedMessagesByChannel(userId, channel as string);
    } else {
      messages = await storage.getUnifiedMessages(userId, parseInt(limit as string));
    }

    res.json(messages);
  } catch (error) {
    logger.error('Error fetching messages', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Send a message
router.post('/send', async (req: Request, res: Response) => {
  try {
    // Get authenticated user ID from session instead of request body
    const userId = (req as AuthenticatedRequest).session.userId!;
    const { channel, recipientId, content, conversationId } = req.body;

    if (!channel || !recipientId || !content) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    logger.info('Sending message', { userId, channel, recipientId, conversationId });

    let result;

    switch (channel) {
      case 'whatsapp': {
        const account = await storage.getConnectedAccountByPlatform(userId, 'meta_whatsapp');
        if (!account) throw new Error('WhatsApp account not connected');
        
        const phoneNumberId = (account.details as any).phoneNumberId;
        result = await sendWhatsAppMessage(phoneNumberId, recipientId, content, account.accessToken || '');
        break;
      }

      case 'facebook': {
        const account = await storage.getConnectedAccountByPlatform(userId, 'meta_facebook');
        if (!account) throw new Error('Facebook account not connected');
        
        const pageAccessToken = (account.details as any).pageAccessToken;
        result = await sendFacebookMessage(pageAccessToken, recipientId, content);
        break;
      }

      case 'instagram': {
        const account = await storage.getConnectedAccountByPlatform(userId, 'meta_instagram');
        if (!account) throw new Error('Instagram account not connected');
        
        const pageAccessToken = (account.details as any).pageAccessToken;
        result = await sendInstagramMessage(pageAccessToken, recipientId, content);
        break;
      }

      case 'email': {
        const [subject, ...bodyParts] = content.split('\n\n');
        const body = bodyParts.join('\n\n');
        
        // Try Gmail first, then Outlook
        const gmailAccount = await storage.getConnectedAccountByPlatform(userId, 'gmail');
        
        if (gmailAccount) {
          result = await sendGmailMessage(userId, recipientId, subject, body);
        } else {
          result = await sendOutlookMessage(userId, recipientId, subject, body);
        }
        break;
      }

      case 'telegram': {
        result = await sendTelegramMessage(userId, recipientId, content);
        break;
      }

      case 'website': {
        await sendWebsiteMessage(recipientId, content);
        result = { success: true };
        break;
      }

      default:
        throw new Error(`Unsupported channel: ${channel}`);
    }

    // Save the outgoing message to unified inbox
    // Use provided conversationId to keep message in same thread
    const savedMessage = await storage.createUnifiedMessage({
      userId,
      channel: channel as any,
      senderId: userId,
      content,
      contentType: 'text',
      direction: 'outgoing',
      timestamp: new Date(),
      conversationId, // Pass conversationId to stay in same thread
    });

    logger.info('Message sent successfully', { messageId: savedMessage.id, channel });

    res.json({ success: true, message: savedMessage, platformResponse: result });
  } catch (error) {
    logger.error('Error sending message', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

export default router;
