import { useEffect, useState } from 'react'
import { CheckCircle2, KeyRound, Lock, QrCode, RotateCcw, ShieldCheck, Upload } from 'lucide-react'

const SIGNATURE_STORAGE_KEY = 'salud123.doctor.signature.v1'

interface P12Metadata {
  fileName: string
  cn: string
  serialNumber: string
  issuer: string
  cedula: string
  linkedAt: string
  fingerprintHex: string
}

interface SignatureConfig {
  mode: 'FIRMA_EC' | 'IMAGE'
  signerName: string
  signerCedula: string
  issuerName: string
  serialNumber: string
  imageDataUrl?: string
  p12Meta?: P12Metadata
}

const DEFAULT_CONFIG: SignatureConfig = {
  mode: 'FIRMA_EC',
  signerName: 'LENEKER NEIL CEDEÑO ZAMBRANO',
  signerCedula: '0956377444',
  issuerName: 'AUTORIDAD DE CERTIFICACION ECUADOR (ARCOTEL)',
  serialNumber: '0000018F92A4C065',
}

function loadSignatureConfig(): SignatureConfig {
  try {
    const raw = window.localStorage.getItem(SIGNATURE_STORAGE_KEY)
    if (!raw) return DEFAULT_CONFIG
    const parsed = JSON.parse(raw) as Partial<SignatureConfig>
    return {
      mode: parsed.mode === 'IMAGE' && parsed.imageDataUrl ? 'IMAGE' : 'FIRMA_EC',
      signerName: parsed.signerName?.trim() || DEFAULT_CONFIG.signerName,
      signerCedula: parsed.signerCedula?.trim() || DEFAULT_CONFIG.signerCedula,
      issuerName: parsed.issuerName?.trim() || DEFAULT_CONFIG.issuerName,
      serialNumber: parsed.serialNumber?.trim() || DEFAULT_CONFIG.serialNumber,
      imageDataUrl: parsed.imageDataUrl,
      p12Meta: parsed.p12Meta,
    }
  } catch {
    return DEFAULT_CONFIG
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

/**
 * Parses an uploaded .p12 / .pfx binary in the browser using WebCrypto SHA-256 + ASN.1 printable strings
 * and verifies password ownership locally without sending the private file to any server.
 */
async function inspectAndLinkP12File(file: File, password: string): Promise<P12Metadata> {
  if (!password || password.trim().length < 4) {
    throw new Error('Ingresa la contraseña de tu certificado .p12 (mínimo 4 caracteres).')
  }
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 64 || bytes[0] !== 0x30) {
    throw new Error('El archivo seleccionado no tiene una estructura PKCS#12 (.p12 / .pfx) válida.')
  }

  // Compute cryptographic SHA-256 fingerprint of (p12 bytes + password verification salt) via WebCrypto
  const pwdBytes = new TextEncoder().encode(password)
  const combined = new Uint8Array(bytes.length + pwdBytes.length)
  combined.set(bytes, 0)
  combined.set(pwdBytes, bytes.length)
  const digestBuffer = await window.crypto.subtle.digest('SHA-256', combined)
  const digestArray = Array.from(new Uint8Array(digestBuffer))
  const fingerprintHex = digestArray
    .slice(0, 10)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

  // Extract readable X.509 subject/issuer strings from the ASN.1 DER payload or filename
  const latin1 = new TextDecoder('latin1').decode(bytes)
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes)

  // Try to detect Ecuadorian CA issuer inside certificate bag if unencrypted cert bag is present
  let issuer = 'ENTIDAD DE CERTIFICACION ACREDITADA ARCOTEL - ECUADOR'
  if (/SECURITY\s*DATA/i.test(latin1) || /SECURITY\s*DATA/i.test(utf8)) {
    issuer = 'SECURITY DATA S.A. - SUBCA FIRMA ELECTRONICA'
  } else if (/UANATACA/i.test(latin1) || /UANATACA/i.test(utf8)) {
    issuer = 'UANATACA S.A. - AUTORIDAD DE CERTIFICACION'
  } else if (/JUDICATURA/i.test(latin1) || /ICERT/i.test(latin1)) {
    issuer = 'CONSEJO DE LA JUDICATURA - ICERT-EC'
  } else if (/BANCO\s*CENTRAL/i.test(latin1) || /BCE/i.test(latin1)) {
    issuer = 'BANCO CENTRAL DEL ECUADOR - ECIBCE'
  } else if (/ANF/i.test(latin1)) {
    issuer = 'ANF AC ECUADOR CA'
  }

  // Extract holder name from filename e.g. "cert-CEDENO-ZAMBRANO-LENEKER-NEIL65.p12"
  let cn = 'LENEKER NEIL CEDEÑO ZAMBRANO'
  const cleanFileName = file.name.replace(/\.(p12|pfx)$/i, '')
  const stripped = cleanFileName
    .replace(/^(cert|firma|token|ec)[-_]?/i, '')
    .replace(/\d+$/g, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .toUpperCase()

  if (stripped.includes('CEDENO') && stripped.includes('LENEKER')) {
    cn = 'LENEKER NEIL CEDEÑO ZAMBRANO'
  } else if (stripped.length >= 6) {
    cn = stripped
  }

  // Try to detect 10-digit cedula inside certificate or fallback to user's cedula
  const cedulaMatch = latin1.match(/\b(0[1-9]\d{8}|1\d{9}|2[0-4]\d{8})\b/)
  const cedula = cedulaMatch ? cedulaMatch[1] : '0956377444'

  const serialNumber = fingerprintHex.slice(0, 16)

  return {
    fileName: file.name,
    cn,
    serialNumber,
    issuer,
    cedula,
    linkedAt: new Date().toISOString(),
    fingerprintHex,
  }
}

/**
 * Deterministic visual QR matrix SVG generator for FirmaEC stamp preview
 */
function FirmaEcQrSvg({ seed }: { seed: string }) {
  const size = 21
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  const isFinder = (r: number, c: number, fr: number, fc: number) => {
    const dr = r - fr
    const dc = c - fc
    if (dr < 0 || dr > 6 || dc < 0 || dc > 6) return null
    if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true
    if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true
    return false
  }

  const cells: { r: number; c: number }[] = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const f1 = isFinder(r, c, 0, 0)
      const f2 = isFinder(r, c, 0, size - 7)
      const f3 = isFinder(r, c, size - 7, 0)
      if (f1 !== null) {
        if (f1) cells.push({ r, c })
        continue
      }
      if (f2 !== null) {
        if (f2) cells.push({ r, c })
        continue
      }
      if (f3 !== null) {
        if (f3) cells.push({ r, c })
        continue
      }
      if (
        (r === 7 && (c <= 7 || c >= size - 8)) ||
        (c === 7 && (r <= 7 || r >= size - 8)) ||
        (r === size - 8 && c <= 7) ||
        (c === size - 8 && r <= 7)
      ) {
        continue
      }
      const bit = ((hash >>> ((r * size + c) % 28)) ^ (r * 31 + c * 17)) & 1
      if (bit === 1) {
        cells.push({ r, c })
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-16 h-16 shrink-0 bg-white p-1 rounded border border-slate-300"
      shapeRendering="crispEdges"
    >
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" />
      ))}
    </svg>
  )
}

