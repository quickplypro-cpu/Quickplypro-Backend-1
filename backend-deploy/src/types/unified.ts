export interface UnifiedMessage {
  id: string;
  userId: string;
  channel: 'whatsapp' | 'instagram' | 'facebook' | 'telegram' | 'website' | 'email';
  externalId: string;
  sender: {
    id: string;
    name?: string;
    avatar?: string;
  };
  content: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'file';
  direction: 'incoming' | 'outgoing';
  timestamp: number;
}

export interface PlatformMessage {
  platform: string;
  externalId?: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  content: string;
  messageType?: string;
  rawPayload?: any;
}
