import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Database,
  Info,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react'
import { BRAND_NAME, BRAND_SUBTITLE } from '@/domain/catalogs'
import { useApp } from '@/app/providers/AppContext'

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none min-w-0 max-w-full overflow-hidden">
      <div
        className="h-10 px-2.5 rounded-xl flex items-center justify-center shadow-xs shrink-0 border-b-2"
        style={{
          background: '#273E97',
          borderColor: '#E06F1C',
        }}
      >
        <svg viewBox="0 0 96 44" className="h-8 w-auto" fill="none" aria-label="Centro médico CERO">
          <path d="M68 4 H90 Q93 4 93 7 V18" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M3 24 V37 Q3 40 6 40 H40" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <text
            x="10"
            y="13.5"
            fill="#FFFFFF"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="8.5"
            fontWeight="700"
          >
            Centro médico
          </text>
          <text
            x="10"
            y="34"
            fill="#FFFFFF"
            fontFamily="Arial Rounded MT Bold, Arial, Helvetica, sans-serif"
            fontSize="24"
            fontWeight="900"
            letterSpacing="-0.8"
          >
            cer
          </text>
          <circle cx="58.5" cy="26.5" r="7" stroke="#E06F1C" strokeWidth="4.6" fill="none" />
        </svg>
      </div>
      {compact ? (
        <div className="leading-tight min-w-0">
          <p
            className="font-display font-extrabold text-xs tracking-tight truncate"
            style={{ color: 'var(--primary)' }}
          >
            ENLA S.A.
          </p>
          <p className="text-[10px] font-semibold truncate" style={{ color: 'var(--muted-foreground)' }}>
            Salud Ocupacional
          </p>
        </div>
      ) : (
        <div className="leading-tight min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="font-display font-extrabold text-sm sm:text-base tracking-tight truncate"
              style={{ color: 'var(--primary)' }}
            >
              {BRAND_NAME}
            </span>
            <span
              className="mono text-[9.5px] font-extrabold px-1.5 py-0.5 rounded uppercase shrink-0"
              style={{
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              ENLA
            </span>
          </div>
          <p className="text-[11px] font-medium truncate" style={{ color: 'var(--muted-foreground)' }}>
            {BRAND_SUBTITLE}
          </p>
        </div>
      )}
    </div>
  )
}

type FontScaleMode = 'normal' | 'large' | 'xlarge'
const FONT_SIZE_KEY = 'cero.ui.fontSize.v1'

export function FontSizeControl() {
  const [size, setSize] = useState<FontScaleMode>(() => {
    try {
      const saved = window.localStorage.getItem(FONT_SIZE_KEY)
      if (saved === 'large' || saved === 'xlarge') return saved
    } catch {
      // ignore
    }
    return 'normal'
  })

  useEffect(() => {
    if (size === 'normal') {
      document.documentElement.removeAttribute('data-font-size')
    } else {
      document.documentElement.setAttribute('data-font-size', size)
    }
    try {
      window.localStorage.setItem(FONT_SIZE_KEY, size)
    } catch {
      // ignore
    }
  }, [size])

  return (
    <div
      className="inline-flex items-center rounded-lg border p-0.5"
      style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
      title="Aumentar tamaño de letra para una lectura más cómoda"
    >
      {(
        [
          { id: 'normal' as const, label: 'A', cls: 'text-[11px]' },
          { id: 'large' as const, label: 'A+', cls: 'text-xs' },
          { id: 'xlarge' as const, label: 'A++', cls: 'text-[13px]' },
        ]
      ).map(opt => {
        const active = size === opt.id
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSize(opt.id)}
            className={`px-2 py-1 rounded-md font-extrabold cursor-pointer transition-colors ${opt.cls}`}
            style={{
              background: active ? 'var(--accent)' : 'transparent',
              color: active ? '#ffffff' : 'var(--muted-foreground)',
            }}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export function DataResetControl() {
  const { autoResetOnBoot, setAutoReset, resetToSeed, clearOperations, bootWasReset } = useApp()
  const [open, setOpen] = useState(false)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors hover:opacity-90"
        style={{
          background: 'var(--card)',
          borderColor: 'var(--border)',
          color: 'var(--foreground)',
        }}
        title="Gestión y limpieza de datos de prueba"
      >
        <Database className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
        <span className="hidden sm:inline">Datos Demo</span>
        {autoResetOnBoot && (
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: '#10b981' }}
            title="Auto-limpieza al reiniciar servicio activa"
          />
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 mt-2 w-80 rounded-2xl border shadow-xl p-4 z-50 space-y-3"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--foreground)' }}>
                  Control de datos del prototipo
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                  Datos precargados localmente para demostración sin backend.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg hover:opacity-70 cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bootWasReset && (
              <div
                className="text-[11px] px-2.5 py-2 rounded-xl border flex items-center gap-2"
                style={{
                  background: 'rgba(16, 185, 129, 0.08)',
                  borderColor: 'rgba(16, 185, 129, 0.3)',
                  color: '#059669',
                }}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Servicio iniciado limpio: datos demo restaurados automáticamente.</span>
              </div>
            )}

            <label
              className="flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer"
              style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
            >
              <input
                type="checkbox"
                checked={autoResetOnBoot}
                onChange={e => setAutoReset(e.target.checked)}
                className="mt-0.5 accent-[#00529b]"
              />
              <span className="text-[11px] leading-snug" style={{ color: 'var(--foreground)' }}>
                <strong className="block">Limpiar automáticamente al iniciar servicio</strong>
                <span style={{ color: 'var(--muted-foreground)' }}>
                  Cada vez que reinicies <code className="mono">npm run dev</code>, se borran las pruebas anteriores.
                </span>
              </span>
            </label>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  resetToSeed()
                  setOpen(false)
                }}
                className="w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all hover:opacity-90"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'var(--primary)',
                  color: 'var(--primary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar datos demo iniciales
              </button>
              <button
                type="button"
                onClick={() => {
                  clearOperations()
                  setOpen(false)
                }}
                className="w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all hover:bg-red-500/10 text-red-600 border-red-300"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar nóminas, exámenes y fichas (cero)
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function ToastStack() {
  const { toasts, dismissToast } = useApp()
  if (toasts.length === 0) return null

  return (
    <div
      data-print-hide
      className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
    >
      {toasts.map(t => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          ) : t.type === 'warn' || t.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
          )

        return (
          <div
            key={t.id}
            className="rounded-xl border shadow-lg px-3.5 py-3 flex items-start gap-2.5"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold" style={{ color: 'var(--foreground)' }}>
                {t.title}
              </p>
              {t.description && (
                <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--muted-foreground)' }}>
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="p-0.5 rounded hover:opacity-70 cursor-pointer"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
