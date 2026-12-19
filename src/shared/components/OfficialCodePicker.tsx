import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import {
  findOfficialCode,
  loadCiiu4,
  loadCiuo08,
  searchOfficialCodes,
  type OfficialCodeEntry,
} from '@/domain/officialCodesCatalog'

interface Props {
  kind: 'CIUO' | 'CIIU'
  value: string
  onChange: (code: string, entry?: OfficialCodeEntry) => void
  required?: boolean
  placeholder?: string
  inputClassName?: string
}

export function OfficialCodePicker({
  kind,
  value,
  onChange,
  required,
  placeholder,
  inputClassName,
}: Props) {
  const [catalog, setCatalog] = useState<OfficialCodeEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError(false)
    const loader = kind === 'CIUO' ? loadCiuo08 : loadCiiu4
    loader()
      .then(rows => {
        if (alive) {
          setCatalog(rows)
          setLoading(false)
        }
      })
      .catch(() => {
        if (alive) {
          setLoadError(true)
          setLoading(false)
        }
      })
    return () => {
      alive = false
    }
  }, [kind])

  useEffect(() => {
    function handleOutside(ev: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const matched = useMemo(() => findOfficialCode(catalog, value), [catalog, value])

  const results = useMemo(() => {
    const q = query.trim()
    return searchOfficialCodes(catalog, q, q ? 30 : 20)
  }, [catalog, query])

  function handleSelect(entry: OfficialCodeEntry) {
    onChange(entry.code, entry)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          required={required}
          value={open ? query : value}
          onFocus={() => {
            setQuery(value)
            setOpen(true)
          }}
          onChange={e => {
            const v = e.target.value
            setQuery(v)
            setOpen(true)
            onChange(v.toUpperCase())
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setOpen(false)
              setQuery('')
            }
          }}
          placeholder={placeholder ?? (kind === 'CIUO' ? 'Ej. 8332 o camiones...' : 'Ej. C1020 o pesca...')}
          aria-label={kind === 'CIUO' ? 'Código CIUO-08' : 'Código CIIU Rev. 4.0'}
          autoComplete="off"
          className={
            inputClassName ??
            'w-full px-3 pr-14 py-2 rounded-xl border text-sm mono'
          }
          style={{
            background: 'var(--background)',
            borderColor: open ? 'var(--primary)' : 'var(--border)',
            color: 'var(--foreground)',
          }}
        />
        <div className="absolute right-2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('')
                setQuery('')
                setOpen(true)
              }}
              aria-label="Limpiar código"
              className="p-0.5 rounded hover:bg-slate-200/60 cursor-pointer"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!open) setQuery(value)
              setOpen(o => !o)
            }}
            aria-label="Desplegar catálogo"
            className="p-0.5 rounded hover:bg-slate-200/60 cursor-pointer"
            style={{ color: 'var(--muted-foreground)' }}
          >
            {open ? <Search className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Selected official description hint */}
      {!open && matched && (
        <p
          className="mt-1 text-[11px] leading-snug truncate"
          style={{ color: 'var(--muted-foreground)' }}
          title={`${matched.code} · ${matched.name} (${matched.group})`}
        >
          <span className="font-semibold" style={{ color: 'var(--primary)' }}>
            {kind === 'CIUO' ? 'CIUO-08:' : 'CIIU 4.0:'}
          </span>{' '}
          {matched.name}
        </p>
      )}
      {!open && !matched && value && !loading && !loadError && (
        <p className="mt-1 text-[11px]" style={{ color: 'var(--warning, #d97706)' }}>
          Código personalizado (no encontrado en {kind === 'CIUO' ? 'CIUO-08' : 'CIIU 4.0 Ecuador'})
        </p>
      )}

      {/* Searchable dropdown */}
      {open && (
        <div
          className="absolute z-50 left-0 right-0 mt-1 rounded-xl border shadow-xl overflow-hidden min-w-[260px]"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div
            className="px-3 py-1.5 border-b text-[10.5px] font-semibold flex items-center justify-between"
            style={{
              background: 'var(--background)',
              borderColor: 'var(--border)',
              color: 'var(--muted-foreground)',
            }}
          >
            <span>
              {loading
                ? 'Cargando catálogo oficial...'
                : loadError
                  ? 'No se pudo cargar el catálogo (puede escribir manual)'
                  : `${catalog.length} códigos ${kind === 'CIUO' ? 'CIUO-08 (INEC/OIT)' : 'CIIU Rev. 4.0 (Ecuador)'}`}
            </span>
            <span className="opacity-75">Buscar por código o nombre</span>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
            {!loading && !loadError && results.length === 0 ? (
              <div className="px-3 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Sin coincidencias para &ldquo;{query}&rdquo;. Puede mantener el código escrito manualmente.
              </div>
            ) : (
              results.map(item => {
                const isSelected = item.code.toUpperCase() === value.trim().toUpperCase()
                return (
                  <button
                    key={item.code}
                    type="button"
                    onMouseDown={e => {
                      e.preventDefault()
                      handleSelect(item)
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50/70 transition cursor-pointer flex items-start gap-2"
                    style={{
                      background: isSelected ? 'rgba(39, 62, 151, 0.08)' : undefined,
                    }}
                  >
                    <span
                      className="mono font-bold shrink-0 px-1.5 py-0.5 rounded text-[11px]"
                      style={{
                        background: 'rgba(39, 62, 151, 0.10)',
                        color: '#273E97',
                      }}
                    >
                      {item.code}
                    </span>
                    <span className="min-w-0">
                      <span className="font-semibold block leading-snug" style={{ color: 'var(--foreground)' }}>
                        {item.name}
                      </span>
                      <span className="text-[10.5px] block truncate" style={{ color: 'var(--muted-foreground)' }}>
                        {item.group}
                      </span>
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
