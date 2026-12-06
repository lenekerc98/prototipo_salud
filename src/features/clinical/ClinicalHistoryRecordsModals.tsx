import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  HeartPulse,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  Syringe,
  Trash2,
  X,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  calculateImc,
  CIE10_CATALOG,
} from '@/domain/catalogs'
import { ALERT_LEVEL_META, evaluateVitalSignsAlerts } from '@/domain/examEvaluator'
import type {
  AptitudeCertificate,
  AptitudeStatus,
  Collaborator,
  Company,
  ExternalConsultationRecord,
  FemoDiagnosis,
  FemoEvaluation,
  UserAccount,
  VaccinationRecord,
  VitalSigns,
  WorkAccidentRecord,
} from '@/domain/types'
import { useApp } from '@/store/AppContext'

export const DEFAULT_CLINICAL_VITALS: VitalSigns = {
  presionArterial: '118/76',
  frecuenciaCardiaca: 74,
  frecuenciaRespiratoria: 16,
  temperatura: 36.5,
  saturacionO2: 99,
  pesoKg: 70,
  tallaCm: 170,
  imc: 24.2,
  perimetroAbdominal: 84,
}

const VACCINE_OPTIONS = [
  'Antitetánica (Td / dT)',
  'Hepatitis B',
  'Influenza Estacional',
  'COVID-19 (Refuerzo)',
  'Fiebre Amarilla',
  'Hepatitis A',
  'Neumococo',
  'Otra vacuna ocupacional',
]

const SPECIALTY_OPTIONS = [
  'Medicina General',
  'Medicina Ocupacional',
  'Traumatología y Ortopedia',
  'Cardiología',
  'Dermatología',
  'Oftalmología',
  'Otorrinolaringología',
  'Ginecología',
  'Psicología Clínica / Laboral',
  'Nutrición',
  'Neumología',
]

