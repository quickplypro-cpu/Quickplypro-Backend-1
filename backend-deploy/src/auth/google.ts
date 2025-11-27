import { Router, Request, Response } from 'express';
import { google } from 'googleapis';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';

const router = Router();

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/auth/google/callback';

const oauth2Client = new google.auth.OAuth2(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI
);

// Start Google OAuth flow
router.post('/start', async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    const scopes = [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/userinfo.email',
    ];

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      state: userId,
      prompt: 'consent',
    });

    logger.info('Google OAuth flow started', { userId });

    res.json({ authUrl });
  } catch (error) {
    logger.error('Error starting Google OAuth', error);
    res.status(500).json({ error: 'Failed to start OAuth flow' });
  }
});

// Handle Google OAuth callback
router.get('/callback', async (req: Request, res: Response) => {
  try {
    const { code, state: userId } = req.query;

    if (!code || !userId) {
      return res.status(400).json({ error: 'Invalid callback parameters' });
    }

    // Exchange code for tokens
    const { tokens } = await oauth2Client.getToken(code as string);
    oauth2Client.setCredentials(tokens);

    // Get user email
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const userInfo = await oauth2.userinfo.get();

    logger.info('Google OAuth successful', {
      userId,
      email: userInfo.data.email,
    });

    // Store the connection
    await prisma.connectedAccount.create({
      data: {
        userId: userId as string,
        platform: 'gmail',
        accessToken: tokens.access_token || '',
        refreshToken: tokens.refresh_token || '',
        expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        details: {
          email: userInfo.data.email,
        },
      },
    });

    res.redirect(`/connections?status=success&platform=gmail`);
  } catch (error) {
    logger.error('Error in Google OAuth callback', error);
    res.redirect(`/connections?status=error&platform=gmail`);
  }
});

export default router;
