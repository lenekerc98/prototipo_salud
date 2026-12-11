import { useMemo, useState } from 'react'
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
  CERO_CLINIC_INFO,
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
  Hcu002Data,
  PrescriptionMedication,
  UserAccount,
  VaccinationRecord,
  VitalSigns,
  WorkAccidentRecord,
} from '@/domain/types'
import { collectCollaboratorCarryoverProfile } from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { Hcu077AntecedentsDetail } from '@/features/medical-records/components/Hcu077AntecedentsDetail'
import { useApp } from '@/app/providers/AppContext'
import {
  buildHcu083Grid,
  doseKey,
  doseNumber,
  HCU083_ESQUEMA_FIJO,
  HCU083_MAX_DOSIS_RIESGO,
  HCU083_MAX_VACUNAS_RIESGO,
  HCU083_NOTA_FIEBRE_AMARILLA,
  HCU083_SUGERENCIAS_RIESGO,
  matchHcu083Vaccine,
} from '@/features/medical-records/catalogs/hcu083Catalog'
import {
  createEmptyHcu002,
  FORMAS_FARMACEUTICAS,
  HCU002_ANTECEDENTES,
  HCU002_MAX_DIAGNOSTICOS,
  HCU002_ORGANOS,
  HCU002_REGIONAL,
  HCU002_SISTEMICO,
  summarizeChecks,
  VIAS_ADMINISTRACION,
} from '@/features/medical-records/catalogs/hcu002Catalog'
import { loadFullCie10, searchCie10, type Cie10Entry } from '@/features/medical-records/catalogs/hcu077Catalog'
import { numberToSpanishWords } from '@/shared/lib/numberToWords'

/** Signos vitales vacíos: el médico debe tomarlos en cada atención. */
export const EMPTY_CLINICAL_VITALS: VitalSigns = {
  presionArterial: '',
  frecuenciaCardiaca: 0,
  frecuenciaRespiratoria: 0,
  temperatura: 0,
  saturacionO2: 0,
  pesoKg: 0,
  tallaCm: 0,
  imc: 0,
  perimetroAbdominal: 0,
}

