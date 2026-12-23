import { useEffect, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  CheckSquare,
  Cloud,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Quote,
  Search,
  Send,
  Shield,
  Sun,
  WifiOff,
} from 'lucide-react';
import { AccessModal } from './components/AccessModal';
import { CalendarView } from './components/CalendarView';
import { CommandPalette } from './components/CommandPalette';
import { LifeOSLogo } from './components/LifeOSLogo';
import { LoginScreen } from './components/LoginScreen';
import { NotesView } from './components/NotesView';
import { OverviewView } from './components/OverviewView';
import { QuotesView } from './components/QuotesView';
import {
  RemindersView,
  type ReminderPreset,
} from './components/RemindersView';
import { TasksView } from './components/TasksView';
import { TelegramModal } from './components/TelegramModal';
import { useAuth } from './hooks/useAuth';
import { useLifeOSData } from './hooks/useLifeOSData';
import { useTheme } from './hooks/useTheme';
import type { NavSection, Reminder, Task } from './types';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  mobileLabel?: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Inicio', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tareas', icon: CheckSquare },
  { id: 'calendar', label: 'Calendario', mobileLabel: 'Agenda', icon: CalendarIcon },
  { id: 'notes', label: 'Notas', icon: FileText },
  { id: 'reminders', label: 'Avisos', icon: Bell },
  { id: 'quotes', label: 'Frases', icon: Quote },
];

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const authState = useAuth();
  const isAuthenticated = Boolean(authState.user || authState.demoMode);
  const canLoadData =
    authState.demoMode ||
    (Boolean(authState.user) && authState.accessStatus === 'allowed');

  const data = useLifeOSData(authState.user, canLoadData, authState.demoMode);

  const [section, setSection] = useState<NavSection>('overview');
  const [reminderPreset, setReminderPreset] = useState<ReminderPreset | null>(
    null
  );
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Direct modal / focus triggers from Inicio & Command Palette
  const [newTaskToken, setNewTaskToken] = useState(0);
  const [newReminderToken, setNewReminderToken] = useState(0);
  const [newNoteToken, setNewNoteToken] = useState(0);
  const [editTaskRequest, setEditTaskRequest] = useState<Task | null>(null);
  const [editReminderRequest, setEditReminderRequest] =
    useState<Reminder | null>(null);
  const [selectNoteId, setSelectNoteId] = useState<string | null>(null);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    if (!canLoadData) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canLoadData]);

  if (
    authState.loading ||
    (authState.user &&
      !authState.demoMode &&
      authState.accessStatus === 'checking')
  ) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center gap-4">
        <LifeOSLogo size="lg" showWordmark />
        <p className="text-xs text-zinc-500 animate-pulse">
          Verificando acceso...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        authState={authState}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (!authState.demoMode && authState.accessStatus === 'denied') {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-4">
        <div className="w-full max-w-[390px] rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-7 text-center shadow-xl dark:shadow-2xl">
          <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-zinc-500 dark:text-zinc-400" />
          </div>
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Acceso por invitación
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
            La cuenta{' '}
            <span className="text-zinc-900 dark:text-zinc-200 font-medium">
              {authState.user?.email}
            </span>{' '}
            no está autorizada para ingresar a esta instancia privada de LifeOS.
          </p>
          <p className="text-[11px] text-zinc-500 mt-2">
            Solicitá ingreso al Pela para habilitar tu cuenta.
          </p>
          <button
            type="button"
            onClick={() => void authState.signOut()}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-sm py-2.5 px-4 transition"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const pendingRemindersCount = data.reminders.filter(
    (r) => r.status === 'PENDING'
  ).length;

  const openQuickReminder = (preset: ReminderPreset) => {
    setReminderPreset(preset);
    setSection('reminders');
  };

  const openNewTaskDirect = () => {
    setSection('tasks');
    setNewTaskToken((n) => n + 1);
  };

  const openNewReminderDirect = () => {
    setSection('reminders');
    setNewReminderToken((n) => n + 1);
  };

  const openNewNoteDirect = () => {
    setSection('notes');
    setNewNoteToken((n) => n + 1);
  };

  const handleToggleTaskDone = (task: Task) => {
    void data.updateTask(task.id, {
      status: task.status === 'DONE' ? 'TODO' : 'DONE',
    });
  };

  const userLabel = authState.demoMode
    ? 'Modo Demo'
    : authState.user?.displayName || authState.user?.email || 'Cuenta Personal';

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col lg:flex-row transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white dark:bg-[#111113] border-r border-zinc-200 dark:border-zinc-800/80 p-4 justify-between transition-colors">
        <div className="space-y-5">
          <div className="px-1.5 pt-1 flex items-center justify-between">
            <LifeOSLogo size="sm" showWordmark />
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === 'dark' ? 'Cambiar a modo día' : 'Cambiar a modo oscuro'
              }
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Search trigger (Ctrl+K) */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/80 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700 transition"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-3.5 h-3.5" />
              Buscar…
            </span>
            <kbd className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
              Ctrl K
            </kbd>
          </button>

          <nav className="space-y-1" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition ${
                    active
                      ? 'bg-zinc-900/[0.07] dark:bg-zinc-800/90 text-zinc-950 dark:text-zinc-100'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-900/[0.04] dark:hover:bg-zinc-800/40'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`w-4 h-4 ${
                        active
                          ? 'text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    />
                    {item.label}
                  </span>
                  {item.id === 'reminders' && pendingRemindersCount > 0 && (
                    <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-zinc-200 dark:bg-zinc-700/80 text-zinc-700 dark:text-zinc-200">
                      {pendingRemindersCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800/80">
          <div className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/80">
            {authState.demoMode ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 flex-shrink-0" />
                <span className="text-zinc-600 dark:text-zinc-400 truncate">
                  Vista previa
                </span>
              </>
            ) : data.syncError ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 flex-shrink-0" />
                <span className="text-rose-600 dark:text-rose-300 truncate">
                  Error de sync
                </span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span className="text-zinc-600 dark:text-zinc-400 truncate">
                  Sincronizado
                </span>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 px-1.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {userLabel}
              </p>
              {authState.user?.email && (
                <p className="text-[10px] text-zinc-500 truncate">
                  {authState.user.email}
                </p>
              )}
            </div>
            <div className="flex items-center gap-0.5 flex-shrink-0">
              {!authState.demoMode && (
                <button
                  type="button"
                  onClick={() => setTelegramModalOpen(true)}
                  title={
                    data.telegramChatId
                      ? `Telegram vinculado (${data.telegramChatId})`
                      : 'Vincular Telegram'
                  }
                  className={`p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition ${
                    data.telegramChatId
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
              {authState.isAdmin && (
                <button
                  type="button"
                  onClick={() => setAccessModalOpen(true)}
                  title="Administrar accesos"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                >
                  <Shield className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => void authState.signOut()}
                title="Cerrar sesión"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800/80 px-4 pt-safe pb-3 flex items-center justify-between transition-colors">
        <LifeOSLogo size="sm" showWordmark />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Buscar"
            className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title={
              theme === 'dark' ? 'Cambiar a modo día' : 'Cambiar a modo oscuro'
            }
            className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          {!authState.demoMode && (
            <button
              type="button"
              onClick={() => setTelegramModalOpen(true)}
              title="Configurar Telegram"
              className={`p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 ${
                data.telegramChatId
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Send className="w-4 h-4" />
            </button>
          )}
          {authState.isAdmin && (
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              title="Administrar accesos"
              className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
            >
              <Shield className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void authState.signOut()}
            title="Salir"
            className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-60 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {authState.demoMode && (
            <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 shadow-sm dark:shadow-none">
              <span>
                Vista previa de solo lectura · No se guarda ningún dato.
              </span>
              <button
                type="button"
                onClick={() => void authState.signOut()}
                className="text-zinc-900 dark:text-zinc-100 font-medium hover:underline underline-offset-2 self-start sm:self-auto"
              >
                Iniciar sesión con Google →
              </button>
            </div>
          )}

          {data.syncError && (
            <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 text-xs text-rose-600 dark:text-rose-300">
              {data.syncError}
            </div>
          )}

          {section === 'overview' && (
            <OverviewView
              folders={data.folders}
              tasks={data.tasks}
              notes={data.notes}
              reminders={data.reminders}
              readOnly={authState.demoMode}
              onNavigate={setSection}
              onQuickCreateTask={data.createTask}
              onOpenNewTaskModal={openNewTaskDirect}
              onOpenNewReminderModal={openNewReminderDirect}
              onToggleTaskDone={handleToggleTaskDone}
            />
          )}

          {section === 'tasks' && (
            <TasksView
              folders={data.folders}
              tasks={data.tasks}
              readOnly={authState.demoMode}
              telegramChatId={data.telegramChatId}
              openCreateToken={newTaskToken}
              editTaskRequest={editTaskRequest}
              onClearEditTaskRequest={() => setEditTaskRequest(null)}
              onCreateFolder={data.createFolder}
              onDeleteFolder={data.deleteFolder}
              onCreate={data.createTask}
              onCreateReminder={data.createReminder}
              onUpdate={data.updateTask}
              onDelete={data.deleteTask}
              onDeleteBatch={data.deleteTasksBatch}
              onQuickReminder={(preset) => openQuickReminder(preset)}
            />
          )}

          {section === 'calendar' && (
            <CalendarView
              tasks={data.tasks}
              reminders={data.reminders}
              readOnly={authState.demoMode}
              onQuickReminderForDay={(day) => {
                const trigger = new Date(day);
                trigger.setHours(9, 0, 0, 0);
                openQuickReminder({
                  targetType: 'STANDALONE',
                  title: '',
                  triggerAt: trigger,
                });
              }}
            />
          )}

          {section === 'notes' && (
            <NotesView
              notes={data.notes}
              readOnly={authState.demoMode}
              selectNoteId={selectNoteId}
              onClearSelectNoteId={() => setSelectNoteId(null)}
              openCreateToken={newNoteToken}
              onCreate={data.createNote}
              onUpdate={data.updateNote}
              onDelete={data.deleteNote}
              onQuickReminder={(preset) => openQuickReminder(preset)}
            />
          )}

          {section === 'reminders' && (
            <RemindersView
              reminders={data.reminders}
              userEmail={authState.user?.email ?? null}
              telegramChatId={data.telegramChatId}
              readOnly={authState.demoMode}
              openCreateToken={newReminderToken}
              editReminderRequest={editReminderRequest}
              onClearEditReminderRequest={() => setEditReminderRequest(null)}
              onOpenTelegramSettings={() => setTelegramModalOpen(true)}
              preset={reminderPreset}
              onClearPreset={() => setReminderPreset(null)}
              onCreate={data.createReminder}
              onUpdate={data.updateReminder}
              onDelete={data.deleteReminder}
            />
          )}

          {section === 'quotes' && (
            <QuotesView
              subscription={data.quoteSubscription}
              telegramChatId={data.telegramChatId}
              readOnly={authState.demoMode}
              onSaveSubscription={data.saveQuoteSubscription}
              onOpenTelegramSettings={() => setTelegramModalOpen(true)}
            />
          )}
        </div>
      </main>

      {/* Mobile Native-Style Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800/80 px-1.5 pt-2 pb-safe transition-colors"
      >
        <div className="grid grid-cols-6 gap-0.5 max-w-md mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-lg transition ${
                  active
                    ? 'text-zinc-950 dark:text-zinc-100'
                    : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1 truncate">
                  {item.mobileLabel ?? item.label}
                </span>
                {item.id === 'reminders' && pendingRemindersCount > 0 && (
                  <span className="absolute top-1 right-2 w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        readOnly={authState.demoMode}
        theme={theme}
        folders={data.folders}
        tasks={data.tasks}
        notes={data.notes}
        reminders={data.reminders}
        onClose={() => setPaletteOpen(false)}
        onSelectTask={(task) => {
          setSection('tasks');
          if (!authState.demoMode) setEditTaskRequest(task);
        }}
        onSelectNote={(noteId) => {
          setSection('notes');
          setSelectNoteId(noteId);
        }}
        onSelectReminder={(rem) => {
          setSection('reminders');
          if (!authState.demoMode) setEditReminderRequest(rem);
        }}
        onNewTask={openNewTaskDirect}
        onNewReminder={openNewReminderDirect}
        onNewNote={openNewNoteDirect}
        onToggleTheme={toggleTheme}
      />

      {/* Discreet Admin Access Modal */}
      {authState.isAdmin && authState.user?.email && (
        <AccessModal
          open={accessModalOpen}
          adminEmail={authState.user.email}
          onClose={() => setAccessModalOpen(false)}
        />
      )}

      {/* Per-user Telegram Notification Settings Modal (hidden in Demo) */}
      {!authState.demoMode && (
        <TelegramModal
          open={telegramModalOpen}
          currentChatId={data.telegramChatId}
          onSave={data.saveTelegramChatId}
          onClose={() => setTelegramModalOpen(false)}
        />
      )}
    </div>
  );
}
