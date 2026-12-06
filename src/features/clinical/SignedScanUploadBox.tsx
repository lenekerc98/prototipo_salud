import { useRef, useState } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileDown,
  FileUp,
  Printer,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import type { ScannedSignedDocument } from '@/domain/types'
import { loadSignatureConfig } from '@/features/certificates/DoctorSignatureBox'
import { useApp } from '@/store/AppContext'

interface Props {
  targetType: 'FEMO' | 'ACCIDENTE' | 'VACUNA' | 'CONSULTA' | 'CERTIFICADO'
  recordId: string
  documentLabel: string
  currentScan?: ScannedSignedDocument
  signingPdf: boolean
  onDownloadSignedPdf: () => void
  onPrintPaper: () => void
}

const MAX_FILE_BYTES = 4 * 1024 * 1024 // 4 MB limit for safe localStorage persistence

export function SignedScanUploadBox({
  targetType,
  recordId,
  documentLabel,
  currentScan,
  signingPdf,
  onDownloadSignedPdf,
  onPrintPaper,
}: Props) {
  const { session, attachSignedScan, notify } = useApp()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)

  const sigCfg = loadSignatureConfig()
  const hasP12 = Boolean(sigCfg.p12Creds)

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (file.size > MAX_FILE_BYTES) {
      notify(
        'warn',
        'Archivo demasiado grande',
        'Sube un PDF o imagen escaneada de hasta 4 MB para guardarlo en el historial local.',
      )
      return
    }

    setUploading(true)
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUrl) {
        setUploading(false)
        notify('error', 'No se pudo leer el archivo escaneado')
        return
      }
      const d = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`

      attachSignedScan(targetType, recordId, {
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        dataUrl,
        uploadedAt: stamp,
        uploadedBy: session?.user?.name ?? 'Médico Ocupacional',
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      })
      setUploading(false)
    }
    reader.onerror = () => {
      setUploading(false)
      notify('error', 'Error al leer el archivo escaneado')
    }
    reader.readAsDataURL(file)
  }

  function handleOpenUploadedScan() {
    if (!currentScan) return
    const a = document.createElement('a')
    a.href = currentScan.dataUrl
    a.download = currentScan.fileName
    a.target = '_blank'
    a.rel = 'noreferrer'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <div
      data-print-hide
      className="px-5 py-3.5 border-b border-slate-200 bg-sky-50/70 space-y-2.5 text-xs"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,image/jpeg,image/png,image/webp"
        onChange={handleFileSelected}
        className="hidden"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* PASO 1: DESCARGAR DOCUMENTO FIRMADO POR EL MÉDICO (.p12) */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#00529b] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Paso 1 · Documento Firmado por el Médico
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {hasP12
                  ? `Firma electrónica .p12 activa (${sigCfg.p12Creds?.cn}). Descarga el PDF firmado o imprime para la firma del atendido.`
                  : 'Vincula tu firma .p12 para descargar el PDF firmado electrónicamente o imprime en papel.'}
              </p>
            </div>
            {hasP12 && (
              <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 shrink-0">
                .p12 Lista
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingPdf}
              onClick={onDownloadSignedPdf}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingPdf ? 'Generando PDF...' : 'Descargar PDF Firmado (.p12)'}
            </button>
            <button
              type="button"
              onClick={onPrintPaper}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#00529b] border border-[#00529b]/30 bg-white hover:bg-sky-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir A4
            </button>
          </div>
        </div>

        {/* PASO 2: SUBIR DOCUMENTO ESCANEADO CON LA FIRMA DEL ATENDIDO */}
        <div
          className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
            currentScan
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-amber-300/80 bg-amber-50/50'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
                  currentScan ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {currentScan ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Paso 2 · Firmado por Médico + Atendido (Escaneado)
                  </>
                ) : (
                  <>
                    <FileUp className="w-3.5 h-3.5 shrink-0" />
                    Paso 2 · Subir Documento con Firma del Atendido
                  </>
                )}
              </p>
              {currentScan ? (
                <p className="text-[11px] text-emerald-900 mt-0.5 truncate">
                  <strong>{currentScan.fileName}</strong> ({currentScan.sizeKb} KB) · Subido el{' '}
                  <span className="mono">{currentScan.uploadedAt}</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Una vez que el atendido firme {documentLabel}, escanea o fotografía el documento y
                  súbelo aquí (PDF, JPG o PNG).
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentScan ? (
              <>
                <button
                  type="button"
                  onClick={handleOpenUploadedScan}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Ver / Descargar Escaneado
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => inputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Reemplazar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('¿Quitar el documento escaneado adjunto?')) {
                      attachSignedScan(targetType, recordId, undefined)
                    }
                  }}
                  className="p-1.5 rounded-lg border border-red-200 text-red-600 bg-white hover:bg-red-50 cursor-pointer"
                  title="Quitar escaneo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-[#00529b] hover:bg-[#003f7a] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileUp className="w-3.5 h-3.5" />
                {uploading ? 'Subiendo archivo...' : 'Subir Escaneo con Firma del Atendido'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
