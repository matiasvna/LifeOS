import { useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { Mail, Shield, Trash2, UserPlus, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { toDate } from '../lib/dates';
import type { AllowedUser } from '../types';

interface AccessModalProps {
  open: boolean;
  adminEmail: string;
  onClose: () => void;
}

export function AccessModal({ open, adminEmail, onClose }: AccessModalProps) {
  const [users, setUsers] = useState<AllowedUser[]>([]);
  const [emailInput, setEmailInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !db) return;

    const unsub = onSnapshot(
      collection(db, 'allowedUsers'),
      (snap) => {
        const list: AllowedUser[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              email: String(data.email ?? d.id),
              role: data.role === 'admin' ? ('admin' as const) : ('user' as const),
              note: String(data.note ?? ''),
              addedAt: toDate(data.addedAt) ?? new Date(),
              addedBy: data.addedBy ? String(data.addedBy) : undefined,
            };
          })
          .sort((a, b) => {
            if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
            return a.email.localeCompare(b.email);
          });
        setUsers(list);
      },
      (err) => setError(err.message)
    );

    return () => unsub();
  }, [open]);

  if (!open) return null;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!db) return;
    const normalized = emailInput.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setError('Ingresá un correo válido.');
      return;
    }
    if (users.some((u) => u.email === normalized)) {
      setError('Ese correo ya tiene acceso.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await setDoc(doc(db, 'allowedUsers', normalized), {
        email: normalized,
        role: 'user',
        note: noteInput.trim(),
        addedAt: Timestamp.fromDate(new Date()),
        addedBy: adminEmail.toLowerCase(),
      });
      setEmailInput('');
      setNoteInput('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo autorizar el correo.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (target: AllowedUser) => {
    if (!db || target.role === 'admin') return;
    setError(null);
    try {
      await deleteDoc(doc(db, 'allowedUsers', target.email));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo revocar el acceso.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-[520px] rounded-t-2xl sm:rounded-2xl bg-[#141417] border border-zinc-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800/80">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-zinc-400" />
            <span className="text-xs font-medium text-zinc-200">
              Accesos permitidos
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add form */}
        <form
          onSubmit={handleAdd}
          className="px-5 py-4 bg-zinc-950/50 border-b border-zinc-800/80 space-y-2.5"
        >
          <p className="text-xs text-zinc-400">
            Cada cuenta autorizada tiene su espacio 100% privado y recibe sus
            propios recordatorios en su correo.
          </p>

          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="correo@gmail.com"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 pl-8 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
              />
            </div>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Etiqueta (opcional)"
              className="sm:w-36 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              disabled={saving || !emailInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs px-3.5 py-2 transition disabled:opacity-40"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Permitir
            </button>
          </div>
        </form>

        {/* List */}
        <div className="px-5 py-4 max-h-72 overflow-y-auto space-y-2">
          {users.map((u) => (
            <div
              key={u.email}
              className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950/90 border border-zinc-800/70 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium text-zinc-100 truncate">
                    {u.email}
                  </p>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      u.role === 'admin'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {u.role === 'admin' ? 'Admin' : 'Invitado'}
                  </span>
                </div>
                {u.note && (
                  <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                    {u.note}
                  </p>
                )}
              </div>

              {u.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => void handleRevoke(u)}
                  title="Revocar acceso"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition flex-shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Footer note */}
        <div className="px-5 py-3 pb-safe border-t border-zinc-800/80 bg-[#141417] text-[11px] text-zinc-500 leading-relaxed">
          Para que Resend entregue mails a correos distintos al dueño de la
          cuenta Resend, recordá verificar un dominio propio en{' '}
          <code className="text-zinc-400">RESEND_FROM_EMAIL</code>.
        </div>
      </div>
    </div>
  );
}
