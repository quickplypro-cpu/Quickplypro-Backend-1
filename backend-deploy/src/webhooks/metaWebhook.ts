
import { Router, Request, Response } from 'express';
import { storage } from '../../server/storage';
import { logger } from '../utils/logger';
import { normalizeMetaMessage } from '../services/metaService';
import { broadcastMessage } from '../socket';
import { generateAIReply, shouldAutoReply } from '../services/aiResponder';
import { db } from '../../server/db';
import { connectedAccounts } from '../../shared/schema';
import { sendFacebookMessage, sendInstagramMessage, sendWhatsAppMessage } from '../services/metaMessaging';

const router = Router();

const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN || 'quickply_meta_123';

// Helper to get all connected accounts (temporary until we optimize storage)
async function getAllConnectedAccounts() {
  return await db.select().from(connectedAccounts);
}

// Verify webhook (GET request from Meta)
router.get('/', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  logger.info('Webhook verification attempt', { mode, token, challenge });

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    logger.info('Meta webhook verified successfully');
    res.status(200).send(challenge);
  } else {
    logger.warn('Webhook verification failed', { providedToken: token });
    res.sendStatus(403);
  }
});

// Handle incoming messages (POST request from Meta)
router.post('/', async (req: Request, res: Response) => {
  try {
    logger.info('Incoming WhatsApp webhook', { body: JSON.stringify(req.body, null, 2) });
    
    const { object, entry } = req.body;

    if (object !== 'page' && object !== 'instagram' && object !== 'whatsapp_business_account') {
      return res.sendStatus(404);
    }

    logger.debug('Meta webhook received', { object, entryCount: entry?.length });

    for (const item of entry || []) {
      // Handle different messaging types
      if (item.messaging) {
        // Facebook Messenger
        for (const event of item.messaging) {
          await handleFacebookMessage(event, item.id);
        }
      } else if (item.changes) {
        // Instagram or WhatsApp
        for (const change of item.changes) {
          if (change.field === 'messages') {
            if (change.value.messages) {
              // WhatsApp
              await handleWhatsAppMessage(change.value);
            } else if (change.value.entry) {
              // Instagram
              await handleInstagramMessage(change.value);
            }
          }
        }
      }
    }

    res.sendStatus(200);
  } catch (error) {
    logger.error('Error processing Meta webhook', error);
    res.sendStatus(500);
  }
});

async function handleFacebookMessage(event: any, pageId: string) {
  try {
    if (!event.message) return;

    // Find the connected account for this Facebook page by querying all accounts
    // TODO: Optimize this by adding a storage method to query by platform details
    const allAccounts = await getAllConnectedAccounts();
    const account = allAccounts.find((acc: any) => 
      acc.platform === 'meta_facebook' && 
      acc.details?.pageId === pageId
    );

    if (!account) {
      logger.warn('No connected account found for Facebook page', { pageId });
      return;
    }

    const message = normalizeMetaMessage({
      platform: 'facebook',
      senderId: event.sender.id,
      messageData: event.message,
      timestamp: event.timestamp,
    });

    // Save to database using unified messages
    const savedMessage = await storage.createUnifiedMessage({
      userId: account.userId,
      channel: 'facebook',
      externalId: event.message.mid,
      senderId: event.sender.id,
      content: message.content,
      contentType: message.type,
      direction: 'incoming',
      timestamp: new Date(event.timestamp),
      rawPayload: event,
    });

    // Broadcast to connected clients
    broadcastMessage(account.userId, savedMessage);

    // Check if auto-reply is enabled
    if (await shouldAutoReply(account.userId, savedMessage.conversationId || undefined)) {
      const aiReply = await generateAIReply(savedMessage, { tone: 'professional' });
      
      // Save AI reply to database with same conversationId as incoming message
      const aiMessage = await storage.createUnifiedMessage({
        userId: account.userId,
        channel: 'facebook',
        externalId: `ai-${Date.now()}`,
        senderId: account.details?.pageId || 'system',
        content: aiReply.response,
        contentType: 'text',
        direction: 'outgoing',
        timestamp: new Date(),
        conversationId: savedMessage.conversationId, // Use same conversation
        metadata: {
          isAIGenerated: true,
          confidence: aiReply.confidence,
          needsHumanReview: aiReply.needsHumanReview,
        },
      });
      
      // Broadcast AI reply to user
      broadcastMessage(account.userId, aiMessage);
      
      // Send reply back via Facebook API
      const sent = await sendFacebookMessage(event.sender.id, aiReply.response, account);
      if (!sent) {
        logger.warn('Failed to send Facebook reply via API', { accountId: account.id });
      }
    }

    logger.info('Facebook message processed', { messageId: savedMessage.id });
  } catch (error) {
    logger.error('Error handling Facebook message', error);
  }
}

