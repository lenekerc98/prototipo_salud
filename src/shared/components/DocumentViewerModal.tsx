import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, ExternalLink, FileText, X } from 'lucide-react'

export interface ViewableDocument {
  fileName: string
  mimeType: string
  dataUrl: string
}

/**
 * Límite por archivo adjunto. En este prototipo todo se guarda en el almacenamiento del navegador
 * (~5 MB en total); un archivo grande impediría guardar el resto de los datos.
 */
export const MAX_ATTACHMENT_KB = 1500

export function mimeFromDataUrl(dataUrl: string): string {
  const end = dataUrl.indexOf(';')
  return dataUrl.startsWith('data:') && end > 5 ? dataUrl.slice(5, end) : 'application/octet-stream'
}

export function isPdf(doc: { mimeType?: string; fileName?: string; dataUrl?: string }): boolean {
  return (
    doc.mimeType === 'application/pdf' ||
    /\.pdf$/i.test(doc.fileName ?? '') ||
    (doc.dataUrl ?? '').startsWith('data:application/pdf')
  )
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'))
    reader.readAsDataURL(file)
  })
}

/** Lee un PDF o imagen validando tipo y tamaño. Devuelve un mensaje de error si no es válido. */
export async function readAttachment(
  file: File,
): Promise<{ ok: true; doc: ViewableDocument } | { ok: false; error: string }> {
  const okType = file.type === 'application/pdf' || file.type.startsWith('image/')
  if (!okType) return { ok: false, error: 'Solo se permiten archivos PDF o imágenes.' }
  const sizeKb = Math.round(file.size / 1024)
  if (sizeKb > MAX_ATTACHMENT_KB) {
    return {
      ok: false,
      error: `El archivo pesa ${(sizeKb / 1024).toFixed(1)} MB; el máximo es ${(MAX_ATTACHMENT_KB / 1024).toFixed(1)} MB. Comprímalo o súbalo como foto.`,
    }
  }
  const dataUrl = await readFileAsDataUrl(file)
  return { ok: true, doc: { fileName: file.name, mimeType: file.type, dataUrl } }
}

/** Visor de PDF o imagen a pantalla completa, con opciones para abrir en otra pestaña y descargar. */
export function DocumentViewerModal({
  doc,
  title,
  onClose,
}: {
  doc: ViewableDocument
  title?: string
  onClose: () => void
}) {
  const pdf = isPdf(doc)
  // Los navegadores bloquean abrir PDF desde "data:"; se convierten a un enlace blob temporal.
  const [blobUrl, setBlobUrl] = useState<string | null>(null)

  useEffect(() => {
    let url: string | null = null
    let cancelled = false
    fetch(doc.dataUrl)
      .then(r => r.blob())
      .then(blob => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setBlobUrl(url)
      })
      .catch(() => setBlobUrl(null))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [doc.dataUrl])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const src = blobUrl ?? doc.dataUrl

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[92vh] rounded-2xl border overflow-hidden shadow-2xl flex flex-col"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
            <div className="min-w-0">
              {title && <p className="text-xs font-extrabold truncate">{title}</p>}
              <p className="text-[11px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                {doc.fileName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1"
                style={{ borderColor: 'var(--border)' }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Abrir en pestaña</span>
              </a>
            )}
            <a
              href={src}
              download={doc.fileName}
              className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1"
              style={{ borderColor: 'var(--border)' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Descargar</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--muted)]"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 bg-slate-900/5 flex items-center justify-center overflow-auto">
          {pdf ? (
            blobUrl ? (
              <iframe src={blobUrl} title={doc.fileName} className="w-full h-full border-0" />
            ) : (
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Cargando documento…
              </p>
            )
          ) : (
            <img src={src} alt={doc.fileName} className="max-w-full max-h-full object-contain p-3" />
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
