import type { ReactNode } from 'react'
import {
  APTITUDE_META,
  BRAND_NAME,
  calculateAge,
  EPP_OPTIONS,
  EVALUATION_TYPE_META,
  PHYSICAL_REGIONS,
  resolveRetiroEvaluacion,
} from '@/domain/catalogs'
import type {
  AppDatabase,
  AptitudeCertificate,
  Collaborator,
  Company,
  ExternalConsultationRecord,
  FemoEvaluation,
  ScannedSignedDocument,
  VaccinationRecord,
  VitalSigns,
} from '@/domain/types'
import { buildHcu083Grid } from '@/features/medical-records/catalogs/hcu083Catalog'
import {
  HCU002_ANTECEDENTES,
  HCU002_ORGANOS,
  HCU002_REGIONAL,
  HCU002_SISTEMICO,
} from '@/features/medical-records/catalogs/hcu002Catalog'
import {
  buildFemoEppChecklist,
  buildFemoRiskGroups,
  buildFullChecklist,
  buildLabOrderGroups,
  buildPhysioPlanGroups,
  countChecked,
  hasLabOrder,
  hasPhysioPlan,
  type FullChecklistGroup,
  type FullChecklistItem,
} from '@/features/medical-records/catalogs/fullFormChecklists'
import {
  collectCollaboratorCarryoverProfile,
  splitCollaboratorNames,
} from '@/features/medical-records/pdf/mspOfficialPdfTemplates'

/* ═══════════════════════════════════════════════════════════════════════════
   SHARED OFFICIAL ECUADOR MSP TABLE / GRID PRIMITIVES (matches PDF 1:1)
   ═══════════════════════════════════════════════════════════════════════════ */

function MspBanner({
  title,
  subtitle,
  hcNumber,
  folio,
  codeBadge,
}: {
  title: string
  subtitle: string
  hcNumber: string
  folio: string
  codeBadge: string
}) {
  return (
    <div className="print-keep-colors bg-[#273E97] text-white px-3 py-2 flex items-center justify-between gap-3 border border-slate-700 border-b-4 border-b-[#E06F1C]">
      <div className="min-w-0">
        <p className="text-[8.5px] font-bold uppercase tracking-widest text-orange-200">
          REPÚBLICA DEL ECUADOR · MINISTERIO DE SALUD PÚBLICA · CENTRO MÉDICO CERO (ENLA S.A.)
        </p>
        <h2 className="font-display text-sm sm:text-base font-extrabold leading-tight tracking-tight">
          {title}
        </h2>
        <p className="text-[9.5px] text-blue-100 leading-snug">{subtitle}</p>
      </div>
      <div className="bg-white text-slate-900 px-2.5 py-1.5 shrink-0 border border-slate-300 text-right min-w-[148px]">
        <p className="mono text-[10.5px] font-extrabold text-[#273E97]">HC N.° {hcNumber}</p>
        <p className="mono text-[9px] text-slate-700">Folio: {folio}</p>
        <p className="text-[8.5px] font-extrabold text-[#E06F1C] uppercase">{codeBadge}</p>
      </div>
    </div>
  )
}

function MspSectionBar({ title, rightHint }: { title: string; rightHint?: string }) {
  return (
    <div className="print-keep-colors bg-[#d6e3f2] border border-slate-600 px-2.5 py-1 flex items-center justify-between gap-2">
      <span className="text-[9.5px] font-extrabold uppercase tracking-wide text-[#003b73]">
        {title}
      </span>
      {rightHint && <span className="text-[8.5px] font-semibold text-slate-600">{rightHint}</span>}
    </div>
  )
}

function MspCheck({ label, checked }: { label: string; checked: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`print-keep-colors inline-flex items-center justify-center w-3.5 h-3.5 border border-slate-600 text-[9px] font-extrabold leading-none ${
          checked ? 'bg-[#00478a] text-white' : 'bg-white text-transparent'
        }`}
      >
        X
      </span>
      <span
        className={`text-[9.5px] ${checked ? 'font-extrabold text-[#003b73]' : 'font-medium text-slate-700'}`}
      >
        {label}
      </span>
    </span>
  )
}

function MspCell({
  label,
  value,
  colSpan,
  className = '',
  boldValue = false,
  bgClass = 'bg-white',
}: {
  label?: string
  value: ReactNode
  colSpan?: number
  className?: string
  boldValue?: boolean
  bgClass?: string
}) {
  return (
    <td
      colSpan={colSpan}
      className={`border border-slate-500 px-2 py-1 align-top ${bgClass} ${className}`}
    >
      {label && (
        <div className="text-[7.5px] font-extrabold uppercase tracking-tight text-slate-500 leading-none mb-0.5">
          {label}
        </div>
      )}
      <div
        className={`text-[10px] leading-snug text-slate-900 ${boldValue ? 'font-bold' : 'font-normal'}`}
      >
        {value}
      </div>
    </td>
  )
}

