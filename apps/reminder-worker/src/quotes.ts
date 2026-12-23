import quotesCatalog from '../../../shared/quotes.json';
import type { Env, ScheduledQuoteSlot } from './types';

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

const DAILY_QUOTES_COUNT = 3;
const WINDOW_START_MIN = 10 * 60; // 10:00 local
const WINDOW_END_MIN = 23 * 60; // 23:00 local
const MIN_GAP_MINUTES = 60; // At least 1 hour between messages

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function randomInt(minInclusive: number, maxInclusive: number): number {
  const range = maxInclusive - minInclusive + 1;
  if (range <= 1) return minInclusive;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return minInclusive + (buf[0] % range);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks 3 character IDs for a day:
 * - If >= 3 characters selected: picks 3 distinct characters in random order (1 of each when 3 selected).
 * - If 1 or 2 characters selected: includes each selected character and fills up to 3 randomly.
 */
function pickDailyCharacters(
  selectedCharacterIds: string[],
  count: number
): string[] {
  const validIds = selectedCharacterIds.filter((id) =>
    CHARACTERS.some((c) => c.id === id)
  );
  const pool =
    validIds.length > 0 ? validIds : CHARACTERS.map((c) => c.id);

  if (pool.length >= count) {
    return shuffle(pool).slice(0, count);
  }

  const result = shuffle(pool);
  while (result.length < count) {
    const prev = result[result.length - 1];
    const candidates =
      pool.length > 1 ? pool.filter((id) => id !== prev) : pool;
    result.push(candidates[randomInt(0, candidates.length - 1)]);
  }
  return shuffle(result);
}

/**
 * Generates `count` uniformly random minutes inside [startMin, endMin]
 * guaranteed to be at least `minGap` minutes apart (stars-and-bars simplex sampling).
 * Produces natural, organic spacing (never rigid 1-hour intervals).
 */
function pickRandomMinutesWithMinGap(
  count: number,
  startMin: number,
  endMin: number,
  minGap: number
): number[] {
  if (count <= 0) return [];
  const effectiveSpan = endMin - startMin - (count - 1) * minGap;
  if (effectiveSpan < 0) {
    return [randomInt(startMin, Math.max(startMin, endMin))];
  }

  const raw: number[] = [];
  for (let i = 0; i < count; i++) {
    raw.push(randomInt(0, effectiveSpan));
  }
  raw.sort((a, b) => a - b);

  return raw.map((val, idx) => startMin + val + idx * minGap);
}

/**
 * Builds tomorrow's full 3-quote schedule in the user's local timezone
 * between 10:00 and 23:00 with >= 60 min separation and 1 quote per character in random order.
 */
export function buildTomorrowQuoteSchedule(
  selectedCharacterIds: string[],
  utcOffsetMinutes: number,
  referenceNow: Date = new Date()
): ScheduledQuoteSlot[] {
  const safeOffset = Number.isFinite(utcOffsetMinutes)
    ? Math.max(-720, Math.min(840, Math.round(utcOffsetMinutes)))
    : -180;

  const offsetMs = safeOffset * 60 * 1000;
  const userLocalNow = new Date(referenceNow.getTime() + offsetMs);

  const tomorrowLocalMidnightMs = Date.UTC(
    userLocalNow.getUTCFullYear(),
    userLocalNow.getUTCMonth(),
    userLocalNow.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );

  const minutes = pickRandomMinutesWithMinGap(
    DAILY_QUOTES_COUNT,
    WINDOW_START_MIN,
    WINDOW_END_MIN,
    MIN_GAP_MINUTES
  );
  const chars = pickDailyCharacters(selectedCharacterIds, minutes.length);

  return minutes.map((minuteOfDay, i) => ({
    sendAt: new Date(
      tomorrowLocalMidnightMs + minuteOfDay * 60 * 1000 - offsetMs
    ).toISOString(),
    characterId: chars[i],
  }));
}

/**
 * Picks a random quote for a specific character (falling back to any selected character),
 * avoiding repeating `lastQuoteId` back-to-back.
 */
export function pickRandomQuote(
  selectedCharacterIds: string[],
  preferredCharacterId?: string,
  lastQuoteId?: string
): { quote: QuoteItem; character?: QuoteCharacter } | null {
  const allowed = new Set(
    selectedCharacterIds.length > 0
      ? selectedCharacterIds
      : CHARACTERS.map((c) => c.id)
  );

  let pool =
    preferredCharacterId && allowed.has(preferredCharacterId)
      ? QUOTES.filter((q) => q.characterId === preferredCharacterId)
      : QUOTES.filter((q) => allowed.has(q.characterId));

  if (pool.length === 0) {
    pool = QUOTES.filter((q) => allowed.has(q.characterId));
  }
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
