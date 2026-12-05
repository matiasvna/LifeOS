import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { toDate, toUtcTimestamp } from '../lib/dates';
import type {
  FolderColor,
  Note,
  NoteInput,
  Reminder,
  ReminderInput,
  Task,
  TaskFolder,
  TaskFolderInput,
  TaskInput,
} from '../types';

const DEMO_DATA_KEY = 'lifeos_demo_data_v2';
const DEMO_TELEGRAM_KEY = 'lifeos_demo_telegram_chat_id';

function createInitialDemoData(): {
  folders: TaskFolder[];
  tasks: Task[];
  notes: Note[];
  reminders: Reminder[];
} {
  const now = new Date();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  return {
    folders: [
      { id: 'folder-personal', name: 'Personal', color: 'emerald', createdAt: yesterday },
      { id: 'folder-trabajo', name: 'Trabajo', color: 'sky', createdAt: yesterday },
      { id: 'folder-casa', name: 'Casa', color: 'amber', createdAt: yesterday },
    ],
    tasks: [
      {
        id: 'demo-task-1',
        title: 'Organizar prioridades de la semana',
        description: '- Revisar pendientes\n- Definir bloques de foco',
        status: 'DOING',
        priority: 'HIGH',
        folderId: 'folder-trabajo',
        dueDate: inTwoHours,
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'demo-task-2',
        title: 'Comprar café y frutas',
        description: '',
        status: 'TODO',
        priority: 'MEDIUM',
        folderId: 'folder-casa',
        dueDate: tomorrow,
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'demo-task-3',
        title: 'Instalar PWA LifeOS en el iPhone',
        description:
          'Abrir desde Safari → Compartir → **Agregar a pantalla de inicio**.',
        status: 'TODO',
        priority: 'LOW',
        folderId: 'folder-personal',
        dueDate: inThreeDays,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'demo-task-4',
        title: 'Configurar Cloudflare Worker',
        description: 'Cron cada 1 minuto conectado a Firestore y Resend.',
        status: 'DONE',
        priority: 'HIGH',
        folderId: 'folder-trabajo',
        dueDate: yesterday,
        createdAt: yesterday,
        updatedAt: now,
      },
    ],
    notes: [
      {
        id: 'demo-note-1',
        title: 'Checklist personal',
        content:
          '# Ideas\n\n> Mantener todo simple y ordenado.\n\n- [x] Armar carpetas por área de vida\n- [ ] Instalar en iPhone como PWA',
        tags: ['lifeos', 'personal'],
        pinned: true,
        createdAt: yesterday,
        updatedAt: now,
      },
    ],
    reminders: [
      {
        id: 'demo-rem-1',
        recipientEmail: 'demo@ejemplo.com',
        targetId: 'demo-task-1',
        targetType: 'TASK',
        title: 'Revisar pendientes de la semana',
        message: 'Elegí 3 prioridades para cerrar hoy.',
        triggerAt: inTwoHours,
        status: 'PENDING',
        channel: 'EMAIL',
        recurrence: 'NONE',
        createdAt: now,
      },
      {
        id: 'demo-rem-2',
        recipientEmail: 'demo@ejemplo.com',
        targetType: 'STANDALONE',
        title: 'Check-in diario de foco',
        message: 'Revisar tareas en curso.',
        triggerAt: tomorrow,
        status: 'PENDING',
        channel: 'EMAIL',
        recurrence: 'DAILY',
        createdAt: now,
      },
    ],
  };
}

function loadDemoData() {
  try {
    const raw = localStorage.getItem(DEMO_DATA_KEY);
    if (!raw) return createInitialDemoData();
    const parsed = JSON.parse(raw) as {
      folders?: Array<Record<string, unknown>>;
      tasks: Array<Record<string, unknown>>;
      notes: Array<Record<string, unknown>>;
      reminders: Array<Record<string, unknown>>;
    };
    return {
      folders: (parsed.folders ?? []).map((f) => ({
        id: String(f.id ?? ''),
        name: String(f.name ?? ''),
        color: (f.color as FolderColor) ?? 'zinc',
        createdAt: toDate(f.createdAt) ?? new Date(),
      })),
      tasks: parsed.tasks.map((t) => ({
        ...(t as unknown as Task),
        folderId: t.folderId ? String(t.folderId) : null,
        dueDate: toDate(t.dueDate),
        createdAt: toDate(t.createdAt) ?? new Date(),
        updatedAt: toDate(t.updatedAt) ?? new Date(),
      })),
      notes: parsed.notes.map((n) => ({
        ...(n as unknown as Note),
        createdAt: toDate(n.createdAt) ?? new Date(),
        updatedAt: toDate(n.updatedAt) ?? new Date(),
      })),
      reminders: parsed.reminders.map((r) => ({
        ...(r as unknown as Reminder),
        triggerAt: toDate(r.triggerAt) ?? new Date(),
        createdAt: toDate(r.createdAt) ?? new Date(),
      })),
    };
  } catch {
    return createInitialDemoData();
  }
}

