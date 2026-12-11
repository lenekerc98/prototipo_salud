import { useRef, useState } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileDown,
  FileUp,
  PenTool,
  Printer,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import type { ScannedSignedDocument } from '@/domain/types'
import { loadSignatureConfig } from '@/features/signatures/DoctorSignatureBox'
import { ManualSignaturePadModal } from '@/shared/components/ManualSignaturePadModal'
import { useApp } from '@/app/providers/AppContext'

interface Props {
  targetType: 'FEMO' | 'ACCIDENTE' | 'VACUNA' | 'CONSULTA' | 'CERTIFICADO' | 'CONSENTIMIENTO'
  recordId: string
  documentLabel: string
  currentScan?: ScannedSignedDocument
  signingPdf: boolean
  readOnly?: boolean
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
  readOnly,
  onDownloadSignedPdf,
  onPrintPaper,
}: Props) {
  const { session, attachSignedScan, notify } = useApp()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [manualPadOpen, setManualPadOpen] = useState(false)

  const isCollaboratorReadOnly = readOnly || session?.mode === 'collaborator'
  if (isCollaboratorReadOnly) {
    return null
  }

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
    const finishSave = (dataUrl: string, mimeType: string, sizeBytes: number) => {
      const d = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`

      attachSignedScan(targetType, recordId, {
        fileName: file.name,
        mimeType,
        dataUrl,
        uploadedAt: stamp,
        uploadedBy: session?.user?.name ?? 'Médico Ocupacional',
        sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
        signatureSource: 'SCAN',
      })
      setUploading(false)
    }

    const reader = new FileReader()
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!rawDataUrl) {
        setUploading(false)
        notify('error', 'No se pudo leer el archivo escaneado')
        return
      }
      // Compress large images automatically to preserve localStorage quota
      if (file.type.startsWith('image/') && file.size > 350 * 1024) {
        const img = new Image()
        img.onload = () => {
          const maxDim = 1600
          const ratio = Math.min(1, maxDim / Math.max(img.width, img.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(img.width * ratio)
          canvas.height = Math.round(img.height * ratio)
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
            const compressed = canvas.toDataURL('image/jpeg', 0.78)
            finishSave(compressed, 'image/jpeg', Math.round((compressed.length * 3) / 4))
            return
          }
          finishSave(rawDataUrl, file.type, file.size)
        }
        img.onerror = () => finishSave(rawDataUrl, file.type, file.size)
        img.src = rawDataUrl
        return
      }
      finishSave(rawDataUrl, file.type || 'application/pdf', file.size)
    }
    reader.onerror = () => {
      setUploading(false)
      notify('error', 'Error al leer el archivo escaneado')
    }
    reader.readAsDataURL(file)
  }

  function handleSaveManualSignature(pngDataUrl: string) {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    const approxBytes = Math.round((pngDataUrl.length * 3) / 4)

    attachSignedScan(targetType, recordId, {
      fileName: `firma-manual-${targetType.toLowerCase()}.png`,
      mimeType: 'image/png',
      dataUrl: pngDataUrl,
      uploadedAt: stamp,
      uploadedBy: session?.user?.name ?? 'Médico Ocupacional',
      sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
      signatureSource: 'MANUAL_PAD',
    })
    setManualPadOpen(false)
    notify(
      'success',
      'Firma manual del atendido guardada',
      'Se incrustará automáticamente al descargar el PDF oficial MSP.',
    )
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
          className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${currentScan
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-amber-300/80 bg-amber-50/50'
            }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${currentScan ? 'text-emerald-700' : 'text-amber-800'
                  }`}
              >
                {currentScan ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {currentScan.signatureSource === 'MANUAL_PAD'
                      ? 'Paso 2 · Firma Manual del Atendido Registrada'
                      : 'Paso 2 · Firmado por Médico + Atendido (Escaneado)'}
                  </>
                ) : (
                  <>
                    <FileUp className="w-3.5 h-3.5 shrink-0" />
                    Paso 2 · Firma Manual del Atendido o Subir Escaneo
                  </>
                )}
              </p>
              {currentScan ? (
                <div className="mt-1 space-y-1">
                  <p className="text-[11px] text-emerald-900 truncate">
                    <strong>{currentScan.fileName}</strong> ({currentScan.sizeKb} KB) ·{' '}
                    <span className="mono">{currentScan.uploadedAt}</span>
                  </p>
                  {currentScan.signatureSource === 'MANUAL_PAD' && (
                    <div className="inline-flex items-center gap-2 px-2 py-1 rounded-lg bg-white border border-emerald-200">
                      <img
                        src={currentScan.dataUrl}
                        alt="Firma manual del atendido"
                        className="h-8 max-w-[140px] object-contain"
                      />
                      <span className="text-[10px] font-bold text-emerald-700">
                        Se incluye en el PDF MSP
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-600 mt-0.5">
                  El atendido puede firmar directamente con <strong>Firma Manual</strong> en
                  pantalla (se inserta en el PDF MSP) o subir el escaneo físico de {documentLabel}.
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
                  {currentScan.signatureSource === 'MANUAL_PAD'
                    ? 'Ver Firma PNG'
                    : 'Ver / Descargar Escaneado'}
                </button>
                <button
                  type="button"
                  onClick={() => setManualPadOpen(true)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#00529b] border border-[#00529b]/35 bg-white hover:bg-sky-50 flex items-center gap-1 cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Firma Manual
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => inputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Subir Escaneo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('¿Quitar la firma o documento escaneado adjunto?')) {
                      attachSignedScan(targetType, recordId, undefined)
                    }
                  }}
                  className="p-1.5 rounded-lg border border-red-200 text-red-600 bg-white hover:bg-red-50 cursor-pointer"
                  title="Quitar adjunto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setManualPadOpen(true)}
                  className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-teal-600 hover:bg-teal-700 flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Firma Manual
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => inputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-[#00529b] hover:bg-[#003f7a] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  {uploading ? 'Subiendo archivo...' : 'Subir Escaneo'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {manualPadOpen && (
        <ManualSignaturePadModal
          title="Firma Manual del Colaborador / Atendido"
          subtitle={`Firma conforme de ${documentLabel} · Se incrustará automáticamente en el PDF oficial MSP`}
          signerLabel="FIRMA DEL TRABAJADOR / ATENDIDO"
          onSave={handleSaveManualSignature}
          onClose={() => setManualPadOpen(false)}
        />
      )}
    </div>
  )
}
