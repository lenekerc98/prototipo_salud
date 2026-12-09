import { useState } from 'react'
import { createPortal } from 'react-dom'
import { FileDown, Printer, ShieldCheck, X } from 'lucide-react'
import { BRAND_NAME, MSP_AGREEMENT_LABEL } from '@/domain/catalogs'
import type { Collaborator, Company, UserAccount } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/certificates/DoctorSignatureBox'
import { SignedScanUploadBox } from '@/features/clinical/SignedScanUploadBox'
import {
  generateOfficialLopdpAuthPdf,
} from '@/infrastructure/mspOfficialPdfTemplates'
import {
  triggerPdfDownload,
  type SignedDocumentPayload,
} from '@/infrastructure/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/store/AppContext'

interface Props {
  collaborator: Collaborator
  company: Company
  currentUser: UserAccount
  onClose: () => void
}

export function InformedConsentModal({ collaborator, company, currentUser, onClose }: Props) {
  const { db } = useApp()
  const [signingTop, setSigningTop] = useState(false)
  const liveCol = db.collaborators.find(c => c.id === collaborator.id) ?? collaborator
  const today = new Date().toISOString().slice(0, 10)
  const consentFolio = `CONS-LOPDP-${liveCol.cedula}`

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'CONSENTIMIENTO_INFORMADO',
    documentTitle: 'CONSENTIMIENTO INFORMADO OCUPACIONAL (LOPDP)',
    documentSubtitle: `${BRAND_NAME} · ${MSP_AGREEMENT_LABEL} · Proteccion de Datos Personales`,
    hideAptitudeSection: true,
    extraLines: [
      {
        label: 'Titular de Datos',
        value: `${liveCol.nombres} ${liveCol.apellidos} · HC N. ${liveCol.cedula} · Cargo: ${liveCol.puestoTrabajo}`,
      },
      {
        label: 'Objeto del Consentimiento',
        value: 'Autorizo la realizacion de evaluaciones medicas ocupacionales (FEMO), toma de signos vitales y examenes.',
      },
      {
        label: 'Confidencialidad (LOPDP)',
        value: 'Los diagnosticos clinicos permanecen bajo reserva medica; al empleador solo se entrega Certificado de Aptitud.',
      },
      {
        label: 'Fecha de Suscripcion',
        value: `${today} · Ciudad: ${company.ciudad} · Sede: ${company.sucursalVeris}`,
      },
    ],
    folio: consentFolio,
    verificationCode: consentFolio,
    companyName: company.razonSocial,
    companyRuc: company.ruc,
    companyCiiu: company.ciiu,
    sucursal: company.sucursalVeris,
    evaluationTypeLabel: 'CONSENTIMIENTO INFORMADO LOPDP',
    collaboratorFullName: `${liveCol.nombres} ${liveCol.apellidos}`,
    collaboratorCedula: liveCol.cedula,
    collaboratorSex: liveCol.sexo === 'M' ? 'Masculino' : 'Femenino',
    puestoTrabajo: liveCol.puestoTrabajo,
    area: liveCol.area,
    aptitudLabel: 'CONSENTIMIENTO INFORMADO',
    detalleLimitaciones: '',
    recomendaciones:
      'Documento custodiado en el Historial Clinico Ocupacional conforme al Acuerdo Ministerial MSP 00025-2025.',
    eppList: [],
    medicoNombre: currentUser.name,
    medicoEspecialidad: currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
    medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
  }

  async function handleDownloadSignedPdf() {
    const cfg = loadSignatureConfig()
    setSigningTop(true)
    try {
      const { bytes, fileName } = await generateOfficialLopdpAuthPdf({
        collaborator: liveCol,
        company,
        medico: {
          name: currentUser.name,
          specialty: currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
          mspRegistration: currentUser.mspRegistration ?? 'MSP-1024-88914',
        },
        creds: cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined,
        doctorManualSignatureDataUrl: cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined,
        signedAtIso: formatEcuadorIsoTimestamp(new Date()),
      })
      triggerPdfDownload(bytes, fileName)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Error al generar Autorización LOPDP PDF.')
    } finally {
      setSigningTop(false)
    }
  }

  return createPortal(
    <div className="print-document-overlay fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
      <div className="print-document-sheet w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Consentimiento Informado (LOPDP / AM 00025-2025) · HC N.° {liveCol.cedula}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleDownloadSignedPdf()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Firmando...' : 'PDF Firmado (.p12)'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#00529b] border border-[#00529b]/30 bg-white hover:bg-sky-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <SignedScanUploadBox
          targetType="CONSENTIMIENTO"
          recordId={liveCol.id}
          documentLabel="el Consentimiento Informado LOPDP"
          currentScan={liveCol.consentScan}
          signingPdf={signingTop}
          onDownloadSignedPdf={() => void handleDownloadSignedPdf()}
          onPrintPaper={() => window.print()}
        />

        <div className="p-6 sm:p-8 print:p-4 space-y-4 max-h-[70vh] overflow-y-auto print:max-h-none print:overflow-visible text-xs leading-relaxed">
          <div className="border-b-2 border-[#00529b] pb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#00a3a6]">
                REPÚBLICA DEL ECUADOR · {MSP_AGREEMENT_LABEL}
              </p>
              <h1 className="font-display text-lg font-extrabold text-[#00529b]">
                CONSENTIMIENTO INFORMADO PARA EVALUACIÓN MÉDICA OCUPACIONAL Y PROTECCIÓN DE DATOS
                (LOPDP)
              </h1>
            </div>
            <div className="text-right shrink-0">
              <p className="mono text-xs font-bold text-[#00529b]">HC N.° {liveCol.cedula}</p>
              <p className="text-[10px] text-slate-500">Fecha: {today}</p>
            </div>
          </div>

          <p className="text-slate-800">
            Yo, <strong>{liveCol.nombres} {liveCol.apellidos}</strong>, portador(a) de la cédula de
            identidad N.° <strong className="mono">{liveCol.cedula}</strong>, colaborador(a) de la
            empresa <strong>{company.razonSocial}</strong> (RUC{' '}
            <span className="mono">{company.ruc}</span>) en el cargo de{' '}
            <strong>{liveCol.puestoTrabajo}</strong> ({liveCol.area}), declaro libre y
            voluntariamente que:
          </p>

          <ol className="list-decimal pl-5 space-y-2 text-slate-700">
            <li>
              <strong>Autorización de Evaluación Médica:</strong> He sido informado(a) sobre el
              alcance, objetivos y procedimientos de las evaluaciones médicas ocupacionales
              (Ingreso, Periódica, Reintegro, Retiro, Atenciones Médicas y Exámenes Complementarios)
              establecidas en el <strong>Acuerdo Ministerial MSP Nro. 00025-2025</strong>.
            </li>
            <li>
              <strong>Tratamiento de Datos Sensibles (LOPDP):</strong> Autorizo el registro y
              custodia de mi Historia Clínica Ocupacional (<strong>HC N.° {liveCol.cedula}</strong>)
              por parte del servicio médico ocupacional de <strong>{BRAND_NAME}</strong>, bajo
              estricta reserva médica conforme a la Ley Orgánica de Protección de Datos Personales.
            </li>
            <li>
              <strong>Alcance de Entrega al Empleador:</strong> Comprendo que mis diagnósticos
              clínicos (CIE-10) y resultados detallados son estrictamente confidenciales y que al
              empleador únicamente se remitirá el <strong>Certificado de Aptitud Médica</strong> o
              constancia pertinente con recomendaciones preventivas.
            </li>
            <li>
              <strong>Veracidad de la Información:</strong> Declaro que los antecedentes médicos,
              alergias y datos declarados en consulta son verídicos y completos.
            </li>
          </ol>

          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 pt-3">
            <DoctorSignatureBox
              medicoNombre={currentUser.name}
              medicoEspecialidad={
                currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional'
              }
              medicoMsp={currentUser.mspRegistration ?? 'MSP-1024-88914'}
              documentFolio={consentFolio}
              issueDate={today}
              signedAt={formatEcuadorIsoTimestamp(new Date())}
              collaboratorName={`${liveCol.nombres} ${liveCol.apellidos}`}
              collaboratorCedula={liveCol.cedula}
              companyName={company.razonSocial}
              aptitudLabel="CONSENTIMIENTO INFORMADO LOPDP"
              signedPdfPayload={signedPdfPayload}
            />
            <div className="rounded-xl border border-slate-300 p-4 text-center flex flex-col justify-end min-h-[120px]">
              <div className="border-t border-slate-400 pt-2">
                <p className="font-bold text-slate-900">
                  {liveCol.nombres} {liveCol.apellidos}
                </p>
                <p className="text-[10px] text-slate-600">
                  Firma del Titular / Huella · CI {liveCol.cedula}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
