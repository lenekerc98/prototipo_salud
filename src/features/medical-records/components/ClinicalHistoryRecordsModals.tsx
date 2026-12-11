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
import { LAB_ORDER_SECTIONS, PHYSIO_PLAN_GROUPS } from '@/features/medical-records/catalogs/clinicalOrdersCatalog'
import { ALERT_LEVEL_META, evaluateVitalSignsAlerts } from '@/domain/examEvaluator'
import type {
  AptitudeCertificate,
  AptitudeStatus,
  Collaborator,
  Company,
  ExternalConsultationRecord,
  FemoDiagnosis,
  FemoEvaluation,
  PrescriptionMedication,
  UserAccount,
  VaccinationRecord,
  VitalSigns,
  WorkAccidentRecord,
} from '@/domain/types'
import { collectCollaboratorCarryoverProfile } from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { Hcu077AntecedentsDetail } from '@/features/medical-records/components/Hcu077AntecedentsDetail'
import { useApp } from '@/app/providers/AppContext'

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
  // Antecedentes más actualizados (la última ficha que los registró en formato HCU-077 completo)
  const latestDetailedFemo =
    [...sortedAsc].reverse().find(e => e.hcu077) ?? sortedAsc[sortedAsc.length - 1] ?? null
  const [showFull, setShowFull] = useState(false)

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
          {latestDetailedFemo && (
            <button
              type="button"
              onClick={() => setShowFull(v => !v)}
              className="px-2 py-0.5 rounded-full border cursor-pointer"
              style={{ borderColor: 'var(--primary)', color: 'var(--primary)', background: 'var(--card)' }}
            >
              {showFull ? 'Ocultar detalle' : 'Ver antecedentes completos'}
            </button>
          )}
        </div>
      </div>

      {showFull && latestDetailedFemo && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
            Registrados en {latestDetailedFemo.folio} · {latestDetailedFemo.evaluationDate}
          </p>
          <Hcu077AntecedentsDetail femo={latestDetailedFemo} collaborator={collaborator} />
        </div>
      )}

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
          className={`mono text-[11px] font-bold px-2.5 py-0.5 rounded-full ${vitals.imc >= 30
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
            value={vitals.frecuenciaCardiaca || ''}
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
            value={vitals.frecuenciaRespiratoria || ''}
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
            value={vitals.temperatura || ''}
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
            value={vitals.saturacionO2 || ''}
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
            value={vitals.pesoKg || ''}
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
            value={vitals.tallaCm || ''}
            onChange={e => updateField('tallaCm', Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-lg border mono"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold mb-1">Perím. Abd. (cm)</label>
          <input
            type="number"
            value={vitals.perimetroAbdominal || ''}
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
  existingRecord,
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
  existingRecord?: WorkAccidentRecord
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onRecordCreated?: (record: WorkAccidentRecord, cert?: AptitudeCertificate) => void
}) {
  const { addWorkAccident, updateWorkAccident } = useApp()
  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')
  const [eventDate, setEventDate] = useState(
    existingRecord?.eventDate ?? new Date().toISOString().slice(0, 10),
  )
  const [eventTime, setEventTime] = useState(existingRecord?.eventTime ?? '09:30')
  const [areaLugar, setAreaLugar] = useState(existingRecord?.areaLugar ?? collaborator.area)
  const [tipoEvento, setTipoEvento] = useState<
    'ACCIDENTE_TRABAJO' | 'INCIDENTE' | 'TRAYECTO_IN_ITINERE'
  >(existingRecord?.tipoEvento ?? 'ACCIDENTE_TRABAJO')
  const [parteCuerpo, setParteCuerpo] = useState(
    existingRecord?.parteCuerpo ?? 'Mano / Extremidad superior',
  )
  const [tipoLesion, setTipoLesion] = useState(
    existingRecord?.tipoLesion ?? 'Contusión / Traumatismo leve',
  )
  const [agenteCausal, setAgenteCausal] = useState(
    existingRecord?.agenteCausal ?? 'Manipulación de herramienta / maquinaria',
  )
  const [descripcionEvento, setDescripcionEvento] = useState(existingRecord?.descripcionEvento ?? '')
  const [atencionInicial, setAtencionInicial] = useState(
    existingRecord?.atencionInicial ??
      'Valoración médica ocupacional, control de signos vitales, curación y analgesia.',
  )
  const [vitals, setVitals] = useState<VitalSigns>(
    existingRecord?.signosVitales ?? DEFAULT_CLINICAL_VITALS,
  )
  const [diasReposo, setDiasReposo] = useState(existingRecord?.diasReposo ?? 0)
  const [reportadoIess, setReportadoIess] = useState(existingRecord?.reportadoIess ?? true)
  const [usabaEpp, setUsabaEpp] = useState(existingRecord?.usabaEpp ?? true)
  const [eppDetalle, setEppDetalle] = useState(
    existingRecord?.eppDetalle ?? 'Casco, guantes de seguridad y botas dieléctricas',
  )
  const [testigos, setTestigos] = useState(
    existingRecord?.testigos ?? 'Supervisor de turno en área operativa',
  )
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>(
    existingRecord?.diagnosticos ?? [],
  )
  const [cieQuery, setCieQuery] = useState('')

  // Step 2: Ficha de Aptitud
  const [aptitud, setAptitud] = useState<AptitudeStatus>(
    existingRecord?.aptitud ?? 'APTO_OBSERVACION',
  )
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(
    existingRecord?.detalleLimitaciones ?? '',
  )
  const [recomendaciones, setRecomendaciones] = useState(
    existingRecord?.recomendaciones ??
      'Seguimiento ocupacional post-evento, reevaluación médica y cumplimiento estricto de EPP.',
  )

  const filteredCie = CIE10_CATALOG.filter(item => {
    const q = cieQuery.toLowerCase().trim()
    if (!q) return true
    return item.code.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)
  })

  function handleFinalSubmit() {
    const payload = {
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
    }
    if (existingRecord) {
      updateWorkAccident(existingRecord.id, payload)
      onClose()
      return
    }
    const { record, certificate } = addWorkAccident(payload)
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
              {existingRecord
                ? `Guardar Cambios (${existingRecord.folio})`
                : 'Guardar Accidente y Emitir Certificado de Aptitud'}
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
  existingRecord,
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
  existingRecord?: VaccinationRecord
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onRecordCreated?: (record: VaccinationRecord, cert?: AptitudeCertificate) => void
}) {
  const { addVaccination, updateVaccination } = useApp()
  const KNOWN_DOSES = ['1RA_DOSIS', '2DA_DOSIS', '3RA_DOSIS', 'REFUERZO', 'DOSIS_UNICA']
  const existingVacInCatalog = existingRecord
    ? VACCINE_OPTIONS.includes(existingRecord.vacunaNombre)
    : true
  const existingDoseInCatalog = existingRecord
    ? KNOWN_DOSES.includes(existingRecord.dosis)
    : true

  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')
  const [date, setDate] = useState(existingRecord?.date ?? new Date().toISOString().slice(0, 10))
  const [vacunaNombre, setVacunaNombre] = useState(
    existingRecord
      ? existingVacInCatalog
        ? existingRecord.vacunaNombre
        : 'Otra vacuna ocupacional'
      : VACCINE_OPTIONS[0],
  )
  const [vacunaNombreManual, setVacunaNombreManual] = useState(
    existingRecord && !existingVacInCatalog ? existingRecord.vacunaNombre : '',
  )
  const [dosis, setDosis] = useState<string>(
    existingRecord ? (existingDoseInCatalog ? existingRecord.dosis : 'OTRA') : '1RA_DOSIS',
  )
  const [dosisManual, setDosisManual] = useState(
    existingRecord && !existingDoseInCatalog ? existingRecord.dosis : '',
  )
  const [lote, setLote] = useState(existingRecord?.lote ?? 'LOTE-EC-2026A')
  const [laboratorioFabricante, setLaboratorioFabricante] = useState(
    existingRecord?.laboratorioFabricante ?? 'Sanofi Pasteur / MSP PAI',
  )
  const [fechaCaducidad, setFechaCaducidad] = useState(
    existingRecord?.fechaCaducidad ?? '2027-12-31',
  )
  const [viaAplicacion, setViaAplicacion] = useState<'INTRAMUSCULAR' | 'SUBCUTANEA' | 'ORAL'>(
    existingRecord?.viaAplicacion ?? 'INTRAMUSCULAR',
  )
  const [sitioAnatomico, setSitioAnatomico] = useState(
    existingRecord?.sitioAnatomico ?? 'Deltoides brazo izquierdo',
  )
  const [proximaDosis, setProximaDosis] = useState(existingRecord?.proximaDosis ?? '')
  const [reaccionAdversa, setReaccionAdversa] = useState(
    existingRecord?.reaccionAdversa ?? 'Ninguna reacción adversa inmediata.',
  )
  const [vitals, setVitals] = useState<VitalSigns>(
    existingRecord?.signosVitales ?? DEFAULT_CLINICAL_VITALS,
  )

  // Step 2: Ficha de Aptitud
  const [aptitud, setAptitud] = useState<AptitudeStatus>(existingRecord?.aptitud ?? 'APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(
    'Sin restricciones médicas posteriores a inmunización ocupacional.',
  )
  const [recomendaciones, setRecomendaciones] = useState(
    existingRecord?.observaciones ??
      'Mantener esquema de vacunación ocupacional al día y reportar cualquier síntoma local.',
  )

  const isCustomVaccine = vacunaNombre === 'Otra vacuna ocupacional'
  const isCustomDose = dosis === 'OTRA'

  function handleFinalSubmit() {
    const resolvedVacuna =
      isCustomVaccine && vacunaNombreManual.trim()
        ? vacunaNombreManual.trim()
        : vacunaNombre
    const resolvedDosis =
      isCustomDose && dosisManual.trim() ? dosisManual.trim() : isCustomDose ? 'Otra dosis' : dosis

    const payload = {
      companyId: company.id,
      collaboratorId: collaborator.id,
      date,
      vacunaNombre: resolvedVacuna,
      dosis: resolvedDosis,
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
    }
    if (existingRecord) {
      updateVaccination(existingRecord.id, payload)
      onClose()
      return
    }
    const { record, certificate } = addVaccination(payload)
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
                    onChange={e => setDosis(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border font-semibold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="1RA_DOSIS">1ra Dosis</option>
                    <option value="2DA_DOSIS">2da Dosis</option>
                    <option value="3RA_DOSIS">3ra Dosis</option>
                    <option value="REFUERZO">Refuerzo</option>
                    <option value="UNICA">Dosis Única</option>
                    <option value="OTRA">Otra dosis (especificar manual)</option>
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

              {(isCustomVaccine || isCustomDose) && (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border p-3"
                  style={{
                    background: 'var(--primary-soft)',
                    borderColor: 'rgba(0, 82, 155, 0.28)',
                  }}
                >
                  {isCustomVaccine && (
                    <div>
                      <label
                        className="block font-bold mb-1"
                        style={{ color: 'var(--primary)' }}
                      >
                        Nombre de la Vacuna (Manual) *
                      </label>
                      <input
                        required
                        value={vacunaNombreManual}
                        onChange={e => setVacunaNombreManual(e.target.value)}
                        placeholder="Ej. Rabia, Meningococo, Varicela, Tifoidea..."
                        className="w-full px-3 py-2 rounded-xl border"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--primary)',
                          color: 'var(--foreground)',
                        }}
                      />
                    </div>
                  )}
                  {isCustomDose && (
                    <div>
                      <label
                        className="block font-bold mb-1"
                        style={{ color: 'var(--primary)' }}
                      >
                        Especificar Dosis (Manual) *
                      </label>
                      <input
                        required
                        value={dosisManual}
                        onChange={e => setDosisManual(e.target.value)}
                        placeholder="Ej. 4ta Dosis, 5ta Dosis, Refuerzo decenal..."
                        className="w-full px-3 py-2 rounded-xl border"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--primary)',
                          color: 'var(--foreground)',
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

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
              {existingRecord
                ? `Guardar Cambios (${existingRecord.folio})`
                : 'Guardar Vacunación y Emitir Certificado de Aptitud'}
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
  initialMotivo = '',
  existingRecord,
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
  initialMotivo?: string
  existingRecord?: ExternalConsultationRecord
  onClose: () => void
  onCertificateEmitted: (cert: AptitudeCertificate) => void
  onRecordCreated?: (record: ExternalConsultationRecord, cert?: AptitudeCertificate) => void
}) {
  const { db, addExternalConsultation, updateExternalConsultation } = useApp()
  const carryover = collectCollaboratorCarryoverProfile(collaborator, db)
  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')
  const [date, setDate] = useState(existingRecord?.date ?? new Date().toISOString().slice(0, 10))
  const [tipoConsulta, setTipoConsulta] = useState<'PRIMERA_VEZ' | 'SUBSECUENTE'>(
    existingRecord?.tipoConsulta ?? (consultationsCount > 0 ? 'SUBSECUENTE' : 'PRIMERA_VEZ'),
  )
  const [tipoAtencion, setTipoAtencion] = useState<'CONSULTA_GENERAL' | 'ESPECIALIDAD'>(
    existingRecord?.tipoAtencion ?? initialTipoAtencion,
  )
  const [especialidad, setEspecialidad] = useState(
    existingRecord?.especialidad ??
      (initialTipoAtencion === 'ESPECIALIDAD' ? 'Traumatología y Ortopedia' : 'Medicina General'),
  )
  const [motivoConsulta, setMotivoConsulta] = useState(
    existingRecord?.motivoConsulta ?? initialMotivo,
  )
  const [enfermedadActual, setEnfermedadActual] = useState(existingRecord?.enfermedadActual ?? '')
  const [vitals, setVitals] = useState<VitalSigns>(
    existingRecord?.signosVitales ??
      (carryover.latestVitals
        ? {
            ...DEFAULT_CLINICAL_VITALS,
            pesoKg: carryover.latestVitals.pesoKg || DEFAULT_CLINICAL_VITALS.pesoKg,
            tallaCm: carryover.latestVitals.tallaCm || DEFAULT_CLINICAL_VITALS.tallaCm,
            imc: carryover.latestVitals.imc || DEFAULT_CLINICAL_VITALS.imc,
            perimetroAbdominal:
              carryover.latestVitals.perimetroAbdominal ?? DEFAULT_CLINICAL_VITALS.perimetroAbdominal,
          }
        : DEFAULT_CLINICAL_VITALS),
  )
  const [revisionOrganosSistemas, setRevisionOrganosSistemas] = useState(
    existingRecord?.revisionOrganosSistemas ??
      'Órganos de los sentidos, respiratorio, cardiovascular, digestivo, urinario y neurológico sin patología aparente.',
  )
  const [examenFisicoResumen, setExamenFisicoResumen] = useState(
    existingRecord?.examenFisicoResumen ??
      'Paciente consciente, orientado, cardiopulmonar sin ruidos sobreañadidos, abdomen blando depresible.',
  )
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>(
    existingRecord?.diagnosticos ?? [],
  )
  const [cieQuery, setCieQuery] = useState('')
  const [tratamientoReceta, setTratamientoReceta] = useState(
    existingRecord?.tratamientoReceta ?? '',
  )
  const [medications, setMedications] = useState<PrescriptionMedication[]>(
    existingRecord?.medications ?? [],
  )
  const [medDraft, setMedDraft] = useState<PrescriptionMedication>({
    medicamento: '',
    concentracion: '500 mg',
    dosis: '1 tableta',
    via: 'Oral (VO)',
    frecuencia: 'Cada 8 horas',
    duracion: '5 días',
    indicaciones: 'Tomar después de las comidas',
  })
  const [signosAlarma, setSignosAlarma] = useState(
    existingRecord?.signosAlarma ??
      'Acudir a emergencias ante fiebre > 38.5 °C persistente, disnea, dolor torácico o reacción alérgica.',
  )
  const [requestedExamIds, setRequestedExamIds] = useState<string[]>(
    existingRecord?.requestedExamIds ?? [],
  )
  const [examSearchQuery, setExamSearchQuery] = useState('')
  const [labPickerOpen, setLabPickerOpen] = useState(
    Boolean(existingRecord?.labOrderRequest?.selectedTests?.length),
  )
  const [labSectionFilter, setLabSectionFilter] = useState<string>(LAB_ORDER_SECTIONS[0].id)
  const [labServicio, setLabServicio] = useState<'CONSULTA_EXTERNA' | 'EMERGENCIA' | 'HOSPITALIZACION'>(
    existingRecord?.labOrderRequest?.servicio ?? 'CONSULTA_EXTERNA',
  )
  const [labPrioridad, setLabPrioridad] = useState<'RUTINA' | 'URGENTE'>(
    existingRecord?.labOrderRequest?.prioridad ?? 'RUTINA',
  )
  const [labAnticoagulantes, setLabAnticoagulantes] = useState<'SI' | 'NO' | 'NO_APLICA'>(
    existingRecord?.labOrderRequest?.recibeAnticoagulantes ?? 'NO_APLICA',
  )
  const [labMedsAdmin, setLabMedsAdmin] = useState(
    existingRecord?.labOrderRequest?.medicamentosAdministrados ?? '',
  )
  const [labOtros, setLabOtros] = useState(existingRecord?.labOrderRequest?.otrosExamenes ?? '')
  const [selectedLabTests, setSelectedLabTests] = useState<{ section: string; testName: string }[]>(
    existingRecord?.labOrderRequest?.selectedTests ?? [],
  )

  // Plan de Terapia Física y Rehabilitación
  const [physioOpen, setPhysioOpen] = useState(
    Boolean(existingRecord?.physioPlan?.selectedItems?.length),
  )
  const [physioNumTerapias, setPhysioNumTerapias] = useState<number>(
    existingRecord?.physioPlan?.numTerapias ?? 10,
  )
  const [physioObservaciones, setPhysioObservaciones] = useState(
    existingRecord?.physioPlan?.observaciones ?? '',
  )
  const [selectedPhysioItems, setSelectedPhysioItems] = useState<{ group: string; item: string }[]>(
    existingRecord?.physioPlan?.selectedItems ?? [],
  )
  const [diasReposo, setDiasReposo] = useState(existingRecord?.diasReposo ?? 0)

  // Helper to add days to an ISO date
  function addDaysIso(isoDate: string, days: number): string {
    const d = new Date(`${isoDate}T12:00:00`)
    if (Number.isNaN(d.getTime())) return isoDate
    d.setDate(d.getDate() + Math.max(0, days))
    return d.toISOString().slice(0, 10)
  }

  // Step 2: Certificado a Emitir (Atención / Descanso Médico / Aptitud / Ninguno)
  const [certificateChoice, setCertificateChoice] = useState<
    'ATENCION' | 'DESCANSO_MEDICO' | 'APTITUD' | 'NINGUNO'
  >(existingRecord?.certificateChoice ?? 'ATENCION')
  const [reposoDesde, setReposoDesde] = useState(
    existingRecord?.reposoDesde ?? new Date().toISOString().slice(0, 10),
  )
  const [reposoHasta, setReposoHasta] = useState(
    existingRecord?.reposoHasta ?? new Date().toISOString().slice(0, 10),
  )
  const [tipoReposo, setTipoReposo] = useState<'ABSOLUTO' | 'RELATIVO'>(
    existingRecord?.tipoReposo ?? 'ABSOLUTO',
  )
  const [horaAtencion, setHoraAtencion] = useState(() => {
    if (existingRecord?.horaAtencion) return existingRecord.horaAtencion
    const now = new Date()
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  })
  const [incluirCie10EnCertificado, setIncluirCie10EnCertificado] = useState(
    existingRecord?.incluirCie10EnCertificado ?? true,
  )
  const [aptitud, setAptitud] = useState<AptitudeStatus>(existingRecord?.aptitud ?? 'APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(
    existingRecord?.detalleLimitaciones ?? '',
  )
  const [recomendaciones, setRecomendaciones] = useState(
    existingRecord?.recomendaciones ??
      'Cumplir tratamiento prescrito en consulta externa y control según evolución clínica.',
  )

  function handleDiasReposoChange(nextDays: number) {
    const safeDays = Math.max(0, nextDays)
    setDiasReposo(safeDays)
    if (safeDays > 0) {
      setCertificateChoice('DESCANSO_MEDICO')
      setReposoDesde(date)
      setReposoHasta(addDaysIso(date, safeDays - 1))
    }
  }

  const filteredCie = CIE10_CATALOG.filter(item => {
    const q = cieQuery.toLowerCase().trim()
    if (!q) return true
    return item.code.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)
  })

  function handleFinalSubmit() {
    const payload = {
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
      tratamientoReceta:
        tratamientoReceta.trim() ||
        (medications.length > 0
          ? medications.map(m => `${m.medicamento} ${m.concentracion} (${m.dosis} ${m.frecuencia} x ${m.duracion})`).join('; ')
          : 'Medidas generales y control ambulatorio.'),
      medications: medications.length > 0 ? medications : undefined,
      signosAlarma: signosAlarma.trim() || undefined,
      requestedExamIds: requestedExamIds.length > 0 ? requestedExamIds : undefined,
      labOrderRequest:
        selectedLabTests.length > 0 || labOtros.trim()
          ? {
              folio: existingRecord?.labOrderRequest?.folio,
              servicio: labServicio,
              prioridad: labPrioridad,
              medicamentosAdministrados: labMedsAdmin.trim() || undefined,
              recibeAnticoagulantes: labAnticoagulantes,
              selectedTests: selectedLabTests,
              otrosExamenes: labOtros.trim() || undefined,
            }
          : undefined,
      physioPlan:
        selectedPhysioItems.length > 0
          ? {
              folio: existingRecord?.physioPlan?.folio,
              numTerapias: Math.max(1, physioNumTerapias || 1),
              selectedItems: selectedPhysioItems,
              observaciones: physioObservaciones.trim() || undefined,
            }
          : undefined,
      diasReposo:
        certificateChoice === 'DESCANSO_MEDICO' ? Math.max(1, diasReposo || 1) : diasReposo,
      certificateChoice,
      reposoDesde: certificateChoice === 'DESCANSO_MEDICO' ? reposoDesde : undefined,
      reposoHasta: certificateChoice === 'DESCANSO_MEDICO' ? reposoHasta : undefined,
      tipoReposo: certificateChoice === 'DESCANSO_MEDICO' ? tipoReposo : undefined,
      horaAtencion,
      incluirCie10EnCertificado,
      aptitud,
      detalleLimitaciones,
      recomendaciones,
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration ?? 'MSP-1024-88914',
    }
    if (existingRecord) {
      updateExternalConsultation(existingRecord.id, payload)
      onClose()
      return
    }
    const { record, certificate } = addExternalConsultation(payload)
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
            2. Certificado a Emitir (Atención / Descanso / Aptitud)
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
                    onChange={e => handleDiasReposoChange(Number(e.target.value))}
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

              {/* RECETA MÉDICA ESTRUCTURADA (Se genera firmada electrónicamente .p12) */}
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-xs" style={{ color: 'var(--primary)' }}>
                    Bloque J · Receta Médica Electrónica ({medications.length} medicamento(s))
                  </p>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                    Firma electrónica .p12
                  </span>
                </div>

                {medications.length > 0 && (
                  <div className="space-y-1.5">
                    {medications.map((m, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                      >
                        <div className="min-w-0">
                          <span className="font-bold">
                            {idx + 1}. {m.medicamento} {m.concentracion}
                          </span>{' '}
                          · {m.dosis} · {m.via} · {m.frecuencia} por <strong>{m.duracion}</strong>
                          {m.indicaciones ? ` (${m.indicaciones})` : ''}
                        </div>
                        <button
                          type="button"
                          onClick={() => setMedications(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <input
                    value={medDraft.medicamento}
                    onChange={e => setMedDraft({ ...medDraft, medicamento: e.target.value })}
                    placeholder="Medicamento (ej. Paracetamol)"
                    className="col-span-2 px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                  <input
                    value={medDraft.concentracion}
                    onChange={e => setMedDraft({ ...medDraft, concentracion: e.target.value })}
                    placeholder="500 mg"
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                  <input
                    value={medDraft.dosis}
                    onChange={e => setMedDraft({ ...medDraft, dosis: e.target.value })}
                    placeholder="1 tableta"
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                  <input
                    value={medDraft.frecuencia}
                    onChange={e => setMedDraft({ ...medDraft, frecuencia: e.target.value })}
                    placeholder="Cada 8h"
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                  <input
                    value={medDraft.duracion}
                    onChange={e => setMedDraft({ ...medDraft, duracion: e.target.value })}
                    placeholder="5 días"
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={medDraft.indicaciones ?? ''}
                    onChange={e => setMedDraft({ ...medDraft, indicaciones: e.target.value })}
                    placeholder="Indicaciones adicionales (ej. Tomar después de comer)..."
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!medDraft.medicamento.trim()) return
                      setMedications(prev => [...prev, { ...medDraft, medicamento: medDraft.medicamento.trim() }])
                      setMedDraft(prev => ({ ...prev, medicamento: '' }))
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                    style={{ background: 'var(--primary)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir a Receta
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block font-bold mb-1 text-[11px]">
                      Indicaciones Generales / Plan No Farmacológico
                    </label>
                    <textarea
                      rows={2}
                      value={tratamientoReceta}
                      onChange={e => setTratamientoReceta(e.target.value)}
                      placeholder="Ej. Hidratación oral, dieta blanda, control en 72 horas..."
                      className="w-full px-3 py-1.5 rounded-xl border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1 text-[11px]">Signos de Alarma (Receta)</label>
                    <textarea
                      rows={2}
                      value={signosAlarma}
                      onChange={e => setSignosAlarma(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>
              </div>

              {/* 1. ORDEN DE EXÁMENES DE LABORATORIO CLÍNICO (23 secciones · Catálogo completo) */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-xs" style={{ color: 'var(--primary)' }}>
                      Orden de Exámenes de Laboratorio Clínico ({selectedLabTests.length} pruebas seleccionadas)
                    </p>
                    <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                      Busca y marca los exámenes del listado completo (23 secciones) para generar la orden oficial firmada.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLabPickerOpen(v => !v)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer"
                    style={{
                      background: labPickerOpen ? 'var(--primary)' : 'var(--card)',
                      color: labPickerOpen ? '#fff' : 'var(--primary)',
                      borderColor: 'var(--primary)',
                    }}
                  >
                    {labPickerOpen
                      ? 'Ocultar listado de exámenes'
                      : `+ Seleccionar exámenes (${selectedLabTests.length})`}
                  </button>
                </div>

                {/* Selected lab exam chips */}
                {selectedLabTests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedLabTests.map(t => (
                      <span
                        key={`${t.section}::${t.testName}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border"
                        style={{
                          background: 'var(--primary-soft)',
                          borderColor: 'rgba(0, 82, 155, 0.3)',
                          color: 'var(--primary)',
                        }}
                      >
                        {t.testName}
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedLabTests(prev =>
                              prev.filter(
                                x => !(x.section === t.section && x.testName === t.testName),
                              ),
                            )
                          }
                          className="ml-0.5 hover:text-red-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {labPickerOpen && (
                  <div className="space-y-3 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold mb-1">Servicio</label>
                        <select
                          value={labServicio}
                          onChange={e =>
                            setLabServicio(
                              e.target.value as 'CONSULTA_EXTERNA' | 'EMERGENCIA' | 'HOSPITALIZACION',
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        >
                          <option value="CONSULTA_EXTERNA">Consulta Externa</option>
                          <option value="EMERGENCIA">Emergencia</option>
                          <option value="HOSPITALIZACION">Hospitalización</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">Prioridad</label>
                        <select
                          value={labPrioridad}
                          onChange={e => setLabPrioridad(e.target.value as 'RUTINA' | 'URGENTE')}
                          className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        >
                          <option value="RUTINA">Rutina</option>
                          <option value="URGENTE">Urgente</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">¿Anticoagulantes orales?</label>
                        <select
                          value={labAnticoagulantes}
                          onChange={e =>
                            setLabAnticoagulantes(e.target.value as 'SI' | 'NO' | 'NO_APLICA')
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        >
                          <option value="NO_APLICA">No aplica</option>
                          <option value="NO">No</option>
                          <option value="SI">Sí</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold mb-1">Medicamentos administrados</label>
                        <input
                          value={labMedsAdmin}
                          onChange={e => setLabMedsAdmin(e.target.value)}
                          placeholder="Opcional..."
                          className="w-full px-2.5 py-1.5 rounded-lg border text-[11px]"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={examSearchQuery}
                        onChange={e => setExamSearchQuery(e.target.value)}
                        placeholder="Buscar en todas las 23 secciones (ej. Hemograma, Glucosa, TSH, Plomo, Orina, Panel 5 drogas)..."
                        className="flex-1 px-3 py-1.5 rounded-lg border text-xs"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                      {!examSearchQuery.trim() && (
                        <select
                          value={labSectionFilter}
                          onChange={e => setLabSectionFilter(e.target.value)}
                          className="sm:w-64 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        >
                          {LAB_ORDER_SECTIONS.map(sec => (
                            <option key={sec.id} value={sec.id}>
                              [{sec.face}] {sec.title} ({sec.tests.length})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
                      {(() => {
                        const q = examSearchQuery.toLowerCase().trim()
                        const visibleTests = q
                          ? LAB_ORDER_SECTIONS.flatMap(sec =>
                              sec.tests
                                .filter(
                                  t =>
                                    t.toLowerCase().includes(q) ||
                                    sec.title.toLowerCase().includes(q),
                                )
                                .map(testName => ({ section: sec.title, testName })),
                            )
                          : (
                              LAB_ORDER_SECTIONS.find(s => s.id === labSectionFilter) ??
                              LAB_ORDER_SECTIONS[0]
                            ).tests.map(testName => ({
                              section: (
                                LAB_ORDER_SECTIONS.find(s => s.id === labSectionFilter) ??
                                LAB_ORDER_SECTIONS[0]
                              ).title,
                              testName,
                            }))

                        if (visibleTests.length === 0) {
                          return (
                            <p
                              className="col-span-full text-center py-4 text-[11px]"
                              style={{ color: 'var(--muted-foreground)' }}
                            >
                              No se encontraron pruebas con "{examSearchQuery}". Puedes escribirla en
                              "Otros exámenes".
                            </p>
                          )
                        }

                        return visibleTests.map(entry => {
                          const checked = selectedLabTests.some(
                            x => x.section === entry.section && x.testName === entry.testName,
                          )
                          return (
                            <label
                              key={`${entry.section}::${entry.testName}`}
                              className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer"
                              style={{
                                background: checked ? 'var(--primary-soft)' : 'var(--card)',
                                borderColor: checked ? 'var(--primary)' : 'var(--border)',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedLabTests(prev =>
                                    checked
                                      ? prev.filter(
                                          x =>
                                            !(
                                              x.section === entry.section &&
                                              x.testName === entry.testName
                                            ),
                                        )
                                      : [...prev, entry],
                                  )
                                }
                                className="accent-[#00529b] mt-0.5 shrink-0"
                              />
                              <span className="leading-snug">
                                <span className="font-semibold block">{entry.testName}</span>
                                {q && (
                                  <span
                                    className="text-[9.5px] block"
                                    style={{ color: 'var(--muted-foreground)' }}
                                  >
                                    {entry.section}
                                  </span>
                                )}
                              </span>
                            </label>
                          )
                        })
                      })()}
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold mb-1">
                        Otros exámenes / especificaciones adicionales
                      </label>
                      <input
                        value={labOtros}
                        onChange={e => setLabOtros(e.target.value)}
                        placeholder="Ej. Espirometría, Rayos X columna lumbar AP y lateral, etc."
                        className="w-full px-3 py-1.5 rounded-lg border text-[11px]"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 2. PLAN DE TRATAMIENTO DE TERAPIA FÍSICA Y REHABILITACIÓN (5 bloques · 45 ítems) */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-xs text-teal-700">
                      Plan de Tratamiento de Terapia Física y Rehabilitación ({selectedPhysioItems.length} seleccionadas)
                    </p>
                    <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                      Opcional: selecciona medios físicos, columna, mecanoterapia y rehabilitación para generar la orden oficial.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhysioOpen(v => !v)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer"
                    style={{
                      background: physioOpen ? '#0d9488' : 'var(--card)',
                      color: physioOpen ? '#fff' : '#0d9488',
                      borderColor: '#0d9488',
                    }}
                  >
                    {physioOpen
                      ? 'Ocultar Plan de Terapia Física'
                      : `+ Incluir Plan de Terapia Física (${selectedPhysioItems.length})`}
                  </button>
                </div>

                {selectedPhysioItems.length > 0 && !physioOpen && (
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-teal-600 text-white">
                      {physioNumTerapias} sesión(es)
                    </span>
                    {selectedPhysioItems.map(p => (
                      <span
                        key={`${p.group}::${p.item}`}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border border-teal-500/40 bg-teal-500/10 text-teal-800"
                      >
                        {p.item}
                      </span>
                    ))}
                  </div>
                )}

                {physioOpen && (
                  <div className="space-y-3 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10.5px] font-bold mb-1">N.° de Terapias *</label>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={physioNumTerapias}
                          onChange={e => setPhysioNumTerapias(Number(e.target.value))}
                          className="w-full px-3 py-1.5 rounded-lg border text-xs mono font-bold"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10.5px] font-bold mb-1">
                          Observaciones de Rehabilitación
                        </label>
                        <input
                          value={physioObservaciones}
                          onChange={e => setPhysioObservaciones(e.target.value)}
                          placeholder="Ej. Enfocarse en región lumbar L4-L5, frecuencia 3 veces por semana..."
                          className="w-full px-3 py-1.5 rounded-lg border text-xs"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                      {PHYSIO_PLAN_GROUPS.map(grp => (
                        <div
                          key={grp.id}
                          className="rounded-lg border p-2.5 space-y-1.5"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-teal-700 border-b pb-1" style={{ borderColor: 'var(--border)' }}>
                            {grp.title}
                          </p>
                          <div className="space-y-1">
                            {grp.items.map(item => {
                              const checked = selectedPhysioItems.some(
                                x => x.group === grp.title && x.item === item,
                              )
                              return (
                                <label
                                  key={item}
                                  className="flex items-center gap-2 text-[11px] cursor-pointer hover:text-[#00529b]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setSelectedPhysioItems(prev =>
                                        checked
                                          ? prev.filter(
                                              x => !(x.group === grp.title && x.item === item),
                                            )
                                          : [...prev, { group: grp.title, item }],
                                      )
                                    }
                                    className="accent-teal-600 shrink-0"
                                  />
                                  <span className={checked ? 'font-bold text-teal-800' : ''}>
                                    {item}
                                  </span>
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <p
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--primary)' }}
                >
                  ¿Qué tipo de certificado deseas emitir con esta consulta?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {(
                    [
                      {
                        id: 'ATENCION' as const,
                        title: 'Certificado de Atención',
                        desc: 'Constancia de asistencia a consulta médica (fecha y hora)',
                      },
                      {
                        id: 'DESCANSO_MEDICO' as const,
                        title: 'Certificado de Descanso',
                        desc: 'Prescripción de reposo médico (días, desde/hasta, IESS)',
                      },
                      {
                        id: 'APTITUD' as const,
                        title: 'Certificado de Aptitud',
                        desc: 'Dictamen ocupacional (Apto / Observación / Limitaciones)',
                      },
                      {
                        id: 'NINGUNO' as const,
                        title: 'Solo Historia Clínica',
                        desc: 'Guardar HCU-002 sin emitir certificado adicional',
                      },
                    ] as const
                  ).map(opt => {
                    const active = certificateChoice === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCertificateChoice(opt.id)
                          if (opt.id === 'DESCANSO_MEDICO' && diasReposo < 1) {
                            handleDiasReposoChange(1)
                          }
                        }}
                        className="p-3 rounded-xl border text-left cursor-pointer transition-all"
                        style={{
                          background: active ? 'var(--primary-soft)' : 'var(--background)',
                          borderColor: active ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        <p
                          className="font-extrabold text-xs"
                          style={{ color: active ? 'var(--primary)' : 'var(--foreground)' }}
                        >
                          {opt.title}
                        </p>
                        <p
                          className="text-[10.5px] mt-0.5 leading-snug"
                          style={{ color: 'var(--muted-foreground)' }}
                        >
                          {opt.desc}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {certificateChoice === 'ATENCION' && (
                <div
                  className="rounded-xl border p-4 space-y-3"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <p className="font-extrabold text-xs" style={{ color: 'var(--primary)' }}>
                    Datos del Certificado Médico de Atención
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold mb-1">Hora de Atención</label>
                      <input
                        type="time"
                        value={horaAtencion}
                        onChange={e => setHoraAtencion(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border mono"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">Especialidad que Certifica</label>
                      <input
                        readOnly
                        value={tipoAtencion === 'CONSULTA_GENERAL' ? 'Medicina General' : especialidad}
                        className="w-full px-3 py-2 rounded-xl border opacity-80"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Recomendaciones / Indicaciones</label>
                    <textarea
                      rows={2}
                      value={recomendaciones}
                      onChange={e => setRecomendaciones(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>
              )}

              {certificateChoice === 'DESCANSO_MEDICO' && (
                <div
                  className="rounded-xl border p-4 space-y-3"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <p className="font-extrabold text-xs text-amber-700">
                    Datos del Certificado Médico de Descanso / Reposo (RRHH / IESS)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-bold mb-1">Días de Descanso *</label>
                      <input
                        type="number"
                        min={1}
                        value={Math.max(1, diasReposo || 1)}
                        onChange={e => {
                          const d = Math.max(1, Number(e.target.value) || 1)
                          setDiasReposo(d)
                          setReposoHasta(addDaysIso(reposoDesde, d - 1))
                        }}
                        className="w-full px-3 py-2 rounded-xl border mono font-bold"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">Desde *</label>
                      <input
                        type="date"
                        value={reposoDesde}
                        onChange={e => {
                          setReposoDesde(e.target.value)
                          setReposoHasta(addDaysIso(e.target.value, Math.max(1, diasReposo || 1) - 1))
                        }}
                        className="w-full px-2.5 py-2 rounded-xl border mono"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">Hasta *</label>
                      <input
                        type="date"
                        value={reposoHasta}
                        onChange={e => setReposoHasta(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl border mono"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">Tipo de Reposo</label>
                      <select
                        value={tipoReposo}
                        onChange={e => setTipoReposo(e.target.value as 'ABSOLUTO' | 'RELATIVO')}
                        className="w-full px-2.5 py-2 rounded-xl border font-bold"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                      >
                        <option value="ABSOLUTO">Reposo Absoluto</option>
                        <option value="RELATIVO">Reposo Relativo</option>
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 font-bold cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={incluirCie10EnCertificado}
                      onChange={e => setIncluirCie10EnCertificado(e.target.checked)}
                      className="accent-[#00529b]"
                    />
                    Incluir código diagnóstico CIE-10 en el Certificado de Descanso (requerido para
                    validación IESS)
                  </label>
                  <div>
                    <label className="block font-bold mb-1">Indicaciones durante el Reposo</label>
                    <textarea
                      rows={2}
                      value={recomendaciones}
                      onChange={e => setRecomendaciones(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>
              )}

              {certificateChoice === 'APTITUD' && (
                <AptitudeStepBlock
                  aptitud={aptitud}
                  setAptitud={setAptitud}
                  detalleLimitaciones={detalleLimitaciones}
                  setDetalleLimitaciones={setDetalleLimitaciones}
                  recomendaciones={recomendaciones}
                  setRecomendaciones={setRecomendaciones}
                />
              )}

              {certificateChoice === 'NINGUNO' && (
                <div
                  className="rounded-xl border p-4 text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                >
                  Se guardará únicamente la <strong>Ficha de Consulta Externa (HCU-002)</strong> en
                  el Historial Clínico, lista para descargar firmada (`.p12`) y subir el escaneo del
                  atendido, sin emitir certificado adicional.
                </div>
              )}
            </div>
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
              Continuar a Certificado (Atención / Descanso / Aptitud) →
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinalSubmit}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <CheckCircle2 className="w-4 h-4" />
              {existingRecord
                ? `Guardar Cambios (${existingRecord.folio})`
                : certificateChoice === 'DESCANSO_MEDICO'
                  ? `Guardar HCU-002 y Emitir Certificado de Descanso (${Math.max(1, diasReposo || 1)} d)`
                  : certificateChoice === 'ATENCION'
                    ? 'Guardar HCU-002 y Emitir Certificado de Atención'
                    : certificateChoice === 'APTITUD'
                      ? 'Guardar HCU-002 y Emitir Certificado de Aptitud'
                      : 'Guardar Consulta HCU-002 (Sin Certificado)'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
