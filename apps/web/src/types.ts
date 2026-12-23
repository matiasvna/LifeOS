export type TaskStatus = 'TODO' | 'DOING' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type FolderColor =
  | 'zinc'
  | 'emerald'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'violet';

export interface TaskFolder {
  id: string;
  name: string;
  color: FolderColor;
  createdAt: Date;
}

export type TaskFolderInput = {
  name: string;
  color: FolderColor;
};

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  folderId: string | null;
  subtasks: Subtask[];
  dueDate: Date | null; // Stored as UTC Timestamp in Firestore, represented as Date in JS
  createdAt: Date;
  updatedAt: Date;
}

export type TaskInput = {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  folderId?: string | null;
  subtasks?: Subtask[];
  dueDate: Date | null;
};

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type NoteInput = {
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
};

export type ReminderTargetType = 'TASK' | 'NOTE' | 'STANDALONE';
export type ReminderStatus = 'PENDING' | 'SENT' | 'FAILED';
export type ReminderChannel = 'EMAIL' | 'TELEGRAM' | 'BOTH';
export type ReminderRecurrence = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface Reminder {
  id: string;
  userId?: string;
  recipientEmail?: string;
  recipientTelegramChatId?: string;
  targetId?: string;
  targetType: ReminderTargetType;
  title: string;
  message: string;
  triggerAt: Date; // Stored as UTC Timestamp in Firestore
  status: ReminderStatus;
  channel: ReminderChannel;
  recurrence: ReminderRecurrence;
  createdAt: Date;
}

export interface AllowedUser {
  email: string;
  role: 'admin' | 'user';
  note: string;
  addedAt: Date;
  addedBy?: string;
}

export type ReminderInput = {
  targetId?: string;
  targetType: ReminderTargetType;
  title: string;
  message: string;
  triggerAt: Date;
  status: ReminderStatus;
  channel: ReminderChannel;
  recurrence: ReminderRecurrence;
};

export interface ScheduledQuoteSlot {
  sendAt: Date;
  characterId: string;
}

export interface QuoteSubscription {
  enabled: boolean;
  characters: string[];
  telegramChatId: string;
  utcOffsetMinutes: number;
  nextSendAt: Date | null;
  nextCharacterId?: string;
  remainingSends: ScheduledQuoteSlot[];
  lastQuoteId?: string;
  lastSentAt?: Date | null;
}

export type NavSection =
  | 'overview'
  | 'tasks'
  | 'calendar'
  | 'notes'
  | 'reminders'
  | 'quotes';
