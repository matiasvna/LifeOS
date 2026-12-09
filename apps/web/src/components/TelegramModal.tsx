import { useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, Send, X } from 'lucide-react';

interface TelegramModalProps {
  open: boolean;
  currentChatId: string;
  onSave: (chatId: string) => Promise<void>;
  onClose: () => void;
}

const BOT_USERNAME = (
  import.meta.env.VITE_TELEGRAM_BOT_USERNAME as string | undefined
)
  ?.replace(/^@/, '')
  .trim();

export function TelegramModal({
  open,
  currentChatId,
  onSave,
  onClose,
}: TelegramModalProps) {
  const [chatId, setChatId] = useState(currentChatId);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setChatId(currentChatId);
      setError(null);
      setSavedFeedback(false);
    }
  }, [open, currentChatId]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = chatId.trim();
    if (cleaned && !/^-?\d+$/.test(cleaned)) {
      setError('El Chat ID debe ser solo numérico (ej: 123456789).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(cleaned);
      setSavedFeedback(true);
      setTimeout(() => {
        onClose();
      }, 650);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar el Chat ID.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-[460px] rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
              Notificaciones por Telegram
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Tus recordatorios de Telegram llegan a tu chat privado 1-a-1 con
              el bot. Nadie más puede ver tus avisos.
            </p>

            <ol className="space-y-2.5 text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-950/80 border border-zinc-200 dark:border-zinc-800/80 rounded-xl p-3.5">
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[10px] font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Abrí el bot{' '}
                  {BOT_USERNAME ? (
                    <a
                      href={`https://t.me/${BOT_USERNAME}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100 underline underline-offset-2 font-medium"
                    >
                      @{BOT_USERNAME}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      LifeOS Bot
                    </strong>
                  )}{' '}
                  en Telegram y tocá <strong>Iniciar / Start</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[10px] font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Buscá{' '}
                  <a
                    href="https://t.me/userinfobot"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100 underline underline-offset-2 font-medium"
                  >
                    @userinfobot
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  , tocá <strong>Start</strong> y copiá tu número{' '}
                  <code className="text-zinc-900 dark:text-zinc-200">Id</code>{' '}
                  acá abajo.
                </span>
              </li>
            </ol>

            {error && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">
                Tu Telegram Chat ID
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="Ej: 123456789"
                className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 font-mono placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-500 transition"
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-5 py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#141417]">
            {currentChatId ? (
              <button
                type="button"
                onClick={() => {
                  setChatId('');
                  void onSave('').then(onClose);
                }}
                className="text-xs text-zinc-500 hover:text-rose-500 dark:hover:text-rose-400 transition"
              >
                Desvincular
              </button>
            ) : (
              <span className="text-[11px] text-zinc-500">
                Solo visible para vos
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3.5 py-2 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-4 py-2 transition disabled:opacity-40"
              >
                {savedFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Guardado
                  </>
                ) : saving ? (
                  'Guardando...'
                ) : (
                  'Guardar'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
