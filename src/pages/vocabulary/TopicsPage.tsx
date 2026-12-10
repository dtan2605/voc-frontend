import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Edit3, Layers3, Plus, Save, Trash2 } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { vocabApi } from '../../api/vocabApi'
import type { Topic, TopicRequest } from '../../types/vocabulary'

const emptyTopicForm = (): TopicRequest => ({
  name: '',
  description: '',
  colorHex: '#C51E3A',
})

const TOPICS_PAGE_SIZE = 6

function SectionHeader() {
  return (
    <div className="mb-5 flex items-center justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
          Chủ đề
        </p>
        <h2
          className="mt-2 text-2xl font-black tracking-[-0.04em] text-[var(--voc-text)]"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Quản lý các chủ đề học
        </h2>
      </div>
      <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-3 text-[var(--voc-accent)]">
        <Layers3 size={18} />
      </div>
    </div>
  )
}

export default function TopicsPage() {
  const navigate = useNavigate()
  const { isAuthenticated, isAdmin, user } = useAuth()
  const [topics, setTopics] = useState<Topic[]>([])
  const [topicForm, setTopicForm] = useState<TopicRequest>(emptyTopicForm())
  const [editingTopicId, setEditingTopicId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)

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
      const message = err instanceof Error ? err.message : 'Failed to load topics.'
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

  const submitTopic = async () => {
    if (!topicForm.name.trim()) {
      setError('Cần có tên chủ đề.')
      return
    }

    try {
      if (editingTopicId) {
        await vocabApi.updateTopic(editingTopicId, topicForm)
      } else {
        await vocabApi.createTopic(topicForm)
      }

      setEditingTopicId(null)
      setTopicForm(emptyTopicForm())
      await loadTopics()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save topic.'
      setError(message)
    }
  }

  const handleDeleteTopic = async (id: number) => {
    try {
      await vocabApi.deleteTopic(id)
      await loadTopics()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete topic.'
      setError(message)
    }
  }

  const hero = (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-[30px] bg-[linear-gradient(135deg,var(--voc-accent-strong)_0%,var(--voc-accent)_45%,var(--voc-accent-bright)_100%)] p-6 text-white shadow-[0_28px_54px_rgba(134,16,39,0.24)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/74">
          Tổ chức chủ đề
        </p>
        <h2
          className="mt-4 text-[32px] font-black leading-tight tracking-[-0.05em]"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Trang riêng để quản lý chủ đề.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/82">Gom các từ liên quan theo chủ đề.</p>
      </div>

      <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[var(--voc-text-soft)]">Tổng số chủ đề</p>
        <p
          className="mt-3 text-4xl font-black text-[var(--voc-text)]"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          {totalItems}
        </p>
      </div>
    </div>
  )

  return (
    <MainLayout
      eyebrow="Chủ đề"
      title="Quản lý chủ đề"
      description="Tạo và sắp xếp chủ đề của bạn."
      hero={hero}
      actionSlot={
        <button
          type="button"
          onClick={() => {
            setEditingTopicId(null)
            setTopicForm(emptyTopicForm())
          }}
          className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
        >
          <Plus size={15} />
          Tạo chủ đề mới
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-3xl border border-[var(--voc-border)] bg-[var(--voc-accent-soft)] px-5 py-4 text-sm text-[var(--voc-accent)]">
          {error}
        </div>
      )}

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
          <SectionHeader />

          <div className="space-y-3">
            <input
              value={topicForm.name}
              onChange={(event) => setTopicForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Tên chủ đề"
              className="w-full rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
            />
            <input
              value={topicForm.description}
              onChange={(event) => setTopicForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="Mô tả chủ đề"
              className="w-full rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
            />
            <div className="flex items-center gap-3">
              <input
                value={topicForm.colorHex}
                onChange={(event) => setTopicForm((current) => ({ ...current, colorHex: event.target.value }))}
                placeholder="#C51E3A"
                className="flex-1 rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
              />
              <div
                className="h-11 w-11 rounded-2xl border border-[var(--voc-border)]"
                style={{ backgroundColor: topicForm.colorHex || '#C51E3A' }}
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  void submitTopic()
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3.5 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
              >
                <Save size={15} />
                {editingTopicId ? 'Cập nhật chủ đề' : 'Tạo chủ đề'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingTopicId(null)
                  setTopicForm(emptyTopicForm())
                }}
                className="rounded-2xl border border-[var(--voc-border)] bg-white px-5 py-3.5 text-sm font-semibold text-[var(--voc-text)]"
              >
                Đặt lại form
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Danh sách hiện tại
              </p>
              <h2
                className="mt-2 text-2xl font-black tracking-[-0.04em] text-[var(--voc-text)]"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                Các chủ đề học hiện có
              </h2>
            </div>
            <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-3 text-[var(--voc-accent)]">
              <Layers3 size={18} />
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {isLoading ? (
              <div className="col-span-full rounded-3xl border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-5 py-16 text-center text-sm text-[var(--voc-text-soft)]">
                Đang tải danh sách chủ đề...
              </div>
            ) : topics.length === 0 ? (
              <div className="col-span-full rounded-3xl border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-5 py-16 text-center text-sm text-[var(--voc-text-soft)]">
                Hiện chưa có chủ đề nào.
              </div>
            ) : (
              topics.map((topic) => (
                <div key={topic.id} className="flex items-center gap-3 rounded-[18px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3.5">
                  <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: topic.colorHex }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className="truncate font-semibold text-[var(--voc-text)]">{topic.name}</p>
                      <span className="shrink-0 text-xs text-[var(--voc-accent)]">{topic.vocabularyCount} từ</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--voc-text-soft)]">
                      {topic.description || 'Chưa có mô tả'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTopicId(topic.id)
                        setTopicForm({
                          name: topic.name,
                          description: topic.description,
                          colorHex: topic.colorHex,
                        })
                      }}
                      aria-label="Sửa"
                      className="rounded-xl p-2 text-[var(--voc-text)] hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleDeleteTopic(topic.id)
                      }}
                      aria-label="Xoá"
                      className="rounded-xl p-2 text-[var(--voc-text)] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {!isLoading && topics.length > 0 && (
            <div className="mt-5 flex items-center justify-between gap-3">
              <p className="text-xs text-[var(--voc-text-soft)]">
                Trang {page} / {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--voc-border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--voc-text)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft size={14} />
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--voc-border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--voc-text)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Tiếp
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </MainLayout>
  )
}
