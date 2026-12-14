import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Edit3, Plus, Save, Trash2, X } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { vocabApi } from '../../api/vocabApi'
import type { Topic, TopicRequest } from '../../types/vocabulary'

const emptyTopicForm = (): TopicRequest => ({
  name: '',
  description: '',
  colorHex: '#e23d16',
})

const TOPICS_PAGE_SIZE = 12

export default function TopicsPage() {
  const navigate = useNavigate()
  const { isAuthenticated, isAdmin, user } = useAuth()
  const [topics, setTopics] = useState<Topic[]>([])
  const [topicForm, setTopicForm] = useState<TopicRequest>(emptyTopicForm())
  const [editingTopicId, setEditingTopicId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
    } else if (user && !isAdmin) {
      navigate('/vocabulary', { replace: true })
    }
  }, [isAuthenticated, isAdmin, user, navigate])

  const loadTopics = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await vocabApi.getTopics('', page, TOPICS_PAGE_SIZE)
      setTopics(response.items)
      setTotalPages(Math.max(response.totalPages, 1))
      setTotalItems(response.totalItems)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không tải được danh sách chủ đề.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [page])

  useEffect(() => {
    void (async () => {
      await loadTopics()
    })()
  }, [loadTopics])

  const resetForm = () => {
    setEditingTopicId(null)
    setTopicForm(emptyTopicForm())
    setFormOpen(false)
  }

  const submitTopic = async () => {
    if (!topicForm.name.trim()) {
      setError('Cần có tên chủ đề.')
      return
    }

    setIsSaving(true)
    setError(null)
    try {
      if (editingTopicId) {
        await vocabApi.updateTopic(editingTopicId, topicForm)
      } else {
        await vocabApi.createTopic(topicForm)
      }

      resetForm()
      await loadTopics()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không lưu được chủ đề.'
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteTopic = async (id: number) => {
    if (!window.confirm('Xoá chủ đề này? Từ trong chủ đề sẽ không bị xoá.')) return
    try {
      await vocabApi.deleteTopic(id)
      await loadTopics()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không xoá được chủ đề.'
      setError(message)
    }
  }

  return (
    <MainLayout
      eyebrow="Quản trị"
      title="Chủ đề"
      description="Chủ đề gom các từ cùng lĩnh vực lại với nhau. Dùng để lọc phiên ôn và sổ từ."
      actionSlot={
        <button
          type="button"
          onClick={() => {
            setEditingTopicId(null)
            setTopicForm(emptyTopicForm())
            setFormOpen(true)
          }}
          className="btn btn--primary"
        >
          <Plus />
          Thêm chủ đề
        </button>
      }
    >
      {error && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="btn btn--ghost btn--sm">
            <X />
          </button>
        </div>
      )}

      {formOpen && (
        <section className="panel mt-6">
          <div className="panel__head">
            <span className="panel__title">{editingTopicId ? 'Sửa chủ đề' : 'Chủ đề mới'}</span>
            <button type="button" onClick={resetForm} className="btn btn--ghost btn--icon btn--sm" aria-label="Đóng">
              <X />
            </button>
          </div>
          <div className="panel__body">
            <div className="grid gap-4 sm:grid-cols-[1.2fr_2fr_0.8fr]">
              <label className="field">
                <span className="field__label">Tên chủ đề</span>
                <input
                  value={topicForm.name}
                  onChange={(event) => setTopicForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Ví dụ: Environment"
                  className="input"
                />
              </label>
              <label className="field">
                <span className="field__label">Mô tả</span>
                <input
                  value={topicForm.description}
                  onChange={(event) => setTopicForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="Ghi chú ngắn về chủ đề"
                  className="input"
                />
              </label>
              <label className="field">
                <span className="field__label">Màu</span>
                <div className="flex items-center gap-2">
                  <input
                    value={topicForm.colorHex}
                    onChange={(event) => setTopicForm((current) => ({ ...current, colorHex: event.target.value }))}
                    placeholder="#e23d16"
                    className="input font-mono text-[12px]"
                  />
                  <span
                    className="h-9 w-9 shrink-0 rounded border border-[var(--voc-line-strong)]"
                    style={{ backgroundColor: topicForm.colorHex || '#e23d16' }}
                  />
                </div>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={isSaving} onClick={() => void submitTopic()} className="btn btn--primary">
                <Save />
                {isSaving ? 'Đang lưu…' : editingTopicId ? 'Lưu thay đổi' : 'Tạo chủ đề'}
              </button>
              <button type="button" onClick={resetForm} className="btn">
                Huỷ
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="page-section">
        <div className="section-head">
          <h2 className="section-head__title">Danh sách chủ đề</h2>
          <span className="section-head__meta">{totalItems} chủ đề</span>
        </div>

        <div className="panel mt-4">
          {isLoading ? (
            <div className="empty">
              <p className="empty__title">Đang tải…</p>
            </div>
          ) : topics.length === 0 ? (
            <div className="empty">
              <p className="empty__title">Chưa có chủ đề nào</p>
              <p className="empty__text">Tạo chủ đề đầu tiên để gom nhóm từ theo lĩnh vực.</p>
              <button type="button" onClick={() => setFormOpen(true)} className="btn btn--sm mt-2">
                <Plus />
                Thêm chủ đề
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tên chủ đề</th>
                    <th>Mô tả</th>
                    <th className="w-24">Số từ</th>
                    <th className="w-24" />
                  </tr>
                </thead>
                <tbody>
                  {topics.map((topic) => (
                    <tr key={topic.id}>
                      <td>
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: topic.colorHex }}
                          />
                          <span className="font-medium text-[var(--voc-ink)]">{topic.name}</span>
                        </span>
                      </td>
                      <td className="text-[var(--voc-ink-2)]">{topic.description || '—'}</td>
                      <td className="font-mono text-[12px] text-[var(--voc-ink-2)]">{topic.vocabularyCount}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTopicId(topic.id)
                              setTopicForm({
                                name: topic.name,
                                description: topic.description,
                                colorHex: topic.colorHex,
                              })
                              setFormOpen(true)
                              window.scrollTo({ top: 0, behavior: 'smooth' })
                            }}
                            aria-label="Sửa"
                            className="btn btn--ghost btn--icon btn--sm"
                          >
                            <Edit3 />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTopic(topic.id)}
                            aria-label="Xoá"
                            className="btn btn--ghost btn--icon btn--sm text-[var(--voc-bad)]"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!isLoading && topics.length > 0 && totalPages > 1 && (
            <div className="panel__foot flex items-center justify-between gap-3">
              <span className="mono-label">
                Trang {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  className="btn btn--sm"
                >
                  <ChevronLeft />
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
                  className="btn btn--sm"
                >
                  Tiếp
                  <ChevronRight />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </MainLayout>
  )
}