/** PA con formato 120/80 y el resto de constantes y antropometría mayores que cero. */
export function areVitalsComplete(v: VitalSigns): boolean {
  return (
    /^\d{2,3}\s*\/\s*\d{2,3}$/.test(v.presionArterial.trim()) &&
    v.frecuenciaCardiaca > 0 &&
    v.frecuenciaRespiratoria > 0 &&
    v.temperatura > 0 &&
    v.saturacionO2 > 0 &&
    v.pesoKg > 0 &&
    v.tallaCm > 0
  )
}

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
  const { db, addVaccination, updateVaccination } = useApp()

  // Dosis ya registradas del colaborador (sin la que se está editando): alimentan la tabla B del HCU-083
  const previousRecords = (db.vaccinations ?? []).filter(
    v => v.collaboratorId === collaborator.id && v.id !== existingRecord?.id,
  )
  const grid = buildHcu083Grid(previousRecords)

  const [step, setStep] = useState<'FICHA' | 'APTITUD'>('FICHA')

  // Dosis a registrar: vacuna (del esquema fijo o por riesgo) + número de dosis
  const initialTarget = (() => {
    if (existingRecord) {
      const fixed = matchHcu083Vaccine(existingRecord.vacunaNombre)
      return {
        vacuna: fixed?.nombre ?? existingRecord.vacunaNombre,
        dosis: doseNumber(existingRecord.dosis) || 1,
        single: fixed ? fixed.dosis === 1 : false,
      }
    }
    // Sugiere la primera dosis pendiente del esquema fijo
    for (const f of grid.fijas) {
      const next = f.rows.find(r => !r.record)
      if (next) return { vacuna: f.vaccine.nombre, dosis: next.dosis, single: next.single }
    }
    return { vacuna: '', dosis: 1, single: false }
  })()
  const [target, setTarget] = useState(initialTarget)
  const [nuevaVacunaRiesgo, setNuevaVacunaRiesgo] = useState('')
  const [extraRiesgo, setExtraRiesgo] = useState<string[]>(
    existingRecord && !matchHcu083Vaccine(existingRecord.vacunaNombre) && !grid.riesgo.some(r => r.nombre === existingRecord.vacunaNombre)
      ? [existingRecord.vacunaNombre]
      : [],
  )

  const [date, setDate] = useState(existingRecord?.date ?? new Date().toISOString().slice(0, 10))
  const [lote, setLote] = useState(existingRecord?.lote ?? '')
  const [esquemaCompletoManual, setEsquemaCompletoManual] = useState<boolean | undefined>(
    existingRecord?.esquemaCompleto,
  )
  const [responsable, setResponsable] = useState(
    existingRecord?.responsableVacunacion ??
      `${currentUser.name} (${currentUser.mspRegistration ?? 'MSP-1024-88914'})`,
  )
  const [establecimiento, setEstablecimiento] = useState(
    existingRecord?.establecimientoVacunacion ?? `Centro Médico CERO · ${CERO_CLINIC_INFO.city}`,
  )
  const [observaciones, setObservaciones] = useState(existingRecord?.observaciones ?? '')

  // Datos del biológico (PAI) y vigilancia ESAVI
  const [laboratorioFabricante, setLaboratorioFabricante] = useState(existingRecord?.laboratorioFabricante ?? '')
  const [fechaCaducidad, setFechaCaducidad] = useState(existingRecord?.fechaCaducidad ?? '')
  const [viaAplicacion, setViaAplicacion] = useState<'INTRAMUSCULAR' | 'SUBCUTANEA' | 'ORAL'>(
    existingRecord?.viaAplicacion ?? 'INTRAMUSCULAR',
  )
  const [sitioAnatomico, setSitioAnatomico] = useState(existingRecord?.sitioAnatomico ?? 'Deltoides brazo izquierdo')
  const [proximaDosis, setProximaDosis] = useState(existingRecord?.proximaDosis ?? '')
  const [reaccionAdversa, setReaccionAdversa] = useState(
    existingRecord?.reaccionAdversa ?? 'Ninguna reacción adversa inmediata.',
  )
  const [vitals, setVitals] = useState<VitalSigns>(existingRecord?.signosVitales ?? EMPTY_CLINICAL_VITALS)

  // Paso 2: aptitud
  const [aptitud, setAptitud] = useState<AptitudeStatus>(existingRecord?.aptitud ?? 'APTO')
  const [detalleLimitaciones, setDetalleLimitaciones] = useState(
    'Sin restricciones médicas posteriores a inmunización ocupacional.',
  )
  const [recomendaciones, setRecomendaciones] = useState(
    'Mantener esquema de vacunación ocupacional al día y reportar cualquier síntoma local.',
  )

  // Esquema completo: se sugiere cuando la dosis registrada es la última del esquema
  const fixedTarget = HCU083_ESQUEMA_FIJO.find(v => v.nombre === target.vacuna)
  const esquemaCompletoSugerido = fixedTarget ? target.dosis >= fixedTarget.dosis : false
  const esquemaCompleto = esquemaCompletoManual ?? esquemaCompletoSugerido

  const riesgoNombres = [...grid.riesgo.map(r => r.nombre), ...extraRiesgo.filter(n => !grid.riesgo.some(r => r.nombre === n))]
  const riesgoRows = riesgoNombres.map(nombre => ({
    nombre,
    rows:
      grid.riesgo.find(r => r.nombre === nombre)?.rows ??
      Array.from({ length: HCU083_MAX_DOSIS_RIESGO }, (_, i) => ({ vacuna: nombre, dosis: i + 1, single: false })),
  }))

  const vitalsOk = areVitalsComplete(vitals)
  const missing: string[] = []
  if (!target.vacuna.trim()) missing.push('Vacuna y dosis (B)')
  if (!lote.trim()) missing.push('Lote')
  if (!vitalsOk) missing.push('Signos vitales completos')

  const isAge59Plus = calculateAge(collaborator.fechaNacimiento) > 59

  function selectRow(vacuna: string, dosis: number, single: boolean) {
    setTarget({ vacuna, dosis, single })
    setEsquemaCompletoManual(undefined)
  }

  function addRiesgo() {
    const name = nuevaVacunaRiesgo.trim()
    if (!name) return
    if (matchHcu083Vaccine(name)) {
      const f = matchHcu083Vaccine(name)!
      const row = grid.fijas.find(x => x.vaccine.id === f.id)?.rows.find(r => !r.record)
      if (row) selectRow(f.nombre, row.dosis, row.single)
    } else {
      if (!riesgoNombres.includes(name)) setExtraRiesgo(p => [...p, name])
      const existingRows = grid.riesgo.find(r => r.nombre === name)?.rows
      const next = existingRows?.find(r => !r.record)?.dosis ?? 1
      selectRow(name, next, false)
    }
    setNuevaVacunaRiesgo('')
  }

  function handleFinalSubmit() {
    if (missing.length > 0) {
      setStep('FICHA')
      return
    }
    const payload = {
      companyId: company.id,
      collaboratorId: collaborator.id,
      date,
      vacunaNombre: target.vacuna.trim(),
      dosis: doseKey(target.dosis, target.single),
      lote: lote.trim(),
      laboratorioFabricante,
      fechaCaducidad,
      viaAplicacion,
      sitioAnatomico,
      proximaDosis: proximaDosis || undefined,
      reaccionAdversa,
      esquemaCompleto,
      responsableVacunacion: responsable,
      establecimientoVacunacion: establecimiento,
      signosVitales: vitals,
      aptitud,
      observaciones: observaciones || recomendaciones,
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

  const fieldStyle = { background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }
  const inputCls = 'w-full px-2.5 py-1.5 rounded-lg border text-xs'
  const th = 'border px-2 py-1.5 text-left font-bold text-[10.5px] uppercase'

  function renderRows(vacuna: string, rows: { vacuna: string; dosis: number; single: boolean; record?: VaccinationRecord }[], nota?: string) {
    return rows.map((row, i) => {
      const selected = target.vacuna === vacuna && target.dosis === row.dosis
      const r = row.record
      return (
        <tr
          key={`${vacuna}-${row.dosis}`}
          style={{
            background: selected ? 'rgba(224, 111, 28, 0.10)' : r ? 'var(--card)' : 'var(--background)',
            borderColor: 'var(--border)',
          }}
        >
          {i === 0 && (
            <td rowSpan={rows.length} className="border px-2 py-1.5 font-extrabold align-top" style={{ borderColor: 'var(--border)' }}>
              {vacuna}
              {nota && (
                <p className="text-[10px] font-semibold mt-1" style={{ color: 'var(--accent)' }}>
                  {nota}
                </p>
              )}
            </td>
          )}
          <td className="border px-2 py-1.5 whitespace-nowrap" style={{ borderColor: 'var(--border)' }}>
            {row.single ? 'Dosis única' : `${row.dosis}.ª`}
          </td>
          <td className="border px-2 py-1.5 mono" style={{ borderColor: 'var(--border)' }}>
            {selected ? date : r?.date ?? ''}
          </td>
          <td className="border px-2 py-1.5 mono" style={{ borderColor: 'var(--border)' }}>
            {selected ? lote : r?.lote ?? ''}
          </td>
          <td className="border px-2 py-1.5 text-center font-black" style={{ borderColor: 'var(--border)' }}>
            {(selected ? esquemaCompleto : r?.esquemaCompleto) ? 'X' : ''}
          </td>
          <td className="border px-2 py-1.5" style={{ borderColor: 'var(--border)' }}>
            {selected ? responsable : r ? r.responsableVacunacion ?? r.medicoNombre : ''}
          </td>
          <td className="border px-2 py-1.5" style={{ borderColor: 'var(--border)' }}>
            {selected ? establecimiento : r ? r.establecimientoVacunacion ?? 'Centro Médico CERO' : ''}
          </td>
          <td className="border px-2 py-1.5" style={{ borderColor: 'var(--border)' }}>
            {selected ? observaciones : r?.observaciones ?? ''}
          </td>
          <td className="border px-1.5 py-1 text-center" style={{ borderColor: 'var(--border)' }}>
            {selected ? (
              <span className="text-[10px] font-extrabold" style={{ color: 'var(--accent)' }}>
                Registrando
              </span>
            ) : r ? (
              <CheckCircle2 className="w-4 h-4 mx-auto" style={{ color: '#059669' }} />
            ) : (
              <button
                type="button"
                onClick={() => selectRow(vacuna, row.dosis, row.single)}
                className="px-2 py-0.5 rounded-md border text-[10.5px] font-bold cursor-pointer"
                style={{ borderColor: 'var(--primary)', color: 'var(--primary)', background: 'var(--card)' }}
              >
                Registrar
              </button>
            )}
          </td>
        </tr>
      )
    })
  }

  const tableHead = (
    <thead>
      <tr style={{ background: 'var(--muted)' }}>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Vacunas</th>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Dosis</th>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Fecha</th>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Lote</th>
        <th className={`${th} text-center`} style={{ borderColor: 'var(--border)' }}>Esquema completo</th>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Responsable de la vacunación</th>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Establecimiento donde se colocó</th>
        <th className={th} style={{ borderColor: 'var(--border)' }}>Observaciones</th>
        <th className={th} style={{ borderColor: 'var(--border)' }} />
      </tr>
    </thead>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div
        className="w-full max-w-6xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[95vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(135deg, #1a2965 0%, #273E97 100%)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Syringe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-blue-100 font-bold">
                Formato HCU-083 · Registro de vacunas ocupacionales · HC {collaborator.cedula}
              </p>
              <h2 className="font-display text-base sm:text-lg font-extrabold leading-tight truncate">
                {collaborator.nombres} {collaborator.apellidos}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer" aria-label="Cerrar">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b flex gap-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>
          {(
            [
              ['FICHA', 'A–B · Datos e inmunizaciones'],
              ['APTITUD', 'Aptitud y certificado'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStep(id)}
              className="px-3 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1.5"
              style={{
                background: step === id ? 'var(--primary)' : 'var(--muted)',
                color: step === id ? '#fff' : 'var(--foreground)',
              }}
            >
              {label}
              {id === 'FICHA' && missing.length > 0 && (
                <span className="w-2 h-2 rounded-full" style={{ background: 'var(--accent)' }} />
              )}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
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
              <section className="space-y-2">
                <ModalSectionTitle letter="A" title="Datos del establecimiento, empresa y usuario" />
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  <ModalReadOnly label="Empresa" value={company.razonSocial} className="col-span-2" />
                  <ModalReadOnly label="RUC" value={company.ruc} />
                  <ModalReadOnly label="N.° historia clínica" value={collaborator.cedula} />
                  <ModalReadOnly label="Sexo" value={collaborator.sexo === 'M' ? 'Masculino' : 'Femenino'} />
                  <ModalReadOnly label="Edad (años)" value={String(calculateAge(collaborator.fechaNacimiento))} />
                  <ModalReadOnly label="Apellidos" value={collaborator.apellidos} className="col-span-2" />
                  <ModalReadOnly label="Nombres" value={collaborator.nombres} className="col-span-2" />
                  <ModalReadOnly label="Cargo / ocupación" value={collaborator.puestoTrabajo} className="col-span-2" />
                </div>
              </section>

              <section className="space-y-2">
                <ModalSectionTitle letter="SV" title="Signos vitales previos a la vacunación" hint="Obligatorios" />
                {!vitalsOk && (
                  <p className="text-[11px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Complete presión arterial (ej. 120/80), FC, FR, temperatura, saturación, peso y talla.
                  </p>
                )}
                <VitalSignsInputBlock vitals={vitals} onChange={setVitals} />
              </section>

              <section className="space-y-2">
                <ModalSectionTitle
                  letter="B"
                  title="Inmunizaciones"
                  hint="Las dosis anteriores se cargan solas · pulse «Registrar» en la dosis que aplica hoy"
                />
                <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
                  <table className="w-full text-xs border-collapse min-w-[900px]">
                    {tableHead}
                    <tbody>
                      {grid.fijas.map(f =>
                        renderRows(f.vaccine.nombre, f.rows, f.vaccine.id === 'FA' && isAge59Plus ? 'Mayor de 59 años: valorar indicación' : undefined),
                      )}
                    </tbody>
                  </table>
                </div>
                <p className="text-[10.5px] italic" style={{ color: 'var(--muted-foreground)' }}>
                  Nota: {HCU083_NOTA_FIEBRE_AMARILLA}
                </p>

                <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
                  <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2" style={{ background: 'var(--muted)' }}>
                    <p className="font-extrabold uppercase text-[10.5px]" style={{ color: 'var(--primary)' }}>
                      Inmunizaciones de acuerdo al tipo de empresa y riesgo ({riesgoRows.length}/{HCU083_MAX_VACUNAS_RIESGO})
                    </p>
                    {riesgoRows.length < HCU083_MAX_VACUNAS_RIESGO && (
                      <div className="flex items-center gap-1.5">
                        <input
                          list="hcu083-riesgo"
                          value={nuevaVacunaRiesgo}
                          onChange={e => setNuevaVacunaRiesgo(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && addRiesgo()}
                          placeholder="Vacuna (ej. COVID-19, Rabia…)"
                          className="px-2.5 py-1 rounded-lg border text-xs w-56"
                          style={fieldStyle}
                        />
                        <datalist id="hcu083-riesgo">
                          {HCU083_SUGERENCIAS_RIESGO.map(s => (
                            <option key={s} value={s} />
                          ))}
                        </datalist>
                        <button
                          type="button"
                          onClick={addRiesgo}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Agregar
                        </button>
                      </div>
                    )}
                  </div>
                  {riesgoRows.length === 0 ? (
                    <p className="px-3 py-2.5 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      Sin vacunas adicionales por riesgo laboral. Agréguelas según la actividad de la empresa.
                    </p>
                  ) : (
                    <table className="w-full text-xs border-collapse min-w-[900px]">
                      {tableHead}
                      <tbody>{riesgoRows.map(r => renderRows(r.nombre, r.rows))}</tbody>
                    </table>
                  )}
                </div>
              </section>

              <section
                className="rounded-xl border-2 p-3.5 space-y-3"
                style={{ borderColor: 'rgba(224, 111, 28, 0.45)', background: 'var(--card)' }}
              >
                <p className="font-extrabold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                  <Syringe className="w-4 h-4" />
                  {target.vacuna
                    ? `Dosis a registrar: ${target.vacuna} · ${target.single ? 'dosis única' : `${target.dosis}.ª dosis`}`
                    : 'Seleccione en la tabla la vacuna y dosis a registrar'}
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Fecha *</span>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} className={`${inputCls} mono`} style={fieldStyle} />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Lote *</span>
                    <input value={lote} onChange={e => setLote(e.target.value)} className={`${inputCls} mono`} style={fieldStyle} />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="block font-bold text-[11px]">Responsable de la vacunación</span>
                    <input value={responsable} onChange={e => setResponsable(e.target.value)} className={inputCls} style={fieldStyle} />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="block font-bold text-[11px]">Establecimiento donde se colocó</span>
                    <input value={establecimiento} onChange={e => setEstablecimiento(e.target.value)} className={inputCls} style={fieldStyle} />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="block font-bold text-[11px]">Observaciones</span>
                    <input value={observaciones} onChange={e => setObservaciones(e.target.value)} className={inputCls} style={fieldStyle} />
                  </label>
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={esquemaCompleto}
                    onChange={e => setEsquemaCompletoManual(e.target.checked)}
                    className="accent-[#273E97]"
                  />
                  Esquema completo
                  {esquemaCompletoManual === undefined && esquemaCompletoSugerido && (
                    <span className="text-[10px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
                      (última dosis del esquema)
                    </span>
                  )}
                </label>

                <details className="rounded-lg border p-2.5" style={{ borderColor: 'var(--border)' }}>
                  <summary className="font-bold cursor-pointer" style={{ color: 'var(--primary)' }}>
                    Datos del biológico y vigilancia ESAVI (opcional)
                  </summary>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 mt-2.5">
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Laboratorio fabricante</span>
                      <input value={laboratorioFabricante} onChange={e => setLaboratorioFabricante(e.target.value)} className={inputCls} style={fieldStyle} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Fecha de caducidad</span>
                      <input type="date" value={fechaCaducidad} onChange={e => setFechaCaducidad(e.target.value)} className={`${inputCls} mono`} style={fieldStyle} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Vía</span>
                      <select value={viaAplicacion} onChange={e => setViaAplicacion(e.target.value as typeof viaAplicacion)} className={inputCls} style={fieldStyle}>
                        <option value="INTRAMUSCULAR">Intramuscular (IM)</option>
                        <option value="SUBCUTANEA">Subcutánea (SC)</option>
                        <option value="ORAL">Oral</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Sitio anatómico</span>
                      <input value={sitioAnatomico} onChange={e => setSitioAnatomico(e.target.value)} className={inputCls} style={fieldStyle} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Próxima dosis</span>
                      <input type="date" value={proximaDosis} onChange={e => setProximaDosis(e.target.value)} className={`${inputCls} mono`} style={fieldStyle} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Reacción adversa (ESAVI)</span>
                      <input value={reaccionAdversa} onChange={e => setReaccionAdversa(e.target.value)} className={inputCls} style={fieldStyle} />
                    </label>
                  </div>
                </details>
              </section>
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
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        >
          <div className="text-[11px] min-w-0 flex-1" style={{ color: 'var(--muted-foreground)' }}>
            {missing.length > 0 ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="font-bold" style={{ color: 'var(--accent)' }}>
                  Falta:
                </span>
                {missing.join(' · ')}
              </span>
            ) : (
              <>
                Responsable: <strong style={{ color: 'var(--foreground)' }}>{currentUser.name}</strong>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              Cancelar
            </button>
            {step === 'FICHA' ? (
              <button
                type="button"
                onClick={() => setStep('APTITUD')}
                className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                <ClipboardCheck className="w-4 h-4" />
                Siguiente: aptitud y certificado
              </button>
            ) : (
              <button
                type="button"
                disabled={missing.length > 0}
                onClick={handleFinalSubmit}
                className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'var(--accent)' }}
              >
                <FileCheck2 className="w-4 h-4" />
                {existingRecord ? `Guardar cambios (${existingRecord.folio})` : 'Registrar vacuna y emitir certificado'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Título de sección con la letra del formulario MSP. */
function ModalSectionTitle({ letter, title, hint }: { letter: string; title: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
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

function ModalReadOnly({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[10px] font-bold uppercase mb-0.5" style={{ color: 'var(--muted-foreground)' }}>
        {label}
      </p>
      <p
        className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold truncate"
        style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
        title={value}
      >
        {value || '—'}
      </p>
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
  // F. Signos vitales: se toman en cada atención (solo la talla se arrastra)
  const [vitals, setVitals] = useState<VitalSigns>(
    existingRecord?.signosVitales ?? { ...EMPTY_CLINICAL_VITALS, tallaCm: carryover.latestVitals?.tallaCm || 0 },
  )
  // C–D, G–H del HCU-002: los antecedentes se arrastran de la última consulta del colaborador
  const previousHcu002 = (db.externalConsultations ?? [])
    .filter(c => c.collaboratorId === collaborator.id && c.id !== existingRecord?.id && c.hcu002)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.hcu002
  const [hcu002, setHcu002] = useState<Hcu002Data>(() => existingRecord?.hcu002 ?? createEmptyHcu002(previousHcu002))
  function patch002(patch: Partial<Hcu002Data>) {
    setHcu002(p => ({ ...p, ...patch }))
  }
  const toggleId = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])
  // Texto del médico; en fichas nuevas el resumen se arma con las casillas al guardar
  const [revisionOrganosSistemas, setRevisionOrganosSistemas] = useState(
    existingRecord?.hcu002 ? existingRecord.revisionOrganosSistemas ?? '' : '',
  )
  const [examenFisicoResumen, setExamenFisicoResumen] = useState(
    existingRecord?.hcu002 ? existingRecord.examenFisicoResumen : '',
  )
  const [diagnosticos, setDiagnosticos] = useState<FemoDiagnosis[]>(
    existingRecord?.diagnosticos ?? [],
  )
  const [cieQuery, setCieQuery] = useState('')
  const [cieList, setCieList] = useState<Cie10Entry[] | null>(null)
  const [cieState, setCieState] = useState<'idle' | 'loading' | 'error'>('idle')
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
  // Solo códigos compatibles con el sexo del colaborador (restricción del catálogo MSP)
  const cieForPatient = useMemo(
    () => (cieList ?? []).filter(c => !c.sex || c.sex === collaborator.sexo),
    [cieList, collaborator.sexo],
  )
  const cieResults: { code: string; description: string }[] = cieQuery.trim()
    ? [...searchCie10(CIE10_CATALOG, cieQuery, 10), ...searchCie10(cieForPatient, cieQuery, 30)]
        .filter((item, i, arr) => arr.findIndex(x => x.code === item.code) === i)
        .slice(0, 30)
    : CIE10_CATALOG.slice(0, 12)
  const [tratamientoReceta, setTratamientoReceta] = useState(
    existingRecord?.tratamientoReceta ?? '',
  )
  const [medications, setMedications] = useState<PrescriptionMedication[]>(
    existingRecord?.medications ?? [],
  )
  const [medDraft, setMedDraft] = useState<PrescriptionMedication>({
    medicamento: '',
    concentracion: '',
    formaFarmaceutica: 'Tableta',
    cantidad: undefined,
    dosis: '1 tableta',
    via: 'Oral',
    frecuencia: 'Cada 8 horas',
    duracion: '5 días',
    indicaciones: '',
  })
  // AM 1124: DCI, concentración, forma farmacéutica, cantidad y pauta (dosis, frecuencia, duración)
  const medDraftValid = Boolean(
    medDraft.medicamento.trim() &&
      medDraft.concentracion.trim() &&
      medDraft.formaFarmaceutica &&
      medDraft.cantidad &&
      medDraft.cantidad > 0 &&
      medDraft.dosis.trim() &&
      medDraft.frecuencia.trim() &&
      medDraft.duracion.trim(),
  )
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

  const vitalsOk = areVitalsComplete(vitals)
  const missing: string[] = []
  if (!motivoConsulta.trim()) missing.push('Motivo de consulta (B)')
  if (!vitalsOk) missing.push('Signos vitales (F)')
  if (diagnosticos.length === 0) missing.push('Diagnóstico CIE-10 (I)')

  // Estilos de los campos HCU-002
  const hInput = 'w-full px-2.5 py-1.5 rounded-lg border text-xs'
  const hField = { background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }
  const hCard = { background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }

  function handleFinalSubmit() {
    if (missing.length > 0) {
      setStep('FICHA')
      return
    }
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
      hcu002,
      revisionOrganosSistemas: summarizeChecks(HCU002_ORGANOS, hcu002.revisionOrganos, revisionOrganosSistemas),
      examenFisicoResumen: summarizeChecks(
        [...HCU002_REGIONAL, ...HCU002_SISTEMICO],
        [...hcu002.examenRegional, ...hcu002.examenSistemico],
        examenFisicoResumen,
      ),
      diagnosticos,
      tratamientoReceta:
        tratamientoReceta.trim() ||
        (medications.length > 0
          ? medications
              .map(m => `${m.medicamento} ${m.concentracion} ${m.formaFarmaceutica ?? ''} #${m.cantidad ?? ''} (${m.dosis} ${m.frecuencia} x ${m.duracion})`)
              .join('; ')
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
        className="w-full max-w-6xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[95vh]"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(135deg, #1a2965 0%, #273E97 100%)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-blue-100 font-bold">
                Formato SNS-MSP / HCU-form.002 / 2021 · Consulta externa · HC {collaborator.cedula}
              </p>
              <h2 className="font-display text-base sm:text-lg font-extrabold leading-tight truncate">
                {collaborator.nombres} {collaborator.apellidos} · {calculateAge(collaborator.fechaNacimiento)} años
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer" aria-label="Cerrar">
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
            A–K · Ficha de consulta externa{missing.length > 0 ? ' •' : ''}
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
            Certificado a emitir (atención / descanso / aptitud)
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
              <section className="space-y-2">
                <ModalSectionTitle letter="A" title="Datos del establecimiento y usuario" />
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  <ModalReadOnly label="Institución / empresa" value={company.razonSocial} className="col-span-2" />
                  <ModalReadOnly label="Establecimiento" value={`Centro Médico CERO · ${CERO_CLINIC_INFO.city}`} className="col-span-2" />
                  <ModalReadOnly label="N.° historia clínica" value={collaborator.cedula} />
                  <ModalReadOnly label="Sexo · edad" value={`${collaborator.sexo === 'M' ? 'Masculino' : 'Femenino'} · ${calculateAge(collaborator.fechaNacimiento)} años`} />
                </div>
              </section>

              <section className="space-y-2">
                <ModalSectionTitle letter="B" title="Motivo de consulta" hint="Anotar la causa del problema en la versión del informante" />
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Consulta</span>
                    <select value={tipoConsulta} onChange={e => setTipoConsulta(e.target.value as typeof tipoConsulta)} className={hInput} style={hField}>
                      <option value="PRIMERA_VEZ">Primera vez</option>
                      <option value="SUBSECUENTE">Subsecuente</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Tipo de atención *</span>
                    <select
                      value={tipoAtencion}
                      onChange={e => {
                        const val = e.target.value as typeof tipoAtencion
                        setTipoAtencion(val)
                        if (val === 'CONSULTA_GENERAL') setEspecialidad('Medicina General')
                        else if (especialidad === 'Medicina General') setEspecialidad('Traumatología y Ortopedia')
                      }}
                      className={hInput}
                      style={hField}
                    >
                      <option value="CONSULTA_GENERAL">Consulta general</option>
                      <option value="ESPECIALIDAD">Especialidad médica</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Especialidad</span>
                    <select
                      value={especialidad}
                      disabled={tipoAtencion === 'CONSULTA_GENERAL'}
                      onChange={e => setEspecialidad(e.target.value)}
                      className={`${hInput} disabled:opacity-60`}
                      style={hField}
                    >
                      {SPECIALTY_OPTIONS.map(s => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Fecha de atención *</span>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} className={`${hInput} mono`} style={hField} />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Días de reposo</span>
                    <input
                      type="number"
                      min={0}
                      value={diasReposo || ''}
                      placeholder="0"
                      onChange={e => handleDiasReposoChange(Number(e.target.value))}
                      className={`${hInput} mono`}
                      style={hField}
                    />
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={motivoConsulta}
                  onChange={e => setMotivoConsulta(e.target.value)}
                  placeholder="Ej. «Dolor en la espalda baja desde hace 3 días»"
                  className={hInput}
                  style={hField}
                />
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {(
                  [
                    ['C', 'Antecedentes patológicos personales', 'antecedentesPersonales', 'antecedentesPersonalesDesc'],
                    ['D', 'Antecedentes patológicos familiares', 'antecedentesFamiliares', 'antecedentesFamiliaresDesc'],
                  ] as const
                ).map(([letter, title, key, descKey]) => (
                  <section key={key} className="space-y-2">
                    <ModalSectionTitle letter={letter} title={title} hint="Marque y describa con el número" />
                    <div className="grid grid-cols-2 gap-1">
                      {HCU002_ANTECEDENTES.map(a => (
                        <HcuCheck
                          key={a.id}
                          checked={hcu002[key].includes(a.id)}
                          onToggle={() => patch002({ [key]: toggleId(hcu002[key], a.id) })}
                        >
                          {a.id}. {a.label}
                        </HcuCheck>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={hcu002[descKey]}
                      onChange={e => patch002({ [descKey]: e.target.value })}
                      placeholder={letter === 'C' ? 'Ej. 2. HTA desde 2019 en tratamiento con losartán' : 'Ej. 4. Madre con diabetes tipo 2'}
                      className={hInput}
                      style={hField}
                    />
                  </section>
                ))}
              </div>

              <section className="space-y-2">
                <ModalSectionTitle letter="E" title="Enfermedad o problema actual" />
                <textarea
                  rows={3}
                  value={enfermedadActual}
                  onChange={e => setEnfermedadActual(e.target.value)}
                  placeholder="Cronología, localización, características, intensidad, frecuencia y factores agravantes"
                  className={hInput}
                  style={hField}
                />
              </section>

              <section className="space-y-2">
                <ModalSectionTitle letter="F" title="Constantes vitales y antropometría" hint="Obligatorio en cada atención" />
                {!vitalsOk && (
                  <p className="text-[11px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Complete presión arterial (ej. 120/80), FC, FR, temperatura, saturación, peso y talla.
                  </p>
                )}
                <VitalSignsInputBlock vitals={vitals} onChange={setVitals} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Hemoglobina capilar (g/dL)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={hcu002.hemoglobinaCapilar ?? ''}
                      onChange={e => patch002({ hemoglobinaCapilar: e.target.value ? Number(e.target.value) : undefined })}
                      className={`${hInput} mono`}
                      style={hField}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-bold text-[11px]">Glucosa capilar (mg/dL)</span>
                    <input
                      type="number"
                      value={hcu002.glucosaCapilar ?? ''}
                      onChange={e => patch002({ glucosaCapilar: e.target.value ? Number(e.target.value) : undefined })}
                      className={`${hInput} mono`}
                      style={hField}
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-2">
                <ModalSectionTitle letter="G" title="Revisión actual de órganos y sistemas" hint="Marque si hay patología y describa abajo" />
                <div className="grid grid-cols-2 md:grid-cols-5 gap-1">
                  {HCU002_ORGANOS.map(o => (
                    <HcuCheck
                      key={o.id}
                      checked={hcu002.revisionOrganos.includes(o.id)}
                      onToggle={() => patch002({ revisionOrganos: toggleId(hcu002.revisionOrganos, o.id) })}
                    >
                      {o.id}. {o.label}
                    </HcuCheck>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={revisionOrganosSistemas}
                  onChange={e => setRevisionOrganosSistemas(e.target.value)}
                  placeholder={hcu002.revisionOrganos.length ? `Describa los hallazgos de: ${hcu002.revisionOrganos.join(', ')}` : 'Sin patología aparente'}
                  className={hInput}
                  style={hField}
                />
              </section>

              <section className="space-y-2">
                <ModalSectionTitle letter="H" title="Examen físico" hint="Marque si hay patología y describa abajo con el código (ej. 11R)" />
                <p className="font-bold text-[11px]" style={{ color: 'var(--primary)' }}>Regional</p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-1">
                  {HCU002_REGIONAL.map(o => (
                    <HcuCheck
                      key={o.id}
                      checked={hcu002.examenRegional.includes(o.id)}
                      onToggle={() => patch002({ examenRegional: toggleId(hcu002.examenRegional, o.id) })}
                    >
                      {o.id} {o.label}
                    </HcuCheck>
                  ))}
                </div>
                <p className="font-bold text-[11px]" style={{ color: 'var(--primary)' }}>Sistémico</p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-1">
                  {HCU002_SISTEMICO.map(o => (
                    <HcuCheck
                      key={o.id}
                      checked={hcu002.examenSistemico.includes(o.id)}
                      onToggle={() => patch002({ examenSistemico: toggleId(hcu002.examenSistemico, o.id) })}
                    >
                      {o.id} {o.label}
                    </HcuCheck>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={examenFisicoResumen}
                  onChange={e => setExamenFisicoResumen(e.target.value)}
                  placeholder={
                    hcu002.examenRegional.length + hcu002.examenSistemico.length
                      ? `Describa: ${[...hcu002.examenRegional, ...hcu002.examenSistemico].join(', ')}`
                      : 'Sin patología aparente'
                  }
                  className={hInput}
                  style={hField}
                />
              </section>

              <section className="space-y-2">
                <ModalSectionTitle
                  letter="I"
                  title={`Diagnóstico (${diagnosticos.length}/${HCU002_MAX_DIAGNOSTICOS})`}
                  hint="CIE-10 MSP · PRE = presuntivo · DEF = definitivo"
                />
                {diagnosticos.length > 0 && (
                  <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
                    <table className="w-full text-xs">
                      <thead>
                        <tr style={{ background: 'var(--muted)' }}>
                          <th className="text-left px-3 py-1.5 font-bold w-8">#</th>
                          <th className="text-left px-3 py-1.5 font-bold">Diagnóstico</th>
                          <th className="text-left px-3 py-1.5 font-bold w-24">CIE</th>
                          <th className="px-2 py-1.5 font-bold w-14">PRE</th>
                          <th className="px-2 py-1.5 font-bold w-14">DEF</th>
                          <th className="w-8" />
                        </tr>
                      </thead>
                      <tbody>
                        {diagnosticos.map((d, idx) => (
                          <tr key={d.code} className="border-t" style={{ borderColor: 'var(--border)' }}>
                            <td className="px-3 py-1.5 mono">{idx + 1}</td>
                            <td className="px-3 py-1.5 font-semibold">{d.description}</td>
                            <td className="px-3 py-1.5 mono font-bold">{d.code}</td>
                            {(['PRESUNTIVO', 'DEFINITIVO'] as const).map(t => (
                              <td key={t} className="px-2 py-1.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={d.type === t}
                                  onChange={() => setDiagnosticos(prev => prev.map((x, i) => (i === idx ? { ...x, type: t } : x)))}
                                  className="accent-[#273E97] w-4 h-4 cursor-pointer"
                                />
                              </td>
                            ))}
                            <td className="px-1 text-center">
                              <button
                                type="button"
                                onClick={() => setDiagnosticos(prev => prev.filter((_, i) => i !== idx))}
                                className="p-1 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
                                aria-label="Quitar diagnóstico"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    value={cieQuery}
                    onFocus={ensureCieLoaded}
                    onChange={e => {
                      ensureCieLoaded()
                      setCieQuery(e.target.value)
                    }}
                    placeholder="Buscar en el CIE-10 del MSP por código o nombre (ej. M54.5, lumbago, faringitis)…"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs"
                    style={hField}
                  />
                </div>
                <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                  {cieState === 'loading'
                    ? 'Cargando catálogo CIE-10 del MSP…'
                    : cieState === 'error'
                      ? 'No se pudo cargar el catálogo completo; se muestran los códigos frecuentes.'
                      : cieList
                        ? `${cieForPatient.length.toLocaleString('es-EC')} códigos MSP disponibles para ${collaborator.sexo === 'M' ? 'hombre' : 'mujer'}`
                        : 'Códigos frecuentes · al escribir se busca en todo el catálogo'}
                </p>
                <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                  {cieResults.map(c => {
                    const added = diagnosticos.some(d => d.code === c.code)
                    return (
                      <button
                        key={c.code}
                        type="button"
                        disabled={added || diagnosticos.length >= HCU002_MAX_DIAGNOSTICOS}
                        onClick={() => {
                          setDiagnosticos(prev => [
                            ...prev,
                            { code: c.code, description: c.description, type: 'PRESUNTIVO', relatedToWork: false },
                          ])
                          setCieQuery('')
                        }}
                        className="text-[10.5px] font-semibold px-2 py-1 rounded-lg border cursor-pointer text-left disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        title={c.description}
                      >
                        <Plus className="w-2.5 h-2.5 inline mr-0.5" />
                        <span className="mono font-bold">{c.code}</span> {c.description.length > 60 ? `${c.description.slice(0, 60)}…` : c.description}
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="space-y-2">
                <ModalSectionTitle
                  letter="J"
                  title="Plan de tratamiento"
                  hint="Diagnóstico (exámenes), terapéutico (receta) y educacional (indicaciones)"
                />
                <div className="rounded-xl border p-3.5 space-y-2.5" style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-xs" style={{ color: 'var(--primary)' }}>
                      Receta médica · AM 1124 ({medications.length} medicamento(s))
                    </p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">Firma electrónica .p12</span>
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
                              {idx + 1}. {m.medicamento} {m.concentracion} · {m.formaFarmaceutica ?? '—'}
                            </span>{' '}
                            · #{m.cantidad ?? '—'}
                            {m.cantidad ? ` (${numberToSpanishWords(m.cantidad)})` : ''} · {m.dosis} · {m.via} · {m.frecuencia} por{' '}
                            <strong>{m.duracion}</strong>
                            {m.indicaciones ? ` · ${m.indicaciones}` : ''}
                            {m.fueraCnmb && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9.5px] font-extrabold" style={{ background: 'rgba(224,111,28,0.15)', color: 'var(--accent)' }}>
                                Fuera del CNMB
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setMedDraft(m)
                                setMedications(prev => prev.filter((_, i) => i !== idx))
                              }}
                              className="px-2 py-0.5 rounded border text-[10.5px] font-bold cursor-pointer"
                              style={{ borderColor: 'var(--border)' }}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setMedications(prev => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                              aria-label="Quitar medicamento"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                    <label className="space-y-1 col-span-2">
                      <span className="block font-bold text-[10.5px]">Nombre genérico (DCI) *</span>
                      <input
                        value={medDraft.medicamento}
                        onChange={e => setMedDraft({ ...medDraft, medicamento: e.target.value })}
                        placeholder="Ej. Paracetamol (sin siglas ni abreviaturas)"
                        className={hInput}
                        style={hCard}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Concentración *</span>
                      <input value={medDraft.concentracion} onChange={e => setMedDraft({ ...medDraft, concentracion: e.target.value })} placeholder="500 mg" className={hInput} style={hCard} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Forma farmacéutica *</span>
                      <select
                        value={medDraft.formaFarmaceutica ?? ''}
                        onChange={e => setMedDraft({ ...medDraft, formaFarmaceutica: e.target.value })}
                        className={hInput}
                        style={hCard}
                      >
                        <option value="">Seleccione…</option>
                        {FORMAS_FARMACEUTICAS.map(f => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Cantidad total *</span>
                      <input
                        type="number"
                        min={1}
                        value={medDraft.cantidad ?? ''}
                        onChange={e => setMedDraft({ ...medDraft, cantidad: e.target.value ? Number(e.target.value) : undefined })}
                        placeholder="15"
                        className={`${hInput} mono`}
                        style={hCard}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Vía</span>
                      <select value={medDraft.via} onChange={e => setMedDraft({ ...medDraft, via: e.target.value })} className={hInput} style={hCard}>
                        {[...new Set([medDraft.via, ...VIAS_ADMINISTRACION])].map(v => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Dosis *</span>
                      <input value={medDraft.dosis} onChange={e => setMedDraft({ ...medDraft, dosis: e.target.value })} placeholder="1 tableta" className={hInput} style={hCard} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Frecuencia *</span>
                      <input value={medDraft.frecuencia} onChange={e => setMedDraft({ ...medDraft, frecuencia: e.target.value })} placeholder="Cada 8 horas" className={hInput} style={hCard} />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[10.5px]">Duración *</span>
                      <input value={medDraft.duracion} onChange={e => setMedDraft({ ...medDraft, duracion: e.target.value })} placeholder="5 días" className={hInput} style={hCard} />
                    </label>
                    <label className="space-y-1 col-span-2">
                      <span className="block font-bold text-[10.5px]">Indicaciones para el paciente</span>
                      <input
                        value={medDraft.indicaciones ?? ''}
                        onChange={e => setMedDraft({ ...medDraft, indicaciones: e.target.value })}
                        placeholder="Ej. Tomar después de las comidas"
                        className={hInput}
                        style={hCard}
                      />
                    </label>
                    <label className="flex items-end gap-1.5 pb-1.5 cursor-pointer font-semibold text-[11px]">
                      <input
                        type="checkbox"
                        checked={Boolean(medDraft.fueraCnmb)}
                        onChange={e => setMedDraft({ ...medDraft, fueraCnmb: e.target.checked })}
                        className="accent-[#E06F1C] w-4 h-4"
                      />
                      Fuera del CNMB
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                      {medDraft.cantidad
                        ? `Cantidad en letras: ${numberToSpanishWords(medDraft.cantidad)}`
                        : 'La cantidad se imprime en números y letras.'}
                    </p>
                    <button
                      type="button"
                      disabled={!medDraftValid}
                      onClick={() => {
                        setMedications(prev => [...prev, { ...medDraft, medicamento: medDraft.medicamento.trim() }])
                        setMedDraft(prev => ({ ...prev, medicamento: '', cantidad: undefined, fueraCnmb: false }))
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ background: 'var(--primary)' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Añadir a la receta
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Indicaciones generales · plan educacional</span>
                      <textarea
                        rows={2}
                        value={tratamientoReceta}
                        onChange={e => setTratamientoReceta(e.target.value)}
                        placeholder="Ej. Hidratación oral, dieta blanda, pausas activas, control en 72 horas…"
                        className={hInput}
                        style={hCard}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-bold text-[11px]">Signos de alarma</span>
                      <textarea rows={2} value={signosAlarma} onChange={e => setSignosAlarma(e.target.value)} className={hInput} style={hCard} />
                    </label>
                  </div>
                </div>
              </section>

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
              <section className="space-y-2">
                <ModalSectionTitle letter="K" title="Datos del profesional responsable" hint="Cargado del médico que atiende" />
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  <ModalReadOnly label="Fecha" value={date} />
                  <label className="space-y-0.5">
                    <span className="block text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                      Hora
                    </span>
                    <input type="time" value={horaAtencion} onChange={e => setHoraAtencion(e.target.value)} className={`${hInput} mono`} style={hField} />
                  </label>
                  <ModalReadOnly label="Nombres y apellidos" value={currentUser.name} className="col-span-2" />
                  <ModalReadOnly label="Registro MSP" value={currentUser.mspRegistration ?? 'MSP-1024-88914'} />
                  <ModalReadOnly label="Firma y sello" value="Firma electrónica .p12" />
                </div>
              </section>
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
          <div className="text-[11px] min-w-0 flex-1" style={{ color: 'var(--muted-foreground)' }}>
            {missing.length > 0 ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="font-bold" style={{ color: 'var(--accent)' }}>
                  Falta:
                </span>
                {missing.join(' · ')}
              </span>
            ) : (
              <>
                Médico: <strong style={{ color: 'var(--foreground)' }}>{currentUser.name}</strong>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            Cancelar
          </button>
          {step === 'FICHA' ? (
            <button
              type="button"
              onClick={() => setStep('APTITUD')}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--primary)' }}
            >
              <ClipboardCheck className="w-4 h-4" />
              Siguiente: certificado a emitir
            </button>
          ) : (
            <button
              type="button"
              disabled={missing.length > 0}
              onClick={handleFinalSubmit}
              className="px-5 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--accent)' }}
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

/** Casilla del formulario MSP (marcada = con patología). */
function HcuCheck({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <label
      className="flex items-center gap-1.5 px-2 py-1 rounded-lg border cursor-pointer text-[11px] select-none"
      style={{
        background: checked ? 'rgba(224, 111, 28, 0.10)' : 'var(--card)',
        borderColor: checked ? 'var(--accent)' : 'var(--border)',
        fontWeight: checked ? 700 : 500,
      }}
    >
      <input type="checkbox" checked={checked} onChange={onToggle} className="accent-[#E06F1C]" />
      <span className="truncate">{children}</span>
    </label>
  )
}
