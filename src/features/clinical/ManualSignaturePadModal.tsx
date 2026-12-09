import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Eraser, PenTool, X } from 'lucide-react'

interface Props {
  title: string
  subtitle?: string
  signerLabel: string
  onSave: (pngDataUrl: string) => void
  onClose: () => void
}

export function ManualSignaturePadModal({
  title,
  subtitle,
  signerLabel,
  onSave,
  onClose,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isDrawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const [hasStroke, setHasStroke] = useState(false)
  const [inkColor, setInkColor] = useState<'#0f172a' | '#003d7a'>('#003d7a')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = 560
    const height = 210
    canvas.width = width * dpr
    canvas.height = height * dpr
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.scale(dpr, dpr)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.lineWidth = 2.4
      ctx.strokeStyle = inkColor
    }
  }, [])

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) {
      ctx.strokeStyle = inkColor
    }
  }, [inkColor])

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * 560,
      y: ((e.clientY - rect.top) / rect.height) * 210,
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = getPoint(e)
    isDrawingRef.current = true
    lastPointRef.current = pt
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) {
      ctx.strokeStyle = inkColor
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(pt.x, pt.y)
      ctx.lineTo(pt.x + 0.1, pt.y + 0.1)
      ctx.stroke()
    }
    setHasStroke(true)
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !lastPointRef.current) return
    e.preventDefault()
    const pt = getPoint(e)
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) {
      ctx.strokeStyle = inkColor
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y)
      ctx.lineTo(pt.x, pt.y)
      ctx.stroke()
    }
    lastPointRef.current = pt
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    lastPointRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  function handleClear() {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.restore()
    }
    setHasStroke(false)
  }

  function handleConfirm() {
    const canvas = canvasRef.current
    if (!canvas || !hasStroke) return
    const pngDataUrl = canvas.toDataURL('image/png')
    onSave(pngDataUrl)
  }

  return createPortal(
    <div
      data-print-hide
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl overflow-hidden">
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
        >
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 shrink-0" />
            <div>
              <h3 className="font-display text-sm font-extrabold leading-tight">{title}</h3>
              {subtitle && <p className="text-[11px] opacity-90">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-slate-600">
              Traza tu firma usando el <strong>mouse, pantalla táctil o lápiz óptico</strong> dentro
              del recuadro:
            </p>
            <div className="flex items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-slate-500">Tinta:</span>
              <button
                type="button"
                onClick={() => setInkColor('#003d7a')}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border cursor-pointer ${
                  inkColor === '#003d7a'
                    ? 'bg-[#003d7a] text-white border-[#003d7a]'
                    : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                Azul
              </button>
              <button
                type="button"
                onClick={() => setInkColor('#0f172a')}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border cursor-pointer ${
                  inkColor === '#0f172a'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                Negro
              </button>
            </div>
          </div>

          <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 overflow-hidden">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ touchAction: 'none' }}
              className="w-full h-[210px] block cursor-crosshair bg-white"
            />
            <div className="pointer-events-none absolute inset-x-8 bottom-7 border-b border-slate-300" />
            <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {signerLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClear}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Limpiar trazo
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50 font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!hasStroke}
                onClick={handleConfirm}
                className="px-4 py-2 rounded-xl text-white font-extrabold bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <CheckCircle2 className="w-4 h-4" />
                Guardar Firma Manual
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
