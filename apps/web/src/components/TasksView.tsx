import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import {
  Bell,
  BellPlus,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Columns3,
  Edit3,
  Folder,
  FolderPlus,
  List,
  ListChecks,
  Mail,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  dateToLocalDateTimeInput,
  formatLocalDateTime,
  localDateTimeInputToDate,
} from '../lib/dates';
import type {
  FolderColor,
  ReminderChannel,
  ReminderInput,
  Subtask,
  Task,
  TaskFolder,
  TaskFolderInput,
  TaskInput,
  TaskPriority,
  TaskStatus,
} from '../types';

interface TasksViewProps {
  folders: TaskFolder[];
  tasks: Task[];
  readOnly?: boolean;
  telegramChatId: string;
  openCreateToken?: number;
  editTaskRequest?: Task | null;
  onClearEditTaskRequest?: () => void;
  onCreateFolder: (input: TaskFolderInput) => Promise<string>;
  onDeleteFolder: (id: string) => Promise<void>;
  onCreate: (input: TaskInput) => Promise<string>;
  onCreateReminder: (input: ReminderInput) => Promise<void>;
  onUpdate: (id: string, patch: Partial<TaskInput>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDeleteBatch: (ids: string[]) => Promise<void>;
  onQuickReminder: (preset: {
    targetId: string;
    targetType: 'TASK';
    title: string;
    triggerAt?: Date | null;
  }) => void;
}

const STATUS_COLUMNS: Array<{
  key: TaskStatus;
  label: string;
  dot: string;
}> = [
  { key: 'TODO', label: 'Por hacer', dot: 'bg-zinc-400 dark:bg-zinc-500' },
  { key: 'DOING', label: 'En curso', dot: 'bg-amber-500 dark:bg-amber-400' },
  { key: 'DONE', label: 'Hecho', dot: 'bg-emerald-500 dark:bg-emerald-400' },
];

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; dot: string; badge: string }
> = {
  LOW: {
    label: 'Baja',
    dot: 'bg-zinc-400',
    badge:
      'text-zinc-600 dark:text-zinc-400 bg-zinc-200/70 dark:bg-zinc-800/80',
  },
  MEDIUM: {
    label: 'Media',
    dot: 'bg-amber-500 dark:bg-amber-400',
    badge:
      'text-amber-700 dark:text-amber-300 bg-amber-500/15 dark:bg-amber-500/10',
  },
  HIGH: {
    label: 'Alta',
    dot: 'bg-rose-500 dark:bg-rose-400',
    badge:
      'text-rose-700 dark:text-rose-300 bg-rose-500/15 dark:bg-rose-500/10',
  },
};

const FOLDER_COLORS: Array<{ key: FolderColor; dot: string; label: string }> = [
  { key: 'zinc', dot: 'bg-zinc-400', label: 'Gris' },
  { key: 'emerald', dot: 'bg-emerald-500 dark:bg-emerald-400', label: 'Verde' },
  { key: 'sky', dot: 'bg-sky-500 dark:bg-sky-400', label: 'Azul' },
  { key: 'amber', dot: 'bg-amber-500 dark:bg-amber-400', label: 'Ámbar' },
  { key: 'rose', dot: 'bg-rose-500 dark:bg-rose-400', label: 'Rosa' },
  { key: 'violet', dot: 'bg-violet-500 dark:bg-violet-400', label: 'Violeta' },
];

function getFolderDot(color: FolderColor): string {
  return FOLDER_COLORS.find((c) => c.key === color)?.dot ?? 'bg-zinc-400';
}

const EMPTY_FORM: {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  folderId: string | null;
  subtasks: Subtask[];
  dueDateStr: string;
  alsoRemind: boolean;
  remindChannel: ReminderChannel;
} = {
  title: '',
  description: '',
  status: 'TODO',
  priority: 'MEDIUM',
  folderId: null,
  subtasks: [],
  dueDateStr: '',
  alsoRemind: false,
  remindChannel: 'EMAIL',
};

