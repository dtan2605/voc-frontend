import { useCallback, useEffect, useState } from 'react'
import { FileText, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { notesApi } from '../../api/notesApi'
import type { Note } from '../../types/notes'

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleString('vi-VN')
  } catch {
    return value
  }
}

function snippet(content: string): string {
  const trimmed = content.trim().replace(/\s+/g, ' ')
  return trimmed.length > 90 ? `${trimmed.slice(0, 90)}...` : trimmed || 'Chưa có nội dung'
}

export default function NotesPage() {
  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  const loadNotes = useCallback(async () => {
    setLoading(true)
    const result = await notesApi.list()
    setNotes(result)
    setLoading(false)
  }, [])

  useEffect(() => {
    ;(() => {
      void loadNotes()
    })()
  }, [loadNotes])

  const openNote = useCallback((note: Note) => {
    setSelectedId(note.id)
    setDraftTitle(note.title)
    setDraftContent(note.content)
    setDirty(false)
    setError(null)
  }, [])

  const startNewNote = useCallback(() => {
    setSelectedId('new')
    setDraftTitle('')
    setDraftContent('')
    setDirty(false)
    setError(null)
  }, [])

  const handleSave = useCallback(async () => {
    if (selectedId === null || saving) return
    setSaving(true)
    setError(null)

    if (selectedId === 'new') {
      const created = await notesApi.create({ title: draftTitle, content: draftContent })
      setSaving(false)
      if (!created) {
        setError('Không thể tạo ghi chú. Vui lòng thử lại.')
        return
      }
      setNotes((prev) => [created, ...prev])
      setSelectedId(created.id)
      setDraftTitle(created.title)
      setDirty(false)
      return
    }

    const updated = await notesApi.update(selectedId, { title: draftTitle, content: draftContent })
    setSaving(false)
    if (!updated) {
      setError('Không thể lưu ghi chú. Vui lòng thử lại.')
      return
    }
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
    setDirty(false)
  }, [selectedId, draftTitle, draftContent, saving])

  const handleDelete = useCallback(async () => {
    if (typeof selectedId !== 'number' || deleting) return
    if (!window.confirm('Xoá ghi chú này? Thao tác không thể hoàn tác.')) return
    setDeleting(true)
    const ok = await notesApi.remove(selectedId)
    setDeleting(false)
    if (!ok) {
      setError('Không thể xoá ghi chú. Vui lòng thử lại.')
      return
    }
    setNotes((prev) => prev.filter((n) => n.id !== selectedId))
    setSelectedId(null)
  }, [selectedId, deleting])

  // Ctrl/Cmd+S saves without leaving the keyboard - writing notes is mostly
  // typing, so reaching for the mouse to save is friction.
  useEffect(() => {
    if (selectedId === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedId, handleSave])

  const isNew = selectedId === 'new'
  const canSave = selectedId !== null && (dirty || isNew) && !saving

  return (
    <MainLayout
      eyebrow="Của bạn"
      title="Ghi chú"
      description="Ghi lại từ vựng, lỗi sai hay ý tưởng bạn muốn nhớ. Lưu bằng Ctrl/⌘ + S."
      actionSlot={
        <button type="button" onClick={startNewNote} className="btn btn--primary">
          <Plus />
          Ghi chú mới
        </button>
      }
    >
      {!loading && notes.length === 0 && selectedId === null ? (
        <section className="panel mt-6">
          <div className="empty py-16">
            <FileText size={22} />
            <p className="empty__title">Chưa có ghi chú nào</p>
            <p className="empty__text">
              Ghi chú tiện để dán từ mới, lỗi hay gặp hoặc dàn ý Writing. Bấm “Ghi chú mới” ở góc trên để bắt đầu.
            </p>
          </div>
        </section>
      ) : (
      <div className="mt-6 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <section className="panel self-start">
          <div className="panel__head">
            <span className="panel__title">Danh sách</span>
            <span className="mono-label">{notes.length}</span>
          </div>

          {loading ? (
            <div className="empty">
              <Loader2 size={18} className="animate-spin" />
              <p className="empty__title">Đang tải…</p>
            </div>
          ) : notes.length === 0 ? (
            <div className="empty">
              <FileText size={20} />
              <p className="empty__title">Chưa có ghi chú</p>
              <p className="empty__text">Bấm “Ghi chú mới” để tạo ghi chú đầu tiên.</p>
            </div>
          ) : (
            <div className="max-h-[70vh] overflow-y-auto">
              {notes.map((note) => {
                const active = selectedId === note.id
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => openNote(note)}
                    className={`block w-full border-b border-[var(--voc-line)] px-4 py-3 text-left transition-colors last:border-b-0 ${
                      active ? 'bg-[var(--voc-paper-2)]' : 'hover:bg-[var(--voc-paper-2)]'
                    }`}
                  >
                    <span className="flex items-baseline gap-2">
                      {active && <span className="h-1 w-1 shrink-0 rounded-full bg-[var(--voc-accent)]" />}
                      <span className="min-w-0 truncate text-[13px] font-medium text-[var(--voc-ink)]">
                        {note.title || 'Ghi chú không tiêu đề'}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-[var(--voc-ink-3)]">{snippet(note.content)}</span>
                    <span className="mt-1 block font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                      {formatDate(note.updatedAt)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section className="panel min-h-[420px]">
          {selectedId === null ? (
            <div className="empty min-h-[420px]">
              <FileText size={22} />
              <p className="empty__title">Chọn một ghi chú</p>
              <p className="empty__text">Hoặc tạo ghi chú mới ở góc trên bên phải.</p>
            </div>
          ) : (
            <>
              <div className="panel__head">
                <span className="panel__title">{isNew ? 'Ghi chú mới' : 'Đang sửa'}</span>
                <span className="mono-label">{isNew || dirty ? 'Chưa lưu' : 'Đã lưu'}</span>
              </div>

              <div className="p-4">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value)
                    setDirty(true)
                  }}
                  placeholder="Tiêu đề ghi chú"
                  className="w-full border-0 border-b border-[var(--voc-line)] bg-transparent px-0 pb-2 font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--voc-ink)] outline-none focus:border-[var(--voc-ink)]"
                />
                <textarea
                  value={draftContent}
                  onChange={(e) => {
                    setDraftContent(e.target.value)
                    setDirty(true)
                  }}
                  placeholder="Nội dung ghi chú…"
                  rows={16}
                  className="textarea mt-3 min-h-[320px] resize-y border-0 bg-transparent px-0 text-[13.5px] leading-7 focus:shadow-none"
                />
              </div>

              <div className="panel__foot flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void handleSave()} disabled={!canSave} className="btn btn--primary">
                  {saving ? <Loader2 className="animate-spin" /> : <Save />}
                  {saving ? 'Đang lưu…' : isNew ? 'Tạo ghi chú' : 'Lưu'}
                </button>
                {typeof selectedId === 'number' && (
                  <button type="button" onClick={() => void handleDelete()} disabled={deleting} className="btn btn--danger">
                    {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                    Xoá
                  </button>
                )}
                <span className="ml-auto hidden font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)] sm:inline">
                  Ctrl/⌘ + S
                </span>
              </div>

              {error && (
                <p className="border-t border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-2.5 text-[12px] text-[var(--voc-bad)]">
                  {error}
                </p>
              )}
            </>
          )}
        </section>
      </div>
      )}
    </MainLayout>
  )
}
