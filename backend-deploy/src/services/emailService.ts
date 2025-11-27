import { google } from 'googleapis';
import { Client } from '@microsoft/microsoft-graph-client';
import prisma from '../db/prisma';
import { logger } from '../utils/logger';
import { broadcastMessage } from '../socket';

export async function fetchGmailMessages(userId: string) {
  try {
    const account = await prisma.connectedAccount.findFirst({
      where: { userId, platform: 'gmail' },
    });

    if (!account || !account.accessToken) {
      throw new Error('Gmail account not connected');
    }

    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({
      access_token: account.accessToken,
      refresh_token: account.refreshToken || undefined,
    });

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    // Fetch unread messages
    const response = await gmail.users.messages.list({
      userId: 'me',
      q: 'is:unread',
      maxResults: 10,
    });

    const messages = response.data.messages || [];

    for (const msg of messages) {
      if (!msg.id) continue;

      const fullMessage = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id,
      });

      const headers = fullMessage.data.payload?.headers || [];
      const from = headers.find((h) => h.name === 'From')?.value || 'Unknown';
      const subject = headers.find((h) => h.name === 'Subject')?.value || '(no subject)';

      // Get message body
      let body = '';
      if (fullMessage.data.payload?.body?.data) {
        body = Buffer.from(fullMessage.data.payload.body.data, 'base64').toString();
      }

      const content = `${subject}\n\n${body}`;

      // Check if we already have this message
      const existing = await prisma.message.findFirst({
        where: { externalId: msg.id, channel: 'email' },
      });

      if (!existing) {
        const savedMessage = await prisma.message.create({
          data: {
            userId,
            channel: 'email',
            externalId: msg.id,
            senderId: from,
            senderName: from,
            content,
            messageType: 'text',
            direction: 'incoming',
            rawPayload: fullMessage.data,
          },
        });

        broadcastMessage(userId, savedMessage);
      }
    }

    logger.info('Gmail messages fetched', { userId, count: messages.length });
  } catch (error) {
    logger.error('Error fetching Gmail messages', error);
  }
}

export async function sendGmailMessage(userId: string, to: string, subject: string, body: string) {
  try {
    const account = await prisma.connectedAccount.findFirst({
      where: { userId, platform: 'gmail' },
    });

    if (!account || !account.accessToken) {
      throw new Error('Gmail account not connected');
    }

    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({
      access_token: account.accessToken,
      refresh_token: account.refreshToken || undefined,
    });

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    const message = [
      `To: ${to}`,
      `Subject: ${subject}`,
      '',
      body,
    ].join('\n');

    const encodedMessage = Buffer.from(message).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
      },
    });

    logger.info('Gmail message sent', { to, messageId: response.data.id });
    return response.data;
  } catch (error) {
    logger.error('Error sending Gmail message', error);
    throw error;
  }
}

export async function fetchOutlookMessages(userId: string) {
  try {
    const account = await prisma.connectedAccount.findFirst({
      where: { userId, platform: 'outlook' },
    });

    if (!account || !account.accessToken) {
      throw new Error('Outlook account not connected');
    }

    const client = Client.init({
      authProvider: (done) => {
        done(null, account.accessToken || '');
      },
    });

    const messages = await client.api('/me/messages').filter('isRead eq false').top(10).get();

    for (const msg of messages.value) {
      const content = `${msg.subject}\n\n${msg.bodyPreview}`;

      // Check if we already have this message
      const existing = await prisma.message.findFirst({
        where: { externalId: msg.id, channel: 'email' },
      });

      if (!existing) {
        const savedMessage = await prisma.message.create({
          data: {
            userId,
            channel: 'email',
            externalId: msg.id,
            senderId: msg.from.emailAddress.address,
            senderName: msg.from.emailAddress.name,
            content,
            messageType: 'text',
            direction: 'incoming',
            rawPayload: msg,
          },
        });

        broadcastMessage(userId, savedMessage);
      }
    }

    logger.info('Outlook messages fetched', { userId, count: messages.value.length });
  } catch (error) {
    logger.error('Error fetching Outlook messages', error);
  }
}

export async function sendOutlookMessage(userId: string, to: string, subject: string, body: string) {
  try {
    const account = await prisma.connectedAccount.findFirst({
      where: { userId, platform: 'outlook' },
    });

    if (!account || !account.accessToken) {
      throw new Error('Outlook account not connected');
    }

    const client = Client.init({
      authProvider: (done) => {
        done(null, account.accessToken || '');
      },
    });

    const message = {
      subject,
      body: {
        contentType: 'Text',
        content: body,
      },
      toRecipients: [
        {
          emailAddress: {
            address: to,
          },
        },
      ],
    };

    const response = await client.api('/me/sendMail').post({ message });

    logger.info('Outlook message sent', { to });
    return response;
  } catch (error) {
    logger.error('Error sending Outlook message', error);
    throw error;
  }
}
