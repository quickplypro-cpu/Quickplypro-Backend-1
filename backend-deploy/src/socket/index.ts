import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { Server as HttpServer } from 'http';
import { logger } from '../utils/logger';
import { verifyToken } from '../utils/jwt';

const clients: Map<string, Set<WebSocket>> = new Map(); // userId -> Set of WebSocket connections
const sessionClients: Map<string, WebSocket> = new Map(); // sessionId -> WebSocket (for website widget)

export function initializeWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({ server, path: '/api/socket' });

  wss.on('connection', (ws: WebSocket, req) => {
    logger.info('WebSocket connection established');

    // Extract authentication from query params or headers
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    const sessionId = url.searchParams.get('sessionId'); // For website widget

    let userId: string | null = null;

    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        userId = payload.userId;
        
        // Add to clients map
        if (!clients.has(userId)) {
          clients.set(userId, new Set());
        }
        clients.get(userId)!.add(ws);
        
        logger.info('User connected via WebSocket', { userId });
      } else {
        logger.warn('Invalid WebSocket token');
        ws.close(1008, 'Invalid token');
        return;
      }
    } else if (sessionId) {
      // Website widget connection
      sessionClients.set(sessionId, ws);
      logger.info('Website widget connected', { sessionId });
    } else {
      logger.warn('WebSocket connection without authentication');
      ws.close(1008, 'Authentication required');
      return;
    }

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        logger.debug('WebSocket message received', { message });
        
        // Handle ping/pong
        if (message.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch (error) {
        logger.error('Error processing WebSocket message', error);
      }
    });

    ws.on('close', () => {
      if (userId) {
        const userClients = clients.get(userId);
        if (userClients) {
          userClients.delete(ws);
          if (userClients.size === 0) {
            clients.delete(userId);
          }
        }
        logger.info('User disconnected from WebSocket', { userId });
      } else if (sessionId) {
        sessionClients.delete(sessionId);
        logger.info('Website widget disconnected', { sessionId });
      }
    });

    ws.on('error', (error) => {
      logger.error('WebSocket error', error);
    });
  });

  logger.info('WebSocket server initialized');
}

// Broadcast message to all connections of a user
export function broadcastMessage(userId: string, message: any) {
  const userClients = clients.get(userId);
  if (userClients) {
    const data = JSON.stringify({
      type: 'new_message',
      message,
    });

    userClients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });

    logger.debug('Message broadcasted to user', { userId, clientCount: userClients.size });
  }
}

// Send message to a specific website session
export function broadcastToSession(sessionId: string, data: any) {
  const client = sessionClients.get(sessionId);
  if (client && client.readyState === WebSocket.OPEN) {
    client.send(JSON.stringify(data));
    logger.debug('Message sent to session', { sessionId });
  }
}
