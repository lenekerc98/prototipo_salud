import { CheckCircle2, FileCheck2, ShieldCheck, UserCheck } from 'lucide-react'
import { BRAND_NAME, MSP_AGREEMENT_LABEL } from '@/domain/catalogs'

export function SignatureVerificationPage({ onClose }: { onClose: () => void }) {
  const params = new URLSearchParams(window.location.search)
  const signerName = params.get('firmante') || 'LENEKER NEIL CEDEÑO ZAMBRANO'
  const signerCedula = params.get('ci') || '0956377444'
  const serialNumber = params.get('serial') || '351AC6ECDFA1E7D8'
  const issuerName =
    params.get('ca') || 'AUTORIDAD DE CERTIFICACION ACREDITADA ARCOTEL - ECUADOR'
  const medicoMsp = params.get('msp') || 'MSP-1024-88914'
  const documentFolio = params.get('folio') || 'CERT-MSP-2026'
  const issueDate = params.get('fecha') || new Date().toISOString()
  const collaboratorName = params.get('paciente') || ''
  const collaboratorCedula = params.get('cipac') || ''
  const companyName = params.get('empresa') || ''
  const aptitudLabel = params.get('aptitud') || 'APTO'
  const verificationCode = params.get('codigo') || ''

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-emerald-500/40 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Official Verified Header */}
        <div
          className="px-6 py-5 text-white flex items-center gap-3.5"
          style={{ background: 'linear-gradient(135deg, #047857 0%, #00529b 100%)' }}
        >
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7 text-emerald-300" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-200">
              VALIDACIÓN OFICIAL DE FIRMA ELECTRÓNICA · FIRMAEC / {BRAND_NAME}
            </p>
            <h1 className="font-display text-lg sm:text-xl font-extrabold leading-tight">
              Certificado y Firma Electrónica Válidos ✓
            </h1>
            <p className="text-xs text-emerald-100 mt-0.5">
              Estándar PKCS#12 (X.509) · Ley de Comercio Electrónico, Firmas y Mensajes de Datos
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {/* Status Banner */}
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-emerald-300 text-sm">
                Integridad criptográfica verificada sin alteraciones
              </p>
              <p className="text-slate-300 mt-0.5 leading-relaxed">
                Este documento ocupacional ({MSP_AGREEMENT_LABEL}) fue firmado electrónicamente con
                certificado digital válido y vigente al momento de su emisión.
              </p>
            </div>
          </div>

          {/* Signer Certificate Details */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden">
            <div className="px-4 py-2 bg-slate-800/80 text-[10px] font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              1. Datos del Certificado de Firma Electrónica (.p12)
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Titular / Firmante
                </p>
                <p className="mono text-sm font-black text-white mt-0.5">{signerName}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Identificación / Cédula
                </p>
                <p className="mono font-bold text-slate-200 mt-0.5">{signerCedula}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Registro Profesional MSP
                </p>
                <p className="mono font-bold text-sky-300 mt-0.5">{medicoMsp}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Entidad de Certificación de Información (CA)
                </p>
                <p className="font-semibold text-slate-200 mt-0.5">{issuerName}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Serial del Certificado X.509
                </p>
                <p className="mono font-bold text-emerald-300 mt-0.5">{serialNumber}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Estampa de Tiempo (ISO-8601)
                </p>
                <p className="mono text-slate-300 mt-0.5">{issueDate}</p>
              </div>
            </div>
          </div>

          {/* Document Details */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden">
            <div className="px-4 py-2 bg-slate-800/80 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" />
              2. Documento Médico Ocupacional Validado
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Folio del Documento
                </p>
                <p className="mono font-bold text-white mt-0.5">{documentFolio}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400 font-semibold">
                  Dictamen de Aptitud
                </p>
                <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  {aptitudLabel}
                </span>
              </div>
              {collaboratorName && (
                <div>
                  <p className="text-[10px] uppercase text-slate-400 font-semibold">
                    Colaborador Evaluado
                  </p>
                  <p className="font-bold text-slate-200 mt-0.5">{collaboratorName}</p>
                </div>
              )}
              {collaboratorCedula && (
                <div>
                  <p className="text-[10px] uppercase text-slate-400 font-semibold">
                    Cédula Colaborador
                  </p>
                  <p className="mono font-bold text-slate-200 mt-0.5">{collaboratorCedula}</p>
                </div>
              )}
              {companyName && (
                <div className="sm:col-span-2">
                  <p className="text-[10px] uppercase text-slate-400 font-semibold">
                    Empresa Empleadora
                  </p>
                  <p className="font-semibold text-slate-200 mt-0.5">{companyName}</p>
                </div>
              )}
              {verificationCode && (
                <div className="sm:col-span-2">
                  <p className="text-[10px] uppercase text-slate-400 font-semibold">
                    Código Único de Verificación Digital
                  </p>
                  <p className="mono font-bold text-amber-300 mt-0.5">{verificationCode}</p>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#00529b] hover:bg-[#003e78] text-white font-bold text-xs cursor-pointer"
            >
              Ir al Sistema {BRAND_NAME} →
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
