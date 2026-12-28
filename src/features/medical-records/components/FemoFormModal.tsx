import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileSignature,
  History,
  Loader2,
  Eye,
  Paperclip,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  CERO_CLINIC_INFO,
  CIE10_CATALOG,
  EPP_OPTIONS,
  EVALUATION_TYPE_META,
  MSP_AGREEMENT_LABEL,
  RISK_FACTOR_OPTIONS,
} from '@/domain/catalogs'
import { ALERT_LEVEL_META, evaluateExamResult } from '@/domain/examEvaluator'
import {
  carryOverHcu077,
  createEmptyHcu077,
  deriveLegacyPhysicalExam,
  HCU077_ANT_FAMILIARES,
  HCU077_IDENTIDAD,
  HCU077_LATERALIDAD,
  HCU077_ORGANOS_SISTEMAS,
  HCU077_ORIENTACION,
  HCU077_REGIONES,
  HCU077_RELIGIONES,
  HCU077_RIESGOS_EMPLEO,
  HCU077_SUGERENCIAS_CLINICOS,
  HCU077_SUGERENCIAS_QUIRURGICOS,
  antecedentesFromText,
  antecedentesToText,
  loadFullCie10,
  searchCie10,
  summarizeConsumo,
  type Cie10Entry,
} from '@/features/medical-records/catalogs/hcu077Catalog'
import { loadSignatureConfig } from '@/features/signatures/DoctorSignatureBox'
import {
  DayOneAntecedentsBanner,
  VitalSignsInputBlock,
} from '@/features/medical-records/components/ClinicalHistoryRecordsModals'
import { Hcu077AntecedentsDetail } from '@/features/medical-records/components/Hcu077AntecedentsDetail'
import type {
  AptitudeCertificate,
  AptitudeStatus,
  Collaborator,
  Company,
  EvaluationType,
  ExamOrder,
  FemoDiagnosis,
  FemoEvaluation,
  FemoExamSnapshot,
  Hcu077Antecedente,
  Hcu077CalificacionIess,
  Hcu077Consumo,
  Hcu077Data,
  Hcu077ExamenPrevio,
  RetiroEvaluacion,
  RiskFactorSelection,
  SiNo,
  UserAccount,
  VitalSigns,
} from '@/domain/types'
import {
  collectCollaboratorCarryoverProfile,
  collectCollaboratorLatestExams,
} from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import {
  findOfficialCode,
  loadCiiu4,
  loadCiuo08,
  type OfficialCodeEntry,
} from '@/domain/officialCodesCatalog'
import { useApp } from '@/app/providers/AppContext'
import {
  DocumentViewerModal,
  mimeFromDataUrl,
  readAttachment,
  type ViewableDocument,
} from '@/shared/components/DocumentViewerModal'

interface Props {
  collaborator: Collaborator
  company: Company
  currentUser: UserAccount
  initialEvaluationType?: EvaluationType
  linkedOrder?: ExamOrder
  existingFemo?: FemoEvaluation
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onFemoSaved?: (femo: FemoEvaluation, cert?: AptitudeCertificate) => void
}

const EMPTY_RISKS: RiskFactorSelection = {
  fisicos: [],
  mecanicos: [],
  quimicos: [],
  biologicos: [],
  ergonomicos: [],
  psicosociales: [],
}

const EMPTY_VITALS: VitalSigns = {
  presionArterial: '',
  frecuenciaCardiaca: 0,
  frecuenciaRespiratoria: 0,
  temperatura: 0,
  saturacionO2: 0,
  pesoKg: 0,
  tallaCm: 0,
  imc: 0,
  perimetroAbdominal: undefined,
}

const RISK_GROUP_LABEL: Record<keyof RiskFactorSelection, string> = {
  fisicos: 'Físico',
  mecanicos: 'Mecánico',
  quimicos: 'Químico',
  biologicos: 'Biológico',
  ergonomicos: 'Ergonómico',
  psicosociales: 'Psicosocial',
}

function familiaresPrefix(tipos: string[]): string {
  return HCU077_ANT_FAMILIARES.filter(f => tipos.includes(f.id))
    .map(f => `${f.id}. ${f.label}`)
    .join(', ')
}

type SectionId = 'ab' | 'ce' | 'fi' | 'jk' | 'lm' | 'nq'

/** Bloques de la ficha; cada formato MSP les asigna su propia letra (sin letra = no aplica). */
type FormBlock =
  | 'datos'
  | 'motivo'
  | 'antPersonales'
  | 'antTrabajo'
  | 'antFamiliares'
  | 'riesgos'
  | 'extralaborales'
  | 'enfActual'
  | 'revision'
  | 'vitales'
  | 'examenFisico'
  | 'examenes'
  | 'diagnostico'
  | 'aptitud'
  | 'retiro'
  | 'recomendaciones'
  | 'profesional'
  | 'firma'

const HCU_FORMS: Record<
  EvaluationType,
  { code: string; title: string; letters: Partial<Record<FormBlock, string>>; tabs: Partial<Record<SectionId, string>> }
> = {
  INGRESO: {
    code: 'HCU-077',
    title: 'Evaluación Inicial / Preocupacional',
    letters: {
      datos: 'A', motivo: 'B', antPersonales: 'C', antTrabajo: 'D', antFamiliares: 'E', riesgos: 'F',
      extralaborales: 'G', enfActual: 'H', revision: 'I', vitales: 'J', examenFisico: 'K', examenes: 'L',
      diagnostico: 'M', aptitud: 'N', recomendaciones: 'O', profesional: 'P', firma: 'Q',
    },
    tabs: {
      ab: '1. Puesto y motivo',
      ce: '2. Antecedentes',
      fi: '3. Riesgos y síntomas',
      jk: '4. Signos y examen físico',
      lm: '5. Exámenes y diagnóstico',
      nq: '6. Aptitud y cierre',
    },
  },
  PERIODICO: {
    code: 'HCU-078',
    title: 'Evaluación Periódica',
    letters: {
      datos: 'A', motivo: 'B', antPersonales: 'C', antTrabajo: 'C', antFamiliares: 'D', riesgos: 'E',
      enfActual: 'F', revision: 'G', vitales: 'H', examenFisico: 'I', examenes: 'J', diagnostico: 'K',
      aptitud: 'L', recomendaciones: 'M', profesional: 'N', firma: 'O',
    },
    tabs: {
      ab: '1. Puesto y motivo',
      ce: '2. Antecedentes',
      fi: '3. Riesgos y síntomas',
      jk: '4. Signos y examen físico',
      lm: '5. Exámenes y diagnóstico',
      nq: '6. Aptitud y cierre',
    },
  },
  REINTEGRO: {
    code: 'HCU-079',
    title: 'Evaluación de Reintegro',
    letters: {
      datos: 'A', motivo: 'B', enfActual: 'C', vitales: 'D', examenFisico: 'E', examenes: 'F',
      diagnostico: 'G', aptitud: 'H', recomendaciones: 'I', profesional: 'J', firma: 'K',
    },
    tabs: {
      ab: '1. Puesto y reintegro',
      fi: '2. Enfermedad actual',
      jk: '3. Signos y examen físico',
      lm: '4. Exámenes y diagnóstico',
      nq: '5. Aptitud y cierre',
    },
  },
  RETIRO: {
    code: 'HCU-080',
    title: 'Evaluación de Retiro',
    letters: {
      datos: 'A', riesgos: 'A', antPersonales: 'B', antTrabajo: 'B', vitales: 'C', examenFisico: 'D',
      examenes: 'E', diagnostico: 'F', retiro: 'G', aptitud: '081', recomendaciones: 'H', profesional: 'I',
      firma: 'J',
    },
    tabs: {
      ab: '1. Puesto y egreso',
      fi: '2. Factores de riesgo',
      ce: '3. Antecedentes',
      jk: '4. Signos y examen físico',
      lm: '5. Exámenes y diagnóstico',
      nq: '6. Evaluación y cierre',
    },
  },
}

/** Días de ausencia entre el último día laborado y el reingreso (sin contar ninguno de los dos). */
function daysBetween(from: string, to: string): number {
  if (!from || !to) return 0
  const d = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) - 1
  return Math.max(0, d)
}

/** Meses completos entre dos fechas ISO. */
function monthsBetween(from: string, to: string): number {
  if (!from || !to) return 0
  const a = new Date(from)
  const b = new Date(to)
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (b.getDate() < a.getDate()) m -= 1
  return Math.max(0, m)
}

// ═══ Pequeños componentes de formulario (estilo uniforme) ═══
const fieldStyle = {
  background: 'var(--card)',
  borderColor: 'var(--border)',
  color: 'var(--foreground)',
}
const inputCls = 'w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none focus:border-[#273E97]'

function SectionHeader({ letter, title, hint }: { letter?: string; title: string; hint?: string }) {
  return (
    <div
      className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 border-b"
      style={{ borderColor: 'var(--border)' }}
    >
      <h3 className="text-[13px] font-extrabold flex items-center gap-2">
        <span
          className="min-w-6 h-6 px-1 rounded-md flex items-center justify-center text-[11px] font-extrabold text-white shrink-0"
          style={{ background: 'var(--primary)' }}
        >
          {letter}
        </span>
        {title}
      </h3>
      {hint && (
        <span className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
          {hint}
        </span>
      )}
    </div>
  )
}

