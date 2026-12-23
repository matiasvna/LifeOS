import quotesCatalog from '../../../shared/quotes.json';
import type { Env } from './types';

export interface QuoteCharacter {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
  description: string;
}

export interface QuoteItem {
  id: string;
  characterId: string;
  autor: string;
  frase: string;
}

const CHARACTERS = quotesCatalog.characters as QuoteCharacter[];
const QUOTES = quotesCatalog.quotes as QuoteItem[];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function randomInt(minInclusive: number, maxInclusive: number): number {
  const range = maxInclusive - minInclusive + 1;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return minInclusive + (buf[0] % range);
}

/**
 * Picks a random quote from the user's selected characters, avoiding repeating `lastQuoteId`.
 */
export function pickRandomQuote(
  selectedCharacterIds: string[],
  lastQuoteId?: string
): { quote: QuoteItem; character?: QuoteCharacter } | null {
  const allowed = new Set(
    selectedCharacterIds.length > 0
      ? selectedCharacterIds
      : CHARACTERS.map((c) => c.id)
  );

  const pool = QUOTES.filter((q) => allowed.has(q.characterId));
  if (pool.length === 0) return null;

  const nonRepeating =
    pool.length > 1 && lastQuoteId
      ? pool.filter((q) => q.id !== lastQuoteId)
      : pool;

  const chosen = nonRepeating[randomInt(0, nonRepeating.length - 1)];
  const character = CHARACTERS.find((c) => c.id === chosen.characterId);
  return { quote: chosen, character };
}

/**
 * Computes tomorrow's random delivery timestamp between 10:00 and 23:00
 * in the user's local timezone (`utcOffsetMinutes`, e.g. -180 for UTC-3).
 */
export function computeNextDailyQuoteUtc(
  utcOffsetMinutes: number,
  referenceNow: Date = new Date()
): string {
  const safeOffset = Number.isFinite(utcOffsetMinutes)
    ? Math.max(-720, Math.min(840, Math.round(utcOffsetMinutes)))
    : -180;

  const offsetMs = safeOffset * 60 * 1000;
  // Shift now into user's local wall-clock represented as UTC components
  const userLocalNow = new Date(referenceNow.getTime() + offsetMs);

  // Move to tomorrow in user's local calendar
  const tomorrowLocalMidnightMs = Date.UTC(
    userLocalNow.getUTCFullYear(),
    userLocalNow.getUTCMonth(),
    userLocalNow.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );

  // Random minute between 10:00 (600) and 23:00 (1380)
  const randomMinuteOfDay = randomInt(10 * 60, 23 * 60);
  const targetUtcMs =
    tomorrowLocalMidnightMs + randomMinuteOfDay * 60 * 1000 - offsetMs;

  return new Date(targetUtcMs).toISOString();
}

/**
 * Sends a clean, editorial quote message to the user's private Telegram chat
 * using native HTML <blockquote> styling.
 */
export async function sendDailyQuoteViaTelegram(
  env: Env,
  chatId: string,
  quote: QuoteItem,
  character?: QuoteCharacter
): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new Error('Missing TELEGRAM_BOT_TOKEN for daily quotes.');
  }

  const author = escapeHtml(character?.name ?? quote.autor);
  const subtitle = character?.subtitle
    ? ` · <i>${escapeHtml(character.subtitle)}</i>`
    : '';
  const body = escapeHtml(quote.frase);

  const htmlMessage = [
    `<b>${author}</b>${subtitle}`,
    '',
    `<blockquote>«${body}»</blockquote>`,
    '',
    '<code>LifeOS · Frase del día</code>',
  ].join('\n');

  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: htmlMessage,
      parse_mode: 'HTML',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Telegram Quote API error (${response.status}): ${errorText}`);
  }
}
