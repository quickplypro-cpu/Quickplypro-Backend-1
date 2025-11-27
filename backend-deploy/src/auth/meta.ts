import { Router, Request, Response } from 'express';
import axios from 'axios';
import { storage } from '../../server/storage';
import { logger } from '../utils/logger';
import { isAuthenticated, type AuthenticatedRequest } from '../../server/auth';

const router = Router();

const META_APP_ID = process.env.META_APP_ID || '';
const META_APP_SECRET = process.env.META_APP_SECRET || '';
const META_REDIRECT_URI = process.env.META_REDIRECT_URI || 'http://localhost:5000/api/auth/meta/callback';

// Start Meta OAuth flow (requires authentication)
router.post('/start', isAuthenticated, async (req: Request, res: Response) => {
  try {
    // Get authenticated user ID from session instead of request body
    const userId = (req as AuthenticatedRequest).session.userId!;

    // Meta OAuth URL with required permissions
    const scopes = [
      'pages_messaging',
      'pages_manage_metadata',
      'instagram_basic',
      'instagram_manage_messages',
      'whatsapp_business_messaging',
      'whatsapp_business_management',
    ].join(',');

    const authUrl = `https://www.facebook.com/v18.0/dialog/oauth?client_id=${META_APP_ID}&redirect_uri=${encodeURIComponent(META_REDIRECT_URI)}&scope=${scopes}&state=${userId}`;

    logger.info('Meta OAuth flow started', { userId });

    res.json({ authUrl });
  } catch (error) {
    logger.error('Error starting Meta OAuth', error);
    res.status(500).json({ error: 'Failed to start OAuth flow' });
  }
});

// Handle Meta OAuth callback
router.get('/callback', async (req: Request, res: Response) => {
  try {
    const { code, state: userId } = req.query;

    if (!code || !userId) {
      return res.status(400).json({ error: 'Invalid callback parameters' });
    }

    // Exchange code for access token
    const tokenResponse = await axios.get(
      `https://graph.facebook.com/v18.0/oauth/access_token`,
      {
        params: {
          client_id: META_APP_ID,
          client_secret: META_APP_SECRET,
          redirect_uri: META_REDIRECT_URI,
          code,
        },
      }
    );

    const { access_token } = tokenResponse.data;

    // Get long-lived token
    const longLivedTokenResponse = await axios.get(
      `https://graph.facebook.com/v18.0/oauth/access_token`,
      {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: META_APP_ID,
          client_secret: META_APP_SECRET,
          fb_exchange_token: access_token,
        },
      }
    );

    const longLivedToken = longLivedTokenResponse.data.access_token;

    // Fetch user's pages
    const pagesResponse = await axios.get(
      `https://graph.facebook.com/v18.0/me/accounts`,
      {
        params: { access_token: longLivedToken },
      }
    );

    // Fetch Instagram accounts
    const igAccounts: any[] = [];
    for (const page of pagesResponse.data.data) {
      try {
        const igResponse = await axios.get(
          `https://graph.facebook.com/v18.0/${page.id}`,
          {
            params: {
              fields: 'instagram_business_account',
              access_token: page.access_token,
            },
          }
        );
        if (igResponse.data.instagram_business_account) {
          igAccounts.push({
            id: igResponse.data.instagram_business_account.id,
            pageId: page.id,
            pageAccessToken: page.access_token,
          });
        }
      } catch (err) {
        // Page doesn't have IG account
      }
    }

    // Fetch WhatsApp Business accounts
    const wabaResponse = await axios.get(
      `https://graph.facebook.com/v18.0/me/businesses`,
      {
        params: {
          access_token: longLivedToken,
          fields: 'owned_whatsapp_business_accounts',
        },
      }
    );

    logger.info('Meta OAuth successful', {
      userId,
      pagesCount: pagesResponse.data.data.length,
      igAccountsCount: igAccounts.length,
    });

    // Store the connection details
    // User will select specific pages/accounts to connect in the next step
    const details = {
      pages: pagesResponse.data.data,
      instagramAccounts: igAccounts,
      whatsappAccounts: wabaResponse.data.data?.[0]?.owned_whatsapp_business_accounts?.data || [],
    };

    await storage.createConnectedAccount({
      userId: userId as string,
      platform: 'meta',
      accessToken: longLivedToken,
      details,
    });

    // Redirect to frontend with success
    res.redirect(`/connections?status=success&platform=meta`);
  } catch (error) {
    logger.error('Error in Meta OAuth callback', error);
    res.redirect(`/connections?status=error&platform=meta`);
  }
});

export default router;
