import { useState, type FormEvent } from 'react';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { LifeOSLogo } from './LifeOSLogo';
import type { AuthState } from '../hooks/useAuth';

interface LoginScreenProps {
  authState: AuthState;
}

export function LoginScreen({ authState }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    setSubmitting(true);
    try {
      if (isRegister) {
        await authState.registerWithEmail(email.trim(), password);
      } else {
        await authState.signInWithEmail(email.trim(), password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] rounded-2xl bg-[#111113] border border-zinc-800/90 p-7 shadow-2xl shadow-black/50">
        <div className="flex flex-col items-center text-center mb-7">
          <LifeOSLogo size="lg" showWordmark showTagline />
          <p className="mt-3.5 text-[13px] text-zinc-400 leading-relaxed max-w-[270px]">
            Tareas, calendario, notas y recordatorios en tiempo real.
          </p>
        </div>

        {!authState.isFirebaseConfigured && (
          <div className="mb-5 rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-xs text-zinc-300 leading-relaxed">
            <strong className="font-medium text-zinc-100">
              Firebase sin configurar:
            </strong>{' '}
            podés usar el Modo Demo o completar{' '}
            <code className="text-zinc-200">apps/web/.env.local</code>.
          </div>
        )}

        {authState.error && (
          <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-300">
            {authState.error}
          </div>
        )}

        <button
          type="button"
          onClick={authState.signInWithGoogle}
          disabled={!authState.isFirebaseConfigured}
          className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-zinc-100 text-zinc-950 font-medium text-sm py-2.5 px-4 hover:bg-white active:scale-[0.99] transition disabled:opacity-45 disabled:cursor-not-allowed"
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

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-800/90" />
          <span className="text-[11px] text-zinc-500">o con email</span>
          <div className="h-px flex-1 bg-zinc-800/90" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              disabled={!authState.isFirebaseConfigured}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-10 pr-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña"
              disabled={!authState.isFirebaseConfigured}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-10 pr-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 transition disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={!authState.isFirebaseConfigured || submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium text-sm py-2.5 px-4 transition disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isRegister ? 'Crear cuenta' : 'Ingresar'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {authState.isFirebaseConfigured && (
          <button
            type="button"
            onClick={() => setIsRegister((v) => !v)}
            className="w-full mt-3.5 text-xs text-zinc-500 hover:text-zinc-200 transition text-center"
          >
            {isRegister
              ? '¿Ya tenés cuenta? Iniciar sesión'
              : '¿Primera vez? Crear cuenta'}
          </button>
        )}

        <div className="mt-5 pt-4 border-t border-zinc-800/80 text-center">
          <button
            type="button"
            onClick={authState.enterDemoMode}
            className="text-xs text-zinc-500 hover:text-zinc-200 transition"
          >
            Explorar sin cuenta (Modo Demo local)
          </button>
        </div>
      </div>
    </div>
  );
}
