import axios from 'axios';
import { logger } from '../utils/logger';

export interface MetaMessageData {
  platform: 'facebook' | 'instagram' | 'whatsapp';
  senderId: string;
  messageData: any;
  timestamp?: number;
}

export function normalizeMetaMessage(data: MetaMessageData) {
  let content = '';
  let type = 'text';

  if (data.platform === 'whatsapp') {
    if (data.messageData.text) {
      content = data.messageData.text.body;
      type = 'text';
    } else if (data.messageData.image) {
      content = '[Image]';
      type = 'image';
    } else if (data.messageData.video) {
      content = '[Video]';
      type = 'video';
    } else if (data.messageData.audio) {
      content = '[Audio]';
      type = 'audio';
    } else if (data.messageData.document) {
      content = '[Document]';
      type = 'file';
    }
  } else if (data.platform === 'facebook') {
    if (data.messageData.text) {
      content = data.messageData.text;
      type = 'text';
    } else if (data.messageData.attachments) {
      const attachment = data.messageData.attachments[0];
      if (attachment.type === 'image') {
        content = '[Image]';
        type = 'image';
      } else if (attachment.type === 'video') {
        content = '[Video]';
        type = 'video';
      } else if (attachment.type === 'audio') {
        content = '[Audio]';
        type = 'audio';
      } else if (attachment.type === 'file') {
        content = '[File]';
        type = 'file';
      }
    }
  } else if (data.platform === 'instagram') {
    if (data.messageData.text) {
      content = data.messageData.text;
      type = 'text';
    }
  }

  return { content, type };
}

export async function sendWhatsAppMessage(
  phoneNumberId: string,
  to: string,
  message: string,
  accessToken: string
) {
  try {
    const response = await axios.post(
      `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
      {
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: message },
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info('WhatsApp message sent', { to, messageId: response.data.messages[0].id });
    return response.data;
  } catch (error) {
    logger.error('Error sending WhatsApp message', error);
    throw error;
  }
}

export async function sendFacebookMessage(
  pageAccessToken: string,
  recipientId: string,
  message: string
) {
  try {
    const response = await axios.post(
      `https://graph.facebook.com/v18.0/me/messages`,
      {
        recipient: { id: recipientId },
        message: { text: message },
      },
      {
        headers: {
          Authorization: `Bearer ${pageAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info('Facebook message sent', { recipientId, messageId: response.data.message_id });
    return response.data;
  } catch (error) {
    logger.error('Error sending Facebook message', error);
    throw error;
  }
}

export async function sendInstagramMessage(
  pageAccessToken: string,
  recipientId: string,
  message: string
) {
  try {
    const response = await axios.post(
      `https://graph.facebook.com/v18.0/me/messages`,
      {
        recipient: { id: recipientId },
        message: { text: message },
      },
      {
        headers: {
          Authorization: `Bearer ${pageAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info('Instagram message sent', { recipientId, messageId: response.data.message_id });
    return response.data;
  } catch (error) {
    logger.error('Error sending Instagram message', error);
    throw error;
  }
}
