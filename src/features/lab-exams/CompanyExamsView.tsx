import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardPlus,
  Edit3,
  FlaskConical,
  Layers,
  Lock,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  EVALUATION_TYPE_META,
  getCompanyDisplayName,
  getPeriodOptionsForPackage,
  PERIODICITY_META,
  resolveOrderPeriodKey,
  resolvePackagePeriodicity,
  VERIS_BRANCHES,
} from '@/domain/catalogs'
import type {
  CompanyExamPackage,
  EvaluationType,
  ExamCatalogItem,
  ExamCategory,
  ExamOrder,
  PackagePeriodicity,
  UserAccount,
} from '@/domain/types'
import { useApp } from '@/app/providers/AppContext'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
  preselectedCollaboratorId?: string
}

function normText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export function CompanyExamsView({
  currentUser,
  initialCompanyId,
  preselectedCollaboratorId,
}: Props) {
  const {
    db,
    clinicBranches,
    addExamPackage,
    updateExamPackage,
    deleteExamPackage,
    createExamOrder,
    updateExamOrder,
    deleteExamOrder,
    addExamToCatalog,
    updateExamInCatalog,
    deleteExamFromCatalog,
  } = useApp()

  const allowedCompanies = useMemo(
    () =>
      db.companies.filter(c =>
        currentUser.role === 'superadmin' || currentUser.companyIds.length === 0
          ? true
          : currentUser.companyIds.includes(c.id),
      ),
    [db.companies, currentUser],
  )

  const [selectedCompanyId, setSelectedCompanyId] = useState(
    initialCompanyId && allowedCompanies.some(c => c.id === initialCompanyId)
      ? initialCompanyId
      : allowedCompanies[0]?.id ?? '',
  )
  const [subTab, setSubTab] = useState<'packages' | 'orders' | 'catalog'>('packages')

  const activeCompanyId = allowedCompanies.some(c => c.id === selectedCompanyId)
    ? selectedCompanyId
    : allowedCompanies[0]?.id ?? ''
  const activeCompany = allowedCompanies.find(c => c.id === activeCompanyId)

  const packages = useMemo(
    () => db.examPackages.filter(p => p.companyId === activeCompanyId),
    [db.examPackages, activeCompanyId],
  )
  const collaborators = useMemo(
    () => db.collaborators.filter(c => c.companyId === activeCompanyId),
    [db.collaborators, activeCompanyId],
  )
  const orders = useMemo(
    () => db.examOrders.filter(o => o.companyId === activeCompanyId),
    [db.examOrders, activeCompanyId],
  )

  const canConfigurePackages =
    currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa'
  const canCreateOrders =
    currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa'

  // Orders tab filters
  const [ordersPackageFilter, setOrdersPackageFilter] = useState<string>('ALL')
  const [ordersSearch, setOrdersSearch] = useState('')

  // Order assignment modal
  const [orderModalOpen, setOrderModalOpen] = useState(Boolean(preselectedCollaboratorId))
  const [orderPackageId, setOrderPackageId] = useState<string>(packages[0]?.id ?? '')
  const [orderPeriodKey, setOrderPeriodKey] = useState<string>('2026')
  const [selectedColIds, setSelectedColIds] = useState<string[]>(
    preselectedCollaboratorId ? [preselectedCollaboratorId] : [],
  )
  const [colSearch, setColSearch] = useState('')
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10))
  const [orderBranch, setOrderBranch] = useState(
    activeCompany?.sucursalVeris ?? clinicBranches[0] ?? VERIS_BRANCHES[0],
  )

  // Edit existing order modal (reschedule / change branch / notes)
  const [editingOrder, setEditingOrder] = useState<ExamOrder | null>(null)
  const [editOrderDate, setEditOrderDate] = useState('')
  const [editOrderBranch, setEditOrderBranch] = useState(clinicBranches[0] ?? VERIS_BRANCHES[0])
  const [editOrderNotes, setEditOrderNotes] = useState('')

  // Create / Edit Package modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false)
  const [editingPkg, setEditingPkg] = useState<CompanyExamPackage | null>(null)
  const [pkgName, setPkgName] = useState('')
  const [pkgDesc, setPkgDesc] = useState('')
  const [pkgRoles, setPkgRoles] = useState('')
  const [pkgEvalType, setPkgEvalType] = useState<EvaluationType>('INGRESO')
  const [pkgPeriodicity, setPkgPeriodicity] = useState<PackagePeriodicity>('UNICA_VEZ')
  const [pkgExamIds, setPkgExamIds] = useState<string[]>(['ex-bio', 'ex-glu', 'ex-opt'])
  const [pkgExamSearch, setPkgExamSearch] = useState('')
  const [syncPendingOrders, setSyncPendingOrders] = useState(true)

  // Catalog search & New/Edit Catalog Exam modal (Superadmin)
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogModalOpen, setCatalogModalOpen] = useState(false)
  const [editingCatalogExam, setEditingCatalogExam] = useState<ExamCatalogItem | null>(null)
  const [newExam, setNewExam] = useState({
    code: '',
    name: '',
    category: 'Laboratorio' as ExamCategory,
    priceUsd: 0,
    fastingRequired: false,
    preparation: 'Sin preparación especial.',
    referenceRange: 'Dentro de parámetros normales',
  })

  // Keep selectedCompanyId synced with global Sidebar Company Selector
  useEffect(() => {
    if (initialCompanyId && allowedCompanies.some(c => c.id === initialCompanyId)) {
      setSelectedCompanyId(initialCompanyId)
      setOrdersPackageFilter('ALL')
    }
  }, [initialCompanyId, allowedCompanies])

  // Keep orderPackageId synced when company changes or modal opens with preselected collaborator
  useEffect(() => {
    if (packages.length > 0 && !packages.some(p => p.id === orderPackageId)) {
      setOrderPackageId(packages[0].id)
    } else if (packages.length === 0) {
      setOrderPackageId('')
    }
  }, [packages, orderPackageId])

  const selectedPlan = packages.find(p => p.id === orderPackageId) ?? packages[0] ?? null
  const selectedPlanPeriodicity = useMemo(
    () => (selectedPlan ? resolvePackagePeriodicity(selectedPlan) : 'UNICA_VEZ'),
    [selectedPlan],
  )
  const periodOptions = useMemo(
    () => getPeriodOptionsForPackage(selectedPlanPeriodicity, 2026),
    [selectedPlanPeriodicity],
  )
  const activePeriod = useMemo(
    () => periodOptions.find(p => p.key === orderPeriodKey) ?? periodOptions[0] ?? { key: 'UNICO', label: 'Única vez' },
    [periodOptions, orderPeriodKey],
  )

  useEffect(() => {
    if (periodOptions.length > 0 && !periodOptions.some(p => p.key === orderPeriodKey)) {
      setOrderPeriodKey(periodOptions[0].key)
    }
  }, [periodOptions, orderPeriodKey])

  const selectedPlanExams = useMemo(() => {
    if (!selectedPlan) return []
    return selectedPlan.examIds
      .map(id => db.examCatalog.find(e => e.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
  }, [selectedPlan, db.examCatalog])

  // Map collaboratorId -> existing order for the currently selected plan AND period (prevents duplicate assignments in the same period!)
  const existingOrderByColForPlan = useMemo(() => {
    const map = new Map<string, ExamOrder>()
    if (!selectedPlan) return map
    for (const o of orders) {
      if (
        o.packageId === selectedPlan.id &&
        resolveOrderPeriodKey(o, selectedPlan) === activePeriod.key
      ) {
        map.set(o.collaboratorId, o)
      }
    }
    return map
  }, [orders, selectedPlan, activePeriod.key])

  // Auto-remove any already-assigned collaborator from selection when switching plan or period
  useEffect(() => {
    if (!selectedPlan) return
    setSelectedColIds(prev => prev.filter(id => !existingOrderByColForPlan.has(id)))
  }, [selectedPlan, existingOrderByColForPlan])

  const filteredModalCollaborators = useMemo(() => {
    const isRetiroPlan = selectedPlan?.evaluationTypes[0] === 'RETIRO'
    const baseCols = isRetiroPlan
      ? collaborators
      : collaborators.filter(c => c.estadoLaboral !== 'RETIRADO')
    const q = normText(colSearch)
    if (!q) return baseCols
    return baseCols.filter(col =>
      normText(`${col.nombres} ${col.apellidos} ${col.cedula} ${col.puestoTrabajo} ${col.area}`).includes(q),
    )
  }, [collaborators, colSearch, selectedPlan])

  const availableFilteredCols = useMemo(
    () => filteredModalCollaborators.filter(c => !existingOrderByColForPlan.has(c.id)),
    [filteredModalCollaborators, existingOrderByColForPlan],
  )

  const preselectedAlreadyHasPlan =
    Boolean(preselectedCollaboratorId) &&
    Boolean(selectedPlan) &&
    existingOrderByColForPlan.has(preselectedCollaboratorId!)

  const filterExamCatalog = (query: string) => {
    const q = normText(query)
    if (!q) return db.examCatalog
    return db.examCatalog.filter(ex => normText(`${ex.name} ${ex.code} ${ex.category}`).includes(q))
  }

  const filteredPkgExams = useMemo(
    () => filterExamCatalog(pkgExamSearch),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.examCatalog, pkgExamSearch],
  )
  const filteredCatalogExams = useMemo(
    () => filterExamCatalog(catalogSearch),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.examCatalog, catalogSearch],
  )

  const filteredOrders = useMemo(() => {
    const q = normText(ordersSearch)
    return orders
      .filter(o => (ordersPackageFilter === 'ALL' ? true : o.packageId === ordersPackageFilter))
      .filter(o => {
        if (!q) return true
        const col = db.collaborators.find(c => c.id === o.collaboratorId)
        return normText(
          `${o.folio} ${o.packageName} ${col?.nombres ?? ''} ${col?.apellidos ?? ''} ${col?.cedula ?? ''} ${col?.puestoTrabajo ?? ''}`,
        ).includes(q)
      })
  }, [orders, ordersPackageFilter, ordersSearch, db.collaborators])

  function openAssignModal(pkg?: CompanyExamPackage) {
    const chosen = pkg ?? packages[0]
    setOrderPackageId(chosen?.id ?? '')
    setColSearch('')
    setOrderBranch(activeCompany?.sucursalVeris ?? clinicBranches[0] ?? VERIS_BRANCHES[0])
    if (chosen) {
      const opts = getPeriodOptionsForPackage(resolvePackagePeriodicity(chosen), 2026)
      const firstPeriodKey = opts[0]?.key ?? 'UNICO'
      setOrderPeriodKey(firstPeriodKey)
      const assignedIds = new Set(
        orders
          .filter(o => o.packageId === chosen.id && resolveOrderPeriodKey(o, chosen) === firstPeriodKey)
          .map(o => o.collaboratorId),
      )
      setSelectedColIds(prev => prev.filter(id => !assignedIds.has(id)))
    }
    setOrderModalOpen(true)
  }

  function openNewPackageModal() {
    setEditingPkg(null)
    setPkgName('')
    setPkgDesc('')
    setPkgRoles('')
    setPkgEvalType('INGRESO')
    setPkgPeriodicity('UNICA_VEZ')
    setPkgExamIds(['ex-bio', 'ex-glu', 'ex-opt'])
    setPkgExamSearch('')
    setSyncPendingOrders(true)
    setPkgModalOpen(true)
  }

  function openEditPackageModal(pkg: CompanyExamPackage) {
    setEditingPkg(pkg)
    setPkgName(pkg.name)
    setPkgDesc(pkg.description)
    setPkgRoles(pkg.targetRoles.join(', '))
    setPkgEvalType(pkg.evaluationTypes[0] ?? 'INGRESO')
    setPkgPeriodicity(resolvePackagePeriodicity(pkg))
    setPkgExamIds([...pkg.examIds])
    setPkgExamSearch('')
    setSyncPendingOrders(true)
    setPkgModalOpen(true)
  }

  function openEditOrderModal(order: ExamOrder) {
    setEditingOrder(order)
    setEditOrderDate(order.scheduledDate)
    setEditOrderBranch(order.branch)
    setEditOrderNotes(order.notes ?? '')
  }

  function handleCreateOrdersSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!activeCompanyId || !selectedPlan || selectedColIds.length === 0 || selectedPlan.examIds.length === 0) {
      return
    }
    const evalType = selectedPlan.evaluationTypes[0] ?? 'INGRESO'
    let createdAny = false
    for (const colId of selectedColIds) {
      const res = createExamOrder({
        companyId: activeCompanyId,
        collaboratorId: colId,
        evaluationType: evalType,
        packageId: selectedPlan.id,
        packageName: selectedPlan.name,
        examIds: selectedPlan.examIds,
        scheduledDate: orderDate,
        branch: orderBranch,
        periodKey: activePeriod.key,
        periodLabel: activePeriod.label,
      })
      if (res.created) createdAny = true
    }
    setOrderModalOpen(false)
    setSelectedColIds([])
    if (createdAny) {
      setOrdersPackageFilter(selectedPlan.id)
      setSubTab('orders')
    }
  }

  function handleSavePackage(e: React.FormEvent) {
    e.preventDefault()
    if (!activeCompanyId || !pkgName.trim() || pkgExamIds.length === 0) return

    const payload: Omit<CompanyExamPackage, 'id'> = {
      companyId: activeCompanyId,
      name: pkgName.trim(),
      description: pkgDesc.trim(),
      targetRoles: pkgRoles
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      evaluationTypes: [pkgEvalType],
      periodicity: pkgPeriodicity,
      examIds: pkgExamIds,
      active: true,
    }

    if (editingPkg) {
      updateExamPackage({ ...editingPkg, ...payload }, syncPendingOrders)
    } else {
      addExamPackage(payload)
    }
    setPkgModalOpen(false)
    setEditingPkg(null)
    setPkgName('')
    setPkgDesc('')
    setPkgRoles('')
    setPkgExamSearch('')
  }

  function handleSaveOrderEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editingOrder) return
    updateExamOrder(editingOrder.id, {
      scheduledDate: editOrderDate,
      branch: editOrderBranch,
      notes: editOrderNotes.trim() || undefined,
    })
    setEditingOrder(null)
  }

  function openNewCatalogExamModal() {
    setEditingCatalogExam(null)
    setNewExam({
      code: '',
      name: '',
      category: 'Laboratorio',
      priceUsd: 0,
      fastingRequired: false,
      preparation: 'Sin preparación especial.',
      referenceRange: 'Dentro de parámetros normales',
    })
    setCatalogModalOpen(true)
  }

  function openEditCatalogExamModal(ex: ExamCatalogItem) {
    setEditingCatalogExam(ex)
    setNewExam({
      code: ex.code,
      name: ex.name,
      category: ex.category,
      priceUsd: ex.priceUsd,
      fastingRequired: ex.fastingRequired,
      preparation: ex.preparation,
      referenceRange: ex.referenceRange,
    })
    setCatalogModalOpen(true)
  }

  function handleSaveCatalogExam(e: React.FormEvent) {
    e.preventDefault()
    if (!newExam.code.trim() || !newExam.name.trim()) return
    if (editingCatalogExam) {
      updateExamInCatalog({
        ...editingCatalogExam,
        ...newExam,
        code: newExam.code.trim(),
        name: newExam.name.trim(),
      })
    } else {
      addExamToCatalog({
        ...newExam,
        code: newExam.code.trim(),
        name: newExam.name.trim(),
      })
    }
    setCatalogModalOpen(false)
    setEditingCatalogExam(null)
  }

  const editingPkgAssignedOrders = editingPkg
    ? orders.filter(o => o.packageId === editingPkg.id)
    : []
  const editingPkgPendingOrders = editingPkgAssignedOrders.filter(
    o => o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO',
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display text-2xl font-extrabold">Exámenes por Empresa</h1>
            {activeCompany && (
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full border"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'rgba(0, 82, 155, 0.25)',
                  color: 'var(--primary)',
                }}
              >
                {getCompanyDisplayName(activeCompany)} · RUC {activeCompany.ruc}
              </span>
            )}
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Crea planes de exámenes por tipo de evaluación, asígnalos a colaboradores sin duplicados
            y gestiona o reprograma órdenes activas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreateOrders && (
            <button
              type="button"
              onClick={() => openAssignModal()}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <ClipboardPlus className="w-3.5 h-3.5" />
              Asignar Exámenes a Nómina
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
        {[
          {
            id: 'packages',
            label: `Planes / Baterías de ${getCompanyDisplayName(activeCompany) || 'Empresa'} (${packages.length})`,
          },
          { id: 'orders', label: `Órdenes Asignadas (${orders.length})` },
          { id: 'catalog', label: `Catálogo Clínico Salud123 (${db.examCatalog.length})` },
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              background: subTab === t.id ? 'var(--primary)' : 'var(--card)',
              color: subTab === t.id ? '#ffffff' : 'var(--muted-foreground)',
              border: `1px solid ${subTab === t.id ? 'var(--primary)' : 'var(--border)'}`,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PACKAGES / PLANS PER COMPANY */}
      {subTab === 'packages' && (
        <div className="space-y-4">
          {canConfigurePackages && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openNewPackageModal}
                className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--primary)',
                  color: 'var(--primary)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Crear Plan / Batería para {getCompanyDisplayName(activeCompany)}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {packages.map(pkg => {
              const exams = pkg.examIds
                .map(id => db.examCatalog.find(e => e.id === id))
                .filter((x): x is NonNullable<typeof x> => Boolean(x))
              const needsFasting = exams.some(e => e.fastingRequired)
              const primaryEval = pkg.evaluationTypes[0] ?? 'INGRESO'
              const pkgOrders = orders.filter(o => o.packageId === pkg.id)
              const assignedCount = pkgOrders.length

              return (
                <div
                  key={pkg.id}
                  className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Layers className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base">{pkg.name}</h3>
                          {pkg.description && (
                            <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                              {pkg.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className="mono text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0"
                        style={{
                          background: 'var(--primary-soft)',
                          borderColor: 'rgba(0, 82, 155, 0.25)',
                          color: 'var(--primary)',
                        }}
                      >
                        {exams.length} ex.
                      </span>
                    </div>

                    {/* Evaluation type + periodicity + assigned count + fasting */}
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${EVALUATION_TYPE_META[primaryEval].badgeClass}`}
                      >
                        Evaluación: {EVALUATION_TYPE_META[primaryEval].short}
                      </span>
                      <span
                        className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border"
                        style={{
                          background: 'var(--muted)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        Periodicidad: {PERIODICITY_META[resolvePackagePeriodicity(pkg)].short}
                      </span>
                      {assignedCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOrdersPackageFilter(pkg.id)
                            setSubTab('orders')
                          }}
                          className="text-[10px] font-bold px-2.5 py-0.5 rounded-full badge-apto flex items-center gap-1 cursor-pointer hover:opacity-85"
                          title="Ver órdenes asignadas a este plan"
                        >
                          <Users className="w-3 h-3" />
                          Asignado a {assignedCount} colaborador(es)
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-neutro">
                          Sin asignar aún
                        </span>
                      )}
                      {needsFasting && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          Requiere ayuno
                        </span>
                      )}
                    </div>

                    {pkg.targetRoles.length > 0 && (
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        <strong>Cargos sugeridos:</strong> {pkg.targetRoles.join(' · ')}
                      </p>
                    )}

                    {/* Included Exams */}
                    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <p
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        Exámenes del plan ({exams.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {exams.map(ex => (
                          <div
                            key={ex.id}
                            className="text-[11px] px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2"
                            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                          >
                            <span className="truncate font-medium">{ex.name}</span>
                            <span className="mono text-[10px] shrink-0" style={{ color: 'var(--primary)' }}>
                              {ex.code}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    {canCreateOrders && (
                      <button
                        type="button"
                        onClick={() => openAssignModal(pkg)}
                        className="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--primary)' }}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Asignar a colaboradores
                      </button>
                    )}
                    {canConfigurePackages && (
                      <button
                        type="button"
                        onClick={() => openEditPackageModal(pkg)}
                        className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer hover:border-[#00529b]"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                        title="Modificar plan / batería"
                      >
                        <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                        Editar
                      </button>
                    )}
                    {canConfigurePackages && (
                      <button
                        type="button"
                        disabled={assignedCount > 0}
                        onClick={() => {
                          if (window.confirm(`¿Eliminar el plan "${pkg.name}"?`)) {
                            deleteExamPackage(pkg.id)
                          }
                        }}
                        className="p-2 rounded-xl border text-red-500 border-red-200 hover:bg-red-500/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title={
                          assignedCount > 0
                            ? 'Ya tiene colaboradores asignados; usa Editar para modificarlo sin borrar historial'
                            : 'Eliminar plan'
                        }
                      >
                        {assignedCount > 0 ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE / ASSIGNED ORDERS */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                type="text"
                value={ordersSearch}
                onChange={e => setOrdersSearch(e.target.value)}
                placeholder="Buscar orden por folio, colaborador, cédula o cargo..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border text-xs outline-none"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>
            <select
              value={ordersPackageFilter}
              onChange={e => setOrdersPackageFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-bold"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              <option value="ALL">Todos los planes ({orders.length})</option>
              {packages.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({orders.filter(o => o.packageId === p.id).length})
                </option>
              ))}
            </select>
          </div>

          <div
            className="rounded-2xl border overflow-hidden"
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
                    <th className="py-3 px-4">Folio / Fecha</th>
                    <th className="py-3 px-3">Colaborador / Cargo</th>
                    <th className="py-3 px-3">Plan / Evaluación</th>
                    <th className="py-3 px-3">Avance Lab</th>
                    <th className="py-3 px-3">Estado</th>
                    {canCreateOrders && <th className="py-3 px-4 text-right">Modificar</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map(o => {
                    const col = db.collaborators.find(c => c.id === o.collaboratorId)
                    const doneCount = o.items.filter(i => i.status === 'COMPLETADO').length
                    const isClosed = o.status === 'EVALUADO_CON_CERTIFICADO'

                    return (
                      <tr
                        key={o.id}
                        className="border-b last:border-b-0"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <td className="py-3 px-4">
                          <p className="mono font-bold" style={{ color: 'var(--primary)' }}>
                            {o.folio}
                          </p>
                          <p
                            className="text-[11px] flex items-center gap-1"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            <Calendar className="w-3 h-3" />
                            {o.scheduledDate}
                          </p>
                          <p
                            className="text-[10px] truncate max-w-[180px]"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            {o.branch}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold">
                            {col ? `${col.nombres} ${col.apellidos}` : o.collaboratorId}
                          </p>
                          <p className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                            {col?.cedula} · {col?.puestoTrabajo}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold">{o.packageName}</p>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${EVALUATION_TYPE_META[o.evaluationType].badgeClass
                                }`}
                            >
                              {EVALUATION_TYPE_META[o.evaluationType].short}
                            </span>
                            <span
                              className="inline-block mono text-[10px] font-bold px-2 py-0.5 rounded-full border"
                              style={{
                                background: 'var(--muted)',
                                borderColor: 'var(--border)',
                                color: 'var(--foreground)',
                              }}
                            >
                              {o.periodLabel ||
                                resolveOrderPeriodKey(
                                  o,
                                  packages.find(p => p.id === o.packageId),
                                )}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${o.items.length ? (doneCount / o.items.length) * 100 : 0}%`,
                                  background: 'var(--accent)',
                                }}
                              />
                            </div>
                            <span className="mono text-[11px] font-bold">
                              {doneCount}/{o.items.length}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${isClosed
                              ? 'badge-apto'
                              : o.status === 'LISTO_PARA_MEDICO'
                                ? 'badge-proceso'
                                : 'badge-pendiente'
                              }`}
                          >
                            {o.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        {canCreateOrders && (
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isClosed ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditOrderModal(o)}
                                    className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:border-[#00529b]"
                                    style={{
                                      background: 'var(--background)',
                                      borderColor: 'var(--border)',
                                    }}
                                    title="Reprogramar fecha o sede"
                                  >
                                    <Edit3 className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                                    Reprogramar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`¿Anular la orden ${o.folio}?`)) {
                                        deleteExamOrder(o.id)
                                      }
                                    }}
                                    className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                                    title="Anular orden"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <span
                                  className="text-[10px] font-semibold flex items-center gap-1 opacity-70"
                                  style={{ color: 'var(--muted-foreground)' }}
                                >
                                  <Lock className="w-3 h-3" />
                                  Cerrada
                                </span>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {filteredOrders.length === 0 && (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                No hay órdenes asignadas en este filtro.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MASTER EXAM CATALOG */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                type="text"
                value={catalogSearch}
                onChange={e => setCatalogSearch(e.target.value)}
                placeholder="Buscar examen por nombre, código o categoría..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border text-xs outline-none"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>
            {currentUser.role === 'superadmin' && (
              <button
                type="button"
                onClick={openNewCatalogExamModal}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                style={{ background: 'var(--primary)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Examen al Catálogo
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredCatalogExams.map(ex => (
              <div
                key={ex.id}
                className="rounded-xl border p-4 flex flex-col justify-between gap-2.5"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="mono text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
                        {ex.code} · {ex.category}
                      </span>
                      <h4 className="font-bold text-sm mt-0.5">{ex.name}</h4>
                    </div>
                    {ex.fastingRequired && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion shrink-0">
                        Ayuno
                      </span>
                    )}
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    <strong>Referencia:</strong> {ex.referenceRange}
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    <strong>Preparación:</strong> {ex.preparation}
                  </p>
                </div>

                {currentUser.role === 'superadmin' && (
                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      onClick={() => openEditCatalogExamModal(ex)}
                      className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:border-[#00529b]"
                      style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}
                    >
                      <Edit3 className="w-3 h-3" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Eliminar el examen "${ex.name}" del catálogo?`)) {
                          deleteExamFromCatalog(ex.id)
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="Eliminar examen del catálogo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN EXAMS TO COLLABORATORS (Plan-locked exams + Collaborator search + No duplicates!) */}
      {orderModalOpen && activeCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="font-display text-lg font-bold">
                  Asignar Exámenes · {getCompanyDisplayName(activeCompany)}
                </h2>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  Elige el plan de exámenes y busca los colaboradores disponibles (sin duplicar el
                  mismo plan).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {packages.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <Layers className="w-9 h-9 mx-auto opacity-35" />
                <p className="text-sm font-bold">Esta empresa todavía no tiene planes creados</p>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  Primero crea al menos un Plan / Batería de exámenes para poder asignarlo a la
                  nómina.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOrderModalOpen(false)
                    openNewPackageModal()
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <Plus className="w-4 h-4" />
                  Crear primer plan
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateOrdersSubmit} className="p-5 space-y-4 overflow-y-auto">
                {/* Step 1: Plan Selection, Period/Year & Schedule */}
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold mb-1">
                        1. Plan / Batería de la Empresa *
                      </label>
                      <select
                        value={selectedPlan?.id ?? ''}
                        onChange={e => setOrderPackageId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs font-semibold"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {packages.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({EVALUATION_TYPE_META[p.evaluationTypes[0] ?? 'INGRESO'].short}{' '}
                            · {PERIODICITY_META[resolvePackagePeriodicity(p)].short} ·{' '}
                            {p.examIds.length} ex.)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Año / Periodo a Evaluar *
                      </label>
                      <select
                        value={activePeriod.key}
                        onChange={e => setOrderPeriodKey(e.target.value)}
                        disabled={periodOptions.length <= 1}
                        className="w-full px-3 py-2 rounded-xl border text-xs font-bold"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--primary)',
                          color: 'var(--primary)',
                        }}
                      >
                        {periodOptions.map(opt => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Only the exams belonging to the selected Plan */}
                  {selectedPlan && (
                    <div
                      className="rounded-xl border p-3 space-y-2"
                      style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold" style={{ color: 'var(--primary)' }}>
                          Exámenes incluidos en este plan ({selectedPlanExams.length})
                        </span>
                        <span style={{ color: 'var(--muted-foreground)' }}>
                          Definidos según el plan seleccionado
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedPlanExams.map(ex => (
                          <span
                            key={ex.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium"
                            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                          >
                            <span className="mono text-[9px] font-bold" style={{ color: 'var(--primary)' }}>
                              {ex.code}
                            </span>
                            <span>{ex.name}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">Fecha Agendamiento</label>
                      <input
                        type="date"
                        value={orderDate}
                        onChange={e => setOrderDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Central / Modalidad Atención
                      </label>
                      <select
                        value={orderBranch}
                        onChange={e => setOrderBranch(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border text-xs"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {clinicBranches.map(b => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Step 2: Searchable Collaborators with Anti-Duplicate Guard */}
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-bold">
                        2. Buscar y Seleccionar Colaborador(es) ({selectedColIds.length} seleccionados)
                      </label>
                      <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                        {availableFilteredCols.length} disponible(s) en{' '}
                        <strong>{activePeriod.label}</strong> ·{' '}
                        {filteredModalCollaborators.length - availableFilteredCols.length} ya
                        tiene(n) este plan asignado en ese periodo
                      </p>
                    </div>
                    {availableFilteredCols.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const allAvailIds = availableFilteredCols.map(c => c.id)
                          const allSelected = allAvailIds.every(id => selectedColIds.includes(id))
                          if (allSelected) {
                            setSelectedColIds(prev => prev.filter(id => !allAvailIds.includes(id)))
                          } else {
                            setSelectedColIds(prev => [...new Set([...prev, ...allAvailIds])])
                          }
                        }}
                        className="text-[11px] font-bold cursor-pointer"
                        style={{ color: 'var(--primary)' }}
                      >
                        {availableFilteredCols.every(c => selectedColIds.includes(c.id))
                          ? 'Desmarcar disponibles'
                          : `Seleccionar disponibles (${availableFilteredCols.length})`}
                      </button>
                    )}
                  </div>

                  {/* Collaborator Search Box */}
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--muted-foreground)' }}
                    />
                    <input
                      type="text"
                      value={colSearch}
                      onChange={e => setColSearch(e.target.value)}
                      placeholder="Buscar colaborador por nombre, cédula, cargo o área..."
                      className="w-full pl-8 pr-8 py-2 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-[#00529b]/25"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                    {colSearch && (
                      <button
                        type="button"
                        onClick={() => setColSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {preselectedAlreadyHasPlan && (
                    <div className="rounded-xl px-3 py-2 text-[11px] font-semibold badge-observacion flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Este colaborador ya tiene asignado el plan{' '}
                        <strong>{selectedPlan?.name}</strong> en el periodo{' '}
                        <strong>{activePeriod.label}</strong> (
                        {existingOrderByColForPlan.get(preselectedCollaboratorId!)?.folio}). Elige
                        el siguiente año/periodo o un plan diferente si deseas asignarle una nueva
                        evaluación.
                      </span>
                    </div>
                  )}

                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto p-2 rounded-xl border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    {filteredModalCollaborators.map(col => {
                      const existingOrd = existingOrderByColForPlan.get(col.id)
                      const alreadyAssigned = Boolean(existingOrd)
                      const checked = !alreadyAssigned && selectedColIds.includes(col.id)

                      return (
                        <label
                          key={col.id}
                          className={`flex items-start gap-2 px-2.5 py-2 rounded-lg text-xs border transition-colors ${alreadyAssigned ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                            }`}
                          style={{
                            background: alreadyAssigned
                              ? 'var(--muted)'
                              : checked
                                ? 'var(--primary-soft)'
                                : 'var(--card)',
                            borderColor: checked ? 'var(--primary)' : 'var(--border)',
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={alreadyAssigned}
                            checked={checked}
                            onChange={() => {
                              if (alreadyAssigned) return
                              setSelectedColIds(prev =>
                                checked ? prev.filter(id => id !== col.id) : [...prev, col.id],
                              )
                            }}
                            className="mt-0.5 accent-[#00529b]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold truncate">
                              {col.nombres} {col.apellidos}
                            </p>
                            <p className="text-[10px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                              <span className="mono">{col.cedula}</span> · {col.puestoTrabajo}
                            </p>
                            {alreadyAssigned && existingOrd && (
                              <span className="inline-block mt-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded badge-observacion">
                                Ya asignado en {activePeriod.key} · {existingOrd.folio}
                              </span>
                            )}
                          </div>
                        </label>
                      )
                    })}
                    {filteredModalCollaborators.length === 0 && (
                      <p className="col-span-2 text-center py-4 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        No se encontraron colaboradores con &ldquo;{colSearch}&rdquo;.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => setOrderModalOpen(false)}
                    className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={selectedColIds.length === 0 || !selectedPlan}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    style={{ background: 'var(--primary)' }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Generar {selectedColIds.length} Orden(es)
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: CREATE OR EDIT COMPANY PACKAGE / PLAN */}
      {pkgModalOpen && activeCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="font-display text-lg font-bold">
                {editingPkg ? 'Editar Plan / Batería' : 'Nuevo Plan / Batería'} ·{' '}
                {getCompanyDisplayName(activeCompany)}
              </h2>
              <button
                type="button"
                onClick={() => setPkgModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePackage} className="p-5 space-y-3.5 overflow-y-auto">
              {editingPkg && editingPkgAssignedOrders.length > 0 && (
                <div className="rounded-xl border p-3 space-y-2 text-xs badge-pendiente">
                  <p className="font-bold">
                    Este plan ya está asignado a {editingPkgAssignedOrders.length} colaborador(es) (
                    {editingPkgPendingOrders.length} pendiente(s) en laboratorio).
                  </p>
                  {editingPkgPendingOrders.length > 0 && (
                    <label className="flex items-start gap-2 text-[11px] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncPendingOrders}
                        onChange={e => setSyncPendingOrders(e.target.checked)}
                        className="mt-0.5 accent-[#00529b]"
                      />
                      <span>
                        Aplicar los cambios de exámenes a las {editingPkgPendingOrders.length}{' '}
                        orden(es) que aún están pendientes en laboratorio (no modifica exámenes ya
                        completados ni certificados emitidos).
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1">Nombre del Plan / Batería *</label>
                <input
                  required
                  value={pkgName}
                  onChange={e => setPkgName(e.target.value)}
                  placeholder="Ej. Plan Periódico 2026 · Planta / Ingreso Operativos"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Observación <span className="font-normal opacity-70">(opcional)</span>
                  </label>
                  <input
                    value={pkgDesc}
                    onChange={e => setPkgDesc(e.target.value)}
                    placeholder="Ej. Campaña anual obligatoria..."
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Cargos sugeridos <span className="font-normal opacity-70">(opcional)</span>
                  </label>
                  <input
                    value={pkgRoles}
                    onChange={e => setPkgRoles(e.target.value)}
                    placeholder="Ej. Operador, Bodeguero"
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Tipo de Evaluación MSP *{' '}
                  <span className="font-normal opacity-75">(selecciona 1)</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['INGRESO', 'PERIODICO', 'REINTEGRO', 'RETIRO'] as const).map(t => {
                    const active = pkgEvalType === t
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setPkgEvalType(t)
                          if (t === 'PERIODICO') {
                            setPkgPeriodicity('ANUAL')
                          } else if (t === 'REINTEGRO') {
                            setPkgPeriodicity('POR_EVENTO')
                          } else {
                            setPkgPeriodicity('UNICA_VEZ')
                          }
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-all"
                        style={{
                          background: active ? 'var(--primary)' : 'var(--background)',
                          color: active ? '#fff' : 'var(--foreground)',
                          borderColor: active ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        {EVALUATION_TYPE_META[t].short}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Periodicidad del Plan *{' '}
                  <span className="font-normal opacity-75">
                    (define cada cuánto se puede volver a asignar el mismo plan al colaborador)
                  </span>
                </label>
                {pkgEvalType === 'PERIODICO' ? (
                  <div className="grid grid-cols-3 gap-2">
                    {(['ANUAL', 'SEMESTRAL', 'TRIMESTRAL'] as const).map(per => {
                      const active = pkgPeriodicity === per
                      return (
                        <button
                          key={per}
                          type="button"
                          onClick={() => setPkgPeriodicity(per)}
                          className="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-all"
                          style={{
                            background: active ? 'var(--accent)' : 'var(--background)',
                            color: active ? '#fff' : 'var(--foreground)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          {PERIODICITY_META[per].label}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div
                    className="px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between"
                    style={{
                      background: 'var(--muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    <span>{PERIODICITY_META[pkgPeriodicity].label}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                    >
                      Automático según {EVALUATION_TYPE_META[pkgEvalType].short}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold">
                    Selecciona Exámenes del Plan ({pkgExamIds.length} seleccionados)
                  </label>
                  {pkgExamIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPkgExamIds([])}
                      className="text-[10px] font-bold cursor-pointer text-red-500"
                    >
                      Limpiar selección
                    </button>
                  )}
                </div>

                {/* Search box for exams */}
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--muted-foreground)' }}
                  />
                  <input
                    type="text"
                    value={pkgExamSearch}
                    onChange={e => setPkgExamSearch(e.target.value)}
                    placeholder="Buscar examen por nombre, código o categoría (ej. glucosa, audiometría, RX)..."
                    className="w-full pl-8 pr-8 py-2 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-[#00529b]/25"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                  {pkgExamSearch && (
                    <button
                      type="button"
                      onClick={() => setPkgExamSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Selected exam chips */}
                {pkgExamIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {pkgExamIds.map(id => {
                      const ex = db.examCatalog.find(e => e.id === id)
                      if (!ex) return null
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                          style={{
                            background: 'var(--primary-soft)',
                            borderColor: 'rgba(0, 82, 155, 0.28)',
                            color: 'var(--primary)',
                          }}
                        >
                          <span className="truncate max-w-[160px]">{ex.name}</span>
                          <button
                            type="button"
                            onClick={() => setPkgExamIds(prev => prev.filter(x => x !== id))}
                            className="hover:opacity-70 cursor-pointer"
                            aria-label={`Quitar ${ex.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      )
                    })}
                  </div>
                )}

                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  {filteredPkgExams.map(ex => {
                    const checked = pkgExamIds.includes(ex.id)
                    return (
                      <label
                        key={ex.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer"
                        style={{
                          background: checked ? 'var(--primary-soft)' : 'var(--card)',
                          borderColor: checked ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setPkgExamIds(prev =>
                                checked ? prev.filter(id => id !== ex.id) : [...prev, ex.id],
                              )
                            }
                            className="accent-[#00529b] shrink-0"
                          />
                          <span className="truncate">{ex.name}</span>
                        </span>
                        <span
                          className="mono text-[9px] shrink-0"
                          style={{ color: 'var(--muted-foreground)' }}
                        >
                          {ex.code}
                        </span>
                      </label>
                    )
                  })}
                  {filteredPkgExams.length === 0 && (
                    <p
                      className="col-span-2 text-center py-4 text-[11px]"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      No se encontraron exámenes para &ldquo;{pkgExamSearch}&rdquo;.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setPkgModalOpen(false)}
                  className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pkgExamIds.length === 0}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  style={{ background: 'var(--primary)' }}
                >
                  <FlaskConical className="w-4 h-4" />
                  {editingPkg ? 'Guardar Cambios' : 'Guardar Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REPROGRAMAR / EDITAR ORDEN YA ASIGNADA */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="font-display text-base font-bold">
                  Reprogramar Orden {editingOrder.folio}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  {editingOrder.packageName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOrderEdit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nueva Fecha de Agendamiento *</label>
                <input
                  type="date"
                  required
                  value={editOrderDate}
                  onChange={e => setEditOrderDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Central / Brigada *</label>
                <select
                  value={editOrderBranch}
                  onChange={e => setEditOrderBranch(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                >
                  {clinicBranches.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Observación (opcional)</label>
                <input
                  value={editOrderNotes}
                  onChange={e => setEditOrderNotes(e.target.value)}
                  placeholder="Ej. Reprogramado por turno nocturno..."
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-4 py-2 rounded-xl border font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold text-white cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NEW CATALOG EXAM */}
      {catalogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="font-display text-lg font-bold">
                {editingCatalogExam ? 'Editar Examen del Catálogo' : 'Nuevo Examen en Catálogo'}
              </h2>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCatalogExam} className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Código *</label>
                  <input
                    required
                    value={newExam.code}
                    onChange={e => setNewExam({ ...newExam, code: e.target.value })}
                    placeholder="LAB-010"
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Categoría</label>
                  <select
                    value={newExam.category}
                    onChange={e =>
                      setNewExam({ ...newExam, category: e.target.value as ExamCategory })
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    {(
                      [
                        'Laboratorio',
                        'Imagenología',
                        'Audiología y Respiratorio',
                        'Oftalmología',
                        'Cardiología',
                        'Toxicología',
                        'Psicología',
                      ] as const
                    ).map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Nombre del Examen *</label>
                <input
                  required
                  value={newExam.name}
                  onChange={e => setNewExam({ ...newExam, name: e.target.value })}
                  placeholder="Ej. Hemoglobina Glicosilada (HbA1c)"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Rango de Referencia</label>
                <input
                  value={newExam.referenceRange}
                  onChange={e => setNewExam({ ...newExam, referenceRange: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Preparación del Paciente</label>
                <input
                  value={newExam.preparation}
                  onChange={e => setNewExam({ ...newExam, preparation: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newExam.fastingRequired}
                  onChange={e => setNewExam({ ...newExam, fastingRequired: e.target.checked })}
                  className="accent-[#00529b]"
                />
                Requiere ayuno previo
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatalogModalOpen(false)}
                  className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  Guardar Examen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
