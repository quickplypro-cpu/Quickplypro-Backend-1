import { Router, Request, Response } from 'express';
import { storage } from '../../server/storage';
import { logger } from '../utils/logger';
import { broadcastMessage } from '../socket';
import { generateAIReply, shouldAutoReply } from '../services/aiResponder';
import { sendWebsiteMessage } from '../services/websiteService';
import { verifyToken } from '../utils/jwt';

const router = Router();

// Handle website widget messages
router.post('/', async (req: Request, res: Response) => {
  try {
    const { widgetToken, sessionId, message, visitorName } = req.body;

    if (!widgetToken || !sessionId || !message) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Verify widget token to prevent spoofing
    const payload = verifyToken(widgetToken);
    if (!payload || !payload.userId) {
      logger.warn('Invalid widget token', { sessionId });
      return res.status(401).json({ error: 'Invalid widget token' });
    }

    const userId = payload.userId;

    // Ensure visitor exists
    let visitor = await storage.getWebsiteVisitor(sessionId);

    if (!visitor) {
      visitor = await storage.createWebsiteVisitor({
        userId,
        sessionId,
        metadata: { visitorName },
      });
    }

    // Save incoming message to unified inbox
    const savedMessage = await storage.createUnifiedMessage({
      userId,
      channel: 'website',
      senderId: sessionId,
      senderName: visitorName || 'Website Visitor',
      content: message,
      contentType: 'text',
      direction: 'incoming',
      timestamp: new Date(),
    });

    // Broadcast to owner's connected clients
    broadcastMessage(userId, savedMessage);

    // Check if auto-reply is enabled
    if (await shouldAutoReply(userId)) {
      const aiReply = await generateAIReply(savedMessage, { tone: 'professional' });
      
      // Send AI reply back to visitor
      await sendWebsiteMessage(sessionId, aiReply.response);
      
      // Save outgoing AI reply
      const aiMessage = await storage.createUnifiedMessage({
        userId,
        channel: 'website',
        senderId: 'ai',
        content: aiReply.response,
        contentType: 'text',
        direction: 'outgoing',
        timestamp: new Date(),
        conversationId: savedMessage.conversationId,
        metadata: {
          isAIGenerated: true,
          confidence: aiReply.confidence,
          needsHumanReview: aiReply.needsHumanReview,
        },
      });
      
      // Broadcast AI reply to owner
      broadcastMessage(userId, aiMessage);
    }

    logger.info('Website message processed', { messageId: savedMessage.id, sessionId });

    res.json({ success: true, messageId: savedMessage.id });
  } catch (error) {
    logger.error('Error processing website message', error);
    res.status(500).json({ error: 'Failed to process message' });
  }
});

export default router;
