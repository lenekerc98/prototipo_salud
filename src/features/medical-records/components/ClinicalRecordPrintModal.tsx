import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ClipboardList,
  FileCheck2,
  FileDown,
  Pill,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Syringe,
  X,
} from 'lucide-react'
import { APTITUDE_META, BRAND_NAME, calculateAge } from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  Collaborator,
  Company,
  ExternalConsultationRecord,
  VaccinationRecord,
  WorkAccidentRecord,
} from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/signatures/DoctorSignatureBox'
import {
  MspHcu002GridSheet,
  MspHcu083GridSheet,
} from '@/features/medical-records/pdf/MspOfficialGridPreview'
import { SignedScanUploadBox } from '@/features/signatures/SignedScanUploadBox'
import {
  generateOfficialHcu002Pdf,
  generateOfficialHcu083Pdf,
} from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import {
  generateAndSignPadesPdf,
  triggerPdfDownload,
  type SignedDocumentPayload,
} from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/app/providers/AppContext'

export type PrintableClinicalRecord =
  | { kind: 'ACCIDENTE'; record: WorkAccidentRecord }
  | { kind: 'VACUNA'; record: VaccinationRecord }
  | { kind: 'CONSULTA'; record: ExternalConsultationRecord }

interface Props {
  item: PrintableClinicalRecord
  collaborator: Collaborator
  company: Company
  linkedCertificate?: AptitudeCertificate
  onOpenCertificate?: (cert: AptitudeCertificate) => void
  onOpenPrescription?: (consultation: ExternalConsultationRecord) => void
  onClose: () => void
}

