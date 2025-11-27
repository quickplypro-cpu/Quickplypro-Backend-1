import axios from 'axios';
import { logger } from '../utils/logger';
import { ConnectedAccount } from '../../shared/schema';

const META_API_VERSION = 'v18.0';
const GRAPH_API_URL = `https://graph.facebook.com/${META_API_VERSION}`;

export async function sendFacebookMessage(
  recipientId: string,
  message: string,
  account: ConnectedAccount
): Promise<boolean> {
  try {
    const pageAccessToken = account.details?.pageAccessToken;
    const pageId = account.details?.pageId;
    
    if (!pageAccessToken || !pageId) {
      logger.error('Missing Facebook credentials', { accountId: account.id });
      return false;
    }

    const response = await axios.post(
      `${GRAPH_API_URL}/${pageId}/messages`,
      {
        recipient: { id: recipientId },
        message: { text: message },
        messaging_type: 'RESPONSE',
      },
      {
        headers: {
          'Authorization': `Bearer ${pageAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info('Facebook message sent successfully', { recipientId });
    return true;
  } catch (error: any) {
    const errorCode = error.response?.data?.error?.code;
    const errorMessage = error.response?.data?.error?.message;
    logger.error('Error sending Facebook message', {
      errorCode,
      errorMessage,
      accountId: account.id,
    });
    return false;
  }
}

export async function sendInstagramMessage(
  recipientId: string,
  message: string,
  account: ConnectedAccount
): Promise<boolean> {
  try {
    const pageAccessToken = account.details?.pageAccessToken;
    const instagramId = account.details?.instagramId;

    if (!pageAccessToken || !instagramId) {
      logger.error('Missing Instagram credentials', { accountId: account.id });
      return false;
    }

    const response = await axios.post(
      `${GRAPH_API_URL}/${instagramId}/messages`,
      {
        recipient: { id: recipientId },
        message: { text: message },
      },
      {
        headers: {
          'Authorization': `Bearer ${pageAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info('Instagram message sent successfully');
    return true;
  } catch (error: any) {
    const errorCode = error.response?.data?.error?.code;
    const errorMessage = error.response?.data?.error?.message;
    logger.error('Error sending Instagram message', {
      errorCode,
      errorMessage,
      accountId: account.id,
    });
    return false;
  }
}

export async function sendWhatsAppMessage(
  recipientPhoneNumber: string,
  message: string,
  account: ConnectedAccount
): Promise<boolean> {
  try {
    const phoneNumberId = account.details?.phoneNumberId;
    const whatsappToken = account.details?.whatsappBusinessToken || account.accessToken;

    if (!phoneNumberId || !whatsappToken) {
      logger.error('Missing WhatsApp credentials', { accountId: account.id });
      return false;
    }

    const response = await axios.post(
      `${GRAPH_API_URL}/${phoneNumberId}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientPhoneNumber,
        type: 'text',
        text: { body: message },
      },
      {
        headers: {
          Authorization: `Bearer ${whatsappToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info('WhatsApp message sent successfully');
    return true;
  } catch (error: any) {
    const errorCode = error.response?.data?.error?.code;
    const errorMessage = error.response?.data?.error?.message;
    logger.error('Error sending WhatsApp message', {
      errorCode,
      errorMessage,
      accountId: account.id,
    });
    return false;
  }
}
