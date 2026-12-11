import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  FileDown,
  KeyRound,
  Lock,
  PenTool,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import QRCode from 'qrcode'
import { ManualSignaturePadModal } from '@/shared/components/ManualSignaturePadModal'
import {
  buildFirmaEcOfficialQrText,
  generateAndSignPadesPdf,
  type SignedDocumentPayload,
  type UnlockedP12Credentials,
  unlockAndExtractP12,
} from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp } from '@/app/providers/AppContext'

const SIGNATURE_STORAGE_KEY = 'salud123.doctor.signature.v1'

export interface SignatureConfig {
  mode: 'FIRMA_EC' | 'IMAGE'
  qrMode: 'FIRMA_EC_MINTEL' | 'WEB_URL'
  signerName: string
  signerCedula: string
  issuerName: string
  serialNumber: string
  imageDataUrl?: string
  p12Creds?: UnlockedP12Credentials
}

export const DEFAULT_SIGNATURE_CONFIG: SignatureConfig = {
  mode: 'FIRMA_EC',
  qrMode: 'FIRMA_EC_MINTEL',
  signerName: 'LENEKER NEIL CEDEÑO ZAMBRANO',
  signerCedula: '0956377444',
  issuerName: 'AUTORIDAD DE CERTIFICACION ACREDITADA ARCOTEL - ECUADOR',
  serialNumber: '351AC6ECDFA1E7D8',
}

export function loadSignatureConfig(): SignatureConfig {
  try {
    const raw = window.localStorage.getItem(SIGNATURE_STORAGE_KEY)
    if (!raw) return DEFAULT_SIGNATURE_CONFIG
    const parsed = JSON.parse(raw) as Partial<SignatureConfig>
    return {
      mode: parsed.mode === 'IMAGE' && parsed.imageDataUrl ? 'IMAGE' : 'FIRMA_EC',
      qrMode: parsed.qrMode === 'WEB_URL' ? 'WEB_URL' : 'FIRMA_EC_MINTEL',
      signerName: parsed.signerName?.trim() || DEFAULT_SIGNATURE_CONFIG.signerName,
      signerCedula: parsed.signerCedula?.trim() || DEFAULT_SIGNATURE_CONFIG.signerCedula,
      issuerName: parsed.issuerName?.trim() || DEFAULT_SIGNATURE_CONFIG.issuerName,
      serialNumber: parsed.serialNumber?.trim() || DEFAULT_SIGNATURE_CONFIG.serialNumber,
      imageDataUrl: parsed.imageDataUrl,
      p12Creds: parsed.p12Creds,
    }
  } catch {
    return DEFAULT_SIGNATURE_CONFIG
  }
}

function saveSignatureConfig(cfg: SignatureConfig) {
  try {
    window.localStorage.setItem(SIGNATURE_STORAGE_KEY, JSON.stringify(cfg))
    window.dispatchEvent(new CustomEvent('salud123-signature-updated'))
  } catch {
    // ignore quota errors
  }
}

export interface VerificationQrPayload {
  signerName: string
  signerCedula: string
  issuerName: string
  serialNumber: string
  medicoMsp: string
  medicoEspecialidad: string
  documentFolio: string
  issueDate: string
  collaboratorName?: string
  collaboratorCedula?: string
  companyName?: string
  aptitudLabel?: string
  verificationCode?: string
}

export function buildVerificationUrl(payload: VerificationQrPayload): string {
  const origin = window.location.origin
  const pathname = window.location.pathname
  const baseUrl =
    origin.includes('localhost') || origin.includes('127.0.0.1')
      ? 'https://lenekerc98.github.io/prototipo_salud/'
      : `${origin}${pathname}`

  const params = new URLSearchParams()
  params.set('verificar', 'firmaec')
  params.set('firmante', payload.signerName)
  params.set('ci', payload.signerCedula)
  params.set('serial', payload.serialNumber)
  params.set('ca', payload.issuerName)
  params.set('msp', payload.medicoMsp)
  params.set('folio', payload.documentFolio)
  params.set('fecha', payload.issueDate)
  if (payload.collaboratorName) params.set('paciente', payload.collaboratorName)
  if (payload.collaboratorCedula) params.set('cipac', payload.collaboratorCedula)
  if (payload.companyName) params.set('empresa', payload.companyName)
  if (payload.aptitudLabel) params.set('aptitud', payload.aptitudLabel)
  if (payload.verificationCode) params.set('codigo', payload.verificationCode)

  return `${baseUrl}?${params.toString()}`
}

