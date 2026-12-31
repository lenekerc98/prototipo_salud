import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react'
import { loadFullCie10, type Cie10Entry } from '@/features/medical-records/catalogs/hcu077Catalog'

interface Props {
  open: boolean
  onClose: () => void
  onSelect: (entry: Cie10Entry) => void
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function Cie10PickerModal({ open, onClose, onSelect }: Props) {
  const [catalog, setCatalog] = useState<Cie10Entry[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setPage(1)
    if (catalog.length > 0) return
    setLoading(true)
    loadFullCie10()
      .then(list => setCatalog(list))
      .finally(() => setLoading(false))
  }, [open, catalog.length])

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim())
    if (!q) return catalog
    const terms = q.split(/\s+/).filter(Boolean)
    return catalog.filter(item => {
      const hay = normalizeText(`${item.code} ${item.description}`)
      return terms.every(t => hay.includes(t))
    })
  }, [catalog, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const startIdx = (safePage - 1) * pageSize
  const pageItems = filtered.slice(startIdx, startIdx + pageSize)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-3xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        {/* Header bar */}
        <div
          className="px-5 py-3.5 flex items-center justify-between text-white"
          style={{ background: 'var(--primary)' }}
        >
          <div>
            <h3 className="text-sm font-semibold">Catálogo CIE-10</h3>
            <p className="text-[11px] opacity-85">
              Haz clic en un diagnóstico para asignarlo automáticamente
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div
          className="px-5 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: 'var(--muted-foreground)' }}>Mostrar</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="px-2 py-1 rounded-md border text-xs"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span style={{ color: 'var(--muted-foreground)' }}>registros</span>
          </div>

          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Buscar por código o patología (ej. lumbago, M54)..."
              className="w-full pl-8 pr-8 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setPage(1)
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer opacity-60 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--muted-foreground)' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Cargando catálogo CIE-10...</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr
                  className="border-b text-[11px] font-semibold uppercase"
                  style={{
                    background: 'var(--muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  <th className="py-2.5 px-4 w-28">Código</th>
                  <th className="py-2.5 px-4">Descripción</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={2}
                      className="py-10 text-center text-xs"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      No se encontraron diagnósticos para "{query}".
                    </td>
                  </tr>
                ) : (
                  pageItems.map(item => (
                    <tr
                      key={item.code}
                      onClick={() => {
                        onSelect(item)
                        onClose()
                      }}
                      className="border-b cursor-pointer transition-colors hover:bg-[var(--primary-soft)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold" style={{ color: 'var(--primary)' }}>
                        {item.code}
                      </td>
                      <td className="py-2.5 px-4">{item.description}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer Pagination */}
        <div
          className="px-5 py-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          style={{ borderColor: 'var(--border)', background: 'var(--muted)' }}
        >
          <span style={{ color: 'var(--muted-foreground)' }}>
            Mostrando {filtered.length === 0 ? 0 : startIdx + 1} a{' '}
            {Math.min(startIdx + pageSize, filtered.length)} de {filtered.length.toLocaleString()} registros
            {query ? ` (filtrado de ${catalog.length.toLocaleString()})` : ''}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-md border text-xs disabled:opacity-40 cursor-pointer"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-medium">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-md border text-xs disabled:opacity-40 cursor-pointer"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-2 px-3 py-1 rounded-md border text-xs font-medium cursor-pointer"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
