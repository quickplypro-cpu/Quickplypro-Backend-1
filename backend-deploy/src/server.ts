import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { createServer } from 'http';
import { logger } from './utils/logger';
import { initializeWebSocket } from './socket';
import authRoutes from './routes/authRoutes';
import messageRoutes from './routes/messageRoutes';
import accountRoutes from './routes/accountRoutes';
import metaWebhook from './webhooks/metaWebhook';
import telegramWebhook from './webhooks/telegramWebhook';
import websiteWebhook from './webhooks/websiteWebhook';

const app = express();
const PORT = process.env.PORT || 5000;

// Create HTTP server
const server = createServer(app);

// Initialize WebSocket
initializeWebSocket(server);

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
});

app.use('/api/', limiter);

// Serve widget.js
app.use('/widget.js', express.static(path.join(__dirname, '../public/widget.js')));

// Routes
app.use('/auth', authRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/accounts', accountRoutes);

// Webhooks
app.use('/webhook', metaWebhook);
app.use('/webhooks/telegram', telegramWebhook);
app.use('/webhooks/website', websiteWebhook);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
server.listen(PORT, () => {
  logger.info(`QuickPly Pro server running on port ${PORT}`);
  logger.info(`WebSocket server available at ws://localhost:${PORT}/api/socket`);
  logger.info(`Widget available at http://localhost:${PORT}/widget.js`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

export default app;
