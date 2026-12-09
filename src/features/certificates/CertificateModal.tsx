import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, ShieldCheck, X, CheckCircle2, FileCheck2, FileDown } from 'lucide-react'
import {
  APTITUDE_META,
  BRAND_NAME,
  EVALUATION_TYPE_META,
  MSP_AGREEMENT_LABEL,
} from '@/domain/catalogs'
import type { AptitudeCertificate } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/certificates/DoctorSignatureBox'
import { SignedScanUploadBox } from '@/features/clinical/SignedScanUploadBox'
import {
  generateOfficialCertHcu081Pdf,
} from '@/infrastructure/mspOfficialPdfTemplates'
import {
  triggerPdfDownload,
  type SignedDocumentPayload,
} from '@/infrastructure/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/store/AppContext'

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

  const headerTitle = isDescanso
    ? 'CERTIFICADO MÉDICO DE DESCANSO / REPOSO'
    : isAtencion
      ? 'CERTIFICADO MÉDICO DE ATENCIÓN'
      : 'CERTIFICADO DE EVALUACIÓN MÉDICA OCUPACIONAL'

  const headerSubtitle = isDescanso
    ? `${BRAND_NAME} · Prescripción de Reposo Médico · Válido para RRHH / IESS`
    : isAtencion
      ? `${BRAND_NAME} · Constancia de Asistencia a Consulta Externa (${liveCert.medicoEspecialidad})`
      : `${BRAND_NAME} · ${MSP_AGREEMENT_LABEL} · Anexo Certificado de Aptitud`

  const pdfExtraLines: { label: string; value: string }[] | undefined = isDescanso
    ? [
        {
          label: 'Prescripcion de Reposo',
          value: `${liveCert.diasReposo ?? 1} dia(s) de REPOSO ${liveCert.tipoReposo ?? 'ABSOLUTO'} · Desde: ${liveCert.reposoDesde ?? liveCert.issueDate} hasta: ${liveCert.reposoHasta ?? liveCert.validUntil}`,
        },
        ...(liveCert.diagnosticoCertificado
          ? [{ label: 'Diagnostico CIE-10', value: liveCert.diagnosticoCertificado }]
          : []),
      ]
    : isAtencion
      ? [
          {
            label: 'Constancia de Atencion',
            value: `Asistio a consulta medica el ${liveCert.issueDate}${liveCert.horaAtencion ? ` a las ${liveCert.horaAtencion}` : ''} (${liveCert.medicoEspecialidad}).`,
          },
        ]
      : undefined

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'CERTIFICADO_APTITUD',
    documentTitle: headerTitle,
    documentSubtitle: headerSubtitle,
    extraLines: pdfExtraLines,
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
    detalleLimitaciones: isDescanso
      ? `Reposo ${liveCert.tipoReposo ?? 'ABSOLUTO'} desde ${liveCert.reposoDesde ?? liveCert.issueDate} hasta ${liveCert.reposoHasta ?? liveCert.validUntil}.`
      : isAtencion
        ? `Atencion brindada en ${liveCert.medicoEspecialidad} el ${liveCert.issueDate}${liveCert.horaAtencion ? ` (${liveCert.horaAtencion})` : ''}.`
        : liveCert.detalleLimitaciones,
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
      const liveCol = db.collaborators.find(c => c.id === liveCert.collaboratorId) ?? {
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
        estadoLaboral: 'ACTIVO' as const,
        alergias: 'Ninguna',
        createdAt: liveCert.issueDate,
      }
      const liveComp = db.companies.find(c => c.id === liveCert.companyId) ?? {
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
      <div className="print-document-sheet w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        {/* Top Action Bar (Hidden on print) */}
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Certificado Oficial Generado Automáticamente · {certificate.folio}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleTopDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              title="Descarga el PDF firmado criptográficamente con tu archivo .p12 (PAdES) para validarlo en FirmaEC 5.3.0"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Generando PDF Oficial...' : 'Descargar Certificado Oficial (HCU-081 PDF)'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#00529b] border border-[#00529b]/30 bg-white hover:bg-sky-50 flex items-center gap-1.5 cursor-pointer"
              title="Impresión en papel (nota: Guardar como PDF del navegador no incluye firma criptográfica .p12)"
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

        {/* 2-Step Workflow Bar: Download Signed PDF + Upload Patient-Signed Scan */}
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

        {/* Printable Official Document (Compact 1-page A4 on print) */}
        <div className="p-6 sm:p-8 print:p-3 space-y-5 print:space-y-2.5 max-h-[70vh] overflow-y-auto print:max-h-none print:overflow-visible">
          {/* Official Header */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#00529b] pb-4 print:pb-2.5">
            <div className="flex items-center gap-3">
              <div
                className="print-keep-colors w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
              >
                <svg viewBox="0 0 28 28" className="w-6 h-6 text-white" fill="none">
                  <path d="M11.5 5h5v6.5H23v5h-6.5V23h-5v-6.5H5v-5h6.5V5Z" fill="currentColor" />
                </svg>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#00a3a6]">
                  REPÚBLICA DEL ECUADOR · MINISTERIO DE SALUD PÚBLICA
                </p>
                <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#00529b] leading-tight">
                  {headerTitle}
                </h1>
                <p className="text-[11px] text-slate-600">{headerSubtitle}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="mono text-xs font-bold text-[#00529b]">{certificate.folio}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Emisión: {certificate.issueDate}</p>
              <p className="text-[10px] text-slate-500">Vigencia: {certificate.validUntil}</p>
            </div>
          </div>

          {/* Section A: Datos del Establecimiento / Empresa */}
          <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
            <div className="print-keep-colors bg-[#00529b] text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider">
              A. Datos del Establecimiento – Empresa Empleadora
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 text-xs">
              <div className="sm:col-span-2">
                <p className="text-[10px] uppercase text-slate-500 font-semibold">Razón Social</p>
                <p className="font-bold text-slate-900 mt-0.5">{certificate.companyName}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-500 font-semibold">RUC / CIIU</p>
                <p className="mono font-semibold text-slate-800 mt-0.5">
                  {certificate.companyRuc} · {certificate.companyCiiu}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] uppercase text-slate-500 font-semibold">
                  Centro Médico Evaluador
                </p>
                <p className="text-slate-700 mt-0.5">{certificate.sucursal}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-500 font-semibold">
                  Tipo de Evaluación
                </p>
                <p className="font-bold text-[#00529b] mt-0.5">
                  {certificate.originLabel
                    ? certificate.originLabel.toUpperCase()
                    : evalMeta.short.toUpperCase()}
                </p>
              </div>
            </div>
          </div>

          {/* Section B: Datos del Colaborador */}
          <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
            <div className="print-keep-colors bg-[#00529b] text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider">
              B. Identificación del Usuario / Colaborador
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 text-xs">
              <div className="col-span-2">
                <p className="text-[10px] uppercase text-slate-500 font-semibold">
                  Apellidos y Nombres
                </p>
                <p className="font-bold text-slate-900 mt-0.5 text-sm">
                  {certificate.collaboratorFullName}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-500 font-semibold">
                  N.° HC / Cédula
                </p>
                <p className="mono font-bold text-slate-900 mt-0.5">
                  {certificate.collaboratorCedula}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-500 font-semibold">Sexo</p>
                <p className="font-semibold text-slate-800 mt-0.5">
                  {certificate.collaboratorSex === 'M' ? 'Masculino' : 'Femenino'}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[10px] uppercase text-slate-500 font-semibold">
                  Cargo Evaluado
                </p>
                <p className="font-semibold text-slate-800 mt-0.5">{certificate.puestoTrabajo}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[10px] uppercase text-slate-500 font-semibold">
                  Área / Departamento
                </p>
                <p className="font-semibold text-slate-800 mt-0.5">{certificate.area}</p>
              </div>
            </div>
          </div>

          {/* Section C: Concepto de Aptitud / Descanso Médico / Constancia de Atención */}
          <div className="print-avoid-break rounded-xl border-2 border-slate-300 overflow-hidden">
            <div className="print-keep-colors bg-slate-100 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                {isDescanso
                  ? 'C. Certificación de Descanso / Reposo Médico'
                  : isAtencion
                    ? 'C. Constancia de Atención Médica'
                    : `C. Concepto de Aptitud Médica Laboral (${evalMeta.label})`}
              </span>
              <span className="text-[10px] mono text-slate-500">Ref.: {liveCert.femoId}</span>
            </div>
            <div className="p-4 space-y-3">
              {isDescanso ? (
                <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 space-y-2 text-xs">
                  <p className="font-display text-sm sm:text-base font-extrabold text-amber-900">
                    SE PRESCRIBE DESCANSO MÉDICO POR {liveCert.diasReposo ?? 1} DÍA(S) · REPOSO{' '}
                    {liveCert.tipoReposo ?? 'ABSOLUTO'}
                  </p>
                  <p className="mono font-bold text-slate-800">
                    DESDE: {liveCert.reposoDesde ?? liveCert.issueDate} &nbsp;·&nbsp; HASTA:{' '}
                    {liveCert.reposoHasta ?? liveCert.validUntil}
                  </p>
                  {liveCert.diagnosticoCertificado && (
                    <p className="text-slate-800">
                      <strong>Diagnóstico CIE-10:</strong> {liveCert.diagnosticoCertificado}
                    </p>
                  )}
                  <p className="text-slate-700 pt-1 border-t border-amber-200">
                    <strong>Indicaciones médicas:</strong> {liveCert.recomendacionesEmpresa}
                  </p>
                </div>
              ) : isAtencion ? (
                <div className="rounded-xl border-2 border-[#00529b]/40 bg-sky-50 p-4 space-y-2 text-xs">
                  <p className="font-display text-sm font-extrabold text-[#00529b]">
                    SE CERTIFICA QUE EL/LA COLABORADOR(A) ASISTIÓ A ATENCIÓN MÉDICA
                  </p>
                  <p className="text-slate-800">
                    Fecha de atención: <strong className="mono">{liveCert.issueDate}</strong>
                    {liveCert.horaAtencion ? (
                      <>
                        {' '}
                        · Hora: <strong className="mono">{liveCert.horaAtencion}</strong>
                      </>
                    ) : null}{' '}
                    · Servicio: <strong>{liveCert.medicoEspecialidad}</strong>
                  </p>
                  <p className="text-slate-700 pt-1 border-t border-sky-200">
                    <strong>Indicaciones / Recomendaciones:</strong>{' '}
                    {liveCert.recomendacionesEmpresa}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['APTO', 'APTO_OBSERVACION', 'APTO_LIMITACIONES', 'NO_APTO'] as const).map(
                      statusKey => {
                        const meta = APTITUDE_META[statusKey]
                        const selected = liveCert.aptitud === statusKey
                        return (
                          <div
                            key={statusKey}
                            className="print-keep-colors rounded-lg border p-2.5 text-center transition-all"
                            style={{
                              background: selected ? meta.bgPrint : '#f8fafc',
                              borderColor: selected ? meta.color : '#e2e8f0',
                              borderWidth: selected ? '2px' : '1px',
                            }}
                          >
                            <div className="flex items-center justify-center gap-1">
                              {selected && (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: meta.color }} />
                              )}
                              <span
                                className="text-[10px] font-extrabold uppercase tracking-wide"
                                style={{ color: selected ? meta.color : '#94a3b8' }}
                              >
                                {meta.label}
                              </span>
                            </div>
                          </div>
                        )
                      },
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Detalle de Observaciones / Limitaciones Laborales
                      </p>
                      <p className="text-slate-800 mt-0.5 leading-relaxed">
                        {liveCert.detalleLimitaciones}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-slate-200">
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Recomendaciones Preventivas para el Empleador y Colaborador
                      </p>
                      <p className="text-slate-800 mt-0.5 leading-relaxed">
                        {liveCert.recomendacionesEmpresa}
                      </p>
                    </div>
                    {liveCert.eppRecomendado.length > 0 && (
                      <div className="pt-2 border-t border-slate-200">
                        <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Equipo de Protección Personal (EPP) Sugerido
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {liveCert.eppRecomendado.map(epp => (
                            <span
                              key={epp}
                              className="print-keep-colors text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-[#00529b] border border-sky-200"
                            >
                              {epp}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Section D: Firma del Profesional (FirmaEC / Imagen) y Confidencialidad */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 print:gap-3 pt-3 print:pt-1">
            <DoctorSignatureBox
              medicoNombre={certificate.medicoNombre}
              medicoEspecialidad={certificate.medicoEspecialidad}
              medicoMsp={certificate.medicoMsp}
              documentFolio={certificate.folio}
              issueDate={certificate.issueDate}
              signedAt={certificate.signedAt}
              collaboratorName={certificate.collaboratorFullName}
              collaboratorCedula={certificate.collaboratorCedula}
              companyName={certificate.companyName}
              aptitudLabel={apt.label}
              verificationCode={certificate.verificationCode}
              signedPdfPayload={{
                documentType: 'CERTIFICADO_APTITUD',
                folio: certificate.folio,
                verificationCode: certificate.verificationCode,
                companyName: certificate.companyName,
                companyRuc: certificate.companyRuc,
                companyCiiu: certificate.companyCiiu,
                sucursal: certificate.sucursal,
                evaluationTypeLabel: evalMeta.short.toUpperCase(),
                collaboratorFullName: certificate.collaboratorFullName,
                collaboratorCedula: certificate.collaboratorCedula,
                collaboratorSex: certificate.collaboratorSex === 'M' ? 'Masculino' : 'Femenino',
                puestoTrabajo: certificate.puestoTrabajo,
                area: certificate.area,
                aptitudLabel: apt.label,
                detalleLimitaciones: certificate.detalleLimitaciones,
                recomendaciones: certificate.recomendacionesEmpresa,
                eppList: certificate.eppRecomendado,
                medicoNombre: certificate.medicoNombre,
                medicoEspecialidad: certificate.medicoEspecialidad,
                medicoMsp: certificate.medicoMsp,
              }}
            />
            <div className="rounded-xl border border-slate-200 p-4 print:p-2.5 text-center flex flex-col justify-between min-h-[155px] print:min-h-[125px]">
              <div className="flex-1 flex items-end justify-center pb-2">
                <span className="text-[10px] italic text-slate-400">
                  Firma del colaborador / Huella dactilar
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-400 mx-4">
                <p className="text-xs font-bold text-slate-900">{certificate.collaboratorFullName}</p>
                <p className="text-[10px] text-slate-600">
                  Recibí conforme · CI: {certificate.collaboratorCedula}
                </p>
                <p className="mono text-[10px] text-slate-500 mt-0.5">
                  Verificación: {certificate.verificationCode}
                </p>
              </div>
            </div>
          </div>

          {/* LOPDP Confidentiality Footer */}
          <div className="print-avoid-break rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-start gap-2.5 text-[10px] text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#00a3a6] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Confidencialidad Médica (LOPDP y Acuerdo Ministerial MSP 00025-2025):</strong>{' '}
              Este documento certifica exclusivamente la aptitud laboral y recomendaciones preventivas
              para entrega al empleador. Los diagnósticos CIE-10, resultados detallados de exámenes e
              Historia Clínica Ocupacional (FEMO) permanecen bajo reserva estricta del médico
              ocupacional. Código de verificación digital:{' '}
              <span className="mono font-bold text-slate-800">{certificate.verificationCode}</span> ·
              Dictamen: <strong style={{ color: apt.color }}>{apt.label}</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
