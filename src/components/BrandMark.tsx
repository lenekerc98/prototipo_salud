import { useState } from 'react'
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
import { useApp } from '@/store/AppContext'

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center shadow-xs shrink-0"
        style={{
          background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)',
        }}
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5 text-white" fill="none">
          <path
            d="M11.5 5h5v6.5H23v5h-6.5V23h-5v-6.5H5v-5h6.5V5Z"
            fill="currentColor"
          />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <span
            className="font-display font-extrabold text-lg tracking-tight"
            style={{ color: 'var(--primary)' }}
          >
            {BRAND_NAME}
          </span>
          <span
            className="mono text-[10px] font-bold px-1.5 py-0.5 rounded uppercase"
            style={{
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            MSP
          </span>
        </div>
        {!compact && (
          <p className="text-[11px] font-medium" style={{ color: 'var(--muted-foreground)' }}>
            {BRAND_SUBTITLE}
          </p>
        )}
      </div>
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
