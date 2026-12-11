import { useState } from 'react'
import { createPortal } from 'react-dom'
import { FileDown, Printer, ShieldCheck, X } from 'lucide-react'
import { BRAND_NAME, MSP_AGREEMENT_LABEL } from '@/domain/catalogs'
import type { Collaborator, Company, UserAccount } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/signatures/DoctorSignatureBox'
import { MspLopdpAuthGridSheet } from '@/features/medical-records/pdf/MspOfficialGridPreview'
import { SignedScanUploadBox } from '@/features/signatures/SignedScanUploadBox'
import { generateOfficialLopdpAuthPdf } from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { triggerPdfDownload, type SignedDocumentPayload } from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/app/providers/AppContext'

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
  const consentFolio = `AUTH-LOPDP-${liveCol.cedula}`
  const medicoMsp = currentUser.mspRegistration ?? 'MSP-1024-88914'

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'CONSENTIMIENTO_INFORMADO',
    documentTitle: 'AUTORIZACION DE USO DE DATOS Y EVALUACION MEDICA (LOPDP)',
    documentSubtitle: `${BRAND_NAME} · ${MSP_AGREEMENT_LABEL}`,
    hideAptitudeSection: true,
    folio: consentFolio,
    verificationCode: consentFolio,
    companyName: company.razonSocial,
    companyRuc: company.ruc,
    companyCiiu: company.ciiu,
    sucursal: company.sucursalVeris,
    evaluationTypeLabel: 'AUTORIZACION LOPDP AM 00025-2025',
    collaboratorFullName: `${liveCol.nombres} ${liveCol.apellidos}`,
    collaboratorCedula: liveCol.cedula,
    collaboratorSex: liveCol.sexo === 'M' ? 'Masculino' : 'Femenino',
    puestoTrabajo: liveCol.puestoTrabajo,
    area: liveCol.area,
    aptitudLabel: 'AUTORIZACION LOPDP',
    detalleLimitaciones: '',
    recomendaciones:
      'Documento custodiado en el Historial Clinico Ocupacional conforme al Acuerdo Ministerial MSP 00025-2025.',
    eppList: [],
    medicoNombre: currentUser.name,
    medicoEspecialidad: currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
    medicoMsp,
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
          mspRegistration: medicoMsp,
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
      <div className="print-document-sheet w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Autorización Uso de Datos y Evaluación Médica (AM 00025-2025) · HC N.° {liveCol.cedula}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Generando PDF...' : 'Descargar Autorización Oficial (PDF)'}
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
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <SignedScanUploadBox
          targetType="CONSENTIMIENTO"
          recordId={liveCol.id}
          documentLabel="la Autorización de Uso de Datos (LOPDP)"
          currentScan={liveCol.consentScan}
          signingPdf={signingTop}
          onDownloadSignedPdf={() => void handleDownloadSignedPdf()}
          onPrintPaper={() => window.print()}
        />

        <div className="p-4 sm:p-6 print:p-2 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <MspLopdpAuthGridSheet
            collaborator={liveCol}
            company={company}
            medicoNombre={currentUser.name}
            medicoMsp={medicoMsp}
            folio={consentFolio}
            today={today}
            doctorSignatureSlot={
              <DoctorSignatureBox
                medicoNombre={currentUser.name}
                medicoEspecialidad={
                  currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional'
                }
                medicoMsp={medicoMsp}
                documentFolio={consentFolio}
                issueDate={today}
                signedAt={formatEcuadorIsoTimestamp(new Date())}
                collaboratorName={`${liveCol.nombres} ${liveCol.apellidos}`}
                collaboratorCedula={liveCol.cedula}
                companyName={company.razonSocial}
                aptitudLabel="AUTORIZACION LOPDP AM 00025-2025"
                signedPdfPayload={signedPdfPayload}
              />
            }
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}