function saveDemoData(data: {
  folders: TaskFolder[];
  tasks: Task[];
  notes: Note[];
  reminders: Reminder[];
}) {
  localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(data));
}

/**
 * Multi-tenant data layer:
 * - Folders, Tasks, and Notes live in isolated per-user subcollections:
 *   `/users/{uid}/folders`, `/users/{uid}/tasks`, `/users/{uid}/notes`
 * - Reminders live in root `/reminders` tagged with `userId` & `recipientEmail`
 *   so the Cloudflare Worker can run a single Cron query for all tenants.
 */
export function useLifeOSData(
  user: User | null,
  enabled: boolean,
  demoMode: boolean
) {
  const [folders, setFolders] = useState<TaskFolder[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [telegramChatId, setTelegramChatId] = useState<string>('');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const uid = user?.uid ?? null;
  const userEmail = user?.email?.trim().toLowerCase() ?? null;

  useEffect(() => {
    if (!enabled) {
      setFolders([]);
      setTasks([]);
      setNotes([]);
      setReminders([]);
      setTelegramChatId('');
      setLoading(false);
      return;
    }

    if (demoMode || !db || !uid) {
      const initial = loadDemoData();
      setFolders(initial.folders);
      setTasks(initial.tasks);
      setNotes(initial.notes);
      setReminders(initial.reminders);
      setTelegramChatId(localStorage.getItem(DEMO_TELEGRAM_KEY) ?? '');
      setSyncError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setSyncError(null);

    const foldersQuery = query(
      collection(db, 'users', uid, 'folders'),
      orderBy('createdAt', 'asc')
    );
    const tasksQuery = query(
      collection(db, 'users', uid, 'tasks'),
      orderBy('createdAt', 'desc')
    );
    const notesQuery = query(
      collection(db, 'users', uid, 'notes'),
      orderBy('updatedAt', 'desc')
    );
    // Filter strictly by userId and sort in memory (no composite index delay)
    const remindersQuery = query(
      collection(db, 'reminders'),
      where('userId', '==', uid)
    );

    const unsubFolders = onSnapshot(
      foldersQuery,
      (snapshot) => {
        const next: TaskFolder[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            color: (data.color as FolderColor) ?? 'zinc',
            createdAt: toDate(data.createdAt) ?? new Date(),
          };
        });
        setFolders(next);
      },
      (err) => {
        setSyncError(`Error sincronizando carpetas: ${err.message}`);
      }
    );

    const unsubTasks = onSnapshot(
      tasksQuery,
      (snapshot) => {
        const next: Task[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            description: String(data.description ?? ''),
            status: (data.status as Task['status']) ?? 'TODO',
            priority: (data.priority as Task['priority']) ?? 'MEDIUM',
            folderId: data.folderId ? String(data.folderId) : null,
            dueDate: toDate(data.dueDate),
            createdAt: toDate(data.createdAt) ?? new Date(),
            updatedAt: toDate(data.updatedAt) ?? new Date(),
          };
        });
        setTasks(next);
        setLoading(false);
      },
      (err) => {
        setSyncError(`Error sincronizando tareas: ${err.message}`);
        setLoading(false);
      }
    );

    const unsubNotes = onSnapshot(
      notesQuery,
      (snapshot) => {
        const next: Note[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            content: String(data.content ?? ''),
            tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
            pinned: Boolean(data.pinned),
            createdAt: toDate(data.createdAt) ?? new Date(),
            updatedAt: toDate(data.updatedAt) ?? new Date(),
          };
        });
        setNotes(next);
      },
      (err) => {
        setSyncError(`Error sincronizando notas: ${err.message}`);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'users', uid, 'settings', 'notifications'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setTelegramChatId(
            data.telegramChatId ? String(data.telegramChatId) : ''
          );
        } else {
          setTelegramChatId('');
        }
      },
      () => undefined
    );

    const unsubReminders = onSnapshot(
      remindersQuery,
      (snapshot) => {
        const next: Reminder[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: data.userId ? String(data.userId) : undefined,
              recipientEmail: data.recipientEmail
                ? String(data.recipientEmail)
                : undefined,
              recipientTelegramChatId: data.recipientTelegramChatId
                ? String(data.recipientTelegramChatId)
                : undefined,
              targetId: data.targetId ? String(data.targetId) : undefined,
              targetType:
                (data.targetType as Reminder['targetType']) ?? 'STANDALONE',
              title: String(data.title ?? ''),
              message: String(data.message ?? ''),
              triggerAt: toDate(data.triggerAt) ?? new Date(),
              status: (data.status as Reminder['status']) ?? 'PENDING',
              channel: (data.channel as Reminder['channel']) ?? 'EMAIL',
              recurrence: (data.recurrence as Reminder['recurrence']) ?? 'NONE',
              createdAt: toDate(data.createdAt) ?? new Date(),
            };
          })
          .sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime());
        setReminders(next);
      },
      (err) => {
        setSyncError(`Error sincronizando recordatorios: ${err.message}`);
      }
    );

    return () => {
      unsubFolders();
      unsubTasks();
      unsubNotes();
      unsubSettings();
      unsubReminders();
    };
  }, [enabled, demoMode, uid]);

  const persistDemo = (
    nextFolders: TaskFolder[],
    nextTasks: Task[],
    nextNotes: Note[],
    nextReminders: Reminder[]
  ) => {
    saveDemoData({
      folders: nextFolders,
      tasks: nextTasks,
      notes: nextNotes,
      reminders: nextReminders,
    });
  };

  // --- FOLDERS CRUD ---
  const createFolder = async (input: TaskFolderInput): Promise<string> => {
    const now = new Date();
    if (demoMode || !db || !uid) {
      const id = `folder-${crypto.randomUUID()}`;
      const created: TaskFolder = {
        id,
        name: input.name.trim(),
        color: input.color,
        createdAt: now,
      };
      const next = [...folders, created];
      setFolders(next);
      persistDemo(next, tasks, notes, reminders);
      return id;
    }

    const ref = await addDoc(collection(db, 'users', uid, 'folders'), {
      name: input.name.trim(),
      color: input.color,
      createdAt: Timestamp.fromDate(now),
    });
    return ref.id;
  };

  const deleteFolder = async (id: string) => {
    if (demoMode || !db || !uid) {
      const nextFolders = folders.filter((f) => f.id !== id);
      const nextTasks = tasks.map((t) =>
        t.folderId === id ? { ...t, folderId: null } : t
      );
      setFolders(nextFolders);
      setTasks(nextTasks);
      persistDemo(nextFolders, nextTasks, notes, reminders);
      return;
    }

    const firestore = db;
    const ownerUid = uid;
    await deleteDoc(doc(firestore, 'users', ownerUid, 'folders', id));
    const affected = tasks.filter((t) => t.folderId === id);
    await Promise.all(
      affected.map((t) =>
        updateDoc(doc(firestore, 'users', ownerUid, 'tasks', t.id), {
          folderId: null,
          updatedAt: Timestamp.fromDate(new Date()),
        })
      )
    );
  };

  // --- TASKS CRUD ---
  const createTask = async (input: TaskInput) => {
    const now = new Date();
    const folderId = input.folderId ?? null;
    if (demoMode || !db || !uid) {
      const created: Task = {
        id: `task-${crypto.randomUUID()}`,
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        folderId,
        dueDate: input.dueDate,
        createdAt: now,
        updatedAt: now,
      };
      const next = [created, ...tasks];
      setTasks(next);
      persistDemo(folders, next, notes, reminders);
      return;
    }

    await addDoc(collection(db, 'users', uid, 'tasks'), {
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      folderId,
      dueDate: toUtcTimestamp(input.dueDate),
      createdAt: Timestamp.fromDate(now),
      updatedAt: Timestamp.fromDate(now),
    });
  };

  const updateTask = async (id: string, patch: Partial<TaskInput>) => {
    const now = new Date();
    if (demoMode || !db || !uid) {
      const next = tasks.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: now } : t
      );
      setTasks(next);
      persistDemo(folders, next, notes, reminders);
      return;
    }

    const payload: Record<string, unknown> = {
      updatedAt: Timestamp.fromDate(now),
    };
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.description !== undefined) payload.description = patch.description;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if (patch.folderId !== undefined) payload.folderId = patch.folderId;
    if (patch.dueDate !== undefined) {
      payload.dueDate = toUtcTimestamp(patch.dueDate);
    }

    await updateDoc(doc(db, 'users', uid, 'tasks', id), payload);
  };

  const deleteTask = async (id: string) => {
    if (demoMode || !db || !uid) {
      const next = tasks.filter((t) => t.id !== id);
      setTasks(next);
      persistDemo(folders, next, notes, reminders);
      return;
    }
    await deleteDoc(doc(db, 'users', uid, 'tasks', id));
  };

  // --- NOTES CRUD ---
  const createNote = async (input: NoteInput): Promise<string> => {
    const now = new Date();
    if (demoMode || !db || !uid) {
      const id = `note-${crypto.randomUUID()}`;
      const created: Note = {
        id,
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      const next = [created, ...notes];
      setNotes(next);
      persistDemo(folders, tasks, next, reminders);
      return id;
    }

    const ref = await addDoc(collection(db, 'users', uid, 'notes'), {
      title: input.title,
      content: input.content,
      tags: input.tags,
      pinned: input.pinned,
      createdAt: Timestamp.fromDate(now),
      updatedAt: Timestamp.fromDate(now),
    });
    return ref.id;
  };

  const updateNote = async (id: string, patch: Partial<NoteInput>) => {
    const now = new Date();
    if (demoMode || !db || !uid) {
      const next = notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: now } : n
      );
      setNotes(next);
      persistDemo(folders, tasks, next, reminders);
      return;
    }

    await updateDoc(doc(db, 'users', uid, 'notes', id), {
      ...patch,
      updatedAt: Timestamp.fromDate(now),
    });
  };

  const deleteNote = async (id: string) => {
    if (demoMode || !db || !uid) {
      const next = notes.filter((n) => n.id !== id);
      setNotes(next);
      persistDemo(folders, tasks, next, reminders);
      return;
    }
    await deleteDoc(doc(db, 'users', uid, 'notes', id));
  };

  // --- USER NOTIFICATION SETTINGS ---
  const saveTelegramChatId = async (chatId: string) => {
    const cleaned = chatId.trim();
    if (demoMode || !db || !uid) {
      setTelegramChatId(cleaned);
      localStorage.setItem(DEMO_TELEGRAM_KEY, cleaned);
      return;
    }

    await setDoc(
      doc(db, 'users', uid, 'settings', 'notifications'),
      {
        telegramChatId: cleaned,
        updatedAt: Timestamp.fromDate(new Date()),
      },
      { merge: true }
    );
  };

  // --- REMINDERS CRUD (Root collection with strict userId + recipientEmail) ---
  const createReminder = async (input: ReminderInput) => {
    const now = new Date();
    if (demoMode || !db || !uid || !userEmail) {
      const created: Reminder = {
        id: `rem-${crypto.randomUUID()}`,
        recipientEmail: userEmail ?? 'demo@ejemplo.com',
        recipientTelegramChatId: telegramChatId || undefined,
        ...input,
        createdAt: now,
      };
      const next = [...reminders, created].sort(
        (a, b) => a.triggerAt.getTime() - b.triggerAt.getTime()
      );
      setReminders(next);
      persistDemo(folders, tasks, notes, next);
      return;
    }

    const payload: Record<string, unknown> = {
      userId: uid,
      recipientEmail: userEmail,
      targetType: input.targetType,
      title: input.title,
      message: input.message,
      triggerAt: Timestamp.fromDate(input.triggerAt),
      status: input.status,
      channel: input.channel,
      recurrence: input.recurrence,
      createdAt: Timestamp.fromDate(now),
    };
    if (telegramChatId) {
      payload.recipientTelegramChatId = telegramChatId;
    }
    if (input.targetId) {
      payload.targetId = input.targetId;
    }

    await addDoc(collection(db, 'reminders'), payload);
  };

  const updateReminder = async (id: string, patch: Partial<ReminderInput>) => {
    if (demoMode || !db || !uid || !userEmail) {
      const next = reminders
        .map((r) => (r.id === id ? { ...r, ...patch } : r))
        .sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime());
      setReminders(next);
      persistDemo(folders, tasks, notes, next);
      return;
    }

    const payload: Record<string, unknown> = {
      userId: uid,
      recipientEmail: userEmail,
    };
    if (telegramChatId) {
      payload.recipientTelegramChatId = telegramChatId;
    }
    if (patch.targetId !== undefined) payload.targetId = patch.targetId;
    if (patch.targetType !== undefined) payload.targetType = patch.targetType;
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.message !== undefined) payload.message = patch.message;
    if (patch.triggerAt !== undefined) {
      payload.triggerAt = Timestamp.fromDate(patch.triggerAt);
    }
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.channel !== undefined) payload.channel = patch.channel;
    if (patch.recurrence !== undefined) payload.recurrence = patch.recurrence;

    await updateDoc(doc(db, 'reminders', id), payload);
  };

  const deleteReminder = async (id: string) => {
    if (demoMode || !db) {
      const next = reminders.filter((r) => r.id !== id);
      setReminders(next);
      persistDemo(folders, tasks, notes, next);
      return;
    }
    await deleteDoc(doc(db, 'reminders', id));
  };

  return {
    folders,
    tasks,
    notes,
    reminders,
    telegramChatId,
    loading,
    syncError,
    saveTelegramChatId,
    createFolder,
    deleteFolder,
    createTask,
    updateTask,
    deleteTask,
    createNote,
    updateNote,
    deleteNote,
    createReminder,
    updateReminder,
    deleteReminder,
  };
}
