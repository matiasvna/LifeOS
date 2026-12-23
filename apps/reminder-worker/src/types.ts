export type ReminderTargetType = 'TASK' | 'NOTE' | 'STANDALONE';
export type ReminderStatus = 'PENDING' | 'SENT' | 'FAILED';
export type ReminderChannel = 'EMAIL' | 'TELEGRAM' | 'BOTH';
export type ReminderRecurrence = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface Env {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
  /** Brevo Transactional Email API (recommended for multi-tenant without custom domain) */
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  /** Resend Email API (used if BREVO_API_KEY is not configured) */
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  /** Optional fallback email for legacy reminders without recipientEmail */
  USER_EMAIL?: string;
  /** Public URL of the PWA for the CTA button inside reminder emails */
  APP_URL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  /** Optional fallback Telegram Chat ID for legacy reminders */
  TELEGRAM_CHAT_ID?: string;
  ENABLE_DEV_TRIGGER?: string;
  DEV_TRIGGER_SECRET?: string;
}

export interface ReminderDocument {
  id: string;
  documentPath: string;
  userId?: string;
  recipientEmail?: string;
  recipientTelegramChatId?: string;
  targetId?: string;
  targetType: ReminderTargetType;
  title: string;
  message: string;
  triggerAt: string; // ISO 8601 UTC
  status: ReminderStatus;
  channel: ReminderChannel;
  recurrence: ReminderRecurrence;
  createdAt?: string;
}

export interface ScheduledQuoteSlot {
  sendAt: string; // ISO 8601 UTC
  characterId: string;
}

export interface QuoteSubscriptionDocument {
  id: string;
  documentPath: string;
  userId: string;
  enabled: boolean;
  characters: string[];
  telegramChatId: string;
  utcOffsetMinutes: number; // e.g. -180 for UTC-3
  nextSendAt: string; // ISO 8601 UTC
  nextCharacterId?: string;
  remainingSends: ScheduledQuoteSlot[];
  lastQuoteId?: string;
}

export interface ProcessSummary {
  checkedAtUtc: string;
  found: number;
  processed: number;
  dispatched: number;
  failed: number;
  quotesFound: number;
  quotesSent: number;
  errors: Array<{ reminderId: string; error: string }>;
}
