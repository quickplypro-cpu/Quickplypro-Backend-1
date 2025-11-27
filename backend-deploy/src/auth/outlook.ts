import { Router, Request, Response } from 'express';
import { ConfidentialClientApplication } from '@azure/msal-node';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';

const router = Router();

const OUTLOOK_CLIENT_ID = process.env.OUTLOOK_CLIENT_ID || '';
const OUTLOOK_CLIENT_SECRET = process.env.OUTLOOK_CLIENT_SECRET || '';
const OUTLOOK_REDIRECT_URI = process.env.OUTLOOK_REDIRECT_URI || 'http://localhost:5000/auth/outlook/callback';

const msalClient = new ConfidentialClientApplication({
  auth: {
    clientId: OUTLOOK_CLIENT_ID,
    clientSecret: OUTLOOK_CLIENT_SECRET,
    authority: 'https://login.microsoftonline.com/common',
  },
});

// Start Outlook OAuth flow
router.post('/start', async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    const authCodeUrlParameters = {
      scopes: ['https://graph.microsoft.com/Mail.Read', 'https://graph.microsoft.com/Mail.Send', 'https://graph.microsoft.com/User.Read'],
      redirectUri: OUTLOOK_REDIRECT_URI,
      state: userId,
    };

    const authUrl = await msalClient.getAuthCodeUrl(authCodeUrlParameters);

    logger.info('Outlook OAuth flow started', { userId });

    res.json({ authUrl });
  } catch (error) {
    logger.error('Error starting Outlook OAuth', error);
    res.status(500).json({ error: 'Failed to start OAuth flow' });
  }
});

// Handle Outlook OAuth callback
router.get('/callback', async (req: Request, res: Response) => {
  try {
    const { code, state: userId } = req.query;

    if (!code || !userId) {
      return res.status(400).json({ error: 'Invalid callback parameters' });
    }

    const tokenRequest = {
      code: code as string,
      scopes: ['https://graph.microsoft.com/Mail.Read', 'https://graph.microsoft.com/Mail.Send'],
      redirectUri: OUTLOOK_REDIRECT_URI,
    };

    const response = await msalClient.acquireTokenByCode(tokenRequest);

    if (!response) {
      throw new Error('Failed to acquire token');
    }

    logger.info('Outlook OAuth successful', {
      userId,
      account: response.account?.username,
    });

    // Store the connection
    await prisma.connectedAccount.create({
      data: {
        userId: userId as string,
        platform: 'outlook',
        accessToken: response.accessToken,
        refreshToken: response.refreshToken || '',
        expiresAt: response.expiresOn ? new Date(response.expiresOn) : null,
        details: {
          email: response.account?.username,
        },
      },
    });

    res.redirect(`/connections?status=success&platform=outlook`);
  } catch (error) {
    logger.error('Error in Outlook OAuth callback', error);
    res.redirect(`/connections?status=error&platform=outlook`);
  }
});

export default router;
