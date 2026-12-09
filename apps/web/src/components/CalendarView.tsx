import { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import {
  formatLocalDate,
  formatLocalTime,
  isSameLocalDay,
  startOfLocalDay,
} from '../lib/dates';
import type { Reminder, Task } from '../types';

interface CalendarViewProps {
  tasks: Task[];
  reminders: Reminder[];
  readOnly?: boolean;
  onQuickReminderForDay: (day: Date) => void;
}

interface CalendarEvent {
  id: string;
  kind: 'TASK' | 'REMINDER';
  title: string;
  date: Date;
  done?: boolean;
  meta: string;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function getMondayStart(date: Date): Date {
  const d = startOfLocalDay(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function CalendarView({
  tasks,
  reminders,
  readOnly = false,
  onQuickReminderForDay,
}: CalendarViewProps) {
  const today = useMemo(() => startOfLocalDay(new Date()), []);
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [cursorDate, setCursorDate] = useState<Date>(today);
  const [selectedDay, setSelectedDay] = useState<Date>(today);

  const events = useMemo<CalendarEvent[]>(() => {
    const taskEvents: CalendarEvent[] = tasks
      .filter((t): t is Task & { dueDate: Date } => Boolean(t.dueDate))
      .map((t) => ({
        id: `task-${t.id}`,
        kind: 'TASK',
        title: t.title,
        date: t.dueDate,
        done: t.status === 'DONE',
        meta: `Tarea · ${t.priority}`,
      }));

    const reminderEvents: CalendarEvent[] = reminders.map((r) => ({
      id: `rem-${r.id}`,
      kind: 'REMINDER',
      title: r.title,
      date: r.triggerAt,
      done: r.status === 'SENT',
      meta: `Recordatorio · ${r.channel}`,
    }));

    return [...taskEvents, ...reminderEvents].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );
  }, [tasks, reminders]);

  const gridDays = useMemo(() => {
    if (viewMode === 'week') {
      const start = getMondayStart(cursorDate);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      });
    }

    const firstOfMonth = new Date(
      cursorDate.getFullYear(),
      cursorDate.getMonth(),
      1
    );
    const start = getMondayStart(firstOfMonth);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate, viewMode]);

  const eventsForSelectedDay = useMemo(
    () => events.filter((ev) => isSameLocalDay(ev.date, selectedDay)),
    [events, selectedDay]
  );

  const navigate = (direction: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + direction);
    } else {
      next.setDate(next.getDate() + direction * 7);
    }
    setCursorDate(next);
  };

  const monthTitle = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
  }).format(cursorDate);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 capitalize tracking-tight">
            {monthTitle}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Tareas con vencimiento y recordatorios programados
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-0.5 text-xs shadow-sm dark:shadow-none">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                viewMode === 'month'
                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Mes
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                viewMode === 'week'
                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Semana
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-0.5 shadow-sm dark:shadow-none">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCursorDate(today);
                setSelectedDay(today);
              }}
              className="px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-3.5 sm:p-5 shadow-sm dark:shadow-none">
          <div className="grid grid-cols-7 mb-2">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="text-center text-[11px] font-medium uppercase tracking-wider text-zinc-500 py-1.5"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {gridDays.map((day) => {
              const isCurrentMonth =
                viewMode === 'week' || day.getMonth() === cursorDate.getMonth();
              const isToday = isSameLocalDay(day, today);
              const isSelected = isSameLocalDay(day, selectedDay);
              const dayEvents = events.filter((ev) =>
                isSameLocalDay(ev.date, day)
              );

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-xl p-1.5 sm:p-2 text-left border transition flex flex-col ${
                    viewMode === 'week'
                      ? 'min-h-[140px]'
                      : 'min-h-[64px] sm:min-h-[84px]'
                  } ${
                    isSelected
                      ? 'bg-zinc-100 dark:bg-zinc-800/80 border-zinc-400 dark:border-zinc-600'
                      : 'bg-zinc-50/70 dark:bg-zinc-950/70 border-zinc-200/80 dark:border-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                  } ${!isCurrentMonth ? 'opacity-35' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] text-zinc-500 hidden sm:inline">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1 w-full overflow-hidden">
                    {dayEvents
                      .slice(0, viewMode === 'week' ? 5 : 2)
                      .map((ev) => (
                        <div
                          key={ev.id}
                          className={`text-[10px] px-1.5 py-0.5 rounded truncate ${
                            ev.kind === 'TASK'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          <span className="hidden sm:inline">{ev.title}</span>
                          <span className="sm:hidden">•</span>
                        </div>
                      ))}
                    {dayEvents.length > (viewMode === 'week' ? 5 : 2) && (
                      <span className="block text-[9px] text-zinc-500 pl-1">
                        +{dayEvents.length - (viewMode === 'week' ? 5 : 2)} más
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-5 flex flex-col shadow-sm dark:shadow-none">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800/80">
            <div>
              <p className="text-[11px] font-medium text-zinc-500">
                Agenda del día
              </p>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 capitalize mt-0.5">
                {formatLocalDate(selectedDay)}
              </h2>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onQuickReminderForDay(selectedDay)}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium text-white dark:text-zinc-100 px-3 py-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Aviso
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2 flex-1">
            {eventsForSelectedDay.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-10">
                Sin eventos para este día.
              </p>
            ) : (
              eventsForSelectedDay.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl bg-zinc-50/80 dark:bg-zinc-950/90 border border-zinc-200/80 dark:border-zinc-800/70 p-3 flex items-start gap-2.5"
                >
                  {ev.kind === 'TASK' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 mt-0.5 flex-shrink-0" />
                  ) : (
                    <Bell className="w-4 h-4 text-zinc-500 dark:text-zinc-400 mt-0.5 flex-shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        ev.done
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {formatLocalTime(ev.date)} · {ev.meta}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
