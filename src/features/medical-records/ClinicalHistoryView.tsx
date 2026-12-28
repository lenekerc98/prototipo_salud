import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileDown,
  FlaskConical,
  FolderPlus,
  LayoutGrid,
  List,
  LogOut,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Syringe,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  EVALUATION_TYPE_META,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
} from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  Collaborator,
  EvaluationType,
  ExamOrder,
  ExternalConsultationRecord,
  FemoEvaluation,
  UserAccount,
  VaccinationRecord,
  WorkAccidentRecord,
} from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { loadSignatureConfig } from '@/features/signatures/DoctorSignatureBox'
import {
  DayOneAntecedentsBanner,
  ExternalConsultationModal,
  VaccinationModal,
  WorkAccidentModal,
} from '@/features/medical-records/components/ClinicalHistoryRecordsModals'
import {
  ClinicalRecordPrintModal,
  type PrintableClinicalRecord,
} from '@/features/medical-records/components/ClinicalRecordPrintModal'
import { FemoFormModal } from '@/features/medical-records/components/FemoFormModal'
import { FemoPrintModal } from '@/features/medical-records/components/FemoPrintModal'
import { InformedConsentModal } from '@/features/medical-records/components/InformedConsentModal'
import { PrescriptionModal } from '@/features/medical-records/components/PrescriptionModal'
import {
  generateOfficialCertHcu081Pdf,
  generateOfficialFemo123Pdf,
  generateOfficialHcu002Pdf,
  generateOfficialHcu083Pdf,
  generateOfficialLopdpAuthPdf,
} from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { triggerPdfDownload } from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/app/providers/AppContext'

type OptionWindowId =
  | 'INGRESO'
  | 'PERIODICO'
  | 'REINTEGRO'
  | 'RETIRO'
  | 'ACCIDENTES'
  | 'VACUNACIONES'
  | 'CONSULTA_EXTERNA'

const OPENED_HISTORIES_STORAGE_KEY = 'salud123.openedHistories.v1'

