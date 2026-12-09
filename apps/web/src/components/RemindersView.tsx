import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Edit3,
  Mail,
  Plus,
  Repeat,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  dateToLocalDateTimeInput,
  formatLocalDateTime,
  getLocalTimeZoneName,
  localDateTimeInputToDate,
} from '../lib/dates';
import type {
  Reminder,
  ReminderChannel,
  ReminderInput,
  ReminderRecurrence,
  ReminderStatus,
  ReminderTargetType,
} from '../types';

export interface ReminderPreset {
  targetId?: string;
  targetType: ReminderTargetType;
  title: string;
  triggerAt?: Date | null;
}

interface RemindersViewProps {
  reminders: Reminder[];
  userEmail: string | null;
  telegramChatId: string;
  readOnly?: boolean;
  openCreateToken?: number;
  editReminderRequest?: Reminder | null;
  onClearEditReminderRequest?: () => void;
  onOpenTelegramSettings: () => void;
  preset: ReminderPreset | null;
  onClearPreset: () => void;
  onCreate: (input: ReminderInput) => Promise<void>;
  onUpdate: (id: string, patch: Partial<ReminderInput>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const STATUS_BADGE: Record<ReminderStatus, string> = {
  PENDING:
    'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700',
  SENT: 'bg-emerald-500/15 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 dark:border-emerald-500/20',
  FAILED:
    'bg-rose-500/15 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25 dark:border-rose-500/20',
};

const RECURRENCE_OPTIONS: Array<{ key: ReminderRecurrence; label: string }> = [
  { key: 'NONE', label: 'Una vez' },
  { key: 'DAILY', label: 'Diario' },
  { key: 'WEEKLY', label: 'Semanal' },
  { key: 'MONTHLY', label: 'Mensual' },
];

const CHANNEL_OPTIONS: Array<{
  key: ReminderChannel;
  label: string;
}> = [
  { key: 'EMAIL', label: 'Email' },
  { key: 'TELEGRAM', label: 'Telegram' },
  { key: 'BOTH', label: 'Ambos' },
];

function getQuickTrigger(
  kind: 'in15m' | 'in1h' | 'today19' | 'tomorrow9'
): string {
  const d = new Date();
  if (kind === 'in15m') {
    d.setMinutes(d.getMinutes() + 15);
  } else if (kind === 'in1h') {
    d.setHours(d.getHours() + 1);
  } else if (kind === 'today19') {
    d.setHours(19, 0, 0, 0);
  } else if (kind === 'tomorrow9') {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  }
  return dateToLocalDateTimeInput(d);
}

export function RemindersView({
  reminders,
  userEmail,
  telegramChatId,
  readOnly = false,
  openCreateToken = 0,
  editReminderRequest = null,
  onClearEditReminderRequest,
  onOpenTelegramSettings,
  preset,
  onClearPreset,
  onCreate,
  onUpdate,
  onDelete,
}: RemindersViewProps) {
  const [filter, setFilter] = useState<'ALL' | ReminderStatus>('PENDING');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [triggerStr, setTriggerStr] = useState('');
  const [channel, setChannel] = useState<ReminderChannel>('EMAIL');
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>('NONE');
  const [targetType, setTargetType] =
    useState<ReminderTargetType>('STANDALONE');
  const [targetId, setTargetId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (preset) {
      setEditing(null);
      setTitle(preset.title);
      setMessage('');
      const defaultTrigger =
        preset.triggerAt ?? new Date(Date.now() + 60 * 60 * 1000);
      setTriggerStr(dateToLocalDateTimeInput(defaultTrigger));
      setChannel('EMAIL');
      setRecurrence('NONE');
      setTargetType(preset.targetType);
      setTargetId(preset.targetId);
      setModalOpen(true);
      onClearPreset();
    }
  }, [preset, onClearPreset]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return reminders;
    return reminders.filter((r) => r.status === filter);
  }, [reminders, filter]);