function RealScannableQr({
  qrContent,
  onClickPreview,
}: {
  qrContent: string
  onClickPreview?: () => void
}) {
  const [dataUrl, setDataUrl] = useState<string>('')

  useEffect(() => {
    let active = true
    QRCode.toDataURL(qrContent, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 180,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then(url => {
        if (active) setDataUrl(url)
      })
      .catch(() => {
        // ignore
      })
    return () => {
      active = false
    }
  }, [qrContent])

  if (!dataUrl) {
    return <div className="w-20 h-20 shrink-0 bg-slate-100 rounded border border-slate-300" />
  }

  return (
    <img
      src={dataUrl}
      alt="Código QR FirmaEC Verificable"
      onClick={onClickPreview}
      title="Escanea este código QR con FirmaEC o cámara del celular, o haz clic para previsualizar"
      className="w-20 h-20 shrink-0 bg-white p-1 rounded border border-slate-300 cursor-pointer hover:border-[#00529b]"
    />
  )
}

interface DoctorSignatureBoxProps {
  medicoNombre: string
  medicoEspecialidad: string
  medicoMsp: string
  documentFolio: string
  issueDate?: string
  signedAt?: string
  collaboratorName?: string
  collaboratorCedula?: string
  companyName?: string
  aptitudLabel?: string
  verificationCode?: string
  signedPdfPayload?: Omit<SignedDocumentPayload, 'signedAtIso'>
}

export function DoctorSignatureBox({
  medicoNombre,
  medicoEspecialidad,
  medicoMsp,
  documentFolio,
  issueDate,
  signedAt,
  collaboratorName,
  collaboratorCedula,
  companyName,
  aptitudLabel,
  verificationCode,
  signedPdfPayload,
}: DoctorSignatureBoxProps) {
  const [config, setConfig] = useState<SignatureConfig>(() => loadSignatureConfig())
  const [p12ModalOpen, setP12ModalOpen] = useState(false)
  const [pendingP12File, setPendingP12File] = useState<File | null>(null)
  const [p12Password, setP12Password] = useState('')
  const [p12Error, setP12Error] = useState('')
  const [p12Loading, setP12Loading] = useState(false)
  const [verifyPreviewOpen, setVerifyPreviewOpen] = useState(false)
  const [downloadingSignedPdf, setDownloadingSignedPdf] = useState(false)
  const [manualPadOpen, setManualPadOpen] = useState(false)

  // Captura la fecha y hora exacta en que se emite o visualiza la firma
  const [liveTimestamp] = useState<string>(() => formatEcuadorIsoTimestamp(new Date()))
  const stampTimestamp = signedAt || liveTimestamp

  useEffect(() => {
    const handler = () => setConfig(loadSignatureConfig())
    const openLinkHandler = () => {
      setP12Error(
        'Para descargar el PDF firmado criptográficamente (PAdES) y validarlo en FirmaEC 5.3.0, selecciona tu archivo .p12 e ingresa tu contraseña una sola vez.',
      )
      setP12ModalOpen(true)
    }
    window.addEventListener('salud123-signature-updated', handler)
    window.addEventListener('salud123-open-p12-modal', openLinkHandler)
    return () => {
      window.removeEventListener('salud123-signature-updated', handler)
      window.removeEventListener('salud123-open-p12-modal', openLinkHandler)
    }
  }, [])

  function updateConfig(partial: Partial<SignatureConfig>) {
    const next = { ...config, ...partial }
    setConfig(next)
    saveSignatureConfig(next)
  }

  function handleUploadImage(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateConfig({
          mode: 'IMAGE',
          imageDataUrl: reader.result,
        })
      }
    }
    reader.readAsDataURL(file)
  }

  async function handleLinkP12Submit(e: React.FormEvent) {
    e.preventDefault()
    if (!pendingP12File) {
      setP12Error('Selecciona tu archivo .p12 primero.')
      return
    }
    setP12Error('')
    setP12Loading(true)
    try {
      const creds = await unlockAndExtractP12(pendingP12File, p12Password)
      updateConfig({
        mode: 'FIRMA_EC',
        signerName: creds.cn,
        signerCedula: creds.cedula,
        issuerName: creds.issuerName,
        serialNumber: creds.serialNumber,
        p12Creds: creds,
      })
      setP12ModalOpen(false)
      setPendingP12File(null)
      setP12Password('')
    } catch (err) {
      setP12Error(err instanceof Error ? err.message : 'No se pudo desencriptar el archivo .p12')
    } finally {
      setP12Loading(false)
    }
  }

  async function handleDownloadPadesSignedPdf() {
    if (!config.p12Creds) {
      setP12Error(
        'Para descargar el PDF con firma criptográfica PAdES verificable en FirmaEC, vincula primero tu archivo .p12 con su contraseña (solo se hace 1 vez).',
      )
      setP12ModalOpen(true)
      return
    }
    if (!signedPdfPayload) return

    setDownloadingSignedPdf(true)
    try {
      const currentSignTime = formatEcuadorIsoTimestamp(new Date())
      const pdfBytes = await generateAndSignPadesPdf(
        {
          ...signedPdfPayload,
          signedAtIso: signedAt || currentSignTime,
        },
        config.p12Creds,
      )
      const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${documentFolio}-firmado.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      window.alert(
        err instanceof Error
          ? err.message
          : 'Error al firmar criptográficamente el PDF con tu certificado .p12.',
      )
    } finally {
      setDownloadingSignedPdf(false)
    }
  }

  // Official MINTEL FirmaEC QR text vs Web Verification URL
  const firmaEcMintelQrText = buildFirmaEcOfficialQrText({
    signerName: config.signerName,
    signedAtIso: stampTimestamp,
  })

  const webQrUrl = buildVerificationUrl({
    signerName: config.signerName,
    signerCedula: config.signerCedula,
    issuerName: config.issuerName,
    serialNumber: config.serialNumber,
    medicoMsp,
    medicoEspecialidad,
    documentFolio,
    issueDate: stampTimestamp,
    collaboratorName,
    collaboratorCedula,
    companyName,
    aptitudLabel,
    verificationCode,
  })

  const activeQrContent =
    config.qrMode === 'FIRMA_EC_MINTEL' ? firmaEcMintelQrText : webQrUrl

  return (
    <div className="rounded-xl border border-slate-200 p-3.5 print:p-2.5 text-center flex flex-col justify-between min-h-[185px] print:min-h-[125px] relative bg-white">
      {/* Interactive Toolbar (Hidden when printing to PDF/A4) */}
      <div
        data-print-hide
        className="flex flex-wrap items-center justify-between gap-1.5 pb-2 mb-2 border-b border-dashed border-slate-200 text-[10px]"
      >
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'FIRMA_EC', qrMode: 'FIRMA_EC_MINTEL' })}
            className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              config.mode === 'FIRMA_EC' && config.qrMode === 'FIRMA_EC_MINTEL'
                ? 'bg-[#00529b] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Formato QR oficial de MINTEL FirmaEC (FIRMADO POR / FECHA / VALIDAR CON: www.firmadigital.gob.ec)"
          >
            <QrCode className="w-3 h-3" />
            QR FirmaEC Oficial
          </button>
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'FIRMA_EC', qrMode: 'WEB_URL' })}
            className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              config.mode === 'FIRMA_EC' && config.qrMode === 'WEB_URL'
                ? 'bg-[#00529b] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="QR con enlace web directo al validador en línea"
          >
            QR Web
          </button>
          <button
            type="button"
            onClick={() => setManualPadOpen(true)}
            className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              config.mode === 'IMAGE'
                ? 'bg-[#00529b] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Dibujar firma manual del médico con mouse o pantalla táctil"
          >
            <PenTool className="w-3 h-3" />
            Firma Manual
          </button>
          <label
            className="px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors text-slate-600 hover:text-slate-900"
            title="Subir captura o imagen PNG/JPG de tu firma"
          >
            <Upload className="w-3 h-3" />
            Imagen
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => {
                const f = e.target.files?.[0]
                if (f) handleUploadImage(f)
                e.target.value = ''
              }}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setP12Error('')
              setP12ModalOpen(true)
            }}
            className="px-2 py-0.5 rounded border border-[#00529b]/40 bg-sky-50 text-[#00529b] hover:bg-sky-100 font-bold flex items-center gap-1 cursor-pointer"
            title="Vincular tu archivo .p12 una sola vez para firmar criptográficamente todos los PDF"
          >
            <KeyRound className="w-3 h-3" />
            {config.p12Creds ? 'Certificado .p12 activo ✓' : 'Vincular .p12 (1 vez)'}
          </button>
          {signedPdfPayload && (
            <button
              type="button"
              disabled={downloadingSignedPdf}
              onClick={() => void handleDownloadPadesSignedPdf()}
              className="px-2 py-0.5 rounded border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              title="Descarga el PDF firmado criptográficamente con tu .p12 para validarlo en el programa FirmaEC"
            >
              <FileDown className="w-3 h-3" />
              {downloadingSignedPdf ? 'Firmando PDF...' : 'PDF Firmado (FirmaEC)'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setVerifyPreviewOpen(v => !v)}
            className="px-1.5 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold flex items-center gap-0.5 cursor-pointer"
            title="Ver datos exactos codificados en el QR"
          >
            <ExternalLink className="w-3 h-3" />
            Ver QR
          </button>
          {(config.imageDataUrl || config.p12Creds) && (
            <button
              type="button"
              onClick={() => saveSignatureConfig(DEFAULT_SIGNATURE_CONFIG)}
              className="p-1 rounded border border-slate-200 text-slate-500 hover:text-red-600 cursor-pointer"
              title="Restaurar firma por defecto"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Inline QR Validation Preview Card */}
      {verifyPreviewOpen && (
        <div
          data-print-hide
          className="mb-2.5 p-3 rounded-xl bg-emerald-50/90 border border-emerald-300 text-left text-[10px] space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              CONTENIDO DEL QR OFICIAL FIRMAEC (MINTEL)
            </span>
            <button
              type="button"
              onClick={() => setVerifyPreviewOpen(false)}
              className="font-bold text-emerald-700 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
          <pre className="mono text-[9.5px] bg-white p-2 rounded border border-emerald-200 text-slate-800 whitespace-pre-wrap">
            {firmaEcMintelQrText}
          </pre>
          <p className="text-[9.5px] text-emerald-800">
            <strong>¿Cómo validarlo en el programa FirmaEC sin novedades?</strong> Haz clic en el
            botón verde <strong>&ldquo;PDF Firmado (FirmaEC)&rdquo;</strong> arriba para descargar
            el archivo <code>{documentFolio}-firmado.pdf</code> con tu firma criptográfica PKCS#7 /
            X.509 incrustada y ábrelo en la pestaña <strong>Verificar Documento</strong> de FirmaEC.
          </p>
        </div>
      )}

      {/* One-time .p12 Modal / Drawer inside the card (Hidden on print) */}
      {p12ModalOpen && (
        <form
          data-print-hide
          onSubmit={handleLinkP12Submit}
          className="mb-2.5 p-3 rounded-xl bg-slate-50 border border-[#00529b]/30 text-left text-[11px] space-y-2 shadow-inner"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-[#00529b] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Desbloquear y Vincular Certificado .p12 (1 sola vez)
            </span>
            <button
              type="button"
              onClick={() => setP12ModalOpen(false)}
              className="text-[10px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
          <p className="text-[10px] text-slate-600 leading-snug">
            Selecciona tu archivo <strong>.p12</strong> (ej.{' '}
            <code className="mono">cert-CEDENO-ZAMBRANO-LENEKER-NEIL65.p12</code>) e ingresa tu
            contraseña real. El navegador extraerá tu certificado X.509 y llave privada con{' '}
            <code>node-forge</code> para firmar criptográficamente tus PDF (PAdES) y que{' '}
            <strong>FirmaEC</strong> los valide sin novedades.
          </p>

          <div className="space-y-1.5">
            <label className="block">
              <span className="text-[10px] font-bold text-slate-700 block mb-0.5">
                1. Archivo de Certificado (.p12 / .pfx) *
              </span>
              <input
                type="file"
                accept=".p12,.pfx,application/x-pkcs12"
                onChange={e => {
                  setPendingP12File(e.target.files?.[0] ?? null)
                  setP12Error('')
                }}
                className="w-full text-[10px] file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:font-bold file:bg-[#00529b] file:text-white file:cursor-pointer"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-bold text-slate-700 block mb-0.5">
                2. Contraseña de tu Firma Electrónica (.p12) *
              </span>
              <div className="relative">
                <Lock className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={p12Password}
                  onChange={e => setP12Password(e.target.value)}
                  placeholder="Contraseña real de tu archivo .p12"
                  className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                />
              </div>
            </label>
          </div>

          {p12Error && (
            <p className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">
              {p12Error}
            </p>
          )}

          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setP12ModalOpen(false)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={p12Loading}
              className="px-3 py-1 rounded-lg bg-[#00529b] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3 h-3" />
              {p12Loading ? 'Desencriptando .p12...' : 'Vincular y Activar Firma PAdES'}
            </button>
          </div>
        </form>
      )}

      {/* Signature Visual Area (Printed on PDF & shown on screen - Official FirmaEC Stamp layout) */}
      <div className="flex items-center justify-center min-h-[88px] px-2">
        {config.mode === 'IMAGE' && config.imageDataUrl ? (
          <img
            src={config.imageDataUrl}
            alt="Firma Electrónica del Médico"
            className="max-h-20 max-w-[260px] object-contain mx-auto"
          />
        ) : (
          <div className="print-keep-colors inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50/90 text-left max-w-[345px]">
            <RealScannableQr
              qrContent={activeQrContent}
              onClickPreview={() => setVerifyPreviewOpen(v => !v)}
            />
            <div className="leading-tight space-y-0.5 min-w-0">
              <p className="text-[8px] font-semibold italic text-slate-500">
                Firmado electrónicamente por:
              </p>
              <p className="mono text-[10px] font-black text-slate-900 tracking-tight break-words">
                {config.signerName}
              </p>
              <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                <span className="print-keep-colors text-[7.5px] font-extrabold px-1.5 py-0.2 rounded bg-[#00529b] text-white">
                  FirmaEC · PKCS#12
                </span>
                <span className="mono text-[8px] text-slate-600">CI {config.signerCedula}</span>
              </div>
              <p className="mono text-[7.5px] font-semibold text-slate-700 truncate">
                Fecha: {stampTimestamp}
              </p>
              <p className="text-[7px] font-bold text-[#00529b]">
                Validar con: www.firmadigital.gob.ec
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Doctor Footer Line */}
      <div className="pt-1.5 mt-1.5 border-t border-slate-400 mx-4">
        <p className="text-xs font-bold text-slate-900">
          Dr(a).{' '}
          {config.signerName.includes('LENEKER')
            ? 'Leneker Neil Cedeño Zambrano'
            : medicoNombre}
        </p>
        <p className="text-[10px] text-slate-600">{medicoEspecialidad}</p>
        <p className="mono text-[10px] font-semibold text-[#00529b] mt-0.5">
          Reg. MSP: {medicoMsp}
        </p>
      </div>
      {manualPadOpen && (
        <ManualSignaturePadModal
          title="Firma Manual del Médico Ocupacional"
          subtitle="Tu trazo se guardará para aplicarlo automáticamente en impresiones y PDFs oficiales MSP"
          signerLabel={`Dr(a). ${medicoNombre} · Reg. MSP: ${medicoMsp}`}
          onSave={pngDataUrl => {
            updateConfig({
              mode: 'IMAGE',
              imageDataUrl: pngDataUrl,
            })
            setManualPadOpen(false)
          }}
          onClose={() => setManualPadOpen(false)}
        />
      )}
    </div>
  )
}
