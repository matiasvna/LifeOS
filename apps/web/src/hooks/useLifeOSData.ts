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
  QuoteSubscription,
  Reminder,
  ReminderInput,
  ScheduledQuoteSlot,
  Subtask,
  Task,
  TaskFolder,
  TaskFolderInput,
  TaskInput,
} from '../types';

/**
 * Pure in-memory, read-only preview dataset for Demo Mode.
 * Contains zero internal details and never writes to Firestore or localStorage.
 */
function createStaticDemoPreview(): {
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
      { id: 'demo-f-personal', name: 'Personal', color: 'emerald', createdAt: yesterday },
      { id: 'demo-f-trabajo', name: 'Trabajo', color: 'sky', createdAt: yesterday },
      { id: 'demo-f-casa', name: 'Casa', color: 'amber', createdAt: yesterday },
    ],
    tasks: [
      {
        id: 'demo-task-1',
        title: 'Preparar presentación del lunes',
        description: '- Revisar métricas principales\n- Ajustar slides finales',
        status: 'DOING',
        priority: 'HIGH',
        folderId: 'demo-f-trabajo',
        subtasks: [
          { id: 'st-1', title: 'Revisar métricas principales', done: true },
          { id: 'st-2', title: 'Ajustar slides finales', done: false },
        ],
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
        folderId: 'demo-f-casa',
        subtasks: [],
        dueDate: tomorrow,
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'demo-task-3',
        title: 'Sacar turno de control anual',
        description: 'Llamar por la mañana para confirmar horario.',
        status: 'TODO',
        priority: 'LOW',
        folderId: 'demo-f-personal',
        subtasks: [],
        dueDate: inThreeDays,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'demo-task-4',
        title: 'Ordenar escritorio',
        description: '',
        status: 'DONE',
        priority: 'LOW',
        folderId: 'demo-f-casa',
        subtasks: [],
        dueDate: yesterday,
        createdAt: yesterday,
        updatedAt: now,
      },
    ],
    notes: [
      {
        id: 'demo-note-1',
        title: 'Objetivos del mes',
        content:
          '# Enfoque\n\n> Menos ruido, más claridad.\n\n- [x] Organizar tareas por carpeta\n- [ ] Mantener rutina de entrenamiento\n- [ ] Leer 20 minutos antes de dormir',
        tags: ['personal', 'habitos'],
        pinned: true,
        createdAt: yesterday,
        updatedAt: now,
      },
      {
        id: 'demo-note-2',
        title: 'Lista de lectura',
        content:
          '## Pendientes\n- Deep Work\n- Atomic Habits\n- Make Time',
        tags: ['libros'],
        pinned: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    reminders: [
      {
        id: 'demo-rem-1',
        targetType: 'TASK',
        title: 'Enviar presentación al equipo',
        message: 'Confirmar que todos tengan acceso al documento.',
        triggerAt: inTwoHours,
        status: 'PENDING',
        channel: 'EMAIL',
        recurrence: 'NONE',
        createdAt: now,
      },
      {
        id: 'demo-rem-2',
        targetType: 'STANDALONE',
        title: 'Planificar prioridades del día',
        message: 'Elegir 3 tareas clave para enfocarse.',
        triggerAt: tomorrow,
        status: 'PENDING',
        channel: 'BOTH',
        recurrence: 'DAILY',
        createdAt: now,
      },
    ],
  };
}

