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

    if (typeof selectedId === 'number') {
      const updated = await notesApi.update(selectedId, { title: draftTitle, content: draftContent })
      setSaving(false)
      if (!updated) {
        setError('Không thể lưu ghi chú. Vui lòng thử lại.')
        return
      }
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      setDirty(false)
      return
    }

    setSaving(false)
  }, [selectedId, draftTitle, draftContent])

  const handleDelete = useCallback(async () => {
    if (typeof selectedId !== 'number') return
    setDeleting(true)
    const ok = await notesApi.remove(selectedId)
    setDeleting(false)
    if (!ok) {
      setError('Không thể xoá ghi chú. Vui lòng thử lại.')
      return
    }
    setNotes((prev) => prev.filter((n) => n.id !== selectedId))
    setSelectedId(null)
  }, [selectedId])

  return (
    <MainLayout
      eyebrow="Ghi chú"
      title="Ghi chú của bạn"
      description="Lưu ý tưởng bạn muốn nhớ, đồng bộ mọi thiết bị."
    >
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <section className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--voc-accent)]">
              Danh sách ghi chú
            </p>
            <button
              type="button"
              onClick={startNewNote}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--voc-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <Plus size={14} /> Mới
            </button>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-[var(--voc-text-soft)]">
              <Loader2 size={16} className="animate-spin" /> Đang tải...
            </div>
          ) : notes.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--voc-text-soft)]">Chưa có ghi chú nào.</p>
          ) : (
            <div className="space-y-2">
              {notes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => openNote(note)}
                  className="w-full rounded-2xl border px-3.5 py-3 text-left transition-all"
                  style={{
                    borderColor: selectedId === note.id ? 'var(--voc-accent)' : 'var(--voc-border)',
                    background: selectedId === note.id ? 'var(--voc-accent-soft)' : 'var(--voc-panel-muted)',
                  }}
                >
                  <p className="truncate text-sm font-semibold text-[var(--voc-text)]">{note.title || 'Ghi chú không tiêu đề'}</p>
                  <p className="mt-0.5 truncate text-xs text-[var(--voc-text-soft)]">{snippet(note.content)}</p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-[var(--voc-text-soft)]">{formatDate(note.updatedAt)}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
          {selectedId === null ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 text-center text-[var(--voc-text-soft)]">
              <FileText size={36} className="opacity-50" />
              <p className="text-sm">Chọn hoặc tạo một ghi chú để bắt đầu.</p>
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value)
                  setDirty(true)
                }}
                placeholder="Tiêu đề ghi chú"
                className="mb-4 w-full rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3 text-lg font-bold text-[var(--voc-text)] outline-none focus:border-[var(--voc-accent)]"
              />
              <textarea
                value={draftContent}
                onChange={(e) => {
                  setDraftContent(e.target.value)
                  setDirty(true)
                }}
                placeholder="Nội dung ghi chú..."
                rows={14}
                className="mb-4 w-full flex-1 resize-none rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3 text-sm leading-6 text-[var(--voc-text)] outline-none focus:border-[var(--voc-accent)]"
              />

              {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving || !dirty && selectedId !== 'new'}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  {saving ? 'Đang lưu...' : 'Lưu ghi chú'}
                </button>
                {typeof selectedId === 'number' && (
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={deleting}
                    className="inline-flex items-center gap-2 rounded-2xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 transition-all hover:-translate-y-0.5 disabled:opacity-55"
                  >
                    {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                    Xoá
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  )
}
