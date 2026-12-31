import { useMemo, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  FileText,
  History,
  Info,
  Pill,
  Plus,
  Printer,
  Save,
  Search,
  Stethoscope,
  Syringe,
  Trash2,
  User,
  Wrench,
  X,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  calculateImc,
  EVALUATION_TYPE_META,
  getCompanyDisplayName,
} from '@/domain/catalogs'
import {
  MEDICAL_PROCEDURES_CATALOG,
  type MedicationCatalogItem,
} from '@/domain/clinicalCatalog'
import type {
  AptitudeCertificate,
  EvaluationType,
  ExamOrder,
  ExternalConsultationRecord,
  FemoDiagnosis,
  FemoEvaluation,
  PrescriptionMedication,
  UserAccount,
  VitalSigns,
} from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { Cie10PickerModal } from '@/features/consultation/Cie10PickerModal'
import { MedicationPickerModal } from '@/features/consultation/MedicationPickerModal'
import { VaccinationModal } from '@/features/medical-records/components/ClinicalHistoryRecordsModals'
import { FemoFormModal } from '@/features/medical-records/components/FemoFormModal'
import { FemoPrintModal } from '@/features/medical-records/components/FemoPrintModal'
import { PrescriptionModal } from '@/features/medical-records/components/PrescriptionModal'
import { BrandLogo } from '@/shared/components/BrandMark'
import { useApp } from '@/app/providers/AppContext'

type WorkspaceTab =
  | 'resumen'
  | 'antecedentes'
  | 'vacunas'
  | 'consulta'
  | 'procedimientos'
  | 'recetas'
  | 'femo'
  | 'certificados'

interface Props {
  collaboratorId: string
  appointmentId?: string
  currentUser: UserAccount
  onExit: () => void
}

