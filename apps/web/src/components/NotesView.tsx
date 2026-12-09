import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellPlus,
  Check,
  Eye,
  FileEdit,
  Pin,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { formatLocalDateTime } from '../lib/dates';
import { renderMarkdown } from '../lib/markdown';
import type { Note, NoteInput } from '../types';

interface NotesViewProps {
  notes: Note[];
  readOnly?: boolean;
  selectNoteId?: string | null;
  onClearSelectNoteId?: () => void;
  openCreateToken?: number;
  onCreate: (input: NoteInput) => Promise<string>;
  onUpdate: (id: string, patch: Partial<NoteInput>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onQuickReminder: (preset: {
    targetId: string;
    targetType: 'NOTE';
    title: string;
  }) => void;
}

export function NotesView({
  notes,
  readOnly = false,
  selectNoteId = null,
  onClearSelectNoteId,
  openCreateToken = 0,
  onCreate,
  onUpdate,
  onDelete,
  onQuickReminder,
}: NotesViewProps) {
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    notes[0]?.id ?? null
  );
  const [previewMode, setPreviewMode] = useState(false);

  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(
    'idle'
  );

  // Track last saved snapshot to avoid redundant writes
  const lastSavedRef = useRef<{
    id: string;
    title: string;
    content: string;
    tags: string;
  } | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (selectedTag && !n.tags.includes(selectedTag)) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
  }, [notes, search, selectedTag]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  useEffect(() => {
    if (selectNoteId) {
      setSelectedId(selectNoteId);
      onClearSelectNoteId?.();
    }
  }, [selectNoteId]);

  useEffect(() => {
    if (!selectedId && filteredNotes.length > 0) {
      setSelectedId(filteredNotes[0].id);
    }
  }, [filteredNotes, selectedId]);

  useEffect(() => {
    if (activeNote) {
      const tagsStr = activeNote.tags.join(', ');
      setTitleDraft(activeNote.title);
      setContentDraft(activeNote.content);
      setTagsDraft(tagsStr);
      lastSavedRef.current = {
        id: activeNote.id,
        title: activeNote.title,
        content: activeNote.content,
        tags: tagsStr,
      };
      setSaveState('idle');
    }
  }, [activeNote?.id]);

  // Debounced auto-save (~650ms after typing)
  useEffect(() => {
    if (readOnly || !activeNote) return;
    const prev = lastSavedRef.current;
    if (
      prev &&
      prev.id === activeNote.id &&
      prev.title === titleDraft &&
      prev.content === contentDraft &&
      prev.tags === tagsDraft
    ) {
      return;
    }

    setSaveState('saving');
    const noteId = activeNote.id;
    const timer = window.setTimeout(async () => {
      const parsedTags = tagsDraft
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const cleanTitle = titleDraft.trim() || 'Sin título';
      await onUpdate(noteId, {
        title: cleanTitle,
        content: contentDraft,
        tags: Array.from(new Set(parsedTags)),
      });
      lastSavedRef.current = {
        id: noteId,
        title: titleDraft,
        content: contentDraft,
        tags: tagsDraft,
      };
      setSaveState('saved');
    }, 650);

    return () => window.clearTimeout(timer);
  }, [titleDraft, contentDraft, tagsDraft, activeNote?.id, readOnly]);

  const handleCreateNote = async () => {
    if (readOnly) return;
    const id = await onCreate({
      title: 'Nueva nota',
      content: '# Título\n\nEscribí tus ideas en **Markdown**...',
      tags: [],
      pinned: false,
    });
    if (id) {
      setSelectedId(id);
      setPreviewMode(false);
    }
  };

  useEffect(() => {
    if (openCreateToken > 0 && !readOnly) {
      void handleCreateNote();
    }
  }, [openCreateToken]);

  const handleDeleteNote = async (id: string) => {
    await onDelete(id);
    if (selectedId === id) {
      const remaining = notes.filter((n) => n.id !== id);
      setSelectedId(remaining[0]?.id ?? null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Notas
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Editor Markdown con auto-guardado y etiquetas
          </p>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={() => void handleCreateNote()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium text-xs sm:text-sm px-3.5 py-2 transition"
          >
            <Plus className="w-4 h-4" />
            Nueva nota
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Left pane */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-3.5 flex flex-col gap-3 shadow-sm dark:shadow-none">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar notas o #tags..."
              className="w-full rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 pl-9 pr-3 py-2 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-500"
            />
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className={`text-[11px] px-2.5 py-1 rounded-md border transition ${selectedTag === null
                  ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                  : 'bg-transparent text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
              >
                Todas
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setSelectedTag(selectedTag === tag ? null : tag)
                  }
                  className={`text-[11px] px-2.5 py-1 rounded-md border transition ${selectedTag === tag
                    ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                    : 'bg-transparent text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1.5 overflow-y-auto max-h-[420px] pr-1">
            {filteredNotes.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">
                No se encontraron notas.
              </p>
            ) : (
              filteredNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedId(note.id)}
                  className={`w-full text-left rounded-xl p-3 border transition ${selectedId === note.id
                    ? 'bg-zinc-100 dark:bg-zinc-800/80 border-zinc-300 dark:border-zinc-700'
                    : 'bg-zinc-50/70 dark:bg-zinc-950/80 border-zinc-200/70 dark:border-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {note.title || 'Sin título'}
                    </p>
                    {note.pinned && (
                      <Pin className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300 flex-shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 line-clamp-2 mt-1">
                    {note.content}
                  </p>
                  {note.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {note.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right pane */}
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800/80 p-4 sm:p-5 flex flex-col shadow-sm dark:shadow-none">
          {!activeNote ? (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 py-16">
              <p className="text-sm">Seleccioná o creá una nota.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800/80">
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <span>Editada: {formatLocalDateTime(activeNote.updatedAt)}</span>
                  {!readOnly && saveState === 'saving' && (
                    <span className="text-zinc-400 animate-pulse">
                      · Guardando…
                    </span>
                  )}
                  {!readOnly && saveState === 'saved' && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      · <Check className="w-3 h-3" /> Guardado
                    </span>
                  )}
                </div>

                {!readOnly && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMode((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${previewMode
                        ? 'bg-zinc-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border-zinc-900 dark:border-zinc-700'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                    >
                      {previewMode ? (
                        <>
                          <FileEdit className="w-3.5 h-3.5" /> Editar
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> Vista previa
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void onUpdate(activeNote.id, {
                          pinned: !activeNote.pinned,
                        })
                      }
                      title={activeNote.pinned ? 'Desfijar' : 'Fijar'}
                      className={`p-1.5 rounded-lg border transition ${activeNote.pinned
                        ? 'bg-amber-500/15 dark:bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/30 dark:border-amber-500/25'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onQuickReminder({
                          targetId: activeNote.id,
                          targetType: 'NOTE',
                          title: activeNote.title,
                        })
                      }
                      title="Crear recordatorio"
                      className="p-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition"
                    >
                      <BellPlus className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteNote(activeNote.id)}
                      title="Eliminar nota"
                      className="p-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-rose-500 dark:hover:text-rose-400 hover:border-rose-500/30 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3.5 space-y-3 flex-1 flex flex-col">
                <input
                  type="text"
                  readOnly={readOnly}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="Título de la nota..."
                  className="w-full bg-transparent text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
                />

                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
                  <input
                    type="text"
                    readOnly={readOnly}
                    value={tagsDraft}
                    onChange={(e) => setTagsDraft(e.target.value)}
                    placeholder="Etiquetas separadas por coma..."
                    className="w-full bg-transparent text-xs text-zinc-600 dark:text-zinc-300 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
                  />
                </div>

                {previewMode || readOnly ? (
                  <div
                    className="markdown-body flex-1 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/80 border border-zinc-200 dark:border-zinc-800/80 p-4 overflow-y-auto min-h-[300px]"
                    dangerouslySetInnerHTML={{
                      __html: renderMarkdown(contentDraft),
                    }}
                  />
                ) : (
                  <textarea
                    value={contentDraft}
                    onChange={(e) => setContentDraft(e.target.value)}
                    placeholder="Escribí en Markdown... (se guarda automáticamente)"
                    className="flex-1 w-full min-h-[300px] rounded-xl bg-zinc-50/80 dark:bg-zinc-950/80 border border-zinc-200 dark:border-zinc-800/80 p-4 text-sm text-zinc-800 dark:text-zinc-200 font-mono leading-relaxed placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 resize-none"
                  />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
