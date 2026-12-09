import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckSquare,
  FileText,
  Moon,
  Plus,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { formatLocalDateTime } from '../lib/dates';
import type { Theme } from '../hooks/useTheme';
import type { Note, Reminder, Task, TaskFolder } from '../types';

interface CommandPaletteProps {
  open: boolean;
  readOnly?: boolean;
  theme: Theme;
  folders: TaskFolder[];
  tasks: Task[];
  notes: Note[];
  reminders: Reminder[];
  onClose: () => void;
  onSelectTask: (task: Task) => void;
  onSelectNote: (noteId: string) => void;
  onSelectReminder: (reminder: Reminder) => void;
  onNewTask: () => void;
  onNewReminder: () => void;
  onNewNote: () => void;
  onToggleTheme: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Acciones' | 'Tareas' | 'Notas' | 'Recordatorios';
  label: string;
  subtitle?: string;
  icon: typeof Search;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  readOnly = false,
  theme,
  folders,
  tasks,
  notes,
  reminders,
  onClose,
  onSelectTask,
  onSelectNote,
  onSelectReminder,
  onNewTask,
  onNewReminder,
  onNewNote,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const folderMap = useMemo(() => {
    const map = new Map<string, TaskFolder>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    // Quick actions
    const actions: PaletteItem[] = [];
    if (!readOnly) {
      actions.push(
        {
          id: 'act-new-task',
          group: 'Acciones',
          label: 'Nueva tarea',
          subtitle: 'Crear una tarea en tu tablero',
          icon: Plus,
          onSelect: () => {
            onClose();
            onNewTask();
          },
        },
        {
          id: 'act-new-rem',
          group: 'Acciones',
          label: 'Nuevo recordatorio',
          subtitle: 'Programar aviso por Email o Telegram',
          icon: Bell,
          onSelect: () => {
            onClose();
            onNewReminder();
          },
        },
        {
          id: 'act-new-note',
          group: 'Acciones',
          label: 'Nueva nota',
          subtitle: 'Crear nota en Markdown',
          icon: FileText,
          onSelect: () => {
            onClose();
            onNewNote();
          },
        }
      );
    }
    actions.push({
      id: 'act-theme',
      group: 'Acciones',
      label: theme === 'dark' ? 'Cambiar a modo día' : 'Cambiar a modo oscuro',
      subtitle: 'Alternar apariencia de la interfaz',
      icon: theme === 'dark' ? Sun : Moon,
      onSelect: () => {
        onToggleTheme();
        onClose();
      },
    });

    actions
      .filter(
        (a) =>
          !q ||
          a.label.toLowerCase().includes(q) ||
          (a.subtitle?.toLowerCase().includes(q) ?? false)
      )
      .forEach((a) => list.push(a));

    // Tasks
    tasks
      .filter((t) => {
        if (!q) return t.status !== 'DONE';
        const folderName = t.folderId ? folderMap.get(t.folderId)?.name ?? '' : '';
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          folderName.toLowerCase().includes(q) ||
          t.subtasks.some((s) => s.title.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 8 : 4)
      .forEach((t) => {
        const folderName = t.folderId ? folderMap.get(t.folderId)?.name : null;
        list.push({
          id: `task-${t.id}`,
          group: 'Tareas',
          label: t.title,
          subtitle: [folderName, t.status, t.priority]
            .filter(Boolean)
            .join(' · '),
          icon: CheckSquare,
          onSelect: () => {
            onClose();
            onSelectTask(t);
          },
        });
      });

    // Notes
    notes
      .filter((n) => {
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 6 : 3)
      .forEach((n) => {
        list.push({
          id: `note-${n.id}`,
          group: 'Notas',
          label: n.title || 'Sin título',
          subtitle:
            n.tags.length > 0
              ? n.tags.map((t) => `#${t}`).join(' ')
              : 'Nota Markdown',
          icon: FileText,
          onSelect: () => {
            onClose();
            onSelectNote(n.id);
          },
        });
      });

    // Reminders
    reminders
      .filter((r) => {
        if (!q) return r.status === 'PENDING';
        return (
          r.title.toLowerCase().includes(q) ||
          r.message.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 6 : 3)
      .forEach((r) => {
        list.push({
          id: `rem-${r.id}`,
          group: 'Recordatorios',
          label: r.title,
          subtitle: `${formatLocalDateTime(r.triggerAt)} · ${r.channel}`,
          icon: Bell,
          onSelect: () => {
            onClose();
            onSelectReminder(r);
          },
        });
      });

    return list;
  }, [
    query,
    readOnly,
    theme,
    tasks,
    notes,
    reminders,
    folderMap,
    onClose,
    onNewTask,
    onNewReminder,
    onNewNote,
    onToggleTheme,
    onSelectTask,
    onSelectNote,
    onSelectReminder,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (items.length > 0 ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) =>
          items.length > 0 ? (i - 1 + items.length) % items.length : 0
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  const groups: Array<PaletteItem['group']> = [
    'Acciones',
    'Tareas',
    'Notas',
    'Recordatorios',
  ];

  let runningIdx = -1;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-3 sm:px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] rounded-2xl bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800/80">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tareas, notas, recordatorios o acciones..."
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10">
              Sin resultados para &ldquo;{query}&rdquo;
            </p>
          ) : (
            groups.map((group) => {
              const groupItems = items.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    {group}
                  </p>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      runningIdx++;
                      const currentIdx = runningIdx;
                      const isActive = currentIdx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          onClick={item.onSelect}
                          className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition ${
                            isActive
                              ? 'bg-zinc-100 dark:bg-zinc-800/90 text-zinc-950 dark:text-zinc-100'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
                          }`}
                        >
                          <Icon className="w-4 h-4 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-medium truncate">
                              {item.label}
                            </p>
                            {item.subtitle && (
                              <p className="text-[11px] text-zinc-500 truncate">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-zinc-200 dark:border-zinc-800/80 text-[11px] text-zinc-400 dark:text-zinc-500">
          <span>↑↓ navegar · Enter abrir</span>
          <span>Esc cerrar</span>
        </div>
      </div>
    </div>
  );
}