function getQuickDatePreset(
  kind: 'none' | 'today19' | 'tomorrow9' | 'nextMon'
): string {
  if (kind === 'none') return '';
  const d = new Date();
  if (kind === 'today19') {
    d.setHours(19, 0, 0, 0);
  } else if (kind === 'tomorrow9') {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  } else if (kind === 'nextMon') {
    const day = d.getDay();
    const diff = day === 0 ? 1 : 8 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(9, 0, 0, 0);
  }
  return dateToLocalDateTimeInput(d);
}

export function TasksView({
  folders,
  tasks,
  readOnly = false,
  telegramChatId,
  openCreateToken = 0,
  editTaskRequest = null,
  onClearEditTaskRequest,
  onCreateFolder,
  onDeleteFolder,
  onCreate,
  onCreateReminder,
  onUpdate,
  onDelete,
  onDeleteBatch,
  onQuickReminder,
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>(
    'ALL'
  );
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');

  // Inline folder creation
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<FolderColor>('emerald');

  // Clear completed confirmation
  const [confirmClearDone, setConfirmClearDone] = useState(false);

  // Drag & Drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  // Composer modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const folderMap = useMemo(() => {
    const map = new Map<string, TaskFolder>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) {
        return false;
      }
      if (selectedFolder === 'UNASSIGNED') {
        return !t.folderId || !folderMap.has(t.folderId);
      }
      if (selectedFolder !== 'ALL') {
        return t.folderId === selectedFolder;
      }
      return true;
    });
  }, [tasks, priorityFilter, selectedFolder, folderMap]);

  const openCreateModal = (defaultStatus: TaskStatus = 'TODO') => {
    if (readOnly) return;
    setEditingTask(null);
    const defaultFolderId =
      selectedFolder !== 'ALL' && selectedFolder !== 'UNASSIGNED'
        ? selectedFolder
        : null;
    setForm({
      ...EMPTY_FORM,
      status: defaultStatus,
      folderId: defaultFolderId,
      remindChannel: telegramChatId ? 'BOTH' : 'EMAIL',
    });
    setNewSubtaskTitle('');
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    if (readOnly) return;
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      folderId: task.folderId ?? null,
      subtasks: task.subtasks.map((s) => ({ ...s })),
      dueDateStr: dateToLocalDateTimeInput(task.dueDate),
      alsoRemind: false,
      remindChannel: telegramChatId ? 'BOTH' : 'EMAIL',
    });
    setNewSubtaskTitle('');
    setModalOpen(true);
  };

  // External triggers (from Overview "Nueva tarea" or Command Palette)
  useEffect(() => {
    if (openCreateToken > 0 && !readOnly) {
      openCreateModal('TODO');
    }
  }, [openCreateToken]);

  useEffect(() => {
    if (editTaskRequest && !readOnly) {
      openEditModal(editTaskRequest);
      onClearEditTaskRequest?.();
    }
  }, [editTaskRequest]);

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const id = await onCreateFolder({
      name: newFolderName.trim(),
      color: newFolderColor,
    });
    setNewFolderName('');
    setAddingFolder(false);
    setSelectedFolder(id);
  };

  const handleDeleteFolder = async (folder: TaskFolder) => {
    if (selectedFolder === folder.id) {
      setSelectedFolder('ALL');
    }
    await onDeleteFolder(folder.id);
  };

  const handleAddSubtaskDraft = () => {
    const title = newSubtaskTitle.trim();
    if (!title) return;
    setForm((prev) => ({
      ...prev,
      subtasks: [
        ...prev.subtasks,
        { id: crypto.randomUUID(), title, done: false },
      ],
    }));
    setNewSubtaskTitle('');
  };

  const handleToggleSubtaskInline = async (task: Task, subtaskId: string) => {
    if (readOnly) return;
    const next = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s
    );
    await onUpdate(task.id, { subtasks: next });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const dueDate = localDateTimeInputToDate(form.dueDateStr);
      const pendingSubtask = newSubtaskTitle.trim();
      const subtasks = pendingSubtask
        ? [
            ...form.subtasks,
            { id: crypto.randomUUID(), title: pendingSubtask, done: false },
          ]
        : form.subtasks;

      const payload: TaskInput = {
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        folderId: form.folderId,
        subtasks,
        dueDate,
      };

      let taskId = editingTask?.id ?? '';
      if (editingTask) {
        await onUpdate(editingTask.id, payload);
      } else {
        taskId = await onCreate(payload);
      }

      if (form.alsoRemind && dueDate) {
        await onCreateReminder({
          targetId: taskId || undefined,
          targetType: 'TASK',
          title: payload.title,
          message: payload.description,
          triggerAt: dueDate,
          status: 'PENDING',
          channel: form.remindChannel,
          recurrence: 'NONE',
        });
      }

      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const cycleStatus = (task: Task) => {
    const order: TaskStatus[] = ['TODO', 'DOING', 'DONE'];
    const next = order[(order.indexOf(task.status) + 1) % order.length];
    void onUpdate(task.id, { status: next });
  };

  // Drag & Drop handlers
  const handleDragStart = (e: DragEvent, taskId: string) => {
    if (readOnly) return;
    setDraggingId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
  };

  const handleDragOverColumn = (e: DragEvent, status: TaskStatus) => {
    if (readOnly) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== status) setDragOverCol(status);
  };

  const handleDropOnColumn = (e: DragEvent, targetStatus: TaskStatus) => {
    e.preventDefault();
    const taskId = draggingId || e.dataTransfer.getData('text/plain');
    setDraggingId(null);
    setDragOverCol(null);
    if (!taskId || readOnly) return;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== targetStatus) {
      void onUpdate(task.id, { status: targetStatus });
    }
  };

  const handleClearCompleted = async () => {
    const doneIds = filteredTasks
      .filter((t) => t.status === 'DONE')
      .map((t) => t.id);
    setConfirmClearDone(false);
    if (doneIds.length > 0) {
      await onDeleteBatch(doneIds);
    }
  };

  const activeTasksCount = (folderKey: string) =>
    tasks.filter((t) => {
      if (t.status === 'DONE') return false;
      if (folderKey === 'ALL') return true;
      if (folderKey === 'UNASSIGNED') {
        return !t.folderId || !folderMap.has(t.folderId);
      }
      return t.folderId === folderKey;
    }).length;

  const renderTaskCard = (task: Task) => {
    const folder = task.folderId ? folderMap.get(task.folderId) : undefined;
    const doneSubs = task.subtasks.filter((s) => s.done).length;

    return (
      <div
        key={task.id}
        draggable={!readOnly && viewMode === 'board'}
        onDragStart={(e) => handleDragStart(e, task.id)}
        onDragEnd={() => {
          setDraggingId(null);
          setDragOverCol(null);
        }}
        className={`group rounded-xl bg-zinc-50/80 dark:bg-zinc-950/90 border border-zinc-200/90 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 p-3.5 transition ${
          !readOnly && viewMode === 'board' ? 'cursor-grab active:cursor-grabbing' : ''
        } ${draggingId === task.id ? 'opacity-45' : ''}`}
      >
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => !readOnly && cycleStatus(task)}
            title={readOnly ? 'Solo lectura' : 'Cambiar estado'}
            className="mt-0.5 text-zinc-400 dark:text-zinc-500 hover:text-emerald-500 dark:hover:text-emerald-400 transition flex-shrink-0 disabled:cursor-default disabled:hover:text-zinc-400 dark:disabled:hover:text-zinc-500"
          >
            {task.status === 'DONE' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            ) : task.status === 'DOING' ? (
              <Clock className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            ) : (
              <Circle className="w-4 h-4" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-medium leading-snug ${
                task.status === 'DONE'
                  ? 'line-through text-zinc-400 dark:text-zinc-500'
                  : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {task.title}
            </p>
            {task.description && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2 whitespace-pre-line">
                {task.description}
              </p>
            )}

            {/* Inline interactive subtasks */}
            {task.subtasks.length > 0 && (
              <div className="mt-2.5 space-y-1">
                {task.subtasks.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    disabled={readOnly}
                    onClick={() => void handleToggleSubtaskInline(task, sub.id)}
                    className="w-full flex items-center gap-2 text-left text-xs group/sub disabled:cursor-default"
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border flex-shrink-0 transition ${
                        sub.done
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-zinc-300 dark:border-zinc-700 group-hover/sub:border-zinc-500'
                      }`}
                    >
                      {sub.done && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span
                      className={`truncate ${
                        sub.done
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {sub.title}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md ${PRIORITY_META[task.priority].badge}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${PRIORITY_META[task.priority].dot}`}
              />
              {PRIORITY_META[task.priority].label}
            </span>

            {folder && selectedFolder === 'ALL' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${getFolderDot(folder.color)}`}
                />
                {folder.name}
              </span>
            )}

            {task.subtasks.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                <ListChecks className="w-3 h-3" />
                {doneSubs}/{task.subtasks.length}
              </span>
            )}

            {task.dueDate && (
              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <Calendar className="w-3 h-3 text-zinc-400 dark:text-zinc-500" />
                {formatLocalDateTime(task.dueDate)}
              </span>
            )}
          </div>

          {!readOnly && (
            <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition">
              <button
                type="button"
                onClick={() =>
                  onQuickReminder({
                    targetId: task.id,
                    targetType: 'TASK',
                    title: task.title,
                    triggerAt: task.dueDate,
                  })
                }
                title="Crear recordatorio"
                className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition"
              >
                <BellPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openEditModal(task)}
                title="Editar"
                className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void onDelete(task.id)}
                title="Eliminar"
                className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Tareas
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {filteredTasks.filter((t) => t.status !== 'DONE').length} pendientes
            {' · '}
            {filteredTasks.filter((t) => t.status === 'DONE').length}{' '}
            completadas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-0.5 text-xs shadow-sm dark:shadow-none">
            {(['ALL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  priorityFilter === p
                    ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {p === 'ALL' ? 'Todas' : PRIORITY_META[p].label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-0.5 shadow-sm dark:shadow-none">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              title="Tablero"
              className={`p-1.5 rounded-md transition ${
                viewMode === 'board'
                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Columns3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="Lista"
              className={`p-1.5 rounded-md transition ${
                viewMode === 'list'
                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={() => openCreateModal('TODO')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-3.5 py-2 transition"
            >
              <Plus className="w-4 h-4" />
              Nueva tarea
            </button>
          )}
        </div>
      </div>

      {/* Folders Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedFolder('ALL')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
            selectedFolder === 'ALL'
              ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
              : 'bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
          }`}
        >
          <Folder className="w-3.5 h-3.5 opacity-70" />
          Todas
          <span className="text-[11px] opacity-65">
            {activeTasksCount('ALL')}
          </span>
        </button>

        {folders.map((folder) => {
          const active = selectedFolder === folder.id;
          return (
            <div
              key={folder.id}
              className={`group inline-flex items-center rounded-lg border transition ${
                active
                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                  : 'bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedFolder(folder.id)}
                className={`inline-flex items-center gap-1.5 pl-3 py-1.5 text-xs font-medium ${
                  readOnly ? 'pr-3' : 'pr-2'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${getFolderDot(folder.color)}`}
                />
                {folder.name}
                <span className="text-[11px] opacity-65">
                  {activeTasksCount(folder.id)}
                </span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => void handleDeleteFolder(folder)}
                  title={`Eliminar carpeta ${folder.name}`}
                  className="pr-2 pl-0.5 py-1.5 opacity-60 hover:opacity-100 hover:text-rose-400 transition"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        {folders.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedFolder('UNASSIGNED')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              selectedFolder === 'UNASSIGNED'
                ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            Sin carpeta
            <span className="text-[11px] opacity-65">
              {activeTasksCount('UNASSIGNED')}
            </span>
          </button>
        )}

        {!readOnly &&
          (addingFolder ? (
            <form
              onSubmit={handleCreateFolder}
              className="inline-flex items-center gap-2 rounded-lg bg-white dark:bg-[#141417] border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 shadow-sm dark:shadow-none"
            >
              <div className="flex items-center gap-1">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setNewFolderColor(c.key)}
                    title={c.label}
                    className={`w-3.5 h-3.5 rounded-full ${c.dot} transition ${
                      newFolderColor === c.key
                        ? 'ring-2 ring-zinc-900 dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-[#141417]'
                        : 'opacity-45 hover:opacity-80'
                    }`}
                  />
                ))}
              </div>
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Nombre..."
                className="w-28 sm:w-36 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40"
              >
                Crear
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingFolder(false);
                  setNewFolderName('');
                }}
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingFolder(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 border border-dashed border-zinc-300 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Nueva carpeta
            </button>
          ))}
      </div>

      {/* Board or List */}
      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.key);
            const isDropTarget = dragOverCol === col.key;

            return (
              <div
                key={col.key}
                onDragOver={(e) => handleDragOverColumn(e, col.key)}
                onDragLeave={() => {
                  if (dragOverCol === col.key) setDragOverCol(null);
                }}
                onDrop={(e) => handleDropOnColumn(e, col.key)}
                className={`rounded-2xl bg-white dark:bg-[#111113] border p-3.5 flex flex-col min-h-[220px] shadow-sm dark:shadow-none transition ${
                  isDropTarget
                    ? 'border-zinc-500 dark:border-zinc-400 ring-2 ring-zinc-400/25'
                    : 'border-zinc-200 dark:border-zinc-800/80'
                }`}
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                      {col.label}
                    </h2>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {colTasks.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {!readOnly && col.key === 'DONE' && colTasks.length > 0 && (
                      confirmClearDone ? (
                        <div className="inline-flex items-center gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => void handleClearCompleted()}
                            className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 font-medium hover:bg-rose-500/25"
                          >
                            Borrar ({colTasks.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearDone(false)}
                            className="px-1.5 py-0.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearDone(true)}
                          title="Limpiar completadas"
                          className="text-[11px] px-2 py-0.5 rounded-md text-zinc-400 dark:text-zinc-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10 transition"
                        >
                          Limpiar
                        </button>
                      )
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => openCreateModal(col.key)}
                        className="p-1 rounded-md text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                        title={`Agregar en ${col.label}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 py-8 text-center text-xs text-zinc-400 dark:text-zinc-600">
                      {isDropTarget ? 'Soltar aquí' : 'Sin tareas'}
                    </div>
                  ) : (
                    colTasks.map(renderTaskCard)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 py-12 text-center text-sm text-zinc-500">
              No hay tareas para mostrar.
            </div>
          ) : (
            filteredTasks.map(renderTaskCard)
          )}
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
          <div className="w-full sm:max-w-[560px] max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800/80 sticky top-0 bg-white dark:bg-[#141417] z-10">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {editingTask ? 'Editar tarea' : 'Nueva tarea'}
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
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Nombre de la tarea..."
                  className="w-full bg-transparent text-lg font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Agregar descripción o notas..."
                  className="w-full bg-transparent text-sm text-zinc-700 dark:text-zinc-300 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none resize-none leading-relaxed"
                />

                {/* Subtasks editor */}
                <div className="pt-2 space-y-1.5">
                  {form.subtasks.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            subtasks: prev.subtasks.map((s) =>
                              s.id === sub.id ? { ...s, done: !s.done } : s
                            ),
                          }))
                        }
                        className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 transition ${
                          sub.done
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-zinc-300 dark:border-zinc-700'
                        }`}
                      >
                        {sub.done && <Check className="w-2.5 h-2.5" />}
                      </button>
                      <span
                        className={`flex-1 truncate ${
                          sub.done
                            ? 'line-through text-zinc-400'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {sub.title}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            subtasks: prev.subtasks.filter(
                              (s) => s.id !== sub.id
                            ),
                          }))
                        }
                        className="p-0.5 text-zinc-400 hover:text-rose-500"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="flex items-center gap-2 pt-1">
                    <ListChecks className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
                    <input
                      type="text"
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubtaskDraft();
                        }
                      }}
                      placeholder="Agregar subtarea (Enter)..."
                      className="flex-1 bg-transparent text-xs text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
                    />
                    {newSubtaskTitle.trim() && (
                      <button
                        type="button"
                        onClick={handleAddSubtaskDraft}
                        className="text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200"
                      >
                        Añadir
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 bg-zinc-50 dark:bg-zinc-950/50 border-t border-zinc-200 dark:border-zinc-800/80 space-y-4">
                {folders.length > 0 && (
                  <div>
                    <span className="block text-[11px] font-medium text-zinc-500 mb-2">
                      Carpeta
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, folderId: null })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          form.folderId === null
                            ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                            : 'bg-white dark:bg-zinc-950 text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        Sin carpeta
                      </button>
                      {folders.map((folder) => {
                        const active = form.folderId === folder.id;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() =>
                              setForm({ ...form, folderId: folder.id })
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                              active
                                ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                                : 'bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${getFolderDot(folder.color)}`}
                            />
                            {folder.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-[11px] font-medium text-zinc-500 mb-2">
                      Estado
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90">
                      {STATUS_COLUMNS.map((col) => {
                        const active = form.status === col.key;
                        return (
                          <button
                            key={col.key}
                            type="button"
                            onClick={() => setForm({ ...form, status: col.key })}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                              active
                                ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 shadow-sm'
                                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${col.dot}`}
                            />
                            <span className="truncate">{col.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-medium text-zinc-500 mb-2">
                      Prioridad
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90">
                      {(['LOW', 'MEDIUM', 'HIGH'] as const).map((p) => {
                        const active = form.priority === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setForm({ ...form, priority: p })}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                              active
                                ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 shadow-sm'
                                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${PRIORITY_META[p].dot}`}
                            />
                            {PRIORITY_META[p].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Date + integrated Reminder toggle */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-500">
                      Fecha límite
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          ['today19', 'Hoy 19h'],
                          ['tomorrow9', 'Mañana 9h'],
                          ['nextMon', 'Próx. lunes'],
                          ['none', 'Limpiar'],
                        ] as const
                      ).map(([presetKey, label]) => (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              dueDateStr: getQuickDatePreset(presetKey),
                            })
                          }
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 transition"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="datetime-local"
                    value={form.dueDateStr}
                    onChange={(e) =>
                      setForm({ ...form, dueDateStr: e.target.value })
                    }
                    className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90 px-3 py-2 text-xs sm:text-sm text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-500 transition"
                  />

                  {form.dueDateStr && (
                    <div className="rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/90 px-3 py-2.5 space-y-2.5">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          <Bell className="w-3.5 h-3.5 text-zinc-500" />
                          Crear recordatorio automático para esta fecha
                        </span>
                        <input
                          type="checkbox"
                          checked={form.alsoRemind}
                          onChange={(e) =>
                            setForm({ ...form, alsoRemind: e.target.checked })
                          }
                          className="w-4 h-4 rounded accent-zinc-900 dark:accent-zinc-100"
                        />
                      </label>

                      {form.alsoRemind && (
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900">
                          {(
                            [
                              ['EMAIL', 'Email'],
                              ['TELEGRAM', 'Telegram'],
                              ['BOTH', 'Ambos'],
                            ] as const
                          ).map(([ch, label]) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() =>
                                setForm({ ...form, remindChannel: ch })
                              }
                              className={`inline-flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium transition ${
                                form.remindChannel === ch
                                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100'
                                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                              }`}
                            >
                              {ch === 'EMAIL' && (
                                <Mail className="w-3 h-3" />
                              )}
                              {ch === 'TELEGRAM' && (
                                <Send className="w-3 h-3" />
                              )}
                              {ch === 'BOTH' && <Bell className="w-3 h-3" />}
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between px-5 py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#141417]">
                <span className="text-[11px] text-zinc-500">
                  Se sincroniza en UTC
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
                    disabled={saving || !form.title.trim()}
                    className="rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-4 py-2 transition disabled:opacity-40"
                  >
                    {saving
                      ? 'Guardando...'
                      : editingTask
                        ? 'Guardar cambios'
                        : 'Crear tarea'}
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