  const openCreateModal = () => {
    if (readOnly) return;
    setEditing(null);
    setTitle('');
    setMessage('');
    setTriggerStr(getQuickTrigger('in1h'));
    setChannel(telegramChatId ? 'BOTH' : 'EMAIL');
    setRecurrence('NONE');
    setTargetType('STANDALONE');
    setTargetId(undefined);
    setModalOpen(true);
  };

  const openEditModal = (rem: Reminder) => {
    if (readOnly) return;
    setEditing(rem);
    setTitle(rem.title);
    setMessage(rem.message);
    setTriggerStr(dateToLocalDateTimeInput(rem.triggerAt));
    setChannel(rem.channel);
    setRecurrence(rem.recurrence);
    setTargetType(rem.targetType);
    setTargetId(rem.targetId);
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateToken > 0 && !readOnly) {
      openCreateModal();
    }
  }, [openCreateToken]);

  useEffect(() => {
    if (editReminderRequest && !readOnly) {
      openEditModal(editReminderRequest);
      onClearEditReminderRequest?.();
    }
  }, [editReminderRequest]);

  const handleSnooze = async (rem: Reminder, mode: '1h' | 'tomorrow9') => {
    if (readOnly) return;
    const next = new Date();
    if (mode === '1h') {
      const base =
        rem.triggerAt.getTime() > Date.now() ? rem.triggerAt : next;
      next.setTime(base.getTime() + 60 * 60 * 1000);
    } else {
      next.setDate(next.getDate() + 1);
      next.setHours(9, 0, 0, 0);
    }
    await onUpdate(rem.id, {
      triggerAt: next,
      status: 'PENDING',
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const triggerDate = localDateTimeInputToDate(triggerStr);
    if (!title.trim() || !triggerDate) return;

    setSaving(true);
    try {
      const payload: ReminderInput = {
        targetId,
        targetType,
        title: title.trim(),
        message: message.trim(),
        triggerAt: triggerDate,
        status: 'PENDING',
        channel,
        recurrence,
      };
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const localTz = getLocalTimeZoneName();

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Recordatorios
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Zona local ({localTz}) · Despacho automático cada 1 min
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-0.5 text-xs shadow-sm dark:shadow-none">
            {(
              [
                ['PENDING', 'Pendientes'],
                ['SENT', 'Enviados'],
                ['FAILED', 'Fallidos'],
                ['ALL', 'Todos'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  filter === key
                    ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-3.5 py-2 transition"
            >
              <Plus className="w-4 h-4" />
              Nuevo aviso
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 py-14 text-center shadow-sm dark:shadow-none">
          <Bell className="w-7 h-7 text-zinc-400 dark:text-zinc-600 mx-auto mb-2.5" />
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No hay recordatorios en esta vista.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((rem) => (
            <div
              key={rem.id}
              className="rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 transition flex flex-col justify-between gap-3 shadow-sm dark:shadow-none"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md border ${STATUS_BADGE[rem.status]}`}
                      >
                        {rem.status === 'PENDING' && (
                          <Clock className="w-3 h-3" />
                        )}
                        {rem.status === 'SENT' && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {rem.status === 'FAILED' && (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {rem.status}
                      </span>

                      {rem.recurrence !== 'NONE' && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300">
                          <Repeat className="w-2.5 h-2.5" />
                          {
                            RECURRENCE_OPTIONS.find(
                              (o) => o.key === rem.recurrence
                            )?.label
                          }
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-2">
                      {rem.title}
                    </h3>
                    {rem.message && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 whitespace-pre-line">
                        {rem.message}
                      </p>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(rem)}
                        title="Editar"
                        className="p-1.5 rounded-lg text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDelete(rem.id)}
                        title="Eliminar"
                        className="p-1.5 rounded-lg text-zinc-400 dark:text-zinc-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span
                  title={`UTC: ${rem.triggerAt.toISOString()}`}
                  className="inline-flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 font-medium"
                >
                  <Clock className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
                  {formatLocalDateTime(rem.triggerAt)}
                </span>

                <div className="flex items-center gap-2">
                  {!readOnly && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleSnooze(rem, '1h')}
                        title="Posponer 1 hora"
                        className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 transition"
                      >
                        +1h
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSnooze(rem, 'tomorrow9')}
                        title="Posponer a mañana 9:00"
                        className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 transition"
                      >
                        Mañana
                      </button>
                    </div>
                  )}

                  <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                    {(rem.channel === 'EMAIL' || rem.channel === 'BOTH') && (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    {(rem.channel === 'TELEGRAM' || rem.channel === 'BOTH') && (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {CHANNEL_OPTIONS.find((c) => c.key === rem.channel)?.label}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Linear-style Composer Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-[540px] rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800/80">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {editing ? 'Editar recordatorio' : 'Nuevo recordatorio'}
              </span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="px-5 pt-4 pb-3 space-y-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="¿Qué te tengo que recordar?"
                  className="w-full bg-transparent text-lg font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Detalle opcional para el aviso..."
                  className="w-full bg-transparent text-sm text-zinc-700 dark:text-zinc-300 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="px-5 py-4 bg-zinc-50 dark:bg-zinc-950/50 border-t border-zinc-200 dark:border-zinc-800/80 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-medium text-zinc-500">
                      Cuándo disparar
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          ['in15m', '+15 min'],
                          ['in1h', '+1 hora'],
                          ['today19', 'Hoy 19h'],
                          ['tomorrow9', 'Mañana 9h'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTriggerStr(getQuickTrigger(key))}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 transition"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="datetime-local"
                    required
                    value={triggerStr}
                    onChange={(e) => setTriggerStr(e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90 px-3 py-2 text-xs sm:text-sm text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-500 transition"
                  />
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-zinc-500 mb-2">
                    Canal de envío
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90">
                    {CHANNEL_OPTIONS.map((opt) => {
                      const active = channel === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setChannel(opt.key)}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                            active
                              ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 shadow-sm'
                              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                          }`}
                        >
                          {opt.key === 'EMAIL' && (
                            <Mail className="w-3.5 h-3.5" />
                          )}
                          {opt.key === 'TELEGRAM' && (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          {opt.key === 'BOTH' && (
                            <Bell className="w-3.5 h-3.5" />
                          )}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {(channel === 'TELEGRAM' || channel === 'BOTH') &&
                    !telegramChatId && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-amber-500/15 dark:bg-amber-500/10 border border-amber-500/25 dark:border-amber-500/20 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                        <span>Aún no vinculaste tu Chat ID de Telegram.</span>
                        <button
                          type="button"
                          onClick={onOpenTelegramSettings}
                          className="font-medium underline underline-offset-2 text-amber-950 dark:text-amber-100 hover:opacity-80 flex-shrink-0"
                        >
                          Vincular ahora
                        </button>
                      </div>
                    )}
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-zinc-500 mb-2">
                    Repetición
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90">
                    {RECURRENCE_OPTIONS.map((opt) => {
                      const active = recurrence === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setRecurrence(opt.key)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                            active
                              ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 shadow-sm'
                              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between px-5 py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#141417]">
                <span className="text-[11px] text-zinc-500 truncate pr-2">
                  {channel === 'TELEGRAM'
                    ? telegramChatId
                      ? `Telegram ID: ${telegramChatId}`
                      : 'Falta vincular Telegram'
                    : channel === 'BOTH'
                      ? `${userEmail ?? 'Email'} + Telegram`
                      : userEmail
                        ? `Destino: ${userEmail}`
                        : `Hora local (${localTz})`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg px-3.5 py-2 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !title.trim() || !triggerStr}
                    className="rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-4 py-2 transition disabled:opacity-40"
                  >
                    {saving
                      ? 'Guardando...'
                      : editing
                        ? 'Guardar'
                        : 'Programar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
