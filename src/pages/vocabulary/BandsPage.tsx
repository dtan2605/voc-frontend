import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Edit3, Plus, Save, Trash2, X } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { vocabApi } from '../../api/vocabApi'
import type { Band, BandRequest } from '../../types/vocabulary'

const emptyBandForm = (): BandRequest => ({
  name: '',
  description: '',
  sortOrder: 0,
})

const BANDS_PAGE_SIZE = 10

export default function BandsPage() {
  const navigate = useNavigate()
  const { isAuthenticated, isAdmin, user } = useAuth()
  const [bands, setBands] = useState<Band[]>([])
  const [bandForm, setBandForm] = useState<BandRequest>(emptyBandForm())
  const [editingBandId, setEditingBandId] = useState<number | null>(null)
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

  const loadBands = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await vocabApi.getBands('', page, BANDS_PAGE_SIZE)
      setBands(response.items)
      setTotalPages(Math.max(response.totalPages, 1))
      setTotalItems(response.totalItems)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không tải được danh sách band.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [page])

  useEffect(() => {
    void (async () => {
      await loadBands()
    })()
  }, [loadBands])

  const resetForm = () => {
    setEditingBandId(null)
    setBandForm(emptyBandForm())
    setFormOpen(false)
  }

  const submitBand = async () => {
    if (!bandForm.name.trim()) {
      setError('Cần có tên band.')
      return
    }

    setIsSaving(true)
    setError(null)
    try {
      if (editingBandId) {
        await vocabApi.updateBand(editingBandId, bandForm)
      } else {
        await vocabApi.createBand(bandForm)
      }

      resetForm()
      await loadBands()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không lưu được band.'
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteBand = async (id: number) => {
    if (!window.confirm('Xoá band này? Từ trong band sẽ không bị xoá.')) return
    try {
      await vocabApi.deleteBand(id)
      await loadBands()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không xoá được band.'
      setError(message)
    }
  }

  return (
    <MainLayout
      eyebrow="Quản trị"
      title="Band"
      description="Band là cấp độ khó của từ. Mỗi từ thuộc một band, dùng để lọc phiên ôn và sổ từ."
      actionSlot={
        <button
          type="button"
          onClick={() => {
            setEditingBandId(null)
            setBandForm(emptyBandForm())
            setFormOpen(true)
          }}
          className="btn btn--primary"
        >
          <Plus />
          Thêm band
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
            <span className="panel__title">{editingBandId ? 'Sửa band' : 'Band mới'}</span>
            <button type="button" onClick={resetForm} className="btn btn--ghost btn--icon btn--sm" aria-label="Đóng">
              <X />
            </button>
          </div>
          <div className="panel__body">
            <div className="grid gap-4 sm:grid-cols-[1.4fr_2fr_0.6fr]">
              <label className="field">
                <span className="field__label">Tên band</span>
                <input
                  value={bandForm.name}
                  onChange={(event) => setBandForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Ví dụ: IELTS 6.5–7.0"
                  className="input"
                />
              </label>
              <label className="field">
                <span className="field__label">Mô tả</span>
                <input
                  value={bandForm.description}
                  onChange={(event) => setBandForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="Ghi chú ngắn về band này"
                  className="input"
                />
              </label>
              <label className="field">
                <span className="field__label">Thứ tự</span>
                <input
                  value={bandForm.sortOrder}
                  type="number"
                  onChange={(event) => setBandForm((current) => ({ ...current, sortOrder: Number(event.target.value) }))}
                  className="input"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={isSaving} onClick={() => void submitBand()} className="btn btn--primary">
                <Save />
                {isSaving ? 'Đang lưu…' : editingBandId ? 'Lưu thay đổi' : 'Tạo band'}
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
          <h2 className="section-head__title">Danh sách band</h2>
          <span className="section-head__meta">{totalItems} band</span>
        </div>

        <div className="panel mt-4">
          {isLoading ? (
            <div className="empty">
              <p className="empty__title">Đang tải…</p>
            </div>
          ) : bands.length === 0 ? (
            <div className="empty">
              <p className="empty__title">Chưa có band nào</p>
              <p className="empty__text">Tạo band đầu tiên để bắt đầu phân loại từ vựng.</p>
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="btn btn--sm mt-2"
              >
                <Plus />
                Thêm band
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-12">#</th>
                    <th>Tên band</th>
                    <th>Mô tả</th>
                    <th className="w-24">Số từ</th>
                    <th className="w-24" />
                  </tr>
                </thead>
                <tbody>
                  {bands.map((band) => (
                    <tr key={band.id}>
                      <td className="font-mono text-[11px] text-[var(--voc-ink-3)]">{band.sortOrder}</td>
                      <td>
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--voc-accent)]" />
                          <span className="font-medium text-[var(--voc-ink)]">{band.name}</span>
                        </span>
                      </td>
                      <td className="text-[var(--voc-ink-2)]">{band.description || '—'}</td>
                      <td className="font-mono text-[12px] text-[var(--voc-ink-2)]">{band.vocabularyCount}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBandId(band.id)
                              setBandForm({
                                name: band.name,
                                description: band.description,
                                sortOrder: band.sortOrder,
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
                            onClick={() => void handleDeleteBand(band.id)}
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

          {!isLoading && bands.length > 0 && totalPages > 1 && (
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