function MspBlockATable({
  collaborator,
  company,
  puesto,
  fecha,
  hojaHint,
}: {
  collaborator: Collaborator
  company: Company
  puesto?: string
  fecha: string
  hojaHint?: string
}) {
  const split = splitCollaboratorNames(collaborator.nombres, collaborator.apellidos)
  const age = calculateAge(collaborator.fechaNacimiento)
  return (
    <div className="print-avoid-break">
      <MspSectionBar
        title="A. DATOS DEL ESTABLECIMIENTO - EMPRESA Y USUARIO / PACIENTE"
        rightHint={hojaHint ?? `HC N.° ${collaborator.cedula}`}
      />
      <table className="w-full border-collapse table-fixed">
        <tbody>
          <tr>
            <MspCell
              label="INSTITUCIÓN DEL SISTEMA / EMPRESA"
              value={company.razonSocial}
              colSpan={3}
              boldValue
            />
            <MspCell label="RUC" value={<span className="mono">{company.ruc}</span>} colSpan={2} />
            <MspCell label="CIIU" value={<span className="mono">{company.ciiu}</span>} />
            <MspCell
              label="ESTABLECIMIENTO DE SALUD"
              value={`${BRAND_NAME} (${company.sucursalVeris})`}
              colSpan={3}
            />
            <MspCell
              label="N.° HISTORIA CLÍNICA"
              value={<span className="mono text-[#00478a]">{collaborator.cedula}</span>}
              colSpan={2}
              boldValue
            />
            <MspCell label="N.° ARCHIVO" value={<span className="mono">{collaborator.cedula.slice(-6)}</span>} />
          </tr>
          <tr>
            <MspCell label="PRIMER APELLIDO" value={split.primerApellido} colSpan={2} boldValue />
            <MspCell label="SEGUNDO APELLIDO" value={split.segundoApellido || '—'} colSpan={2} />
            <MspCell label="PRIMER NOMBRE" value={split.primerNombre} colSpan={2} boldValue />
            <MspCell label="SEGUNDO NOMBRE" value={split.segundoNombre || '—'} colSpan={2} />
            <MspCell label="SEXO" value={collaborator.sexo} boldValue />
            <MspCell label="EDAD" value={`${age} años`} />
            <MspCell label="G. SANGUÍNEO" value={collaborator.tipoSangre || '—'} colSpan={2} />
          </tr>
          <tr>
            <MspCell
              label="PUESTO DE TRABAJO (CIUO)"
              value={`${puesto || collaborator.puestoTrabajo} (${collaborator.ciuo || 'N/A'})`}
              colSpan={4}
            />
            <MspCell label="ÁREA / DEPARTAMENTO" value={collaborator.area} colSpan={2} />
            <MspCell label="FECHA INGRESO" value={<span className="mono">{collaborator.fechaIngresoEmpresa || '—'}</span>} colSpan={2} />
            <MspCell label="FECHA EVALUACIÓN" value={<span className="mono">{fecha}</span>} colSpan={2} />
            <MspCell
              label="ALERGIAS / GRUPO PRIORITARIO"
              value={`${collaborator.alergias || 'Ninguna'} · ${collaborator.grupoPrioritario || 'Ninguno'}`}
              colSpan={2}
            />
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function MspCollaboratorSignatureBox({
  headerTitle,
  collaboratorName,
  collaboratorCedula,
  verificationCode,
  signedScan,
}: {
  headerTitle: string
  collaboratorName: string
  collaboratorCedula: string
  verificationCode: string
  signedScan?: ScannedSignedDocument
}) {
  const manualPng = signedScan?.signatureSource === 'MANUAL_PAD' ? signedScan.dataUrl : undefined
  return (
    <div className="border border-slate-600 bg-white flex flex-col justify-between min-h-[185px] print:min-h-[125px]">
      <div className="print-keep-colors bg-[#d6e3f2] border-b border-slate-600 px-2.5 py-1 text-[9px] font-extrabold uppercase text-[#003b73]">
        {headerTitle}
      </div>
      <div className="p-3 flex-1 flex items-center justify-between gap-3">
        <div className="flex-1 flex flex-col items-center justify-end h-full">
          {manualPng ? (
            <img
              src={manualPng}
              alt="Firma manual del colaborador"
              className="max-h-20 max-w-[200px] object-contain mb-1"
            />
          ) : (
            <span className="text-[9.5px] italic text-slate-400 mb-3">
              Firma manuscrita o Firma Manual en pantalla
            </span>
          )}
          <div className="w-full border-t border-slate-500 pt-1 text-center">
            <p className="text-[10px] font-bold text-slate-900">{collaboratorName}</p>
            <p className="mono text-[9px] text-slate-600">
              CI / HC N.° {collaboratorCedula} · Cód: {verificationCode}
            </p>
          </div>
        </div>
        <div className="w-16 h-20 border border-slate-400 bg-slate-50/70 flex items-center justify-center shrink-0">
          <span className="text-[8px] font-bold uppercase text-slate-400">HUELLA</span>
        </div>
      </div>
    </div>
  )
}

function MspFooterBar({ leftCode, rightTitle }: { leftCode: string; rightTitle: string }) {
  return (
    <div className="border-t-2 border-slate-600 pt-1 flex items-center justify-between text-[9px] font-extrabold">
      <span className="text-[#00478a] mono">{leftCode}</span>
      <span className="text-slate-700 uppercase">{rightTitle}</span>
    </div>
  )
}

/* ── FORMULARIO COMPLETO: todas las opciones del formato con X en lo seleccionado ── */

function MspMiniCheck({ item }: { item: FullChecklistItem }) {
  return (
    <div
      className={`flex items-start gap-1 px-1 py-[1px] leading-tight ${item.checked ? 'print-keep-colors bg-amber-50' : ''}`}
    >
      <span
        className={`print-keep-colors mt-[1px] inline-flex items-center justify-center w-2.5 h-2.5 shrink-0 border border-slate-600 text-[7px] font-extrabold leading-none ${
          item.checked ? 'bg-[#00478a] text-white' : 'bg-white text-transparent'
        }`}
      >
        X
      </span>
      <span className={`text-[8.5px] ${item.checked ? 'font-extrabold text-[#003b73]' : 'text-slate-700'}`}>
        {item.label}
      </span>
    </div>
  )
}

/** Recuadros por grupo en una cuadrícula fija (factores de riesgo, EPP). */
function MspChecklistBoxes({ groups, cols = 3 }: { groups: FullChecklistGroup[]; cols?: 2 | 3 }) {
  return (
    <div
      className={`grid grid-cols-1 ${cols === 3 ? 'sm:grid-cols-3 print:grid-cols-3' : 'sm:grid-cols-2 print:grid-cols-2'} border-l border-t border-slate-500`}
    >
      {groups.map(g => (
        <div key={g.title} className="border-r border-b border-slate-500 bg-white">
          <div className="print-keep-colors bg-slate-100 border-b border-slate-400 px-1.5 py-0.5 flex items-center justify-between">
            <span className="text-[8px] font-extrabold uppercase text-[#003b73]">{g.title}</span>
            <span className="mono text-[8px] font-bold text-slate-500">
              {g.items.filter(i => i.checked).length}/{g.items.length}
            </span>
          </div>
          <div className="py-0.5">
            {g.items.map(it => (
              <MspMiniCheck key={it.label} item={it} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Grupos que fluyen en columnas (orden de laboratorio / plan de terapia física). */
function MspChecklistColumns({ groups, cols }: { groups: FullChecklistGroup[]; cols: 3 | 4 }) {
  return (
    <div
      className={`border border-slate-500 p-1.5 gap-x-2 ${cols === 4 ? 'columns-2 sm:columns-4 print:columns-4' : 'columns-1 sm:columns-3 print:columns-3'}`}
    >
      {groups.map(g => (
        <div key={g.title} className="break-inside-avoid-column mb-1.5">
          <div className="print-keep-colors bg-[#273E97] text-white px-1.5 py-0.5 text-[8px] font-extrabold uppercase flex justify-between gap-1">
            <span>{g.title}</span>
            <span className="mono">{g.items.filter(i => i.checked).length}</span>
          </div>
          {g.items.map(it => (
            <MspMiniCheck key={it.label} item={it} />
          ))}
        </div>
      ))}
    </div>
  )
}

function MspHcu002CheckRow({
  list,
  marked,
  cols,
}: {
  list: readonly { id: string; label: string }[]
  marked: string[] | undefined
  cols: string
}) {
  return (
    <div className={`grid ${cols} border-l border-slate-500`}>
      {list.map(it => {
        const on = marked?.includes(it.id) ?? false
        return (
          <div
            key={it.id}
            className={`border-r border-b border-slate-500 px-1 py-1 text-center ${on ? 'print-keep-colors bg-amber-100' : 'bg-slate-50'}`}
          >
            <p className="text-[7px] font-bold text-slate-600 truncate" title={it.label}>
              {it.id}. {it.label}
            </p>
            <p className="mono text-[9px] font-extrabold text-[#00478a]">{on ? '[X]' : '[ ]'}</p>
          </div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. FEMO 2025 (SNS-MSP / HCU-form.123 / 2025) — BLOQUES A–P
   ═══════════════════════════════════════════════════════════════════════════ */

export function MspFemo123GridSheet({
  evaluation,
  collaborator,
  company,
  db,
  doctorSignatureSlot,
}: {
  evaluation: FemoEvaluation
  collaborator: Collaborator
  company: Company
  db: AppDatabase
  doctorSignatureSlot: ReactNode
}) {
  const profile = collectCollaboratorCarryoverProfile(collaborator, db)
  const evalMeta = EVALUATION_TYPE_META[evaluation.evaluationType]
  const apt = APTITUDE_META[evaluation.aptitud]
  const isPeriodic = evaluation.evaluationType === 'PERIODICO'
  const mergedExams =
    evaluation.resultadosExamenes.length > 0 ? evaluation.resultadosExamenes : profile.latestExams
  const sv = evaluation.signosVitales

  let specificDetail = evaluation.actividadesPuesto
  if (evaluation.evaluationType === 'INGRESO' && evaluation.empleosAnteriores) {
    specificDetail = `Empleos anteriores: ${evaluation.empleosAnteriores} · ${specificDetail}`
  } else if (evaluation.evaluationType === 'REINTEGRO') {
    specificDetail = `Reingreso: ${evaluation.fechaReingreso || evaluation.evaluationDate} · Ausencia: ${evaluation.motivoAusencia || 'N/A'} (${evaluation.diasAusencia ?? 0} días · Resp. IESS: ${evaluation.certificadoRespaldoIess || 'N/A'}) · Adaptación: ${evaluation.requiereAdaptacionPuesto || 'Ninguna'}`
  } else if (evaluation.evaluationType === 'RETIRO') {
    specificDetail = `Último día laboral: ${evaluation.fechaUltimoDiaLaboral || collaborator.fechaSalidaEmpresa || evaluation.evaluationDate} · Accidentes en relación laboral: ${evaluation.accidentesDuranteRelacion || 'Ninguno'} · Declaración: ${evaluation.declaracionSaludEgreso || 'Informado.'}`
  } else if (evaluation.evaluationType === 'PERIODICO' && evaluation.seguimientoCambios) {
    specificDetail = `Seguimiento periódico: ${evaluation.seguimientoCambios}`
  }

  return (
    <div className="space-y-2.5 text-slate-900 bg-white">
      <MspBanner
        title="FORMULARIO DE EVALUACIÓN MÉDICA OCUPACIONAL (FEMO)"
        subtitle={`Acuerdo Ministerial MSP Nro. 00025-2025 · Tipo: ${evalMeta.short.toUpperCase()}`}
        hcNumber={collaborator.cedula}
        folio={evaluation.folio}
        codeBadge="SNS-MSP/HCU-form.123/2025"
      />

      <MspBlockATable
        collaborator={collaborator}
        company={company}
        puesto={evaluation.puestoEvaluado}
        fecha={evaluation.evaluationDate}
        hojaHint="HOJA 1–2 · FEMO OFICIAL"
      />

      {/* B. MOTIVO Y TIPO */}
      <div className="print-avoid-break">
        <MspSectionBar title="B. MOTIVO DE CONSULTA Y TIPO DE EVALUACIÓN OCUPACIONAL" />
        <div className="print-keep-colors bg-slate-50 border-x border-b border-slate-500 px-2.5 py-1.5 flex flex-wrap items-center gap-5">
          <MspCheck label="INGRESO / INICIO" checked={evaluation.evaluationType === 'INGRESO'} />
          <MspCheck label="PERIÓDICA" checked={evaluation.evaluationType === 'PERIODICO'} />
          <MspCheck label="REINTEGRO" checked={evaluation.evaluationType === 'REINTEGRO'} />
          <MspCheck label="RETIRO" checked={evaluation.evaluationType === 'RETIRO'} />
        </div>
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell label="MOTIVO DE CONSULTA" value={evaluation.motivoConsulta} colSpan={4} />
              <MspCell
                label="DESCRIPCIÓN DEL PUESTO / DETALLE ESPECÍFICO AM 00025-2025"
                value={specificDetail}
                colSpan={8}
              />
            </tr>
          </tbody>
        </table>
      </div>

      {/* C & D. ANTECEDENTES Y ENFERMEDAD ACTUAL */}
      <div className="print-avoid-break">
        <MspSectionBar title="C. ANTECEDENTES PERSONALES, HÁBITOS Y FAMILIARES · D. ENFERMEDAD ACTUAL" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell label="ANTECEDENTES CLÍNICOS" value={evaluation.antecedentesClinicos} colSpan={4} />
              <MspCell label="ANTECEDENTES QUIRÚRGICOS" value={evaluation.antecedentesQuirurgicos} colSpan={4} />
              <MspCell label="ANTECEDENTES FAMILIARES" value={evaluation.antecedentesFamiliares} colSpan={4} />
            </tr>
            <tr>
              <MspCell
                label="HÁBITOS TÓXICOS"
                value={`Tabaco: ${evaluation.habitosToxicos.tabaco} · Alcohol: ${evaluation.habitosToxicos.alcohol} · Otras: ${evaluation.habitosToxicos.otrasDrogas}`}
                colSpan={4}
              />
              <MspCell
                label="ACTIVIDAD FÍSICA / MEDICACIÓN"
                value={`${evaluation.actividadFisica} · Med: ${evaluation.medicacionHabitual}`}
                colSpan={4}
              />
              <MspCell label="D. ENFERMEDAD O PROBLEMA ACTUAL" value={evaluation.enfermedadActual} colSpan={4} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* E. CONSTANTES VITALES */}
      <div className="print-avoid-break">
        <MspSectionBar title="E. CONSTANTES VITALES Y ANTROPOMETRÍA" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell label="P.A. (mmHg)" value={<span className="mono">{sv.presionArterial}</span>} boldValue />
              <MspCell label="TEMP (°C)" value={<span className="mono">{sv.temperatura}</span>} />
              <MspCell label="FC (lpm)" value={<span className="mono">{sv.frecuenciaCardiaca}</span>} />
              <MspCell label="FR (rpm)" value={<span className="mono">{sv.frecuenciaRespiratoria}</span>} />
              <MspCell label="SAT O2 (%)" value={<span className="mono">{sv.saturacionO2}%</span>} />
              <MspCell label="PESO (kg)" value={<span className="mono">{sv.pesoKg}</span>} />
              <MspCell label="TALLA (cm)" value={<span className="mono">{sv.tallaCm}</span>} />
              <MspCell label="IMC" value={<span className="mono">{sv.imc}</span>} boldValue />
              <MspCell label="PER. ABD (cm)" value={<span className="mono">{sv.perimetroAbdominal ?? '—'}</span>} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* F. EXAMEN FISICO REGIONAL */}
      <div className="print-avoid-break">
        <MspSectionBar title="F. EXAMEN FÍSICO REGIONAL Y SISTÉMICO" rightHint="SP = Sin Patología · CP = Con Patología" />
        <div className="grid grid-cols-2 sm:grid-cols-3 border-l border-t border-slate-500">
          {PHYSICAL_REGIONS.map(reg => {
            const entry = evaluation.examenFisico[reg.key]
            const isCp = entry?.status === 'CP'
            return (
              <div
                key={reg.key}
                className={`border-r border-b border-slate-500 px-2 py-1 ${isCp ? 'print-keep-colors bg-amber-50' : 'bg-white'}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[7.5px] font-extrabold uppercase text-slate-600">{reg.label}</span>
                  <span
                    className={`mono text-[8px] font-extrabold px-1 rounded ${
                      isCp ? 'bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {entry?.status ?? 'SP'}
                  </span>
                </div>
                <p className={`text-[9.5px] leading-tight mt-0.5 ${isCp ? 'text-red-800 font-semibold' : 'text-slate-700'}`}>
                  {entry?.finding || 'Sin patología aparente.'}
                </p>
              </div>
            )
          })}
        </div>
      </div>

      {/* G, H, I. FACTORES DE RIESGO Y ANTECEDENTES LABORALES */}
      <div className="print-avoid-break">
        <MspSectionBar
          title="G. FACTORES DE RIESGO DEL PUESTO DE TRABAJO ACTUAL"
          rightHint={`Marcar con X la exposición · ${countChecked(buildFemoRiskGroups(evaluation.factoresRiesgo))} marcado(s)`}
        />
        <MspChecklistBoxes groups={buildFemoRiskGroups(evaluation.factoresRiesgo)} />
      </div>
      <div className="print-avoid-break">
        <MspSectionBar title="H. ACCIDENTES / ENFERMEDADES OCUPACIONALES · I. EXTRALABORALES" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell
                label="H. INCIDENTES / ACCIDENTES LABORALES Y ENF. PROFESIONALES"
                value={`${profile.accidentsSummary} · Enf. Prof.: ${evaluation.enfermedadesProfesionalesPrevias || 'Ninguna'}`}
                colSpan={4}
              />
              <MspCell label="I. ACTIVIDADES EXTRA LABORALES" value={evaluation.actividadFisica} colSpan={2} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* J. RESULTADOS DE EXAMENES */}
      <div className="print-avoid-break">
        <MspSectionBar
          title="J. RESULTADOS DE EXÁMENES GENERALES Y ESPECÍFICOS REALIZADOS"
          rightHint={`${mergedExams.length} resultado(s) arrastrados`}
        />
        <table className="w-full border-collapse">
          <thead>
            <tr className="print-keep-colors bg-slate-100 text-[8.5px] font-extrabold uppercase text-slate-700">
              <th className="border border-slate-500 px-2 py-1 text-left w-20">Fecha</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Examen / Prueba</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Resultado</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Referencia</th>
              <th className="border border-slate-500 px-2 py-1 text-center w-24">Estado</th>
            </tr>
          </thead>
          <tbody>
            {mergedExams.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-500 px-2 py-1.5 text-[10px] text-slate-500">
                  Sin exámenes de laboratorio o gabinete registrados a la fecha.
                </td>
              </tr>
            ) : (
              mergedExams.map((ex, idx) => {
                const isAlt =
                  ex.interpretation === 'ALTERADO' ||
                  ex.alertLevel === 'ALTO' ||
                  ex.alertLevel === 'BAJO'
                return (
                  <tr key={`${ex.examCode}-${idx}`} className="text-[9.5px]">
                    <td className="border border-slate-500 px-2 py-1 mono">{ex.date}</td>
                    <td className="border border-slate-500 px-2 py-1 font-bold">
                      {ex.examCode} · {ex.examName}
                    </td>
                    <td className={`border border-slate-500 px-2 py-1 mono ${isAlt ? 'text-red-700 font-bold' : ''}`}>
                      {ex.resultValue}
                    </td>
                    <td className="border border-slate-500 px-2 py-1 text-slate-600">{ex.referenceRange}</td>
                    <td
                      className={`print-keep-colors border border-slate-500 px-2 py-1 text-center font-extrabold ${
                        isAlt ? 'bg-amber-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {ex.alertLevel && ex.alertLevel !== 'PENDIENTE' ? ex.alertLevel : ex.interpretation}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* K. DIAGNOSTICOS CIE-10 */}
      <div className="print-avoid-break">
        <MspSectionBar title="K. DIAGNÓSTICO (CIE-10 · CONFIDENCIALIDAD MÉDICA LOPDP)" rightHint="PRE / DEF" />
        <table className="w-full border-collapse">
          <tbody>
            {evaluation.diagnosticos.length === 0 ? (
              <tr>
                <td className="border border-slate-500 px-2 py-1 text-[10px]">
                  <strong className="mono text-[#00478a]">Z00.0</strong> · Examen médico general ocupacional [DEF]
                </td>
              </tr>
            ) : (
              evaluation.diagnosticos.map((d, i) => (
                <tr key={`${d.code}-${i}`} className="text-[10px]">
                  <td className="border border-slate-500 px-2 py-1 mono font-bold text-[#00478a] w-20">{d.code}</td>
                  <td className="border border-slate-500 px-2 py-1">{d.description}</td>
                  <td className="border border-slate-500 px-2 py-1 text-center font-bold w-16">
                    {d.type === 'DEFINITIVO' ? 'DEF' : 'PRE'}
                  </td>
                  <td className="border border-slate-500 px-2 py-1 text-center w-28">
                    {d.relatedToWork ? 'Rel. Trabajo: SÍ' : 'Rel. Trabajo: NO'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* L, M, N. APTITUD Y RECOMENDACIONES */}
      <div className="print-avoid-break">
        <MspSectionBar
          title="L. APTITUD MÉDICA PARA EL TRABAJO · M. RECOMENDACIONES Y EPP · N. RETIRO"
          rightHint={isPeriodic ? 'Evaluación Periódica (Solo Historia Clínica)' : apt.label}
        />
        <div className="print-keep-colors bg-slate-50 border-x border-b border-slate-500 px-2.5 py-1.5 flex flex-wrap items-center gap-5">
          <MspCheck label="APTO" checked={!isPeriodic && evaluation.aptitud === 'APTO'} />
          <MspCheck label="APTO EN OBSERVACIÓN" checked={!isPeriodic && evaluation.aptitud === 'APTO_OBSERVACION'} />
          <MspCheck label="APTO CON LIMITACIONES" checked={!isPeriodic && evaluation.aptitud === 'APTO_LIMITACIONES'} />
          <MspCheck label="NO APTO" checked={!isPeriodic && evaluation.aptitud === 'NO_APTO'} />
        </div>
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell
                label={isPeriodic ? 'NOTA DE VIGILANCIA PERIÓDICA' : 'OBSERVACIONES / LIMITACIONES'}
                value={
                  isPeriodic
                    ? 'Evaluación periódica de vigilancia ocupacional: se registra únicamente en Historia Clínica (no emite Certificado de Aptitud).'
                    : evaluation.detalleLimitaciones || `${apt.label}. Sin restricciones adicionales.`
                }
                colSpan={6}
              />
              <MspCell
                label="M. RECOMENDACIONES / CONTROL"
                value={`${evaluation.recomendaciones} · Control cada ${evaluation.periodicidadControlMeses} meses`}
                colSpan={6}
              />
            </tr>
          </tbody>
        </table>
        {(() => {
          const epp = buildFemoEppChecklist(evaluation)
          const half = Math.ceil(epp.length / 2)
          return (
            <MspChecklistBoxes
              cols={2}
              groups={[
                { title: 'EPP RECOMENDADO', items: epp.slice(0, half) },
                { title: 'EPP RECOMENDADO (CONT.)', items: epp.slice(half) },
              ]}
            />
          )
        })()}
      </div>

      {/* O & P. FIRMAS */}
      <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 pt-1">
        <div className="border border-slate-600">
          <div className="print-keep-colors bg-[#d6e3f2] border-b border-slate-600 px-2.5 py-1 text-[9px] font-extrabold uppercase text-[#003b73]">
            O. DATOS DEL PROFESIONAL DE SALUD (FIRMA ELECTRÓNICA / MANUAL)
          </div>
          <div className="p-1">{doctorSignatureSlot}</div>
        </div>
        <MspCollaboratorSignatureBox
          headerTitle="P. FIRMA O HUELLA DEL TRABAJADOR"
          collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
          collaboratorCedula={collaborator.cedula}
          verificationCode={evaluation.folio}
          signedScan={evaluation.signedScan}
        />
      </div>

      <MspFooterBar
        leftCode="SNS-MSP / HCU-form.123 / 2025"
        rightTitle="FORMULARIO DE EVALUACIÓN MÉDICA OCUPACIONAL (FEMO)"
      />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. CERTIFICADO OCUPACIONAL (SNS-MSP / Form.HCU081 / 2025) — BLOQUES A–G
   ═══════════════════════════════════════════════════════════════════════════ */

export function MspCertHcu081GridSheet({
  certificate,
  collaborator,
  company,
  doctorSignatureSlot,
}: {
  certificate: AptitudeCertificate
  collaborator: Collaborator
  company: Company
  doctorSignatureSlot: ReactNode
}) {
  const certKind = certificate.certificateKind ?? 'APTITUD'
  const isDescanso = certKind === 'DESCANSO_MEDICO'
  const isAtencion = certKind === 'ATENCION'
  const evalMeta = EVALUATION_TYPE_META[certificate.evaluationType]
  const apt = APTITUDE_META[certificate.aptitud]

  const bannerTitle = isDescanso
    ? 'CERTIFICADO MÉDICO DE DESCANSO / REPOSO (CMD-MSP)'
    : isAtencion
      ? 'CERTIFICADO MÉDICO DE ATENCIÓN (CMA-MSP)'
      : 'CERTIFICADO DE EVALUACIÓN MÉDICA OCUPACIONAL'

  return (
    <div className="space-y-2.5 text-slate-900 bg-white">
      <MspBanner
        title={bannerTitle}
        subtitle={
          isDescanso
            ? `${BRAND_NAME} · Prescripción de Reposo Médico · Válido para RRHH / IESS`
            : isAtencion
              ? `${BRAND_NAME} · Constancia de Asistencia a Consulta Externa (${certificate.medicoEspecialidad})`
              : `${BRAND_NAME} · Acuerdo Ministerial MSP Nro. 00025-2025 · Anexo Certificado de Aptitud`
        }
        hcNumber={certificate.collaboratorCedula}
        folio={certificate.folio}
        codeBadge={
          isDescanso ? 'CMD-MSP / REPOSO' : isAtencion ? 'CMA-MSP / ATENCIÓN' : 'SNS-MSP / Form.HCU081 / 2025'
        }
      />

      <MspBlockATable
        collaborator={collaborator}
        company={company}
        puesto={certificate.puestoTrabajo}
        fecha={certificate.issueDate}
        hojaHint={`CÓD. VERIFICACIÓN: ${certificate.verificationCode}`}
      />

      {/* B. DATOS GENERALES / EVALUACION */}
      <div className="print-avoid-break">
        <MspSectionBar title="B. DATOS GENERALES DE LA EVALUACIÓN" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell label="FECHA DE EMISIÓN" value={<span className="mono">{certificate.issueDate}</span>} colSpan={2} boldValue />
              <MspCell label="VIGENTE HASTA" value={<span className="mono">{certificate.validUntil}</span>} colSpan={2} boldValue />
              <MspCell label="CIUDAD / SEDE" value={`${company.ciudad} · ${certificate.sucursal}`} colSpan={4} />
              <MspCell label="ORIGEN / REFERENCIA" value={certificate.originLabel ?? evalMeta.label} colSpan={4} />
            </tr>
          </tbody>
        </table>
        <div className="print-keep-colors bg-slate-50 border-x border-b border-slate-500 px-2.5 py-1.5 flex flex-wrap items-center gap-5">
          <span className="text-[9px] font-extrabold uppercase text-[#003b73]">EVALUACIÓN:</span>
          {isDescanso || isAtencion ? (
            <>
              <MspCheck label="DESCANSO MÉDICO" checked={isDescanso} />
              <MspCheck label="ATENCIÓN MÉDICA AMBULATORIA" checked={isAtencion} />
            </>
          ) : (
            <>
              <MspCheck label="INGRESO" checked={certificate.evaluationType === 'INGRESO'} />
              <MspCheck label="PERIÓDICO" checked={certificate.evaluationType === 'PERIODICO'} />
              <MspCheck label="REINTEGRO" checked={certificate.evaluationType === 'REINTEGRO'} />
              <MspCheck label="RETIRO" checked={certificate.evaluationType === 'RETIRO'} />
            </>
          )}
        </div>
      </div>

      {/* C. CERTIFICACION / APTITUD */}
      <div className="print-avoid-break">
        <MspSectionBar
          title={
            isDescanso
              ? 'C. PRESCRIPCIÓN DE DESCANSO MÉDICO / REPOSO'
              : isAtencion
                ? 'C. CONSTANCIA DE ATENCIÓN MÉDICA'
                : 'C. APTITUD MÉDICA PARA EL TRABAJO'
          }
        />
        <div className="border-x border-b border-slate-500 p-2.5 text-[10.5px] leading-relaxed bg-white">
          {isDescanso ? (
            <p>
              Con este documento certifico que el(la) colaborador(a){' '}
              <strong>{certificate.collaboratorFullName}</strong>, portador(a) de la cédula de
              ciudadanía N.° <strong className="mono">{certificate.collaboratorCedula}</strong>, fue
              evaluado(a) médicamente y requiere{' '}
              <strong>
                {certificate.diasReposo ?? 1} día(s) de REPOSO {certificate.tipoReposo ?? 'ABSOLUTO'}
              </strong>
              , comprendidos desde el{' '}
              <strong className="mono">{certificate.reposoDesde ?? certificate.issueDate}</strong>{' '}
              hasta el{' '}
              <strong className="mono">{certificate.reposoHasta ?? certificate.validUntil}</strong>.
            </p>
          ) : isAtencion ? (
            <p>
              Con este documento certifico que el(la) colaborador(a){' '}
              <strong>{certificate.collaboratorFullName}</strong>, portador(a) de la cédula de
              ciudadanía N.° <strong className="mono">{certificate.collaboratorCedula}</strong>,
              asistió a consulta médica en el servicio de{' '}
              <strong>{certificate.medicoEspecialidad}</strong> el día{' '}
              <strong className="mono">{certificate.issueDate}</strong>
              {certificate.horaAtencion ? ` a las ${certificate.horaAtencion}` : ''}.
            </p>
          ) : (
            <p>
              Con este documento certifico que el trabajador se ha sometido a la evaluación médica
              requerida para (<strong>{evalMeta.short.toUpperCase()}</strong>) y se ha determinado
              su aptitud médica laboral para el cargo de <strong>{certificate.puestoTrabajo}</strong>
              . La presente certificación se expide con base en el Formulario de Evaluación Médica
              Ocupacional (FEMO), el cual tiene carácter de confidencial.
            </p>
          )}
        </div>

        {!isDescanso && !isAtencion ? (
          <>
            <div className="print-keep-colors bg-emerald-50/70 border-x border-b border-slate-500 px-3 py-2 flex flex-wrap items-center gap-6">
              <MspCheck label="APTO" checked={certificate.aptitud === 'APTO'} />
              <MspCheck label="APTO EN OBSERVACIÓN" checked={certificate.aptitud === 'APTO_OBSERVACION'} />
              <MspCheck label="APTO CON LIMITACIONES" checked={certificate.aptitud === 'APTO_LIMITACIONES'} />
              <MspCheck label="NO APTO" checked={certificate.aptitud === 'NO_APTO'} />
            </div>
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <MspCell
                    label="DETALLE DE OBSERVACIONES / LIMITACIONES LABORALES"
                    value={certificate.detalleLimitaciones || `${apt.label}. Sin restricciones específicas.`}
                  />
                </tr>
              </tbody>
            </table>
          </>
        ) : (
          isDescanso &&
          certificate.diagnosticoCertificado && (
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <MspCell
                    label="DIAGNÓSTICO CIE-10 (AUTORIZADO PARA DESCANSO MÉDICO / IESS)"
                    value={<span className="font-bold text-[#00478a]">{certificate.diagnosticoCertificado}</span>}
                  />
                </tr>
              </tbody>
            </table>
          )
        )}
      </div>

      {/* D. RETIRO */}
      {!isDescanso && !isAtencion && (
        <div className="print-avoid-break">
          <MspSectionBar title="D. EVALUACIÓN MÉDICA DE RETIRO" />
          {(() => {
            const r = resolveRetiroEvaluacion(certificate.evaluationType, certificate.retiroEvaluacion)
            const rows: { label: string; opts: [string, boolean][] }[] = [
              {
                label: 'El usuario se realizó la evaluación médica de retiro',
                opts: [
                  ['SÍ', r.realizada === 'SI'],
                  ['NO', r.realizada === 'NO'],
                  ['NO APLICA', r.realizada === 'NO_APLICA'],
                ],
              },
              {
                label: 'Condición del diagnóstico',
                opts: [
                  ['PRESUNTIVA', r.condicionDiagnostico === 'PRESUNTIVA'],
                  ['DEFINITIVA', r.condicionDiagnostico === 'DEFINITIVA'],
                  ['NO APLICA', r.condicionDiagnostico === 'NO_APLICA'],
                ],
              },
              {
                label: 'La condición de salud está relacionada con el trabajo',
                opts: [
                  ['SÍ', r.relacionadaTrabajo === 'SI'],
                  ['NO', r.relacionadaTrabajo === 'NO'],
                  ['NO APLICA', r.relacionadaTrabajo === 'NO_APLICA'],
                ],
              },
            ]
            return (
              <div className="border-x border-b border-slate-500 bg-white">
                {rows.map((row, i) => (
                  <div
                    key={row.label}
                    className={`px-2.5 py-1 flex items-center justify-between gap-4 ${i > 0 ? 'border-t border-slate-300' : ''}`}
                  >
                    <span className="text-[10px]">{row.label}</span>
                    <span className="flex items-center gap-4">
                      {row.opts.map(([lbl, on]) => (
                        <MspCheck key={lbl} label={lbl} checked={on} />
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      )}

      {/* E. RECOMENDACIONES Y EPP */}
      <div className="print-avoid-break">
        <MspSectionBar title="E. RECOMENDACIONES / OBSERVACIONES Y EQUIPOS DE PROTECCIÓN PERSONAL (EPP)" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell
                label="RECOMENDACIONES PARA LA EMPRESA Y EL TRABAJADOR"
                value={certificate.recomendacionesEmpresa}
              />
            </tr>
          </tbody>
        </table>
        {(() => {
          const epp = buildFullChecklist(EPP_OPTIONS, certificate.eppRecomendado)
          const half = Math.ceil(epp.length / 2)
          return (
            <MspChecklistBoxes
              cols={2}
              groups={[
                { title: 'EPP RECOMENDADO', items: epp.slice(0, half) },
                { title: 'EPP RECOMENDADO (CONT.)', items: epp.slice(half) },
              ]}
            />
          )
        })()}
      </div>

      <div className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-[9px] text-slate-600">
        <strong>CONFIDENCIALIDAD MÉDICA (LOPDP y AM 00025-2025):</strong> Este certificado omite
        diagnósticos clínicos sensibles (CIE-10) salvo expresa autorización legal para trámite de
        reposo IESS. La historia clínica completa permanece bajo custodia médica exclusiva.
      </div>

      {/* F & G. FIRMAS */}
      <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 pt-1">
        <div className="border border-slate-600">
          <div className="print-keep-colors bg-[#d6e3f2] border-b border-slate-600 px-2.5 py-1 text-[9px] font-extrabold uppercase text-[#003b73]">
            F. DATOS DEL PROFESIONAL DE SALUD (FIRMA ELECTRÓNICA / MANUAL)
          </div>
          <div className="p-1">{doctorSignatureSlot}</div>
        </div>
        <MspCollaboratorSignatureBox
          headerTitle="G. FIRMA DEL USUARIO / RECIBÍ CONFORME"
          collaboratorName={certificate.collaboratorFullName}
          collaboratorCedula={certificate.collaboratorCedula}
          verificationCode={certificate.verificationCode}
          signedScan={certificate.signedScan}
        />
      </div>

      <MspFooterBar
        leftCode={isDescanso ? 'CMD-MSP / SALUD123' : isAtencion ? 'CMA-MSP / SALUD123' : 'SNS-MSP / Form.HCU081 / 2025'}
        rightTitle="CERTIFICADO DE EVALUACIÓN MÉDICA OCUPACIONAL"
      />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. CONSULTA EXTERNA (SNS-MSP / HCU-form.002 / 2021) — BLOQUES A–K
   ═══════════════════════════════════════════════════════════════════════════ */


/** Hoja anexa impresa en página nueva (orden de laboratorio / plan de terapia física). */
function MspOrderAnnexSheet({
  title,
  subtitle,
  badge,
  folio,
  consultation,
  collaborator,
  company,
  info,
  note,
  children,
}: {
  title: string
  subtitle: string
  badge: string
  folio: string
  consultation: ExternalConsultationRecord
  collaborator: Collaborator
  company: Company
  info: [string, string][]
  note?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-2 pt-6 print:pt-0 print:break-before-page">
      <MspBanner
        title={title}
        subtitle={subtitle}
        hcNumber={collaborator.cedula}
        folio={folio}
        codeBadge={badge}
      />
      <table className="w-full border-collapse table-fixed">
        <tbody>
          <tr>
            <MspCell label="PACIENTE" value={`${collaborator.apellidos} ${collaborator.nombres}`} boldValue colSpan={3} />
            <MspCell label="CÉDULA / HC" value={collaborator.cedula} colSpan={2} />
            <MspCell label="SEXO" value={collaborator.sexo} />
            <MspCell label="EMPRESA" value={company.razonSocial} colSpan={3} />
            <MspCell label="FECHA" value={consultation.date} colSpan={2} />
          </tr>
          <tr>
            {info.map(([label, value], i) => (
              <MspCell key={label} label={label} value={value} colSpan={i === info.length - 1 ? 11 - (info.length - 1) * 2 : 2} />
            ))}
          </tr>
        </tbody>
      </table>
      {children}
      {note && (
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell value={note} />
            </tr>
          </tbody>
        </table>
      )}
      <table className="w-full border-collapse table-fixed">
        <tbody>
          <tr>
            <MspCell
              label="PROFESIONAL SOLICITANTE"
              value={`${consultation.medicoNombre} · Reg. MSP ${consultation.medicoMsp}`}
              boldValue
              colSpan={3}
            />
            <MspCell label="FIRMA Y SELLO" value="Firmado electrónicamente en el formulario HCU-002 (hoja 2)." colSpan={2} />
          </tr>
        </tbody>
      </table>
      <MspFooterBar leftCode="CENTRO MÉDICO CERO · ANEXO HCU-002" rightTitle={title} />
    </div>
  )
}

export function MspHcu002GridSheet({
  consultation,
  collaborator,
  company,
  db,
  doctorSignatureSlot,
}: {
  consultation: ExternalConsultationRecord
  collaborator: Collaborator
  company: Company
  db: AppDatabase
  doctorSignatureSlot: ReactNode
}) {
  const profile = collectCollaboratorCarryoverProfile(collaborator, db)
  const sv: VitalSigns = consultation.signosVitales
  const antPerText = `${profile.antecedentesPersonales} · Quirúrgicos: ${profile.antecedentesQuirurgicos} · Alergias: ${collaborator.alergias || 'Ninguna'}`
  const antFamText = profile.antecedentesFamiliares
  const reqExamNames = (consultation.requestedExamIds ?? [])
    .map(id => db.examCatalog.find(ex => ex.id === id)?.name)
    .filter(Boolean)
    .join(', ')

  return (
    <div className="space-y-2.5 text-slate-900 bg-white">
      <MspBanner
        title="FORMULARIO DE CONSULTA EXTERNA · ANAMNESIS, EXAMEN FÍSICO Y PRESCRIPCIONES"
        subtitle={`Historia Clínica Única (HCU) · Especialidad: ${consultation.especialidad}`}
        hcNumber={collaborator.cedula}
        folio={consultation.folio}
        codeBadge="SNS-MSP / HCU-form.002 / 2021"
      />

      <MspBlockATable
        collaborator={collaborator}
        company={company}
        fecha={consultation.date}
        hojaHint="HOJAS 1–2 · BLOQUES A–K"
      />

      {/* B. MOTIVO DE CONSULTA */}
      <div className="print-avoid-break">
        <MspSectionBar title="B. MOTIVO DE CONSULTA" rightHint={consultation.especialidad} />
        <div className="print-keep-colors bg-slate-50 border-x border-b border-slate-500 px-2.5 py-1.5 flex flex-wrap items-center gap-6">
          <MspCheck label="PRIMERA" checked={consultation.tipoConsulta !== 'SUBSECUENTE'} />
          <MspCheck label="SUBSECUENTE" checked={consultation.tipoConsulta === 'SUBSECUENTE'} />
          <span className="text-[9.5px] font-bold text-[#003b73]">
            Tipo: {consultation.tipoAtencion === 'ESPECIALIDAD' ? `Especialidad (${consultation.especialidad})` : 'Consulta General'}
          </span>
        </div>
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell value={consultation.motivoConsulta} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* C & D. ANTECEDENTES PATOLOGICOS PERSONALES Y FAMILIARES (Arrastrados!) */}
      <div className="print-avoid-break">
        <MspSectionBar
          title="C. ANTECEDENTES PATOLÓGICOS PERSONALES"
          rightHint="Arrastrados automáticamente del expediente"
        />
        <MspHcu002CheckRow
          list={HCU002_ANTECEDENTES}
          marked={
            consultation.hcu002?.antecedentesPersonales ??
            HCU002_ANTECEDENTES.filter(a =>
              new RegExp(a.label.replace(/[.]/g, '').slice(0, 6), 'i').test(antPerText),
            ).map(a => a.id)
          }
          cols="grid-cols-5 sm:grid-cols-10 print:grid-cols-10"
        />
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell value={consultation.hcu002?.antecedentesPersonalesDesc || antPerText} />
            </tr>
          </tbody>
        </table>

        <MspSectionBar title="D. ANTECEDENTES PATOLÓGICOS FAMILIARES" />
        <MspHcu002CheckRow
          list={HCU002_ANTECEDENTES}
          marked={
            consultation.hcu002?.antecedentesFamiliares ??
            HCU002_ANTECEDENTES.filter(a =>
              new RegExp(a.label.replace(/[.]/g, '').slice(0, 6), 'i').test(antFamText),
            ).map(a => a.id)
          }
          cols="grid-cols-5 sm:grid-cols-10 print:grid-cols-10"
        />
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell value={consultation.hcu002?.antecedentesFamiliaresDesc || antFamText} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* E. ENFERMEDAD ACTUAL */}
      <div className="print-avoid-break">
        <MspSectionBar
          title="E. ENFERMEDAD O PROBLEMA ACTUAL"
          rightHint="CRONOLOGÍA · LOCALIZACIÓN · CARACTERÍSTICAS · INTENSIDAD"
        />
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell value={consultation.enfermedadActual} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* F. CONSTANTES VITALES (13 columnas exactas del HCU-form.002/2021) */}
      <div className="print-avoid-break overflow-x-auto">
        <MspSectionBar title="F. CONSTANTES VITALES Y ANTROPOMETRÍA" />
        <table className="w-full border-collapse min-w-[640px]">
          <tbody>
            <tr>
              <MspCell label="FECHA" value={<span className="mono">{consultation.date}</span>} />
              <MspCell label="HORA" value={<span className="mono">{consultation.horaAtencion || '--'}</span>} />
              <MspCell label="TEMP °C" value={<span className="mono">{sv.temperatura}</span>} />
              <MspCell label="P.A. mmHg" value={<span className="mono">{sv.presionArterial}</span>} boldValue />
              <MspCell label="PULSO" value={<span className="mono">{sv.frecuenciaCardiaca}</span>} />
              <MspCell label="F.R." value={<span className="mono">{sv.frecuenciaRespiratoria}</span>} />
              <MspCell label="PESO kg" value={<span className="mono">{sv.pesoKg}</span>} />
              <MspCell label="TALLA cm" value={<span className="mono">{sv.tallaCm}</span>} />
              <MspCell label="IMC" value={<span className="mono">{sv.imc}</span>} boldValue />
              <MspCell label="P. ABD" value={<span className="mono">{sv.perimetroAbdominal ?? '--'}</span>} />
              <MspCell label="HB g/dL" value={<span className="mono">{profile.latestHemoglobina?.slice(0, 10) || '--'}</span>} />
              <MspCell label="GLUC mg/dL" value={<span className="mono">{profile.latestGlucosa?.slice(0, 10) || '--'}</span>} />
              <MspCell label="SpO2 %" value={<span className="mono">{sv.saturacionO2}%</span>} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* G. REVISION DE ORGANOS Y SISTEMAS */}
      <div className="print-avoid-break">
        <MspSectionBar title="G. REVISIÓN ACTUAL DE ÓRGANOS Y SISTEMAS" rightHint="MARCAR CON X = CON PATOLOGÍA" />
        <MspHcu002CheckRow
          list={HCU002_ORGANOS}
          marked={consultation.hcu002?.revisionOrganos ?? []}
          cols="grid-cols-5 sm:grid-cols-10 print:grid-cols-10"
        />
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell value={consultation.revisionOrganosSistemas || 'Sin patología aparente.'} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* H. EXAMEN FISICO REGIONAL Y SISTEMICO */}
      <div className="print-avoid-break">
        <MspSectionBar title="H. EXAMEN FÍSICO (REGIONAL 1R–15R / SISTÉMICO 1S–10S)" rightHint="MARCAR CON X = CON PATOLOGÍA" />
        <MspHcu002CheckRow
          list={HCU002_REGIONAL}
          marked={consultation.hcu002?.examenRegional ?? []}
          cols="grid-cols-5 sm:grid-cols-[repeat(15,minmax(0,1fr))] print:grid-cols-[repeat(15,minmax(0,1fr))]"
        />
        <MspHcu002CheckRow
          list={HCU002_SISTEMICO}
          marked={consultation.hcu002?.examenSistemico ?? []}
          cols="grid-cols-5 sm:grid-cols-10 print:grid-cols-10"
        />
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <MspCell label="HALLAZGOS DEL EXAMEN FÍSICO" value={consultation.examenFisicoResumen} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* I. DIAGNOSTICO (Tabla 1-6) */}
      <div className="print-avoid-break">
        <MspSectionBar title="I. DIAGNÓSTICO" rightHint="PRE = PRESUNTIVO · DEF = DEFINITIVO" />
        <table className="w-full border-collapse">
          <thead>
            <tr className="print-keep-colors bg-slate-100 text-[8.5px] font-extrabold uppercase text-slate-700">
              <th className="border border-slate-500 px-2 py-1 w-8 text-center">N.°</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Descripción del Diagnóstico</th>
              <th className="border border-slate-500 px-2 py-1 w-20 text-center">CIE-10</th>
              <th className="border border-slate-500 px-2 py-1 w-12 text-center">PRE</th>
              <th className="border border-slate-500 px-2 py-1 w-12 text-center">DEF</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.max(3, consultation.diagnosticos.length) }).map((_, i) => {
              const d = consultation.diagnosticos[i]
              return (
                <tr key={i} className="text-[10px]">
                  <td className="border border-slate-500 px-2 py-1 text-center font-bold">{i + 1}.</td>
                  <td className="border border-slate-500 px-2 py-1">{d?.description ?? ''}</td>
                  <td className="border border-slate-500 px-2 py-1 text-center mono font-bold text-[#00478a]">
                    {d?.code ?? ''}
                  </td>
                  <td className="border border-slate-500 px-2 py-1 text-center font-extrabold">
                    {d?.type === 'PRESUNTIVO' ? 'X' : ''}
                  </td>
                  <td className="border border-slate-500 px-2 py-1 text-center font-extrabold">
                    {d?.type === 'DEFINITIVO' ? 'X' : ''}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* J. PLAN DE TRATAMIENTO */}
      <div className="print-avoid-break">
        <MspSectionBar title="J. PLAN DE TRATAMIENTO" rightHint="DIAGNÓSTICO, TERAPÉUTICO Y EDUCACIONAL" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell
                label="PRESCRIPCIÓN FARMACOLÓGICA / TRATAMIENTO"
                value={
                  consultation.medications && consultation.medications.length > 0
                    ? consultation.medications
                        .map(
                          (m, idx) =>
                            `${idx + 1}) ${m.medicamento} ${m.concentracion} — ${m.dosis} (${m.via}) ${m.frecuencia} × ${m.duracion}`,
                        )
                        .join(' | ')
                    : consultation.tratamientoReceta
                }
                colSpan={12}
              />
            </tr>
            <tr>
              <MspCell
                label="EXÁMENES SOLICITADOS"
                value={
                  reqExamNames ||
                  (hasLabOrder(consultation.labOrderRequest)
                    ? `${countChecked(buildLabOrderGroups(consultation.labOrderRequest))} examen(es) — ver Orden de Laboratorio completa (hoja anexa).`
                    : 'Ninguno solicitado en esta consulta.')
                }
                colSpan={5}
              />
              <MspCell
                label="RECOMENDACIONES, REPOSO Y SIGNOS DE ALARMA"
                value={`${consultation.recomendaciones}${consultation.diasReposo > 0 ? ` · Reposo: ${consultation.diasReposo} día(s).` : ''}${consultation.signosAlarma ? ` · Alarma: ${consultation.signosAlarma}` : ''}`}
                colSpan={7}
              />
            </tr>
          </tbody>
        </table>
      </div>

      {/* K. FIRMAS */}
      <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 pt-1">
        <div className="border border-slate-600">
          <div className="print-keep-colors bg-[#d6e3f2] border-b border-slate-600 px-2.5 py-1 text-[9px] font-extrabold uppercase text-[#003b73]">
            K. DATOS DEL PROFESIONAL RESPONSABLE (FIRMA ELECTRÓNICA / MANUAL)
          </div>
          <div className="p-1">{doctorSignatureSlot}</div>
        </div>
        <MspCollaboratorSignatureBox
          headerTitle="FIRMA DEL PACIENTE / RECEPCIÓN DE INDICACIONES"
          collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
          collaboratorCedula={collaborator.cedula}
          verificationCode={consultation.folio}
          signedScan={consultation.signedScan}
        />
      </div>

      <MspFooterBar
        leftCode="SNS-MSP / HCU-form.002 / 2021"
        rightTitle="CONSULTA EXTERNA · ANAMNESIS, EXAMEN FÍSICO Y PRESCRIPCIONES"
      />

      {hasLabOrder(consultation.labOrderRequest) && (
        <MspOrderAnnexSheet
          title="ORDEN DE EXÁMENES DE LABORATORIO CLÍNICO"
          subtitle="Formulario completo (anverso y reverso) · Marcado con X lo solicitado"
          badge="ANEXO HCU-002 · ORDEN LAB"
          folio={consultation.labOrderRequest!.folio ?? consultation.folio}
          consultation={consultation}
          collaborator={collaborator}
          company={company}
          info={[
            ['SERVICIO', consultation.labOrderRequest!.servicio.replace(/_/g, ' ')],
            ['PRIORIDAD', consultation.labOrderRequest!.prioridad],
            ['ANTICOAGULANTES', (consultation.labOrderRequest!.recibeAnticoagulantes ?? 'NO_APLICA').replace(/_/g, ' ')],
            ['MEDICAMENTOS ADMINISTRADOS', consultation.labOrderRequest!.medicamentosAdministrados || 'Ninguno'],
          ]}
          note={
            consultation.labOrderRequest!.otrosExamenes?.trim()
              ? `OTROS EXÁMENES: ${consultation.labOrderRequest!.otrosExamenes}`
              : undefined
          }
        >
          <p className="text-[8.5px] font-extrabold uppercase text-slate-600">Anverso</p>
          <MspChecklistColumns groups={buildLabOrderGroups(consultation.labOrderRequest, 'ANVERSO')} cols={4} />
          <p className="text-[8.5px] font-extrabold uppercase text-slate-600 pt-1">Reverso</p>
          <MspChecklistColumns groups={buildLabOrderGroups(consultation.labOrderRequest, 'REVERSO')} cols={4} />
        </MspOrderAnnexSheet>
      )}

      {hasPhysioPlan(consultation.physioPlan) && (
        <MspOrderAnnexSheet
          title="PLAN DE TRATAMIENTO DE TERAPIA FÍSICA Y REHABILITACIÓN"
          subtitle="Formulario completo · Marcado con X las modalidades indicadas"
          badge="ANEXO HCU-002 · TERAPIA FÍSICA"
          folio={consultation.physioPlan!.folio ?? consultation.folio}
          consultation={consultation}
          collaborator={collaborator}
          company={company}
          info={[
            ['N.° DE TERAPIAS', String(consultation.physioPlan!.numTerapias)],
            [
              'DIAGNÓSTICO',
              consultation.diagnosticos.map(d => `${d.code} ${d.description}`).join('; ') ||
                consultation.motivoConsulta,
            ],
          ]}
          note={
            consultation.physioPlan!.observaciones?.trim()
              ? `OBSERVACIONES: ${consultation.physioPlan!.observaciones}`
              : undefined
          }
        >
          <MspChecklistColumns groups={buildPhysioPlanGroups(consultation.physioPlan)} cols={3} />
        </MspOrderAnnexSheet>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   4. REGISTRO DE INMUNIZACIONES (SNS-MSP / HCU-form.083) — ACUMULADO
   ═══════════════════════════════════════════════════════════════════════════ */

export function MspHcu083GridSheet({
  focusVaccination,
  collaborator,
  company,
  db,
  doctorSignatureSlot,
}: {
  focusVaccination: VaccinationRecord
  collaborator: Collaborator
  company: Company
  db: AppDatabase
  doctorSignatureSlot: ReactNode
}) {
  const allVaccines = [...(db.vaccinations ?? [])]
    .filter(v => v.collaboratorId === collaborator.id)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (!allVaccines.some(v => v.id === focusVaccination.id)) {
    allVaccines.push(focusVaccination)
  }
  const sv = focusVaccination.signosVitales
  const grid083 = buildHcu083Grid(allVaccines)

  return (
    <div className="space-y-2.5 text-slate-900 bg-white">
      <MspBanner
        title="REGISTRO DE INMUNIZACIONES / VACUNACIÓN OCUPACIONAL"
        subtitle={`${BRAND_NAME} · Programa Ampliado de Inmunizaciones (PAI Adultos MSP) · Esquema Acumulado`}
        hcNumber={collaborator.cedula}
        folio={focusVaccination.folio}
        codeBadge="SNS-MSP / HCU-form.083"
      />

      <MspBlockATable
        collaborator={collaborator}
        company={company}
        fecha={focusVaccination.date}
        hojaHint={`${allVaccines.length} DOSIS REGISTRADA(S)`}
      />

      {/* B. INMUNIZACIONES (tabla oficial HCU-083) */}
      <div className="print-avoid-break overflow-x-auto">
        <MspSectionBar title="B. INMUNIZACIONES" rightHint="Dosis registradas del colaborador" />
        <table className="w-full border-collapse min-w-[640px]">
          <thead>
            <tr className="print-keep-colors bg-slate-100 text-[8px] font-extrabold uppercase text-slate-700">
              <th className="border border-slate-500 px-2 py-1 text-left">Vacunas</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Dosis</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Fecha</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Lote</th>
              <th className="border border-slate-500 px-2 py-1 text-center">Esquema completo (X)</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Responsable de la vacunación</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Establecimiento donde se colocó</th>
              <th className="border border-slate-500 px-2 py-1 text-left">Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {[
              ...grid083.fijas.map(f => ({ nombre: f.vaccine.nombre, rows: f.rows, header: undefined as string | undefined })),
              ...grid083.riesgo.map((r, i) => ({
                nombre: r.nombre,
                rows: r.rows.filter((row, j) => row.record || j === 0),
                header: i === 0 ? 'INMUNIZACIONES DE ACUERDO AL TIPO DE EMPRESA Y RIESGO' : undefined,
              })),
            ].map(group => [
              group.header ? (
                <tr key={`h-${group.nombre}`} className="print-keep-colors bg-slate-100 text-[8px] font-extrabold uppercase">
                  <td colSpan={8} className="border border-slate-500 px-2 py-1">{group.header}</td>
                </tr>
              ) : null,
              ...group.rows.map((row, i) => {
                const v = row.record
                const isFocus = v?.id === focusVaccination.id
                return (
                  <tr
                    key={`${group.nombre}-${row.dosis}`}
                    className={`text-[9px] ${isFocus ? 'print-keep-colors bg-emerald-50/70' : 'bg-white'}`}
                  >
                    {i === 0 && (
                      <td rowSpan={group.rows.length} className="border border-slate-500 px-2 py-1 font-bold align-top">
                        {group.nombre}
                      </td>
                    )}
                    <td className="border border-slate-500 px-2 py-0.5">{row.single ? 'Dosis única' : `${row.dosis}°`}</td>
                    <td className="border border-slate-500 px-2 py-0.5 mono">{v?.date ?? ''}</td>
                    <td className="border border-slate-500 px-2 py-0.5 mono">{v?.lote ?? ''}</td>
                    <td className="border border-slate-500 px-2 py-0.5 text-center font-black">{v?.esquemaCompleto ? 'X' : ''}</td>
                    <td className="border border-slate-500 px-2 py-0.5">{v ? v.responsableVacunacion ?? v.medicoNombre : ''}</td>
                    <td className="border border-slate-500 px-2 py-0.5">{v ? v.establecimientoVacunacion ?? BRAND_NAME : ''}</td>
                    <td className="border border-slate-500 px-2 py-0.5">{v?.observaciones ?? ''}</td>
                  </tr>
                )
              }),
            ])}
          </tbody>
        </table>
      </div>

      {/* C. SIGNOS VITALES Y ESAVI */}
      <div className="print-avoid-break">
        <MspSectionBar title="C. SIGNOS VITALES PREVIOS Y VIGILANCIA POST-VACUNACIÓN (ESAVI)" />
        <table className="w-full border-collapse table-fixed">
          <tbody>
            <tr>
              <MspCell
                label="SIGNOS VITALES PRE-VACUNACIÓN"
                value={`TA ${sv.presionArterial} · FC ${sv.frecuenciaCardiaca} lpm · FR ${sv.frecuenciaRespiratoria} rpm · Temp ${sv.temperatura} °C · SatO2 ${sv.saturacionO2}%`}
                colSpan={6}
              />
              <MspCell
                label="REACCIÓN ADVERSA (ESAVI) / OBSERVACIONES"
                value={`${focusVaccination.reaccionAdversa} · ${focusVaccination.observaciones}`}
                colSpan={6}
              />
            </tr>
          </tbody>
        </table>
      </div>

      <div className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-[9px] text-slate-600">
        <strong>NOTA OFICIAL MSP (PAI):</strong> La vacuna contra la Fiebre Amarilla es obligatoria
        para quien viva o se desplace a la Región Amazónica, hasta los 59 años.
      </div>

      <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 pt-1">
        <div className="border border-slate-600">
          <div className="print-keep-colors bg-[#d6e3f2] border-b border-slate-600 px-2.5 py-1 text-[9px] font-extrabold uppercase text-[#003b73]">
            RESPONSABLE DE LA VACUNACIÓN / MÉDICO OCUPACIONAL
          </div>
          <div className="p-1">{doctorSignatureSlot}</div>
        </div>
        <MspCollaboratorSignatureBox
          headerTitle="FIRMA O HUELLA DEL TRABAJADOR"
          collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
          collaboratorCedula={collaborator.cedula}
          verificationCode={focusVaccination.folio}
          signedScan={focusVaccination.signedScan}
        />
      </div>

      <MspFooterBar
        leftCode="SNS-MSP / HCU-form.083"
        rightTitle="REGISTRO NOMINAL DE INMUNIZACIONES OCUPACIONALES (PAI)"
      />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   5. AUTORIZACION LOPDP AM 00025-2025 (CLÁUSULAS 1–7 OFICIALES)
   ═══════════════════════════════════════════════════════════════════════════ */

export function MspLopdpAuthGridSheet({
  collaborator,
  company,
  medicoNombre,
  medicoMsp,
  folio,
  today,
  doctorSignatureSlot,
}: {
  collaborator: Collaborator
  company: Company
  medicoNombre: string
  medicoMsp: string
  folio: string
  today: string
  doctorSignatureSlot: ReactNode
}) {
  const fullName = `${collaborator.nombres} ${collaborator.apellidos}`
  return (
    <div className="space-y-2.5 text-slate-900 bg-white">
      <MspBanner
        title="AUTORIZACIÓN DEL TRATAMIENTO DE LA INFORMACIÓN EN SALUD OCUPACIONAL"
        subtitle="Y de la Práctica Médica Asistencial Ocupacional · Acuerdo Ministerial MSP 00025-2025 (LOPDP)"
        hcNumber={collaborator.cedula}
        folio={folio}
        codeBadge="AM 00025-2025 · LOPDP"
      />

      <MspBlockATable
        collaborator={collaborator}
        company={company}
        fecha={today}
        hojaHint="CLÁUSULAS 1–7 OFICIALES MSP"
      />

      <div className="border border-slate-500 p-3.5 space-y-2.5 text-[10.5px] leading-relaxed bg-white">
        <div>
          <p className="font-extrabold text-[#003b73] uppercase text-[10px]">
            CLÁUSULA PRIMERA. – FINALIDAD:
          </p>
          <p>
            En cumplimiento de lo dispuesto en la Ley Orgánica de Protección de Datos Personales, el
            titular de los datos personales otorga su consentimiento libre, específico, informado e
            inequívoco para el tratamiento de su información con la finalidad de dar cumplimiento a
            las normativas aplicables en materia de salud ocupacional y al proceso de vigilancia de
            salud del trabajador, exclusivamente en el ámbito ocupacional para prevención y garantía
            de ambientes saludables del trabajo. El titular podrá ejercer en cualquier momento sus
            derechos de acceso, rectificación, cancelación, eliminación, oposición, portabilidad y
            suspensión conforme a la Ley.
          </p>
        </div>

        <div>
          <p className="font-extrabold text-[#003b73] uppercase text-[10px]">
            CLÁUSULA SEGUNDA. – BASE LEGAL:
          </p>
          <p>
            Constitución de la República del Ecuador (Arts. 20, 66 numeral 19 y 362); Ley Orgánica
            de Salud (Art. 7 literales f y h); Ley Orgánica de Protección de Datos Personales (Arts.
            7 y 8 sobre tratamiento legítimo y consentimiento informado).
          </p>
        </div>

        <div>
          <p className="font-extrabold text-[#003b73] uppercase text-[10px]">
            CLÁUSULA TERCERA. – DATOS TRATADOS · CLÁUSULA CUARTA. – RESPONSABILIDAD:
          </p>
          <p>
            El suscrito declara haber sido debidamente informado y acepta la aplicación del
            Formulario de Evaluaciones Médicas Ocupacionales (FEMO) y el tratamiento confidencial de
            sus datos clínicos ocupacionales, comprometiéndose a informar de forma oportuna y veraz
            cualquier síntoma o condición relevante para la vigilancia de su salud laboral.
          </p>
        </div>

        <div className="print-keep-colors bg-sky-50/70 border border-sky-200 p-2.5 rounded">
          <p className="font-extrabold text-[#003b73] uppercase text-[10px]">
            CLÁUSULA QUINTA. – AUTORIZACIÓN DEL TITULAR:
          </p>
          <p>
            Yo, <strong>{fullName.toUpperCase()}</strong>, portador(a) de la cédula de ciudadanía
            No. <strong className="mono">{collaborator.cedula}</strong>, colaborador(a) en el cargo
            de <strong>{collaborator.puestoTrabajo}</strong> ({collaborator.area}), otorgo mi
            consentimiento libre, previo, informado, específico e inequívoco a la
            Empresa/Institución <strong>{company.razonSocial.toUpperCase()}</strong> (RUC{' '}
            <span className="mono">{company.ruc}</span>) y al profesional médico correspondiente (
            <strong>{medicoNombre}</strong> · Reg. {medicoMsp}), para la realización del examen
            clínico ocupacional y el tratamiento estadístico y de vigilancia de salud laboral con
            resguardo de mi privacidad y anonimato en reportes.
          </p>
        </div>

        <div>
          <p className="font-extrabold text-[#003b73] uppercase text-[10px]">
            CLÁUSULA SEXTA. – PLAZO · CLÁUSULA SÉPTIMA. – ACEPTACIÓN:
          </p>
          <p>
            La presente autorización tendrá vigencia durante el ejercicio de mis actividades en la
            empresa <strong>{company.razonSocial.toUpperCase()}</strong>. En la ciudad de{' '}
            <strong>{company.ciudad || 'Guayaquil'}</strong>, con fecha{' '}
            <strong className="mono">{today}</strong>.
          </p>
        </div>
      </div>

      <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 pt-1">
        <div className="border border-slate-600">
          <div className="print-keep-colors bg-[#d6e3f2] border-b border-slate-600 px-2.5 py-1 text-[9px] font-extrabold uppercase text-[#003b73]">
            PROFESIONAL MÉDICO RESPONSABLE (FIRMA ELECTRÓNICA / MANUAL)
          </div>
          <div className="p-1">{doctorSignatureSlot}</div>
        </div>
        <MspCollaboratorSignatureBox
          headerTitle="FIRMA O HUELLA DEL TRABAJADOR (TITULAR DE DATOS)"
          collaboratorName={fullName}
          collaboratorCedula={collaborator.cedula}
          verificationCode={folio}
          signedScan={collaborator.consentScan}
        />
      </div>

      <MspFooterBar
        leftCode="MSP ECUADOR · AM 00025-2025 (LOPDP)"
        rightTitle="AUTORIZACIÓN DE USO DE DATOS Y EVALUACIÓN MÉDICA"
      />
    </div>
  )
}
