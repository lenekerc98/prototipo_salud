import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FilePlus2,
  FlaskConical,
  FolderPlus,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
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
  getCompanyDisplayName,
} from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  EvaluationType,
  ExamOrder,
  FemoEvaluation,
  UserAccount,
} from '@/domain/types'
import { CertificateModal } from '@/features/certificates/CertificateModal'
import {
  DayOneAntecedentsBanner,
  ExternalConsultationModal,
  VaccinationModal,
  WorkAccidentModal,
} from '@/features/clinical/ClinicalHistoryRecordsModals'
import { FemoFormModal } from '@/features/clinical/FemoFormModal'
import { FemoPrintModal } from '@/features/clinical/FemoPrintModal'
import { useApp } from '@/store/AppContext'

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
  // Dedicated sub-window inside employee hub (null = clean menu of all 7 options)
  const [activeOptionWindow, setActiveOptionWindow] = useState<OptionWindowId | null>(null)

  // Employees whose clinical history was explicitly created via "+ Nuevo Historial Clínico"
  const [openedHistoryIds, setOpenedHistoryIds] = useState<string[]>(() => loadOpenedHistoryIds())

  // Main screen filters
  const [historyScope, setHistoryScope] = useState<'CON_HISTORIAL' | 'TODOS'>('CON_HISTORIAL')
  const [directoryGroup, setDirectoryGroup] = useState<'ACTIVOS' | 'RETIRADOS'>('ACTIVOS')
  const [search, setSearch] = useState('')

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
  const [vaccineModalOpen, setVaccineModalOpen] = useState(false)
  const [consultationModalOpen, setConsultationModalOpen] = useState(false)
  const [activeCertificate, setActiveCertificate] = useState<AptitudeCertificate | null>(null)
  const [printingFemo, setPrintingFemo] = useState<FemoEvaluation | null>(null)

  // Reset selected collaborator if active company changes and the employee belongs to another company
  useEffect(() => {
    if (selectedColId && initialCompanyId) {
      const col = db.collaborators.find(c => c.id === selectedColId)
      if (col && col.companyId !== initialCompanyId) {
        setSelectedColId(null)
        setActiveOptionWindow(null)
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

  const companyCollaborators = useMemo(
    () =>
      db.collaborators.filter(c => (initialCompanyId ? c.companyId === initialCompanyId : true)),
    [db.collaborators, initialCompanyId],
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

  function openNewHistoryModal() {
    setPickerGroup(directoryGroup)
    setPickerSearch('')
    setPickerSelectedColId('')
    setPickerStartMode('HUB')
    setNewHistoryModalOpen(true)
  }

  function handleConfirmNewHistory() {
    if (!pickerSelectedColId) return
    const col = db.collaborators.find(c => c.id === pickerSelectedColId)
    if (!col) return

    markHistoryOpened(col.id)
    setSelectedColId(col.id)
    setNewHistoryModalOpen(false)

    if (pickerStartMode === 'HUB') {
      setActiveOptionWindow(null)
    } else {
      setActiveOptionWindow(pickerStartMode)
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
      `Se abrió el expediente clínico de ${col.nombres} ${col.apellidos}.`,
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
      { id: 'VACUNACIONES', label: '6a. Vacunación', desc: 'Dosis ocupacional + Aptitud' },
      {
        id: 'CONSULTA_EXTERNA',
        label: '6b. Consulta Externa (HCU-002)',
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

          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nombre, cédula o cargo..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border text-xs outline-none"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            />
          </div>
        </div>

        {/* Employee Clinical Histories Grid */}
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
                  setActiveOptionWindow(null)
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
                    CI {col.cedula} · Ingreso: {col.fechaIngresoEmpresa || '—'}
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

          {directoryCollaborators.length === 0 && (
            <div
              className="col-span-full rounded-2xl border p-10 text-center space-y-3"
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
          )}
        </div>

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
                      placeholder="Buscar empleado por nombre, cédula, cargo o área..."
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
                          onClick={() => setPickerSelectedColId(col.id)}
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
                              CI {col.cedula} · {col.puestoTrabajo} ({col.area}) · Ing:{' '}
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
                    <label
                      className="block text-xs font-extrabold uppercase tracking-wider"
                      style={{ color: 'var(--primary)' }}
                    >
                      2. ¿Con qué opción deseas iniciar para {pickerSelectedCol.nombres}?
                    </label>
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
     VIEW 2: CLEAN FULL-WIDTH EMPLOYEE CLINICAL HUB (All Options + Dedicated Window)
     ═══════════════════════════════════════════════════════════════════════════ */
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
      subtitle: 'Reporte de accidente IESS/SGRT · Signos vitales → Ficha de Aptitud + Certificado',
      icon: ShieldAlert,
      accent: '#dc2626',
      soft: 'rgba(220, 38, 38, 0.08)',
      count: colAccidents.length,
    },
    {
      id: 'VACUNACIONES' as const,
      title: '6a. Atenciones Médicas · Vacunaciones',
      subtitle: 'Esquema y dosis ocupacionales · Signos vitales → Ficha de Aptitud + Certificado',
      icon: Syringe,
      accent: '#0d9488',
      soft: 'rgba(13, 148, 136, 0.09)',
      count: colVaccinations.length,
    },
    {
      id: 'CONSULTA_EXTERNA' as const,
      title: '6b. Atenciones Médicas · Especialidad / Consulta General',
      subtitle: 'Ficha Consulta Externa (HCU-002) · Signos vitales + CIE-10 + Receta → Aptitud',
      icon: ClipboardList,
      accent: '#4f46e5',
      soft: 'rgba(79, 70, 229, 0.08)',
      count: colConsultations.length,
    },
  ]

  return (
    <div className="space-y-5">
      {/* Clean Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {activeOptionWindow ? (
            <button
              type="button"
              onClick={() => setActiveOptionWindow(null)}
              className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#00529b]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
              Volver a todas las opciones
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSelectedColId(null)
                setActiveOptionWindow(null)
              }}
              className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#00529b]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
              Volver a Historial Clínico
            </button>
          )}
        </div>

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
              <span className="mono text-xs font-bold px-2.5 py-0.5 rounded-full badge-pendiente">
                CI {selectedCol.cedula}
              </span>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  selectedCol.estadoLaboral === 'RETIRADO' ? 'badge-neutro' : 'badge-apto'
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
        </div>

        <DayOneAntecedentsBanner
          collaborator={selectedCol}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
        />
      </div>

      {/* ═══ HUB SCREEN: ALL 7 OPTIONS CLEANLY LAID OUT ═══ */}
      {!activeOptionWindow && (
        <div className="space-y-6">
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
                  onClick={() => setActiveOptionWindow(opt.id)}
                  className="rounded-2xl border p-5 text-left flex flex-col justify-between gap-4 cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-3">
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
                            Pendiente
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
                    <span>Abrir ventana</span>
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {extraClinicalOptions.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActiveOptionWindow(opt.id)}
                  className="rounded-2xl border p-5 text-left flex flex-col justify-between gap-4 cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-3">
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
                    <span>Abrir ventana</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══ DEDICATED WINDOW: 1–4. INGRESO / PERIÓDICO / REINTEGRO / RETIRO ═══ */}
      {(activeOptionWindow === 'INGRESO' ||
        activeOptionWindow === 'PERIODICO' ||
        activeOptionWindow === 'REINTEGRO' ||
        activeOptionWindow === 'RETIRO') &&
        (() => {
          const tabEvals = colEvaluations.filter(e => e.evaluationType === activeOptionWindow)
          const openOrdersForType = colOrders.filter(
            o =>
              o.evaluationType === activeOptionWindow && o.status !== 'EVALUADO_CON_CERTIFICADO',
          )
          const matchingOpenOrder = openOrdersForType[0]

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className="font-display text-lg font-extrabold"
                    style={{ color: 'var(--primary)' }}
                  >
                    Ventana de {EVALUATION_TYPE_META[activeOptionWindow].short} ({tabEvals.length})
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    {activeOptionWindow === 'PERIODICO'
                      ? 'Toma obligatoria de signos vitales y guardado en Historia Clínica (sin Certificado de Aptitud).'
                      : 'Toma obligatoria de signos vitales, antecedentes desde el 1er día, Ficha de Aptitud y Certificado Automático.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFemoModalState({
                      collaboratorId: selectedCol.id,
                      evalType: activeOptionWindow,
                      linkedOrder: matchingOpenOrder,
                    })
                  }
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                  style={{ background: 'var(--primary)' }}
                >
                  <FilePlus2 className="w-4 h-4" />
                  + Nueva Ficha de {EVALUATION_TYPE_META[activeOptionWindow].short}
                </button>
              </div>

              {openOrdersForType.length > 0 && (
                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <p
                    className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--accent)' }}
                  >
                    <FlaskConical className="w-4 h-4" />
                    Órdenes de Exámenes en Curso para {EVALUATION_TYPE_META[activeOptionWindow].short}
                  </p>
                  {openOrdersForType.map(ord => (
                    <div
                      key={ord.id}
                      className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                    >
                      <div>
                        <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                          {ord.folio}
                        </span>{' '}
                        · <strong>{ord.packageName}</strong> (
                        {ord.items.filter(i => i.status === 'COMPLETADO').length}/{ord.items.length}{' '}
                        exámenes · {ord.status.replace(/_/g, ' ')})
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
                        Abrir Ficha con estos Exámenes →
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tabEvals.length === 0 ? (
                <div
                  className="rounded-2xl border p-10 text-center space-y-2"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <Stethoscope className="w-8 h-8 mx-auto opacity-35" />
                  <p className="text-sm font-bold">
                    No existen fichas de {EVALUATION_TYPE_META[activeOptionWindow].short} registradas aún
                  </p>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Haz clic en el botón superior para registrar la primera ficha.
                  </p>
                </div>
              ) : (
                tabEvals.map(ev => {
                  const cert = ev.certificateId
                    ? db.certificates.find(c => c.id === ev.certificateId)
                    : undefined
                  const apt = APTITUDE_META[ev.aptitud]
                  return (
                    <div
                      key={ev.id}
                      className="rounded-2xl border p-4 sm:p-5 space-y-3"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                              {ev.folio}
                            </span>
                            {ev.evaluationType !== 'PERIODICO' && (
                              <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${apt.badgeClass}`}>
                                {apt.label}
                              </span>
                            )}
                            {ev.status === 'BORRADOR' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-neutro">
                                BORRADOR
                              </span>
                            )}
                          </div>
                          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                            Fecha: {ev.evaluationDate} · Cargo: {ev.puestoEvaluado} · {ev.medicoNombre}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setFemoModalState({
                                collaboratorId: selectedCol.id,
                                evalType: ev.evaluationType,
                                existingFemo: ev,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer"
                            style={{ borderColor: 'var(--border)', background: 'var(--background)' }}
                          >
                            Editar FEMO
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintingFemo(ev)}
                            className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            style={{
                              borderColor: 'var(--primary)',
                              color: 'var(--primary)',
                              background: 'var(--primary-soft)',
                            }}
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Imprimir FEMO
                          </button>
                          {cert && (
                            <button
                              type="button"
                              onClick={() => setActiveCertificate(cert)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                              style={{ background: 'var(--primary)' }}
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Certificado
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {ev.diagnosticos.map((dx, i) => (
                          <span
                            key={`${dx.code}-${i}`}
                            className="text-[11px] px-2.5 py-1 rounded-lg border font-medium"
                            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                          >
                            <strong className="mono mr-1" style={{ color: 'var(--primary)' }}>
                              {dx.code}
                            </strong>
                            {dx.description}
                          </span>
                        ))}
                      </div>

                      <p className="mono text-[11px] px-3 py-2 rounded-xl" style={{ background: 'var(--background)' }}>
                        Signos Vitales: TA {ev.signosVitales.presionArterial} · FC{' '}
                        {ev.signosVitales.frecuenciaCardiaca} · Temp {ev.signosVitales.temperatura}°C ·
                        SatO2 {ev.signosVitales.saturacionO2}% · IMC {ev.signosVitales.imc}
                      </p>
                    </div>
                  )
                })
              )}
            </div>
          )
        })()}

      {/* ═══ DEDICATED WINDOW 5: ACCIDENTES LABORALES ═══ */}
      {activeOptionWindow === 'ACCIDENTES' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-red-600 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5" />
                Ventana de Accidentes Laborales ({colAccidents.length})
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Incluye signos vitales obligatorios, reporte IESS/SGRT, Ficha de Aptitud y Certificado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAccidentModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
              style={{ background: 'linear-gradient(135deg, #b45309 0%, #dc2626 100%)' }}
            >
              <Plus className="w-4 h-4" />
              Registrar Accidente Laboral
            </button>
          </div>

          {colAccidents.length === 0 ? (
            <div
              className="rounded-2xl border p-10 text-center space-y-2"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <ShieldAlert className="w-8 h-8 mx-auto opacity-35" />
              <p className="text-sm font-bold">Sin accidentes laborales registrados</p>
            </div>
          ) : (
            colAccidents.map(acc => {
              const cert = acc.certificateId
                ? db.certificates.find(c => c.id === acc.certificateId)
                : undefined
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl border p-4 space-y-2.5 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="mono font-bold text-red-600">{acc.folio}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                          {acc.tipoEvento.replace(/_/g, ' ')}
                        </span>
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${APTITUDE_META[acc.aptitud].badgeClass}`}>
                          {APTITUDE_META[acc.aptitud].label}
                        </span>
                      </div>
                      <p className="font-bold mt-1">
                        {acc.tipoLesion} · {acc.parteCuerpo} ({acc.areaLugar})
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {acc.eventDate} {acc.eventTime} · Reposo: {acc.diasReposo} día(s) ·{' '}
                        {acc.reportadoIess ? 'Reportado IESS' : 'Sin reporte IESS'}
                      </p>
                    </div>
                    {cert && (
                      <button
                        type="button"
                        onClick={() => setActiveCertificate(cert)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                        style={{ background: 'var(--primary)' }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Certificado
                      </button>
                    )}
                  </div>
                  <p className="text-[11px]">{acc.descripcionEvento}</p>
                  <p className="mono text-[10.5px] px-3 py-2 rounded-xl" style={{ background: 'var(--background)' }}>
                    Signos Vitales: TA {acc.signosVitales.presionArterial} · FC{' '}
                    {acc.signosVitales.frecuenciaCardiaca} · Temp {acc.signosVitales.temperatura}°C ·
                    SatO2 {acc.signosVitales.saturacionO2}% · IMC {acc.signosVitales.imc}
                  </p>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* ═══ DEDICATED WINDOW 6a: VACUNACIONES ═══ */}
      {activeOptionWindow === 'VACUNACIONES' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-teal-600 flex items-center gap-2">
                <Syringe className="w-5 h-5" />
                Ventana de Atenciones Médicas · Vacunaciones ({colVaccinations.length})
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Incluye signos vitales obligatorios, esquema de vacunación, Ficha de Aptitud y Certificado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setVaccineModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
              style={{ background: 'linear-gradient(135deg, #0d9488 0%, #0284c7 100%)' }}
            >
              <Plus className="w-4 h-4" />
              Registrar Vacunación
            </button>
          </div>

          {colVaccinations.length === 0 ? (
            <div
              className="rounded-2xl border p-10 text-center space-y-2"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <Syringe className="w-8 h-8 mx-auto opacity-35" />
              <p className="text-sm font-bold">Sin vacunaciones registradas</p>
            </div>
          ) : (
            colVaccinations.map(vac => {
              const cert = vac.certificateId
                ? db.certificates.find(c => c.id === vac.certificateId)
                : undefined
              return (
                <div
                  key={vac.id}
                  className="rounded-2xl border p-4 space-y-2 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="mono font-bold text-teal-600">{vac.folio}</span>
                        <span className="font-bold text-sm">{vac.vacunaNombre}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-pendiente">
                          {vac.dosis.replace(/_/g, ' ')}
                        </span>
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${APTITUDE_META[vac.aptitud].badgeClass}`}>
                          {APTITUDE_META[vac.aptitud].label}
                        </span>
                      </div>
                      <p className="text-[11px] mt-1" style={{ color: 'var(--muted-foreground)' }}>
                        Fecha: {vac.date} · Lote: <span className="mono">{vac.lote}</span>
                        {vac.proximaDosis ? ` · Próxima dosis: ${vac.proximaDosis}` : ''}
                      </p>
                    </div>
                    {cert && (
                      <button
                        type="button"
                        onClick={() => setActiveCertificate(cert)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                        style={{ background: 'var(--primary)' }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Certificado
                      </button>
                    )}
                  </div>
                  <p className="mono text-[10.5px] px-3 py-2 rounded-xl" style={{ background: 'var(--background)' }}>
                    Signos Vitales: TA {vac.signosVitales.presionArterial} · FC{' '}
                    {vac.signosVitales.frecuenciaCardiaca} · Temp {vac.signosVitales.temperatura}°C ·
                    SatO2 {vac.signosVitales.saturacionO2}%
                  </p>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* ═══ DEDICATED WINDOW 6b: CONSULTA GENERAL / ESPECIALIDAD (HCU-002) ═══ */}
      {activeOptionWindow === 'CONSULTA_EXTERNA' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-indigo-600 flex items-center gap-2">
                <ClipboardList className="w-5 h-5" />
                Ventana de Consulta General / Especialidad · Ficha Consulta Externa HCU-002 (
                {colConsultations.length})
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Incluye signos vitales obligatorios, CIE-10, prescripción/receta, Ficha de Aptitud y
                Certificado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConsultationModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #4f46e5 100%)' }}
            >
              <Plus className="w-4 h-4" />
              Nueva Consulta Externa (HCU-002)
            </button>
          </div>

          {colConsultations.length === 0 ? (
            <div
              className="rounded-2xl border p-10 text-center space-y-2"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <ClipboardList className="w-8 h-8 mx-auto opacity-35" />
              <p className="text-sm font-bold">Sin consultas externas registradas</p>
            </div>
          ) : (
            colConsultations.map(cons => {
              const cert = cons.certificateId
                ? db.certificates.find(c => c.id === cons.certificateId)
                : undefined
              return (
                <div
                  key={cons.id}
                  className="rounded-2xl border p-4 space-y-2.5 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                          {cons.folio}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-proceso">
                          {cons.especialidad}
                        </span>
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${APTITUDE_META[cons.aptitud].badgeClass}`}>
                          {APTITUDE_META[cons.aptitud].label}
                        </span>
                      </div>
                      <p className="font-bold mt-1">Motivo: {cons.motivoConsulta}</p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        Fecha: {cons.date} · {cons.formCode} · Reposo: {cons.diasReposo} día(s) ·{' '}
                        {cons.medicoNombre}
                      </p>
                    </div>
                    {cert && (
                      <button
                        type="button"
                        onClick={() => setActiveCertificate(cert)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                        style={{ background: 'var(--primary)' }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Certificado
                      </button>
                    )}
                  </div>
                  {cons.diagnosticos.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {cons.diagnosticos.map((d, i) => (
                        <span key={i} className="text-[10px] font-bold px-2 py-0.5 rounded badge-pendiente">
                          {d.code} · {d.description}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px]">
                    <strong>Plan / Receta:</strong> {cons.tratamientoReceta}
                  </p>
                  <p className="mono text-[10.5px] px-3 py-2 rounded-xl" style={{ background: 'var(--background)' }}>
                    Signos Vitales: TA {cons.signosVitales.presionArterial} · FC{' '}
                    {cons.signosVitales.frecuenciaCardiaca} · Temp {cons.signosVitales.temperatura}°C ·
                    SatO2 {cons.signosVitales.saturacionO2}% · IMC {cons.signosVitales.imc}
                  </p>
                </div>
              )
            })
          )}
        </div>
      )}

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
          onClose={() => setAccidentModalOpen(false)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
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
          onClose={() => setVaccineModalOpen(false)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
        />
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
          onClose={() => setConsultationModalOpen(false)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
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
          onClose={() => setPrintingFemo(null)}
        />
      )}
    </div>
  )
}
