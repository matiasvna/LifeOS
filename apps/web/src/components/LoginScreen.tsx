import { Lock, Moon, Sun } from 'lucide-react';
import { LifeOSLogo } from './LifeOSLogo';
import type { AuthState } from '../hooks/useAuth';
import type { Theme } from '../hooks/useTheme';

interface LoginScreenProps {
  authState: AuthState;
  theme: Theme;
  onToggleTheme: () => void;
}

export function LoginScreen({
  authState,
  theme,
  onToggleTheme,
}: LoginScreenProps) {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-4 relative transition-colors">
      <button
        type="button"
        onClick={onToggleTheme}
        title={theme === 'dark' ? 'Cambiar a modo día' : 'Cambiar a modo oscuro'}
        className="absolute top-4 right-4 p-2 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 shadow-sm dark:shadow-none transition"
      >
        {theme === 'dark' ? (
          <Sun className="w-4 h-4" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <div className="w-full max-w-[390px] rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/90 p-7 shadow-xl shadow-zinc-200/60 dark:shadow-black/50">
        <div className="flex flex-col items-center text-center mb-7">
          <LifeOSLogo size="lg" showWordmark showTagline />
          <p className="mt-3.5 text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-[270px]">
            Tareas, calendario, notas y recordatorios en tiempo real.
          </p>
        </div>

        {authState.error && (
          <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-600 dark:text-rose-300">
            {authState.error}
          </div>
        )}

        <button
          type="button"
          onClick={authState.signInWithGoogle}
          disabled={!authState.isFirebaseConfigured}
          className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium text-sm py-2.5 px-4 hover:bg-zinc-800 dark:hover:bg-white active:scale-[0.99] transition disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          Continuar con Google
        </button>

        {/* Private invite notice */}
        <div className="mt-5 rounded-xl bg-zinc-50 dark:bg-zinc-950/90 border border-zinc-200 dark:border-zinc-800/80 p-4 text-center">
          <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 mb-2.5">
            <Lock className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          </div>
          <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
            Solicitar ingreso al Pela
          </p>
          <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
            Plataforma privada por invitación. Pedile acceso para habilitar tu
            cuenta de Google.
          </p>
        </div>

        <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-800/80 text-center">
          <button
            type="button"
            onClick={authState.enterDemoMode}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 transition"
          >
            Ver vista previa (Demo)
          </button>
        </div>
      </div>
    </div>
  );
}
