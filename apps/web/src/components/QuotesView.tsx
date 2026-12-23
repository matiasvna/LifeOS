import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Quote,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import quotesCatalog from '../../../../shared/quotes.json';
import { formatLocalDateTime, isSameLocalDay } from '../lib/dates';
import type { QuoteSubscription, ScheduledQuoteSlot } from '../types';

interface QuoteCharacter {
  id: string;
  name: string;
  subtitle: string;
  accent: 'emerald' | 'sky' | 'amber';
  description: string;
}

interface QuoteItem {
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
const MIN_GAP_MINUTES = 60; // >= 1 hour between sends

const ACCENT_DOT: Record<QuoteCharacter['accent'], string> = {
  emerald: 'bg-emerald-500 dark:bg-emerald-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
};

const ACCENT_BORDER: Record<QuoteCharacter['accent'], string> = {
  emerald: 'border-emerald-500/40 dark:border-emerald-400/35',
  sky: 'border-sky-500/40 dark:border-sky-400/35',
  amber: 'border-amber-500/40 dark:border-amber-400/35',
};

interface QuotesViewProps {
  subscription: QuoteSubscription | null;
  telegramChatId: string;
  readOnly?: boolean;
  onSaveSubscription: (patch: {
    enabled: boolean;
    characters: string[];
    nextSendAt?: Date | null;
    nextCharacterId?: string;
    remainingSends?: ScheduledQuoteSlot[];
  }) => Promise<void>;
  onOpenTelegramSettings: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDailyCharacters(selectedIds: string[], count: number): string[] {
  const pool =
    selectedIds.length > 0 ? selectedIds : CHARACTERS.map((c) => c.id);
  if (pool.length >= count) {
    return shuffle(pool).slice(0, count);
  }
  const result = shuffle(pool);
  while (result.length < count) {
    const prev = result[result.length - 1];
    const candidates = pool.length > 1 ? pool.filter((id) => id !== prev) : pool;
    result.push(candidates[Math.floor(Math.random() * candidates.length)]);
  }
  return shuffle(result);
}

function pickRandomMinutesWithMinGap(
  count: number,
  startMin: number,
  endMin: number,
  minGap: number
): number[] {
  if (count <= 0) return [];
  const effectiveSpan = endMin - startMin - (count - 1) * minGap;
  if (effectiveSpan < 0) {
    return [startMin + Math.floor(Math.random() * Math.max(1, endMin - startMin + 1))];
  }
  const raw = Array.from({ length: count }, () =>
    Math.floor(Math.random() * (effectiveSpan + 1))
  ).sort((a, b) => a - b);
  return raw.map((val, idx) => startMin + val + idx * minGap);
}

/**
 * Generates an organic multi-slot schedule (up to 3 quotes) between 10:00 and 23:00
 * with >= 60 minutes separation and 1 quote per character in random order.
 */
function buildInitialSchedule(selectedCharacters: string[]): ScheduledQuoteSlot[] {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const baseDay = new Date(now);
  baseDay.setHours(0, 0, 0, 0);

  let startMin = WINDOW_START_MIN;
  let slotsToSchedule = DAILY_QUOTES_COUNT;

  if (currentMinutes < 22 * 60 + 45) {
    startMin = Math.max(WINDOW_START_MIN, currentMinutes + 2);
    const availableSpan = WINDOW_END_MIN - startMin;
    // Fit as many of the 3 daily slots as can maintain >= 60 min gap today
    const maxFittable = Math.floor(availableSpan / MIN_GAP_MINUTES) + 1;
    slotsToSchedule = Math.max(1, Math.min(DAILY_QUOTES_COUNT, maxFittable));
  } else {
    baseDay.setDate(baseDay.getDate() + 1);
  }

  const minutes = pickRandomMinutesWithMinGap(
    slotsToSchedule,
    startMin,
    WINDOW_END_MIN,
    MIN_GAP_MINUTES
  );
  const chars = pickDailyCharacters(selectedCharacters, minutes.length);

  return minutes.map((m, i) => {
    const sendAt = new Date(baseDay);
    sendAt.setHours(Math.floor(m / 60), m % 60, 0, 0);
    return { sendAt, characterId: chars[i] };
  });
}

export function QuotesView({
  subscription,
  telegramChatId,
  readOnly = false,
  onSaveSubscription,
  onOpenTelegramSettings,
}: QuotesViewProps) {
  const selectedCharacters = useMemo(
    () =>
      subscription?.characters && subscription.characters.length > 0
        ? subscription.characters
        : CHARACTERS.map((c) => c.id),
    [subscription?.characters]
  );

  const enabled = Boolean(subscription?.enabled);
  const [saving, setSaving] = useState(false);
  const [testQueued, setTestQueued] = useState(false);

  const [previewIdx, setPreviewIdx] = useState<number>(() =>
    Math.floor(Math.random() * QUOTES.length)
  );

  const activePool = useMemo(() => {
    const allowed = new Set(selectedCharacters);
    const filtered = QUOTES.filter((q) => allowed.has(q.characterId));
    return filtered.length > 0 ? filtered : QUOTES;
  }, [selectedCharacters]);

  const currentQuote = activePool[previewIdx % activePool.length] ?? QUOTES[0];
  const currentCharacter = CHARACTERS.find(
    (c) => c.id === currentQuote.characterId
  );

  const shuffleQuote = () => {
    if (activePool.length <= 1) return;
    let next = Math.floor(Math.random() * activePool.length);
    if (next === previewIdx % activePool.length) {
      next = (next + 1) % activePool.length;
    }
    setPreviewIdx(next);
  };

  const handleToggleEnabled = async () => {
    if (readOnly || saving) return;
    if (!enabled && !telegramChatId) {
      onOpenTelegramSettings();
      return;
    }
    setSaving(true);
    setTestQueued(false);
    try {
      const nextEnabled = !enabled;
      if (nextEnabled) {
        const slots = buildInitialSchedule(selectedCharacters);
        await onSaveSubscription({
          enabled: true,
          characters: selectedCharacters,
          nextSendAt: slots[0]?.sendAt ?? null,
          nextCharacterId: slots[0]?.characterId,
          remainingSends: slots.slice(1),
        });
      } else {
        await onSaveSubscription({
          enabled: false,
          characters: selectedCharacters,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCharacter = async (characterId: string) => {
    if (readOnly || saving) return;
    const isSelected = selectedCharacters.includes(characterId);
    let nextChars: string[];
    if (isSelected) {
      if (selectedCharacters.length === 1) return;
      nextChars = selectedCharacters.filter((id) => id !== characterId);
    } else {
      nextChars = [...selectedCharacters, characterId];
    }

    setSaving(true);
    try {
      if (enabled) {
        const slots = buildInitialSchedule(nextChars);
        await onSaveSubscription({
          enabled: true,
          characters: nextChars,
          nextSendAt: slots[0]?.sendAt ?? null,
          nextCharacterId: slots[0]?.characterId,
          remainingSends: slots.slice(1),
        });
      } else {
        await onSaveSubscription({
          enabled: false,
          characters: nextChars,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestNow = async () => {
    if (readOnly || saving) return;
    if (!telegramChatId) {
      onOpenTelegramSettings();
      return;
    }
    setSaving(true);
    try {
      const now = new Date();
      // Keep any future scheduled slots today, or build a fresh schedule for after this test
      const existingFuture: ScheduledQuoteSlot[] = [];
      if (
        subscription?.nextSendAt &&
        subscription.nextSendAt.getTime() > now.getTime() + 5 * 60_000 &&
        subscription.nextCharacterId
      ) {
        existingFuture.push({
          sendAt: subscription.nextSendAt,
          characterId: subscription.nextCharacterId,
        });
      }
      if (subscription?.remainingSends) {
        subscription.remainingSends.forEach((s) => {
          if (s.sendAt.getTime() > now.getTime() + 5 * 60_000) {
            existingFuture.push(s);
          }
        });
      }

      const fallbackSlots =
        existingFuture.length > 0
          ? existingFuture
          : buildInitialSchedule(selectedCharacters).filter(
              (s) => s.sendAt.getTime() > now.getTime() + 5 * 60_000
            );

      const randomChar =
        selectedCharacters[
          Math.floor(Math.random() * selectedCharacters.length)
        ];

      await onSaveSubscription({
        enabled: true,
        characters: selectedCharacters,
        nextSendAt: now,
        nextCharacterId: randomChar,
        remainingSends: fallbackSlots,
      });
      setTestQueued(true);
    } finally {
      setSaving(false);
    }
  };

  const scheduleSummary = useMemo(() => {
    if (!enabled) return 'Envío diario pausado';
    if (testQueued) return 'Frase en cola · llega a Telegram en ~1 min';
    if (!subscription?.nextSendAt) {
      return 'Activo · 3 frases diarias aleatorias (10:00–23:00)';
    }

    const now = new Date();
    const totalPendingToday =
      (isSameLocalDay(subscription.nextSendAt, now) ? 1 : 0) +
      subscription.remainingSends.filter((s) => isSameLocalDay(s.sendAt, now))
        .length;

    if (subscription.nextSendAt.getTime() <= now.getTime() + 90_000) {
      return 'Envío inminente (~1 min)';
    }
    if (totalPendingToday > 0) {
      return `Quedan ${totalPendingToday} ${
        totalPendingToday === 1 ? 'frase programada' : 'frases programadas'
      } para hoy`;
    }
    return 'Próxima tanda: 3 frases aleatorias mañana (10:00–23:00)';
  }, [enabled, testQueued, subscription]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Frases diarias
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            3 frases al día en horarios aleatorios entre las 10:00 y 23:00 (mín.
            1 h entre sí) por Telegram
          </p>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleEnabled()}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium border transition disabled:opacity-50 ${
                enabled
                  ? 'bg-emerald-500/15 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100 hover:bg-zinc-800 dark:hover:bg-white'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  enabled
                    ? 'bg-emerald-500 dark:bg-emerald-400'
                    : 'bg-zinc-400 dark:bg-zinc-500'
                }`}
              />
              {enabled ? 'Envío diario activo' : 'Activar envío diario'}
            </button>
          </div>
        )}
      </div>

      {/* Telegram warning if not connected */}
      {!readOnly && !telegramChatId && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-500/15 dark:bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 flex-shrink-0" />
            <span>
              Para recibir las frases diarias necesitás vincular tu Chat ID de
              Telegram.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenTelegramSettings}
            className="font-medium underline underline-offset-2 self-start sm:self-auto flex-shrink-0 hover:opacity-80"
          >
            Vincular Telegram →
          </button>
        </div>
      )}

      {/* Character Selector */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Personajes activos ({selectedCharacters.length}/{CHARACTERS.length})
          </h2>
          <span className="text-[11px] text-zinc-500">
            {activePool.length} frases en rotación · 1 por personaje cada día
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {CHARACTERS.map((char) => {
            const active = selectedCharacters.includes(char.id);
            const count = QUOTES.filter((q) => q.characterId === char.id).length;

            return (
              <button
                key={char.id}
                type="button"
                disabled={readOnly || saving}
                onClick={() => void handleToggleCharacter(char.id)}
                className={`text-left rounded-2xl p-4 border transition shadow-sm dark:shadow-none disabled:cursor-default ${
                  active
                    ? `bg-white dark:bg-[#111113] ${ACCENT_BORDER[char.accent]}`
                    : 'bg-zinc-50/70 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800/70 opacity-60 hover:opacity-90'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${ACCENT_DOT[char.accent]}`}
                    />
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {char.name}
                    </span>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                      active
                        ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-950'
                        : 'border-zinc-300 dark:border-zinc-700'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                  </span>
                </div>

                <p className="text-[11px] font-medium text-zinc-500 mt-1">
                  {char.subtitle}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">
                  {char.description}
                </p>

                <div className="mt-3 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>{count} frases</span>
                  <span>{active ? 'Incluido' : 'Desactivado'}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Telegram Preview & Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-5 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
              <Quote className="w-3.5 h-3.5" />
              Vista previa en Telegram
            </span>
            <button
              type="button"
              onClick={shuffleQuote}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 px-2.5 py-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Otra frase
            </button>
          </div>

          <div className="rounded-2xl rounded-tl-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90 p-4 space-y-3">
            <p className="text-xs text-zinc-800 dark:text-zinc-200">
              <strong className="font-semibold">
                {currentCharacter?.name ?? currentQuote.autor}
              </strong>
              {currentCharacter?.subtitle && (
                <span className="text-zinc-500 italic">
                  {' '}
                  · {currentCharacter.subtitle}
                </span>
              )}
            </p>

            <blockquote className="border-l-[3px] border-zinc-400 dark:border-zinc-500 bg-zinc-200/50 dark:bg-zinc-900/90 rounded-r-lg pl-3.5 pr-3 py-2.5 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
              «{currentQuote.frase}»
            </blockquote>

            <div className="flex items-center justify-between pt-0.5">
              <code className="text-[11px] font-mono text-zinc-500">
                LifeOS · Frase del día
              </code>
              <span className="text-[10px] text-zinc-400 dark:text-zinc-600">
                Telegram Bot
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-5 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
              <Clock className="w-3.5 h-3.5" />
              Estado del envío diario
            </div>

            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/80 p-3.5 space-y-1.5">
              <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {scheduleSummary}
              </p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                3 envíos diarios entre 10:00 y 23:00 en orden y horarios
                aleatorios (separación mínima de 1 hora, 1 frase de cada
                personaje).
              </p>
              {subscription?.lastSentAt && (
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 pt-1">
                  Última recibida: {formatLocalDateTime(subscription.lastSentAt)}
                </p>
              )}
            </div>
          </div>

          {!readOnly && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSendTestNow()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-4 py-2.5 transition disabled:opacity-45"
              >
                <Sparkles className="w-4 h-4" />
                {testQueued
                  ? 'Programada · llega en ~1 min'
                  : 'Recibir una frase ahora (~1 min)'}
              </button>
              <p className="text-[11px] text-center text-zinc-500">
                Envía una de prueba ahora manteniendo tus horarios aleatorios
                del día.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