function loadOpenedHistoryIds(): string[] {
  try {
    const raw = localStorage.getItem(OPENED_HISTORIES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
}

export function ClinicalHistoryView({ currentUser, initialCompanyId }: Props) {
  const { db, notify } = useApp()

  // Selected collaborator (null = clean main Historial Clínico screen; non-null = clean full-width employee hub)
  const [selectedColId, setSelectedColId] = useState<string | null>(null)
  // Filter for the unified "Atenciones y Fichas Realizadas" list inside an employee's Historial Clínico
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'ALL' | OptionWindowId>('ALL')

  // Employees whose clinical history was explicitly created via "+ Nuevo Historial Clínico"
  const [openedHistoryIds, setOpenedHistoryIds] = useState<string[]>(() => loadOpenedHistoryIds())

  // Main screen filters & view mode (Grid / List)
  const [historyScope, setHistoryScope] = useState<'CON_HISTORIAL' | 'TODOS'>('CON_HISTORIAL')
  const [directoryGroup, setDirectoryGroup] = useState<'ACTIVOS' | 'RETIRADOS'>('ACTIVOS')
  const [search, setSearch] = useState('')
  const [directoryViewMode, setDirectoryViewMode] = useState<'GRID' | 'LIST'>(() => {
    try {
      const saved = localStorage.getItem('salud123.clinicalViewMode.v1')
      return saved === 'LIST' ? 'LIST' : 'GRID'
    } catch {
      return 'GRID'
    }
  })
  const [attentionsViewMode, setAttentionsViewMode] = useState<'LIST' | 'GRID'>('LIST')

  function updateDirectoryViewMode(mode: 'GRID' | 'LIST') {
    setDirectoryViewMode(mode)
    try {
      localStorage.setItem('salud123.clinicalViewMode.v1', mode)
    } catch {
      // ignore
    }
  }

  // "+ Nuevo Historial Clínico" Modal state
  const [newHistoryModalOpen, setNewHistoryModalOpen] = useState(false)
  const [pickerGroup, setPickerGroup] = useState<'ACTIVOS' | 'RETIRADOS'>('ACTIVOS')
  const [pickerSearch, setPickerSearch] = useState('')
  const [pickerSelectedColId, setPickerSelectedColId] = useState<string>('')
  const [pickerStartMode, setPickerStartMode] = useState<'HUB' | OptionWindowId>('HUB')

  // Form & Print Modals
  const [femoModalState, setFemoModalState] = useState<{
    collaboratorId: string
    evalType: EvaluationType
    linkedOrder?: ExamOrder
    existingFemo?: FemoEvaluation
  } | null>(null)
  const [accidentModalOpen, setAccidentModalOpen] = useState(false)
  const [editingAccident, setEditingAccident] = useState<WorkAccidentRecord | null>(null)
  const [medicalAttentionPickerOpen, setMedicalAttentionPickerOpen] = useState(false)
  const [vaccineModalOpen, setVaccineModalOpen] = useState(false)
  const [editingVaccine, setEditingVaccine] = useState<VaccinationRecord | null>(null)
  const [consultationModalOpen, setConsultationModalOpen] = useState(false)
  const [editingConsultation, setEditingConsultation] = useState<ExternalConsultationRecord | null>(
    null,
  )
  const [consultationInitialMode, setConsultationInitialMode] = useState<
    'CONSULTA_GENERAL' | 'ESPECIALIDAD'
  >('CONSULTA_GENERAL')
  const [activeCertificate, setActiveCertificate] = useState<AptitudeCertificate | null>(null)
  const [printingFemo, setPrintingFemo] = useState<FemoEvaluation | null>(null)
  const [printingRecord, setPrintingRecord] = useState<PrintableClinicalRecord | null>(null)
  const [activePrescription, setActivePrescription] = useState<ExternalConsultationRecord | null>(
    null,
  )
  const [consentModalOpen, setConsentModalOpen] = useState(false)
  const [downloadingMspCode, setDownloadingMspCode] = useState<string | null>(null)

  // Reset selected collaborator if active company changes and the employee belongs to another company
  useEffect(() => {
    if (selectedColId && initialCompanyId) {
      const col = db.collaborators.find(c => c.id === selectedColId)
      if (col && col.companyId !== initialCompanyId) {
        setSelectedColId(null)
        setHistoryTypeFilter('ALL')
      }
    }
  }, [initialCompanyId, selectedColId, db.collaborators])

  function markHistoryOpened(colId: string) {
    setOpenedHistoryIds(prev => {
      if (prev.includes(colId)) return prev
      const next = [...prev, colId]
      try {
        localStorage.setItem(OPENED_HISTORIES_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore storage quota errors
      }
      return next
    })
  }

  // Record counts per collaborator
  const recordsSummaryByCol = useMemo(() => {
    const map = new Map<
      string,
      {
        femo: number
        accidents: number
        vaccines: number
        consultations: number
        total: number
        lastDate?: string
      }
    >()
    const bump = (colId: string, field: 'femo' | 'accidents' | 'vaccines' | 'consultations', date?: string) => {
      const cur = map.get(colId) ?? {
        femo: 0,
        accidents: 0,
        vaccines: 0,
        consultations: 0,
        total: 0,
      }
      cur[field] += 1
      cur.total += 1
      if (date && (!cur.lastDate || date > cur.lastDate)) cur.lastDate = date
      map.set(colId, cur)
    }

    for (const e of db.evaluations) bump(e.collaboratorId, 'femo', e.evaluationDate)
    for (const a of db.workAccidents ?? []) bump(a.collaboratorId, 'accidents', a.eventDate)
    for (const v of db.vaccinations ?? []) bump(v.collaboratorId, 'vaccines', v.date)
    for (const c of db.externalConsultations ?? []) bump(c.collaboratorId, 'consultations', c.date)
    return map
  }, [db.evaluations, db.workAccidents, db.vaccinations, db.externalConsultations])

  const allowedCompanyIdSet = useMemo(
    () => new Set(getAllowedCompaniesForUser(currentUser, db.companies).map(c => c.id)),
    [currentUser, db.companies],
  )

  const companyCollaborators = useMemo(
    () =>
      db.collaborators.filter(
        c =>
          allowedCompanyIdSet.has(c.companyId) &&
          (initialCompanyId ? c.companyId === initialCompanyId : true),
      ),
    [db.collaborators, initialCompanyId, allowedCompanyIdSet],
  )

  const collaboratorsInGroup = useMemo(
    () =>
      companyCollaborators.filter(c =>
        directoryGroup === 'RETIRADOS'
          ? c.estadoLaboral === 'RETIRADO'
          : c.estadoLaboral !== 'RETIRADO',
      ),
    [companyCollaborators, directoryGroup],
  )

  const withHistoryCount = useMemo(
    () =>
      collaboratorsInGroup.filter(c => {
        const sum = recordsSummaryByCol.get(c.id)
        return (sum && sum.total > 0) || openedHistoryIds.includes(c.id)
      }).length,
    [collaboratorsInGroup, recordsSummaryByCol, openedHistoryIds],
  )

  const directoryCollaborators = useMemo(() => {
    return collaboratorsInGroup
      .filter(c => {
        if (historyScope === 'TODOS') return true
        const sum = recordsSummaryByCol.get(c.id)
        return (sum && sum.total > 0) || openedHistoryIds.includes(c.id)
      })
      .filter(c => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        return (
          `${c.nombres} ${c.apellidos}`.toLowerCase().includes(q) ||
          c.cedula.includes(q) ||
          c.puestoTrabajo.toLowerCase().includes(q)
        )
      })
  }, [collaboratorsInGroup, historyScope, recordsSummaryByCol, openedHistoryIds, search])

  const pickerCollaborators = useMemo(() => {
    return companyCollaborators
      .filter(c =>
        pickerGroup === 'RETIRADOS'
          ? c.estadoLaboral === 'RETIRADO'
          : c.estadoLaboral !== 'RETIRADO',
      )
      .filter(c => {
        const q = pickerSearch.toLowerCase().trim()
        if (!q) return true
        return (
          `${c.nombres} ${c.apellidos}`.toLowerCase().includes(q) ||
          c.cedula.includes(q) ||
          c.puestoTrabajo.toLowerCase().includes(q) ||
          c.area.toLowerCase().includes(q)
        )
      })
  }, [companyCollaborators, pickerGroup, pickerSearch])

  // Helper: recomienda automáticamente la ficha inicial según historial del colaborador
  function getRecommendedStartMode(col: Collaborator): {
    mode: 'INGRESO' | 'PERIODICO' | 'RETIRO'
    reason: string
  } {
    if (col.estadoLaboral === 'RETIRADO') {
      return { mode: 'RETIRO', reason: 'Sugerido: colaborador retirado' }
    }
    const hasPendingPeriodicOrder = db.examOrders.some(
      o =>
        o.collaboratorId === col.id &&
        o.evaluationType === 'PERIODICO' &&
        o.status !== 'EVALUADO_CON_CERTIFICADO',
    )
    const hasIngresoEval = db.evaluations.some(
      e => e.collaboratorId === col.id && e.evaluationType === 'INGRESO',
    )
    const sum = recordsSummaryByCol.get(col.id)
    const hasNoHistory = !sum || sum.total === 0

    if (hasPendingPeriodicOrder) {
      return { mode: 'PERIODICO', reason: 'Sugerido: tiene exámenes periódicos programados' }
    }
    if (hasNoHistory || !hasIngresoEval) {
      return {
        mode: 'INGRESO',
        reason: hasNoHistory
          ? 'Sugerido: sin historial aún (nuevo colaborador)'
          : 'Sugerido: aún no registra ficha de Ingreso',
      }
    }
    return { mode: 'PERIODICO', reason: 'Sugerido: ya tiene Ingreso registrado' }
  }

  function handleSelectPickerCol(col: Collaborator) {
    setPickerSelectedColId(col.id)
    const rec = getRecommendedStartMode(col)
    setPickerStartMode(rec.mode)
  }

  function openNewHistoryModal() {
    setPickerGroup(directoryGroup)
    setPickerSearch('')
    setPickerSelectedColId('')
    setPickerStartMode('INGRESO')
    setNewHistoryModalOpen(true)
  }

  function handleConfirmNewHistory() {
    if (!pickerSelectedColId) return
    const col = db.collaborators.find(c => c.id === pickerSelectedColId)
    if (!col) return

    markHistoryOpened(col.id)
    setSelectedColId(col.id)
    setHistoryTypeFilter('ALL')
    setNewHistoryModalOpen(false)

    if (pickerStartMode !== 'HUB') {
      if (
        pickerStartMode === 'INGRESO' ||
        pickerStartMode === 'PERIODICO' ||
        pickerStartMode === 'REINTEGRO' ||
        pickerStartMode === 'RETIRO'
      ) {
        const matchingOrder = db.examOrders.find(
          o =>
            o.collaboratorId === col.id &&
            o.evaluationType === pickerStartMode &&
            o.status !== 'EVALUADO_CON_CERTIFICADO',
        )
        setFemoModalState({
          collaboratorId: col.id,
          evalType: pickerStartMode,
          linkedOrder: matchingOrder,
        })
      } else if (pickerStartMode === 'ACCIDENTES') {
        setAccidentModalOpen(true)
      } else if (pickerStartMode === 'VACUNACIONES') {
        setVaccineModalOpen(true)
      } else if (pickerStartMode === 'CONSULTA_EXTERNA') {
        setConsultationModalOpen(true)
      }
    }

    notify(
      'success',
      'Historial Clínico habilitado',
      `Expediente HC N.° ${col.cedula} · ${col.nombres} ${col.apellidos}.`,
    )
  }

  const selectedCol = selectedColId
    ? db.collaborators.find(c => c.id === selectedColId) ?? null
    : null
  const selectedComp = selectedCol
    ? db.companies.find(c => c.id === selectedCol.companyId) ?? null
    : null

  const colEvaluations = useMemo(() => {
    if (!selectedCol) return []
    return db.evaluations
      .filter(e => e.collaboratorId === selectedCol.id)
      .sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate))
  }, [db.evaluations, selectedCol])

  const colOrders = useMemo(() => {
    if (!selectedCol) return []
    return db.examOrders.filter(o => o.collaboratorId === selectedCol.id)
  }, [db.examOrders, selectedCol])

  const colAccidents = useMemo(() => {
    if (!selectedCol) return []
    return (db.workAccidents ?? []).filter(a => a.collaboratorId === selectedCol.id)
  }, [db.workAccidents, selectedCol])

  const colVaccinations = useMemo(() => {
    if (!selectedCol) return []
    return (db.vaccinations ?? []).filter(v => v.collaboratorId === selectedCol.id)
  }, [db.vaccinations, selectedCol])

  const colConsultations = useMemo(() => {
    if (!selectedCol) return []
    return (db.externalConsultations ?? []).filter(c => c.collaboratorId === selectedCol.id)
  }, [db.externalConsultations, selectedCol])

  const femoModalCol = femoModalState
    ? db.collaborators.find(c => c.id === femoModalState.collaboratorId)
    : null
  const femoModalComp = femoModalCol
    ? db.companies.find(c => c.id === femoModalCol.companyId)
    : null

  const activeCompanyObj = initialCompanyId
    ? db.companies.find(c => c.id === initialCompanyId)
    : undefined

  /* ═══════════════════════════════════════════════════════════════════════════
     VIEW 1: CLEAN HISTORIAL CLÍNICO HOME (+ Nuevo Historial Clínico)
     ═══════════════════════════════════════════════════════════════════════════ */
  if (!selectedCol || !selectedComp) {
    const pickerSelectedCol = pickerSelectedColId
      ? companyCollaborators.find(c => c.id === pickerSelectedColId)
      : undefined

    const startModes: { id: 'HUB' | OptionWindowId; label: string; desc: string }[] = [
      {
        id: 'HUB',
        label: 'Abrir pantalla con todas las opciones',
        desc: 'Ver antecedentes del 1er día y elegir cualquiera de las 7 ventanas',
      },
      { id: 'INGRESO', label: '1. Ingreso', desc: 'Iniciar ficha pre-ocupacional + Aptitud' },
      { id: 'PERIODICO', label: '2. Periódico', desc: 'Control periódico (solo Historia Clínica)' },
      { id: 'REINTEGRO', label: '3. Reintegro', desc: 'Entrevista de reintegro + Aptitud' },
      { id: 'RETIRO', label: '4. Retiro', desc: 'Evaluación de salida + Certificado' },
      { id: 'ACCIDENTES', label: '5. Accidente Laboral', desc: 'Reporte de accidente + Aptitud' },
      { id: 'VACUNACIONES', label: '6. Atención · Vacunación', desc: 'Registro PAI + Aptitud' },
      {
        id: 'CONSULTA_EXTERNA',
        label: '6. Atención · Consulta Externa (HCU-002)',
        desc: 'Consulta general o especialidad + Receta',
      },
    ]

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl font-extrabold">Historial Clínico</h1>
              {activeCompanyObj && (
                <span
                  className="text-xs font-bold px-2.5 py-1 rounded-full border"
                  style={{
                    background: 'var(--primary-soft)',
                    borderColor: 'rgba(0, 82, 155, 0.25)',
                    color: 'var(--primary)',
                  }}
                >
                  {getCompanyDisplayName(activeCompanyObj)}
                </span>
              )}
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
              Crea un nuevo historial clínico para cualquier empleado de la nómina o abre un
              expediente existente.
            </p>
          </div>

          <button
            type="button"
            onClick={openNewHistoryModal}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-2 cursor-pointer shadow-xs self-start sm:self-auto"
            style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
          >
            <FolderPlus className="w-4 h-4" />
            + Nuevo Historial Clínico
          </button>
        </div>

        {/* Clean Filters Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryScope('CON_HISTORIAL')}
              className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background: historyScope === 'CON_HISTORIAL' ? 'var(--primary)' : 'var(--card)',
                color: historyScope === 'CON_HISTORIAL' ? '#fff' : 'var(--muted-foreground)',
                borderColor: historyScope === 'CON_HISTORIAL' ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Con Historial ({withHistoryCount})
            </button>
            <button
              type="button"
              onClick={() => setHistoryScope('TODOS')}
              className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background: historyScope === 'TODOS' ? 'var(--primary)' : 'var(--card)',
                color: historyScope === 'TODOS' ? '#fff' : 'var(--muted-foreground)',
                borderColor: historyScope === 'TODOS' ? 'var(--primary)' : 'var(--border)',
              }}
            >
              Todos en Nómina ({collaboratorsInGroup.length})
            </button>

            <span className="h-5 w-px mx-1 hidden sm:inline-block" style={{ background: 'var(--border)' }} />

            <button
              type="button"
              onClick={() => setDirectoryGroup('ACTIVOS')}
              className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background: directoryGroup === 'ACTIVOS' ? 'var(--primary-soft)' : 'var(--card)',
                color: directoryGroup === 'ACTIVOS' ? 'var(--primary)' : 'var(--muted-foreground)',
                borderColor: directoryGroup === 'ACTIVOS' ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Personal Activo
            </button>
            <button
              type="button"
              onClick={() => setDirectoryGroup('RETIRADOS')}
              className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background:
                  directoryGroup === 'RETIRADOS' ? 'rgba(71, 85, 105, 0.14)' : 'var(--card)',
                color:
                  directoryGroup === 'RETIRADOS' ? 'var(--foreground)' : 'var(--muted-foreground)',
                borderColor: directoryGroup === 'RETIRADOS' ? '#475569' : 'var(--border)',
              }}
            >
              <UserMinus className="w-3.5 h-3.5" />
              Personal Retirado
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nombre, N.° HC (cédula) o cargo..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border text-xs outline-none"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>

            {/* View Mode Toggle: Grid / Lista */}
            <div
              className="inline-flex items-center rounded-xl border p-0.5 shrink-0"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              role="group"
              aria-label="Cambiar vista entre cuadrícula y lista"
            >
              <button
                type="button"
                onClick={() => updateDirectoryViewMode('GRID')}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  background: directoryViewMode === 'GRID' ? 'var(--primary)' : 'transparent',
                  color: directoryViewMode === 'GRID' ? '#ffffff' : 'var(--muted-foreground)',
                }}
                title="Vista en cuadrícula (Grid)"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => updateDirectoryViewMode('LIST')}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  background: directoryViewMode === 'LIST' ? 'var(--primary)' : 'transparent',
                  color: directoryViewMode === 'LIST' ? '#ffffff' : 'var(--muted-foreground)',
                }}
                title="Vista en lista (Tabla)"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Lista</span>
              </button>
            </div>
          </div>
        </div>

        {/* Employee Clinical Histories: Empty State, List Table, or Grid Cards */}
        {directoryCollaborators.length === 0 ? (
          <div
            className="rounded-2xl border p-10 text-center space-y-3"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
            }}
          >
            <Stethoscope className="w-9 h-9 mx-auto opacity-35" />
            <p className="text-sm font-bold">
              {historyScope === 'CON_HISTORIAL'
                ? 'Aún no hay historiales clínicos creados en este filtro'
                : 'No se encontraron empleados en esta empresa / filtro'}
            </p>
            <p
              className="text-xs max-w-md mx-auto"
              style={{ color: 'var(--muted-foreground)' }}
            >
              Haz clic en <strong>+ Nuevo Historial Clínico</strong> para seleccionar un empleado
              de la nómina e iniciar su expediente médico.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={openNewHistoryModal}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                <FolderPlus className="w-4 h-4" />
                + Nuevo Historial Clínico
              </button>
              {historyScope === 'CON_HISTORIAL' && collaboratorsInGroup.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistoryScope('TODOS')}
                  className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Ver todos en Nómina ({collaboratorsInGroup.length})
                </button>
              )}
            </div>
          </div>
        ) : directoryViewMode === 'LIST' ? (
          <div
            className="rounded-2xl border overflow-hidden shadow-2xs"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b text-[10px] uppercase tracking-wider font-bold"
                    style={{
                      background: 'var(--muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    <th className="py-3 px-4">N.° HC (Cédula)</th>
                    <th className="py-3 px-3">Colaborador</th>
                    <th className="py-3 px-3">Cargo y Área</th>
                    <th className="py-3 px-3">Fecha Ingreso</th>
                    <th className="py-3 px-3">Registros Clínicos</th>
                    <th className="py-3 px-3">Última Atención</th>
                    <th className="py-3 px-4 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {directoryCollaborators.map(col => {
                    const comp = db.companies.find(c => c.id === col.companyId)
                    const readyOrder = db.examOrders.find(
                      o => o.collaboratorId === col.id && o.status === 'LISTO_PARA_MEDICO',
                    )
                    const summary = recordsSummaryByCol.get(col.id) ?? {
                      femo: 0,
                      accidents: 0,
                      vaccines: 0,
                      consultations: 0,
                      total: 0,
                    }
                    return (
                      <tr
                        key={col.id}
                        onClick={() => {
                          markHistoryOpened(col.id)
                          setSelectedColId(col.id)
                          setHistoryTypeFilter('ALL')
                        }}
                        className="border-b last:border-b-0 hover:bg-sky-500/[0.04] transition-colors cursor-pointer"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <td className="py-3 px-4 mono font-extrabold" style={{ color: 'var(--primary)' }}>
                          HC N.° {col.cedula}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm">
                              {col.nombres} {col.apellidos}
                            </span>
                            {readyOrder && (
                              <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full badge-proceso">
                                Exámenes listos
                              </span>
                            )}
                          </div>
                          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                            {getCompanyDisplayName(comp)}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold">{col.puestoTrabajo}</p>
                          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                            {col.area}
                          </p>
                        </td>
                        <td className="py-3 px-3 mono text-[11px]">
                          {col.fechaIngresoEmpresa || '—'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className="mono text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                            >
                              {summary.femo} FEMO
                            </span>
                            {summary.accidents > 0 && (
                              <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-no-apto">
                                {summary.accidents} Acc.
                              </span>
                            )}
                            {summary.vaccines > 0 && (
                              <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                                {summary.vaccines} Vac.
                              </span>
                            )}
                            {summary.consultations > 0 && (
                              <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-proceso">
                                {summary.consultations} Cons.
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {summary.lastDate ?? 'Sin atenciones aún'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-white"
                            style={{ background: 'var(--primary)' }}
                          >
                            Abrir
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {directoryCollaborators.map(col => {
              const comp = db.companies.find(c => c.id === col.companyId)
              const readyOrder = db.examOrders.find(
                o => o.collaboratorId === col.id && o.status === 'LISTO_PARA_MEDICO',
              )
              const summary = recordsSummaryByCol.get(col.id) ?? {
                femo: 0,
                accidents: 0,
                vaccines: 0,
                consultations: 0,
                total: 0,
              }
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => {
                    markHistoryOpened(col.id)
                    setSelectedColId(col.id)
                    setHistoryTypeFilter('ALL')
                  }}
                  className="rounded-2xl border p-4 text-left flex flex-col justify-between gap-3 cursor-pointer hover:border-[#00529b] hover:shadow-sm transition-all"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm leading-snug">
                        {col.nombres} {col.apellidos}
                      </p>
                      {readyOrder && (
                        <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full badge-proceso shrink-0">
                          Exámenes listos
                        </span>
                      )}
                    </div>
                    <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      <strong style={{ color: 'var(--primary)' }}>HC N.° {col.cedula}</strong> ·
                      Ingreso: {col.fechaIngresoEmpresa || '—'}
                    </p>
                    <p className="text-[11px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                      {col.puestoTrabajo} · {getCompanyDisplayName(comp)}
                    </p>
                  </div>

                  <div
                    className="pt-2.5 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className="mono text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                      >
                        {summary.femo} FEMO
                      </span>
                      {summary.accidents > 0 && (
                        <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-no-apto">
                          {summary.accidents} Acc.
                        </span>
                      )}
                      {summary.vaccines > 0 && (
                        <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                          {summary.vaccines} Vac.
                        </span>
                      )}
                      {summary.consultations > 0 && (
                        <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-proceso">
                          {summary.consultations} Cons.
                        </span>
                      )}
                      {summary.total === 0 && (
                        <span
                          className="text-[10px] font-semibold"
                          style={{ color: 'var(--muted-foreground)' }}
                        >
                          Expediente abierto
                        </span>
                      )}
                    </div>
                    <span
                      className="text-[11px] font-bold flex items-center gap-0.5 shrink-0"
                      style={{ color: 'var(--primary)' }}
                    >
                      Abrir
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {/* ═══ MODAL: + NUEVO HISTORIAL CLÍNICO ═══ */}
        {newHistoryModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div
              className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <div
                className="px-5 py-4 border-b flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <div>
                  <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
                    <FolderPlus className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                    Nuevo Historial Clínico
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Selecciona el empleado de la nómina{' '}
                    {activeCompanyObj ? `(${getCompanyDisplayName(activeCompanyObj)})` : ''} para
                    crear o abrir su expediente clínico.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewHistoryModalOpen(false)}
                  className="p-1.5 rounded-lg cursor-pointer"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto">
                {/* Step 1: Pick Employee */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      className="text-xs font-extrabold uppercase tracking-wider"
                      style={{ color: 'var(--primary)' }}
                    >
                      1. Seleccionar Empleado de la Nómina
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPickerGroup('ACTIVOS')}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                        style={{
                          background: pickerGroup === 'ACTIVOS' ? 'var(--primary)' : 'var(--background)',
                          color: pickerGroup === 'ACTIVOS' ? '#fff' : 'var(--muted-foreground)',
                          borderColor: pickerGroup === 'ACTIVOS' ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        Activos
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerGroup('RETIRADOS')}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                        style={{
                          background: pickerGroup === 'RETIRADOS' ? '#475569' : 'var(--background)',
                          color: pickerGroup === 'RETIRADOS' ? '#fff' : 'var(--muted-foreground)',
                          borderColor: pickerGroup === 'RETIRADOS' ? '#475569' : 'var(--border)',
                        }}
                      >
                        Retirados
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search
                      className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--muted-foreground)' }}
                    />
                    <input
                      value={pickerSearch}
                      onChange={e => setPickerSearch(e.target.value)}
                      placeholder="Buscar empleado por nombre, N.° HC / cédula, cargo o área..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>

                  <div
                    className="rounded-xl border divide-y max-h-52 overflow-y-auto"
                    style={{ borderColor: 'var(--border)', background: 'var(--background)' }}
                  >
                    {pickerCollaborators.map(col => {
                      const sum = recordsSummaryByCol.get(col.id)
                      const selected = pickerSelectedColId === col.id
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => handleSelectPickerCol(col)}
                          className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                          style={{
                            background: selected ? 'var(--primary-soft)' : 'transparent',
                            borderColor: 'var(--border)',
                          }}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {col.nombres} {col.apellidos}
                            </p>
                            <p
                              className="mono text-[10.5px] truncate"
                              style={{ color: 'var(--muted-foreground)' }}
                            >
                              <strong style={{ color: 'var(--primary)' }}>HC N.° {col.cedula}</strong>{' '}
                              · {col.puestoTrabajo} ({col.area}) · Ing:{' '}
                              {col.fechaIngresoEmpresa || '—'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {sum && sum.total > 0 ? (
                              <span className="mono text-[10px] font-bold px-2 py-0.5 rounded-full badge-pendiente">
                                {sum.total} reg.
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                                Sin historial aún
                              </span>
                            )}
                            {selected && (
                              <CheckCircle2
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--primary)' }}
                              />
                            )}
                          </div>
                        </button>
                      )
                    })}
                    {pickerCollaborators.length === 0 && (
                      <p
                        className="p-4 text-center text-xs"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        No hay empleados disponibles en este filtro. Agrega empleados primero en{' '}
                        <strong>Nómina</strong>.
                      </p>
                    )}
                  </div>
                </div>

                {/* Step 2: Optional initial action */}
                {pickerSelectedCol && (
                  <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <div
                      className="rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{
                        background: 'var(--primary-soft)',
                        borderColor: 'rgba(0, 82, 155, 0.25)',
                      }}
                    >
                      <span className="font-semibold" style={{ color: 'var(--foreground)' }}>
                        N.° de Historial Clínico (Cédula):
                      </span>
                      <span className="mono font-extrabold text-sm" style={{ color: 'var(--primary)' }}>
                        HC N.° {pickerSelectedCol.cedula}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        className="block text-xs font-extrabold uppercase tracking-wider"
                        style={{ color: 'var(--primary)' }}
                      >
                        2. ¿Con qué opción deseas iniciar para {pickerSelectedCol.nombres}?
                      </label>
                      {(() => {
                        const rec = getRecommendedStartMode(pickerSelectedCol)
                        return (
                          <span
                            className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border"
                            style={{
                              background: rec.mode === 'INGRESO' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(39, 62, 151, 0.10)',
                              color: rec.mode === 'INGRESO' ? '#047857' : '#273E97',
                              borderColor: rec.mode === 'INGRESO' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(39, 62, 151, 0.25)',
                            }}
                          >
                            {rec.reason}
                          </span>
                        )
                      })()}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {startModes.map(mode => {
                        const active = pickerStartMode === mode.id
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setPickerStartMode(mode.id)}
                            className="p-2.5 rounded-xl border text-left cursor-pointer transition-all"
                            style={{
                              background: active ? 'var(--primary-soft)' : 'var(--background)',
                              borderColor: active ? 'var(--primary)' : 'var(--border)',
                            }}
                          >
                            <p
                              className="text-xs font-bold"
                              style={{ color: active ? 'var(--primary)' : 'var(--foreground)' }}
                            >
                              {mode.label}
                            </p>
                            <p
                              className="text-[10.5px] leading-snug mt-0.5"
                              style={{ color: 'var(--muted-foreground)' }}
                            >
                              {mode.desc}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div
                className="px-5 py-3.5 border-t flex items-center justify-end gap-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setNewHistoryModalOpen(false)}
                  className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!pickerSelectedColId}
                  onClick={handleConfirmNewHistory}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  style={{ background: 'var(--primary)' }}
                >
                  <FolderPlus className="w-4 h-4" />
                  Crear / Abrir Historial Clínico
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     VIEW 2: CLEAN FULL-WIDTH EMPLOYEE CLINICAL HUB
     - Clicking any of the 7 cards opens its Ficha modal directly
     - Below the 7 cards: Unified chronological list of ALL atenciones/fichas realizadas
     ═══════════════════════════════════════════════════════════════════════════ */
  function handleOpenFichaModal(optionId: OptionWindowId) {
    if (!selectedCol) return
    if (
      optionId === 'INGRESO' ||
      optionId === 'PERIODICO' ||
      optionId === 'REINTEGRO' ||
      optionId === 'RETIRO'
    ) {
      const matchingOpenOrder = colOrders.find(
        o => o.evaluationType === optionId && o.status !== 'EVALUADO_CON_CERTIFICADO',
      )
      setFemoModalState({
        collaboratorId: selectedCol.id,
        evalType: optionId,
        linkedOrder: matchingOpenOrder,
      })
    } else if (optionId === 'ACCIDENTES') {
      setAccidentModalOpen(true)
    } else if (optionId === 'VACUNACIONES') {
      setVaccineModalOpen(true)
    } else if (optionId === 'CONSULTA_EXTERNA') {
      setConsultationModalOpen(true)
    }
  }

  const mainMspOptions = [
    {
      id: 'INGRESO' as const,
      title: '1. Ingreso',
      subtitle: 'Pre-ocupacional · Signos vitales → Ficha de Aptitud + Certificado',
      icon: UserPlus,
      accent: '#00529b',
      soft: 'rgba(0, 82, 155, 0.08)',
      count: colEvaluations.filter(e => e.evaluationType === 'INGRESO').length,
      hasReadyOrder: colOrders.some(
        o => o.evaluationType === 'INGRESO' && o.status === 'LISTO_PARA_MEDICO',
      ),
    },
    {
      id: 'PERIODICO' as const,
      title: '2. Periódico',
      subtitle: 'Vigilancia anual/semestral · Signos vitales → Historia Clínica (sin Certificado)',
      icon: Calendar,
      accent: '#7c3aed',
      soft: 'rgba(124, 58, 237, 0.08)',
      count: colEvaluations.filter(e => e.evaluationType === 'PERIODICO').length,
      hasReadyOrder: colOrders.some(
        o => o.evaluationType === 'PERIODICO' && o.status === 'LISTO_PARA_MEDICO',
      ),
    },
    {
      id: 'REINTEGRO' as const,
      title: '3. Reintegro',
      subtitle: 'Vacaciones / ausencia · Signos vitales + Entrevista → Ficha de Aptitud + Certificado',
      icon: RefreshCw,
      accent: '#d97706',
      soft: 'rgba(217, 119, 6, 0.10)',
      count: colEvaluations.filter(e => e.evaluationType === 'REINTEGRO').length,
      hasReadyOrder: selectedCol.estadoLaboral === 'REINTEGRO',
    },
    {
      id: 'RETIRO' as const,
      title: '4. Retiro',
      subtitle: 'Evaluación de salida · Signos vitales → Ficha de Aptitud + Certificado de Retiro',
      icon: LogOut,
      accent: '#475569',
      soft: 'rgba(71, 85, 105, 0.10)',
      count: colEvaluations.filter(e => e.evaluationType === 'RETIRO').length,
      hasReadyOrder: colOrders.some(
        o => o.evaluationType === 'RETIRO' && o.status === 'LISTO_PARA_MEDICO',
      ),
    },
  ]

  const extraClinicalOptions = [
    {
      id: 'ACCIDENTES' as const,
      title: '5. Accidentes Laborales',
      subtitle: 'Reporte de accidente IESS/SGRT (Res. C.D. 513) · Signos vitales → Ficha de Aptitud + Certificado',
      icon: ShieldAlert,
      accent: '#dc2626',
      soft: 'rgba(220, 38, 38, 0.08)',
      count: colAccidents.length,
    },
    {
      id: 'ATENCIONES_MEDICAS' as const,
      title: '6. Atenciones Médicas',
      subtitle: 'Vacunaciones (PAI), Consulta General o Atención por Especialidad (HCU-002) → Ficha de Aptitud + Certificado',
      icon: ClipboardList,
      accent: '#0d9488',
      soft: 'rgba(13, 148, 136, 0.09)',
      count: colVaccinations.length + colConsultations.length,
    },
  ]

  const openOrders = colOrders.filter(o => o.status !== 'EVALUADO_CON_CERTIFICADO')

  type UnifiedAttentionItem =
    | { kind: 'FEMO'; category: EvaluationType; date: string; id: string; data: FemoEvaluation }
    | {
      kind: 'ACCIDENTE'
      category: 'ACCIDENTES'
      date: string
      id: string
      data: (typeof colAccidents)[number]
    }
    | {
      kind: 'VACUNA'
      category: 'VACUNACIONES'
      date: string
      id: string
      data: (typeof colVaccinations)[number]
    }
    | {
      kind: 'CONSULTA'
      category: 'CONSULTA_EXTERNA'
      date: string
      id: string
      data: (typeof colConsultations)[number]
    }

  const allAttentionItems: UnifiedAttentionItem[] = [
    ...colEvaluations.map(ev => ({
      kind: 'FEMO' as const,
      category: ev.evaluationType,
      date: ev.evaluationDate,
      id: ev.id,
      data: ev,
    })),
    ...colAccidents.map(acc => ({
      kind: 'ACCIDENTE' as const,
      category: 'ACCIDENTES' as const,
      date: acc.eventDate,
      id: acc.id,
      data: acc,
    })),
    ...colVaccinations.map(vac => ({
      kind: 'VACUNA' as const,
      category: 'VACUNACIONES' as const,
      date: vac.date,
      id: vac.id,
      data: vac,
    })),
    ...colConsultations.map(cons => ({
      kind: 'CONSULTA' as const,
      category: 'CONSULTA_EXTERNA' as const,
      date: cons.date,
      id: cons.id,
      data: cons,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const filteredAttentionItems =
    historyTypeFilter === 'ALL'
      ? allAttentionItems
      : allAttentionItems.filter(item => item.category === historyTypeFilter)

  const categoryFilterPills: { id: 'ALL' | OptionWindowId; label: string; count: number }[] = [
    { id: 'ALL', label: 'Todas', count: allAttentionItems.length },
    {
      id: 'INGRESO',
      label: 'Ingreso',
      count: colEvaluations.filter(e => e.evaluationType === 'INGRESO').length,
    },
    {
      id: 'PERIODICO',
      label: 'Periódico',
      count: colEvaluations.filter(e => e.evaluationType === 'PERIODICO').length,
    },
    {
      id: 'REINTEGRO',
      label: 'Reintegro',
      count: colEvaluations.filter(e => e.evaluationType === 'REINTEGRO').length,
    },
    {
      id: 'RETIRO',
      label: 'Retiro',
      count: colEvaluations.filter(e => e.evaluationType === 'RETIRO').length,
    },
    { id: 'ACCIDENTES', label: 'Accidentes', count: colAccidents.length },
    { id: 'VACUNACIONES', label: 'Vacunaciones', count: colVaccinations.length },
    { id: 'CONSULTA_EXTERNA', label: 'Consulta Externa', count: colConsultations.length },
  ]

  const categoryBadgeMeta: Record<
    OptionWindowId,
    { label: string; color: string; bg: string }
  > = {
    INGRESO: { label: '1. Ingreso', color: '#00529b', bg: 'rgba(0, 82, 155, 0.10)' },
    PERIODICO: { label: '2. Periódico', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)' },
    REINTEGRO: { label: '3. Reintegro', color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)' },
    RETIRO: { label: '4. Retiro', color: '#475569', bg: 'rgba(71, 85, 105, 0.14)' },
    ACCIDENTES: { label: '5. Accidente Laboral', color: '#dc2626', bg: 'rgba(220, 38, 38, 0.10)' },
    VACUNACIONES: { label: 'Atención · Vacunación (PAI)', color: '#0d9488', bg: 'rgba(13, 148, 136, 0.11)' },
    CONSULTA_EXTERNA: {
      label: 'Atención · Consulta Externa (HCU-002)',
      color: '#4f46e5',
      bg: 'rgba(79, 70, 229, 0.10)',
    },
  }

  async function handleDownloadOfficialMspForm(
    code: 'HCU_123' | 'HCU_081' | 'HCU_002' | 'HCU_083' | 'LOPDP',
  ) {
    if (!selectedCol || !selectedComp) return
    setDownloadingMspCode(code)
    try {
      const cfg = loadSignatureConfig()
      const activeCreds = cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined
      const doctorManualSig = cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined
      const signedAtIso = formatEcuadorIsoTimestamp(new Date())
      const medico = {
        name: currentUser.name,
        specialty: currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
        mspRegistration: currentUser.mspRegistration ?? 'MSP-1024-88914',
      }
      const latestColCert = [...db.certificates]
        .filter(c => c.collaboratorId === selectedCol.id)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate))[0]

      let res: { bytes: Uint8Array; fileName: string; signed: boolean }
      if (code === 'HCU_123') {
        res = await generateOfficialFemo123Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          db,
          evaluation: colEvaluations[0],
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else if (code === 'HCU_081') {
        res = await generateOfficialCertHcu081Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          certificate: latestColCert,
          evaluation: colEvaluations[0],
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else if (code === 'HCU_002') {
        res = await generateOfficialHcu002Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          db,
          consultation: colConsultations[0],
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else if (code === 'HCU_083') {
        res = await generateOfficialHcu083Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          db,
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else {
        res = await generateOfficialLopdpAuthPdf({
          collaborator: selectedCol,
          company: selectedComp,
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      }
      triggerPdfDownload(res.bytes, res.fileName)
      notify(
        'success',
        res.signed
          ? 'Formato oficial MSP descargado y firmado (.p12)'
          : 'Formato oficial MSP descargado (PDF)',
        `${res.fileName} generado con datos actualizados de ${selectedCol.nombres} ${selectedCol.apellidos}.`,
      )
    } catch (err) {
      notify(
        'error',
        'Error al generar PDF oficial',
        err instanceof Error ? err.message : 'No se pudo generar el formulario MSP.',
      )
    } finally {
      setDownloadingMspCode(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Clean Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setSelectedColId(null)
            setHistoryTypeFilter('ALL')
          }}
          className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#00529b]"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
          Volver a Historial Clínico
        </button>

        <span className="mono text-[11px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
          {getCompanyDisplayName(selectedComp)} · RUC {selectedComp.ruc}
        </span>
      </div>

      {/* Clean Employee Header Card + Day-1 Antecedents */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl font-extrabold">
                {selectedCol.nombres} {selectedCol.apellidos}
              </h1>
              <span
                className="mono text-xs font-extrabold px-2.5 py-0.5 rounded-full border"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'rgba(0, 82, 155, 0.30)',
                  color: 'var(--primary)',
                }}
                title="El N.° de Historial Clínico corresponde al número de cédula"
              >
                HC N.° {selectedCol.cedula}
              </span>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${selectedCol.estadoLaboral === 'RETIRADO' ? 'badge-neutro' : 'badge-apto'
                  }`}
              >
                Ingreso: {selectedCol.fechaIngresoEmpresa || '—'}
                {selectedCol.fechaSalidaEmpresa
                  ? ` · Salida: ${selectedCol.fechaSalidaEmpresa}`
                  : ''}
              </span>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
              <strong>{selectedCol.puestoTrabajo}</strong> · {selectedCol.area} ·{' '}
              {calculateAge(selectedCol.fechaNacimiento)} años ·{' '}
              {selectedCol.sexo === 'M' ? 'Masculino' : 'Femenino'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setConsentModalOpen(true)}
            className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#00529b]"
            style={{
              background: selectedCol.consentScan ? 'rgba(16, 185, 129, 0.10)' : 'var(--background)',
              borderColor: selectedCol.consentScan ? '#10b981' : 'var(--border)',
              color: selectedCol.consentScan ? '#047857' : 'var(--primary)',
            }}
            title="Imprimir / firmar Consentimiento Informado (LOPDP / AM 00025-2025) y subir escaneo firmado"
          >
            <ShieldCheck className="w-4 h-4" />
            Consentimiento LOPDP{selectedCol.consentScan ? ' ✓' : ''}
          </button>
        </div>

        <DayOneAntecedentsBanner
          collaborator={selectedCol}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
        />

        {/* Quick-Export Bar: 5 Official MSP 2025/2026 PDFs with live auto-carryover */}
        <div
          className="rounded-xl border p-3 space-y-2"
          style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: 'var(--primary)' }}
            >
              <FileDown className="w-3.5 h-3.5" />
              Formatos Oficiales MSP 2025/2026 (PDF · arrastre automático de datos del colaborador)
            </p>
            <span className="text-[10px] font-semibold" style={{ color: 'var(--muted-foreground)' }}>
              Firma .p12 automática si está vinculada · Listo para imprimir y escanear
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: 'HCU_123',
                  label: 'FEMO (HCU-123/2025)',
                  title:
                    'Formulario Único de Evaluación Médica Ocupacional (2 hojas A4 + exámenes Bloque J)',
                },
                {
                  id: 'HCU_081',
                  label: 'Certificado (HCU-081/2025)',
                  title: 'Certificado de Evaluación Médica Ocupacional oficial MSP',
                },
                {
                  id: 'HCU_002',
                  label: 'Consulta Externa (HCU-002)',
                  title:
                    'Formulario SNS-MSP/HCU-form.002/2021 (2 hojas A4 + antecedentes arrastrados)',
                },
                {
                  id: 'HCU_083',
                  label: 'Vacunas (HCU-083)',
                  title: 'Registro acumulado de todas las vacunas aplicadas al colaborador',
                },
                {
                  id: 'LOPDP',
                  label: 'Autorización LOPDP (AM 00025)',
                  title: 'Autorización oficial de uso de datos y evaluación médica (2 hojas A4)',
                },
              ] as const
            ).map(btn => {
              const busy = downloadingMspCode === btn.id
              return (
                <button
                  key={btn.id}
                  type="button"
                  disabled={downloadingMspCode !== null}
                  onClick={() => void handleDownloadOfficialMspForm(btn.id)}
                  title={btn.title}
                  className="px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors hover:border-[#00529b] disabled:opacity-50"
                  style={{
                    background: 'var(--card)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                >
                  <FileDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {busy ? 'Generando...' : btn.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ═══ ALL 7 CLINICAL OPTIONS (CLICK OPENS FICHA MODAL DIRECTLY) ═══ */}
      <div className="space-y-5">
        {/* Group 1: 4 Main MSP Occupational Evaluations */}
        <div className="space-y-2.5">
          <h2
            className="text-xs font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--primary)' }}
          >
            Evaluaciones Ocupacionales Principales (MSP)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {mainMspOptions.map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleOpenFichaModal(opt.id)}
                className="rounded-2xl border p-4 sm:p-5 text-left flex flex-col justify-between gap-3.5 cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: opt.soft, color: opt.accent }}
                    >
                      <opt.icon className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {opt.hasReadyOrder && (
                        <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full badge-proceso">
                          Exámenes listos
                        </span>
                      )}
                      <span
                        className="mono text-[11px] font-extrabold px-2 py-0.5 rounded-full"
                        style={{ background: opt.soft, color: opt.accent }}
                      >
                        {opt.count}
                      </span>
                    </div>
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base">{opt.title}</h3>
                    <p
                      className="text-[11px] mt-1 leading-snug"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      {opt.subtitle}
                    </p>
                  </div>
                </div>
                <div
                  className="flex items-center justify-between text-xs font-bold pt-2 border-t"
                  style={{ borderColor: 'var(--border)', color: opt.accent }}
                >
                  <span className="flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" />
                    Nueva ficha
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Group 2: Accidents & Medical Care (Vaccinations + External Consultation HCU-002) */}
        <div className="space-y-2.5">
          <h2
            className="text-xs font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--accent)' }}
          >
            Accidentes Laborales y Atenciones Médicas
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {extraClinicalOptions.map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  if (opt.id === 'ATENCIONES_MEDICAS') {
                    setMedicalAttentionPickerOpen(true)
                  } else {
                    handleOpenFichaModal(opt.id)
                  }
                }}
                className="rounded-2xl border p-4 sm:p-5 text-left flex flex-col justify-between gap-3.5 cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: opt.soft, color: opt.accent }}
                    >
                      <opt.icon className="w-5 h-5" />
                    </div>
                    <span
                      className="mono text-[11px] font-extrabold px-2.5 py-0.5 rounded-full"
                      style={{ background: opt.soft, color: opt.accent }}
                    >
                      {opt.count} reg.
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base">{opt.title}</h3>
                    <p
                      className="text-[11px] mt-1 leading-snug"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      {opt.subtitle}
                    </p>
                  </div>
                </div>
                <div
                  className="flex items-center justify-between text-xs font-bold pt-2 border-t"
                  style={{ borderColor: 'var(--border)', color: opt.accent }}
                >
                  <span className="flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" />
                    Registrar atención
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pending Lab Orders Strip (only shown if employee has open lab orders) */}
      {openOrders.length > 0 && (
        <div
          className="rounded-2xl border p-4 space-y-2"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <p
            className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--accent)' }}
          >
            <FlaskConical className="w-4 h-4" />
            Órdenes de Exámenes en Curso ({openOrders.length})
          </p>
          {openOrders.map(ord => (
            <div
              key={ord.id}
              className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
            >
              <div>
                <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                  {ord.folio}
                </span>{' '}
                · <strong>{ord.packageName}</strong> ({EVALUATION_TYPE_META[ord.evaluationType].short}
                ) · {ord.items.filter(i => i.status === 'COMPLETADO').length}/{ord.items.length}{' '}
                exámenes · {ord.status.replace(/_/g, ' ')}
              </div>
              <button
                type="button"
                onClick={() =>
                  setFemoModalState({
                    collaboratorId: selectedCol.id,
                    evalType: ord.evaluationType,
                    linkedOrder: ord,
                  })
                }
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Cargar en Ficha {EVALUATION_TYPE_META[ord.evaluationType].short} →
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ═══ UNIFIED CHRONOLOGICAL LIST OF ALL ATENCIONES / FICHAS REALIZADAS ═══ */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Stethoscope className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              Atenciones y Fichas Realizadas ({allAttentionItems.length})
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              Listado cronológico completo de todas las atenciones registradas en el historial{' '}
              <span className="mono font-semibold">HC N.° {selectedCol.cedula}</span>.
            </p>
          </div>
          <div
            className="inline-flex items-center rounded-xl border p-0.5 self-start sm:self-auto"
            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setAttentionsViewMode('LIST')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              style={{
                background: attentionsViewMode === 'LIST' ? 'var(--primary)' : 'transparent',
                color: attentionsViewMode === 'LIST' ? '#ffffff' : 'var(--muted-foreground)',
              }}
            >
              <List className="w-3.5 h-3.5" />
              Lista
            </button>
            <button
              type="button"
              onClick={() => setAttentionsViewMode('GRID')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              style={{
                background: attentionsViewMode === 'GRID' ? 'var(--primary)' : 'transparent',
                color: attentionsViewMode === 'GRID' ? '#ffffff' : 'var(--muted-foreground)',
              }}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {categoryFilterPills.map(pill => {
            const active = historyTypeFilter === pill.id
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setHistoryTypeFilter(pill.id)}
                className="px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--primary)' : 'var(--background)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                  color: active ? '#ffffff' : 'var(--muted-foreground)',
                }}
              >
                <span>{pill.label}</span>
                <span
                  className="mono text-[10px] px-1.5 py-0.2 rounded-full"
                  style={{
                    background: active ? 'rgba(255,255,255,0.22)' : 'var(--muted)',
                    color: active ? '#ffffff' : 'var(--muted-foreground)',
                  }}
                >
                  {pill.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* List of Attentions */}
        {filteredAttentionItems.length === 0 ? (
          <div
            className="rounded-xl border border-dashed p-8 text-center space-y-2"
            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
          >
            <Stethoscope className="w-7 h-7 mx-auto opacity-30" />
            <p className="text-sm font-bold">
              {historyTypeFilter === 'ALL'
                ? 'Aún no hay atenciones ni fichas realizadas en este historial'
                : `No hay fichas registradas en "${categoryBadgeMeta[historyTypeFilter].label}"`}
            </p>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              Haz clic en cualquiera de las opciones superiores para abrir la ficha y registrar una
              nueva atención.
            </p>
          </div>
        ) : (
          <div
            className={
              attentionsViewMode === 'GRID'
                ? 'grid grid-cols-1 lg:grid-cols-2 gap-3'
                : 'space-y-3'
            }
          >
            {filteredAttentionItems.map(item => {
              const catMeta = categoryBadgeMeta[item.category]

              if (item.kind === 'FEMO') {
                const ev = item.data
                const cert = ev.certificateId
                  ? db.certificates.find(c => c.id === ev.certificateId)
                  : undefined
                const apt = APTITUDE_META[ev.aptitud]
                return (
                  <div
                    key={`femo-${ev.id}`}
                    className="rounded-xl border p-4 space-y-2.5 text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                            style={{ background: catMeta.bg, color: catMeta.color }}
                          >
                            {catMeta.label}
                          </span>
                          <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                            {ev.folio}
                          </span>
                          <span className="mono text-[11px] font-semibold" style={{ color: 'var(--muted-foreground)' }}>
                            {ev.evaluationDate}
                          </span>
                          {ev.evaluationType !== 'PERIODICO' ? (
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${apt.badgeClass}`}
                            >
                              {apt.label}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-neutro">
                              Historia Clínica · Sin Certificado
                            </span>
                          )}
                          {ev.status === 'BORRADOR' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-neutro">
                              BORRADOR
                            </span>
                          )}
                          {ev.signedScan ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                              ✓ Firmado + Escaneado
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                              Pendiente firma atendido
                            </span>
                          )}
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          Cargo evaluado: <strong>{ev.puestoEvaluado}</strong> · Médico:{' '}
                          {ev.medicoNombre}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setFemoModalState({
                              collaboratorId: selectedCol.id,
                              evalType: ev.evaluationType,
                              existingFemo: ev,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                          style={{ borderColor: 'var(--border)', background: 'var(--card)' }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintingFemo(ev)}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          style={{
                            borderColor: 'var(--primary)',
                            color: 'var(--primary)',
                            background: 'var(--primary-soft)',
                          }}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {ev.signedScan ? 'Ver Ficha / Escaneo' : 'Firmar / Subir Escaneo'}
                        </button>
                        {cert && (
                          <button
                            type="button"
                            onClick={() => setActiveCertificate(cert)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Certificado{cert.signedScan ? ' ✓' : ''}
                          </button>
                        )}
                      </div>
                    </div>

                    {ev.diagnosticos.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {ev.diagnosticos.map((dx, i) => (
                          <span
                            key={`${dx.code}-${i}`}
                            className="text-[10.5px] px-2 py-0.5 rounded-lg border font-medium"
                            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                          >
                            <strong className="mono mr-1" style={{ color: 'var(--primary)' }}>
                              {dx.code}
                            </strong>
                            {dx.description}
                          </span>
                        ))}
                      </div>
                    )}

                    <p
                      className="mono text-[10.5px] px-3 py-1.5 rounded-lg"
                      style={{ background: 'var(--card)' }}
                    >
                      Signos Vitales: TA {ev.signosVitales.presionArterial} · FC{' '}
                      {ev.signosVitales.frecuenciaCardiaca} · Temp {ev.signosVitales.temperatura}°C
                      · SatO2 {ev.signosVitales.saturacionO2}% · IMC {ev.signosVitales.imc}
                    </p>
                  </div>
                )
              }

              if (item.kind === 'ACCIDENTE') {
                const acc = item.data
                const cert = acc.certificateId
                  ? db.certificates.find(c => c.id === acc.certificateId)
                  : undefined
                return (
                  <div
                    key={`acc-${acc.id}`}
                    className="rounded-xl border p-4 space-y-2 text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                            style={{ background: catMeta.bg, color: catMeta.color }}
                          >
                            {catMeta.label}
                          </span>
                          <span className="mono font-bold text-red-600">{acc.folio}</span>
                          <span className="mono text-[11px] font-semibold" style={{ color: 'var(--muted-foreground)' }}>
                            {acc.eventDate} {acc.eventTime}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${APTITUDE_META[acc.aptitud].badgeClass}`}
                          >
                            {APTITUDE_META[acc.aptitud].label}
                          </span>
                          {acc.signedScan ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                              ✓ Firmado + Escaneado
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                              Pendiente firma atendido
                            </span>
                          )}
                        </div>
                        <p className="font-bold">
                          {acc.tipoLesion} · {acc.parteCuerpo} ({acc.areaLugar})
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {acc.descripcionEvento} · Reposo: {acc.diasReposo} día(s) ·{' '}
                          {acc.reportadoIess ? 'Reportado IESS' : 'Sin reporte IESS'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAccident(acc)
                            setAccidentModalOpen(true)
                          }}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                          style={{ borderColor: 'var(--border)', background: 'var(--card)' }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintingRecord({ kind: 'ACCIDENTE', record: acc })}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          style={{
                            borderColor: 'var(--primary)',
                            color: 'var(--primary)',
                            background: 'var(--primary-soft)',
                          }}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {acc.signedScan ? 'Ver Ficha / Escaneo' : 'Firmar / Subir Escaneo'}
                        </button>
                        {cert && (
                          <button
                            type="button"
                            onClick={() => setActiveCertificate(cert)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Certificado{cert.signedScan ? ' ✓' : ''}
                          </button>
                        )}
                      </div>
                    </div>
                    <p
                      className="mono text-[10.5px] px-3 py-1.5 rounded-lg"
                      style={{ background: 'var(--card)' }}
                    >
                      Signos Vitales: TA {acc.signosVitales.presionArterial} · FC{' '}
                      {acc.signosVitales.frecuenciaCardiaca} · Temp {acc.signosVitales.temperatura}
                      °C · SatO2 {acc.signosVitales.saturacionO2}% · IMC {acc.signosVitales.imc}
                    </p>
                  </div>
                )
              }

              if (item.kind === 'VACUNA') {
                const vac = item.data
                const cert = vac.certificateId
                  ? db.certificates.find(c => c.id === vac.certificateId)
                  : undefined
                return (
                  <div
                    key={`vac-${vac.id}`}
                    className="rounded-xl border p-4 space-y-2 text-xs"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                            style={{ background: catMeta.bg, color: catMeta.color }}
                          >
                            {catMeta.label}
                          </span>
                          <span className="mono font-bold text-teal-600">{vac.folio}</span>
                          <span className="mono text-[11px] font-semibold" style={{ color: 'var(--muted-foreground)' }}>
                            {vac.date}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${APTITUDE_META[vac.aptitud].badgeClass}`}
                          >
                            {APTITUDE_META[vac.aptitud].label}
                          </span>
                          {vac.signedScan ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                              ✓ Firmado + Escaneado
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                              Pendiente firma atendido
                            </span>
                          )}
                        </div>
                        <p className="font-bold">
                          {vac.vacunaNombre} ({vac.dosis.replace(/_/g, ' ')}) · Lote:{' '}
                          <span className="mono">{vac.lote}</span>
                          {vac.proximaDosis ? ` · Próxima dosis: ${vac.proximaDosis}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVaccine(vac)
                            setVaccineModalOpen(true)
                          }}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                          style={{ borderColor: 'var(--border)', background: 'var(--card)' }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintingRecord({ kind: 'VACUNA', record: vac })}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          style={{
                            borderColor: 'var(--primary)',
                            color: 'var(--primary)',
                            background: 'var(--primary-soft)',
                          }}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {vac.signedScan ? 'Ver Registro / Escaneo' : 'Firmar / Subir Escaneo'}
                        </button>
                        {cert && (
                          <button
                            type="button"
                            onClick={() => setActiveCertificate(cert)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Certificado{cert.signedScan ? ' ✓' : ''}
                          </button>
                        )}
                      </div>
                    </div>
                    <p
                      className="mono text-[10.5px] px-3 py-1.5 rounded-lg"
                      style={{ background: 'var(--card)' }}
                    >
                      Signos Vitales: TA {vac.signosVitales.presionArterial} · FC{' '}
                      {vac.signosVitales.frecuenciaCardiaca} · Temp {vac.signosVitales.temperatura}
                      °C · SatO2 {vac.signosVitales.saturacionO2}%
                    </p>
                  </div>
                )
              }

              // CONSULTA EXTERNA HCU-002
              const cons = item.data
              const cert = cons.certificateId
                ? db.certificates.find(c => c.id === cons.certificateId)
                : undefined
              return (
                <div
                  key={`cons-${cons.id}`}
                  className="rounded-xl border p-4 space-y-2 text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                          style={{ background: catMeta.bg, color: catMeta.color }}
                        >
                          {catMeta.label}
                        </span>
                        <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                          {cons.folio}
                        </span>
                        <span className="mono text-[11px] font-semibold" style={{ color: 'var(--muted-foreground)' }}>
                          {cons.date}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-proceso">
                          {cons.especialidad}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${APTITUDE_META[cons.aptitud].badgeClass}`}
                        >
                          {APTITUDE_META[cons.aptitud].label}
                        </span>
                        {cons.signedScan ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                            ✓ Firmado + Escaneado
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                            Pendiente firma atendido
                          </span>
                        )}
                      </div>
                      <p className="font-bold">Motivo: {cons.motivoConsulta}</p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        <strong>Plan / Receta:</strong> {cons.tratamientoReceta} · Reposo:{' '}
                        {cons.diasReposo} día(s) · {cons.medicoNombre}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingConsultation(cons)
                          setConsultationInitialMode(cons.tipoAtencion)
                          setConsultationModalOpen(true)
                        }}
                        className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                        style={{ borderColor: 'var(--border)', background: 'var(--card)' }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintingRecord({ kind: 'CONSULTA', record: cons })}
                        className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        style={{
                          borderColor: 'var(--primary)',
                          color: 'var(--primary)',
                          background: 'var(--primary-soft)',
                        }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {cons.signedScan ? 'Ver HCU-002 / Escaneo' : 'Firmar / Subir Escaneo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePrescription(cons)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-teal-600 hover:bg-teal-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Pill className="w-3.5 h-3.5" />
                        Receta (.p12)
                      </button>
                      {cert && (
                        <button
                          type="button"
                          onClick={() => setActiveCertificate(cert)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Certificado{cert.signedScan ? ' ✓' : ''}
                        </button>
                      )}
                    </div>
                  </div>
                  {cons.diagnosticos.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {cons.diagnosticos.map((d, i) => (
                        <span
                          key={i}
                          className="text-[10px] font-bold px-2 py-0.5 rounded badge-pendiente"
                        >
                          {d.code} · {d.description}
                        </span>
                      ))}
                    </div>
                  )}
                  <p
                    className="mono text-[10.5px] px-3 py-1.5 rounded-lg"
                    style={{ background: 'var(--card)' }}
                  >
                    Signos Vitales: TA {cons.signosVitales.presionArterial} · FC{' '}
                    {cons.signosVitales.frecuenciaCardiaca} · Temp {cons.signosVitales.temperatura}
                    °C · SatO2 {cons.signosVitales.saturacionO2}% · IMC {cons.signosVitales.imc}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* MODALS */}
      {femoModalState && femoModalCol && femoModalComp && (
        <FemoFormModal
          collaborator={femoModalCol}
          company={femoModalComp}
          currentUser={currentUser}
          initialEvaluationType={femoModalState.evalType}
          linkedOrder={femoModalState.linkedOrder}
          existingFemo={femoModalState.existingFemo}
          onClose={() => setFemoModalState(null)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onFemoSaved={femo => setPrintingFemo(femo)}
        />
      )}

      {accidentModalOpen && (
        <WorkAccidentModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
          existingRecord={editingAccident ?? undefined}
          onClose={() => {
            setAccidentModalOpen(false)
            setEditingAccident(null)
          }}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => setPrintingRecord({ kind: 'ACCIDENTE', record })}
        />
      )}

      {vaccineModalOpen && (
        <VaccinationModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
          existingRecord={editingVaccine ?? undefined}
          onClose={() => {
            setVaccineModalOpen(false)
            setEditingVaccine(null)
          }}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => setPrintingRecord({ kind: 'VACUNA', record })}
        />
      )}

      {/* POP-UP SELECTOR: 6. ATENCIONES MÉDICAS (Vacunación / Consulta General / Especialidad) */}
      {medicalAttentionPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <Stethoscope className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                  6. Atenciones Médicas
                </h2>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  Selecciona el tipo de atención para{' '}
                  <strong>
                    {selectedCol.nombres} {selectedCol.apellidos}
                  </strong>{' '}
                  (HC N.° {selectedCol.cedula}):
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMedicalAttentionPickerOpen(false)}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setMedicalAttentionPickerOpen(false)
                  setVaccineModalOpen(true)
                }}
                className="w-full p-4 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer hover:border-teal-600 hover:shadow-sm transition-all"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(13, 148, 136, 0.12)', color: '#0d9488' }}
                  >
                    <Syringe className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-sm">Vacunación Ocupacional</p>
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      Registro Nominal MSP PAI Adultos (dosis, lote, fabricante, sitio anatómico) +
                      Aptitud
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0 text-teal-600" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMedicalAttentionPickerOpen(false)
                  setConsultationInitialMode('CONSULTA_GENERAL')
                  setConsultationModalOpen(true)
                }}
                className="w-full p-4 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer hover:border-[#00529b] hover:shadow-sm transition-all"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(0, 82, 155, 0.10)', color: '#00529b' }}
                  >
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-sm">Consulta General</p>
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      Formulario Consulta Externa (SNS-MSP / HCU-002 · Medicina General) + Receta +
                      Aptitud
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMedicalAttentionPickerOpen(false)
                  setConsultationInitialMode('ESPECIALIDAD')
                  setConsultationModalOpen(true)
                }}
                className="w-full p-4 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer hover:border-indigo-600 hover:shadow-sm transition-all"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(79, 70, 229, 0.10)', color: '#4f46e5' }}
                  >
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-sm">
                      Atención por Especialidad
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      Formulario Consulta Externa (SNS-MSP / HCU-002 · Traumatología, Cardiología,
                      etc.) + Aptitud
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0 text-indigo-600" />
              </button>
            </div>
          </div>
        </div>
      )}

      {consultationModalOpen && (
        <ExternalConsultationModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
          initialTipoAtencion={consultationInitialMode}
          existingRecord={editingConsultation ?? undefined}
          onClose={() => {
            setConsultationModalOpen(false)
            setEditingConsultation(null)
          }}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => setPrintingRecord({ kind: 'CONSULTA', record })}
        />
      )}

      {activeCertificate && (
        <CertificateModal
          certificate={activeCertificate}
          onClose={() => setActiveCertificate(null)}
        />
      )}

      {printingFemo && (
        <FemoPrintModal
          evaluation={printingFemo}
          collaborator={selectedCol}
          company={selectedComp}
          linkedCertificate={
            printingFemo.evaluationType !== 'PERIODICO' && printingFemo.certificateId
              ? db.certificates.find(c => c.id === printingFemo.certificateId)
              : undefined
          }
          onOpenCertificate={cert => {
            setPrintingFemo(null)
            setActiveCertificate(cert)
          }}
          onClose={() => setPrintingFemo(null)}
        />
      )}

      {printingRecord && (
        <ClinicalRecordPrintModal
          item={printingRecord}
          collaborator={selectedCol}
          company={selectedComp}
          linkedCertificate={
            printingRecord.record.certificateId
              ? db.certificates.find(c => c.id === printingRecord.record.certificateId)
              : undefined
          }
          onOpenCertificate={cert => {
            setPrintingRecord(null)
            setActiveCertificate(cert)
          }}
          onOpenPrescription={cons => {
            setPrintingRecord(null)
            setActivePrescription(cons)
          }}
          onClose={() => setPrintingRecord(null)}
        />
      )}

      {activePrescription && (
        <PrescriptionModal
          consultation={activePrescription}
          collaborator={selectedCol}
          company={selectedComp}
          onClose={() => setActivePrescription(null)}
        />
      )}

      {consentModalOpen && (
        <InformedConsentModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          onClose={() => setConsentModalOpen(false)}
        />
      )}
    </div>
  )
}
