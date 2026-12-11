import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X, FileText, FileDown, FileCheck2 } from 'lucide-react'
import { APTITUDE_META, EVALUATION_TYPE_META } from '@/domain/catalogs'
import type { AptitudeCertificate, Collaborator, Company, FemoEvaluation } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/signatures/DoctorSignatureBox'
import { MspFemo123GridSheet } from '@/features/medical-records/pdf/MspOfficialGridPreview'
import { SignedScanUploadBox } from '@/features/signatures/SignedScanUploadBox'
import { generateOfficialFemo123Pdf } from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { triggerPdfDownload, type SignedDocumentPayload } from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/app/providers/AppContext'

interface Props {
  evaluation: FemoEvaluation
  collaborator: Collaborator
  company: Company
  linkedCertificate?: AptitudeCertificate
  onOpenCertificate?: (cert: AptitudeCertificate) => void
  onClose: () => void
}

export function FemoPrintModal({
  evaluation,
  collaborator,
  company,
  linkedCertificate,
  onOpenCertificate,
  onClose,
}: Props) {
  const { db } = useApp()
  const liveEval = db.evaluations.find(e => e.id === evaluation.id) ?? evaluation
  const apt = APTITUDE_META[liveEval.aptitud]
  const evalMeta = EVALUATION_TYPE_META[liveEval.evaluationType]
  const isPeriodic = liveEval.evaluationType === 'PERIODICO'
  const [signingTop, setSigningTop] = useState(false)

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'FICHA_FEMO',
    documentTitle: `FORMULARIO FEMO · ${evalMeta.short.toUpperCase()} (AM 00025-2025)`,
    hideAptitudeSection: isPeriodic,
    folio: liveEval.folio,
    verificationCode: liveEval.folio,
    companyName: company.razonSocial,
    companyRuc: company.ruc,
    companyCiiu: company.ciiu,
    sucursal: company.sucursalVeris,
    evaluationTypeLabel: evalMeta.short.toUpperCase(),
    collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
    collaboratorCedula: collaborator.cedula,
    collaboratorSex: collaborator.sexo === 'M' ? 'Masculino' : 'Femenino',
    puestoTrabajo: liveEval.puestoEvaluado,
    area: collaborator.area,
    aptitudLabel: apt.label,
    detalleLimitaciones: liveEval.detalleLimitaciones || 'Sin restricciones especificas.',
    recomendaciones: liveEval.recomendaciones,
    eppList: liveEval.eppRecomendado,
    medicoNombre: liveEval.medicoNombre,
    medicoEspecialidad: liveEval.medicoEspecialidad,
    medicoMsp: liveEval.medicoMsp,
  }

  async function handleTopDownloadSignedPdf() {
    const cfg = loadSignatureConfig()
    setSigningTop(true)
    try {
      const { bytes, fileName } = await generateOfficialFemo123Pdf({
        collaborator,
        company,
        db,
        evaluation: liveEval,
        medico: {
          name: liveEval.medicoNombre,
          specialty: liveEval.medicoEspecialidad,
          mspRegistration: liveEval.medicoMsp,
        },
        creds: cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined,
        doctorManualSignatureDataUrl: cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined,
        signedAtIso: liveEval.signedAt || formatEcuadorIsoTimestamp(new Date()),
      })
      triggerPdfDownload(bytes, fileName)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Error al generar PDF oficial FEMO.')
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
            <FileText className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Ficha Oficial FEMO MSP (SNS-MSP/HCU-form.123/2025) · {evaluation.folio} ({evalMeta.short})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isPeriodic && linkedCertificate && onOpenCertificate && (
              <button
                type="button"
                onClick={() => onOpenCertificate(linkedCertificate)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#00529b] hover:bg-[#003f7a] flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                Ir al Certificado (HCU-081) →
              </button>
            )}
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleTopDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Generando PDF Oficial...' : 'Descargar FEMO Oficial (HCU-123/2025 PDF)'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#00529b] border border-[#00529b]/30 bg-white hover:bg-sky-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Papel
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
          targetType="FEMO"
          recordId={liveEval.id}
          documentLabel={`la Ficha FEMO (${evalMeta.short})`}
          currentScan={liveEval.signedScan}
          signingPdf={signingTop}
          onDownloadSignedPdf={() => void handleTopDownloadSignedPdf()}
          onPrintPaper={() => window.print()}
        />

        <div className="p-4 sm:p-6 print:p-2 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <MspFemo123GridSheet
            evaluation={liveEval}
            collaborator={collaborator}
            company={company}
            db={db}
            doctorSignatureSlot={
              <DoctorSignatureBox
                medicoNombre={liveEval.medicoNombre}
                medicoEspecialidad={liveEval.medicoEspecialidad}
                medicoMsp={liveEval.medicoMsp}
                documentFolio={liveEval.folio}
                issueDate={liveEval.evaluationDate}
                signedAt={liveEval.signedAt}
                collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
                collaboratorCedula={collaborator.cedula}
                companyName={company.razonSocial}
                aptitudLabel={isPeriodic ? 'CONTROL PERIODICO (HISTORIA CLINICA)' : apt.label}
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
