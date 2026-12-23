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
import type { QuoteSubscription } from '../types';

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
  }) => Promise<void>;
  onOpenTelegramSettings: () => void;
}

/**
 * Picks a random local timestamp between 10:00 and 23:00.
 * If today is still before 22:45 local, schedules randomly within the remaining window today;
 * otherwise schedules randomly between 10:00 and 23:00 tomorrow.
 */
function pickInitialRandomSendDate(): Date {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const target = new Date(now);
  target.setSeconds(0, 0);

  let minMinute = 10 * 60; // 10:00
  const maxMinute = 23 * 60; // 23:00

  if (currentMinutes < 22 * 60 + 45) {
    minMinute = Math.max(minMinute, currentMinutes + 2);
  } else {
    target.setDate(target.getDate() + 1);
  }

  const range = maxMinute - minMinute + 1;
  const randomMinute = minMinute + Math.floor(Math.random() * range);
  target.setHours(Math.floor(randomMinute / 60), randomMinute % 60, 0, 0);
  return target;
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

  // Local quote preview explorer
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
      const needsSchedule =
        nextEnabled &&
        (!subscription?.nextSendAt ||
          subscription.nextSendAt.getTime() <= Date.now());
      await onSaveSubscription({
        enabled: nextEnabled,
        characters: selectedCharacters,
        nextSendAt: needsSchedule ? pickInitialRandomSendDate() : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCharacter = async (characterId: string) => {
    if (readOnly || saving) return;
    const isSelected = selectedCharacters.includes(characterId);
    let nextChars: string[];
    if (isSelected) {
      if (selectedCharacters.length === 1) return; // keep at least 1 selected
      nextChars = selectedCharacters.filter((id) => id !== characterId);
    } else {
      nextChars = [...selectedCharacters, characterId];
    }

    setSaving(true);
    try {
      await onSaveSubscription({
        enabled,
        characters: nextChars,
        nextSendAt:
          enabled && !subscription?.nextSendAt
            ? pickInitialRandomSendDate()
            : undefined,
      });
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
      await onSaveSubscription({
        enabled: true,
        characters: selectedCharacters,
        nextSendAt: new Date(),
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
      return 'Activo · 1 frase aleatoria entre 10:00 y 23:00';
    }
    const now = new Date();
    if (subscription.nextSendAt.getTime() <= now.getTime() + 90_000) {
      return 'Envío inminente (~1 min)';
    }
    if (isSameLocalDay(subscription.nextSendAt, now)) {
      return 'Próxima frase: hoy en horario aleatorio (10:00–23:00)';
    }
    return 'Próxima frase: mañana en horario aleatorio (10:00–23:00)';
  }, [enabled, testQueued, subscription?.nextSendAt]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Frases diarias
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            1 frase al día en horario aleatorio entre las 10:00 y 23:00 por
            Telegram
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
            {activePool.length} frases en rotación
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
        {/* Realistic Telegram Message Preview */}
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

          {/* Styled Telegram bubble preview */}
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

        {/* Schedule Status & Instant Test */}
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
              <p className="text-[11px] text-zinc-500">
                Ventana local: 10:00 a 23:00 · Sin repetir la frase anterior.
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
                Usa el mismo bot de Telegram; luego reprograma automáticamente
                para mañana.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
