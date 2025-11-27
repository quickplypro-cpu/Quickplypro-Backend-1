import type { UnifiedMessage } from '../../shared/schema';
import { logger } from '../utils/logger';
import { storage } from '../../server/storage';
import { openai } from '../../server/openai';

export interface AIContext {
  businessName?: string;
  businessDescription?: string;
  businessPolicies?: string;
  businessFAQs?: string;
  operatingHours?: string;
  tone?: string;
  previousMessages?: any[];
}

export interface AIReply {
  response: string;
  confidence: number; // 0-100
  needsHumanReview: boolean;
}

export async function generateAIReply(
  message: UnifiedMessage,
  context?: AIContext
): Promise<AIReply> {
  logger.info('Generating AI reply', { messageId: message.id, channel: message.channel });
  
  try {
    // Check if OpenAI client is available
    if (!openai) {
      logger.warn('OpenAI client not configured, using fallback response');
      return {
        response: getFallbackResponse(),
        confidence: 50,
        needsHumanReview: true,
      };
    }

    // Build comprehensive business context
    let businessContext = '';
    if (context?.businessName) {
      businessContext += `Business: ${context.businessName}\n`;
    }
    if (context?.businessDescription) {
      businessContext += `About: ${context.businessDescription}\n`;
    }
    if (context?.operatingHours) {
      businessContext += `Hours: ${context.operatingHours}\n`;
    }
    if (context?.businessPolicies) {
      businessContext += `Policies: ${context.businessPolicies}\n`;
    }
    if (context?.businessFAQs) {
      businessContext += `FAQs: ${context.businessFAQs}\n`;
    }

    const tone = context?.tone || 'professional';
    
    const systemPrompt = `You are an AI customer service assistant${context?.businessName ? ` for ${context.businessName}` : ''}.

${businessContext}

Your task is to respond to customer inquiries in a ${tone} tone. Keep responses concise, helpful, and accurate.

IMPORTANT: After your response, on a new line, provide your confidence level (0-100) in the format:
CONFIDENCE: <number>

Base your confidence on:
- 90-100: You have clear, specific information from the business context
- 70-89: You can provide a good general answer but may lack specific details
- 50-69: You can give a helpful response but recommend human follow-up
- Below 50: The question requires specific business knowledge you don't have

Example:
Thank you for your inquiry! Our store is open Monday-Friday 9AM-5PM.
CONFIDENCE: 95`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o', // Use latest GPT-4 model
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: message.content },
      ],
      temperature: 0.7,
      max_tokens: 250,
    });

    const fullResponse = completion.choices[0]?.message?.content || getFallbackResponse();
    
    // Extract confidence score
    const confidenceMatch = fullResponse.match(/CONFIDENCE:\s*(\d+)/i);
    const confidence = confidenceMatch ? parseInt(confidenceMatch[1]) : 60;
    
    // Remove confidence line from response
    const response = fullResponse.replace(/CONFIDENCE:\s*\d+/i, '').trim();
    
    // Determine if human review is needed (confidence < 70)
    const needsHumanReview = confidence < 70;
    
    logger.debug('AI response generated', { response, confidence, needsHumanReview });
    
    return {
      response,
      confidence,
      needsHumanReview,
    };
  } catch (error) {
    logger.error('Error generating AI reply', error);
    return {
      response: getFallbackResponse(),
      confidence: 30,
      needsHumanReview: true,
    };
  }
}

export async function shouldAutoReply(userId: string, conversationId?: string): Promise<boolean> {
  try {
    const settings = await storage.getAutoReplySettings(userId);
    
    if (!settings || !settings.enabled) {
      return false;
    }

    // Check if conversation is excluded
    if (conversationId && settings.excludedConversations?.includes(conversationId)) {
      return false;
    }

    return true;
  } catch (error) {
    logger.error('Error checking auto-reply settings', error);
    return false;
  }
}

function getFallbackResponse(): string {
  const responses = [
    "Thank you for your message! A team member will get back to you shortly.",
    "We've received your inquiry and will respond as soon as possible.",
    "Thanks for reaching out! We're here to help.",
  ];
  return responses[Math.floor(Math.random() * responses.length)];
}