/**
 * Multi-tenant data layer:
 * - Folders, Tasks, and Notes live in isolated per-user subcollections:
 *   `/users/{uid}/folders`, `/users/{uid}/tasks`, `/users/{uid}/notes`
 * - Reminders live in root `/reminders` tagged with `userId` & `recipientEmail`
 *   so the Cloudflare Worker can run a single Cron query for all tenants.
 * - In Demo Mode, returns read-only static preview data with zero writes.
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
  const [quoteSubscription, setQuoteSubscription] =
    useState<QuoteSubscription | null>(null);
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
      setQuoteSubscription(null);
      setLoading(false);
      return;
    }

    if (demoMode || !db || !uid) {
      const preview = createStaticDemoPreview();
      setFolders(preview.folders);
      setTasks(preview.tasks);
      setNotes(preview.notes);
      setReminders(preview.reminders);
      setTelegramChatId('');
      setQuoteSubscription({
        enabled: true,
        characters: ['splinter', 'batman', 'iroh'],
        telegramChatId: '',
        utcOffsetMinutes: -new Date().getTimezoneOffset(),
        nextSendAt: null,
        remainingSends: [],
      });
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
            subtasks: Array.isArray(data.subtasks)
              ? data.subtasks.map((s: Record<string, unknown>) => ({
                  id: String(s.id ?? crypto.randomUUID()),
                  title: String(s.title ?? ''),
                  done: Boolean(s.done),
                }))
              : [],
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

    const unsubQuotes = onSnapshot(
      doc(db, 'quoteSubscriptions', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const remainingSends: ScheduledQuoteSlot[] = Array.isArray(
            data.remainingSends
          )
            ? data.remainingSends
                .map((item: Record<string, unknown>) => {
                  const sendAt = toDate(item.sendAt);
                  const characterId = item.characterId
                    ? String(item.characterId)
                    : '';
                  if (!sendAt || !characterId) return null;
                  return { sendAt, characterId };
                })
                .filter(
                  (slot): slot is ScheduledQuoteSlot => slot !== null
                )
            : [];

          setQuoteSubscription({
            enabled: Boolean(data.enabled),
            characters: Array.isArray(data.characters)
              ? data.characters.map(String)
              : ['splinter', 'batman', 'iroh'],
            telegramChatId: data.telegramChatId
              ? String(data.telegramChatId)
              : '',
            utcOffsetMinutes:
              typeof data.utcOffsetMinutes === 'number'
                ? data.utcOffsetMinutes
                : -new Date().getTimezoneOffset(),
            nextSendAt: toDate(data.nextSendAt),
            nextCharacterId: data.nextCharacterId
              ? String(data.nextCharacterId)
              : undefined,
            remainingSends,
            lastQuoteId: data.lastQuoteId ? String(data.lastQuoteId) : undefined,
            lastSentAt: toDate(data.lastSentAt),
          });
        } else {
          setQuoteSubscription(null);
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
      unsubQuotes();
      unsubReminders();
    };
  }, [enabled, demoMode, uid]);

  // --- FOLDERS CRUD (disabled in read-only Demo Mode) ---
  const createFolder = async (input: TaskFolderInput): Promise<string> => {
    if (demoMode || !db || !uid) return '';
    const ref = await addDoc(collection(db, 'users', uid, 'folders'), {
      name: input.name.trim(),
      color: input.color,
      createdAt: Timestamp.fromDate(new Date()),
    });
    return ref.id;
  };

  const deleteFolder = async (id: string) => {
    if (demoMode || !db || !uid) return;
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
  const createTask = async (input: TaskInput): Promise<string> => {
    if (demoMode || !db || !uid) return '';
    const now = new Date();
    const ref = await addDoc(collection(db, 'users', uid, 'tasks'), {
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      folderId: input.folderId ?? null,
      subtasks: (input.subtasks ?? []).map((s: Subtask) => ({
        id: s.id,
        title: s.title,
        done: s.done,
      })),
      dueDate: toUtcTimestamp(input.dueDate),
      createdAt: Timestamp.fromDate(now),
      updatedAt: Timestamp.fromDate(now),
    });
    return ref.id;
  };

  const updateTask = async (id: string, patch: Partial<TaskInput>) => {
    if (demoMode || !db || !uid) return;
    const payload: Record<string, unknown> = {
      updatedAt: Timestamp.fromDate(new Date()),
    };
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.description !== undefined) payload.description = patch.description;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if (patch.folderId !== undefined) payload.folderId = patch.folderId;
    if (patch.subtasks !== undefined) payload.subtasks = patch.subtasks;
    if (patch.dueDate !== undefined) {
      payload.dueDate = toUtcTimestamp(patch.dueDate);
    }
    await updateDoc(doc(db, 'users', uid, 'tasks', id), payload);
  };

  const deleteTask = async (id: string) => {
    if (demoMode || !db || !uid) return;
    await deleteDoc(doc(db, 'users', uid, 'tasks', id));
  };

  const deleteTasksBatch = async (ids: string[]) => {
    if (demoMode || !db || !uid || ids.length === 0) return;
    const firestore = db;
    const ownerUid = uid;
    await Promise.all(
      ids.map((id) => deleteDoc(doc(firestore, 'users', ownerUid, 'tasks', id)))
    );
  };

  // --- NOTES CRUD ---
  const createNote = async (input: NoteInput): Promise<string> => {
    if (demoMode || !db || !uid) return '';
    const now = new Date();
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
    if (demoMode || !db || !uid) return;
    await updateDoc(doc(db, 'users', uid, 'notes', id), {
      ...patch,
      updatedAt: Timestamp.fromDate(new Date()),
    });
  };

  const deleteNote = async (id: string) => {
    if (demoMode || !db || !uid) return;
    await deleteDoc(doc(db, 'users', uid, 'notes', id));
  };

  // --- USER NOTIFICATION SETTINGS ---
  const saveTelegramChatId = async (chatId: string) => {
    if (demoMode || !db || !uid) return;
    const cleaned = chatId.trim();
    await setDoc(
      doc(db, 'users', uid, 'settings', 'notifications'),
      {
        telegramChatId: cleaned,
        updatedAt: Timestamp.fromDate(new Date()),
      },
      { merge: true }
    );

    // Keep quoteSubscription's telegramChatId in sync if it exists
    if (quoteSubscription) {
      await setDoc(
        doc(db, 'quoteSubscriptions', uid),
        {
          telegramChatId: cleaned,
          enabled: cleaned ? quoteSubscription.enabled : false,
          updatedAt: Timestamp.fromDate(new Date()),
        },
        { merge: true }
      );
    }
  };

  // --- DAILY QUOTES SUBSCRIPTION ---
  const saveQuoteSubscription = async (patch: {
    enabled: boolean;
    characters: string[];
    nextSendAt?: Date | null;
    nextCharacterId?: string;
    remainingSends?: ScheduledQuoteSlot[];
  }) => {
    if (demoMode || !db || !uid) return;
    const utcOffsetMinutes = -new Date().getTimezoneOffset();
    const now = new Date();

    const payload: Record<string, unknown> = {
      userId: uid,
      enabled:
        patch.enabled && Boolean(telegramChatId) && patch.characters.length > 0,
      characters: patch.characters,
      telegramChatId,
      utcOffsetMinutes,
      updatedAt: Timestamp.fromDate(now),
    };

    if (patch.nextSendAt) {
      payload.nextSendAt = Timestamp.fromDate(patch.nextSendAt);
    }
    if (patch.nextCharacterId) {
      payload.nextCharacterId = patch.nextCharacterId;
    }
    if (patch.remainingSends !== undefined) {
      payload.remainingSends = patch.remainingSends.map((slot) => ({
        sendAt: Timestamp.fromDate(slot.sendAt),
        characterId: slot.characterId,
      }));
    }

    await setDoc(doc(db, 'quoteSubscriptions', uid), payload, { merge: true });
  };

  // --- REMINDERS CRUD ---
  const createReminder = async (input: ReminderInput) => {
    if (demoMode || !db || !uid || !userEmail) return;
    const now = new Date();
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
    if (demoMode || !db || !uid || !userEmail) return;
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
    if (demoMode || !db || !uid) return;
    await deleteDoc(doc(db, 'reminders', id));
  };

  return {
    folders,
    tasks,
    notes,
    reminders,
    telegramChatId,
    quoteSubscription,
    loading,
    syncError,
    saveTelegramChatId,
    saveQuoteSubscription,
    createFolder,
    deleteFolder,
    createTask,
    updateTask,
    deleteTask,
    deleteTasksBatch,
    createNote,
    updateNote,
    deleteNote,
    createReminder,
    updateReminder,
    deleteReminder,
  };
}