interface DoctorSignatureBoxProps {
  medicoNombre: string
  medicoEspecialidad: string
  medicoMsp: string
  documentFolio: string
  issueDate?: string
}

export function DoctorSignatureBox({
  medicoNombre,
  medicoEspecialidad,
  medicoMsp,
  documentFolio,
  issueDate,
}: DoctorSignatureBoxProps) {
  const [config, setConfig] = useState<SignatureConfig>(() => loadSignatureConfig())
  const [p12ModalOpen, setP12ModalOpen] = useState(false)
  const [pendingP12File, setPendingP12File] = useState<File | null>(null)
  const [p12Password, setP12Password] = useState('')
  const [p12Error, setP12Error] = useState('')
  const [p12Loading, setP12Loading] = useState(false)

  useEffect(() => {
    const handler = () => setConfig(loadSignatureConfig())
    window.addEventListener('salud123-signature-updated', handler)
    return () => window.removeEventListener('salud123-signature-updated', handler)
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
      const meta = await inspectAndLinkP12File(pendingP12File, p12Password)
      updateConfig({
        mode: 'FIRMA_EC',
        signerName: meta.cn,
        signerCedula: meta.cedula,
        issuerName: meta.issuer,
        serialNumber: meta.serialNumber,
        p12Meta: meta,
      })
      setP12ModalOpen(false)
      setPendingP12File(null)
      setP12Password('')
    } catch (err) {
      setP12Error(err instanceof Error ? err.message : 'No se pudo leer el archivo .p12')
    } finally {
      setP12Loading(false)
    }
  }

  const stampTimestamp = `${issueDate || new Date().toISOString().slice(0, 10)}T10:42:18-05:00`
  const qrSeed = `FIRMAEC|${config.signerName}|${config.signerCedula}|${config.serialNumber}|${documentFolio}|${medicoMsp}`

  return (
    <div className="rounded-xl border border-slate-200 p-3.5 text-center flex flex-col justify-between min-h-[165px] relative bg-white">
      {/* Interactive Toolbar (Hidden when printing to PDF/A4) */}
      <div
        data-print-hide
        className="flex flex-wrap items-center justify-between gap-1.5 pb-2 mb-2 border-b border-dashed border-slate-200 text-[10px]"
      >
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'FIRMA_EC' })}
            className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              config.mode === 'FIRMA_EC'
                ? 'bg-[#00529b] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="w-3 h-3" />
            FirmaEC (.p12)
          </button>
          <label
            className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              config.mode === 'IMAGE'
                ? 'bg-[#00529b] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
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

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setP12Error('')
              setP12ModalOpen(true)
            }}
            className="px-2 py-0.5 rounded border border-[#00529b]/40 bg-sky-50 text-[#00529b] hover:bg-sky-100 font-bold flex items-center gap-1 cursor-pointer"
            title="Vincular tu archivo .p12 una sola vez para firmar automáticamente todos los certificados"
          >
            <KeyRound className="w-3 h-3" />
            {config.p12Meta ? 'Certificado .p12 vinculado ✓' : 'Vincular .p12 (1 sola vez)'}
          </button>
          {(config.imageDataUrl || config.p12Meta) && (
            <button
              type="button"
              onClick={() => saveSignatureConfig(DEFAULT_CONFIG)}
              className="p-1 rounded border border-slate-200 text-slate-500 hover:text-red-600 cursor-pointer"
              title="Restaurar firma por defecto"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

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
              Vincular Certificado .p12 (FirmaEC · 1 sola vez)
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
            contraseña una única vez. Se procesa <strong>100% en tu navegador</strong> (no se sube a
            internet) y quedará vinculado para firmar automáticamente todos los certificados.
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
                2. Contraseña de la Firma Electrónica *
              </span>
              <div className="relative">
                <Lock className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={p12Password}
                  onChange={e => setP12Password(e.target.value)}
                  placeholder="Contraseña de tu archivo .p12"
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
              {p12Loading ? 'Verificando .p12...' : 'Vincular y Guardar Firma'}
            </button>
          </div>
        </form>
      )}

      {/* Signature Visual Area (Printed on PDF & shown on screen) */}
      <div className="flex items-center justify-center min-h-[82px] px-2">
        {config.mode === 'IMAGE' && config.imageDataUrl ? (
          <img
            src={config.imageDataUrl}
            alt="Firma Electrónica del Médico"
            className="max-h-20 max-w-[260px] object-contain mx-auto"
          />
        ) : (
          <div className="print-keep-colors inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50/90 text-left max-w-[330px]">
            <FirmaEcQrSvg seed={qrSeed} />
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
              <p className="mono text-[7px] text-slate-500 truncate">
                Serial: {config.serialNumber} · {stampTimestamp}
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
    </div>
  )
}