function Field({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      <label className="block text-[10.5px] font-bold mb-1" style={{ color: 'var(--muted-foreground)' }}>
        {label}
      </label>
      {children}
    </div>
  )
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text',
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  className?: string
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${inputCls} ${className}`}
      style={fieldStyle}
    />
  )
}

function TextArea({
  value,
  onChange,
  placeholder,
  rows = 2,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
}) {
  return (
    <textarea
      rows={rows}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={inputCls}
      style={fieldStyle}
    />
  )
}

function Select({
  value,
  onChange,
  options,
  placeholder = 'Seleccione…',
}: {
  value: string
  onChange: (v: string) => void
  options: string[]
  placeholder?: string
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className={inputCls} style={fieldStyle}>
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
}

function SiNoToggle({ value, onChange }: { value: SiNo; onChange: (v: SiNo) => void }) {
  return (
    <div className="inline-flex rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
      {(['SI', 'NO'] as const).map(opt => {
        const active = value === opt
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(active ? '' : opt)}
            className="px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer"
            style={{
              background: active ? (opt === 'SI' ? 'var(--primary)' : 'var(--muted-foreground)') : 'var(--card)',
              color: active ? '#fff' : 'var(--muted-foreground)',
            }}
          >
            {opt === 'SI' ? 'Sí' : 'No'}
          </button>
        )
      })}
    </div>
  )
}

function CheckChip({
  checked,
  onToggle,
  children,
}: {
  checked: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <label
      className="flex items-center gap-2 text-[11.5px] px-2.5 py-1.5 rounded-lg border cursor-pointer select-none"
      style={{
        background: checked ? 'var(--accent-soft)' : 'var(--card)',
        borderColor: checked ? 'var(--accent)' : 'var(--border)',
        fontWeight: checked ? 700 : 500,
      }}
    >
      <input type="checkbox" checked={checked} onChange={onToggle} className="accent-[#E06F1C]" />
      <span>{children}</span>
    </label>
  )
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-xl border p-4 space-y-3"
      style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
    >
      {children}
    </div>
  )
}

export function FemoFormModal({
  collaborator,
  company,
  currentUser,
  initialEvaluationType = 'INGRESO',
  linkedOrder,
  existingFemo,
  onClose,
  onCertificateEmitted,
  onFemoSaved,
}: Props) {
  const { db, saveFemoEvaluation, schedulingConfig, notify } = useApp()
  const [showDemographics, setShowDemographics] = useState(false)

  // Arrastra antecedentes, exámenes recientes, accidentes y antropometría del colaborador
  const carryover = collectCollaboratorCarryoverProfile(collaborator, db)
  const latestPreviousFemo = !existingFemo ? carryover.latestFemo : undefined

  const evaluationType: EvaluationType =
    existingFemo?.evaluationType ?? linkedOrder?.evaluationType ?? initialEvaluationType
  const isIngreso = evaluationType === 'INGRESO'
  const isPeriodico = evaluationType === 'PERIODICO'
  const isReintegro = evaluationType === 'REINTEGRO'
  const isRetiro = evaluationType === 'RETIRO'
  // Formato MSP de la ficha: letras y bloques que aplican (HCU-077/078/079/080)
  const form = HCU_FORMS[evaluationType]
  const L = form.letters
  const has = (b: FormBlock) => L[b] !== undefined
  // La aptitud se registra en todas las fichas; la periódica se archiva sin emitir certificado
  const requiresAptitudeStep = evaluationType !== 'PERIODICO'
  // En el ingreso sin historial, todo lo llena el médico; en las demás fichas se precarga lo registrado.
  const hasPrevious = Boolean(latestPreviousFemo)

  const initialExams: FemoExamSnapshot[] = existingFemo
    ? existingFemo.resultadosExamenes
    : linkedOrder
      ? linkedOrder.items.map(it => {
          const evalRes = evaluateExamResult(it.examCode, it.resultValue)
          return {
            examCode: it.examCode,
            examName: it.examName,
            category: it.category,
            date: it.completedAt ?? linkedOrder.scheduledDate,
            resultValue: it.resultValue || '',
            referenceRange: it.referenceRange,
            interpretation: it.interpretation,
            alertLevel: it.alertLevel ?? evalRes.alertLevel,
            alertMessage: it.alertMessage ?? evalRes.alertMessage,
            suggestedCie10: it.suggestedCie10 ?? evalRes.suggestedCie10,
            entryMode: it.entryMode,
            observations: it.observations,
          }
        })
      : collectCollaboratorLatestExams(collaborator.id, db)

  const prev = existingFemo ?? latestPreviousFemo

  // ═══ A. Datos ═══
  const [evaluationDate, setEvaluationDate] = useState(
    existingFemo?.evaluationDate ?? new Date().toISOString().slice(0, 10),
  )
  const [puestoEvaluado, setPuestoEvaluado] = useState(
    existingFemo?.puestoEvaluado ?? collaborator.puestoTrabajo,
  )
  const [actividadesPuesto, setActividadesPuesto] = useState(
    existingFemo?.actividadesPuesto ?? latestPreviousFemo?.actividadesPuesto ?? '',
  )
  const [ciiuCatalog, setCiiuCatalog] = useState<OfficialCodeEntry[]>([])
  const [ciuoCatalog, setCiuoCatalog] = useState<OfficialCodeEntry[]>([])
  const autoFilledActivityRef = useRef(false)

  useEffect(() => {
    let alive = true
    loadCiiu4()
      .then(rows => {
        if (alive) setCiiuCatalog(rows)
      })
      .catch(() => {})
    loadCiuo08()
      .then(rows => {
        if (alive) setCiuoCatalog(rows)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const companyActivityEntry = useMemo(
    () => findOfficialCode(ciiuCatalog, company.ciiu),
    [ciiuCatalog, company.ciiu],
  )
  const collaboratorOccupationEntry = useMemo(
    () => findOfficialCode(ciuoCatalog, collaborator.ciuo),
    [ciuoCatalog, collaborator.ciuo],
  )

  useEffect(() => {
    if (
      !autoFilledActivityRef.current &&
      !existingFemo &&
      !latestPreviousFemo?.actividadesPuesto &&
      collaboratorOccupationEntry?.name
    ) {
      autoFilledActivityRef.current = true
      setActividadesPuesto(prev => (prev.trim() ? prev : collaboratorOccupationEntry.name))
    }
  }, [collaboratorOccupationEntry, existingFemo, latestPreviousFemo])
  const [h, setH] = useState<Hcu077Data>(
    () =>
      existingFemo?.hcu077 ??
      (latestPreviousFemo ? carryOverHcu077(collaborator, latestPreviousFemo) : createEmptyHcu077(collaborator)),
  )
  function patchH(patch: Partial<Hcu077Data>) {
    setH(p => ({ ...p, ...patch }))
  }

  // ═══ B. Motivo de consulta ═══
  const [motivoConsulta, setMotivoConsulta] = useState(
    existingFemo?.motivoConsulta ?? `Evaluación médica ocupacional de ${EVALUATION_TYPE_META[evaluationType].label.toLowerCase()}`,
  )

  // ═══ C–E. Antecedentes ═══
  // Un antecedente por fila; las fichas antiguas (texto libre) se separan por ";" o saltos de línea
  const [antecedentesClinicos, setAntecedentesClinicos] = useState<Hcu077Antecedente[]>(
    () => prev?.hcu077?.antecedentesClinicosLista ?? antecedentesFromText(prev?.antecedentesClinicos),
  )
  const [antecedentesQuirurgicos, setAntecedentesQuirurgicos] = useState<Hcu077Antecedente[]>(
    () => prev?.hcu077?.antecedentesQuirurgicosLista ?? antecedentesFromText(prev?.antecedentesQuirurgicos),
  )
  // El texto guardado lleva antepuestos los numerales marcados ("1. …, 2. … — descripción"); se separan para editar.
  const [antecedentesFamiliares, setAntecedentesFamiliares] = useState(() => {
    const saved = prev?.antecedentesFamiliares ?? ''
    const tipos = prev?.hcu077?.antecedentesFamiliaresTipos ?? []
    if (tipos.length === 0) return saved
    const prefix = familiaresPrefix(tipos)
    if (saved === prefix) return ''
    return saved.startsWith(`${prefix} — `) ? saved.slice(prefix.length + 3) : saved
  })
  const [enfermedadActual, setEnfermedadActual] = useState(existingFemo?.enfermedadActual ?? '')
  const [factoresRiesgo, setFactoresRiesgo] = useState<RiskFactorSelection>(
    prev?.factoresRiesgo ?? EMPTY_RISKS,
  )
  // En fichas posteriores los antecedentes se muestran en lectura; el médico puede abrirlos para actualizarlos.
  const [editAntecedentes, setEditAntecedentes] = useState(isIngreso || !hasPrevious || !!existingFemo)

  // ═══ J. Signos vitales (obligatorios en todas las fichas) ═══
  const [signosVitales, setSignosVitales] = useState<VitalSigns>(
    existingFemo?.signosVitales ??
      linkedOrder?.vitals ?? {
        ...EMPTY_VITALS,
        tallaCm: carryover.latestVitals?.tallaCm || 0,
      },
  )

  // ═══ L–M. Exámenes y diagnóstico ═══
  const [resultadosExamenes, setResultadosExamenes] = useState<FemoExamSnapshot[]>(initialExams)
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>(
    existingFemo?.diagnosticos ?? [
      {
        code: isIngreso ? 'Z02.1' : 'Z10.0',
        description: isIngreso
          ? 'Examen preempleo / Evaluación ocupacional de ingreso'
          : 'Examen de salud ocupacional de rutina',
        type: 'DEFINITIVO',
        relatedToWork: false,
      },
    ],
  )
  const [newManualExam, setNewManualExam] = useState({
    examName: '',
    resultValue: '',
    interpretation: 'NORMAL' as 'NORMAL' | 'ALTERADO',
  })
  const [cieQuery, setCieQuery] = useState('')
  const [cieList, setCieList] = useState<Cie10Entry[] | null>(null)
  const [cieState, setCieState] = useState<'idle' | 'loading' | 'error'>('idle')

  // ═══ N–P. Aptitud, recomendaciones y profesional ═══
  const [aptitud, setAptitud] = useState<AptitudeStatus>(existingFemo?.aptitud ?? 'APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(existingFemo?.detalleLimitaciones ?? '')
  const [recomendaciones, setRecomendaciones] = useState(existingFemo?.recomendaciones ?? '')
  const [eppRecomendado, setEppRecomendado] = useState<string[]>(
    existingFemo?.eppRecomendado ?? latestPreviousFemo?.eppRecomendado ?? [],
  )
  const [periodicidadControlMeses, setPeriodicidadControlMeses] = useState(
    existingFemo?.periodicidadControlMeses ??
      Math.max(1, Math.round((schedulingConfig.defaultReviewCycleDays || 180) / 30)),
  )
  const [proximoControlDias, setProximoControlDias] = useState(
    existingFemo?.proximoControlDias ?? schedulingConfig.defaultReviewCycleDays ?? 180,
  )
  const [consentimientoTitular, setConsentimientoTitular] = useState(
    existingFemo?.consentimientoTitular ?? true,
  )
  const [acuerdoConfidencialidad, setAcuerdoConfidencialidad] = useState(
    existingFemo?.acuerdoConfidencialidad ?? true,
  )
  const [profesionalHora, setProfesionalHora] = useState(
    existingFemo?.hcu077?.profesionalHora || new Date().toTimeString().slice(0, 5),
  )
  const signatureConfig = useMemo(() => loadSignatureConfig(), [])

  // ═══ Campos específicos por tipo de evaluación (AM 00025-2025) ═══
  const [fechaIngresoTrabajo, setFechaIngresoTrabajo] = useState(
    existingFemo?.fechaIngresoTrabajo ??
      collaborator.fechaIngresoEmpresa ??
      new Date().toISOString().slice(0, 10),
  )
  const [seguimientoCambios, setSeguimientoCambios] = useState(existingFemo?.seguimientoCambios ?? '')
  const [fechaReingreso, setFechaReingreso] = useState(
    existingFemo?.fechaReingreso ?? new Date().toISOString().slice(0, 10),
  )
  const [motivoAusencia, setMotivoAusencia] = useState(existingFemo?.motivoAusencia ?? '')
  const [diasAusencia, setDiasAusencia] = useState<number>(existingFemo?.diasAusencia ?? 0)
  const [certificadoRespaldoIess, setCertificadoRespaldoIess] = useState(
    existingFemo?.certificadoRespaldoIess ?? '',
  )
  const [requiereAdaptacionPuesto, setRequiereAdaptacionPuesto] = useState(
    existingFemo?.requiereAdaptacionPuesto ?? '',
  )
  const [fechaUltimoDiaLaboral, setFechaUltimoDiaLaboral] = useState(
    existingFemo?.fechaUltimoDiaLaboral ??
      collaborator.fechaSalidaEmpresa ??
      new Date().toISOString().slice(0, 10),
  )
  const [accidentesDuranteRelacion, setAccidentesDuranteRelacion] = useState(
    existingFemo?.accidentesDuranteRelacion ?? '',
  )
  const [declaracionSaludEgreso, setDeclaracionSaludEgreso] = useState(
    existingFemo?.declaracionSaludEgreso ?? '',
  )

  // Retiro (HCU-080 G / HCU-081 D): lo no elegido por el médico se sugiere según los diagnósticos
  // HCU-079 A: total de días de ausencia (calculado con las fechas); HCU-080 A: tiempo en meses
  const diasAusenciaCalc = daysBetween(fechaUltimoDiaLaboral, fechaReingreso)
  const tiempoTrabajoMeses = monthsBetween(fechaIngresoTrabajo, fechaUltimoDiaLaboral)

  const [retiroManual, setRetiroManual] = useState<Partial<RetiroEvaluacion>>(existingFemo?.retiroEvaluacion ?? {})

  const [activeSection, setActiveSection] = useState<SectionId>('ab')
  // Precarga el CIE-10 completo al entrar a la sección de diagnóstico
  useEffect(() => {
    if (activeSection === 'lm') ensureCieLoaded()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection])

  const [viewingDoc, setViewingDoc] = useState<{ doc: ViewableDocument; title: string } | null>(null)

  // Órdenes del colaborador donde buscar el informe subido por laboratorio (la vinculada primero)
  const collaboratorOrders = useMemo(
    () => [
      ...(linkedOrder ? [linkedOrder] : []),
      ...db.examOrders
        .filter(o => o.collaboratorId === collaborator.id && o.id !== linkedOrder?.id)
        .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate)),
    ],
    [db.examOrders, collaborator.id, linkedOrder],
  )

  /** Informe (PDF o foto) de un examen: adjunto en la ficha → archivo del examen → informe de la orden. */
  function findExamDocument(ex: FemoExamSnapshot): (ViewableDocument & { scope: 'EXAMEN' | 'ORDEN' }) | undefined {
    if (ex.attachment) return { ...ex.attachment, scope: 'EXAMEN' }
    for (const order of collaboratorOrders) {
      const files = order.scannedPhotos ?? []
      if (files.length === 0) continue
      const item = order.items.find(it => it.examCode === ex.examCode)
      if (!item) continue
      const own = item.sourcePhotoName ? files.find(f => f.fileName === item.sourcePhotoName) : undefined
      const byCode = own ?? files.find(f => f.detectedCodes.includes(ex.examCode))
      const found = byCode ?? files[0]
      return {
        fileName: found.fileName,
        mimeType: found.mimeType ?? mimeFromDataUrl(found.dataUrl),
        dataUrl: found.dataUrl,
        scope: byCode ? 'EXAMEN' : 'ORDEN',
      }
    }
    return undefined
  }

  async function attachToExamRow(idx: number, file: File) {
    const read = await readAttachment(file)
    if (!read.ok) {
      notify('warn', 'No se pudo adjuntar el archivo', read.error)
      return
    }
    setResultadosExamenes(p => p.map((r, i) => (i === idx ? { ...r, attachment: read.doc } : r)))
  }

  // ═══ Helpers ═══
  function toggleRisk(group: keyof RiskFactorSelection, label: string) {
    setFactoresRiesgo(p => ({
      ...p,
      [group]: p[group].includes(label) ? p[group].filter(x => x !== label) : [...p[group], label],
    }))
  }

  function toggleIn(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter(x => x !== id) : [...list, id]
  }

  function ensureCieLoaded() {
    if (cieList || cieState === 'loading') return
    setCieState('loading')
    loadFullCie10()
      .then(list => {
        setCieList(list)
        setCieState('idle')
      })
      .catch(() => setCieState('error'))
  }

  function findCie(code: string): { code: string; description: string } | undefined {
    return CIE10_CATALOG.find(c => c.code === code) ?? cieList?.find(c => c.code === code)
  }

  function addCieDiagnosis(item: { code: string; description: string }) {
    if (diagnosticos.some(d => d.code === item.code)) return
    setDiagnosticos(p => [
      ...p,
      { code: item.code, description: item.description, type: 'PRESUNTIVO', relatedToWork: false },
    ])
  }

  function updateDiagnosis(idx: number, patch: Partial<FemoDiagnosis>) {
    setDiagnosticos(p => p.map((d, i) => (i === idx ? { ...d, ...patch } : d)))
  }

  function updateExamRow(idx: number, patch: Partial<FemoExamSnapshot>) {
    setResultadosExamenes(p =>
      p.map((r, i) => {
        if (i !== idx) return r
        const next = { ...r, ...patch }
        if (patch.resultValue !== undefined && next.examCode !== 'EXT-01') {
          const ev = evaluateExamResult(next.examCode, next.resultValue)
          next.alertLevel = ev.alertLevel
          next.alertMessage = ev.alertMessage
          next.suggestedCie10 = ev.suggestedCie10
          next.interpretation = ev.interpretation
        }
        return next
      }),
    )
  }

  function addManualExamResult() {
    if (!newManualExam.examName.trim() || !newManualExam.resultValue.trim()) return
    setResultadosExamenes(p => [
      ...p,
      {
        examCode: 'EXT-01',
        examName: newManualExam.examName.trim(),
        category: 'Laboratorio',
        date: evaluationDate,
        resultValue: newManualExam.resultValue.trim(),
        referenceRange: 'Externo / Verificado',
        interpretation: newManualExam.interpretation,
        alertLevel: newManualExam.interpretation === 'ALTERADO' ? 'MEDIO' : 'NORMAL',
      },
    ])
    setNewManualExam({ examName: '', resultValue: '', interpretation: 'NORMAL' })
  }

  // Novedades: exámenes con valores fuera de rango (glucosa, triglicéridos, colesterol, hemograma…)
  const examsWithFindings = resultadosExamenes.filter(ex => {
    const level = ex.alertLevel ?? evaluateExamResult(ex.examCode, ex.resultValue).alertLevel
    return level === 'BAJO' || level === 'MEDIO' || level === 'ALTO' || ex.interpretation === 'ALTERADO'
  })
  const novedadKey = (ex: { examCode: string; examName: string }) => `${ex.examCode}|${ex.examName}`

  function toggleNovedad(ex: FemoExamSnapshot) {
    const key = novedadKey(ex)
    const exists = h.novedadesLaboratorio.some(n => novedadKey(n) === key)
    patchH({
      novedadesLaboratorio: exists
        ? h.novedadesLaboratorio.filter(n => novedadKey(n) !== key)
        : [
            ...h.novedadesLaboratorio,
            {
              examCode: ex.examCode,
              examName: ex.examName,
              resultValue: ex.resultValue,
              alertLevel: ex.alertLevel,
              nota: ex.alertMessage || evaluateExamResult(ex.examCode, ex.resultValue).alertMessage,
            },
          ],
    })
  }

  // ═══ Resúmenes de texto para los campos heredados (impresión, PDF, certificados) ═══
  function buildLegacyFields() {
    const c = h.consumos
    const ev = h.estiloVida
    const familiaresTxt = familiaresPrefix(h.antecedentesFamiliaresTipos)
    return {
      habitosToxicos: {
        tabaco: summarizeConsumo('tabaco', c.tabaco) || prev?.habitosToxicos.tabaco || 'No registrado',
        alcohol: summarizeConsumo('alcohol', c.alcohol) || prev?.habitosToxicos.alcohol || 'No registrado',
        otrasDrogas:
          (c.otrasDrogas.consume === 'SI' && c.otrasDrogas.cual
            ? `${c.otrasDrogas.cual} · ${summarizeConsumo('otras drogas', c.otrasDrogas)}`
            : summarizeConsumo('otras drogas', c.otrasDrogas)) ||
          prev?.habitosToxicos.otrasDrogas ||
          'No registrado',
      },
      actividadFisica:
        ev.actividadFisica === 'SI'
          ? [ev.actividadFisicaCual, ev.actividadFisicaTiempo].filter(Boolean).join(' · ') || 'Sí realiza'
          : ev.actividadFisica === 'NO'
            ? 'No realiza actividad física'
            : prev?.actividadFisica ?? '',
      medicacionHabitual:
        ev.medicacion === 'SI'
          ? [ev.medicacionCual, ev.medicacionCantidad].filter(Boolean).join(' · ') || 'Sí'
          : ev.medicacion === 'NO'
            ? 'Ninguna'
            : prev?.medicacionHabitual ?? '',
      empleosAnteriores:
        h.empleosAnteriores.length > 0
          ? h.empleosAnteriores
              .map(
                e =>
                  `${e.empresa} (${e.puesto}, ${e.tiempoMeses || '?'} meses${e.riesgos.length ? `; riesgos: ${e.riesgos.join(', ')}` : ''})`,
              )
              .join(' | ')
          : prev?.empleosAnteriores ?? 'Sin empleos anteriores registrados.',
      accidentesLaboralesPrevios:
        h.accidenteTrabajo.descripcion ||
        prev?.accidentesLaboralesPrevios ||
        carryover.accidentsSummary ||
        'Ninguno reportado.',
      enfermedadesProfesionalesPrevias:
        h.enfermedadProfesional.descripcion || prev?.enfermedadesProfesionalesPrevias || 'Ninguna reportada.',
      antecedentesFamiliares: [familiaresTxt, antecedentesFamiliares].filter(Boolean).join(' — '),
      examenFisico: deriveLegacyPhysicalExam(h.examenFisicoRegional, h.examenFisicoObservaciones),
    }
  }

  // Diagnósticos clínicos reales (los Z son motivos de examen, no patología)
  const clinicalDx = diagnosticos.filter(d => !d.code.toUpperCase().startsWith('Z'))
  const retiroSugerido: RetiroEvaluacion = {
    realizada: 'SI',
    condicionDiagnostico:
      clinicalDx.length === 0
        ? 'NO_APLICA'
        : clinicalDx.some(d => d.type === 'DEFINITIVO')
          ? 'DEFINITIVA'
          : 'PRESUNTIVA',
    relacionadaTrabajo:
      clinicalDx.length === 0 ? 'NO_APLICA' : clinicalDx.some(d => d.relatedToWork) ? 'SI' : 'NO',
    observaciones: '',
  }
  const retiroEvaluacion: RetiroEvaluacion = { ...retiroSugerido, ...retiroManual }

  // ═══ Validación para emitir ═══
  const vitalsOk =
    /^\d{2,3}\s*\/\s*\d{2,3}$/.test(signosVitales.presionArterial.trim()) &&
    signosVitales.frecuenciaCardiaca > 0 &&
    signosVitales.frecuenciaRespiratoria > 0 &&
    signosVitales.temperatura > 0 &&
    signosVitales.saturacionO2 > 0 &&
    signosVitales.pesoKg > 0 &&
    signosVitales.tallaCm > 0
  const missing: { label: string; section: SectionId }[] = []
  if (has('motivo') && !motivoConsulta.trim()) missing.push({ label: `Motivo de consulta (${L.motivo})`, section: 'ab' })
  if (isReintegro && !motivoAusencia.trim()) missing.push({ label: 'Causa de salida (A)', section: 'ab' })
  if (!vitalsOk) missing.push({ label: `Signos vitales completos (${L.vitales})`, section: 'jk' })
  if (diagnosticos.length === 0)
    missing.push({ label: `Al menos un diagnóstico CIE-10 (${L.diagnostico})`, section: 'lm' })
  if (!recomendaciones.trim())
    missing.push({ label: `Recomendaciones y/o tratamiento (${L.recomendaciones})`, section: 'nq' })
  if ((aptitud === 'APTO_LIMITACIONES' || aptitud === 'NO_APTO') && !detalleLimitaciones.trim())
    missing.push({ label: `Detalle de la limitación (${L.aptitud})`, section: 'nq' })
  if (requiresAptitudeStep && (!consentimientoTitular || !acuerdoConfidencialidad))
    missing.push({ label: 'Consentimiento y confidencialidad', section: 'nq' })

  function handleSubmit(status: 'BORRADOR' | 'EMITIDO') {
    if (status === 'EMITIDO' && missing.length > 0) {
      setActiveSection(missing[0].section)
      return
    }
    const legacy = buildLegacyFields()
    const result = saveFemoEvaluation({
      id: existingFemo?.id,
      folio: existingFemo?.folio,
      formCode: 'SNS-MSP/HCU-FEMO/2025',
      companyId: company.id,
      collaboratorId: collaborator.id,
      orderId: existingFemo?.orderId ?? linkedOrder?.id,
      evaluationType,
      evaluationDate,
      puestoEvaluado,
      actividadesPuesto,
      fechaIngresoTrabajo: isIngreso || isRetiro ? fechaIngresoTrabajo : undefined,
      empleosAnteriores: legacy.empleosAnteriores,
      seguimientoCambios: evaluationType === 'PERIODICO' ? seguimientoCambios : undefined,
      fechaReingreso: evaluationType === 'REINTEGRO' ? fechaReingreso : undefined,
      motivoAusencia: evaluationType === 'REINTEGRO' ? motivoAusencia : undefined,
      diasAusencia: evaluationType === 'REINTEGRO' ? diasAusencia || diasAusenciaCalc : undefined,
      certificadoRespaldoIess: evaluationType === 'REINTEGRO' ? certificadoRespaldoIess : undefined,
      requiereAdaptacionPuesto: evaluationType === 'REINTEGRO' ? requiereAdaptacionPuesto : undefined,
      fechaUltimoDiaLaboral: isRetiro || isReintegro ? fechaUltimoDiaLaboral : undefined,
      accidentesDuranteRelacion: isRetiro
        ? accidentesDuranteRelacion ||
          [h.accidentePresuntoNoReportado, h.enfermedadPresuntaNoReportada].filter(Boolean).join(' · ') ||
          undefined
        : undefined,
      declaracionSaludEgreso: evaluationType === 'RETIRO' ? declaracionSaludEgreso : undefined,
      retiroEvaluacion: evaluationType === 'RETIRO' ? retiroEvaluacion : undefined,
      hcu077: {
        ...h,
        profesionalHora,
        antecedentesClinicosLista: antecedentesClinicos.filter(a => a.descripcion.trim()),
        antecedentesQuirurgicosLista: antecedentesQuirurgicos.filter(a => a.descripcion.trim()),
      },
      motivoConsulta,
      enfermedadActual,
      antecedentesClinicos: antecedentesToText(antecedentesClinicos) || 'No refiere antecedentes clínicos.',
      antecedentesQuirurgicos:
        antecedentesToText(antecedentesQuirurgicos) || 'No refiere antecedentes quirúrgicos.',
      antecedentesFamiliares: legacy.antecedentesFamiliares,
      habitosToxicos: legacy.habitosToxicos,
      actividadFisica: legacy.actividadFisica,
      medicacionHabitual: legacy.medicacionHabitual,
      accidentesLaboralesPrevios: legacy.accidentesLaboralesPrevios,
      enfermedadesProfesionalesPrevias: legacy.enfermedadesProfesionalesPrevias,
      factoresRiesgo,
      signosVitales,
      examenFisico: legacy.examenFisico,
      resultadosExamenes,
      diagnosticos,
      aptitud,
      detalleLimitaciones,
      recomendaciones,
      eppRecomendado,
      periodicidadControlMeses,
      proximoControlDias,
      consentimientoTitular,
      acuerdoConfidencialidad,
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
      medicoEspecialidad: currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
      status,
    })

    onClose()
    if (status === 'EMITIDO') {
      if (onFemoSaved) onFemoSaved(result.femo, result.certificate)
      else if (result.certificate) onCertificateEmitted(result.certificate)
    }
  }

  // El orden de las pestañas sigue al formato (en HCU-080 los riesgos son parte de la sección A)
  const sectionOrder: SectionId[] = isRetiro ? ['ab', 'fi', 'ce', 'jk', 'lm', 'nq'] : ['ab', 'ce', 'fi', 'jk', 'lm', 'nq']
  const sections: { id: SectionId; label: string; alert?: boolean }[] = sectionOrder
    .filter(id => form.tabs[id])
    .map(id => ({
      id,
      label:
        id === 'lm'
          ? form.tabs.lm!.replace(
              'Exámenes y diagnóstico',
              `Exámenes (${resultadosExamenes.length}) y diagnóstico (${diagnosticos.length})`,
            )
          : form.tabs[id]!,
      alert: id === 'jk' ? !vitalsOk : id === 'lm' ? examsWithFindings.length > 0 : undefined,
    }))
  const sectionIdx = sections.findIndex(s => s.id === activeSection)
  const isLast = sectionIdx === sections.length - 1

  const apellidos = collaborator.apellidos.trim().split(/\s+/)
  const nombres = collaborator.nombres.trim().split(/\s+/)

  // Primero los códigos frecuentes (nombres comunes, ej. "diabetes tipo 2"), luego el CIE-10 completo
  // Solo códigos compatibles con el sexo del colaborador (restricción del catálogo MSP)
  const cieForPatient = useMemo(
    () => (cieList ?? []).filter(c => !c.sex || c.sex === collaborator.sexo),
    [cieList, collaborator.sexo],
  )
  const cieResults: { code: string; description: string }[] = cieQuery.trim()
    ? [...searchCie10(CIE10_CATALOG, cieQuery, 10), ...searchCie10(cieForPatient, cieQuery, 30)]
        .filter((item, i, arr) => arr.findIndex(x => x.code === item.code) === i)
        .slice(0, 30)
    : CIE10_CATALOG.slice(0, 10)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className="w-full max-w-6xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[95vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        {/* Encabezado limpio */}
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-semibold leading-tight truncate">
                {collaborator.nombres} {collaborator.apellidos}
              </h2>
              <span className="mono text-xs" style={{ color: 'var(--muted-foreground)' }}>
                HC {collaborator.cedula}
              </span>
              <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                · {calculateAge(collaborator.fechaNacimiento)} años · {collaborator.tipoSangre}
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
              {form.title} ({form.code}) · {company.nombreComercial?.trim() || company.razonSocial}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={evaluationDate}
              onChange={e => setEvaluationDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs mono border"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
              title="Fecha de la evaluación"
            />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border cursor-pointer hover:bg-[var(--muted)]"
              style={{ borderColor: 'var(--border)' }}
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pestañas por secciones del formulario */}
        <div
          className="px-5 py-2.5 border-b flex gap-1.5 overflow-x-auto"
          style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
        >
          {sections.map(tab => {
            const active = activeSection === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5"
                style={{
                  background: active ? 'var(--primary)' : 'var(--card)',
                  color: active ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                  border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                }}
              >
                {tab.label}
                {tab.alert && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
              </button>
            )
          })}
        </div>

        {/* Contenido */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5 text-xs">
          {!isIngreso && (
            <DayOneAntecedentsBanner
              collaborator={collaborator}
              evaluations={db.evaluations.filter(e => e.collaboratorId === collaborator.id)}
              accidentsCount={(db.workAccidents ?? []).filter(a => a.collaboratorId === collaborator.id).length}
              vaccinesCount={(db.vaccinations ?? []).filter(v => v.collaboratorId === collaborator.id).length}
              consultationsCount={
                (db.externalConsultations ?? []).filter(c => c.collaboratorId === collaborator.id).length
              }
              compact
            />
          )}

          {/* ═════════ A–B ═════════ */}
          {activeSection === 'ab' && (
            <>
              <section className="space-y-3">
                <div
                  className="rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    <strong style={{ color: 'var(--foreground)' }}>{company.razonSocial}</strong>{' '}
                    (RUC {company.ruc}) · {collaborator.sexo === 'M' ? 'Masculino' : 'Femenino'} ·{' '}
                    Área: {collaborator.area}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDemographics(v => !v)}
                    className="text-xs font-medium cursor-pointer hover:underline"
                    style={{ color: 'var(--primary)' }}
                  >
                    {showDemographics
                      ? 'Ocultar datos complementarios'
                      : 'Editar datos demográficos (lateralidad, discapacidad...)'}
                  </button>
                </div>

                {showDemographics && (
                  <div
                    className="grid grid-cols-2 md:grid-cols-5 gap-2.5 p-3 rounded-lg border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <Field label="Religión">
                      <Select value={h.religion} onChange={v => patchH({ religion: v })} options={HCU077_RELIGIONES} />
                    </Field>
                    <Field label="Lateralidad">
                      <Select value={h.lateralidad} onChange={v => patchH({ lateralidad: v })} options={HCU077_LATERALIDAD} />
                    </Field>
                    <Field label="Orientación sexual">
                      <Select
                        value={h.orientacionSexual}
                        onChange={v => patchH({ orientacionSexual: v })}
                        options={HCU077_ORIENTACION}
                      />
                    </Field>
                    <Field label="Identidad de género">
                      <Select
                        value={h.identidadGenero}
                        onChange={v => patchH({ identidadGenero: v })}
                        options={HCU077_IDENTIDAD}
                      />
                    </Field>
                    <Field label="Discapacidad">
                      <SiNoToggle
                        value={h.discapacidad.tiene}
                        onChange={v => patchH({ discapacidad: { ...h.discapacidad, tiene: v } })}
                      />
                    </Field>
                    {h.discapacidad.tiene === 'SI' && (
                      <>
                        <Field label="Tipo de discapacidad">
                          <TextInput
                            value={h.discapacidad.tipo}
                            onChange={v => patchH({ discapacidad: { ...h.discapacidad, tipo: v } })}
                          />
                        </Field>
                        <Field label="Porcentaje (%)">
                          <TextInput
                            type="number"
                            value={h.discapacidad.porcentaje}
                            onChange={v => patchH({ discapacidad: { ...h.discapacidad, porcentaje: v } })}
                          />
                        </Field>
                      </>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  {(isIngreso || isRetiro) && (
                    <Field label={isRetiro ? 'Fecha de inicio de labores' : 'Fecha de ingreso al trabajo'}>
                      <TextInput type="date" value={fechaIngresoTrabajo} onChange={setFechaIngresoTrabajo} className="mono" />
                    </Field>
                  )}
                  <Field label="Puesto de trabajo">
                    <TextInput value={puestoEvaluado} onChange={setPuestoEvaluado} />
                    {collaboratorOccupationEntry && (
                      <p className="text-[10.5px] mt-1 leading-snug" style={{ color: 'var(--muted-foreground)' }}>
                        Actividad: {collaboratorOccupationEntry.name}
                      </p>
                    )}
                  </Field>
                  <ReadOnly label="Área de trabajo" value={collaborator.area} />
                  <Field label="Actividades relevantes al puesto" className={isIngreso || isRetiro ? '' : 'md:col-span-2'}>
                    <TextInput
                      value={actividadesPuesto}
                      onChange={setActividadesPuesto}
                      placeholder="Describa las actividades del puesto a ocupar"
                    />
                  </Field>
                </div>
              </section>

              {isReintegro && (
                <Panel>
                  <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
                    Datos del reintegro (HCU-079 · sección A)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <Field label="Fecha del último día laboral">
                      <TextInput type="date" value={fechaUltimoDiaLaboral} onChange={setFechaUltimoDiaLaboral} className="mono" />
                    </Field>
                    <Field label="Fecha de reingreso">
                      <TextInput type="date" value={fechaReingreso} onChange={setFechaReingreso} className="mono" />
                    </Field>
                    <Field label={`Total (días)${diasAusencia ? '' : ` · calculado: ${diasAusenciaCalc}`}`}>
                      <TextInput
                        type="number"
                        value={diasAusencia ? String(diasAusencia) : ''}
                        onChange={v => setDiasAusencia(Number(v))}
                        placeholder={String(diasAusenciaCalc)}
                      />
                    </Field>
                    <Field label="Causa de salida *">
                      <TextInput
                        value={motivoAusencia}
                        onChange={setMotivoAusencia}
                        placeholder="Enfermedad común, accidente, maternidad, vacaciones…"
                      />
                    </Field>
                  </div>
                </Panel>
              )}

              {isRetiro && (
                <Panel>
                  <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
                    Datos del retiro (HCU-080 · sección A)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Field label="Fecha de salida (último día laboral)">
                      <TextInput type="date" value={fechaUltimoDiaLaboral} onChange={setFechaUltimoDiaLaboral} className="mono" />
                    </Field>
                    <ReadOnly label="Tiempo en el puesto (meses)" value={String(tiempoTrabajoMeses)} mono />
                    <Field label="Declaración de estado de salud al egreso">
                      <TextInput value={declaracionSaludEgreso} onChange={setDeclaracionSaludEgreso} />
                    </Field>
                  </div>
                </Panel>
              )}

              {has('motivo') && (
                <section className="space-y-3">
                  <SectionHeader
                    letter={L.motivo}
                    title={isReintegro ? 'Motivo de consulta y condición de reintegro' : 'Motivo de consulta'}
                    hint="Anotar la causa en la versión del informante"
                  />
                  <TextArea value={motivoConsulta} onChange={setMotivoConsulta} rows={2} />
                </section>
              )}

              {evaluationType === 'PERIODICO' && (
                <Panel>
                  <Field label="Seguimiento y cambios respecto a la evaluación anterior">
                    <TextArea
                      value={seguimientoCambios}
                      onChange={setSeguimientoCambios}
                      placeholder="Novedades clínicas, cambios de hábitos, exposición o puesto desde el último control"
                    />
                  </Field>
                </Panel>
              )}

              {isReintegro && (
                <Panel>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label="Respaldo / certificado IESS-MSP de la ausencia">
                      <TextInput value={certificadoRespaldoIess} onChange={setCertificadoRespaldoIess} placeholder="N/A" />
                    </Field>
                    <Field label="Recuperación y necesidad de adaptación del puesto">
                      <TextInput value={requiereAdaptacionPuesto} onChange={setRequiereAdaptacionPuesto} />
                    </Field>
                  </div>
                </Panel>
              )}
            </>
          )}

          {/* ═════════ C–E ═════════ */}
          {activeSection === 'ce' && (
            <>
              {!editAntecedentes && prev ? (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                      <History className="w-4 h-4" />
                      Antecedentes registrados del colaborador (desde {prev.folio})
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditAntecedentes(true)}
                      className="px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      style={{ borderColor: 'var(--primary)', color: 'var(--primary)', background: 'var(--card)' }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Actualizar antecedentes
                    </button>
                  </div>
                  <Hcu077AntecedentsDetail femo={prev} collaborator={collaborator} />
                  <PeriodSpecificAntecedents variant={evaluationType} h={h} patchH={patchH} letter={L.antPersonales} />
                </section>
              ) : (
                <AntecedentesEditor
                  collaborator={collaborator}
                  h={h}
                  patchH={patchH}
                  antecedentesClinicos={antecedentesClinicos}
                  setAntecedentesClinicos={setAntecedentesClinicos}
                  antecedentesQuirurgicos={antecedentesQuirurgicos}
                  setAntecedentesQuirurgicos={setAntecedentesQuirurgicos}
                  antecedentesFamiliares={antecedentesFamiliares}
                  setAntecedentesFamiliares={setAntecedentesFamiliares}
                  toggleIn={toggleIn}
                  variant={evaluationType}
                  letters={L}
                />
              )}
            </>
          )}

          {/* ═════════ F–I ═════════ */}
          {activeSection === 'fi' && (
            <>
              {has('riesgos') && (
              <section className="space-y-3">
                <SectionHeader
                  letter={L.riesgos}
                  title="Factores de riesgo del puesto de trabajo actual"
                  hint="Marque los que aplican"
                />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(Object.entries(RISK_FACTOR_OPTIONS) as [keyof RiskFactorSelection, readonly string[]][]).map(
                    ([group, options]) => (
                      <div
                        key={group}
                        className="rounded-xl border p-3 space-y-1.5"
                        style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                      >
                        <p className="text-[11px] font-extrabold uppercase" style={{ color: 'var(--primary)' }}>
                          {RISK_GROUP_LABEL[group]}
                        </p>
                        {options.map(opt => (
                          <CheckChip
                            key={opt}
                            checked={factoresRiesgo[group].includes(opt)}
                            onToggle={() => toggleRisk(group, opt)}
                          >
                            {opt}
                          </CheckChip>
                        ))}
                      </div>
                    ),
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  <Field label="Tiempo de trabajo en el puesto (meses)">
                    <TextInput
                      type="number"
                      value={h.riesgoTiempoTrabajoMeses ?? (isRetiro ? String(tiempoTrabajoMeses) : '')}
                      onChange={v => patchH({ riesgoTiempoTrabajoMeses: v })}
                    />
                  </Field>
                  <Field label="Medidas preventivas" className="md:col-span-3">
                    <TextInput
                      value={h.medidasPreventivas ?? ''}
                      onChange={v => patchH({ medidasPreventivas: v })}
                      placeholder="Controles de ingeniería, administrativos y EPP en uso"
                    />
                  </Field>
                </div>
              </section>
              )}

              {has('extralaborales') && (
              <section className="space-y-3">
                <SectionHeader letter={L.extralaborales} title="Actividades extra laborales" />
                <TextArea
                  value={h.actividadesExtraLaborales}
                  onChange={v => patchH({ actividadesExtraLaborales: v })}
                  placeholder="Deportes, segundo empleo, pasatiempos con exposición a riesgos…"
                />
              </section>
              )}

              {has('enfActual') && (
              <section className="space-y-3">
                <SectionHeader letter={L.enfActual} title="Enfermedad actual" />
                <TextArea
                  value={enfermedadActual}
                  onChange={setEnfermedadActual}
                  placeholder="Asintomático / describa la sintomatología actual"
                />
              </section>
              )}

              {has('revision') && (
              <section className="space-y-3">
                <SectionHeader
                  letter={L.revision}
                  title="Revisión actual de órganos y sistemas"
                  hint="Marque si existe patología y describa abajo con el numeral"
                />
                <div className="grid grid-cols-2 md:grid-cols-5 gap-1.5">
                  {HCU077_ORGANOS_SISTEMAS.map(o => (
                    <CheckChip
                      key={o.id}
                      checked={h.revisionOrganos.includes(o.id)}
                      onToggle={() => patchH({ revisionOrganos: toggleIn(h.revisionOrganos, o.id) })}
                    >
                      {o.id}. {o.label}
                    </CheckChip>
                  ))}
                </div>
                <TextArea
                  value={h.revisionOrganosDescripcion}
                  onChange={v => patchH({ revisionOrganosDescripcion: v })}
                  placeholder={
                    h.revisionOrganos.length > 0
                      ? `Describa los hallazgos de: ${h.revisionOrganos.join(', ')}`
                      : 'Sin patología referida'
                  }
                />
              </section>
              )}
            </>
          )}

          {/* ═════════ J–K ═════════ */}
          {activeSection === 'jk' && (
            <>
              <section className="space-y-3">
                <SectionHeader
                  letter={L.vitales}
                  title="Constantes vitales y antropometría"
                  hint="Obligatorio en todas las fichas"
                />
                {!vitalsOk && (
                  <p className="text-[11px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Complete presión arterial (ej. 120/80), FC, FR, temperatura, saturación, peso y talla.
                  </p>
                )}
                <VitalSignsInputBlock vitals={signosVitales} onChange={setSignosVitales} />
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex-1 min-w-[260px]">
                    <SectionHeader
                      letter={L.examenFisico}
                      title="Examen físico regional"
                      hint="Marque solo lo que tiene patología; lo no marcado es normal"
                    />
                  </div>
                  {h.examenFisicoRegional.length > 0 && (
                    <button
                      type="button"
                      onClick={() => patchH({ examenFisicoRegional: [] })}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer"
                      style={{ borderColor: 'var(--border)', background: 'var(--card)' }}
                    >
                      Limpiar ({h.examenFisicoRegional.length}) · todo normal
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {HCU077_REGIONES.map(reg => {
                    const regionMarked = reg.items.some(it => h.examenFisicoRegional.includes(it.key))
                    return (
                      <div
                        key={reg.num}
                        className="rounded-xl border p-2.5 space-y-1"
                        style={{
                          background: 'var(--background)',
                          borderColor: regionMarked ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <p className="text-[11px] font-extrabold" style={{ color: 'var(--primary)' }}>
                          {reg.num}. {reg.label}
                        </p>
                        {reg.items.map(it => {
                          const checked = h.examenFisicoRegional.includes(it.key)
                          return (
                            <label
                              key={it.key}
                              className="flex items-center gap-2 text-[11.5px] cursor-pointer py-0.5"
                              style={{ fontWeight: checked ? 700 : 500, color: checked ? 'var(--accent)' : undefined }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  patchH({ examenFisicoRegional: toggleIn(h.examenFisicoRegional, it.key) })
                                }
                                className="accent-[#E06F1C]"
                              />
                              {it.key.slice(reg.num.length)}. {it.label}
                            </label>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
                <Field label="Observaciones del examen físico (describa con el numeral, ej. 10c dolor lumbar)">
                  <TextArea
                    value={h.examenFisicoObservaciones}
                    onChange={v => patchH({ examenFisicoObservaciones: v })}
                    rows={3}
                    placeholder={
                      h.examenFisicoRegional.length > 0
                        ? `Hallazgos en: ${h.examenFisicoRegional.join(', ')}`
                        : 'Examen físico regional sin patología aparente'
                    }
                  />
                </Field>
              </section>
            </>
          )}

          {/* ═════════ L–M ═════════ */}
          {activeSection === 'lm' && (
            <>
              <section className="space-y-3">
                <SectionHeader
                  letter={L.examenes}
                  title="Resultados de exámenes generales y específicos"
                  hint="Imagen, laboratorio y otros, de acuerdo al riesgo y puesto"
                />
                {linkedOrder && (
                  <p className="text-[11px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resultados sincronizados de la orden {linkedOrder.folio}
                  </p>
                )}
                {evaluationType === 'REINTEGRO' && resultadosExamenes.length === 0 && (
                  <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    En el reintegro no se exigen exámenes de laboratorio; puede registrar alguno externo si lo trae.
                  </p>
                )}

                <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ background: 'var(--muted)' }}>
                        <th className="text-left px-3 py-2 font-bold w-[32%]">Examen</th>
                        <th className="text-left px-3 py-2 font-bold w-[140px]">Fecha</th>
                        <th className="text-left px-3 py-2 font-bold">Resultado</th>
                        <th className="text-left px-3 py-2 font-bold w-[110px]">Estado</th>
                        <th className="text-left px-2 py-2 font-bold w-[96px]">Informe</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {resultadosExamenes.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-3 py-4 text-center" style={{ color: 'var(--muted-foreground)' }}>
                            Sin exámenes cargados. Agregue resultados externos abajo.
                          </td>
                        </tr>
                      )}
                      {resultadosExamenes.map((ex, i) => {
                        const level = ex.alertLevel ?? evaluateExamResult(ex.examCode, ex.resultValue).alertLevel
                        const meta = ALERT_LEVEL_META[level]
                        return (
                          <tr key={`${ex.examCode}-${i}`} className="border-t" style={{ borderColor: 'var(--border)' }}>
                            <td className="px-3 py-1.5">
                              <p className="font-bold leading-tight flex items-center gap-1.5">
                                {ex.examName}
                                {ex.entryMode === 'OCR_FOTO' && (
                                  <Camera className="w-3 h-3" style={{ color: 'var(--muted-foreground)' }} />
                                )}
                              </p>
                              <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                                <span className="mono">{ex.examCode}</span> · Ref: {ex.referenceRange}
                              </p>
                            </td>
                            <td className="px-3 py-1.5">
                              <input
                                type="date"
                                value={ex.date?.slice(0, 10) ?? ''}
                                onChange={e => updateExamRow(i, { date: e.target.value })}
                                className={`${inputCls} mono`}
                                style={fieldStyle}
                              />
                            </td>
                            <td className="px-3 py-1.5">
                              <input
                                value={ex.resultValue}
                                onChange={e => updateExamRow(i, { resultValue: e.target.value })}
                                placeholder="Ingrese el resultado"
                                className={inputCls}
                                style={fieldStyle}
                              />
                            </td>
                            <td className="px-3 py-1.5">
                              {ex.examCode === 'EXT-01' ? (
                                <select
                                  value={ex.interpretation === 'ALTERADO' ? 'ALTERADO' : 'NORMAL'}
                                  onChange={e => {
                                    const v = e.target.value as 'NORMAL' | 'ALTERADO'
                                    updateExamRow(i, {
                                      interpretation: v,
                                      alertLevel: v === 'ALTERADO' ? 'MEDIO' : 'NORMAL',
                                    })
                                  }}
                                  className={inputCls}
                                  style={fieldStyle}
                                >
                                  <option value="NORMAL">Normal</option>
                                  <option value="ALTERADO">Alterado</option>
                                </select>
                              ) : (
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${meta.badgeClass}`}>
                                  {meta.short}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1.5">
                              {(() => {
                                const doc = findExamDocument(ex)
                                if (doc) {
                                  return (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setViewingDoc({ doc, title: ex.examName })}
                                        className="px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-[var(--primary-soft)]"
                                        style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}
                                        title={`${doc.scope === 'ORDEN' ? 'Informe completo de la orden' : 'Informe del examen'} · ${doc.fileName}`}
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        Ver
                                      </button>
                                      {ex.attachment && (
                                        <button
                                          type="button"
                                          onClick={() => updateExamRow(i, { attachment: undefined })}
                                          className="p-0.5 rounded cursor-pointer"
                                          style={{ color: 'var(--muted-foreground)' }}
                                          title="Quitar adjunto"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )
                                }
                                return (
                                  <label
                                    className="px-2 py-1 rounded-lg border border-dashed text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:border-[#273E97]"
                                    style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                                    title="Adjuntar PDF o foto del informe"
                                  >
                                    <Paperclip className="w-3.5 h-3.5" />
                                    Adjuntar
                                    <input
                                      type="file"
                                      accept="application/pdf,image/*"
                                      className="hidden"
                                      onChange={e => {
                                        const f = e.target.files?.[0]
                                        if (f) void attachToExamRow(i, f)
                                        e.target.value = ''
                                      }}
                                    />
                                  </label>
                                )
                              })()}
                            </td>
                            <td className="px-1">
                              <button
                                type="button"
                                onClick={() => setResultadosExamenes(p => p.filter((_, j) => j !== i))}
                                className="p-1 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
                                title="Quitar examen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                      <tr className="border-t" style={{ borderColor: 'var(--border)', background: 'var(--muted)' }}>
                        <td className="px-3 py-1.5">
                          <input
                            value={newManualExam.examName}
                            onChange={e => setNewManualExam(p => ({ ...p, examName: e.target.value }))}
                            placeholder="+ Examen externo (ej. HbA1c, Rx tórax)"
                            className={inputCls}
                            style={fieldStyle}
                          />
                        </td>
                        <td className="px-3 py-1.5 text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                          {evaluationDate}
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            value={newManualExam.resultValue}
                            onChange={e => setNewManualExam(p => ({ ...p, resultValue: e.target.value }))}
                            onKeyDown={e => e.key === 'Enter' && addManualExamResult()}
                            placeholder="Resultado"
                            className={inputCls}
                            style={fieldStyle}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <select
                            value={newManualExam.interpretation}
                            onChange={e =>
                              setNewManualExam(p => ({ ...p, interpretation: e.target.value as 'NORMAL' | 'ALTERADO' }))
                            }
                            className={inputCls}
                            style={fieldStyle}
                          >
                            <option value="NORMAL">Normal</option>
                            <option value="ALTERADO">Alterado</option>
                          </select>
                        </td>
                        <td />
                        <td className="px-1">
                          <button
                            type="button"
                            onClick={addManualExamResult}
                            className="p-1.5 rounded-lg text-white cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                            title="Añadir examen"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {linkedOrder?.scannedPhotos && linkedOrder.scannedPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {linkedOrder.scannedPhotos.map(photo => (
                      <a
                        key={photo.id}
                        href={photo.dataUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 p-1.5 rounded-lg border text-[11px] font-semibold"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                      >
                        <img src={photo.dataUrl} alt={photo.fileName} className="w-8 h-8 rounded object-cover" />
                        <span className="truncate max-w-[140px]">{photo.fileName}</span>
                      </a>
                    ))}
                  </div>
                )}

                {/* Novedades detectadas en los resultados */}
                {examsWithFindings.length > 0 && (
                  <div
                    className="rounded-xl border p-3.5 space-y-2.5"
                    style={{ background: 'var(--accent-soft)', borderColor: 'rgba(224, 111, 28, 0.35)' }}
                  >
                    <p className="font-extrabold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                      <AlertTriangle className="w-4 h-4" />
                      Novedades en los resultados ({examsWithFindings.length}) · marque las que desea registrar
                    </p>
                    {examsWithFindings.map(ex => {
                      const key = novedadKey(ex)
                      const nov = h.novedadesLaboratorio.find(n => novedadKey(n) === key)
                      const level = ex.alertLevel ?? evaluateExamResult(ex.examCode, ex.resultValue).alertLevel
                      const suggested =
                        ex.suggestedCie10 && ex.suggestedCie10.length > 0
                          ? ex.suggestedCie10
                          : evaluateExamResult(ex.examCode, ex.resultValue).suggestedCie10
                      return (
                        <div
                          key={key}
                          className="rounded-lg border p-2.5 space-y-1.5"
                          style={{ background: 'var(--card)', borderColor: nov ? 'var(--accent)' : 'var(--border)' }}
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!nov}
                              onChange={() => toggleNovedad(ex)}
                              className="accent-[#E06F1C]"
                            />
                            <span className="font-bold">{ex.examName}</span>
                            <span className="mono">{ex.resultValue}</span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${ALERT_LEVEL_META[level].badgeClass}`}
                            >
                              {ALERT_LEVEL_META[level].short}
                            </span>
                          </label>
                          {nov && (
                            <input
                              value={nov.nota}
                              onChange={e =>
                                patchH({
                                  novedadesLaboratorio: h.novedadesLaboratorio.map(n =>
                                    novedadKey(n) === key ? { ...n, nota: e.target.value } : n,
                                  ),
                                })
                              }
                              placeholder="Nota del médico sobre esta novedad"
                              className={inputCls}
                              style={fieldStyle}
                            />
                          )}
                          {suggested.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {suggested.map(code => {
                                const entry = findCie(code)
                                const added = diagnosticos.some(d => d.code === code)
                                return (
                                  <button
                                    key={code}
                                    type="button"
                                    disabled={added || !entry}
                                    onClick={() => entry && addCieDiagnosis(entry)}
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-md border cursor-pointer disabled:opacity-50"
                                    style={{ borderColor: 'var(--primary)', color: 'var(--primary)', background: 'var(--card)' }}
                                  >
                                    {added ? `✓ ${code} en diagnóstico` : `+ Diagnóstico ${code}`}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <Field label="Observaciones de los resultados">
                  <div className="space-y-1.5">
                    <TextArea
                      value={h.resultadosObservaciones}
                      onChange={v => patchH({ resultadosObservaciones: v })}
                      rows={2}
                      placeholder="Interpretación del médico sobre los exámenes"
                    />
                    {h.novedadesLaboratorio.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          patchH({
                            resultadosObservaciones: [
                              h.resultadosObservaciones.trim(),
                              ...h.novedadesLaboratorio.map(n => `${n.examName}: ${n.resultValue}${n.nota ? ` — ${n.nota}` : ''}`),
                            ]
                              .filter(Boolean)
                              .join('\n'),
                          })
                        }
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer"
                        style={{ borderColor: 'var(--accent)', color: 'var(--accent)', background: 'var(--card)' }}
                      >
                        Copiar novedades marcadas a observaciones
                      </button>
                    )}
                  </div>
                </Field>
              </section>

              <section className="space-y-3">
                <SectionHeader letter={L.diagnostico} title="Diagnóstico" hint="PRE = presuntivo · DEF = definitivo" />
                <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ background: 'var(--muted)' }}>
                        <th className="px-2 py-2 w-8">#</th>
                        <th className="text-left px-3 py-2 font-bold">Descripción</th>
                        <th className="px-3 py-2 font-bold w-[80px]">CIE</th>
                        <th className="px-2 py-2 font-bold w-[48px]">PRE</th>
                        <th className="px-2 py-2 font-bold w-[48px]">DEF</th>
                        <th className="px-2 py-2 font-bold w-[80px]" title="Relacionado con exposición laboral">
                          Laboral
                        </th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {diagnosticos.map((dx, idx) => (
                        <tr key={`${dx.code}-${idx}`} className="border-t" style={{ borderColor: 'var(--border)' }}>
                          <td className="px-2 py-1.5 text-center font-bold">{idx + 1}</td>
                          <td className="px-3 py-1.5">
                            <input
                              value={dx.description}
                              onChange={e => updateDiagnosis(idx, { description: e.target.value })}
                              className={inputCls}
                              style={fieldStyle}
                            />
                          </td>
                          <td className="px-3 py-1.5 text-center mono font-extrabold" style={{ color: 'var(--primary)' }}>
                            {dx.code}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={dx.type === 'PRESUNTIVO'}
                              onChange={() => updateDiagnosis(idx, { type: 'PRESUNTIVO' })}
                              className="w-4 h-4 accent-[#273E97] cursor-pointer"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={dx.type === 'DEFINITIVO'}
                              onChange={() => updateDiagnosis(idx, { type: 'DEFINITIVO' })}
                              className="w-4 h-4 accent-[#273E97] cursor-pointer"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={dx.relatedToWork}
                              onChange={e => updateDiagnosis(idx, { relatedToWork: e.target.checked })}
                              className="w-4 h-4 accent-[#E06F1C] cursor-pointer"
                            />
                          </td>
                          <td className="px-1">
                            <button
                              type="button"
                              onClick={() => setDiagnosticos(p => p.filter((_, i) => i !== idx))}
                              className="p-1 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {diagnosticos.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-3 py-3 text-center" style={{ color: 'var(--muted-foreground)' }}>
                            Agregue al menos un diagnóstico desde el buscador CIE-10.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}>
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--muted-foreground)' }}
                    />
                    <input
                      value={cieQuery}
                      onFocus={ensureCieLoaded}
                      onChange={e => {
                        ensureCieLoaded()
                        setCieQuery(e.target.value)
                      }}
                      placeholder="Buscar en el CIE-10 del MSP por código o nombre (ej. E78.5, hipertensión, lumbago)…"
                      className="w-full pl-8 pr-9 py-2 rounded-lg border text-xs"
                      style={fieldStyle}
                    />
                    {cieState === 'loading' && (
                      <Loader2
                        className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 animate-spin"
                        style={{ color: 'var(--muted-foreground)' }}
                      />
                    )}
                  </div>
                  <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                    {cieState === 'error'
                      ? 'No se pudo cargar el catálogo CIE-10 del MSP; se muestran solo los códigos frecuentes.'
                      : !cieList
                        ? 'Cargando catálogo CIE-10 oficial del MSP…'
                        : cieQuery.trim()
                          ? `Resultados del catálogo CIE-10 oficial del MSP (${cieForPatient.length.toLocaleString('es-EC')} códigos aplicables a ${collaborator.sexo === 'F' ? 'mujer' : 'hombre'}).`
                          : `Abajo: 10 códigos frecuentes en salud ocupacional. Escriba para buscar entre los ${cieForPatient.length.toLocaleString('es-EC')} códigos del catálogo CIE-10 oficial del MSP.`}
                  </p>
                  <div className="max-h-52 overflow-y-auto space-y-1">
                    {cieResults.map(item => {
                      const already = diagnosticos.some(d => d.code === item.code)
                      return (
                        <button
                          key={item.code}
                          type="button"
                          disabled={already}
                          onClick={() => addCieDiagnosis(item)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg border text-[11.5px] flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 hover:border-[#273E97]"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          <span className="truncate">
                            <strong className="mono mr-1.5" style={{ color: 'var(--primary)' }}>
                              {item.code}
                            </strong>
                            {item.description}
                          </span>
                          <span className="text-[10px] font-bold shrink-0" style={{ color: 'var(--accent)' }}>
                            {already ? 'Agregado' : '+ Añadir'}
                          </span>
                        </button>
                      )
                    })}
                    {cieQuery.trim() && cieResults.length === 0 && cieState !== 'loading' && (
                      <p className="text-[11px] px-1" style={{ color: 'var(--muted-foreground)' }}>
                        Sin coincidencias para “{cieQuery}”.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ═════════ N–Q ═════════ */}
          {activeSection === 'nq' && (
            <>
              {has('aptitud') && (
                <section className="space-y-3">
                  <SectionHeader
                    letter={L.aptitud}
                    title={isRetiro ? 'Aptitud médica (certificado HCU-081 · sección C)' : 'Aptitud médica para el trabajo'}
                    hint={
                      isPeriodico
                        ? 'La ficha periódica se archiva en la historia clínica (sin certificado)'
                        : 'Alimenta el certificado de aptitud HCU-081'
                    }
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(['APTO', 'APTO_OBSERVACION', 'APTO_LIMITACIONES', 'NO_APTO'] as const).map(st => {
                      const meta = APTITUDE_META[st]
                      const selected = aptitud === st
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setAptitud(st)}
                          className="p-3 rounded-xl border-2 text-center cursor-pointer transition-colors flex items-center justify-center gap-2"
                          style={{
                            background: selected ? meta.bgPrint : 'var(--background)',
                            borderColor: selected ? meta.color : 'var(--border)',
                            color: selected ? meta.color : 'var(--foreground)',
                          }}
                        >
                          <span
                            className="w-4 h-4 rounded border-2 flex items-center justify-center text-[10px] font-black"
                            style={{ borderColor: selected ? meta.color : 'var(--border)' }}
                          >
                            {selected ? '✕' : ''}
                          </span>
                          <span className="font-extrabold text-xs">{meta.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  <div className={`grid grid-cols-1 gap-3 ${isReintegro ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                    <Field label="Observación">
                      <TextArea
                        value={h.aptitudObservacion}
                        onChange={v => patchH({ aptitudObservacion: v })}
                        placeholder="Ej. Control de perfil lipídico en 3 meses"
                      />
                    </Field>
                    <Field
                      label={`Limitación${aptitud === 'APTO_LIMITACIONES' || aptitud === 'NO_APTO' ? ' *' : ''} (visible en el certificado)`}
                    >
                      <TextArea
                        value={detalleLimitaciones}
                        onChange={setDetalleLimitaciones}
                        placeholder="Ej. Evitar cargas mayores a 15 kg"
                      />
                    </Field>
                    {isReintegro && (
                      <Field label="Reubicación">
                        <TextArea
                          value={h.aptitudReubicacion ?? ''}
                          onChange={v => patchH({ aptitudReubicacion: v })}
                          placeholder="Ej. Reubicar temporalmente a puesto administrativo por 30 días"
                        />
                      </Field>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <Field label="Próximo control">
                      <select
                        value={periodicidadControlMeses}
                        onChange={e => setPeriodicidadControlMeses(Number(e.target.value))}
                        className={inputCls}
                        style={fieldStyle}
                      >
                        <option value={3}>Cada 3 meses</option>
                        <option value={6}>Cada 6 meses</option>
                        <option value={12}>Cada 12 meses (anual)</option>
                      </select>
                    </Field>
                    <Field label={`EPP recomendado (${eppRecomendado.length})`} className="md:col-span-3">
                      <div className="flex flex-wrap gap-1.5">
                        {EPP_OPTIONS.map(epp => {
                          const active = eppRecomendado.includes(epp)
                          return (
                            <button
                              key={epp}
                              type="button"
                              onClick={() => setEppRecomendado(p => (active ? p.filter(x => x !== epp) : [...p, epp]))}
                              className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                              style={{
                                background: active ? 'var(--primary-soft)' : 'var(--card)',
                                borderColor: active ? 'var(--primary)' : 'var(--border)',
                                color: active ? 'var(--primary)' : 'var(--foreground)',
                              }}
                            >
                              {active ? '✓ ' : '+ '}
                              {epp}
                            </button>
                          )
                        })}
                      </div>
                    </Field>
                  </div>
                </section>
              )}

              {evaluationType === 'RETIRO' && (
                <section className="space-y-3">
                  <SectionHeader
                    letter={L.retiro}
                    title="Evaluación médica de retiro"
                    hint="HCU-080 sección G · se imprime en el certificado HCU-081 sección D"
                  />
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                    {(
                      [
                        {
                          key: 'realizada',
                          label: 'El usuario se realizó la evaluación médica de retiro',
                          options: [
                            ['SI', 'Sí'],
                            ['NO', 'No'],
                          ],
                        },
                        {
                          key: 'condicionDiagnostico',
                          label: 'Condición del diagnóstico',
                          options: [
                            ['PRESUNTIVA', 'Presuntiva'],
                            ['DEFINITIVA', 'Definitiva'],
                            ['NO_APLICA', 'No aplica'],
                          ],
                        },
                        {
                          key: 'relacionadaTrabajo',
                          label: 'La condición de salud está relacionada con el trabajo',
                          options: [
                            ['SI', 'Sí'],
                            ['NO', 'No'],
                            ['NO_APLICA', 'No aplica'],
                          ],
                        },
                      ] as const
                    ).map((row, ri) => {
                      const current = retiroEvaluacion[row.key]
                      const isAuto = retiroManual[row.key] === undefined && row.key !== 'realizada'
                      return (
                        <div
                          key={row.key}
                          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${ri > 0 ? 'border-t' : ''}`}
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <span className="font-semibold">
                            {row.label}
                            {isAuto && (
                              <span className="ml-1.5 text-[10px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
                                (sugerido por los diagnósticos)
                              </span>
                            )}
                          </span>
                          <div className="flex gap-1.5">
                            {row.options.map(([val, txt]) => {
                              const on = current === val
                              return (
                                <label
                                  key={val}
                                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer text-[11.5px]"
                                  style={{
                                    background: on ? 'var(--primary-soft)' : 'var(--card)',
                                    borderColor: on ? 'var(--primary)' : 'var(--border)',
                                    fontWeight: on ? 700 : 500,
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={on}
                                    onChange={() => setRetiroManual(p => ({ ...p, [row.key]: val }))}
                                    className="accent-[#273E97]"
                                  />
                                  {txt}
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <Field label="Observaciones de la evaluación de retiro">
                    <TextArea
                      value={retiroEvaluacion.observaciones}
                      onChange={v => setRetiroManual(p => ({ ...p, observaciones: v }))}
                      placeholder="Estado de salud al egreso, condiciones que requieren seguimiento…"
                    />
                  </Field>
                </section>
              )}

              <section className="space-y-3">
                <SectionHeader letter={L.recomendaciones} title="Recomendaciones, tratamiento y próximo control" />
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-3">
                    <Field label="Indicaciones médicas y preventivas">
                      <TextArea
                        value={recomendaciones}
                        onChange={setRecomendaciones}
                        rows={3}
                        placeholder="Indicaciones, tratamiento, medidas preventivas y controles"
                      />
                    </Field>
                  </div>
                  <div>
                    <Field label="Próxima revisión (acuerdo en días)">
                      <select
                        value={String(proximoControlDias)}
                        onChange={e => {
                          const days = Number(e.target.value) || 180
                          setProximoControlDias(days)
                          setPeriodicidadControlMeses(Math.max(1, Math.round(days / 30)))
                        }}
                        className={inputCls}
                        style={fieldStyle}
                      >
                        <option value="15">En 15 días</option>
                        <option value="30">En 30 días</option>
                        <option value="90">En 90 días</option>
                        <option value="180">En 180 días</option>
                        <option value="365">En 365 días</option>
                        {![15, 30, 90, 180, 365].includes(proximoControlDias) && (
                          <option value={String(proximoControlDias)}>
                            En {proximoControlDias} días
                          </option>
                        )}
                      </select>
                    </Field>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <section className="space-y-3 lg:col-span-2">
                  <SectionHeader letter={L.profesional} title="Datos del profesional" hint="Cargado del médico que realiza la ficha" />
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                    <ReadOnly label="Fecha" value={evaluationDate} mono />
                    <Field label="Hora">
                      <TextInput type="time" value={profesionalHora} onChange={setProfesionalHora} className="mono" />
                    </Field>
                    <ReadOnly label="Nombres y apellidos" value={currentUser.name} className="col-span-2" />
                    <ReadOnly label="Código MSP" value={currentUser.mspRegistration ?? 'MSP-1024-88914'} mono />
                    <ReadOnly
                      label="Especialidad"
                      value={currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional'}
                      className="col-span-3"
                    />
                  </div>
                  <div
                    className="rounded-xl border p-3 flex items-start gap-3"
                    style={{ background: 'var(--primary-soft)', borderColor: 'rgba(39, 62, 151, 0.25)' }}
                  >
                    <FileSignature className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
                    <div className="space-y-0.5">
                      <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
                        Firma y sello:{' '}
                        {signatureConfig.mode === 'FIRMA_EC'
                          ? `firma electrónica FirmaEC · ${signatureConfig.signerName}`
                          : 'firma digitalizada (imagen)'}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        Al emitir, la ficha{requiresAptitudeStep ? ' y el certificado de aptitud' : ''} se abren en vista
                        previa para firmarlos electrónicamente con su certificado .p12.
                      </p>
                    </div>
                  </div>
                </section>

                <section className="space-y-3">
                  <SectionHeader letter={L.firma} title="Firma del usuario" />
                  <div
                    className="rounded-xl border-2 border-dashed p-4 h-[120px] flex items-center justify-center text-center text-[11px]"
                    style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                  >
                    El colaborador firma en la ficha impresa o con el pad de firma en la vista previa.
                  </div>
                </section>
              </div>

              {requiresAptitudeStep && (
                <div className="rounded-xl border p-3.5 space-y-2" style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}>
                  <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                    <ShieldCheck className="w-4 h-4" />
                    Anexos obligatorios AM 00025-2025
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentimientoTitular}
                      onChange={e => setConsentimientoTitular(e.target.checked)}
                      className="accent-[#273E97]"
                    />
                    Autorización del titular / consentimiento informado firmado
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acuerdoConfidencialidad}
                      onChange={e => setAcuerdoConfidencialidad(e.target.checked)}
                      className="accent-[#273E97]"
                    />
                    Acuerdo de confidencialidad (LOPDP — el empleador recibe únicamente el certificado de aptitud)
                  </label>
                </div>
              )}
            </>
          )}
        </div>

        {/* Pie */}
        <div
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <div className="text-[11px] min-w-0 flex-1" style={{ color: 'var(--muted-foreground)' }}>
            {isLast && missing.length > 0 ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="font-bold" style={{ color: 'var(--accent)' }}>
                  Falta para emitir:
                </span>
                {missing.map(m => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => setActiveSection(m.section)}
                    className="underline cursor-pointer"
                  >
                    {m.label}
                  </button>
                ))}
              </span>
            ) : (
              <>
                Médico responsable: <strong style={{ color: 'var(--foreground)' }}>{currentUser.name}</strong> (
                {currentUser.mspRegistration ?? 'MSP-1024-88914'})
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSubmit('BORRADOR')}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
            >
              Guardar borrador
            </button>
            {sectionIdx > 0 && (
              <button
                type="button"
                onClick={() => setActiveSection(sections[sectionIdx - 1].id)}
                className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Anterior
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                onClick={() => setActiveSection(sections[sectionIdx + 1].id)}
                className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-2 cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Siguiente: {sections[sectionIdx + 1].label.split('·')[0].trim()}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={missing.length > 0}
                onClick={() => handleSubmit('EMITIDO')}
                className="px-5 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'var(--primary)' }}
              >
                {requiresAptitudeStep ? <FileCheck2 className="w-4 h-4" /> : <ClipboardCheck className="w-4 h-4" />}
                {requiresAptitudeStep
                  ? evaluationType === 'RETIRO'
                    ? 'Emitir ficha de retiro y certificado'
                    : 'Emitir ficha y certificado de aptitud'
                  : 'Guardar ficha periódica'}
              </button>
            )}
          </div>
        </div>
      </div>

      {viewingDoc && (
        <DocumentViewerModal
          doc={viewingDoc.doc}
          title={viewingDoc.title}
          onClose={() => setViewingDoc(null)}
        />
      )}
    </div>
  )
}

function ReadOnly({
  label,
  value,
  mono = false,
  className = '',
}: {
  label: string
  value: string
  mono?: boolean
  className?: string
}) {
  return (
    <div className={className}>
      <p className="text-[10.5px] font-bold mb-1" style={{ color: 'var(--muted-foreground)' }}>
        {label}
      </p>
      <p
        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold truncate ${mono ? 'mono' : ''}`}
        style={{ background: 'var(--muted)' }}
        title={value}
      >
        {value || '—'}
      </p>
    </div>
  )
}

// ═══ Lista editable de antecedentes (una fila por enfermedad / cirugía) ═══
function AntecedentesList({
  id,
  title,
  subtitle,
  itemLabel,
  emptyText,
  addLabel,
  suggestions,
  items,
  onChange,
}: {
  id: string
  title: string
  subtitle?: string
  itemLabel: string
  emptyText: string
  addLabel: string
  suggestions: string[]
  items: Hcu077Antecedente[]
  onChange: (v: Hcu077Antecedente[]) => void
}) {
  const listId = `sugerencias-${id}`
  const update = (i: number, patch: Partial<Hcu077Antecedente>) =>
    onChange(items.map((a, j) => (j === i ? { ...a, ...patch } : a)))
  const add = (descripcion = '') => onChange([...items, { descripcion, anio: '', observacion: '' }])
  const unused = suggestions.filter(sg => !items.some(a => a.descripcion.toLowerCase() === sg.toLowerCase()))

  return (
    <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--background)', borderColor: 'var(--border)' }}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
            {title}
            {items.length > 0 && (
              <span className="ml-1.5 text-[10.5px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
                ({items.length})
              </span>
            )}
          </p>
          {subtitle && (
            <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => add()}
          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
          style={{ background: 'var(--primary)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          {addLabel}
        </button>
      </div>

      <datalist id={listId}>
        {suggestions.map(sg => (
          <option key={sg} value={sg} />
        ))}
      </datalist>

      {items.length === 0 ? (
        <p
          className="text-[11px] px-3 py-2 rounded-lg border border-dashed"
          style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
        >
          {emptyText}
        </p>
      ) : (
        <div className="space-y-1.5">
          <div
            className="hidden sm:grid grid-cols-[20px_1fr_72px_1fr_28px] gap-1.5 px-0.5 text-[10px] font-bold"
            style={{ color: 'var(--muted-foreground)' }}
          >
            <span>#</span>
            <span>{itemLabel}</span>
            <span>Año</span>
            <span>Observación / tratamiento</span>
            <span />
          </div>
          {items.map((a, i) => (
            <div key={i} className="grid grid-cols-[20px_1fr_72px_28px] sm:grid-cols-[20px_1fr_72px_1fr_28px] gap-1.5 items-center">
              <span className="text-[11px] font-bold text-center" style={{ color: 'var(--muted-foreground)' }}>
                {i + 1}
              </span>
              <input
                list={listId}
                value={a.descripcion}
                onChange={e => update(i, { descripcion: e.target.value })}
                placeholder={itemLabel}
                autoFocus={!a.descripcion && i === items.length - 1}
                className={inputCls}
                style={fieldStyle}
              />
              <input
                value={a.anio}
                onChange={e => update(i, { anio: e.target.value.replace(/[^0-9]/g, '').slice(0, 4) })}
                placeholder="Año"
                inputMode="numeric"
                className={`${inputCls} mono`}
                style={fieldStyle}
              />
              <input
                value={a.observacion}
                onChange={e => update(i, { observacion: e.target.value })}
                placeholder="Observación"
                className={`${inputCls} col-span-3 sm:col-span-1 order-last sm:order-none col-start-2 sm:col-start-auto`}
                style={fieldStyle}
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
                className="p-1 rounded text-red-500 hover:bg-red-500/10 cursor-pointer justify-self-center"
                title="Quitar"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {unused.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <span className="text-[10px] font-bold mr-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Rápido:
          </span>
          {unused.slice(0, 6).map(sg => (
            <button
              key={sg}
              type="button"
              onClick={() => add(sg)}
              className="px-2 py-0.5 rounded-full border text-[10.5px] font-semibold cursor-pointer hover:border-[#273E97]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
            >
              + {sg}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ═══ Editor de antecedentes C, D y E (HCU-077) ═══
function AntecedentesEditor({
  collaborator,
  h,
  patchH,
  antecedentesClinicos,
  setAntecedentesClinicos,
  antecedentesQuirurgicos,
  setAntecedentesQuirurgicos,
  antecedentesFamiliares,
  setAntecedentesFamiliares,
  toggleIn,
  variant,
  letters,
}: {
  variant: EvaluationType
  letters: Partial<Record<FormBlock, string>>
  collaborator: Collaborator
  h: Hcu077Data
  patchH: (p: Partial<Hcu077Data>) => void
  antecedentesClinicos: Hcu077Antecedente[]
  setAntecedentesClinicos: (v: Hcu077Antecedente[]) => void
  antecedentesQuirurgicos: Hcu077Antecedente[]
  setAntecedentesQuirurgicos: (v: Hcu077Antecedente[]) => void
  antecedentesFamiliares: string
  setAntecedentesFamiliares: (v: string) => void
  toggleIn: (list: string[], id: string) => string[]
}) {
  // HCU-078 no repite antecedentes reproductivos ni empleos anteriores; HCU-080 solo pide clínicos,
  // quirúrgicos, accidentes de trabajo y enfermedades profesionales.
  const full = variant === 'INGRESO' || variant === 'REINTEGRO'
  const go = full ? h.ginecoObstetricos : undefined
  const rm = full ? h.reproductivosMasculinos : undefined
  const showHabitos = variant !== 'RETIRO'
  const showFamiliares = variant !== 'RETIRO'

  function examRow(label: string, value: Hcu077ExamenPrevio, onChange: (v: Hcu077ExamenPrevio) => void) {
    return (
      <tr className="border-t" style={{ borderColor: 'var(--border)' }}>
        <td className="px-3 py-1.5 font-semibold">{label}</td>
        <td className="px-2 py-1.5">
          <SiNoToggle value={value.realizado} onChange={v => onChange({ ...value, realizado: v })} />
        </td>
        <td className="px-2 py-1.5">
          <TextInput value={value.tiempoAnios} onChange={v => onChange({ ...value, tiempoAnios: v })} placeholder="años" />
        </td>
        <td className="px-2 py-1.5">
          <TextInput value={value.resultado} onChange={v => onChange({ ...value, resultado: v })} />
        </td>
      </tr>
    )
  }

  function consumoRow<K extends 'tabaco' | 'alcohol' | 'otrasDrogas'>(key: K, label: ReactNode) {
    const c = h.consumos[key] as Hcu077Consumo
    const set = (patch: Partial<Hcu077Consumo>) =>
      patchH({ consumos: { ...h.consumos, [key]: { ...h.consumos[key], ...patch } } })
    return (
      <tr className="border-t" style={{ borderColor: 'var(--border)' }}>
        <td className="px-3 py-1.5 font-semibold">{label}</td>
        <td className="px-2 py-1.5">
          <SiNoToggle value={c.consume} onChange={v => set({ consume: v })} />
        </td>
        <td className="px-2 py-1.5">
          <TextInput value={c.tiempoMeses} onChange={v => set({ tiempoMeses: v })} placeholder="meses" />
        </td>
        <td className="px-2 py-1.5">
          <TextInput value={c.cantidad} onChange={v => set({ cantidad: v })} placeholder="ej. 5/día" />
        </td>
        <td className="px-2 py-1.5 text-center">
          <input
            type="checkbox"
            checked={c.exConsumidor}
            onChange={e => set({ exConsumidor: e.target.checked })}
            className="w-4 h-4 accent-[#273E97]"
          />
        </td>
        <td className="px-2 py-1.5">
          <TextInput
            value={c.abstinenciaMeses}
            onChange={v => set({ abstinenciaMeses: v })}
            placeholder="meses"
          />
        </td>
      </tr>
    )
  }

  function calificacionBlock(
    title: string,
    value: Hcu077CalificacionIess,
    onChange: (v: Hcu077CalificacionIess) => void,
  ) {
    return (
      <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--background)', borderColor: 'var(--border)' }}>
        <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
          {title}
        </p>
        <TextArea
          value={value.descripcion}
          onChange={v => onChange({ ...value, descripcion: v })}
          placeholder="Descripción (dejar vacío si no tuvo)"
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <Field label="¿Calificado por el IESS?">
            <SiNoToggle value={value.calificado} onChange={v => onChange({ ...value, calificado: v })} />
          </Field>
          {value.calificado === 'SI' && (
            <>
              <Field label="Especificar">
                <TextInput value={value.especificar} onChange={v => onChange({ ...value, especificar: v })} />
              </Field>
              <Field label="Fecha">
                <TextInput type="date" value={value.fecha} onChange={v => onChange({ ...value, fecha: v })} className="mono" />
              </Field>
            </>
          )}
        </div>
        <TextInput
          value={value.observaciones}
          onChange={v => onChange({ ...value, observaciones: v })}
          placeholder="Observaciones"
        />
      </div>
    )
  }

  const thCls = 'text-left px-3 py-2 font-bold'

  return (
    <>
      <section className="space-y-3">
        <SectionHeader letter={letters.antPersonales} title="Antecedentes personales" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <AntecedentesList
            id="clinicos"
            title="Antecedentes clínicos"
            subtitle={`Alergias registradas: ${collaborator.alergias || 'ninguna'}`}
            itemLabel="Enfermedad o condición"
            emptyText="No refiere antecedentes clínicos."
            addLabel="Agregar antecedente"
            suggestions={HCU077_SUGERENCIAS_CLINICOS}
            items={antecedentesClinicos}
            onChange={setAntecedentesClinicos}
          />
          <AntecedentesList
            id="quirurgicos"
            title="Antecedentes quirúrgicos"
            itemLabel="Cirugía"
            emptyText="No refiere antecedentes quirúrgicos."
            addLabel="Agregar cirugía"
            suggestions={HCU077_SUGERENCIAS_QUIRURGICOS}
            items={antecedentesQuirurgicos}
            onChange={setAntecedentesQuirurgicos}
          />
        </div>

        {go && (
          <div className="rounded-xl border p-3 space-y-3" style={{ background: 'var(--background)', borderColor: 'var(--border)' }}>
            <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
              Antecedentes gineco-obstétricos
            </p>
            <div className="grid grid-cols-3 md:grid-cols-9 gap-2">
              {(
                [
                  ['menarquia', 'Menarquía'],
                  ['ciclos', 'Ciclos'],
                  ['gestas', 'Gestas'],
                  ['partos', 'Partos'],
                  ['cesareas', 'Cesáreas'],
                  ['abortos', 'Abortos'],
                  ['hijosVivos', 'Hijos vivos'],
                  ['hijosMuertos', 'Hijos muertos'],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={label}>
                  <TextInput
                    value={go[k]}
                    onChange={v => patchH({ ginecoObstetricos: { ...go, [k]: v } })}
                  />
                </Field>
              ))}
              <Field label="FUM">
                <TextInput type="date" value={go.fum} onChange={v => patchH({ ginecoObstetricos: { ...go, fum: v } })} />
              </Field>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <Field label="Vida sexual activa">
                <SiNoToggle
                  value={go.vidaSexualActiva}
                  onChange={v => patchH({ ginecoObstetricos: { ...go, vidaSexualActiva: v } })}
                />
              </Field>
              <Field label="Método de planificación familiar">
                <SiNoToggle
                  value={go.planificacion}
                  onChange={v => patchH({ ginecoObstetricos: { ...go, planificacion: v } })}
                />
              </Field>
              {go.planificacion === 'SI' && (
                <Field label="Tipo" className="min-w-[200px]">
                  <TextInput
                    value={go.planificacionTipo}
                    onChange={v => patchH({ ginecoObstetricos: { ...go, planificacionTipo: v } })}
                  />
                </Field>
              )}
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr style={{ background: 'var(--muted)' }}>
                  <th className={thCls}>Exámenes realizados</th>
                  <th className={thCls}>¿Realizado?</th>
                  <th className={thCls}>Tiempo</th>
                  <th className={thCls}>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {examRow('Papanicolaou', go.papanicolaou, v => patchH({ ginecoObstetricos: { ...go, papanicolaou: v } }))}
                {examRow('Colposcopía', go.colposcopia, v => patchH({ ginecoObstetricos: { ...go, colposcopia: v } }))}
                {examRow('Eco mamario', go.ecoMamario, v => patchH({ ginecoObstetricos: { ...go, ecoMamario: v } }))}
                {examRow('Mamografía', go.mamografia, v => patchH({ ginecoObstetricos: { ...go, mamografia: v } }))}
              </tbody>
            </table>
          </div>
        )}

        {rm && (
          <div className="rounded-xl border p-3 space-y-3" style={{ background: 'var(--background)', borderColor: 'var(--border)' }}>
            <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
              Antecedentes reproductivos masculinos
            </p>
            <table className="w-full text-xs">
              <thead>
                <tr style={{ background: 'var(--muted)' }}>
                  <th className={thCls}>Exámenes realizados</th>
                  <th className={thCls}>¿Realizado?</th>
                  <th className={thCls}>Tiempo</th>
                  <th className={thCls}>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {examRow('Antígeno prostático', rm.antigenoProstatico, v =>
                  patchH({ reproductivosMasculinos: { ...rm, antigenoProstatico: v } }),
                )}
                {examRow('Eco prostático', rm.ecoProstatico, v =>
                  patchH({ reproductivosMasculinos: { ...rm, ecoProstatico: v } }),
                )}
              </tbody>
            </table>
            <div className="flex flex-wrap items-end gap-4">
              <Field label="Método de planificación familiar">
                <SiNoToggle
                  value={rm.planificacion}
                  onChange={v => patchH({ reproductivosMasculinos: { ...rm, planificacion: v } })}
                />
              </Field>
              {rm.planificacion === 'SI' && (
                <Field label="Tipo" className="min-w-[200px]">
                  <TextInput
                    value={rm.planificacionTipo}
                    onChange={v => patchH({ reproductivosMasculinos: { ...rm, planificacionTipo: v } })}
                  />
                </Field>
              )}
              <Field label="Hijos vivos" className="w-24">
                <TextInput
                  value={rm.hijosVivos}
                  onChange={v => patchH({ reproductivosMasculinos: { ...rm, hijosVivos: v } })}
                />
              </Field>
              <Field label="Hijos muertos" className="w-24">
                <TextInput
                  value={rm.hijosMuertos}
                  onChange={v => patchH({ reproductivosMasculinos: { ...rm, hijosMuertos: v } })}
                />
              </Field>
            </div>
          </div>
        )}

        {showHabitos && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-3">
          <div
            className="xl:col-span-3 rounded-xl border p-3 space-y-2 overflow-x-auto"
            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
          >
            <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
              Hábitos tóxicos
            </p>
            <table className="w-full text-xs min-w-[520px]">
              <thead>
                <tr style={{ background: 'var(--muted)' }}>
                  <th className={thCls}>Consumo</th>
                  <th className={thCls}>¿Consume?</th>
                  <th className={thCls}>Tiempo</th>
                  <th className={thCls}>Cantidad</th>
                  <th className="px-2 py-2 font-bold">Ex cons.</th>
                  <th className={thCls}>Abstinencia</th>
                </tr>
              </thead>
              <tbody>
                {consumoRow('tabaco', 'Tabaco')}
                {consumoRow('alcohol', 'Alcohol')}
                {consumoRow(
                  'otrasDrogas',
                  <TextInput
                    value={h.consumos.otrasDrogas.cual}
                    onChange={v => patchH({ consumos: { ...h.consumos, otrasDrogas: { ...h.consumos.otrasDrogas, cual: v } } })}
                    placeholder="Otras drogas: ¿cuál?"
                  />,
                )}
              </tbody>
            </table>
          </div>

          <div
            className="xl:col-span-2 rounded-xl border p-3 space-y-2.5"
            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
          >
            <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
              Estilo de vida
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Actividad física</span>
                <SiNoToggle
                  value={h.estiloVida.actividadFisica}
                  onChange={v => patchH({ estiloVida: { ...h.estiloVida, actividadFisica: v } })}
                />
              </div>
              {h.estiloVida.actividadFisica === 'SI' && (
                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    value={h.estiloVida.actividadFisicaCual}
                    onChange={v => patchH({ estiloVida: { ...h.estiloVida, actividadFisicaCual: v } })}
                    placeholder="¿Cuál?"
                  />
                  <TextInput
                    value={h.estiloVida.actividadFisicaTiempo}
                    onChange={v => patchH({ estiloVida: { ...h.estiloVida, actividadFisicaTiempo: v } })}
                    placeholder="Tiempo al día"
                  />
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Medicación habitual</span>
                <SiNoToggle
                  value={h.estiloVida.medicacion}
                  onChange={v => patchH({ estiloVida: { ...h.estiloVida, medicacion: v } })}
                />
              </div>
              {h.estiloVida.medicacion === 'SI' && (
                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    value={h.estiloVida.medicacionCual}
                    onChange={v => patchH({ estiloVida: { ...h.estiloVida, medicacionCual: v } })}
                    placeholder="¿Cuál?"
                  />
                  <TextInput
                    value={h.estiloVida.medicacionCantidad}
                    onChange={v => patchH({ estiloVida: { ...h.estiloVida, medicacionCantidad: v } })}
                    placeholder="Cantidad / dosis"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
        )}
      </section>

      <section className="space-y-3">
        <SectionHeader
          letter={letters.antTrabajo}
          title={variant === 'INGRESO' ? 'Antecedentes de trabajo' : 'Accidentes de trabajo y enfermedades profesionales'}
        />
        {variant === 'INGRESO' && (
        <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--background)', borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between">
            <p className="font-extrabold" style={{ color: 'var(--primary)' }}>
              Empleos anteriores
            </p>
            <button
              type="button"
              onClick={() =>
                patchH({
                  empleosAnteriores: [
                    ...h.empleosAnteriores,
                    { empresa: '', puesto: '', actividades: '', tiempoMeses: '', riesgos: [], observaciones: '' },
                  ],
                })
              }
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
              style={{ background: 'var(--primary)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar empleo
            </button>
          </div>
          {h.empleosAnteriores.length === 0 && (
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              Sin empleos anteriores registrados (primer empleo o no refiere).
            </p>
          )}
          {h.empleosAnteriores.map((emp, i) => {
            const set = (patch: Partial<typeof emp>) =>
              patchH({
                empleosAnteriores: h.empleosAnteriores.map((e, j) => (j === i ? { ...e, ...patch } : e)),
              })
            return (
              <div key={i} className="rounded-lg border p-2.5 space-y-2" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <Field label="Empresa" className="md:col-span-3">
                    <TextInput value={emp.empresa} onChange={v => set({ empresa: v })} />
                  </Field>
                  <Field label="Puesto de trabajo" className="md:col-span-3">
                    <TextInput value={emp.puesto} onChange={v => set({ puesto: v })} />
                  </Field>
                  <Field label="Actividades que desempeñaba" className="md:col-span-4">
                    <TextInput value={emp.actividades} onChange={v => set({ actividades: v })} />
                  </Field>
                  <Field label="Tiempo (meses)" className="md:col-span-2">
                    <TextInput type="number" value={emp.tiempoMeses} onChange={v => set({ tiempoMeses: v })} />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-bold mr-1" style={{ color: 'var(--muted-foreground)' }}>
                    Riesgo:
                  </span>
                  {HCU077_RIESGOS_EMPLEO.map(r => (
                    <CheckChip key={r} checked={emp.riesgos.includes(r)} onToggle={() => set({ riesgos: toggleIn(emp.riesgos, r) })}>
                      {r}
                    </CheckChip>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <TextInput value={emp.observaciones} onChange={v => set({ observaciones: v })} placeholder="Observaciones" />
                  <button
                    type="button"
                    onClick={() => patchH({ empleosAnteriores: h.empleosAnteriores.filter((_, j) => j !== i) })}
                    className="p-1.5 rounded text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                    title="Quitar empleo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {calificacionBlock('Accidentes de trabajo', h.accidenteTrabajo, v => patchH({ accidenteTrabajo: v }))}
          {calificacionBlock('Enfermedades profesionales', h.enfermedadProfesional, v =>
            patchH({ enfermedadProfesional: v }),
          )}
        </div>
        <PeriodSpecificAntecedents variant={variant} h={h} patchH={patchH} />
      </section>

      {showFamiliares && (
      <section className="space-y-3">
        <SectionHeader
          letter={letters.antFamiliares}
          title="Antecedentes familiares"
          hint="Marque y describa abajo detallando el parentesco"
        />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5">
          {HCU077_ANT_FAMILIARES.map(f => (
            <CheckChip
              key={f.id}
              checked={h.antecedentesFamiliaresTipos.includes(f.id)}
              onToggle={() => patchH({ antecedentesFamiliaresTipos: toggleIn(h.antecedentesFamiliaresTipos, f.id) })}
            >
              {f.id}. {f.label}
            </CheckChip>
          ))}
        </div>
        <TextArea
          value={antecedentesFamiliares}
          onChange={setAntecedentesFamiliares}
          placeholder="Ej. 2. Madre con diabetes tipo 2; 1. Padre hipertenso"
        />
      </section>
      )}
    </>
  )
}

/**
 * Datos propios del periodo evaluado, que no se heredan de fichas anteriores:
 * HCU-078 C (incidentes) y HCU-080 B (accidentes / enfermedades presuntos no reportados ni calificados).
 */
function PeriodSpecificAntecedents({
  variant,
  h,
  patchH,
  letter,
}: {
  variant: EvaluationType
  h: Hcu077Data
  patchH: (p: Partial<Hcu077Data>) => void
  letter?: string
}) {
  if (variant !== 'PERIODICO' && variant !== 'RETIRO') return null
  return (
    <div
      className="rounded-xl border-2 p-3 space-y-2"
      style={{ background: 'var(--card)', borderColor: 'rgba(224, 111, 28, 0.35)' }}
    >
      <p className="font-extrabold" style={{ color: 'var(--accent)' }}>
        {letter ? `${letter}. ` : ''}
        {variant === 'PERIODICO'
          ? 'Incidentes del periodo (se llena en cada ficha periódica)'
          : 'Accidentes y enfermedades presuntos no reportados (se llena al retiro)'}
      </p>
      {variant === 'PERIODICO' ? (
        <TextArea
          value={h.incidentes ?? ''}
          onChange={v => patchH({ incidentes: v })}
          placeholder="Describir los principales incidentes suscitados. Ej. Corte superficial en mano derecha (03/2026), sin baja laboral"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Accidente de trabajo presunto, no reportado o no calificado">
            <TextArea
              value={h.accidentePresuntoNoReportado ?? ''}
              onChange={v => patchH({ accidentePresuntoNoReportado: v })}
              placeholder="Detallar aquí en caso se presuma algún accidente de trabajo que no haya sido reportado o calificado"
            />
          </Field>
          <Field label="Enfermedad profesional presunta, no reportada o no calificada">
            <TextArea
              value={h.enfermedadPresuntaNoReportada ?? ''}
              onChange={v => patchH({ enfermedadPresuntaNoReportada: v })}
              placeholder="Detallar aquí en caso se presuma alguna enfermedad profesional que no haya sido reportada o calificada"
            />
          </Field>
        </div>
      )}
    </div>
  )
}
