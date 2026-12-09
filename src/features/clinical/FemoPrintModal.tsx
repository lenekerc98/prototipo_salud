import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, ShieldCheck, X, CheckCircle2, FileText, FileDown, FileCheck2 } from 'lucide-react'
import {
  APTITUDE_META,
  BRAND_NAME,
  calculateAge,
  EVALUATION_TYPE_META,
  MSP_AGREEMENT_LABEL,
  PHYSICAL_REGIONS,
} from '@/domain/catalogs'
import { ALERT_LEVEL_META, evaluateExamResult } from '@/domain/examEvaluator'
import type { AptitudeCertificate, Collaborator, Company, FemoEvaluation } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/certificates/DoctorSignatureBox'
import { SignedScanUploadBox } from '@/features/clinical/SignedScanUploadBox'
import {
  generateOfficialFemo123Pdf,
} from '@/infrastructure/mspOfficialPdfTemplates'
import {
  triggerPdfDownload,
  type SignedDocumentPayload,
} from '@/infrastructure/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/store/AppContext'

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
  const allRiskEntries = Object.entries(liveEval.factoresRiesgo).filter(
    ([, list]) => list.length > 0,
  )
  const [signingTop, setSigningTop] = useState(false)

  const officialExtraLines: { label: string; value: string }[] = [
    {
      label: 'Signos Vitales',
      value: `TA ${liveEval.signosVitales.presionArterial} · FC ${liveEval.signosVitales.frecuenciaCardiaca} lpm · FR ${liveEval.signosVitales.frecuenciaRespiratoria} rpm · Temp ${liveEval.signosVitales.temperatura} C · SatO2 ${liveEval.signosVitales.saturacionO2}% · IMC ${liveEval.signosVitales.imc}`,
    },
    ...(liveEval.evaluationType === 'INGRESO'
      ? [
          {
            label: 'Fecha Ingreso al Trabajo',
            value: liveEval.fechaIngresoTrabajo || collaborator.fechaIngresoEmpresa || liveEval.evaluationDate,
          },
          {
            label: 'Empleos Anteriores',
            value: liveEval.empleosAnteriores || 'Sin exposiciones laborales previas reportadas.',
          },
        ]
      : []),
    ...(liveEval.evaluationType === 'PERIODICO'
      ? [
          {
            label: 'Seguimiento Periodico',
            value: liveEval.seguimientoCambios || 'Control de vigilancia segun profesiograma.',
          },
        ]
      : []),
    ...(liveEval.evaluationType === 'REINTEGRO'
      ? [
          {
            label: 'Fecha Reingreso / Ausencia',
            value: `${liveEval.fechaReingreso || liveEval.evaluationDate} · ${liveEval.motivoAusencia || 'Reintegro'} (${liveEval.diasAusencia ?? 0} dias · Resp: ${liveEval.certificadoRespaldoIess || 'N/A'})`,
          },
          {
            label: 'Adaptacion del Puesto',
            value: liveEval.requiereAdaptacionPuesto || 'Retoma funciones habituales.',
          },
        ]
      : []),
    ...(liveEval.evaluationType === 'RETIRO'
      ? [
          {
            label: 'Fecha Ultimo Dia Laboral',
            value: liveEval.fechaUltimoDiaLaboral || collaborator.fechaSalidaEmpresa || liveEval.evaluationDate,
          },
          {
            label: 'Declaracion Salud Egreso',
            value: liveEval.declaracionSaludEgreso || 'Trabajador informado de su estado de salud al retiro.',
          },
        ]
      : []),
    ...(liveEval.diagnosticos.length > 0
      ? [
          {
            label: 'Diagnosticos CIE-10',
            value: liveEval.diagnosticos.map(d => `${d.code} ${d.description}`).join('; '),
          },
        ]
      : []),
  ]

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'FICHA_FEMO',
    documentTitle: `FORMULARIO FEMO · ${evalMeta.short.toUpperCase()} (AM 00025-2025)`,
    hideAptitudeSection: isPeriodic,
    extraLines: officialExtraLines,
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
    detalleLimitaciones:
      liveEval.detalleLimitaciones || 'Sin restricciones especificas.',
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
      <div className="print-document-sheet w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        {/* Top Action Bar (Hidden on print) */}
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Ficha Oficial FEMO MSP · {evaluation.folio} ({evalMeta.short})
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
                Ir al Certificado de Aptitud →
              </button>
            )}
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleTopDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              title="Descarga el PDF firmado criptográficamente con tu archivo .p12 (PAdES) para validarlo en FirmaEC 5.3.0"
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

        {/* 2-Step Workflow Bar: Download Signed PDF + Upload Patient-Signed Scan */}
        <SignedScanUploadBox
          targetType="FEMO"
          recordId={liveEval.id}
          documentLabel={`la Ficha FEMO (${evalMeta.short})`}
          currentScan={liveEval.signedScan}
          signingPdf={signingTop}
          onDownloadSignedPdf={() => void handleTopDownloadSignedPdf()}
          onPrintPaper={() => window.print()}
        />

        {/* Printable Official FEMO Document (Compact 1-page A4 on print) */}
        <div className="p-6 sm:p-8 print:p-2.5 space-y-4 print:space-y-2 max-h-[84vh] overflow-y-auto print:max-h-none print:overflow-visible text-xs">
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
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#00a3a6]">
                  MINISTERIO DE SALUD PÚBLICA DEL ECUADOR · HISTORIA CLÍNICA OCUPACIONAL
                </p>
                <h1 className="font-display text-base sm:text-lg font-extrabold text-[#00529b] leading-tight">
                  FORMULARIO DE EVALUACIÓN MÉDICA OCUPACIONAL (FEMO)
                </h1>
                <p className="text-[10px] text-slate-600">
                  {BRAND_NAME} · {MSP_AGREEMENT_LABEL} · Código {evaluation.formCode}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="mono text-xs font-extrabold text-[#00529b]">
                HC N.° {collaborator.cedula}
              </p>
              <p className="mono text-[10px] font-bold text-slate-600">{evaluation.folio}</p>
              <p className="text-[10px] font-bold text-slate-700 mt-0.5">
                TIPO: {evalMeta.short.toUpperCase()}
              </p>
              <p className="text-[10px] text-slate-500">Fecha: {evaluation.evaluationDate}</p>
            </div>
          </div>

          {/* Section A & B */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                A. Datos del Establecimiento / Empresa
              </div>
              <div className="p-3 space-y-1 text-[11px]">
                <p>
                  <strong>Razón Social:</strong> {company.razonSocial}
                </p>
                <p className="mono">
                  <strong>RUC:</strong> {company.ruc} · <strong>CIIU:</strong> {company.ciiu}
                </p>
                <p>
                  <strong>Actividad:</strong> {company.actividadEconomica}
                </p>
                <p>
                  <strong>Ciudad / Central:</strong> {company.ciudad} · {company.sucursalVeris}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                B. Datos del Colaborador / Usuario
              </div>
              <div className="p-3 space-y-1 text-[11px]">
                <p>
                  <strong>Apellidos y Nombres:</strong> {collaborator.apellidos}{' '}
                  {collaborator.nombres}
                </p>
                <p className="mono">
                  <strong>N.° Historia Clínica / Cédula:</strong> {collaborator.cedula} ·{' '}
                  <strong>Edad:</strong> {calculateAge(collaborator.fechaNacimiento)} años ·{' '}
                  <strong>Sexo:</strong> {collaborator.sexo}
                </p>
                <p>
                  <strong>Cargo Evaluado:</strong> {evaluation.puestoEvaluado} ({collaborator.area})
                </p>
                <p>
                  <strong>Tipo Sangre:</strong> {collaborator.tipoSangre} ·{' '}
                  <strong>Alergias:</strong> {collaborator.alergias}
                </p>
              </div>
            </div>
          </div>

          {/* Section C: Motivo y Antecedentes + Datos Específicos AM 00025-2025 */}
          <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
            <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
              C. Datos Específicos ({evalMeta.short}) · Motivo de Consulta y Antecedentes
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
              {liveEval.evaluationType === 'INGRESO' && (
                <div className="sm:col-span-2 rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1.5">
                  <strong>Ingreso (eq. HCU-077):</strong> Fecha ingreso al trabajo:{' '}
                  <span className="mono">{liveEval.fechaIngresoTrabajo || collaborator.fechaIngresoEmpresa || '—'}</span>{' '}
                  · Empleos anteriores: {liveEval.empleosAnteriores || 'Sin antecedentes laborales de alto riesgo.'}
                </div>
              )}
              {liveEval.evaluationType === 'PERIODICO' && (
                <div className="sm:col-span-2 rounded-lg bg-purple-50 border border-purple-200 px-2.5 py-1.5">
                  <strong>Control Periódico (eq. HCU-078 · Sin Certificado de Aptitud):</strong>{' '}
                  {liveEval.seguimientoCambios || 'Seguimiento clínico conforme profesiograma.'}
                </div>
              )}
              {liveEval.evaluationType === 'REINTEGRO' && (
                <div className="sm:col-span-2 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                  <strong>Reintegro (eq. HCU-079):</strong> Fecha reingreso:{' '}
                  <span className="mono">{liveEval.fechaReingreso || liveEval.evaluationDate}</span> ·{' '}
                  Motivo: {liveEval.motivoAusencia || 'Reintegro'} ({liveEval.diasAusencia ?? 0} días) ·{' '}
                  Respaldo IESS/MSP: {liveEval.certificadoRespaldoIess || 'N/A'} ·{' '}
                  Adaptación: {liveEval.requiereAdaptacionPuesto || 'Sin adaptaciones requeridas.'}
                </div>
              )}
              {liveEval.evaluationType === 'RETIRO' && (
                <div className="sm:col-span-2 rounded-lg bg-slate-100 border border-slate-300 px-2.5 py-1.5">
                  <strong>Retiro / Salida (eq. HCU-080):</strong> Último día laboral:{' '}
                  <span className="mono">{liveEval.fechaUltimoDiaLaboral || collaborator.fechaSalidaEmpresa || liveEval.evaluationDate}</span> ·{' '}
                  Eventos en relación laboral: {liveEval.accidentesDuranteRelacion || 'Ninguno.'} ·{' '}
                  Constancia de egreso: {liveEval.declaracionSaludEgreso || 'Informado al egreso.'}
                </div>
              )}
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">Motivo de Consulta</p>
                <p>{evaluation.motivoConsulta}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Actividades del Cargo
                </p>
                <p>{evaluation.actividadesPuesto}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Enfermedad Actual / Sintomatología
                </p>
                <p>{evaluation.enfermedadActual}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Antecedentes Clínicos y Quirúrgicos
                </p>
                <p>
                  {evaluation.antecedentesClinicos} · Qx: {evaluation.antecedentesQuirurgicos}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Antecedentes Familiares y Hábitos
                </p>
                <p>
                  {evaluation.antecedentesFamiliares} · Tabaco: {evaluation.habitosToxicos.tabaco} ·
                  Alcohol: {evaluation.habitosToxicos.alcohol}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Accidentes / Enfermedades Laborales Previas
                </p>
                <p>
                  Acc: {evaluation.accidentesLaboralesPrevios} · Enf. Prof:{' '}
                  {evaluation.enfermedadesProfesionalesPrevias}
                </p>
              </div>
            </div>
          </div>

          {/* Section D: Factores de Riesgo */}
          <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
            <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
              D. Factores de Riesgo del Cargo Evaluado
            </div>
            <div className="p-3 text-[11px]">
              {allRiskEntries.length === 0 ? (
                <p className="text-slate-500">Sin factores de riesgo específicos marcados.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {allRiskEntries.map(([group, list]) => (
                    <div key={group}>
                      <strong className="uppercase text-[10px] text-[#00529b]">{group}:</strong>{' '}
                      <span>{list.join(', ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section E: Signos Vitales y Examen Físico */}
          <div className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden">
            <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
              E. Constantes Vitales, Antropometría y Examen Físico Regional
            </div>
            <div className="p-3 space-y-2.5 text-[11px]">
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-2 bg-slate-50 p-2 rounded-lg border border-slate-200 mono text-center">
                <div>
                  <span className="block text-[9px] text-slate-500">TA</span>
                  <strong>{evaluation.signosVitales.presionArterial}</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-500">FC</span>
                  <strong>{evaluation.signosVitales.frecuenciaCardiaca} lpm</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-500">FR</span>
                  <strong>{evaluation.signosVitales.frecuenciaRespiratoria} rpm</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-500">Temp</span>
                  <strong>{evaluation.signosVitales.temperatura} °C</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-500">SatO2</span>
                  <strong>{evaluation.signosVitales.saturacionO2}%</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-500">Peso/Talla</span>
                  <strong>
                    {evaluation.signosVitales.pesoKg}kg / {evaluation.signosVitales.tallaCm}cm
                  </strong>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-500">IMC</span>
                  <strong>{evaluation.signosVitales.imc}</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10px]">
                {PHYSICAL_REGIONS.map(reg => {
                  const entry = evaluation.examenFisico[reg.key]
                  return (
                    <div
                      key={reg.key}
                      className="px-2 py-1 rounded border border-slate-200 flex items-start justify-between gap-1"
                    >
                      <span className="truncate">
                        {reg.label}
                        {entry?.status === 'CP' && entry.finding ? `: ${entry.finding}` : ''}
                      </span>
                      <span
                        className={`mono font-extrabold px-1.5 rounded ${
                          entry?.status === 'CP'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {entry?.status ?? 'SP'}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Section F & G: Exámenes Complementarios y Diagnósticos CIE-10 */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                F. Resultados de Exámenes Complementarios
              </div>
              <div className="p-3 space-y-1.5 text-[11px]">
                {evaluation.resultadosExamenes.length === 0 ? (
                  <p className="text-slate-500">Sin exámenes complementarios registrados.</p>
                ) : (
                  evaluation.resultadosExamenes.map((ex, i) => {
                    const evalRes = evaluateExamResult(ex.examCode, ex.resultValue)
                    const level = ex.alertLevel ?? evalRes.alertLevel
                    return (
                      <div
                        key={`${ex.examCode}-${i}`}
                        className="border-b border-slate-100 last:border-b-0 pb-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold">
                            <span className="mono text-[10px] text-[#00529b] mr-1">
                              {ex.examCode}
                            </span>
                            {ex.examName}
                          </span>
                          <span className="mono text-[9px] font-extrabold">
                            [{ALERT_LEVEL_META[level].short}]
                          </span>
                        </div>
                        <p className="text-slate-700">{ex.resultValue}</p>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="print-keep-colors bg-[#00529b] text-white px-3 py-1 text-[10px] font-bold uppercase">
                G. Diagnósticos Médicos (CIE-10)
              </div>
              <div className="p-3 space-y-1.5 text-[11px]">
                {evaluation.diagnosticos.map((dx, i) => (
                  <div
                    key={`${dx.code}-${i}`}
                    className="border-b border-slate-100 last:border-b-0 pb-1"
                  >
                    <p className="font-bold">
                      <span className="mono text-[#00529b] mr-1.5">{dx.code}</span>
                      {dx.description}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Tipo: <strong>{dx.type}</strong> ·{' '}
                      {dx.relatedToWork
                        ? 'Relacionado con el trabajo'
                        : 'No relacionado con el trabajo'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section H: Aptitud, Recomendaciones y Firmas */}
          <div className="print-avoid-break rounded-xl border-2 border-slate-300 overflow-hidden">
            <div className="print-keep-colors bg-slate-100 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-800">
                H. Dictamen de Aptitud Médica y Recomendaciones
              </span>
              {!isPeriodic ? (
                <span
                  className="print-keep-colors text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                  style={{ background: apt.bgPrint, color: apt.color }}
                >
                  <CheckCircle2 className="w-3 h-3 inline mr-1" />
                  {apt.label}
                </span>
              ) : (
                <span className="print-keep-colors text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
                  HISTORIA CLÍNICA PERIÓDICA (NO EMITE CERTIFICADO DE APTITUD)
                </span>
              )}
            </div>
            <div className="p-3 space-y-1.5 text-[11px]">
              {!isPeriodic && (
                <p>
                  <strong>Limitaciones / Observaciones:</strong>{' '}
                  {liveEval.detalleLimitaciones || 'Sin restricciones específicas.'}
                </p>
              )}
              <p>
                <strong>Recomendaciones:</strong> {liveEval.recomendaciones}
              </p>
              {liveEval.eppRecomendado.length > 0 && (
                <p>
                  <strong>EPP Recomendado:</strong> {liveEval.eppRecomendado.join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Signatures */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 print:gap-2.5 pt-2 print:pt-1">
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
            <div className="rounded-xl border border-slate-200 p-3.5 text-center flex flex-col justify-between min-h-[155px]">
              <div className="flex-1 flex items-end justify-center pb-2">
                <span className="text-[10px] italic text-slate-400">
                  Firma del colaborador / Huella dactilar
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-400 mx-4">
                <p className="font-bold text-slate-900">
                  {collaborator.nombres} {collaborator.apellidos}
                </p>
                <p className="text-[10px] text-slate-600">
                  Consentimiento Informado Titular · CI: {collaborator.cedula}
                </p>
                <p className="text-[9px] text-slate-500">
                  Autorización y Acuerdo de Confidencialidad firmados
                </p>
              </div>
            </div>
          </div>

          <div className="print-avoid-break rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-start gap-2 text-[9px] text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#00a3a6] shrink-0 mt-0.5" />
            <p>
              <strong>DOCUMENTO MÉDICO CONFIDENCIAL (LOPDP / Acuerdo MSP 00025-2025):</strong> Esta
              Ficha de Evaluación Médica Ocupacional (FEMO) forma parte de la Historia Clínica
              reservada bajo custodia exclusiva del profesional médico. Al empleador únicamente se
              entrega el Certificado de Aptitud.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
