import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X, FileCheck2, FileDown } from 'lucide-react'
import { APTITUDE_META, EVALUATION_TYPE_META } from '@/domain/catalogs'
import type { AptitudeCertificate, Collaborator, Company } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/signatures/DoctorSignatureBox'
import { MspCertHcu081GridSheet } from '@/features/medical-records/pdf/MspOfficialGridPreview'
import { SignedScanUploadBox } from '@/features/signatures/SignedScanUploadBox'
import { generateOfficialCertHcu081Pdf } from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { triggerPdfDownload, type SignedDocumentPayload } from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/app/providers/AppContext'

interface Props {
  certificate: AptitudeCertificate
  onClose: () => void
}

export function CertificateModal({ certificate, onClose }: Props) {
  const { db } = useApp()
  const liveCert = db.certificates.find(c => c.id === certificate.id) ?? certificate
  const certKind = liveCert.certificateKind ?? 'APTITUD'
  const isDescanso = certKind === 'DESCANSO_MEDICO'
  const isAtencion = certKind === 'ATENCION'
  const apt = APTITUDE_META[liveCert.aptitud]
  const evalMeta = EVALUATION_TYPE_META[liveCert.evaluationType]
  const [signingTop, setSigningTop] = useState(false)

  const liveCol: Collaborator = db.collaborators.find(c => c.id === liveCert.collaboratorId) ?? {
    id: liveCert.collaboratorId,
    companyId: liveCert.companyId,
    cedula: liveCert.collaboratorCedula,
    nombres: liveCert.collaboratorFullName.split(' ').slice(0, 2).join(' '),
    apellidos: liveCert.collaboratorFullName.split(' ').slice(2).join(' '),
    fechaNacimiento: '1990-01-01',
    sexo: liveCert.collaboratorSex,
    telefono: '',
    email: '',
    area: liveCert.area,
    puestoTrabajo: liveCert.puestoTrabajo,
    ciuo: 'N/A',
    fechaIngresoEmpresa: liveCert.issueDate,
    grupoPrioritario: 'Ninguno',
    tipoSangre: 'O+',
    estadoLaboral: 'ACTIVO',
    alergias: 'Ninguna',
    createdAt: liveCert.issueDate,
  }

  const liveComp: Company = db.companies.find(c => c.id === liveCert.companyId) ?? {
    id: liveCert.companyId,
    ruc: liveCert.companyRuc,
    razonSocial: liveCert.companyName,
    ciiu: liveCert.companyCiiu,
    actividadEconomica: '',
    ciudad: 'Guayaquil',
    direccion: '',
    contactoNombre: '',
    contactoEmail: '',
    telefono: '',
    sucursalVeris: liveCert.sucursal,
    activa: true,
    createdAt: liveCert.issueDate,
  }

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'CERTIFICADO_APTITUD',
    folio: liveCert.folio,
    verificationCode: liveCert.verificationCode,
    companyName: liveCert.companyName,
    companyRuc: liveCert.companyRuc,
    companyCiiu: liveCert.companyCiiu,
    sucursal: liveCert.sucursal,
    evaluationTypeLabel: isDescanso
      ? `DESCANSO MEDICO (${liveCert.diasReposo ?? 1} DIA(S))`
      : isAtencion
        ? 'ATENCION MEDICA'
        : evalMeta.short.toUpperCase(),
    collaboratorFullName: liveCert.collaboratorFullName,
    collaboratorCedula: liveCert.collaboratorCedula,
    collaboratorSex: liveCert.collaboratorSex === 'M' ? 'Masculino' : 'Femenino',
    puestoTrabajo: liveCert.puestoTrabajo,
    area: liveCert.area,
    aptitudLabel: isDescanso
      ? `DESCANSO MEDICO: ${liveCert.diasReposo ?? 1} DIA(S) (${liveCert.tipoReposo ?? 'ABSOLUTO'})`
      : isAtencion
        ? 'ASISTENCIA A ATENCION MEDICA CERTIFICADA'
        : apt.label,
    detalleLimitaciones: liveCert.detalleLimitaciones,
    recomendaciones: liveCert.recomendacionesEmpresa,
    eppList: liveCert.eppRecomendado,
    medicoNombre: liveCert.medicoNombre,
    medicoEspecialidad: liveCert.medicoEspecialidad,
    medicoMsp: liveCert.medicoMsp,
  }

  async function handleTopDownloadSignedPdf() {
    const cfg = loadSignatureConfig()
    setSigningTop(true)
    try {
      const linkedEval = db.evaluations.find(e => e.id === liveCert.femoId)
      const { bytes, fileName } = await generateOfficialCertHcu081Pdf({
        collaborator: liveCol,
        company: liveComp,
        certificate: liveCert,
        evaluation: linkedEval,
        medico: {
          name: liveCert.medicoNombre,
          specialty: liveCert.medicoEspecialidad,
          mspRegistration: liveCert.medicoMsp,
        },
        creds: cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined,
        doctorManualSignatureDataUrl: cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined,
        signedAtIso: liveCert.signedAt || formatEcuadorIsoTimestamp(new Date()),
      })
      triggerPdfDownload(bytes, fileName)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Error al generar Certificado Oficial PDF.')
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
            <FileCheck2 className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Certificado Oficial MSP (SNS-MSP/Form.HCU081/2025) · {liveCert.folio}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleTopDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Generando PDF Oficial...' : 'Descargar Certificado Oficial (HCU-081 PDF)'}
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
          targetType="CERTIFICADO"
          recordId={liveCert.id}
          documentLabel={
            isDescanso
              ? 'el Certificado de Descanso Médico'
              : isAtencion
                ? 'el Certificado Médico de Atención'
                : 'el Certificado de Aptitud'
          }
          currentScan={liveCert.signedScan}
          signingPdf={signingTop}
          onDownloadSignedPdf={() => void handleTopDownloadSignedPdf()}
          onPrintPaper={() => window.print()}
        />

        <div className="p-4 sm:p-6 print:p-2 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <MspCertHcu081GridSheet
            certificate={liveCert}
            collaborator={liveCol}
            company={liveComp}
            doctorSignatureSlot={
              <DoctorSignatureBox
                medicoNombre={liveCert.medicoNombre}
                medicoEspecialidad={liveCert.medicoEspecialidad}
                medicoMsp={liveCert.medicoMsp}
                documentFolio={liveCert.folio}
                issueDate={liveCert.issueDate}
                signedAt={liveCert.signedAt}
                collaboratorName={liveCert.collaboratorFullName}
                collaboratorCedula={liveCert.collaboratorCedula}
                companyName={liveCert.companyName}
                aptitudLabel={apt.label}
                verificationCode={liveCert.verificationCode}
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