export function DayOneAntecedentsBanner({
  collaborator,
  evaluations,
  accidentsCount,
  vaccinesCount,
  consultationsCount,
  compact = false,
}: {
  collaborator: Collaborator
  evaluations: FemoEvaluation[]
  accidentsCount: number
  vaccinesCount: number
  consultationsCount: number
  compact?: boolean
}) {
  // Busca la ficha de INGRESO o la evaluación cronológica más antigua (Día 1)
  const sortedAsc = [...evaluations].sort((a, b) =>
    a.evaluationDate.localeCompare(b.evaluationDate),
  )
  const dayOneFemo =
    sortedAsc.find(e => e.evaluationType === 'INGRESO') ?? sortedAsc[0] ?? null

  return (
    <div
      className={`rounded-xl border ${compact ? 'p-3' : 'p-4'} space-y-2 text-xs`}
      style={{
        background: 'var(--primary-soft)',
        borderColor: 'rgba(0, 82, 155, 0.28)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
          style={{ color: 'var(--primary)' }}
        >
          <HeartPulse className="w-3.5 h-3.5" />
          Antecedentes Clínicos desde el 1er Día de Ingreso ({collaborator.fechaIngresoEmpresa || 'N/D'})
        </span>
        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
          <span className="px-2 py-0.5 rounded-full badge-pendiente">
            Sangre: {collaborator.tipoSangre}
          </span>
          <span className="px-2 py-0.5 rounded-full badge-observacion">
            Alergias: {collaborator.alergias || 'Ninguna'}
          </span>
          <span className="px-2 py-0.5 rounded-full badge-neutro">
            {evaluations.length} FEMO · {accidentsCount} Acc. · {vaccinesCount} Vac. ·{' '}
            {consultationsCount} Cons.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
        <div
          className="rounded-lg border px-2.5 py-1.5"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <p className="text-[9px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Ant. Clínicos (Día 1)
          </p>
          <p className="font-semibold line-clamp-2">
            {dayOneFemo?.antecedentesClinicos ?? 'Sin patologías crónicas registradas en ingreso.'}
          </p>
        </div>
        <div
          className="rounded-lg border px-2.5 py-1.5"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <p className="text-[9px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Ant. Quirúrgicos / Familiares
          </p>
          <p className="font-semibold line-clamp-2">
            {dayOneFemo
              ? `Qx: ${dayOneFemo.antecedentesQuirurgicos} · Fam: ${dayOneFemo.antecedentesFamiliares}`
              : 'Sin antecedentes quirúrgicos ni familiares reportados.'}
          </p>
        </div>
        <div
          className="rounded-lg border px-2.5 py-1.5"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <p className="text-[9px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Hábitos y Medicación Habitual
          </p>
          <p className="font-semibold line-clamp-2">
            {dayOneFemo
              ? `Tabaco: ${dayOneFemo.habitosToxicos.tabaco} · Med: ${dayOneFemo.medicacionHabitual}`
              : 'Sin medicación habitual registrada.'}
          </p>
        </div>
        <div
          className="rounded-lg border px-2.5 py-1.5"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <p className="text-[9px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Accidentes / Enf. Previas (Día 1)
          </p>
          <p className="font-semibold line-clamp-2">
            {dayOneFemo
              ? `${dayOneFemo.accidentesLaboralesPrevios} · ${dayOneFemo.enfermedadesProfesionalesPrevias}`
              : 'Sin accidentes ni enfermedades ocupacionales previas.'}
          </p>
        </div>
      </div>
    </div>
  )
}

export function VitalSignsInputBlock({
  vitals,
  onChange,
}: {
  vitals: VitalSigns
  onChange: (next: VitalSigns) => void
}) {
  const vitalAlerts = evaluateVitalSignsAlerts(vitals)

  function updateField<K extends keyof VitalSigns>(field: K, value: VitalSigns[K]) {
    const next = { ...vitals, [field]: value }
    if (field === 'pesoKg' || field === 'tallaCm') {
      next.imc = calculateImc(next.pesoKg, next.tallaCm)
    }
    onChange(next)
  }

  return (
    <div
      className="rounded-xl border p-3.5 space-y-2.5"
      style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
          style={{ color: 'var(--primary)' }}
        >
          <Activity className="w-4 h-4" />
          Toma Obligatoria de Signos Vitales y Antropometría
        </span>
        <span
          className={`mono text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
            vitals.imc >= 30
              ? 'badge-alto'
              : vitals.imc >= 25
                ? 'badge-medio'
                : vitals.imc > 0 && vitals.imc < 18.5
                  ? 'badge-bajo'
                  : 'badge-apto'
          }`}
        >
          IMC: {vitals.imc} kg/m²
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div>
          <label className="block text-[10px] font-bold mb-1">Presión Arterial (mmHg) *</label>
          <input
            required
            value={vitals.presionArterial}
            onChange={e => updateField('presionArterial', e.target.value)}
            placeholder="120/80"
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">FC (lpm) *</label>
          <input
            required
            type="number"
            value={vitals.frecuenciaCardiaca}
            onChange={e => updateField('frecuenciaCardiaca', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">FR (rpm) *</label>
          <input
            required
            type="number"
            value={vitals.frecuenciaRespiratoria}
            onChange={e => updateField('frecuenciaRespiratoria', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">Temp (°C) *</label>
          <input
            required
            type="number"
            step="0.1"
            value={vitals.temperatura}
            onChange={e => updateField('temperatura', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">SatO2 (%) *</label>
          <input
            required
            type="number"
            value={vitals.saturacionO2}
            onChange={e => updateField('saturacionO2', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">Peso (kg) *</label>
          <input
            required
            type="number"
            step="0.5"
            value={vitals.pesoKg}
            onChange={e => updateField('pesoKg', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">Talla (cm) *</label>
          <input
            required
            type="number"
            value={vitals.tallaCm}
            onChange={e => updateField('tallaCm', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">Perím. Abd. (cm)</label>
          <input
            type="number"
            value={vitals.perimetroAbdominal ?? 84}
            onChange={e => updateField('perimetroAbdominal', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
      </div>

      {vitalAlerts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {vitalAlerts.map((va, i) => (
            <span
              key={i}
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${ALERT_LEVEL_META[va.level].badgeClass}`}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              {va.level}: {va.message}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function AptitudeStepBlock({
  aptitud,
  setAptitud,
  detalleLimitaciones,
  setDetalleLimitaciones,
  recomendaciones,
  setRecomendaciones,
}: {
  aptitud: AptitudeStatus
  setAptitud: (s: AptitudeStatus) => void
  detalleLimitaciones: string
  setDetalleLimitaciones: (v: string) => void
  recomendaciones: string
  setRecomendaciones: (v: string) => void
}) {
  return (
    <div className="space-y-3.5 text-xs">
      <div
        className="rounded-xl border p-3.5 space-y-2.5"
        style={{ background: 'var(--primary-soft)', borderColor: 'rgba(0, 82, 155, 0.25)' }}
      >
        <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
          Ficha de Aptitud Médica Laboral (Emite Certificado Automático con FirmaEC)
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(['APTO', 'APTO_OBSERVACION', 'APTO_LIMITACIONES', 'NO_APTO'] as const).map(st => {
            const meta = APTITUDE_META[st]
            const active = aptitud === st
            return (
              <button
                key={st}
                type="button"
                onClick={() => setAptitud(st)}
                className="p-2.5 rounded-xl border text-center font-extrabold text-[11px] cursor-pointer transition-all"
                style={{
                  background: active ? meta.bgPrint : 'var(--card)',
                  borderColor: active ? meta.color : 'var(--border)',
                  borderWidth: active ? '2px' : '1px',
                  color: active ? meta.color : 'var(--muted-foreground)',
                }}
              >
                {meta.label}
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <label className="block font-bold mb-1">Observaciones / Limitaciones Laborales</label>
        <textarea
          rows={2}
          value={detalleLimitaciones}
          onChange={e => setDetalleLimitaciones(e.target.value)}
          placeholder="Ej. Sin restricciones para retornar a sus labores / Restricción temporal de carga pesada..."
          className="w-full px-3 py-2 rounded-xl border text-xs"
          style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
        />
      </div>

      <div>
        <label className="block font-bold mb-1">Recomendaciones Preventivas (visibles en Certificado)</label>
        <textarea
          rows={2}
          value={recomendaciones}
          onChange={e => setRecomendaciones(e.target.value)}
          placeholder="Ej. Control médico en 7 días, cumplir tratamiento prescrito y uso de EPP..."
          className="w-full px-3 py-2 rounded-xl border text-xs"
          style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
        />
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. MODAL: ACCIDENTE LABORAL (Signos Vitales -> Ficha Accidente -> Aptitud)
   ═══════════════════════════════════════════════════════════════════════════ */
export function WorkAccidentModal({
  collaborator,
  company,
  currentUser,
  evaluations,
  accidentsCount,
  vaccinesCount,
  consultationsCount,
  onClose,
  onCertificateEmitted,
  onRecordCreated,
}: {
  collaborator: Collaborator
  company: Company
  currentUser: UserAccount
  evaluations: FemoEvaluation[]
  accidentsCount: number
  vaccinesCount: number
  consultationsCount: number
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onRecordCreated?: (record: WorkAccidentRecord, cert?: AptitudeCertificate) => void
}) {
  const { addWorkAccident } = useApp()
  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10))
  const [eventTime, setEventTime] = useState('09:30')
  const [areaLugar, setAreaLugar] = useState(collaborator.area)
  const [tipoEvento, setTipoEvento] = useState<
    'ACCIDENTE_TRABAJO' | 'INCIDENTE' | 'TRAYECTO_IN_ITINERE'
  >('ACCIDENTE_TRABAJO')
  const [parteCuerpo, setParteCuerpo] = useState('Mano / Extremidad superior')
  const [tipoLesion, setTipoLesion] = useState('Contusión / Traumatismo leve')
  const [agenteCausal, setAgenteCausal] = useState('Manipulación de herramienta / maquinaria')
  const [descripcionEvento, setDescripcionEvento] = useState('')
  const [atencionInicial, setAtencionInicial] = useState(
    'Valoración médica ocupacional, control de signos vitales, curación y analgesia.',
  )
  const [vitals, setVitals] = useState<VitalSigns>(DEFAULT_CLINICAL_VITALS)
  const [diasReposo, setDiasReposo] = useState(0)
  const [reportadoIess, setReportadoIess] = useState(true)
  const [usabaEpp, setUsabaEpp] = useState(true)
  const [eppDetalle, setEppDetalle] = useState('Casco, guantes de seguridad y botas dieléctricas')
  const [testigos, setTestigos] = useState('Supervisor de turno en área operativa')
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>([])
  const [cieQuery, setCieQuery] = useState('')

  // Step 2: Ficha de Aptitud
  const [aptitud, setAptitud] = useState<AptitudeStatus>('APTO_OBSERVACION')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState('')
  const [recomendaciones, setRecomendaciones] = useState(
    'Seguimiento ocupacional post-evento, reevaluación médica y cumplimiento estricto de EPP.',
  )

  const filteredCie = CIE10_CATALOG.filter(item => {
    const q = cieQuery.toLowerCase().trim()
    if (!q) return true
    return item.code.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)
  })

  function handleFinalSubmit() {
    const { record, certificate } = addWorkAccident({
      companyId: company.id,
      collaboratorId: collaborator.id,
      eventDate,
      eventTime,
      areaLugar,
      tipoEvento,
      parteCuerpo,
      tipoLesion,
      agenteCausal,
      descripcionEvento: descripcionEvento.trim() || 'Evento laboral reportado en puesto de trabajo.',
      atencionInicial,
      signosVitales: vitals,
      diagnosticos,
      diasReposo,
      reportadoIess,
      usabaEpp,
      eppDetalle,
      testigos,
      aptitud,
      detalleLimitaciones,
      recomendaciones,
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
    })
    onClose()
    if (onRecordCreated) {
      onRecordCreated(record, certificate)
    } else if (certificate) {
      onCertificateEmitted(certificate)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className="w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(135deg, #b45309 0%, #dc2626 100%)' }}
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-90">
                HISTORIAL CLÍNICO HC N.° {collaborator.cedula} · ACCIDENTE LABORAL (IESS / SGRT)
              </p>
              <h2 className="font-display text-base font-extrabold">
                Ficha de Accidente Laboral · {collaborator.nombres} {collaborator.apellidos}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b flex items-center gap-2 text-xs" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setStep('FICHA')}
            className="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            style={{
              background: step === 'FICHA' ? 'var(--primary)' : 'var(--muted)',
              color: step === 'FICHA' ? '#fff' : 'var(--foreground)',
            }}
          >
            1. Signos Vitales y Ficha de Accidente
          </button>
          <button
            type="button"
            onClick={() => setStep('APTITUD')}
            className="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            style={{
              background: step === 'APTITUD' ? 'var(--primary)' : 'var(--muted)',
              color: step === 'APTITUD' ? '#fff' : 'var(--foreground)',
            }}
          >
            2. Ficha de Aptitud y Certificado Automático
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <DayOneAntecedentsBanner
            collaborator={collaborator}
            evaluations={evaluations}
            accidentsCount={accidentsCount}
            vaccinesCount={vaccinesCount}
            consultationsCount={consultationsCount}
            compact
          />

          {step === 'FICHA' ? (
            <>
              <VitalSignsInputBlock vitals={vitals} onChange={setVitals} />

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold mb-1">Fecha Evento *</label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={e => setEventDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Hora Evento</label>
                  <input
                    type="time"
                    value={eventTime}
                    onChange={e => setEventTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Tipo de Evento</label>
                  <select
                    value={tipoEvento}
                    onChange={e => setTipoEvento(e.target.value as typeof tipoEvento)}
                    className="w-full px-2.5 py-2 rounded-xl border font-semibold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="ACCIDENTE_TRABAJO">Accidente de Trabajo</option>
                    <option value="TRAYECTO_IN_ITINERE">Accidente In Itinere (Trayecto)</option>
                    <option value="INCIDENTE">Incidente sin baja</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Días de Reposo</label>
                  <input
                    type="number"
                    min={0}
                    value={diasReposo}
                    onChange={e => setDiasReposo(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Lugar / Área</label>
                  <input
                    value={areaLugar}
                    onChange={e => setAreaLugar(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Parte del Cuerpo Afectada</label>
                  <input
                    value={parteCuerpo}
                    onChange={e => setParteCuerpo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Tipo de Lesión</label>
                  <input
                    value={tipoLesion}
                    onChange={e => setTipoLesion(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Agente Causal / Mecanismo</label>
                  <input
                    value={agenteCausal}
                    onChange={e => setAgenteCausal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reportadoIess}
                      onChange={e => setReportadoIess(e.target.checked)}
                      className="accent-[#00529b]"
                    />
                    Notificado / Reporte IESS (SGRT · Art. 44 — plazo 10 días)
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usabaEpp}
                      onChange={e => setUsabaEpp(e.target.checked)}
                      className="accent-[#00529b]"
                    />
                    Usaba EPP al momento del evento
                  </label>
                </div>
                <div>
                  <label className="block font-bold mb-1">Detalle de EPP utilizado</label>
                  <input
                    value={eppDetalle}
                    onChange={e => setEppDetalle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Testigos del Evento (SGRT)</label>
                  <input
                    value={testigos}
                    onChange={e => setTestigos(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Descripción del Accidente *</label>
                <textarea
                  rows={2}
                  value={descripcionEvento}
                  onChange={e => setDescripcionEvento(e.target.value)}
                  placeholder="Relato cronológico de cómo ocurrió el accidente laboral..."
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Atención Médica Inicial / Conducta</label>
                <textarea
                  rows={2}
                  value={atencionInicial}
                  onChange={e => setAtencionInicial(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              {/* CIE-10 */}
              <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}>
                <p className="font-bold">Diagnóstico CIE-10 del Accidente ({diagnosticos.length})</p>
                {diagnosticos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {diagnosticos.map((d, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold badge-pendiente">
                        {d.code} · {d.description}
                        <button type="button" onClick={() => setDiagnosticos(prev => prev.filter((_, i) => i !== idx))}>
                          <Trash2 className="w-3 h-3 text-red-500 cursor-pointer" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    value={cieQuery}
                    onChange={e => setCieQuery(e.target.value)}
                    placeholder="Buscar CIE-10..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {filteredCie.slice(0, 8).map(c => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        if (!diagnosticos.some(d => d.code === c.code)) {
                          setDiagnosticos(prev => [
                            ...prev,
                            { code: c.code, description: c.description, type: 'DEFINITIVO', relatedToWork: true },
                          ])
                        }
                      }}
                      className="text-[10px] font-bold px-2 py-1 rounded border cursor-pointer"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                    >
                      + {c.code} {c.description.slice(0, 28)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <AptitudeStepBlock
              aptitud={aptitud}
              setAptitud={setAptitud}
              detalleLimitaciones={detalleLimitaciones}
              setDetalleLimitaciones={setDetalleLimitaciones}
              recomendaciones={recomendaciones}
              setRecomendaciones={setRecomendaciones}
            />
          )}
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            Cancelar
          </button>
          {step === 'FICHA' ? (
            <button
              type="button"
              onClick={() => setStep('APTITUD')}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <ClipboardCheck className="w-4 h-4" />
              Continuar a Ficha de Aptitud y Certificado →
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinalSubmit}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <FileCheck2 className="w-4 h-4" />
              Guardar Accidente y Emitir Certificado de Aptitud
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. MODAL: VACUNACIÓN OCUPACIONAL (Signos Vitales -> Vacuna -> Aptitud)
   ═══════════════════════════════════════════════════════════════════════════ */
export function VaccinationModal({
  collaborator,
  company,
  currentUser,
  evaluations,
  accidentsCount,
  vaccinesCount,
  consultationsCount,
  onClose,
  onCertificateEmitted,
  onRecordCreated,
}: {
  collaborator: Collaborator
  company: Company
  currentUser: UserAccount
  evaluations: FemoEvaluation[]
  accidentsCount: number
  vaccinesCount: number
  consultationsCount: number
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onRecordCreated?: (record: VaccinationRecord, cert?: AptitudeCertificate) => void
}) {
  const { addVaccination } = useApp()
  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [vacunaNombre, setVacunaNombre] = useState(VACCINE_OPTIONS[0])
  const [dosis, setDosis] = useState<'1RA_DOSIS' | '2DA_DOSIS' | '3RA_DOSIS' | 'REFUERZO' | 'UNICA'>('1RA_DOSIS')
  const [lote, setLote] = useState('LOTE-EC-2026A')
  const [laboratorioFabricante, setLaboratorioFabricante] = useState('Sanofi Pasteur / MSP PAI')
  const [fechaCaducidad, setFechaCaducidad] = useState('2027-12-31')
  const [viaAplicacion, setViaAplicacion] = useState<'INTRAMUSCULAR' | 'SUBCUTANEA' | 'ORAL'>('INTRAMUSCULAR')
  const [sitioAnatomico, setSitioAnatomico] = useState('Deltoides brazo izquierdo')
  const [proximaDosis, setProximaDosis] = useState('')
  const [reaccionAdversa, setReaccionAdversa] = useState('Ninguna reacción adversa inmediata.')
  const [vitals, setVitals] = useState<VitalSigns>(DEFAULT_CLINICAL_VITALS)

  // Step 2: Ficha de Aptitud
  const [aptitud, setAptitud] = useState<AptitudeStatus>('APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(
    'Sin restricciones médicas posteriores a inmunización ocupacional.',
  )
  const [recomendaciones, setRecomendaciones] = useState(
    'Mantener esquema de vacunación ocupacional al día y reportar cualquier síntoma local.',
  )

  function handleFinalSubmit() {
    const { record, certificate } = addVaccination({
      companyId: company.id,
      collaboratorId: collaborator.id,
      date,
      vacunaNombre,
      dosis,
      lote,
      laboratorioFabricante,
      fechaCaducidad,
      viaAplicacion,
      sitioAnatomico,
      proximaDosis: proximaDosis || undefined,
      reaccionAdversa,
      signosVitales: vitals,
      aptitud,
      observaciones: recomendaciones,
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
    })
    onClose()
    if (onRecordCreated) {
      onRecordCreated(record, certificate)
    } else if (certificate) {
      onCertificateEmitted(certificate)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className="w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(135deg, #0d9488 0%, #0284c7 100%)' }}
        >
          <div className="flex items-center gap-2.5">
            <Syringe className="w-5 h-5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-90">
                HISTORIAL CLÍNICO HC N.° {collaborator.cedula} · ATENCIONES MÉDICAS · VACUNACIÓN
              </p>
              <h2 className="font-display text-base font-extrabold">
                Registro de Vacunación · {collaborator.nombres} {collaborator.apellidos}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b flex items-center gap-2 text-xs" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setStep('FICHA')}
            className="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            style={{
              background: step === 'FICHA' ? 'var(--primary)' : 'var(--muted)',
              color: step === 'FICHA' ? '#fff' : 'var(--foreground)',
            }}
          >
            1. Signos Vitales y Ficha de Vacunación
          </button>
          <button
            type="button"
            onClick={() => setStep('APTITUD')}
            className="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            style={{
              background: step === 'APTITUD' ? 'var(--primary)' : 'var(--muted)',
              color: step === 'APTITUD' ? '#fff' : 'var(--foreground)',
            }}
          >
            2. Ficha de Aptitud y Certificado Automático
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <DayOneAntecedentsBanner
            collaborator={collaborator}
            evaluations={evaluations}
            accidentsCount={accidentsCount}
            vaccinesCount={vaccinesCount}
            consultationsCount={consultationsCount}
            compact
          />

          {step === 'FICHA' ? (
            <>
              <VitalSignsInputBlock vitals={vitals} onChange={setVitals} />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Vacuna Aplicada *</label>
                  <select
                    value={vacunaNombre}
                    onChange={e => setVacunaNombre(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border font-semibold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    {VACCINE_OPTIONS.map(v => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Dosis *</label>
                  <select
                    value={dosis}
                    onChange={e => setDosis(e.target.value as typeof dosis)}
                    className="w-full px-3 py-2 rounded-xl border font-semibold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="1RA_DOSIS">1ra Dosis</option>
                    <option value="2DA_DOSIS">2da Dosis</option>
                    <option value="3RA_DOSIS">3ra Dosis</option>
                    <option value="REFUERZO">Refuerzo</option>
                    <option value="UNICA">Dosis Única</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Fecha de Aplicación *</label>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Nro. de Lote *</label>
                  <input
                    value={lote}
                    onChange={e => setLote(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Laboratorio Fabricante (PAI) *</label>
                  <input
                    value={laboratorioFabricante}
                    onChange={e => setLaboratorioFabricante(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Fecha de Caducidad</label>
                  <input
                    type="date"
                    value={fechaCaducidad}
                    onChange={e => setFechaCaducidad(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Vía de Administración</label>
                  <select
                    value={viaAplicacion}
                    onChange={e => setViaAplicacion(e.target.value as typeof viaAplicacion)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="INTRAMUSCULAR">Intramuscular (IM)</option>
                    <option value="SUBCUTANEA">Subcutánea (SC)</option>
                    <option value="ORAL">Oral</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Sitio Anatómico (PAI) *</label>
                  <input
                    value={sitioAnatomico}
                    onChange={e => setSitioAnatomico(e.target.value)}
                    placeholder="Ej. Deltoides brazo izquierdo"
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Próxima Dosis (Opcional)</label>
                  <input
                    type="date"
                    value={proximaDosis}
                    onChange={e => setProximaDosis(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Observación / Reacción Post-Vacunación</label>
                <input
                  value={reaccionAdversa}
                  onChange={e => setReaccionAdversa(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
            </>
          ) : (
            <AptitudeStepBlock
              aptitud={aptitud}
              setAptitud={setAptitud}
              detalleLimitaciones={detalleLimitaciones}
              setDetalleLimitaciones={setDetalleLimitaciones}
              recomendaciones={recomendaciones}
              setRecomendaciones={setRecomendaciones}
            />
          )}
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            Cancelar
          </button>
          {step === 'FICHA' ? (
            <button
              type="button"
              onClick={() => setStep('APTITUD')}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <ClipboardCheck className="w-4 h-4" />
              Continuar a Ficha de Aptitud y Certificado →
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinalSubmit}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <FileCheck2 className="w-4 h-4" />
              Guardar Vacunación y Emitir Certificado de Aptitud
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. MODAL: CONSULTA EXTERNA HCU-002 (General o Especialidad -> Signos Vitales -> Aptitud)
   ═══════════════════════════════════════════════════════════════════════════ */
export function ExternalConsultationModal({
  collaborator,
  company,
  currentUser,
  evaluations,
  accidentsCount,
  vaccinesCount,
  consultationsCount,
  initialTipoAtencion = 'CONSULTA_GENERAL',
  onClose,
  onCertificateEmitted,
  onRecordCreated,
}: {
  collaborator: Collaborator
  company: Company
  currentUser: UserAccount
  evaluations: FemoEvaluation[]
  accidentsCount: number
  vaccinesCount: number
  consultationsCount: number
  initialTipoAtencion?: 'CONSULTA_GENERAL' | 'ESPECIALIDAD'
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onRecordCreated?: (record: ExternalConsultationRecord, cert?: AptitudeCertificate) => void
}) {
  const { addExternalConsultation } = useApp()
  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [tipoConsulta, setTipoConsulta] = useState<'PRIMERA_VEZ' | 'SUBSECUENTE'>('PRIMERA_VEZ')
  const [tipoAtencion, setTipoAtencion] = useState<'CONSULTA_GENERAL' | 'ESPECIALIDAD'>(
    initialTipoAtencion,
  )
  const [especialidad, setEspecialidad] = useState(
    initialTipoAtencion === 'ESPECIALIDAD' ? 'Traumatología y Ortopedia' : 'Medicina General',
  )
  const [motivoConsulta, setMotivoConsulta] = useState('')
  const [enfermedadActual, setEnfermedadActual] = useState('')
  const [vitals, setVitals] = useState<VitalSigns>(DEFAULT_CLINICAL_VITALS)
  const [revisionOrganosSistemas, setRevisionOrganosSistemas] = useState(
    'Órganos de los sentidos, respiratorio, cardiovascular, digestivo, urinario y neurológico sin patología aparente.',
  )
  const [examenFisicoResumen, setExamenFisicoResumen] = useState(
    'Paciente consciente, orientado, cardiopulmonar sin ruidos sobreañadidos, abdomen blando depresible.',
  )
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>([])
  const [cieQuery, setCieQuery] = useState('')
  const [tratamientoReceta, setTratamientoReceta] = useState('')
  const [diasReposo, setDiasReposo] = useState(0)

  // Step 2: Ficha de Aptitud
  const [aptitud, setAptitud] = useState<AptitudeStatus>('APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState('')
  const [recomendaciones, setRecomendaciones] = useState(
    'Cumplir tratamiento prescrito en consulta externa y control según evolución clínica.',
  )

  const filteredCie = CIE10_CATALOG.filter(item => {
    const q = cieQuery.toLowerCase().trim()
    if (!q) return true
    return item.code.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)
  })

  function handleFinalSubmit() {
    const { record, certificate } = addExternalConsultation({
      companyId: company.id,
      collaboratorId: collaborator.id,
      date,
      tipoConsulta,
      tipoAtencion,
      especialidad: tipoAtencion === 'CONSULTA_GENERAL' ? 'Medicina General' : especialidad,
      motivoConsulta: motivoConsulta.trim() || 'Consulta médica general / seguimiento.',
      enfermedadActual: enfermedadActual.trim() || 'Cuadro clínico evaluado en consulta externa.',
      signosVitales: vitals,
      revisionOrganosSistemas,
      examenFisicoResumen,
      diagnosticos,
      tratamientoReceta: tratamientoReceta.trim() || 'Medidas generales y control ambulatorio.',
      diasReposo,
      aptitud,
      detalleLimitaciones,
      recomendaciones,
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
    })
    onClose()
    if (onRecordCreated) {
      onRecordCreated(record, certificate)
    } else if (certificate) {
      onCertificateEmitted(certificate)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className="w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(135deg, #00529b 0%, #4f46e5 100%)' }}
        >
          <div className="flex items-center gap-2.5">
            <Stethoscope className="w-5 h-5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-90">
                HC N.° {collaborator.cedula} · FORMULARIO SNS-MSP/HCU-002 · FICHA DE CONSULTA
                EXTERNA (GENERAL / ESPECIALIDAD)
              </p>
              <h2 className="font-display text-base font-extrabold">
                Consulta Externa · {collaborator.nombres} {collaborator.apellidos} (
                {calculateAge(collaborator.fechaNacimiento)} años)
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b flex items-center gap-2 text-xs" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setStep('FICHA')}
            className="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            style={{
              background: step === 'FICHA' ? 'var(--primary)' : 'var(--muted)',
              color: step === 'FICHA' ? '#fff' : 'var(--foreground)',
            }}
          >
            1. Signos Vitales y Ficha Consulta Externa (HCU-002)
          </button>
          <button
            type="button"
            onClick={() => setStep('APTITUD')}
            className="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            style={{
              background: step === 'APTITUD' ? 'var(--primary)' : 'var(--muted)',
              color: step === 'APTITUD' ? '#fff' : 'var(--foreground)',
            }}
          >
            2. Ficha de Aptitud y Certificado Automático
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <DayOneAntecedentsBanner
            collaborator={collaborator}
            evaluations={evaluations}
            accidentsCount={accidentsCount}
            vaccinesCount={vaccinesCount}
            consultationsCount={consultationsCount}
            compact
          />

          {step === 'FICHA' ? (
            <>
              <VitalSignsInputBlock vitals={vitals} onChange={setVitals} />

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block font-bold mb-1">Modalidad (Bloque B)</label>
                  <select
                    value={tipoConsulta}
                    onChange={e => setTipoConsulta(e.target.value as typeof tipoConsulta)}
                    className="w-full px-2.5 py-2 rounded-xl border font-bold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="PRIMERA_VEZ">Primera vez</option>
                    <option value="SUBSECUENTE">Subsecuente</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Tipo de Consulta *</label>
                  <select
                    value={tipoAtencion}
                    onChange={e => {
                      const val = e.target.value as typeof tipoAtencion
                      setTipoAtencion(val)
                      if (val === 'CONSULTA_GENERAL') setEspecialidad('Medicina General')
                      else if (especialidad === 'Medicina General') setEspecialidad('Traumatología y Ortopedia')
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border font-bold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="CONSULTA_GENERAL">Consulta General</option>
                    <option value="ESPECIALIDAD">Especialidad Médica</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Especialidad</label>
                  <select
                    value={especialidad}
                    disabled={tipoAtencion === 'CONSULTA_GENERAL'}
                    onChange={e => setEspecialidad(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border disabled:opacity-60"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    {SPECIALTY_OPTIONS.map(s => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Fecha de Atención *</label>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Días de Reposo</label>
                  <input
                    type="number"
                    min={0}
                    value={diasReposo}
                    onChange={e => setDiasReposo(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Motivo de Consulta *</label>
                  <input
                    value={motivoConsulta}
                    onChange={e => setMotivoConsulta(e.target.value)}
                    placeholder="Ej. Cefalea, lumbalgia, control de presión arterial..."
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Enfermedad Actual / Evolución</label>
                  <input
                    value={enfermedadActual}
                    onChange={e => setEnfermedadActual(e.target.value)}
                    placeholder="Tiempo de evolución y síntomas principales..."
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">
                    Bloque G · Revisión Actual de Órganos y Sistemas (HCU-002)
                  </label>
                  <textarea
                    rows={2}
                    value={revisionOrganosSistemas}
                    onChange={e => setRevisionOrganosSistemas(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    Bloque H · Examen Físico Regional y Sistémico (HCU-002)
                  </label>
                  <textarea
                    rows={2}
                    value={examenFisicoResumen}
                    onChange={e => setExamenFisicoResumen(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              {/* CIE-10 */}
              <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}>
                <p className="font-bold">Diagnóstico CIE-10 ({diagnosticos.length})</p>
                {diagnosticos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {diagnosticos.map((d, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold badge-pendiente">
                        {d.code} · {d.description}
                        <button type="button" onClick={() => setDiagnosticos(prev => prev.filter((_, i) => i !== idx))}>
                          <Trash2 className="w-3 h-3 text-red-500 cursor-pointer" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    value={cieQuery}
                    onChange={e => setCieQuery(e.target.value)}
                    placeholder="Buscar CIE-10 (ej. J06, M54.5, I10, R51)..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {filteredCie.slice(0, 8).map(c => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        if (!diagnosticos.some(d => d.code === c.code)) {
                          setDiagnosticos(prev => [
                            ...prev,
                            { code: c.code, description: c.description, type: 'DEFINITIVO', relatedToWork: false },
                          ])
                        }
                      }}
                      className="text-[10px] font-bold px-2 py-1 rounded border cursor-pointer"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                    >
                      <Plus className="w-2.5 h-2.5 inline mr-0.5" />
                      {c.code} {c.description.slice(0, 28)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Plan Terapéutico / Prescripción (Receta)</label>
                <textarea
                  rows={2}
                  value={tratamientoReceta}
                  onChange={e => setTratamientoReceta(e.target.value)}
                  placeholder="Ej. Paracetamol 500mg VO c/8h por 3 días, hidratación oral, signos de alarma..."
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
            </>
          ) : (
            <AptitudeStepBlock
              aptitud={aptitud}
              setAptitud={setAptitud}
              detalleLimitaciones={detalleLimitaciones}
              setDetalleLimitaciones={setDetalleLimitaciones}
              recomendaciones={recomendaciones}
              setRecomendaciones={setRecomendaciones}
            />
          )}
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            Cancelar
          </button>
          {step === 'FICHA' ? (
            <button
              type="button"
              onClick={() => setStep('APTITUD')}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <ClipboardCheck className="w-4 h-4" />
              Continuar a Ficha de Aptitud y Certificado →
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinalSubmit}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <CheckCircle2 className="w-4 h-4" />
              Guardar Consulta HCU-002 y Emitir Certificado de Aptitud
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
