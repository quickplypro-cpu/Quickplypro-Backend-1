import { broadcastToSession } from '../socket';
import { logger } from '../utils/logger';

export async function sendWebsiteMessage(sessionId: string, message: string) {
  try {
    // Send message to website widget via WebSocket
    broadcastToSession(sessionId, {
      type: 'message',
      content: message,
      timestamp: Date.now(),
    });

    logger.info('Website message sent', { sessionId });
  } catch (error) {
    logger.error('Error sending website message', error);
    throw error;
  }
}
