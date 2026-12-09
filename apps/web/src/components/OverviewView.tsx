import { useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  CornerDownLeft,
  EyeOff,
  FileText,
  ListChecks,
  Pin,
  Plus,
} from 'lucide-react';
import {
  formatLocalDateTime,
  formatLocalTime,
  isSameLocalDay,
} from '../lib/dates';
import type {
  FolderColor,
  NavSection,
  Note,
  Reminder,
  Task,
  TaskFolder,
  TaskInput,
} from '../types';

interface OverviewViewProps {
  folders: TaskFolder[];
  tasks: Task[];
  notes: Note[];
  reminders: Reminder[];
  readOnly?: boolean;
  onNavigate: (section: NavSection) => void;
  onQuickCreateTask: (input: TaskInput) => Promise<string>;
  onOpenNewTaskModal: () => void;
  onOpenNewReminderModal: () => void;
  onToggleTaskDone: (task: Task) => void;
}

const HIDDEN_FOLDERS_KEY = 'lifeos_overview_hidden_folders_v1';

const FOLDER_DOT: Record<FolderColor, string> = {
  zinc: 'bg-zinc-400',
  emerald: 'bg-emerald-500 dark:bg-emerald-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  violet: 'bg-violet-500 dark:bg-violet-400',
};

function loadHiddenFolders(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function OverviewView({
  folders,
  tasks,
  notes,
  reminders,
  readOnly = false,
  onNavigate,
  onQuickCreateTask,
  onOpenNewTaskModal,
  onOpenNewReminderModal,
  onToggleTaskDone,
}: OverviewViewProps) {
  const [hiddenFolderIds, setHiddenFolderIds] =
    useState<string[]>(loadHiddenFolders);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickFolderId, setQuickFolderId] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);

  const folderMap = useMemo(() => {
    const map = new Map<string, TaskFolder>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const hiddenSet = useMemo(() => new Set(hiddenFolderIds), [hiddenFolderIds]);

  const toggleFolderVisibility = (folderId: string) => {
    setHiddenFolderIds((prev) => {
      const next = prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId];
      localStorage.setItem(HIDDEN_FOLDERS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const showAllFolders = () => {
    setHiddenFolderIds([]);
    localStorage.setItem(HIDDEN_FOLDERS_KEY, JSON.stringify([]));
  };

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || readOnly || quickSaving) return;
    setQuickSaving(true);
    try {
      const validFolderId =
        quickFolderId && folderMap.has(quickFolderId) ? quickFolderId : null;
      await onQuickCreateTask({
        title,
        description: '',
        status: 'TODO',
        priority: 'MEDIUM',
        folderId: validFolderId,
        subtasks: [],
        dueDate: null,
      });
      setQuickTitle('');
    } finally {
      setQuickSaving(false);
    }
  };

  const today = new Date();
  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'DONE'),
    [tasks]
  );

  const visibleActiveTasks = useMemo(
    () =>
      activeTasks.filter((t) => {
        if (!t.folderId) return true;
        return !hiddenSet.has(t.folderId);
      }),
    [activeTasks, hiddenSet]
  );

  const activeHiddenCount = folders.filter((f) => hiddenSet.has(f.id)).length;

  const todayTasks = tasks.filter(
    (t) => t.dueDate && isSameLocalDay(t.dueDate, today)
  );
  const pendingReminders = reminders.filter((r) => r.status === 'PENDING');
  const pinnedNotes = notes.filter((n) => n.pinned);

  const greeting = (() => {
    const hour = today.getHours();
    if (hour < 12) return 'Buen día';
    if (hour < 20) return 'Buenas tardes';
    return 'Buenas noches';
  })();

  const formattedToday = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(today);

  const visibleFolders = folders.filter((f) => !hiddenSet.has(f.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium capitalize text-zinc-500">
            {formattedToday}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight mt-0.5">
            {greeting}
          </h1>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenNewTaskModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-3.5 py-2 transition"
            >
              <Plus className="w-4 h-4" />
              Nueva tarea
            </button>
            <button
              type="button"
              onClick={onOpenNewReminderModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-[#111113] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs sm:text-sm px-3.5 py-2 transition shadow-sm dark:shadow-none"
            >
              <Bell className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
              Recordatorio
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 transition shadow-sm dark:shadow-none"
        >
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Tareas activas</span>
            <CheckCircle2 className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          </div>
          <p className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {visibleActiveTasks.length}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            {activeHiddenCount > 0
              ? `${activeTasks.length} totales (${activeHiddenCount} oculta${activeHiddenCount > 1 ? 's' : ''})`
              : `${todayTasks.length} vencen hoy`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reminders')}
          className="text-left rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 transition shadow-sm dark:shadow-none"
        >
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Recordatorios</span>
            <Bell className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          </div>
          <p className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {pendingReminders.length}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Pendientes</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('notes')}
          className="text-left rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 transition shadow-sm dark:shadow-none"
        >
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Notas</span>
            <FileText className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          </div>
          <p className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {notes.length}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            {pinnedNotes.length} fijadas
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="text-left rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 p-4 transition shadow-sm dark:shadow-none"
        >
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Agenda hoy</span>
            <CalendarIcon className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          </div>
          <p className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {todayTasks.length +
              pendingReminders.filter((r) => isSameLocalDay(r.triggerAt, today))
                .length}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Eventos</p>
        </button>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-5 shadow-sm dark:shadow-none">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Tareas pendientes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition"
            >
              Ver todas →
            </button>
          </div>

          {/* 1-line Quick Task Capture */}
          {!readOnly && (
            <form onSubmit={handleQuickAdd} className="mb-3.5">
              <div className="flex items-center gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus-within:border-zinc-400 dark:focus-within:border-zinc-600 px-3 py-2 transition">
                <Plus className="w-4 h-4 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Agregar tarea rápida y apretar Enter..."
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />
                {visibleFolders.length > 0 && (
                  <div className="hidden sm:flex items-center gap-1 flex-shrink-0">
                    {visibleFolders.slice(0, 4).map((f) => {
                      const active = quickFolderId === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            setQuickFolderId(active ? null : f.id)
                          }
                          title={`Asignar a ${f.name}`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border transition ${
                            active
                              ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                              : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${FOLDER_DOT[f.color]}`}
                          />
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={!quickTitle.trim() || quickSaving}
                  title="Guardar tarea"
                  className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-30 transition"
                >
                  <CornerDownLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}

          {folders.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800/70">
              {folders.map((folder) => {
                const isHidden = hiddenSet.has(folder.id);
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => toggleFolderVisibility(folder.id)}
                    title={
                      isHidden
                        ? `Mostrar tareas de ${folder.name}`
                        : `Ocultar tareas de ${folder.name}`
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                      isHidden
                        ? 'bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800/60 text-zinc-400 dark:text-zinc-600 line-through'
                        : 'bg-zinc-100/80 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    {isHidden ? (
                      <EyeOff className="w-3 h-3 text-zinc-400 dark:text-zinc-600" />
                    ) : (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${FOLDER_DOT[folder.color]}`}
                      />
                    )}
                    {folder.name}
                  </button>
                );
              })}

              {activeHiddenCount > 0 && (
                <button
                  type="button"
                  onClick={showAllFolders}
                  className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 px-2 py-1 transition"
                >
                  Mostrar todas
                </button>
              )}
            </div>
          )}

          {visibleActiveTasks.length === 0 ? (
            <p className="text-sm text-zinc-500 py-8 text-center">
              {activeTasks.length > 0 && activeHiddenCount > 0
                ? 'No hay tareas visibles en las carpetas activas.'
                : 'Todo al día.'}
            </p>
          ) : (
            <div className="space-y-2">
              {visibleActiveTasks.slice(0, 8).map((task) => {
                const folder = task.folderId
                  ? folderMap.get(task.folderId)
                  : undefined;
                const doneSubtasks = task.subtasks.filter((s) => s.done).length;

                return (
                  <div
                    key={task.id}
                    className="flex items-center gap-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/90 border border-zinc-200/80 dark:border-zinc-800/70 px-3.5 py-3 hover:border-zinc-300 dark:hover:border-zinc-700 transition"
                  >
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => !readOnly && onToggleTaskDone(task)}
                      aria-label="Completar tarea"
                      className="w-4 h-4 rounded-full border border-zinc-400 dark:border-zinc-600 hover:border-emerald-500 dark:hover:border-emerald-400 flex-shrink-0 transition disabled:opacity-50 disabled:cursor-default disabled:hover:border-zinc-400 dark:disabled:hover:border-zinc-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {task.title}
                        </p>
                        {folder && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex-shrink-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${FOLDER_DOT[folder.color]}`}
                            />
                            {folder.name}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-zinc-500 flex-wrap">
                        <span
                          className={
                            task.priority === 'HIGH'
                              ? 'text-rose-600 dark:text-rose-400'
                              : task.priority === 'MEDIUM'
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-zinc-500 dark:text-zinc-400'
                          }
                        >
                          {task.priority}
                        </span>
                        <span>·</span>
                        <span>{task.status}</span>
                        {task.subtasks.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <ListChecks className="w-3 h-3" />
                              {doneSubtasks}/{task.subtasks.length}
                            </span>
                          </>
                        )}
                        {task.dueDate && (
                          <>
                            <span>·</span>
                            <span>{formatLocalDateTime(task.dueDate)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-5 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Próximos avisos
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition"
              >
                Ver todos →
              </button>
            </div>

            {pendingReminders.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Sin recordatorios pendientes.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingReminders.slice(0, 4).map((rem) => (
                  <div
                    key={rem.id}
                    className="rounded-xl bg-zinc-50/80 dark:bg-zinc-950/90 border border-zinc-200/80 dark:border-zinc-800/70 p-3"
                  >
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {rem.title}
                    </p>
                    <div className="flex items-center justify-between mt-1.5 text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                        <Clock className="w-3 h-3 text-zinc-400 dark:text-zinc-500" />
                        {isSameLocalDay(rem.triggerAt, today)
                          ? `Hoy ${formatLocalTime(rem.triggerAt)}`
                          : formatLocalDateTime(rem.triggerAt)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-400 text-[10px]">
                        {rem.channel}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {pinnedNotes.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-5 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 text-zinc-400" />
                  Notas fijadas
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('notes')}
                  className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition"
                >
                  Abrir →
                </button>
              </div>
              <div className="space-y-2">
                {pinnedNotes.slice(0, 3).map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onNavigate('notes')}
                    className="w-full text-left rounded-xl bg-zinc-50/80 dark:bg-zinc-950/90 border border-zinc-200/80 dark:border-zinc-800/70 hover:border-zinc-300 dark:hover:border-zinc-700 p-3 transition"
                  >
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {note.title || 'Sin título'}
                    </p>
                    <p className="text-[11px] text-zinc-500 line-clamp-2 mt-1">
                      {note.content}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
