import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FlaskConical,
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
  calculateImc,
  CIE10_CATALOG,
  createDefaultPhysicalExam,
  EPP_OPTIONS,
  EVALUATION_TYPE_META,
  MSP_AGREEMENT_LABEL,
  PHYSICAL_REGIONS,
  RISK_FACTOR_OPTIONS,
} from '@/domain/catalogs'
import { ALERT_LEVEL_META, evaluateExamResult } from '@/domain/examEvaluator'
import {
  DayOneAntecedentsBanner,
  VitalSignsInputBlock,
} from '@/features/clinical/ClinicalHistoryRecordsModals'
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
  PhysicalRegionKey,
  RiskFactorSelection,
  UserAccount,
  VitalSigns,
} from '@/domain/types'
import {
  collectCollaboratorCarryoverProfile,
  collectCollaboratorLatestExams,
} from '@/infrastructure/mspOfficialPdfTemplates'
import { useApp } from '@/store/AppContext'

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

const DEFAULT_VITALS: VitalSigns = {
  presionArterial: '118/76',
  frecuenciaCardiaca: 72,
  frecuenciaRespiratoria: 16,
  temperatura: 36.5,
  saturacionO2: 99,
  pesoKg: 70,
  tallaCm: 170,
  imc: 24.2,
  perimetroAbdominal: 84,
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
  const { db, saveFemoEvaluation } = useApp()

  // Arrastra automáticamente antecedentes, exámenes de laboratorio recientes, accidentes y antropometría del colaborador
  const carryover = collectCollaboratorCarryoverProfile(collaborator, db)
  const latestPreviousFemo = !existingFemo ? carryover.latestFemo : undefined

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
            resultValue: it.resultValue || 'Pendiente de resultado',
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

  const evaluationType: EvaluationType =
    existingFemo?.evaluationType ?? linkedOrder?.evaluationType ?? initialEvaluationType
  const [evaluationDate, setEvaluationDate] = useState(
    existingFemo?.evaluationDate ?? new Date().toISOString().slice(0, 10),
  )
  const [puestoEvaluado, setPuestoEvaluado] = useState(
    existingFemo?.puestoEvaluado ?? collaborator.puestoTrabajo,
  )
  const [actividadesPuesto, setActividadesPuesto] = useState(
    existingFemo?.actividadesPuesto ??
      `Actividades propias del cargo ${collaborator.puestoTrabajo} en el área de ${collaborator.area}.`,
  )
  const [motivoConsulta, setMotivoConsulta] = useState(
    existingFemo?.motivoConsulta ??
      EVALUATION_TYPE_META[linkedOrder?.evaluationType ?? initialEvaluationType].label,
  )
  const [enfermedadActual, setEnfermedadActual] = useState(
    existingFemo?.enfermedadActual ?? 'Asintomático al momento de la evaluación médica ocupacional.',
  )
  const [antecedentesClinicos, setAntecedentesClinicos] = useState(
    existingFemo?.antecedentesClinicos ??
      latestPreviousFemo?.antecedentesClinicos ??
      'Niega patologías crónicas relevantes.',
  )
  const [antecedentesQuirurgicos, setAntecedentesQuirurgicos] = useState(
    existingFemo?.antecedentesQuirurgicos ??
      latestPreviousFemo?.antecedentesQuirurgicos ??
      'Niega cirugías mayores.',
  )
  const [antecedentesFamiliares, setAntecedentesFamiliares] = useState(
    existingFemo?.antecedentesFamiliares ??
      latestPreviousFemo?.antecedentesFamiliares ??
      'Sin antecedentes heredofamiliares de relevancia.',
  )
  const [habitosToxicos, setHabitosToxicos] = useState(
    existingFemo?.habitosToxicos ??
      latestPreviousFemo?.habitosToxicos ?? {
        tabaco: 'No fuma',
        alcohol: 'Ocasional social',
        otrasDrogas: 'Niega',
      },
  )
  const [actividadFisica, setActividadFisica] = useState(
    existingFemo?.actividadFisica ??
      latestPreviousFemo?.actividadFisica ??
      'Caminata moderada 3 veces por semana.',
  )
  const [medicacionHabitual, setMedicacionHabitual] = useState(
    existingFemo?.medicacionHabitual ??
      latestPreviousFemo?.medicacionHabitual ??
      'Ninguna.',
  )
  const [accidentesLaboralesPrevios, setAccidentesLaboralesPrevios] = useState(
    existingFemo?.accidentesLaboralesPrevios ??
      carryover.accidentsSummary ??
      latestPreviousFemo?.accidentesLaboralesPrevios ??
      'Ninguno reportado.',
  )
  const [enfermedadesProfesionalesPrevias, setEnfermedadesProfesionalesPrevias] = useState(
    existingFemo?.enfermedadesProfesionalesPrevias ??
      latestPreviousFemo?.enfermedadesProfesionalesPrevias ??
      'Ninguna reportada.',
  )
  const [factoresRiesgo, setFactoresRiesgo] = useState<RiskFactorSelection>(
    existingFemo?.factoresRiesgo ?? latestPreviousFemo?.factoresRiesgo ?? EMPTY_RISKS,
  )
  const [signosVitales, setSignosVitales] = useState<VitalSigns>(
    existingFemo?.signosVitales ??
      linkedOrder?.vitals ??
      (carryover.latestVitals
        ? {
            ...DEFAULT_VITALS,
            pesoKg: carryover.latestVitals.pesoKg || DEFAULT_VITALS.pesoKg,
            tallaCm: carryover.latestVitals.tallaCm || DEFAULT_VITALS.tallaCm,
            imc: carryover.latestVitals.imc || DEFAULT_VITALS.imc,
            perimetroAbdominal:
              carryover.latestVitals.perimetroAbdominal ?? DEFAULT_VITALS.perimetroAbdominal,
          }
        : DEFAULT_VITALS),
  )
  const [examenFisico, setExamenFisico] = useState(
    existingFemo?.examenFisico ?? createDefaultPhysicalExam(),
  )
  const [resultadosExamenes, setResultadosExamenes] = useState<FemoExamSnapshot[]>(initialExams)
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>(
    existingFemo?.diagnosticos ?? [
      {
        code: evaluationType === 'INGRESO' ? 'Z02.1' : 'Z10.0',
        description:
          evaluationType === 'INGRESO'
            ? 'Examen preempleo / Evaluación ocupacional de ingreso'
            : 'Examen de salud ocupacional de rutina',
        type: 'DEFINITIVO',
        relatedToWork: false,
      },
    ],
  )
  const [aptitud, setAptitud] = useState<AptitudeStatus>(existingFemo?.aptitud ?? 'APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(
    existingFemo?.detalleLimitaciones ?? '',
  )
  const [recomendaciones, setRecomendaciones] = useState(
    existingFemo?.recomendaciones ??
      'Mantener uso adecuado de EPP acorde a matriz de riesgos, pausas activas y control ocupacional periódico.',
  )
  const [eppRecomendado, setEppRecomendado] = useState<string[]>(
    existingFemo?.eppRecomendado ??
      latestPreviousFemo?.eppRecomendado ?? ['Botas de seguridad con punta de acero'],
  )
  const [periodicidadControlMeses, setPeriodicidadControlMeses] = useState(
    existingFemo?.periodicidadControlMeses ?? 12,
  )
  const [consentimientoTitular, setConsentimientoTitular] = useState(
    existingFemo?.consentimientoTitular ?? true,
  )
  const [acuerdoConfidencialidad, setAcuerdoConfidencialidad] = useState(
    existingFemo?.acuerdoConfidencialidad ?? true,
  )

  // Campos específicos obligatorios MSP AM 00025-2025 por tipo de evaluación
  const [fechaIngresoTrabajo, setFechaIngresoTrabajo] = useState(
    existingFemo?.fechaIngresoTrabajo ??
      collaborator.fechaIngresoEmpresa ??
      new Date().toISOString().slice(0, 10),
  )
  const [empleosAnteriores, setEmpleosAnteriores] = useState(
    existingFemo?.empleosAnteriores ??
      latestPreviousFemo?.empleosAnteriores ??
      'Sin exposiciones laborales previas de alto riesgo reportadas.',
  )
  const [seguimientoCambios, setSeguimientoCambios] = useState(
    existingFemo?.seguimientoCambios ??
      'Sin novedades clínicas ni cambios significativos en hábitos o exposiciones respecto al control previo.',
  )
  const [fechaReingreso, setFechaReingreso] = useState(
    existingFemo?.fechaReingreso ?? new Date().toISOString().slice(0, 10),
  )
  const [motivoAusencia, setMotivoAusencia] = useState(
    existingFemo?.motivoAusencia ?? 'Vacaciones / Licencia médica',
  )
  const [diasAusencia, setDiasAusencia] = useState<number>(existingFemo?.diasAusencia ?? 15)
  const [certificadoRespaldoIess, setCertificadoRespaldoIess] = useState(
    existingFemo?.certificadoRespaldoIess ?? 'N/A',
  )
  const [requiereAdaptacionPuesto, setRequiereAdaptacionPuesto] = useState(
    existingFemo?.requiereAdaptacionPuesto ?? 'No requiere adaptación de puesto; retoma funciones habituales.',
  )
  const [fechaUltimoDiaLaboral, setFechaUltimoDiaLaboral] = useState(
    existingFemo?.fechaUltimoDiaLaboral ??
      collaborator.fechaSalidaEmpresa ??
      new Date().toISOString().slice(0, 10),
  )
  const [accidentesDuranteRelacion, setAccidentesDuranteRelacion] = useState(
    existingFemo?.accidentesDuranteRelacion ??
      'No presentó accidentes de trabajo ni enfermedades profesionales durante su permanencia laboral.',
  )
  const [declaracionSaludEgreso, setDeclaracionSaludEgreso] = useState(
    existingFemo?.declaracionSaludEgreso ??
      'Trabajador informado de su estado de salud actual al término de la relación laboral.',
  )

  // UI helpers
  const [cieQuery, setCieQuery] = useState('')
  const [activeSection, setActiveSection] = useState<
    'examenes_dx' | 'antecedentes' | 'riesgos' | 'fisico' | 'aptitud'
  >('examenes_dx')

  // Cuestionario específico para Evaluación de REINTEGRO (sin laboratorio obligatorio)
  const [reintegroMotivo, setReintegroMotivo] = useState<
    'VACACIONES' | 'REPOSO_MEDICO' | 'MATERNIDAD_LICENCIA' | 'OTRO'
  >('VACACIONES')
  const [reintegroEstadoSalud, setReintegroEstadoSalud] = useState<'ASINTOMATICO' | 'CON_MOLESTIAS'>(
    'ASINTOMATICO',
  )
  const [reintegroEnfermedadAusencia, setReintegroEnfermedadAusencia] = useState<'NO' | 'SI'>('NO')
  const [reintegroDetalleAusencia, setReintegroDetalleAusencia] = useState(
    'Refiere buen estado general al retorno de vacaciones; niega fiebre, síntomas respiratorios, gastrointestinales, cirugías u hospitalizaciones durante el periodo fuera de la empresa.',
  )
  const [reintegroMedicacionActual, setReintegroMedicacionActual] = useState<'NO' | 'SI'>('NO')
  const [newManualExam, setNewManualExam] = useState({
    examName: '',
    resultValue: '',
    interpretation: 'NORMAL' as 'NORMAL' | 'ALTERADO',
  })

  const filteredCie = CIE10_CATALOG.filter(item => {
    const q = cieQuery.toLowerCase().trim()
    if (!q) return true
    return (
      item.code.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    )
  })

  function toggleRisk(group: keyof RiskFactorSelection, label: string) {
    setFactoresRiesgo(prev => {
      const exists = prev[group].includes(label)
      return {
        ...prev,
        [group]: exists ? prev[group].filter(x => x !== label) : [...prev[group], label],
      }
    })
  }

  function updateVital<K extends keyof VitalSigns>(field: K, value: VitalSigns[K]) {
    setSignosVitales(prev => {
      const next = { ...prev, [field]: value }
      if (field === 'pesoKg' || field === 'tallaCm') {
        next.imc = calculateImc(next.pesoKg, next.tallaCm)
      }
      return next
    })
  }

  function setPhysicalRegion(key: PhysicalRegionKey, status: 'SP' | 'CP', finding?: string) {
    setExamenFisico(prev => ({
      ...prev,
      [key]: {
        status,
        finding: finding !== undefined ? finding : status === 'SP' ? '' : prev[key].finding,
      },
    }))
  }

  function addCieDiagnosis(item: { code: string; description: string }) {
    if (diagnosticos.some(d => d.code === item.code)) return
    setDiagnosticos(prev => [
      ...prev,
      {
        code: item.code,
        description: item.description,
        type: 'DEFINITIVO',
        relatedToWork: false,
      },
    ])
  }

  function addManualExamResult() {
    if (!newManualExam.examName.trim() || !newManualExam.resultValue.trim()) return
    setResultadosExamenes(prev => [
      ...prev,
      {
        examCode: 'EXT-01',
        examName: newManualExam.examName.trim(),
        category: 'Laboratorio',
        date: evaluationDate,
        resultValue: newManualExam.resultValue.trim(),
        referenceRange: 'Externo / Verificado',
        interpretation: newManualExam.interpretation,
      },
    ])
    setNewManualExam({ examName: '', resultValue: '', interpretation: 'NORMAL' })
  }

  function handleSubmit(status: 'BORRADOR' | 'EMITIDO') {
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
      fechaIngresoTrabajo: evaluationType === 'INGRESO' ? fechaIngresoTrabajo : undefined,
      empleosAnteriores: evaluationType === 'INGRESO' ? empleosAnteriores : undefined,
      seguimientoCambios: evaluationType === 'PERIODICO' ? seguimientoCambios : undefined,
      fechaReingreso: evaluationType === 'REINTEGRO' ? fechaReingreso : undefined,
      motivoAusencia: evaluationType === 'REINTEGRO' ? motivoAusencia : undefined,
      diasAusencia: evaluationType === 'REINTEGRO' ? diasAusencia : undefined,
      certificadoRespaldoIess: evaluationType === 'REINTEGRO' ? certificadoRespaldoIess : undefined,
      requiereAdaptacionPuesto: evaluationType === 'REINTEGRO' ? requiereAdaptacionPuesto : undefined,
      fechaUltimoDiaLaboral: evaluationType === 'RETIRO' ? fechaUltimoDiaLaboral : undefined,
      accidentesDuranteRelacion: evaluationType === 'RETIRO' ? accidentesDuranteRelacion : undefined,
      declaracionSaludEgreso: evaluationType === 'RETIRO' ? declaracionSaludEgreso : undefined,
      motivoConsulta,
      enfermedadActual,
      antecedentesClinicos,
      antecedentesQuirurgicos,
      antecedentesFamiliares,
      habitosToxicos,
      actividadFisica,
      medicacionHabitual,
      accidentesLaboralesPrevios,
      enfermedadesProfesionalesPrevias,
      factoresRiesgo,
      signosVitales,
      examenFisico,
      resultadosExamenes,
      diagnosticos,
      aptitud,
      detalleLimitaciones,
      recomendaciones,
      eppRecomendado,
      periodicidadControlMeses,
      consentimientoTitular,
      acuerdoConfidencialidad,
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
      medicoEspecialidad:
        currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
      status,
    })

    onClose()
    if (status === 'EMITIDO') {
      if (onFemoSaved) {
        onFemoSaved(result.femo, result.certificate)
      } else if (result.certificate) {
        onCertificateEmitted(result.certificate)
      }
    }
  }

  const alteredExamsCount = resultadosExamenes.filter(r => r.interpretation === 'ALTERADO').length
  const requiresAptitudeStep = evaluationType !== 'PERIODICO'

  const sectionTabs: { id: typeof activeSection; label: string; alert?: boolean }[] = [
    {
      id: 'examenes_dx',
      label:
        evaluationType === 'REINTEGRO'
          ? `1. Entrevista de Reintegro y Diagnóstico CIE-10 (${diagnosticos.length})`
          : `1. Exámenes (${resultadosExamenes.length}) y Diagnóstico CIE-10 (${diagnosticos.length})`,
      alert: alteredExamsCount > 0,
    },
    { id: 'antecedentes', label: '2. Puesto y Antecedentes' },
    { id: 'riesgos', label: '3. Matriz de Riesgos' },
    { id: 'fisico', label: '4. Signos Vitales y Examen Físico' },
    ...(requiresAptitudeStep
      ? [
          {
            id: 'aptitud' as const,
            label:
              evaluationType === 'RETIRO'
                ? '5. Ficha de Aptitud y Certificado de Retiro'
                : '5. Ficha de Aptitud y Certificado Automático',
          },
        ]
      : []),
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className="w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        {/* Top Clinical Header */}
        <div
          className="px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'linear-gradient(135deg, #00529b 0%, #0077b6 100%)' }}
        >
          <div className="flex items-center gap-3">
            <Stethoscope className="w-5 h-5 shrink-0" />
            <div>
              <p className="text-[10px] uppercase tracking-widest text-sky-100 font-bold">
                {MSP_AGREEMENT_LABEL} · Formulario SNS-MSP/HCU-FEMO/2025
              </p>
              <h2 className="font-display text-base sm:text-lg font-extrabold leading-tight">
                Ficha de Evaluación Médica Ocupacional (FEMO)
              </h2>
              {latestPreviousFemo && (
                <p className="text-[11px] text-emerald-200 font-semibold mt-0.5">
                  ✓ Antecedentes, hábitos, matriz de riesgos y EPP heredados automáticamente de{' '}
                  {latestPreviousFemo.folio} ({latestPreviousFemo.evaluationDate})
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-filled Section A & B Summary Strip */}
        <div
          className="px-5 py-3 border-b grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <div className="md:col-span-5">
            <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
              A. Empresa (Precargado de Nómina)
            </p>
            <p className="font-bold truncate">{company.razonSocial}</p>
            <p className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
              RUC {company.ruc} · CIIU {company.ciiu}
            </p>
          </div>
          <div className="md:col-span-4">
            <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
              B. Colaborador (Autocompletado)
            </p>
            <p className="font-bold truncate">
              {collaborator.nombres} {collaborator.apellidos}
            </p>
            <p className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
              HC N.° {collaborator.cedula} (CI) · {calculateAge(collaborator.fechaNacimiento)} años ·{' '}
              {collaborator.sexo} · {collaborator.tipoSangre}
            </p>
          </div>
          <div className="md:col-span-3 flex flex-col gap-1">
            <div
              className="px-2.5 py-1.5 rounded-lg border text-xs font-extrabold text-center select-none"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--primary)',
                color: 'var(--primary)',
              }}
              title="Tipo de ficha definido por el plan de exámenes o estado del colaborador"
            >
              Ficha: {EVALUATION_TYPE_META[evaluationType].short.toUpperCase()}
            </div>
            <input
              type="date"
              value={evaluationDate}
              onChange={e => setEvaluationDate(e.target.value)}
              className="px-2.5 py-1 rounded-lg border text-[11px] mono"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            />
          </div>
        </div>

        {/* Section Tabs */}
        <div
          className="px-5 py-2.5 border-b flex gap-1.5 overflow-x-auto"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          {sectionTabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as typeof activeSection)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5"
              style={{
                background: activeSection === tab.id ? 'var(--primary)' : 'var(--muted)',
                color: activeSection === tab.id ? '#ffffff' : 'var(--foreground)',
              }}
            >
              <span>{tab.label}</span>
              {tab.alert && (
                <span className="w-2 h-2 rounded-full bg-amber-400" title="Hallazgos alterados" />
              )}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Antecedentes Clínicos desde el 1er Día de Ingreso (siempre visibles) */}
          <DayOneAntecedentsBanner
            collaborator={collaborator}
            evaluations={db.evaluations.filter(e => e.collaboratorId === collaborator.id)}
            accidentsCount={(db.workAccidents ?? []).filter(a => a.collaboratorId === collaborator.id).length}
            vaccinesCount={(db.vaccinations ?? []).filter(v => v.collaboratorId === collaborator.id).length}
            consultationsCount={(db.externalConsultations ?? []).filter(c => c.collaboratorId === collaborator.id).length}
            compact
          />

          {/* Toma Obligatoria de Signos Vitales al ingresar a la evaluación */}
          {activeSection === 'examenes_dx' && (
            <VitalSignsInputBlock vitals={signosVitales} onChange={setSignosVitales} />
          )}

          {/* SECTION 1: EXAM RESULTS + CIE-10 DIAGNOSES (Core request from audio!) */}
          {activeSection === 'examenes_dx' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Linked Lab Exam Results OR Reintegro Medical Interview */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                    <FlaskConical className="w-4 h-4" />
                    {evaluationType === 'REINTEGRO'
                      ? 'F. Entrevista Médica de Reintegro (Sin Laboratorio Obligatorio)'
                      : 'F. Resultados de Exámenes Complementarios'}
                  </h3>
                  {linkedOrder && (
                    <span className="mono text-[10px] font-bold px-2 py-0.5 rounded badge-apto">
                      Sincronizado {linkedOrder.folio}
                    </span>
                  )}
                </div>

                {evaluationType === 'REINTEGRO' && resultadosExamenes.length === 0 && (
                  <div
                    className="rounded-xl border p-4 space-y-3 text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      En la evaluación de <strong>Reintegro</strong> no se exigen muestras de
                      laboratorio; se realiza el interrogatorio clínico sobre el estado de salud del
                      colaborador al retornar a su puesto.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold mb-1">
                          1. Motivo de ausencia previa
                        </label>
                        <select
                          value={reintegroMotivo}
                          onChange={e => {
                            const val = e.target.value as typeof reintegroMotivo
                            setReintegroMotivo(val)
                            setMotivoConsulta(
                              val === 'VACACIONES'
                                ? 'Evaluación médica ocupacional de reintegro post-vacaciones'
                                : val === 'REPOSO_MEDICO'
                                  ? 'Evaluación médica ocupacional de reintegro post-reposo médico'
                                  : 'Evaluación médica ocupacional de reintegro laboral',
                            )
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          <option value="VACACIONES">Retorno de Vacaciones</option>
                          <option value="REPOSO_MEDICO">Retorno de Reposo / Permiso Médico</option>
                          <option value="MATERNIDAD_LICENCIA">Retorno de Licencia / Maternidad</option>
                          <option value="OTRO">Otro motivo de ausencia</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1">
                          2. ¿Cómo se siente de salud hoy?
                        </label>
                        <select
                          value={reintegroEstadoSalud}
                          onChange={e => {
                            const val = e.target.value as typeof reintegroEstadoSalud
                            setReintegroEstadoSalud(val)
                            if (val === 'CON_MOLESTIAS') {
                              setAptitud('APTO_OBSERVACION')
                            } else {
                              setAptitud('APTO')
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          <option value="ASINTOMATICO">Asintomático / En buen estado</option>
                          <option value="CON_MOLESTIAS">Presenta síntomas o molestias actuales</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1">
                          3. ¿Tuvo enfermedad, cirugía o accidente en su ausencia?
                        </label>
                        <select
                          value={reintegroEnfermedadAusencia}
                          onChange={e =>
                            setReintegroEnfermedadAusencia(e.target.value as 'NO' | 'SI')
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          <option value="NO">No · Sin novedad médica</option>
                          <option value="SI">Sí · Presentó evento médico</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1">
                          4. ¿Toma medicación o tiene reposo pendiente?
                        </label>
                        <select
                          value={reintegroMedicacionActual}
                          onChange={e =>
                            setReintegroMedicacionActual(e.target.value as 'NO' | 'SI')
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          <option value="NO">No · Sin tratamiento activo</option>
                          <option value="SI">Sí · Con tratamiento / control</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold mb-1">
                        Resumen del interrogatorio médico de reintegro (se guarda en Enfermedad Actual)
                      </label>
                      <textarea
                        rows={3}
                        value={reintegroDetalleAusencia}
                        onChange={e => {
                          setReintegroDetalleAusencia(e.target.value)
                          setEnfermedadActual(e.target.value)
                        }}
                        className="w-full px-3 py-2 rounded-lg border text-xs"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                      />
                    </div>
                  </div>
                )}

                {resultadosExamenes.length === 0 && evaluationType !== 'REINTEGRO' ? (
                  <div
                    className="rounded-xl border p-4 text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                  >
                    Sin exámenes precargados de orden. Puedes registrar exámenes externos abajo.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {resultadosExamenes.map((ex, i) => {
                      const evalRes = evaluateExamResult(ex.examCode, ex.resultValue)
                      const level = ex.alertLevel ?? evalRes.alertLevel
                      const meta = ALERT_LEVEL_META[level]
                      const hasAlert = level === 'BAJO' || level === 'MEDIO' || level === 'ALTO'
                      const suggestedCodes =
                        ex.suggestedCie10 && ex.suggestedCie10.length > 0
                          ? ex.suggestedCie10
                          : evalRes.suggestedCie10

                      return (
                        <div
                          key={`${ex.examCode}-${i}`}
                          className="rounded-xl border p-3 text-xs space-y-1.5"
                          style={{
                            background: hasAlert ? meta.softBg : 'var(--background)',
                            borderColor: hasAlert ? meta.borderColor : 'var(--border)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold flex items-center gap-1.5 flex-wrap">
                              <span className="mono text-[10px]" style={{ color: 'var(--primary)' }}>
                                {ex.examCode}
                              </span>
                              <span>{ex.examName}</span>
                              {ex.entryMode === 'OCR_FOTO' && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded badge-pendiente inline-flex items-center gap-0.5">
                                  <Camera className="w-2.5 h-2.5" />
                                  OCR
                                </span>
                              )}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${meta.badgeClass}`}
                            >
                              {meta.short}
                            </span>
                          </div>
                          <p className="font-semibold text-[12px]">{ex.resultValue}</p>
                          {hasAlert && (
                            <div className="text-[11px] flex items-start gap-1.5 font-medium" style={{ color: meta.accentColor }}>
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{ex.alertMessage || evalRes.alertMessage}</span>
                            </div>
                          )}
                          {suggestedCodes.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {suggestedCodes.map(code => {
                                const catalogEntry = CIE10_CATALOG.find(c => c.code === code)
                                if (!catalogEntry) return null
                                const alreadyAdded = diagnosticos.some(d => d.code === code)
                                return (
                                  <button
                                    key={code}
                                    type="button"
                                    disabled={alreadyAdded}
                                    onClick={() => addCieDiagnosis(catalogEntry)}
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-md border cursor-pointer disabled:opacity-50"
                                    style={{
                                      background: 'var(--card)',
                                      borderColor: 'var(--primary)',
                                      color: 'var(--primary)',
                                    }}
                                  >
                                    {alreadyAdded ? `✓ ${code} agregado` : `+ Agregar CIE-10 ${code}`}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                          {ex.observations && (
                            <p className="text-[11px] text-amber-600 font-medium">
                              Obs: {ex.observations}
                            </p>
                          )}
                        </div>
                      )
                    })}

                    {/* Scanned Lab Photos attached to the Order */}
                    {linkedOrder?.scannedPhotos && linkedOrder.scannedPhotos.length > 0 && (
                      <div
                        className="rounded-xl border p-3 space-y-2"
                        style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                          <Camera className="w-3.5 h-3.5" />
                          Fotos de laboratorio escaneadas ({linkedOrder.scannedPhotos.length})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {linkedOrder.scannedPhotos.map(photo => (
                            <a
                              key={photo.id}
                              href={photo.dataUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-2 p-1.5 rounded-lg border text-[11px] font-semibold hover:border-[#00529b]"
                              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                            >
                              <img
                                src={photo.dataUrl}
                                alt={photo.fileName}
                                className="w-9 h-9 rounded object-cover"
                              />
                              <span className="truncate max-w-[140px]">{photo.fileName}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Add External Exam */}
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                >
                  <p className="text-[11px] font-bold">Agregar resultado externo adicional</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={newManualExam.examName}
                      onChange={e =>
                        setNewManualExam(prev => ({ ...prev, examName: e.target.value }))
                      }
                      placeholder="Nombre examen (ej. HbA1c)"
                      className="px-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                    <input
                      value={newManualExam.resultValue}
                      onChange={e =>
                        setNewManualExam(prev => ({ ...prev, resultValue: e.target.value }))
                      }
                      placeholder="Resultado (ej. 5.6%)"
                      className="px-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={newManualExam.interpretation}
                      onChange={e =>
                        setNewManualExam(prev => ({
                          ...prev,
                          interpretation: e.target.value as 'NORMAL' | 'ALTERADO',
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    >
                      <option value="NORMAL">Normal</option>
                      <option value="ALTERADO">Alterado</option>
                    </select>
                    <button
                      type="button"
                      onClick={addManualExamResult}
                      className="px-3 py-1 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                      style={{ background: 'var(--primary)' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Añadir
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: CIE-10 Diagnoses fed by the Exams */}
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                  <ClipboardCheck className="w-4 h-4" />
                  G. Diagnósticos Médicos (CIE-10) alimentados desde Exámenes
                </h3>

                {/* Selected Diagnoses */}
                <div className="space-y-2">
                  {diagnosticos.map((dx, idx) => (
                    <div
                      key={`${dx.code}-${idx}`}
                      className="rounded-xl border p-3 text-xs space-y-2"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="mono font-extrabold mr-1.5" style={{ color: 'var(--primary)' }}>
                            {dx.code}
                          </span>
                          <span className="font-bold">{dx.description}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDiagnosticos(prev => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-500 p-1 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={dx.type}
                          onChange={e =>
                            setDiagnosticos(prev =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, type: e.target.value as FemoDiagnosis['type'] }
                                  : x,
                              ),
                            )
                          }
                          className="px-2 py-1 rounded-lg border text-[11px] font-bold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        >
                          <option value="DEFINITIVO">Definitivo</option>
                          <option value="PRESUNTIVO">Presuntivo</option>
                        </select>
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={dx.relatedToWork}
                            onChange={e =>
                              setDiagnosticos(prev =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, relatedToWork: e.target.checked } : x,
                                ),
                              )
                            }
                            className="accent-[#00529b]"
                          />
                          Relacionado con exposición laboral
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Searchable CIE-10 Selector */}
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                >
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--muted-foreground)' }}
                    />
                    <input
                      value={cieQuery}
                      onChange={e => setCieQuery(e.target.value)}
                      placeholder="Buscar CIE-10 (ej. H52.1 miopía, M54.5 lumbago, I10, H83.3)..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {filteredCie.slice(0, 12).map(item => {
                      const already = diagnosticos.some(d => d.code === item.code)
                      return (
                        <button
                          key={item.code}
                          type="button"
                          disabled={already}
                          onClick={() => addCieDiagnosis(item)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 hover:border-[#00529b]"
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
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: ANTECEDENTES & PUESTO */}
          {activeSection === 'antecedentes' && (
            <div className="space-y-4 text-xs">
              {/* BLOQUE OFICIAL ESPECÍFICO MSP AM 00025-2025 SEGÚN TIPO DE ACCIÓN */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'rgba(0, 82, 155, 0.28)',
                }}
              >
                <p
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--primary)' }}
                >
                  Campos Oficiales Obligatorios ·{' '}
                  {evaluationType === 'INGRESO'
                    ? 'FEMO Inicio / Ingreso (AM 00025-2025 · eq. HCU-077)'
                    : evaluationType === 'PERIODICO'
                      ? 'FEMO Evaluación Periódica (AM 00025-2025 · eq. HCU-078 · Sin Certificado)'
                      : evaluationType === 'REINTEGRO'
                        ? 'FEMO Reintegro Laboral (AM 00025-2025 · eq. HCU-079)'
                        : 'FEMO Retiro / Egreso (AM 00025-2025 · eq. HCU-080)'}
                </p>

                {evaluationType === 'INGRESO' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold mb-1">Fecha de Ingreso al Trabajo *</label>
                      <input
                        type="date"
                        value={fechaIngresoTrabajo}
                        onChange={e => setFechaIngresoTrabajo(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs mono"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold mb-1">
                        Antecedentes de Empleos Anteriores y Exposiciones Previas
                      </label>
                      <input
                        value={empleosAnteriores}
                        onChange={e => setEmpleosAnteriores(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                  </div>
                )}

                {evaluationType === 'PERIODICO' && (
                  <div>
                    <label className="block font-bold mb-1">
                      Seguimiento y Cambios Respecto a la Evaluación Anterior (Profesiograma)
                    </label>
                    <textarea
                      rows={2}
                      value={seguimientoCambios}
                      onChange={e => setSeguimientoCambios(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                )}

                {evaluationType === 'REINTEGRO' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block font-bold mb-1">Fecha de Reingreso *</label>
                        <input
                          type="date"
                          value={fechaReingreso}
                          onChange={e => setFechaReingreso(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl border text-xs mono"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">Días de Ausencia</label>
                        <input
                          type="number"
                          min={0}
                          value={diasAusencia}
                          onChange={e => setDiasAusencia(Number(e.target.value))}
                          className="w-full px-2.5 py-2 rounded-xl border text-xs mono"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">Motivo de Ausencia *</label>
                        <input
                          value={motivoAusencia}
                          onChange={e => setMotivoAusencia(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl border text-xs"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">Respaldo / Cert. IESS-MSP</label>
                        <input
                          value={certificadoRespaldoIess}
                          onChange={e => setCertificadoRespaldoIess(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl border text-xs"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold mb-1">
                        Evaluación de Recuperación y Necesidad de Adaptación del Puesto
                      </label>
                      <input
                        value={requiereAdaptacionPuesto}
                        onChange={e => setRequiereAdaptacionPuesto(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                  </div>
                )}

                {evaluationType === 'RETIRO' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold mb-1">Fecha Último Día Laboral *</label>
                        <input
                          type="date"
                          value={fechaUltimoDiaLaboral}
                          onChange={e => setFechaUltimoDiaLaboral(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border text-xs mono"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold mb-1">
                          Accidentes o Enfermedades Ocupacionales Durante la Relación Laboral
                        </label>
                        <input
                          value={accidentesDuranteRelacion}
                          onChange={e => setAccidentesDuranteRelacion(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border text-xs"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold mb-1">
                        Declaración / Constancia de Estado de Salud al Egreso
                      </label>
                      <input
                        value={declaracionSaludEgreso}
                        onChange={e => setDeclaracionSaludEgreso(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Cargo Evaluado</label>
                  <input
                    value={puestoEvaluado}
                    onChange={e => setPuestoEvaluado(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Motivo de Consulta</label>
                  <input
                    value={motivoConsulta}
                    onChange={e => setMotivoConsulta(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Actividades Principales del Puesto</label>
                <textarea
                  rows={2}
                  value={actividadesPuesto}
                  onChange={e => setActividadesPuesto(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Enfermedad Actual / Sintomatología</label>
                  <textarea
                    rows={2}
                    value={enfermedadActual}
                    onChange={e => setEnfermedadActual(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Antecedentes Clínicos y Alergias ({collaborator.alergias})</label>
                  <textarea
                    rows={2}
                    value={antecedentesClinicos}
                    onChange={e => setAntecedentesClinicos(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Antecedentes Quirúrgicos</label>
                  <input
                    value={antecedentesQuirurgicos}
                    onChange={e => setAntecedentesQuirurgicos(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Antecedentes Familiares</label>
                  <input
                    value={antecedentesFamiliares}
                    onChange={e => setAntecedentesFamiliares(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Tabaco</label>
                  <input
                    value={habitosToxicos.tabaco}
                    onChange={e => setHabitosToxicos({ ...habitosToxicos, tabaco: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Alcohol</label>
                  <input
                    value={habitosToxicos.alcohol}
                    onChange={e => setHabitosToxicos({ ...habitosToxicos, alcohol: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Actividad Física</label>
                  <input
                    value={actividadFisica}
                    onChange={e => setActividadFisica(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Medicación Habitual</label>
                  <input
                    value={medicacionHabitual}
                    onChange={e => setMedicacionHabitual(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Accidentes Laborales Previos</label>
                  <input
                    value={accidentesLaboralesPrevios}
                    onChange={e => setAccidentesLaboralesPrevios(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Enfermedades Profesionales Previas</label>
                  <input
                    value={enfermedadesProfesionalesPrevias}
                    onChange={e => setEnfermedadesProfesionalesPrevias(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: RISK FACTORS MATRIX */}
          {activeSection === 'riesgos' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                Object.entries(RISK_FACTOR_OPTIONS) as [
                  keyof RiskFactorSelection,
                  readonly string[],
                ][]
              ).map(([group, options]) => (
                <div
                  key={group}
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                    Factores {group}
                  </p>
                  <div className="space-y-1.5">
                    {options.map(opt => {
                      const active = factoresRiesgo[group].includes(opt)
                      return (
                        <label
                          key={opt}
                          className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg border cursor-pointer"
                          style={{
                            background: active ? 'var(--primary-soft)' : 'var(--card)',
                            borderColor: active ? 'var(--primary)' : 'var(--border)',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleRisk(group, opt)}
                            className="accent-[#00529b]"
                          />
                          <span>{opt}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SECTION 4: VITALS + REGIONAL PHYSICAL EXAM */}
          {activeSection === 'fisico' && (
            <div className="space-y-4">
              {/* Vitals */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                    <Activity className="w-4 h-4" />
                    Constantes Vitales y Antropometría
                  </span>
                  <span className="mono text-xs font-bold px-2.5 py-0.5 rounded-full badge-pendiente">
                    IMC: {signosVitales.imc} kg/m²
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold mb-1">TA (mmHg)</label>
                    <input
                      value={signosVitales.presionArterial}
                      onChange={e => updateVital('presionArterial', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold mb-1">FC (lpm)</label>
                    <input
                      type="number"
                      value={signosVitales.frecuenciaCardiaca}
                      onChange={e => updateVital('frecuenciaCardiaca', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold mb-1">Peso (kg)</label>
                    <input
                      type="number"
                      value={signosVitales.pesoKg}
                      onChange={e => updateVital('pesoKg', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold mb-1">Talla (cm)</label>
                    <input
                      type="number"
                      value={signosVitales.tallaCm}
                      onChange={e => updateVital('tallaCm', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>
              </div>

              {/* Regional Exam */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold uppercase" style={{ color: 'var(--primary)' }}>
                    Examen Físico Regional (SP = Sin Patología · CP = Con Patología)
                  </p>
                  <button
                    type="button"
                    onClick={() => setExamenFisico(createDefaultPhysicalExam())}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    Marcar todo SP (Normal)
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {PHYSICAL_REGIONS.map(reg => {
                    const entry = examenFisico[reg.key]
                    return (
                      <div
                        key={reg.key}
                        className="rounded-xl border p-2.5 space-y-2 text-xs"
                        style={{
                          background: 'var(--background)',
                          borderColor: entry.status === 'CP' ? '#f59e0b' : 'var(--border)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{reg.label}</span>
                          <div className="flex gap-1">
                            {(['SP', 'CP'] as const).map(st => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setPhysicalRegion(reg.key, st)}
                                className="px-2.5 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer border"
                                style={{
                                  background:
                                    entry.status === st
                                      ? st === 'SP'
                                        ? '#10b981'
                                        : '#f59e0b'
                                      : 'var(--card)',
                                  color: entry.status === st ? '#fff' : 'var(--muted-foreground)',
                                  borderColor: 'transparent',
                                }}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                        {entry.status === 'CP' && (
                          <input
                            value={entry.finding}
                            onChange={e => setPhysicalRegion(reg.key, 'CP', e.target.value)}
                            placeholder="Describe el hallazgo clínico..."
                            className="w-full px-2.5 py-1.5 rounded-lg border text-[11px]"
                            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: APTITUDE & AUTOMATIC CERTIFICATE */}
          {activeSection === 'aptitud' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <p className="font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                  H. Concepto de Aptitud Médica Laboral (Alimenta el Certificado Automático)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(['APTO', 'APTO_OBSERVACION', 'APTO_LIMITACIONES', 'NO_APTO'] as const).map(
                    st => {
                      const meta = APTITUDE_META[st]
                      const selected = aptitud === st
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setAptitud(st)}
                          className="p-3.5 rounded-xl border-2 text-center cursor-pointer transition-all"
                          style={{
                            background: selected ? meta.bgPrint : 'var(--background)',
                            borderColor: selected ? meta.color : 'var(--border)',
                            color: selected ? meta.color : 'var(--foreground)',
                          }}
                        >
                          <p className="font-extrabold text-xs">{meta.label}</p>
                        </button>
                      )
                    },
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">
                    Observaciones / Limitaciones Laborales (visible en Certificado)
                  </label>
                  <textarea
                    rows={2}
                    value={detalleLimitaciones}
                    onChange={e => setDetalleLimitaciones(e.target.value)}
                    placeholder="Ej. Sin restricciones médicas / Evitar cargas > 15 kg / Control auditivo en 6 meses..."
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Próximo Control (meses)</label>
                  <select
                    value={periodicidadControlMeses}
                    onChange={e => setPeriodicidadControlMeses(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border text-xs font-bold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value={3}>Cada 3 meses (seguimiento)</option>
                    <option value={6}>Cada 6 meses (vigilancia)</option>
                    <option value={12}>Cada 12 meses (anual MSP)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Recomendaciones Preventivas (visible en Certificado para Empresa y Colaborador)
                </label>
                <textarea
                  rows={2}
                  value={recomendaciones}
                  onChange={e => setRecomendaciones(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div>
                <label className="block font-bold mb-1.5">
                  EPP Recomendado para el Puesto ({eppRecomendado.length})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EPP_OPTIONS.map(epp => {
                    const active = eppRecomendado.includes(epp)
                    return (
                      <button
                        key={epp}
                        type="button"
                        onClick={() =>
                          setEppRecomendado(prev =>
                            active ? prev.filter(x => x !== epp) : [...prev, epp],
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer"
                        style={{
                          background: active ? 'var(--primary-soft)' : 'var(--background)',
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
              </div>

              {/* Mandatory MSP 00025-2025 Consent & Confidentiality */}
              <div
                className="rounded-xl border p-3.5 space-y-2"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                  <ShieldCheck className="w-4 h-4" />
                  Anexos Obligatorios Acuerdo Ministerial MSP 00025-2025
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentimientoTitular}
                    onChange={e => setConsentimientoTitular(e.target.checked)}
                    className="accent-[#00529b]"
                  />
                  <span>Autorización del titular / Consentimiento informado firmado</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acuerdoConfidencialidad}
                    onChange={e => setAcuerdoConfidencialidad(e.target.checked)}
                    className="accent-[#00529b]"
                  />
                  <span>
                    Acuerdo de confidencialidad ocupacional (LOPDP — el empleador recibirá
                    únicamente el Certificado de Aptitud)
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <div className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            Médico responsable: <strong style={{ color: 'var(--foreground)' }}>{currentUser.name}</strong>{' '}
            ({currentUser.mspRegistration ?? 'MSP-1024-88914'})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSubmit('BORRADOR')}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              Guardar Borrador
            </button>

            {requiresAptitudeStep && activeSection !== 'aptitud' ? (
              <button
                type="button"
                onClick={() => setActiveSection('aptitud')}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold text-white flex items-center gap-2 cursor-pointer shadow-sm"
                style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
              >
                <ClipboardCheck className="w-4 h-4" />
                Continuar a Ficha de Aptitud y Certificado →
              </button>
            ) : (
              <button
                type="button"
                disabled={requiresAptitudeStep && (!consentimientoTitular || !acuerdoConfidencialidad)}
                onClick={() => handleSubmit('EMITIDO')}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold text-white flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
              >
                <FileCheck2 className="w-4 h-4" />
                {requiresAptitudeStep
                  ? evaluationType === 'RETIRO'
                    ? 'Guardar Ficha de Retiro y Emitir Certificado'
                    : 'Guardar Ficha de Aptitud y Emitir Certificado'
                  : 'Guardar Ficha Periódica (Historia Clínica · Sin Certificado)'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