async function handleInstagramMessage(data: any) {
  try {
    const messaging = data.entry?.[0]?.messaging?.[0];
    if (!messaging?.message) return;

    const instagramId = data.entry[0].id;

    // Find the connected account for this Instagram account
    const allAccounts = await getAllConnectedAccounts();
    const account = allAccounts.find((acc: any) => 
      acc.platform === 'meta_instagram' && 
      acc.details?.instagramId === instagramId
    );

    if (!account) {
      logger.warn('No connected account found for Instagram', { instagramId });
      return;
    }

    const normalizedMessage = normalizeMetaMessage({
      platform: 'instagram',
      senderId: messaging.sender.id,
      messageData: messaging.message,
      timestamp: messaging.timestamp,
    });

    // Save to database using unified messages
    const savedMessage = await storage.createUnifiedMessage({
      userId: account.userId,
      channel: 'instagram',
      externalId: messaging.message.mid,
      senderId: messaging.sender.id,
      content: normalizedMessage.content,
      contentType: normalizedMessage.type,
      direction: 'incoming',
      timestamp: new Date(messaging.timestamp),
      rawPayload: messaging,
    });

    // Broadcast to connected clients
    broadcastMessage(account.userId, savedMessage);

    // Check if auto-reply is enabled
    if (await shouldAutoReply(account.userId, savedMessage.conversationId || undefined)) {
      const aiReply = await generateAIReply(savedMessage, { tone: 'professional' });
      
      // Save AI reply to database with same conversationId as incoming message
      const aiMessage = await storage.createUnifiedMessage({
        userId: account.userId,
        channel: 'instagram',
        externalId: `ai-${Date.now()}`,
        senderId: account.details?.instagramId || 'system',
        content: aiReply.response,
        contentType: 'text',
        direction: 'outgoing',
        timestamp: new Date(),
        conversationId: savedMessage.conversationId, // Use same conversation
        metadata: {
          isAIGenerated: true,
          confidence: aiReply.confidence,
          needsHumanReview: aiReply.needsHumanReview,
        },
      });
      
      // Broadcast AI reply to user
      broadcastMessage(account.userId, aiMessage);
      
      // Send reply back via Instagram Graph API
      const sent = await sendInstagramMessage(messaging.sender.id, aiReply.response, account);
      if (!sent) {
        logger.warn('Failed to send Instagram reply via API', { accountId: account.id });
      }
    }

    logger.info('Instagram message processed', { messageId: savedMessage.id });
  } catch (error) {
    logger.error('Error handling Instagram message', error);
  }
}

async function handleWhatsAppMessage(data: any) {
  try {
    const message = data.messages?.[0];
    if (!message) return;

    const phoneNumberId = data.metadata.phone_number_id;

    // Find the connected account for this WhatsApp number by querying all accounts
    // TODO: Optimize this by adding a storage method to query by platform details
    const allAccounts = await getAllConnectedAccounts();
    const account = allAccounts.find((acc: any) => 
      acc.platform === 'meta_whatsapp' && 
      acc.details?.phoneNumberId === phoneNumberId
    );

    if (!account) {
      logger.warn('No connected account found for WhatsApp', { phoneNumberId });
      return;
    }

    const normalizedMessage = normalizeMetaMessage({
      platform: 'whatsapp',
      senderId: message.from,
      messageData: message,
      timestamp: message.timestamp,
    });

    // Save to database using unified messages
    const savedMessage = await storage.createUnifiedMessage({
      userId: account.userId,
      channel: 'whatsapp',
      externalId: message.id,
      senderId: message.from,
      content: normalizedMessage.content,
      contentType: normalizedMessage.type,
      direction: 'incoming',
      timestamp: new Date(parseInt(message.timestamp) * 1000),
      rawPayload: message,
    });

    // Broadcast to connected clients
    broadcastMessage(account.userId, savedMessage);

    // Check if auto-reply is enabled
    if (await shouldAutoReply(account.userId, savedMessage.conversationId || undefined)) {
      const aiReply = await generateAIReply(savedMessage, { tone: 'professional' });
      
      // Save AI reply to database with same conversationId as incoming message
      const aiMessage = await storage.createUnifiedMessage({
        userId: account.userId,
        channel: 'whatsapp',
        externalId: `ai-${Date.now()}`,
        senderId: account.details?.phoneNumberId || 'system',
        content: aiReply.response,
        contentType: 'text',
        direction: 'outgoing',
        timestamp: new Date(),
        conversationId: savedMessage.conversationId, // Use same conversation
        metadata: {
          isAIGenerated: true,
          confidence: aiReply.confidence,
          needsHumanReview: aiReply.needsHumanReview,
        },
      });
      
      // Broadcast AI reply to user
      broadcastMessage(account.userId, aiMessage);
      
      // Send reply back via WhatsApp Cloud API
      const sent = await sendWhatsAppMessage(message.from, aiReply.response, account);
      if (!sent) {
        logger.warn('Failed to send WhatsApp reply via API', { accountId: account.id });
      }
    }

    logger.info('WhatsApp message processed', { messageId: savedMessage.id });
  } catch (error) {
    logger.error('Error handling WhatsApp message', error);
  }
}

export default router;