function formatDateDdMmYyyy(iso: string): string {
  const parts = iso.slice(0, 10).split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function detailedAgeLabel(birthDate: string): string {
  if (!birthDate) return '—'
  const dob = new Date(`${birthDate}T00:00:00`)
  const now = new Date()
  if (Number.isNaN(dob.getTime())) return '—'
  let years = now.getFullYear() - dob.getFullYear()
  let months = now.getMonth() - dob.getMonth()
  let days = now.getDate() - dob.getDate()
  if (days < 0) {
    months -= 1
    const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate()
    days += prevMonthLastDay
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  return `${years} años, ${months} meses, ${days} días`
}

const DEFAULT_NEW_VITALS: VitalSigns = {
  presionArterial: '120/80',
  frecuenciaCardiaca: 74,
  frecuenciaRespiratoria: 16,
  temperatura: 36.5,
  saturacionO2: 99,
  pesoKg: 70,
  tallaCm: 170,
  imc: 24.2,
}

export function PatientConsultationWorkspace({
  collaboratorId,
  appointmentId,
  currentUser,
  onExit,
}: Props) {
  const {
    db,
    updateCollaborator,
    addExternalConsultation,
    addMedicalProcedure,
    deleteMedicalProcedure,
    addVitalSignsEntry,
    updateAppointmentStatus,
    notify,
  } = useApp()

  const collaborator = db.collaborators.find(c => c.id === collaboratorId)
  const company = db.companies.find(c => c.id === collaborator?.companyId)
  const appointment = appointmentId
    ? (db.appointments ?? []).find(a => a.id === appointmentId)
    : undefined

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('consulta')
  const [infoModalOpen, setInfoModalOpen] = useState(false)
  const [finishModalOpen, setFinishModalOpen] = useState(false)
  const [quickVitalsOpen, setQuickVitalsOpen] = useState(false)
  const [quickVitalsDraft, setQuickVitalsDraft] = useState<VitalSigns>(DEFAULT_NEW_VITALS)

  // Shared CIE-10 & Medication pickers
  const [cie10Target, setCie10Target] = useState<'CONSULTA' | 'PROCEDIMIENTO' | 'RECETA' | null>(
    null,
  )
  const [medPickerOpen, setMedPickerOpen] = useState(false)

  // Modals reused from existing codebase
  const [vaccineModalOpen, setVaccineModalOpen] = useState(false)
  const [femoModalState, setFemoModalState] = useState<{
    evalType: EvaluationType
    linkedOrder?: ExamOrder
    existingFemo?: FemoEvaluation
  } | null>(null)
  const [printingFemo, setPrintingFemo] = useState<FemoEvaluation | null>(null)
  const [activeCertificate, setActiveCertificate] = useState<AptitudeCertificate | null>(null)
  const [activePrescription, setActivePrescription] = useState<ExternalConsultationRecord | null>(
    null,
  )

  // ── 1. Consulta Médica (SOAP) state ──
  const [motivo, setMotivo] = useState(appointment?.motivoMolestia ?? '')
  const [subjetivo, setSubjetivo] = useState(appointment?.sintomasDetalle ?? '')
  const [objetivo, setObjetivo] = useState('')
  const [examenesCompCheck, setExamenesCompCheck] = useState(false)
  const [analisis, setAnalisis] = useState('')
  const [consultDiagnosticos, setConsultDiagnosticos] = useState<FemoDiagnosis[]>([])
  const [planTratamiento, setPlanTratamiento] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [validationAlert, setValidationAlert] = useState<string | null>(null)

  // ── 2. Procedimientos Médicos state ──
  const [procName, setProcName] = useState(MEDICAL_PROCEDURES_CATALOG[0])
  const [procCustomName, setProcCustomName] = useState('')
  const [procCieCode, setProcCieCode] = useState('')
  const [procCieDesc, setProcCieDesc] = useState('')
  const [procDesc, setProcDesc] = useState('')

  // ── 3. Recetas state ──
  const [rxCiudad, setRxCiudad] = useState(company?.ciudad || 'Guayaquil')
  const [rxProximaCita, setRxProximaCita] = useState('')
  const [rxAlergias, setRxAlergias] = useState(collaborator?.alergias || 'Ninguna')
  const [rxSignosAlarma, setRxSignosAlarma] = useState(
    'Fiebre persistente, dificultad respiratoria, dolor intenso o reacción alérgica.',
  )
  const [rxCieCode, setRxCieCode] = useState('')
  const [rxCieDesc, setRxCieDesc] = useState('')
  const [rxMedGeneric, setRxMedGeneric] = useState('')
  const [rxMedCommercial, setRxMedCommercial] = useState('')
  const [rxMedConc, setRxMedConc] = useState('')
  const [rxMedVia, setRxMedVia] = useState('ORAL')
  const [rxMedPres, setRxMedPres] = useState('Tableta')
  const [rxMedQty, setRxMedQty] = useState(10)
  const [rxMedIndications, setRxMedIndications] = useState('')
  const [rxItems, setRxItems] = useState<PrescriptionMedication[]>([])
  const [rxNonPharm, setRxNonPharm] = useState('')

  // ── 4. Antecedentes editable state ──
  const [editAlergias, setEditAlergias] = useState(collaborator?.alergias || 'Ninguna')
  const [editIntolerancias, setEditIntolerancias] = useState(
    collaborator?.intolerancias || 'Ninguna',
  )

  // Patient clinical records
  const patientVitalsHistory = useMemo(() => {
    const direct = (db.vitalSignsHistory ?? []).filter(v => v.collaboratorId === collaboratorId)
    const fromOrders = db.examOrders
      .filter(o => o.collaboratorId === collaboratorId && o.vitals)
      .filter(o => !direct.some(d => d.orderId === o.id))
      .map(o => ({
        id: `ord-vs-${o.id}`,
        companyId: o.companyId,
        collaboratorId: o.collaboratorId,
        orderId: o.id,
        recordedAt: o.scheduledDate,
        date: o.scheduledDate,
        vitals: o.vitals!,
        responsibleName: o.items.find(i => i.completedBy)?.completedBy || 'Laboratorio / Enfermería',
      }))
    return [...direct, ...fromOrders].sort((a, b) => b.date.localeCompare(a.date))
  }, [db.vitalSignsHistory, db.examOrders, collaboratorId])

  const latestVitals = patientVitalsHistory[0]?.vitals ?? DEFAULT_NEW_VITALS

  const patientEvaluations = useMemo(
    () =>
      db.evaluations
        .filter(e => e.collaboratorId === collaboratorId)
        .sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate)),
    [db.evaluations, collaboratorId],
  )

  const patientConsultations = useMemo(
    () =>
      (db.externalConsultations ?? [])
        .filter(c => c.collaboratorId === collaboratorId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [db.externalConsultations, collaboratorId],
  )

  const patientProcedures = useMemo(
    () =>
      (db.medicalProcedures ?? [])
        .filter(p => p.collaboratorId === collaboratorId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [db.medicalProcedures, collaboratorId],
  )

  const patientVaccines = useMemo(
    () =>
      (db.vaccinations ?? [])
        .filter(v => v.collaboratorId === collaboratorId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [db.vaccinations, collaboratorId],
  )

  const patientOrders = useMemo(
    () =>
      db.examOrders
        .filter(o => o.collaboratorId === collaboratorId)
        .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate)),
    [db.examOrders, collaboratorId],
  )

  const patientCertificates = useMemo(
    () =>
      db.certificates
        .filter(c => c.collaboratorId === collaboratorId)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [db.certificates, collaboratorId],
  )

  const patientPrescriptions = useMemo(
    () => patientConsultations.filter(c => (c.medications?.length ?? 0) > 0 || c.prescriptionFolio),
    [patientConsultations],
  )

  if (!collaborator || !company) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-sm font-medium">No se encontró el paciente seleccionado.</p>
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2 rounded-lg text-xs font-medium text-white cursor-pointer"
          style={{ background: 'var(--primary)' }}
        >
          Volver al listado
        </button>
      </div>
    )
  }

  const fullName = `${collaborator.nombres} ${collaborator.apellidos}`
  const ageYears = calculateAge(collaborator.fechaNacimiento)
  const latestFemo = patientEvaluations[0]

  function handleSaveConsultation() {
    if (
      !motivo.trim() ||
      !subjetivo.trim() ||
      !objetivo.trim() ||
      !analisis.trim() ||
      !planTratamiento.trim()
    ) {
      setValidationAlert(
        'Es necesario llenar los campos de Motivo, Subjetivo, Objetivo, Análisis y Plan.',
      )
      return
    }
    const today = new Date().toISOString().slice(0, 10)
    addExternalConsultation({
      companyId: collaborator!.companyId,
      collaboratorId: collaborator!.id,
      date: today,
      tipoConsulta: patientConsultations.length === 0 ? 'PRIMERA_VEZ' : 'SUBSECUENTE',
      tipoAtencion: 'CONSULTA_GENERAL',
      especialidad: currentUser.specialty || 'Medicina Ocupacional',
      motivoConsulta: motivo.trim(),
      enfermedadActual: subjetivo.trim(),
      signosVitales: latestVitals,
      examenFisicoResumen: objetivo.trim(),
      examenesComplementariosCheck: examenesCompCheck,
      diagnosticos:
        consultDiagnosticos.length > 0
          ? consultDiagnosticos
          : [
              {
                code: 'Z00.0',
                description: analisis.trim(),
                type: 'DEFINITIVO',
                relatedToWork: false,
              },
            ],
      tratamientoReceta: planTratamiento.trim(),
      diasReposo: 0,
      certificateChoice: 'NINGUNO',
      aptitud: 'APTO',
      detalleLimitaciones: '',
      recomendaciones: observaciones.trim() || planTratamiento.trim(),
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration || 'MSP-00000',
    })
    notify('success', 'Consulta médica guardada', 'El registro ya consta en el historial del paciente.')
    setMotivo('')
    setSubjetivo('')
    setObjetivo('')
    setAnalisis('')
    setConsultDiagnosticos([])
    setPlanTratamiento('')
    setObservaciones('')
    setExamenesCompCheck(false)
  }

  function handleSaveProcedure() {
    const finalName = procName === '__OTRO__' ? procCustomName.trim() : procName
    if (!finalName || !procDesc.trim()) {
      notify('warn', 'Completa el procedimiento y su descripción')
      return
    }
    addMedicalProcedure({
      companyId: collaborator!.companyId,
      collaboratorId: collaborator!.id,
      appointmentId: appointment?.id,
      date: new Date().toISOString().slice(0, 10),
      procedureName: finalName,
      cie10Code: procCieCode || 'Z00.0',
      cie10Description: procCieDesc || 'PROCEDIMIENTO AMBULATORIO',
      description: procDesc.trim(),
    })
    setProcDesc('')
    setProcCustomName('')
  }

  function handleSelectMedication(med: MedicationCatalogItem) {
    setRxMedGeneric(med.genericName)
    setRxMedCommercial(med.commercialName)
    setRxMedConc(med.concentration)
    setRxMedVia(med.via)
    setRxMedPres(med.presentation)
  }

  function handleAddMedicationToRx() {
    if (!rxMedGeneric.trim()) {
      notify('warn', 'Selecciona o escribe el medicamento genérico')
      return
    }
    const item: PrescriptionMedication = {
      medicamento: rxMedCommercial.trim()
        ? `${rxMedGeneric.trim()} (${rxMedCommercial.trim()})`
        : rxMedGeneric.trim(),
      formaFarmaceutica: rxMedPres.trim() || 'Tableta',
      cantidad: Math.max(1, Number(rxMedQty) || 1),
      concentracion: rxMedConc.trim(),
      dosis: '1 unidad',
      via: rxMedVia.trim() || 'ORAL',
      frecuencia: 'Según indicación',
      duracion: 'Según indicación',
      indicaciones: rxMedIndications.trim() || 'Tomar según prescripción médica.',
    }
    setRxItems(prev => [...prev, item])
    setRxMedGeneric('')
    setRxMedCommercial('')
    setRxMedConc('')
    setRxMedIndications('')
    setRxMedQty(10)
  }

  function handleSavePrescription() {
    if (rxItems.length === 0) {
      notify('warn', 'Añade al menos un medicamento a la receta')
      return
    }
    const today = new Date().toISOString().slice(0, 10)
    const { record } = addExternalConsultation({
      companyId: collaborator!.companyId,
      collaboratorId: collaborator!.id,
      date: today,
      tipoConsulta: 'SUBSECUENTE',
      tipoAtencion: 'CONSULTA_GENERAL',
      especialidad: currentUser.specialty || 'Medicina Ocupacional',
      motivoConsulta: 'Prescripción médica / Receta',
      enfermedadActual: rxNonPharm.trim() || 'Tratamiento farmacológico prescrito en consulta.',
      signosVitales: latestVitals,
      examenFisicoResumen: 'Evaluado en consulta.',
      diagnosticos: rxCieCode
        ? [
            {
              code: rxCieCode,
              description: rxCieDesc || rxCieCode,
              type: 'DEFINITIVO',
              relatedToWork: false,
            },
          ]
        : consultDiagnosticos.length > 0
          ? consultDiagnosticos
          : [
              {
                code: 'Z00.0',
                description: 'ATENCIÓN MÉDICA GENERAL',
                type: 'DEFINITIVO',
                relatedToWork: false,
              },
            ],
      tratamientoReceta: rxItems
        .map(m => `${m.medicamento} ${m.concentracion} (${m.cantidad} ${m.formaFarmaceutica ?? ''}) - ${m.indicaciones ?? ''}`)
        .join(' | '),
      medications: rxItems,
      signosAlarma: rxSignosAlarma.trim(),
      ciudad: rxCiudad.trim(),
      proximaCita: rxProximaCita || undefined,
      alergiasFarmacologicas: rxAlergias.trim(),
      recomendacionesNoFarmacologicas: rxNonPharm.trim(),
      diasReposo: 0,
      certificateChoice: 'NINGUNO',
      aptitud: 'APTO',
      detalleLimitaciones: '',
      recomendaciones: rxNonPharm.trim() || 'Cumplir tratamiento según receta.',
      medicoNombre: currentUser.name,
      medicoMsp: currentUser.mspRegistration || 'MSP-00000',
    })
    setRxItems([])
    setRxNonPharm('')
    setActivePrescription(record)
  }

  function handleSaveAntecedentes() {
    updateCollaborator({
      ...collaborator!,
      alergias: editAlergias.trim() || 'Ninguna',
      intolerancias: editIntolerancias.trim() || 'Ninguna',
    })
    notify('success', 'Alergias e intolerancias actualizadas')
  }

  function handleConfirmFinishConsultation() {
    if (appointment) {
      updateAppointmentStatus(appointment.id, 'ATENDIDO')
    }
    notify('success', 'Consulta finalizada exitosamente')
    setFinishModalOpen(false)
    onExit()
  }

  function handleSaveQuickVitals() {
    addVitalSignsEntry({
      companyId: collaborator!.companyId,
      collaboratorId: collaborator!.id,
      appointmentId: appointment?.id,
      vitals: quickVitalsDraft,
      responsibleName: currentUser.name,
    })
    setQuickVitalsOpen(false)
  }

  const sidebarItems: { id: WorkspaceTab; label: string; icon: typeof FileText; count?: number }[] = [
    { id: 'resumen', label: 'Resumen', icon: History },
    { id: 'antecedentes', label: 'Antecedentes', icon: ClipboardList },
    { id: 'vacunas', label: 'Vacunas', icon: Syringe, count: patientVaccines.length || undefined },
    { id: 'consulta', label: 'Consulta médica', icon: Stethoscope },
    {
      id: 'procedimientos',
      label: 'Procedimientos Médicos',
      icon: Wrench,
      count: patientProcedures.length || undefined,
    },
    { id: 'recetas', label: 'Recetas', icon: Pill, count: patientPrescriptions.length || undefined },
    {
      id: 'femo',
      label: 'Ficha Ocupacional (FEMO)',
      icon: FileText,
      count: patientEvaluations.length || undefined,
    },
    {
      id: 'certificados',
      label: 'Certificados',
      icon: Award,
      count: patientCertificates.length || undefined,
    },
  ]

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ background: 'var(--background)', color: 'var(--foreground)' }}
    >
      {/* ═══ CONTEXTUAL PATIENT SIDEBAR ═══ */}
      <aside
        data-print-hide
        className="lg:sticky top-0 left-0 lg:h-screen w-full lg:w-[248px] border-b lg:border-b-0 lg:border-r flex flex-col shrink-0"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div className="px-4 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
          <BrandLogo compact />
        </div>

        <div className="p-3 flex-1 overflow-y-auto space-y-4">
          <div>
            <p
              className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--muted-foreground)' }}
            >
              Principal
            </p>
            <button
              type="button"
              onClick={onExit}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 cursor-pointer hover:bg-[var(--muted)]"
            >
              <ArrowLeft className="w-4 h-4 opacity-70" />
              <span>Menú principal</span>
            </button>
          </div>

          <div>
            <p
              className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--muted-foreground)' }}
            >
              Consulta Externa
            </p>
            <div className="space-y-0.5">
              {sidebarItems.map(item => {
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className="w-full px-3 py-2 rounded-lg text-[13px] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    style={{
                      background: active ? 'var(--primary-soft)' : 'transparent',
                      color: active ? 'var(--primary)' : 'var(--foreground)',
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count ? (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                        style={{ background: 'var(--muted)', color: 'var(--muted-foreground)' }}
                      >
                        {item.count}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="p-3 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={onExit}
            className="w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--muted)]"
            style={{ borderColor: 'var(--border)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al listado
          </button>
        </div>
      </aside>

      {/* ═══ MAIN CLINICAL WORKSPACE ═══ */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 space-y-4 max-w-6xl w-full mx-auto">
        {/* 1. Persistent Patient Header Card */}
        <div
          className="rounded-xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-start sm:items-center gap-4">
            <div
              className="w-14 h-14 rounded-full border-2 flex items-center justify-center shrink-0"
              style={{
                background: 'var(--primary-soft)',
                borderColor: 'var(--primary)',
                color: 'var(--primary)',
              }}
            >
              <User className="w-7 h-7" />
            </div>

            <div className="space-y-0.5">
              <p className="text-[11px] font-medium" style={{ color: 'var(--muted-foreground)' }}>
                Paciente · {getCompanyDisplayName(company)}
              </p>
              <h1 className="text-base sm:text-lg font-bold uppercase tracking-tight">
                {fullName}
              </h1>
              <p className="text-xs font-medium">
                CÉDULA {collaborator.cedula} · HC{collaborator.cedula},{' '}
                {collaborator.sexo === 'M' ? 'Masculino' : 'Femenino'}, {ageYears} Años
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 pt-0.5 text-xs font-semibold">
                <span className="text-red-600">
                  Alergias: {collaborator.alergias || 'Ninguna'}
                </span>
                <span className="text-amber-600">
                  Intolerancias: {collaborator.intolerancias || 'Ninguna'}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Direct Clinical Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInfoModalOpen(true)}
              className="px-3 py-2 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: '#2563eb' }}
            >
              <Info className="w-3.5 h-3.5" />
              Información
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('resumen')}
              className="px-3 py-2 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: '#334155' }}
            >
              <History className="w-3.5 h-3.5" />
              Historial
            </button>
            <button
              type="button"
              onClick={() => {
                if (latestFemo) {
                  setPrintingFemo(latestFemo)
                } else if (patientPrescriptions[0]) {
                  setActivePrescription(patientPrescriptions[0])
                } else {
                  window.print()
                }
              }}
              className="px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--muted)]"
              style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => setFinishModalOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: '#dc2626' }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Finalizar consulta
            </button>
          </div>
        </div>

        {/* 2. Persistent Vital Signs History Table */}
        <div
          className="rounded-xl border overflow-hidden"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Activity className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span>Signos Vitales</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setQuickVitalsDraft({ ...latestVitals })
                setQuickVitalsOpen(true)
              }}
              className="px-2.5 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--muted)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <Plus className="w-3 h-3" />
              Registrar signos
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b text-[10.5px] font-semibold uppercase"
                  style={{
                    background: 'var(--muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  <th className="py-2 px-3">Fecha</th>
                  <th className="py-2 px-2.5">TA</th>
                  <th className="py-2 px-2.5">FC</th>
                  <th className="py-2 px-2.5">FR</th>
                  <th className="py-2 px-2.5">SO2</th>
                  <th className="py-2 px-2.5">Temp.</th>
                  <th className="py-2 px-2.5">Peso</th>
                  <th className="py-2 px-2.5">Talla</th>
                  <th className="py-2 px-2.5">IMC</th>
                  <th className="py-2 px-3">Responsable</th>
                </tr>
              </thead>
              <tbody>
                {patientVitalsHistory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="py-4 px-3 text-center text-xs"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Sin signos vitales registrados aún. Enfermería puede ingresarlos o puedes registrarlos aquí.
                    </td>
                  </tr>
                ) : (
                  patientVitalsHistory.slice(0, 4).map(row => (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-2 px-3 font-medium whitespace-nowrap">
                        {formatDateDdMmYyyy(row.date)}
                      </td>
                      <td className="py-2 px-2.5 font-semibold">{row.vitals.presionArterial || '-'}</td>
                      <td className="py-2 px-2.5">{row.vitals.frecuenciaCardiaca || '-'}</td>
                      <td className="py-2 px-2.5">{row.vitals.frecuenciaRespiratoria || '-'}</td>
                      <td className="py-2 px-2.5">{row.vitals.saturacionO2 ? `${row.vitals.saturacionO2}%` : '-'}</td>
                      <td className="py-2 px-2.5">{row.vitals.temperatura || '-'}</td>
                      <td className="py-2 px-2.5">{row.vitals.pesoKg || '-'}</td>
                      <td className="py-2 px-2.5">
                        {row.vitals.tallaCm ? (row.vitals.tallaCm / 100).toFixed(2) : '-'}
                      </td>
                      <td className="py-2 px-2.5 font-semibold">{row.vitals.imc || '-'}</td>
                      <td className="py-2 px-3 text-[11px] uppercase" style={{ color: 'var(--muted-foreground)' }}>
                        {row.responsibleName}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ═══ TAB 1: RESUMEN ═══ */}
        {activeTab === 'resumen' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 text-xs font-semibold text-white text-center"
              style={{ background: 'var(--primary)' }}
            >
              Resumen Clínico
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="rounded-lg border p-3.5" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold mb-1">Antecedentes familiares</p>
                <p style={{ color: 'var(--muted-foreground)' }}>
                  {latestFemo?.antecedentesFamiliares || 'Sin antecedentes familiares registrados.'}
                </p>
              </div>
              <div className="rounded-lg border p-3.5" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold mb-1">Antecedentes personales</p>
                <p style={{ color: 'var(--muted-foreground)' }}>
                  {latestFemo
                    ? `${latestFemo.antecedentesClinicos} · Quirúrgicos: ${latestFemo.antecedentesQuirurgicos}`
                    : 'Sin antecedentes personales registrados.'}
                </p>
              </div>
              <div className="rounded-lg border p-3.5" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold mb-2">
                  Últimas consultas médicas ({patientConsultations.length})
                </p>
                {patientConsultations.length === 0 ? (
                  <p style={{ color: 'var(--muted-foreground)' }}>Sin consultas registradas.</p>
                ) : (
                  <div className="space-y-2">
                    {patientConsultations.slice(0, 4).map(c => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-md border flex items-start justify-between gap-2"
                        style={{ borderColor: 'var(--border)', background: 'var(--background)' }}
                      >
                        <div>
                          <p className="font-semibold">
                            {formatDateDdMmYyyy(c.date)} · {c.motivoConsulta}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                            Dx: {c.diagnosticos.map(d => `${d.code} ${d.description}`).join('; ') || '—'}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono" style={{ color: 'var(--muted-foreground)' }}>
                          {c.folio}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-lg border p-3.5" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold mb-2">
                  Prescripciones ({patientPrescriptions.length})
                </p>
                {patientPrescriptions.length === 0 ? (
                  <p style={{ color: 'var(--muted-foreground)' }}>Sin recetas emitidas.</p>
                ) : (
                  <div className="space-y-1.5">
                    {patientPrescriptions.slice(0, 4).map(rx => (
                      <div
                        key={rx.id}
                        className="flex items-center justify-between gap-2 p-2 rounded border"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <span>
                          {formatDateDdMmYyyy(rx.date)} ·{' '}
                          {(rx.medications ?? []).map(m => m.medicamento).join(', ') || rx.tratamientoReceta}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActivePrescription(rx)}
                          className="text-[11px] font-medium hover:underline cursor-pointer"
                          style={{ color: 'var(--primary)' }}
                        >
                          Imprimir receta
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-lg border p-3.5" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold mb-1">
                  Últimas 3 vacunas ({patientVaccines.length})
                </p>
                {patientVaccines.length === 0 ? (
                  <p style={{ color: 'var(--muted-foreground)' }}>Sin vacunas registradas.</p>
                ) : (
                  <ul className="space-y-1" style={{ color: 'var(--muted-foreground)' }}>
                    {patientVaccines.slice(0, 3).map(v => (
                      <li key={v.id}>
                        {formatDateDdMmYyyy(v.date)} — {v.vacunaNombre} ({v.dosis})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-lg border p-3.5" style={{ borderColor: 'var(--border)' }}>
                <p className="font-semibold mb-1">
                  Documentos y exámenes ({patientOrders.length} órdenes · {patientCertificates.length} certificados)
                </p>
                {patientOrders.length === 0 ? (
                  <p style={{ color: 'var(--muted-foreground)' }}>Sin órdenes de laboratorio.</p>
                ) : (
                  <ul className="space-y-1" style={{ color: 'var(--muted-foreground)' }}>
                    {patientOrders.slice(0, 3).map(o => (
                      <li key={o.id}>
                        {o.folio} ({formatDateDdMmYyyy(o.scheduledDate)}) — {o.packageName} ·{' '}
                        {o.items.filter(i => i.status === 'COMPLETADO').length}/{o.items.length} resultados
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 2: ANTECEDENTES ═══ */}
        {activeTab === 'antecedentes' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 text-xs font-semibold text-white text-center"
              style={{ background: 'var(--primary)' }}
            >
              Antecedentes y Alertas del Paciente
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-red-600 mb-1">
                    Alergias conocidas
                  </label>
                  <input
                    type="text"
                    value={editAlergias}
                    onChange={e => setEditAlergias(e.target.value)}
                    placeholder="Ej. Penicilina, AINEs o Ninguna"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-600 mb-1">
                    Intolerancias
                  </label>
                  <input
                    type="text"
                    value={editIntolerancias}
                    onChange={e => setEditIntolerancias(e.target.value)}
                    placeholder="Ej. Lactosa, Gluten o Ninguna"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveAntecedentes}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  Guardar alertas
                </button>
              </div>
              {latestFemo && (
                <div
                  className="pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                    <p className="font-semibold mb-1">Clínicos (última FEMO)</p>
                    <p style={{ color: 'var(--muted-foreground)' }}>{latestFemo.antecedentesClinicos}</p>
                  </div>
                  <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                    <p className="font-semibold mb-1">Quirúrgicos</p>
                    <p style={{ color: 'var(--muted-foreground)' }}>{latestFemo.antecedentesQuirurgicos}</p>
                  </div>
                  <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                    <p className="font-semibold mb-1">Familiares</p>
                    <p style={{ color: 'var(--muted-foreground)' }}>{latestFemo.antecedentesFamiliares}</p>
                  </div>
                  <div className="p-3 rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                    <p className="font-semibold mb-1">Medicación habitual</p>
                    <p style={{ color: 'var(--muted-foreground)' }}>{latestFemo.medicacionHabitual}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══ TAB 3: VACUNAS ═══ */}
        {activeTab === 'vacunas' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 flex items-center justify-between text-white"
              style={{ background: 'var(--primary)' }}
            >
              <span className="text-xs font-semibold">Esquema de Vacunación</span>
              <button
                type="button"
                onClick={() => setVaccineModalOpen(true)}
                className="px-3 py-1 rounded-md bg-white/15 hover:bg-white/25 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar vacuna
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px] font-semibold uppercase"
                    style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                  >
                    <th className="py-2.5 px-4">Fecha</th>
                    <th className="py-2.5 px-3">Vacuna</th>
                    <th className="py-2.5 px-3">Dosis / Lote</th>
                    <th className="py-2.5 px-3">Vía</th>
                    <th className="py-2.5 px-4">Responsable</th>
                  </tr>
                </thead>
                <tbody>
                  {patientVaccines.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                        Sin vacunas registradas para este paciente.
                      </td>
                    </tr>
                  ) : (
                    patientVaccines.map(v => (
                      <tr key={v.id} className="border-b" style={{ borderColor: 'var(--border)' }}>
                        <td className="py-2.5 px-4">{formatDateDdMmYyyy(v.date)}</td>
                        <td className="py-2.5 px-3 font-medium">{v.vacunaNombre}</td>
                        <td className="py-2.5 px-3">
                          {v.dosis} · Lote {v.lote}
                        </td>
                        <td className="py-2.5 px-3">{v.viaAplicacion}</td>
                        <td className="py-2.5 px-4">{v.medicoNombre}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ═══ TAB 4: CONSULTA MÉDICA (SOAP + CIE10 MODAL) ═══ */}
        {activeTab === 'consulta' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 text-xs font-semibold text-white text-center"
              style={{ background: 'var(--primary)' }}
            >
              Enfermedad Actual
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b text-xs" style={{ borderColor: 'var(--border)' }}>
                <span>
                  <strong style={{ color: 'var(--muted-foreground)' }}>Edad a la Consulta: </strong>
                  <span className="font-semibold">{detailedAgeLabel(collaborator.fechaNacimiento)}</span>
                </span>
                <span style={{ color: 'var(--muted-foreground)' }}>
                  Fecha: {formatDateDdMmYyyy(new Date().toISOString().slice(0, 10))}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Motivo de consulta *
                </label>
                <input
                  type="text"
                  value={motivo}
                  onChange={e => setMotivo(e.target.value)}
                  placeholder="Ej. Dolor lumbar de 3 días de evolución, revisión de exámenes..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Subjetivo - Anamnesis *
                </label>
                <textarea
                  rows={3}
                  value={subjetivo}
                  onChange={e => setSubjetivo(e.target.value)}
                  placeholder="Historia de la enfermedad actual, síntomas referidos por el paciente..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Objetivo - Examen físico *
                </label>
                <textarea
                  rows={3}
                  value={objetivo}
                  onChange={e => setObjetivo(e.target.value)}
                  placeholder="Hallazgos al examen físico regional y por aparatos/sistemas..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={examenesCompCheck}
                  onChange={e => setExamenesCompCheck(e.target.checked)}
                />
                <span>EXÁMENES COMPLEMENTARIOS</span>
              </label>

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Análisis - Diagnóstico *
                </label>
                <textarea
                  rows={2}
                  value={analisis}
                  onChange={e => setAnalisis(e.target.value)}
                  placeholder="Criterio clínico y diagnóstico..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              {/* CIE-10 Picker Trigger & Table */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setCie10Target('CONSULTA')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: '#2563eb' }}
                >
                  <Search className="w-3.5 h-3.5" />
                  CIE10
                </button>

                {consultDiagnosticos.length > 0 && (
                  <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr
                          className="border-b text-[10.5px] font-semibold uppercase"
                          style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                        >
                          <th className="py-2 px-3 w-24">Código</th>
                          <th className="py-2 px-3">Diagnóstico</th>
                          <th className="py-2 px-3 w-20 text-center">Pres.</th>
                          <th className="py-2 px-3 w-20 text-center">Def.</th>
                          <th className="py-2 px-2 w-10" />
                        </tr>
                      </thead>
                      <tbody>
                        {consultDiagnosticos.map((dx, idx) => (
                          <tr key={`${dx.code}-${idx}`} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                            <td className="py-2 px-3 font-mono font-semibold">{dx.code}</td>
                            <td className="py-2 px-3">{dx.description}</td>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={dx.type === 'PRESUNTIVO'}
                                onChange={() =>
                                  setConsultDiagnosticos(prev =>
                                    prev.map((d, i) => (i === idx ? { ...d, type: 'PRESUNTIVO' } : d)),
                                  )
                                }
                              />
                            </td>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={dx.type === 'DEFINITIVO'}
                                onChange={() =>
                                  setConsultDiagnosticos(prev =>
                                    prev.map((d, i) => (i === idx ? { ...d, type: 'DEFINITIVO' } : d)),
                                  )
                                }
                              />
                            </td>
                            <td className="py-2 px-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setConsultDiagnosticos(prev => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-red-600 cursor-pointer"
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
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Plan - Tratamiento *
                </label>
                <textarea
                  rows={2}
                  value={planTratamiento}
                  onChange={e => setPlanTratamiento(e.target.value)}
                  placeholder="Indicaciones terapéuticas, estudios solicitados o derivación..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Observaciones
                </label>
                <textarea
                  rows={2}
                  value={observaciones}
                  onChange={e => setObservaciones(e.target.value)}
                  placeholder="Observaciones adicionales..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMotivo('')
                    setSubjetivo('')
                    setObjetivo('')
                    setAnalisis('')
                    setConsultDiagnosticos([])
                    setPlanTratamiento('')
                    setObservaciones('')
                  }}
                  className="px-4 py-2 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={handleSaveConsultation}
                  className="px-5 py-2 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: '#2563eb' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  Guardar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 5: PROCEDIMIENTOS MÉDICOS (2-COLUMN SPLIT) ═══ */}
        {activeTab === 'procedimientos' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Historial Procedimientos */}
            <div
              className="lg:col-span-7 rounded-xl border overflow-hidden"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <div
                className="px-4 py-2.5 text-xs font-semibold text-white text-center"
                style={{ background: 'var(--primary)' }}
              >
                Historial Procedimientos
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b text-[10.5px] font-semibold uppercase"
                      style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                    >
                      <th className="py-2.5 px-3">Fecha</th>
                      <th className="py-2.5 px-3">Procedimiento</th>
                      <th className="py-2.5 px-3">Diagnóstico</th>
                      <th className="py-2.5 px-3">Descripción</th>
                      <th className="py-2.5 px-2 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {patientProcedures.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                          Sin procedimientos registrados para este paciente.
                        </td>
                      </tr>
                    ) : (
                      patientProcedures.map(p => (
                        <tr key={p.id} className="border-b last:border-b-0 align-top" style={{ borderColor: 'var(--border)' }}>
                          <td className="py-2.5 px-3 whitespace-nowrap font-medium">
                            {formatDateDdMmYyyy(p.date)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold">{p.procedureName}</td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono font-semibold">{p.cie10Code}</span>
                            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                              {p.cie10Description}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 text-[11px]">{p.description}</td>
                          <td className="py-2.5 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => deleteMedicalProcedure(p.id)}
                              className="p-1 text-red-600 cursor-pointer"
                              title="Eliminar procedimiento"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right: Detalle Procedimientos */}
            <div
              className="lg:col-span-5 rounded-xl border overflow-hidden"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <div
                className="px-4 py-2.5 text-xs font-semibold text-white text-center"
                style={{ background: 'var(--primary)' }}
              >
                Detalle Procedimientos
              </div>
              <div className="p-4 space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Procedimiento
                  </label>
                  <select
                    value={procName}
                    onChange={e => setProcName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    {MEDICAL_PROCEDURES_CATALOG.map(item => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                    <option value="__OTRO__">Otro procedimiento (escribir)</option>
                  </select>
                  {procName === '__OTRO__' && (
                    <input
                      type="text"
                      value={procCustomName}
                      onChange={e => setProcCustomName(e.target.value)}
                      placeholder="Nombre del procedimiento..."
                      className="mt-2 w-full px-3 py-2 rounded-lg border text-xs"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                      Diagnóstico (CIE-10)
                    </label>
                    <button
                      type="button"
                      onClick={() => setCie10Target('PROCEDIMIENTO')}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold text-white cursor-pointer"
                      style={{ background: '#2563eb' }}
                    >
                      Ver CIE10
                    </button>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={procCieCode ? `${procCieCode} - ${procCieDesc}` : ''}
                    placeholder="Selecciona con Ver CIE10..."
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Descripción del procedimiento
                  </label>
                  <textarea
                    rows={5}
                    value={procDesc}
                    onChange={e => setProcDesc(e.target.value)}
                    placeholder="Describe técnica, insumos utilizados, tolerancia del paciente e indicaciones..."
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleSaveProcedure}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ background: '#2563eb' }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 6: RECETAS ═══ */}
        {activeTab === 'recetas' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 text-xs font-semibold text-white text-center"
              style={{ background: 'var(--primary)' }}
            >
              Receta Médica
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Ciudad
                  </label>
                  <input
                    type="text"
                    value={rxCiudad}
                    onChange={e => setRxCiudad(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Próxima cita
                  </label>
                  <input
                    type="date"
                    value={rxProximaCita}
                    onChange={e => setRxProximaCita(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Alergias farmacológicas
                  </label>
                  <input
                    type="text"
                    value={rxAlergias}
                    onChange={e => setRxAlergias(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Signos de alarma
                  </label>
                  <input
                    type="text"
                    value={rxSignosAlarma}
                    onChange={e => setRxSignosAlarma(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              {/* Diagnóstico */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                    Diagnóstico (CIE-10)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCie10Target('RECETA')}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold text-white cursor-pointer"
                    style={{ background: '#2563eb' }}
                  >
                    Ver CIE10
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={rxCieCode ? `${rxCieCode} - ${rxCieDesc}` : ''}
                  placeholder="Selecciona con Ver CIE10..."
                  className="w-full px-3 py-2 rounded-lg border text-xs"
                  style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              {/* Medicamento Picker */}
              <div className="rounded-lg border p-4 space-y-3" style={{ borderColor: 'var(--border)', background: 'var(--background)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                    Medicamentos
                  </span>
                  <button
                    type="button"
                    onClick={() => setMedPickerOpen(true)}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ background: '#2563eb' }}
                  >
                    <Search className="w-3.5 h-3.5" />
                    Ver medicamentos
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10.5px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                      Genérico
                    </label>
                    <input
                      type="text"
                      value={rxMedGeneric}
                      onChange={e => setRxMedGeneric(e.target.value)}
                      placeholder="Ej. Paracetamol"
                      className="w-full px-2.5 py-1.5 rounded-md border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                      Comercial
                    </label>
                    <input
                      type="text"
                      value={rxMedCommercial}
                      onChange={e => setRxMedCommercial(e.target.value)}
                      placeholder="Ej. Umbral"
                      className="w-full px-2.5 py-1.5 rounded-md border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                      Concentración
                    </label>
                    <input
                      type="text"
                      value={rxMedConc}
                      onChange={e => setRxMedConc(e.target.value)}
                      placeholder="Ej. 500 mg"
                      className="w-full px-2.5 py-1.5 rounded-md border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                      Vía administración
                    </label>
                    <input
                      type="text"
                      value={rxMedVia}
                      onChange={e => setRxMedVia(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-md border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                      Presentación
                    </label>
                    <input
                      type="text"
                      value={rxMedPres}
                      onChange={e => setRxMedPres(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-md border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                      Cantidad
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={rxMedQty}
                      onChange={e => setRxMedQty(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-md border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={rxMedIndications}
                    onChange={e => setRxMedIndications(e.target.value)}
                    placeholder="Indicaciones (ej. Tomar 1 tableta cada 8 horas por 5 días después de las comidas)"
                    className="flex-1 px-2.5 py-1.5 rounded-md border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddMedicationToRx}
                    className="px-4 py-1.5 rounded-md text-xs font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                    style={{ background: '#16a34a' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir
                  </button>
                </div>
              </div>

              {/* Added Medications Table */}
              {rxItems.length > 0 && (
                <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr
                        className="border-b text-[10.5px] font-semibold uppercase"
                        style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                      >
                        <th className="py-2 px-3">Medicamento</th>
                        <th className="py-2 px-3">Conc. / Vía</th>
                        <th className="py-2 px-3">Cant.</th>
                        <th className="py-2 px-3">Indicaciones</th>
                        <th className="py-2 px-2 w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {rxItems.map((m, idx) => (
                        <tr key={idx} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                          <td className="py-2 px-3 font-medium">{m.medicamento}</td>
                          <td className="py-2 px-3">
                            {m.concentracion} · {m.via}
                          </td>
                          <td className="py-2 px-3">
                            {m.cantidad} {m.formaFarmaceutica}
                          </td>
                          <td className="py-2 px-3">{m.indicaciones}</td>
                          <td className="py-2 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => setRxItems(prev => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-red-600 cursor-pointer"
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

              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Recomendaciones no farmacológicas
                </label>
                <textarea
                  rows={2}
                  value={rxNonPharm}
                  onChange={e => setRxNonPharm(e.target.value)}
                  placeholder="Reposo relativo, hidratación, pausas activas, dieta..."
                  className="w-full px-3 py-2 rounded-lg border text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSavePrescription}
                  className="px-5 py-2 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: '#2563eb' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Guardar e imprimir receta
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 7: FICHA OCUPACIONAL (FEMO) ═══ */}
        {activeTab === 'femo' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white"
              style={{ background: 'var(--primary)' }}
            >
              <span className="text-xs font-semibold">Ficha de Evaluación Médica Ocupacional (FEMO MSP)</span>
              <div className="flex flex-wrap gap-1.5">
                {(['INGRESO', 'PERIODICO', 'REINTEGRO', 'RETIRO'] as EvaluationType[]).map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setFemoModalState({
                        evalType: t,
                        linkedOrder: patientOrders.find(o => o.status === 'LISTO_PARA_MEDICO'),
                      })
                    }
                    className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px] font-medium cursor-pointer"
                  >
                    + {EVALUATION_TYPE_META[t].short}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px] font-semibold uppercase"
                    style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                  >
                    <th className="py-2.5 px-4">Folio / Fecha</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3">Aptitud</th>
                    <th className="py-2.5 px-3">Médico</th>
                    <th className="py-2.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {patientEvaluations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                        Sin fichas FEMO registradas. Usa los botones superiores para iniciar una evaluación.
                      </td>
                    </tr>
                  ) : (
                    patientEvaluations.map(ev => {
                      const apt = APTITUDE_META[ev.aptitud]
                      return (
                        <tr key={ev.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                          <td className="py-2.5 px-4">
                            <p className="font-mono font-semibold">{ev.folio}</p>
                            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                              {formatDateDdMmYyyy(ev.evaluationDate)}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 font-medium">
                            {EVALUATION_TYPE_META[ev.evaluationType].label}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className="px-2 py-0.5 rounded text-[10.5px] font-semibold"
                              style={{ background: apt.bg, color: apt.color }}
                            >
                              {apt.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">{ev.medicoNombre}</td>
                          <td className="py-2.5 px-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                setFemoModalState({ evalType: ev.evaluationType, existingFemo: ev })
                              }
                              className="text-xs font-medium hover:underline cursor-pointer"
                              style={{ color: 'var(--primary)' }}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintingFemo(ev)}
                              className="text-xs font-medium hover:underline cursor-pointer"
                            >
                              Imprimir
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ═══ TAB 8: CERTIFICADOS ═══ */}
        {activeTab === 'certificados' && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-2.5 text-xs font-semibold text-white text-center"
              style={{ background: 'var(--primary)' }}
            >
              Certificados Emitidos
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px] font-semibold uppercase"
                    style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                  >
                    <th className="py-2.5 px-4">Folio / Fecha</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3">Aptitud</th>
                    <th className="py-2.5 px-4 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {patientCertificates.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                        No hay certificados emitidos para este paciente.
                      </td>
                    </tr>
                  ) : (
                    patientCertificates.map(cert => {
                      const apt = APTITUDE_META[cert.aptitud]
                      return (
                        <tr key={cert.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                          <td className="py-2.5 px-4">
                            <p className="font-mono font-semibold">{cert.folio}</p>
                            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                              {formatDateDdMmYyyy(cert.issueDate)}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">{cert.certificateKind ?? 'APTITUD'}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className="px-2 py-0.5 rounded text-[10.5px] font-semibold"
                              style={{ background: apt.bg, color: apt.color }}
                            >
                              {apt.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setActiveCertificate(cert)}
                              className="px-3 py-1 rounded-md text-xs font-medium text-white cursor-pointer"
                              style={{ background: 'var(--primary)' }}
                            >
                              Ver / Imprimir
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ═══ MODALS ═══ */}
      <Cie10PickerModal
        open={cie10Target !== null}
        onClose={() => setCie10Target(null)}
        onSelect={entry => {
          if (cie10Target === 'CONSULTA') {
            setConsultDiagnosticos(prev =>
              prev.some(d => d.code === entry.code)
                ? prev
                : [
                    ...prev,
                    {
                      code: entry.code,
                      description: entry.description,
                      type: 'DEFINITIVO',
                      relatedToWork: false,
                    },
                  ],
            )
          } else if (cie10Target === 'PROCEDIMIENTO') {
            setProcCieCode(entry.code)
            setProcCieDesc(entry.description)
          } else if (cie10Target === 'RECETA') {
            setRxCieCode(entry.code)
            setRxCieDesc(entry.description)
          }
        }}
      />

      <MedicationPickerModal
        open={medPickerOpen}
        onClose={() => setMedPickerOpen(false)}
        onSelect={handleSelectMedication}
      />

      {/* Validation Alert Modal */}
      {validationAlert && (
        <div className="fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4">
          <div
            className="w-full max-w-sm rounded-xl border p-6 text-center space-y-4 shadow-2xl"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <p className="text-sm font-semibold">{validationAlert}</p>
            <button
              type="button"
              onClick={() => setValidationAlert(null)}
              className="px-6 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ background: '#2563eb' }}
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Finalizar Consulta Confirmation Modal */}
      {finishModalOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4">
          <div
            className="w-full max-w-md rounded-xl border p-6 text-center space-y-4 shadow-2xl"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <h3 className="text-base font-bold">¿Desea terminar la consulta?</h3>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              Una vez finalizada, el turno pasará a estado <strong>COMPLETO</strong> en la lista del día.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleConfirmFinishConsultation}
                className="px-5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ background: '#2563eb' }}
              >
                Sí, finalizar
              </button>
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                className="px-5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ background: '#dc2626' }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Patient Information Modal */}
      {infoModalOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4">
          <div
            className="w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-sm font-semibold">Información del Paciente</h3>
              <button type="button" onClick={() => setInfoModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p style={{ color: 'var(--muted-foreground)' }}>Nombres completos</p>
                <p className="font-semibold">{fullName}</p>
              </div>
              <div>
                <p style={{ color: 'var(--muted-foreground)' }}>Cédula / HC</p>
                <p className="font-semibold">{collaborator.cedula} · HC{collaborator.cedula}</p>
              </div>
              <div>
                <p style={{ color: 'var(--muted-foreground)' }}>Empresa</p>
                <p className="font-semibold">{getCompanyDisplayName(company)}</p>
              </div>
              <div>
                <p style={{ color: 'var(--muted-foreground)' }}>Puesto / Área</p>
                <p className="font-semibold">{collaborator.puestoTrabajo} · {collaborator.area}</p>
              </div>
              <div>
                <p style={{ color: 'var(--muted-foreground)' }}>Teléfono / Correo</p>
                <p className="font-semibold">{collaborator.telefono || '—'} · {collaborator.email || '—'}</p>
              </div>
              <div>
                <p style={{ color: 'var(--muted-foreground)' }}>Tipo de sangre</p>
                <p className="font-semibold">{collaborator.tipoSangre || '—'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Vitals Modal */}
      {quickVitalsOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4">
          <div
            className="w-full max-w-xl rounded-xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-sm font-semibold">Registrar Signos Vitales</h3>
              <button type="button" onClick={() => setQuickVitalsOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>TA (mmHg)</label>
                <input
                  type="text"
                  value={quickVitalsDraft.presionArterial}
                  onChange={e => setQuickVitalsDraft(p => ({ ...p, presionArterial: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>FC (lpm)</label>
                <input
                  type="number"
                  value={quickVitalsDraft.frecuenciaCardiaca}
                  onChange={e => setQuickVitalsDraft(p => ({ ...p, frecuenciaCardiaca: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>FR (rpm)</label>
                <input
                  type="number"
                  value={quickVitalsDraft.frecuenciaRespiratoria}
                  onChange={e => setQuickVitalsDraft(p => ({ ...p, frecuenciaRespiratoria: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>SpO2 (%)</label>
                <input
                  type="number"
                  value={quickVitalsDraft.saturacionO2}
                  onChange={e => setQuickVitalsDraft(p => ({ ...p, saturacionO2: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>Temp. (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  value={quickVitalsDraft.temperatura}
                  onChange={e => setQuickVitalsDraft(p => ({ ...p, temperatura: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>Peso (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={quickVitalsDraft.pesoKg}
                  onChange={e => {
                    const pesoKg = Number(e.target.value)
                    setQuickVitalsDraft(p => ({ ...p, pesoKg, imc: calculateImc(pesoKg, p.tallaCm) }))
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>Talla (cm)</label>
                <input
                  type="number"
                  value={quickVitalsDraft.tallaCm}
                  onChange={e => {
                    const tallaCm = Number(e.target.value)
                    setQuickVitalsDraft(p => ({ ...p, tallaCm, imc: calculateImc(p.pesoKg, tallaCm) }))
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--muted-foreground)' }}>IMC</label>
                <input
                  type="text"
                  readOnly
                  value={quickVitalsDraft.imc}
                  className="w-full px-2.5 py-1.5 rounded-md border font-semibold"
                  style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setQuickVitalsOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border text-xs cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveQuickVitals}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Existing Clinical Modals */}
      {vaccineModalOpen && (
        <VaccinationModal
          collaborator={collaborator}
          company={company}
          currentUser={currentUser}
          evaluations={patientEvaluations}
          accidentsCount={(db.workAccidents ?? []).filter(a => a.collaboratorId === collaborator.id).length}
          vaccinesCount={patientVaccines.length}
          consultationsCount={patientConsultations.length}
          onClose={() => setVaccineModalOpen(false)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
        />
      )}

      {femoModalState && (
        <FemoFormModal
          collaborator={collaborator}
          company={company}
          currentUser={currentUser}
          initialEvaluationType={femoModalState.evalType}
          linkedOrder={femoModalState.linkedOrder}
          existingFemo={femoModalState.existingFemo}
          onClose={() => setFemoModalState(null)}
          onCertificateEmitted={cert => {
            setFemoModalState(null)
            setActiveCertificate(cert)
          }}
        />
      )}

      {printingFemo && (
        <FemoPrintModal
          evaluation={printingFemo}
          collaborator={collaborator}
          company={company}
          linkedCertificate={patientCertificates.find(c => c.femoId === printingFemo.id)}
          onOpenCertificate={cert => {
            setPrintingFemo(null)
            setActiveCertificate(cert)
          }}
          onClose={() => setPrintingFemo(null)}
        />
      )}

      {activeCertificate && (
        <CertificateModal
          certificate={activeCertificate}
          onClose={() => setActiveCertificate(null)}
        />
      )}

      {activePrescription && (
        <PrescriptionModal
          consultation={activePrescription}
          collaborator={collaborator}
          company={company}
          onClose={() => setActivePrescription(null)}
        />
      )}
    </div>
  )
}
