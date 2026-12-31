import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import {
  MEDICATION_CATALOG,
  type MedicationCatalogItem,
} from '@/domain/clinicalCatalog'

interface Props {
  open: boolean
  onClose: () => void
  onSelect: (med: MedicationCatalogItem) => void
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function MedicationPickerModal({ open, onClose, onSelect }: Props) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim())
    if (!q) return MEDICATION_CATALOG
    const terms = q.split(/\s+/).filter(Boolean)
    return MEDICATION_CATALOG.filter(item => {
      const hay = normalizeText(
        `${item.code} ${item.description} ${item.genericName} ${item.commercialName} ${item.activeIngredient}`,
      )
      return terms.every(t => hay.includes(t))
    })
  }, [query])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-4xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 flex items-center justify-between text-white"
          style={{ background: 'var(--primary)' }}
        >
          <div>
            <h3 className="text-sm font-semibold">Catálogo de Medicamentos</h3>
            <p className="text-[11px] opacity-85">
              Selecciona un medicamento para precargar genérico, comercial, concentración y vía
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

        <div
          className="px-5 py-3 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
            {filtered.length} de {MEDICATION_CATALOG.length} medicamentos
          </span>

          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Buscar (ej. paracetamol, ibuprofeno, omeprazol)..."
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
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer opacity-60 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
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
                <th className="py-2.5 px-3">Descripción</th>
                <th className="py-2.5 px-3 w-20 text-center">Stock</th>
                <th className="py-2.5 px-4">Principio activo</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-10 text-center text-xs"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    No se encontraron medicamentos para "{query}".
                  </td>
                </tr>
              ) : (
                filtered.map(med => (
                  <tr
                    key={med.code}
                    onClick={() => {
                      onSelect(med)
                      onClose()
                    }}
                    className="border-b cursor-pointer transition-colors hover:bg-[var(--primary-soft)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold" style={{ color: 'var(--primary)' }}>
                      {med.code}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-medium">{med.description}</p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {med.commercialName} · {med.via}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold">{med.stock}</td>
                    <td className="py-2.5 px-4 text-[11px]">{med.activeIngredient}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-end"
          style={{ borderColor: 'var(--border)', background: 'var(--muted)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
