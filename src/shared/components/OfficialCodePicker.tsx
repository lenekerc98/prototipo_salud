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
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const matched = useMemo(() => findOfficialCode(catalog, value), [catalog, value])
  const displayValue = matched ? matched.name : value

  const results = useMemo(() => {
    const q = query.trim()
    return searchOfficialCodes(catalog, q, q ? 30 : 25)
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
          value={open ? query : displayValue}
          title={displayValue}
          onFocus={() => {
            setQuery('')
            setOpen(true)
          }}
          onChange={e => {
            const v = e.target.value
            setQuery(v)
            setOpen(true)
            if (!v.trim()) onChange('')
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setOpen(false)
              setQuery('')
            }
          }}
          placeholder={
            placeholder ??
            (kind === 'CIUO'
              ? 'Buscar ocupación o actividad...'
              : 'Buscar actividad económica...')
          }
          aria-label={kind === 'CIUO' ? 'Ocupación o actividad' : 'Nombre de actividad económica'}
          autoComplete="off"
          className={
            inputClassName ??
            'w-full px-3 pr-14 py-2 rounded-xl border text-sm'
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
              aria-label="Limpiar selección"
              className="p-0.5 rounded hover:bg-slate-200/60 cursor-pointer"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!open) setQuery('')
              setOpen(o => !o)
            }}
            aria-label="Desplegar actividades"
            className="p-0.5 rounded hover:bg-slate-200/60 cursor-pointer"
            style={{ color: 'var(--muted-foreground)' }}
          >
            {open ? <Search className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Searchable dropdown — solo nombres de actividades */}
      {open && (
        <div
          className="absolute z-50 left-0 right-0 mt-1 rounded-xl border shadow-xl overflow-hidden min-w-[260px]"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          {(loading || loadError) && (
            <div
              className="px-3 py-2 border-b text-xs"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--muted-foreground)',
              }}
            >
              {loading
                ? 'Cargando actividades...'
                : 'No se pudo cargar el listado de actividades.'}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
            {!loading && !loadError && results.length === 0 ? (
              <div className="px-3 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Sin coincidencias para &ldquo;{query}&rdquo;.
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
                    className="w-full text-left px-3 py-2.5 text-xs hover:bg-blue-50/70 transition cursor-pointer"
                    style={{
                      background: isSelected ? 'rgba(39, 62, 151, 0.08)' : undefined,
                    }}
                  >
                    <span
                      className="font-semibold block leading-snug"
                      style={{ color: isSelected ? '#273E97' : 'var(--foreground)' }}
                    >
                      {item.name}
                    </span>
                    <span
                      className="text-[11px] block truncate mt-0.5"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      {item.group.replace(/^[A-U]\.\s*/, '')}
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