export function ClinicalRecordPrintModal({
  item,
  collaborator,
  company,
  linkedCertificate,
  onOpenCertificate,
  onOpenPrescription,
  onClose,
}: Props) {
  const { db } = useApp()
  const [signingTop, setSigningTop] = useState(false)

  // Always read the live record from db so uploaded signedScan updates immediately
  const liveAccident =
    item.kind === 'ACCIDENTE'
      ? (db.workAccidents ?? []).find(a => a.id === item.record.id) ?? item.record
      : null
  const liveVaccine =
    item.kind === 'VACUNA'
      ? (db.vaccinations ?? []).find(v => v.id === item.record.id) ?? item.record
      : null
  const liveConsultation =
    item.kind === 'CONSULTA'
      ? (db.externalConsultations ?? []).find(c => c.id === item.record.id) ?? item.record
      : null

  const activeScan =
    liveAccident?.signedScan ?? liveVaccine?.signedScan ?? liveConsultation?.signedScan

  const meta =
    item.kind === 'ACCIDENTE'
      ? {
          icon: ShieldAlert,
          topBarTitle: `Ficha / Aviso de Accidente Laboral (IESS SGRT · Res. C.D. 513) · ${liveAccident!.folio}`,
          eyebrow: 'INSTITUTO ECUATORIANO DE SEGURIDAD SOCIAL (IESS - SGRT) · RESOLUCIÓN C.D. 513',
          docTitle: 'FICHA MÉDICA Y AVISO DE ACCIDENTE DE TRABAJO',
          subtitle: `${BRAND_NAME} · Art. 44 Plazo máximo de notificación IESS: 10 días laborables`,
          folio: liveAccident!.folio,
          date: `${liveAccident!.eventDate} ${liveAccident!.eventTime}`,
          medicoNombre: liveAccident!.medicoNombre,
          medicoMsp: liveAccident!.medicoMsp,
          aptitud: liveAccident!.aptitud,
          docLabel: 'la Ficha de Accidente Laboral',
        }
      : item.kind === 'VACUNA'
        ? {
            icon: Syringe,
            topBarTitle: `Registro Nominal de Inmunizaciones (MSP PAI · eq. HCU-083) · ${liveVaccine!.folio}`,
            eyebrow: 'MINISTERIO DE SALUD PÚBLICA DEL ECUADOR · PROGRAMA AMPLIADO DE INMUNIZACIONES (PAI)',
            docTitle: 'REGISTRO NOMINAL DE VACUNACIÓN OCUPACIONAL (ADULTOS)',
            subtitle: `${BRAND_NAME} · Esquema de Inmunización Ocupacional MSP · eq. HCU-083`,
            folio: liveVaccine!.folio,
            date: liveVaccine!.date,
            medicoNombre: liveVaccine!.medicoNombre,
            medicoMsp: liveVaccine!.medicoMsp,
            aptitud: liveVaccine!.aptitud,
            docLabel: 'el Registro de Vacunación PAI',
          }
        : {
            icon: ClipboardList,
            topBarTitle: `Formulario Consulta Externa (SNS-MSP / HCU-form.002) · ${liveConsultation!.folio}`,
            eyebrow: 'MINISTERIO DE SALUD PÚBLICA DEL ECUADOR · HISTORIA CLÍNICA ÚNICA (HCU)',
            docTitle: 'FORMULARIO DE CONSULTA EXTERNA (SNS-MSP / HCU-form.002)',
            subtitle: `${BRAND_NAME} · ${liveConsultation!.especialidad} · Bloques A–K Oficiales`,
            folio: liveConsultation!.folio,
            date: liveConsultation!.date,
            medicoNombre: liveConsultation!.medicoNombre,
            medicoMsp: liveConsultation!.medicoMsp,
            aptitud: liveConsultation!.aptitud,
            docLabel: 'la Ficha de Consulta Externa HCU-002',
          }

  const aptMeta = APTITUDE_META[meta.aptitud]

  function buildSignedPdfPayload(): Omit<SignedDocumentPayload, 'signedAtIso'> {
    if (item.kind === 'ACCIDENTE' && liveAccident) {
      const sv = liveAccident.signosVitales
      return {
        documentType: 'FICHA_ACCIDENTE',
        folio: liveAccident.folio,
        verificationCode: liveAccident.folio,
        companyName: company.razonSocial,
        companyRuc: company.ruc,
        companyCiiu: company.ciiu,
        sucursal: company.sucursalVeris,
        evaluationTypeLabel: `ACCIDENTE (${liveAccident.tipoEvento.replace(/_/g, ' ')})`,
        collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
        collaboratorCedula: collaborator.cedula,
        collaboratorSex: collaborator.sexo === 'M' ? 'Masculino' : 'Femenino',
        puestoTrabajo: collaborator.puestoTrabajo,
        area: collaborator.area,
        aptitudLabel: aptMeta.label,
        detalleLimitaciones: liveAccident.detalleLimitaciones || 'Sin restricciones adicionales.',
        recomendaciones: liveAccident.recomendaciones,
        eppList: liveAccident.eppDetalle ? [liveAccident.eppDetalle] : [],
        medicoNombre: liveAccident.medicoNombre,
        medicoEspecialidad: 'Medicina del Trabajo y Salud Ocupacional',
        medicoMsp: liveAccident.medicoMsp,
        extraLines: [
          {
            label: 'Fecha/Hora y Lugar',
            value: `${liveAccident.eventDate} ${liveAccident.eventTime} · ${liveAccident.areaLugar}`,
          },
          {
            label: 'Lesion y Parte Afectada',
            value: `${liveAccident.tipoLesion} · ${liveAccident.parteCuerpo} (Agente: ${liveAccident.agenteCausal})`,
          },
          {
            label: 'Descripcion del Evento',
            value: liveAccident.descripcionEvento,
          },
          {
            label: 'EPP y Testigos (SGRT)',
            value: `${liveAccident.usabaEpp === false ? 'No usaba EPP' : 'Usaba EPP'} (${liveAccident.eppDetalle || 'N/A'}) · Testigos: ${liveAccident.testigos || 'N/A'}`,
          },
          {
            label: 'Atencion Inicial / Reposo',
            value: `${liveAccident.atencionInicial} · Reposo: ${liveAccident.diasReposo} dia(s) · IESS: ${liveAccident.reportadoIess ? 'Notificado (10 dias Art.44)' : 'Pendiente'}`,
          },
          {
            label: 'Signos Vitales',
            value: `TA ${sv.presionArterial} · FC ${sv.frecuenciaCardiaca} lpm · FR ${sv.frecuenciaRespiratoria} rpm · Temp ${sv.temperatura} C · SatO2 ${sv.saturacionO2}% · IMC ${sv.imc}`,
          },
        ],
      }
    }

    if (item.kind === 'VACUNA' && liveVaccine) {
      const sv = liveVaccine.signosVitales
      return {
        documentType: 'REGISTRO_VACUNACION',
        folio: liveVaccine.folio,
        verificationCode: liveVaccine.folio,
        companyName: company.razonSocial,
        companyRuc: company.ruc,
        companyCiiu: company.ciiu,
        sucursal: company.sucursalVeris,
        evaluationTypeLabel: 'INMUNIZACION OCUPACIONAL (PAI)',
        collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
        collaboratorCedula: collaborator.cedula,
        collaboratorSex: collaborator.sexo === 'M' ? 'Masculino' : 'Femenino',
        puestoTrabajo: collaborator.puestoTrabajo,
        area: collaborator.area,
        aptitudLabel: aptMeta.label,
        detalleLimitaciones: 'Sin restricciones medicas posteriores a inmunizacion.',
        recomendaciones: liveVaccine.observaciones,
        eppList: [],
        medicoNombre: liveVaccine.medicoNombre,
        medicoEspecialidad: 'Medicina del Trabajo y Salud Ocupacional',
        medicoMsp: liveVaccine.medicoMsp,
        extraLines: [
          {
            label: 'Biologico / Vacuna',
            value: `${liveVaccine.vacunaNombre} · Dosis: ${liveVaccine.dosis.replace(/_/g, ' ')}`,
          },
          {
            label: 'Fabricante / Lote / Caducidad',
            value: `${liveVaccine.laboratorioFabricante || 'MSP PAI'} · Lote: ${liveVaccine.lote} · Cad: ${liveVaccine.fechaCaducidad || 'Vigente'}`,
          },
          {
            label: 'Via y Sitio Anatomico',
            value: `${liveVaccine.viaAplicacion} · Sitio: ${liveVaccine.sitioAnatomico || 'Deltoides'}`,
          },
          {
            label: 'Proxima Dosis / ESAVI',
            value: `Proxima: ${liveVaccine.proximaDosis || 'Esquema completo'} · Reaccion: ${liveVaccine.reaccionAdversa}`,
          },
          {
            label: 'Signos Vitales Previos',
            value: `TA ${sv.presionArterial} · FC ${sv.frecuenciaCardiaca} lpm · Temp ${sv.temperatura} C · SatO2 ${sv.saturacionO2}%`,
          },
        ],
      }
    }

    // CONSULTA EXTERNA HCU-002
    const cons = liveConsultation!
    const sv = cons.signosVitales
    return {
      documentType: 'CONSULTA_EXTERNA_HCU002',
      folio: cons.folio,
      verificationCode: cons.folio,
      companyName: company.razonSocial,
      companyRuc: company.ruc,
      companyCiiu: company.ciiu,
      sucursal: company.sucursalVeris,
      evaluationTypeLabel: `HCU-002 (${cons.especialidad})`,
      collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
      collaboratorCedula: collaborator.cedula,
      collaboratorSex: collaborator.sexo === 'M' ? 'Masculino' : 'Femenino',
      puestoTrabajo: collaborator.puestoTrabajo,
      area: collaborator.area,
      aptitudLabel: aptMeta.label,
      detalleLimitaciones: cons.detalleLimitaciones || 'Sin restricciones laborales especificas.',
      recomendaciones: cons.recomendaciones,
      eppList: [],
      medicoNombre: cons.medicoNombre,
      medicoEspecialidad: cons.especialidad,
      medicoMsp: cons.medicoMsp,
      extraLines: [
        {
          label: 'B. Motivo de Consulta',
          value: `(${cons.tipoConsulta === 'SUBSECUENTE' ? 'Subsecuente' : 'Primera vez'}) ${cons.motivoConsulta}`,
        },
        {
          label: 'E. Enfermedad Actual',
          value: cons.enfermedadActual,
        },
        {
          label: 'F. Constantes Vitales',
          value: `TA ${sv.presionArterial} · FC ${sv.frecuenciaCardiaca} · FR ${sv.frecuenciaRespiratoria} · Temp ${sv.temperatura} C · SatO2 ${sv.saturacionO2}% · IMC ${sv.imc}`,
        },
        {
          label: 'G. Organos y Sistemas',
          value: cons.revisionOrganosSistemas || 'Sin patologia aparente.',
        },
        {
          label: 'H. Examen Fisico',
          value: cons.examenFisicoResumen,
        },
        {
          label: 'I. Diagnosticos CIE-10',
          value:
            cons.diagnosticos.length > 0
              ? cons.diagnosticos.map(d => `${d.code} ${d.description}`).join('; ')
              : 'Evaluacion clinica general',
        },
        {
          label: 'J. Plan / Receta / Reposo',
          value: `${cons.tratamientoReceta} (Reposo: ${cons.diasReposo} dia(s))`,
        },
      ],
    }
  }

  const signedPdfPayload = buildSignedPdfPayload()

  async function handleDownloadSignedPdf() {
    const cfg = loadSignatureConfig()
    setSigningTop(true)
    try {
      const nowIso = formatEcuadorIsoTimestamp(new Date())
      if (item.kind === 'CONSULTA' && liveConsultation) {
        const { bytes, fileName } = await generateOfficialHcu002Pdf({
          collaborator,
          company,
          db,
          consultation: liveConsultation,
          medico: {
            name: liveConsultation.medicoNombre,
            specialty: liveConsultation.especialidad,
            mspRegistration: liveConsultation.medicoMsp,
          },
          creds: cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined,
          doctorManualSignatureDataUrl: cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined,
          signedAtIso: nowIso,
        })
        triggerPdfDownload(bytes, fileName)
        return
      }
      if (item.kind === 'VACUNA' && liveVaccine) {
        const { bytes, fileName } = await generateOfficialHcu083Pdf({
          collaborator,
          company,
          db,
          focusVaccination: liveVaccine,
          medico: {
            name: liveVaccine.medicoNombre,
            specialty: 'Medicina del Trabajo · PAI Ocupacional',
            mspRegistration: liveVaccine.medicoMsp,
          },
          creds: cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined,
          doctorManualSignatureDataUrl: cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined,
          signedAtIso: nowIso,
        })
        triggerPdfDownload(bytes, fileName)
        return
      }
      // ACCIDENTE LABORAL (IESS SGRT)
      if (!cfg.p12Creds) {
        window.dispatchEvent(new CustomEvent('salud123-open-p12-modal'))
        return
      }
      const pdfBytes = await generateAndSignPadesPdf(
        {
          ...signedPdfPayload,
          signedAtIso: nowIso,
        },
        cfg.p12Creds,
      )
      triggerPdfDownload(pdfBytes, `${meta.folio}-firmado.pdf`)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Error al generar PDF oficial.')
    } finally {
      setSigningTop(false)
    }
  }

  return createPortal(
    <div className="print-document-overlay fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
      <div className="print-document-sheet w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        {/* Top Action Bar (Hidden on print) */}
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2 min-w-0">
            <meta.icon className="w-4 h-4 text-[#00529b] shrink-0" />
            <span className="text-xs font-bold text-slate-800 truncate">{meta.topBarTitle}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {item.kind === 'CONSULTA' && liveConsultation && onOpenPrescription && (
              <button
                type="button"
                onClick={() => onOpenPrescription(liveConsultation)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Pill className="w-3.5 h-3.5" />
                Receta Médica (.p12) →
              </button>
            )}
            {linkedCertificate && onOpenCertificate && (
              <button
                type="button"
                onClick={() => onOpenCertificate(linkedCertificate)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#00529b] hover:bg-[#003f7a] flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                {linkedCertificate.certificateKind === 'DESCANSO_MEDICO'
                  ? `Ir a Cert. Descanso (${linkedCertificate.diasReposo ?? 1} d) →`
                  : linkedCertificate.certificateKind === 'ATENCION'
                    ? 'Ir a Cert. de Atención →'
                    : 'Ir al Certificado de Aptitud →'}
              </button>
            )}
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleDownloadSignedPdf()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop
                ? 'Generando PDF Oficial...'
                : item.kind === 'CONSULTA'
                  ? 'Descargar HCU-002 Oficial (PDF)'
                  : item.kind === 'VACUNA'
                    ? 'Descargar HCU-083 Oficial (PDF)'
                    : 'PDF Firmado (.p12)'}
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

        {/* 2-Step Workflow Bar: Download Signed PDF + Upload Patient-Signed Scan */}
        <SignedScanUploadBox
          targetType={item.kind}
          recordId={item.record.id}
          documentLabel={meta.docLabel}
          currentScan={activeScan}
          signingPdf={signingTop}
          onDownloadSignedPdf={() => void handleDownloadSignedPdf()}
          onPrintPaper={() => window.print()}
        />

        {/* Printable Official A4 Sheet */}
        {item.kind === 'CONSULTA' && liveConsultation ? (
          <div className="p-4 sm:p-6 print:p-2 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
            <MspHcu002GridSheet
              consultation={liveConsultation}
              collaborator={collaborator}
              company={company}
              db={db}
              doctorSignatureSlot={
                <DoctorSignatureBox
                  medicoNombre={liveConsultation.medicoNombre}
                  medicoEspecialidad={liveConsultation.especialidad}
                  medicoMsp={liveConsultation.medicoMsp}
                  documentFolio={liveConsultation.folio}
                  issueDate={liveConsultation.date}
                  signedAt={formatEcuadorIsoTimestamp(new Date())}
                  collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
                  collaboratorCedula={collaborator.cedula}
                  companyName={company.razonSocial}
                  aptitudLabel={aptMeta.label}
                  signedPdfPayload={signedPdfPayload}
                />
              }
            />
          </div>
        ) : item.kind === 'VACUNA' && liveVaccine ? (
          <div className="p-4 sm:p-6 print:p-2 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
            <MspHcu083GridSheet
              focusVaccination={liveVaccine}
              collaborator={collaborator}
              company={company}
              db={db}
              doctorSignatureSlot={
                <DoctorSignatureBox
                  medicoNombre={liveVaccine.medicoNombre}
                  medicoEspecialidad="Medicina del Trabajo · PAI Ocupacional"
                  medicoMsp={liveVaccine.medicoMsp}
                  documentFolio={liveVaccine.folio}
                  issueDate={liveVaccine.date}
                  signedAt={formatEcuadorIsoTimestamp(new Date())}
                  collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
                  collaboratorCedula={collaborator.cedula}
                  companyName={company.razonSocial}
                  aptitudLabel={aptMeta.label}
                  signedPdfPayload={signedPdfPayload}
                />
              }
            />
          </div>
        ) : (
        <div className="p-6 sm:p-8 print:p-3 space-y-4 print:space-y-2 max-h-[70vh] overflow-y-auto print:max-h-none print:overflow-visible text-xs">
          {/* Official Header */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#00529b] pb-3 print:pb-2">
            <div className="flex items-center gap-3">
              <div
                className="print-keep-colors w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
              >
                <svg viewBox="0 0 28 28" className="w-5 h-5 text-white" fill="none">
                  <path d="M11.5 5h5v6.5H23v5h-6.5V23h-5v-6.5H5v-5h6.5V5Z" fill="currentColor" />
                </svg>
              </div>
              <div>
                <p className="text-[9.5px] font-bold uppercase tracking-widest text-[#00a3a6]">
                  {meta.eyebrow}
                </p>
                <h1 className="font-display text-base sm:text-lg font-extrabold text-[#00529b] leading-tight">
                  {meta.docTitle}
                </h1>
                <p className="text-[10px] text-slate-600">{meta.subtitle}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="mono text-xs font-extrabold text-[#00529b]">
                HC N.° {collaborator.cedula}
              </p>
              <p className="mono text-[10px] font-bold text-slate-600">{meta.folio}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Fecha: {meta.date}</p>
            </div>
          </div>

          {/* Bloque A: Empresa y Usuario */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                A1. Datos del Establecimiento / Empresa
              </div>
              <div className="p-2.5 space-y-1 text-[11px]">
                <p>
                  <strong>Razón Social:</strong> {company.razonSocial}
                </p>
                <p className="mono">
                  <strong>RUC:</strong> {company.ruc} · <strong>CIIU:</strong> {company.ciiu}
                </p>
                <p>
                  <strong>Centro Médico:</strong> {company.sucursalVeris} ({company.ciudad})
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                A2. Identificación del Atendido / Usuario
              </div>
              <div className="p-2.5 space-y-1 text-[11px]">
                <p>
                  <strong>Apellidos y Nombres:</strong> {collaborator.apellidos}{' '}
                  {collaborator.nombres}
                </p>
                <p className="mono">
                  <strong>N.° HC / Cédula:</strong> {collaborator.cedula} ·{' '}
                  <strong>Edad:</strong> {calculateAge(collaborator.fechaNacimiento)} años ·{' '}
                  <strong>Sexo:</strong> {collaborator.sexo}
                </p>
                <p>
                  <strong>Puesto / Área:</strong> {collaborator.puestoTrabajo} ({collaborator.area})
                  · <strong>Sangre:</strong> {collaborator.tipoSangre}
                </p>
              </div>
            </div>
          </div>

          {/* FORMAT-SPECIFIC OFFICIAL BODY */}
          {item.kind === 'ACCIDENTE' && liveAccident && (
            <div className="space-y-3">
              <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
                <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                  B. Datos del Siniestro Laboral (IESS / SGRT · Res. C.D. 513)
                </div>
                <div className="p-3 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2 text-[11px]">
                  <p>
                    <strong>Tipo de Evento:</strong> {liveAccident.tipoEvento.replace(/_/g, ' ')}
                  </p>
                  <p>
                    <strong>Fecha y Hora:</strong> {liveAccident.eventDate} {liveAccident.eventTime}
                  </p>
                  <p>
                    <strong>Lugar / Área:</strong> {liveAccident.areaLugar}
                  </p>
                  <p>
                    <strong>Lesión y Parte Afectada:</strong> {liveAccident.tipoLesion} ·{' '}
                    {liveAccident.parteCuerpo}
                  </p>
                  <p>
                    <strong>Agente Causal:</strong> {liveAccident.agenteCausal}
                  </p>
                  <p>
                    <strong>Uso de EPP:</strong>{' '}
                    {liveAccident.usabaEpp === false ? 'No utilizaba EPP' : 'Sí utilizaba EPP'} (
                    {liveAccident.eppDetalle || 'Estándar del puesto'})
                  </p>
                  <p>
                    <strong>Testigos:</strong> {liveAccident.testigos || 'No especificados'}
                  </p>
                  <p>
                    <strong>Notificación IESS (Art. 44 — 10 días):</strong>{' '}
                    {liveAccident.reportadoIess ? 'Reportado / En trámite SGRT' : 'Pendiente reporte'}
                  </p>
                  <p className="sm:col-span-2 print:col-span-2">
                    <strong>Descripción del Evento:</strong> {liveAccident.descripcionEvento}
                  </p>
                  <p className="sm:col-span-2 print:col-span-2">
                    <strong>Atención Médica Inicial:</strong> {liveAccident.atencionInicial} ·{' '}
                    <strong>Reposo:</strong> {liveAccident.diasReposo} día(s)
                  </p>
                </div>
              </div>

              <div className="print-avoid-break rounded-xl border border-slate-200 p-3 text-[11px] space-y-1.5">
                <p className="mono font-bold text-[#00529b]">
                  Signos Vitales: TA {liveAccident.signosVitales.presionArterial} · FC{' '}
                  {liveAccident.signosVitales.frecuenciaCardiaca} lpm · FR{' '}
                  {liveAccident.signosVitales.frecuenciaRespiratoria} rpm · Temp{' '}
                  {liveAccident.signosVitales.temperatura}°C · SatO2{' '}
                  {liveAccident.signosVitales.saturacionO2}% · IMC {liveAccident.signosVitales.imc}
                </p>
                {liveAccident.diagnosticos.length > 0 && (
                  <p>
                    <strong>Diagnósticos CIE-10:</strong>{' '}
                    {liveAccident.diagnosticos.map(d => `${d.code} (${d.description})`).join('; ')}
                  </p>
                )}
                <p>
                  <strong>Aptitud Post-Evento:</strong>{' '}
                  <span className="font-bold text-[#00529b]">{aptMeta.label}</span> ·{' '}
                  {liveAccident.recomendaciones}
                </p>
              </div>
            </div>
          )}

          {item.kind === 'VACUNA' && liveVaccine && (
            <div className="space-y-3">
              <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
                <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                  B. Registro Nominal del Biológico Administrado (MSP PAI Adultos)
                </div>
                <div className="p-3 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2 text-[11px]">
                  <p>
                    <strong>Biológico / Vacuna:</strong> {liveVaccine.vacunaNombre}
                  </p>
                  <p>
                    <strong>Dosis Aplicada:</strong> {liveVaccine.dosis.replace(/_/g, ' ')}
                  </p>
                  <p>
                    <strong>Laboratorio Fabricante:</strong>{' '}
                    {liveVaccine.laboratorioFabricante || 'MSP PAI'}
                  </p>
                  <p className="mono">
                    <strong>N.° Lote:</strong> {liveVaccine.lote} ·{' '}
                    <strong>Caducidad:</strong> {liveVaccine.fechaCaducidad || 'Vigente'}
                  </p>
                  <p>
                    <strong>Vía y Sitio Anatómico:</strong> {liveVaccine.viaAplicacion} ·{' '}
                    {liveVaccine.sitioAnatomico || 'Deltoides'}
                  </p>
                  <p>
                    <strong>Próxima Dosis:</strong>{' '}
                    {liveVaccine.proximaDosis || 'Esquema completado / Según calendario'}
                  </p>
                  <p className="sm:col-span-2 print:col-span-2">
                    <strong>Observación / ESAVI Post-Vacunación:</strong>{' '}
                    {liveVaccine.reaccionAdversa}
                  </p>
                </div>
              </div>

              <div className="print-avoid-break rounded-xl border border-slate-200 p-3 text-[11px] space-y-1.5">
                <p className="mono font-bold text-[#00529b]">
                  Signos Vitales Previos: TA {liveVaccine.signosVitales.presionArterial} · FC{' '}
                  {liveVaccine.signosVitales.frecuenciaCardiaca} lpm · FR{' '}
                  {liveVaccine.signosVitales.frecuenciaRespiratoria} rpm · Temp{' '}
                  {liveVaccine.signosVitales.temperatura}°C · SatO2{' '}
                  {liveVaccine.signosVitales.saturacionO2}%
                </p>
                <p>
                  <strong>Aptitud Laboral:</strong>{' '}
                  <span className="font-bold text-[#00529b]">{aptMeta.label}</span> ·{' '}
                  {liveVaccine.observaciones}
                </p>
              </div>
            </div>
          )}

          {item.kind === 'CONSULTA' && liveConsultation && (
            <div className="space-y-3">
              <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
                <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                  B–E. Anamnesis · Motivo de Consulta y Enfermedad Actual (HCU-002)
                </div>
                <div className="p-3 space-y-1.5 text-[11px]">
                  <p>
                    <strong>B. Motivo de Consulta (
                      {liveConsultation.tipoConsulta === 'SUBSECUENTE'
                        ? 'Subsecuente'
                        : 'Primera vez'}
                    ):</strong>{' '}
                    {liveConsultation.motivoConsulta}
                  </p>
                  <p>
                    <strong>C/D. Alergias y Antecedentes Base:</strong> Alergias:{' '}
                    {collaborator.alergias} · Grupo Prioritario: {collaborator.grupoPrioritario}
                  </p>
                  <p>
                    <strong>E. Enfermedad o Problema Actual:</strong>{' '}
                    {liveConsultation.enfermedadActual}
                  </p>
                </div>
              </div>

              <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
                <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                  F–H. Constantes Vitales, Revisión de Órganos y Sistemas y Examen Físico
                </div>
                <div className="p-3 space-y-1.5 text-[11px]">
                  <p className="mono font-bold text-[#00529b]">
                    F. Constantes Vitales: TA {liveConsultation.signosVitales.presionArterial} · FC{' '}
                    {liveConsultation.signosVitales.frecuenciaCardiaca} lpm · FR{' '}
                    {liveConsultation.signosVitales.frecuenciaRespiratoria} rpm · Temp{' '}
                    {liveConsultation.signosVitales.temperatura}°C · SatO2{' '}
                    {liveConsultation.signosVitales.saturacionO2}% · Peso{' '}
                    {liveConsultation.signosVitales.pesoKg} kg · Talla{' '}
                    {liveConsultation.signosVitales.tallaCm} cm · IMC{' '}
                    {liveConsultation.signosVitales.imc}
                  </p>
                  <p>
                    <strong>G. Revisión Actual de Órganos y Sistemas:</strong>{' '}
                    {liveConsultation.revisionOrganosSistemas ||
                      'Órganos y sistemas sin hallazgos patológicos relevantes.'}
                  </p>
                  <p>
                    <strong>H. Examen Físico Regional y Sistémico:</strong>{' '}
                    {liveConsultation.examenFisicoResumen}
                  </p>
                </div>
              </div>

              <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
                <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                  I–J. Diagnósticos (CIE-10) y Plan de Tratamiento / Prescripción
                </div>
                <div className="p-3 space-y-1.5 text-[11px]">
                  <p>
                    <strong>I. Diagnósticos CIE-10:</strong>{' '}
                    {liveConsultation.diagnosticos.length > 0
                      ? liveConsultation.diagnosticos
                          .map(d => `${d.code} · ${d.description} (${d.type})`)
                          .join(' | ')
                      : 'Evaluación clínica ambulatoria'}
                  </p>
                  <p>
                    <strong>J. Plan de Tratamiento / Receta:</strong>{' '}
                    {liveConsultation.tratamientoReceta}
                  </p>
                  <p>
                    <strong>Días de Reposo:</strong> {liveConsultation.diasReposo} día(s) ·{' '}
                    <strong>Aptitud Laboral:</strong>{' '}
                    <span className="font-bold text-[#00529b]">{aptMeta.label}</span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Bloque K: Signatures (Doctor .p12 FirmaEC + Atendido) */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 pt-2">
            <DoctorSignatureBox
              medicoNombre={meta.medicoNombre}
              medicoEspecialidad={
                item.kind === 'CONSULTA' && liveConsultation
                  ? liveConsultation.especialidad
                  : 'Medicina del Trabajo y Salud Ocupacional'
              }
              medicoMsp={meta.medicoMsp}
              documentFolio={meta.folio}
              issueDate={meta.date.slice(0, 10)}
              signedAt={formatEcuadorIsoTimestamp(new Date())}
              collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
              collaboratorCedula={collaborator.cedula}
              companyName={company.razonSocial}
              aptitudLabel={aptMeta.label}
              signedPdfPayload={signedPdfPayload}
            />
            <div className="rounded-xl border border-slate-300 p-4 text-center flex flex-col justify-end min-h-[115px] print:min-h-[84px]">
              <div className="border-t border-slate-400 pt-2">
                <p className="text-xs font-bold text-slate-900">
                  {collaborator.nombres} {collaborator.apellidos}
                </p>
                <p className="text-[10px] text-slate-600">
                  Firma del Atendido / Recibí Conforme · HC / CI {collaborator.cedula}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-start gap-2 text-[10px] text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#00529b] shrink-0 mt-0.5" />
            <p>
              <strong>Reserva Médica (LOPDP):</strong> Documento oficial perteneciente al expediente{' '}
              <strong>HC N.° {collaborator.cedula}</strong>. Custodia exclusiva del servicio médico
              ocupacional.
            </p>
          </div>
        </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
