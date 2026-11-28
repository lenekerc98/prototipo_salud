import { useMemo, useState } from 'react'
import {
  Calendar,
  CheckCircle2,
  ClipboardPlus,
  FlaskConical,
  Layers,
  Plus,
  Trash2,
  X,
  AlertCircle,
  Send,
} from 'lucide-react'
import { EVALUATION_TYPE_META, getCompanyDisplayName, VERIS_BRANCHES } from '@/domain/catalogs'
import type {
  CompanyExamPackage,
  EvaluationType,
  ExamCategory,
  UserAccount,
} from '@/domain/types'
import { useApp } from '@/store/AppContext'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
  preselectedCollaboratorId?: string
}

export function CompanyExamsView({
  currentUser,
  initialCompanyId,
  preselectedCollaboratorId,
}: Props) {
  const {
    db,
    addExamPackage,
    deleteExamPackage,
    createExamOrder,
    deleteExamOrder,
    addExamToCatalog,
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

  // Order assignment modal
  const [orderModalOpen, setOrderModalOpen] = useState(Boolean(preselectedCollaboratorId))
  const [selectedColIds, setSelectedColIds] = useState<string[]>(
    preselectedCollaboratorId ? [preselectedCollaboratorId] : [],
  )
  const [orderEvalType, setOrderEvalType] = useState<EvaluationType>('INGRESO')
  const [orderPackageId, setOrderPackageId] = useState<string>('')
  const [customExamIds, setCustomExamIds] = useState<string[]>([])
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10))
  const [orderBranch, setOrderBranch] = useState(VERIS_BRANCHES[0])

  // Package creation modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false)
  const [pkgName, setPkgName] = useState('')
  const [pkgDesc, setPkgDesc] = useState('')
  const [pkgRoles, setPkgRoles] = useState('')
  const [pkgEvalTypes, setPkgEvalTypes] = useState<EvaluationType[]>(['INGRESO', 'PERIODICO'])
  const [pkgExamIds, setPkgExamIds] = useState<string[]>(['ex-bio', 'ex-glu', 'ex-opt'])

  // New Catalog Exam modal (Superadmin)
  const [catalogModalOpen, setCatalogModalOpen] = useState(false)
  const [newExam, setNewExam] = useState({
    code: '',
    name: '',
    category: 'Laboratorio' as ExamCategory,
    priceUsd: 15,
    fastingRequired: false,
    preparation: 'Sin preparación especial.',
    referenceRange: 'Dentro de parámetros normales',
  })

  const activeCompanyId = allowedCompanies.some(c => c.id === selectedCompanyId)
    ? selectedCompanyId
    : allowedCompanies[0]?.id ?? ''
  const activeCompany = allowedCompanies.find(c => c.id === activeCompanyId)

  const packages = db.examPackages.filter(p => p.companyId === activeCompanyId)
  const collaborators = db.collaborators.filter(c => c.companyId === activeCompanyId)
  const orders = db.examOrders.filter(o => o.companyId === activeCompanyId)

  const canConfigurePackages =
    currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa'
  const canCreateOrders =
    currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa'

  function calcPackageTotal(examIds: string[]): number {
    return examIds.reduce((sum, id) => {
      const ex = db.examCatalog.find(e => e.id === id)
      return sum + (ex?.priceUsd ?? 0)
    }, 0)
  }

  function openAssignModal(pkg?: CompanyExamPackage) {
    const chosen = pkg ?? packages[0]
    setOrderPackageId(chosen?.id ?? 'custom')
    setCustomExamIds(chosen ? [...chosen.examIds] : ['ex-bio', 'ex-glu', 'ex-opt'])
    setOrderBranch(activeCompany?.sucursalVeris ?? VERIS_BRANCHES[0])
    if (selectedColIds.length === 0 && collaborators[0]) {
      setSelectedColIds([collaborators[0].id])
    }
    setOrderModalOpen(true)
  }

  function handlePackageSelectChange(pkgId: string) {
    setOrderPackageId(pkgId)
    const found = packages.find(p => p.id === pkgId)
    if (found) {
      setCustomExamIds([...found.examIds])
    }
  }

  function handleCreateOrdersSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!activeCompanyId || selectedColIds.length === 0 || customExamIds.length === 0) return
    const pkg = packages.find(p => p.id === orderPackageId)
    for (const colId of selectedColIds) {
      createExamOrder({
        companyId: activeCompanyId,
        collaboratorId: colId,
        evaluationType: orderEvalType,
        packageId: pkg?.id,
        packageName: pkg ? pkg.name : `Batería personalizada (${customExamIds.length} exámenes)`,
        examIds: customExamIds,
        scheduledDate: orderDate,
        branch: orderBranch,
      })
    }
    setOrderModalOpen(false)
    setSelectedColIds([])
    setSubTab('orders')
  }

  function handleSavePackage(e: React.FormEvent) {
    e.preventDefault()
    if (!activeCompanyId || !pkgName.trim() || pkgExamIds.length === 0) return
    addExamPackage({
      companyId: activeCompanyId,
      name: pkgName.trim(),
      description: pkgDesc.trim() || 'Batería ocupacional configurada para la empresa.',
      targetRoles: pkgRoles
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      evaluationTypes: pkgEvalTypes.length > 0 ? pkgEvalTypes : ['INGRESO', 'PERIODICO'],
      examIds: pkgExamIds,
      active: true,
    })
    setPkgModalOpen(false)
    setPkgName('')
    setPkgDesc('')
    setPkgRoles('')
  }

  function handleSaveCatalogExam(e: React.FormEvent) {
    e.preventDefault()
    if (!newExam.code.trim() || !newExam.name.trim()) return
    addExamToCatalog(newExam)
    setCatalogModalOpen(false)
    setNewExam({
      code: '',
      name: '',
      category: 'Laboratorio',
      priceUsd: 15,
      fastingRequired: false,
      preparation: 'Sin preparación especial.',
      referenceRange: 'Dentro de parámetros normales',
    })
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Exámenes por Empresa</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Define baterías por cargo y riesgo laboral, asigna órdenes a la nómina y consulta el
            catálogo clínico Salud123.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeCompanyId}
            onChange={e => setSelectedCompanyId(e.target.value)}
            disabled={allowedCompanies.length <= 1}
            className="px-3 py-2 rounded-xl border text-xs font-bold"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          >
            {allowedCompanies.map(c => (
              <option key={c.id} value={c.id}>
                {getCompanyDisplayName(c)}
              </option>
            ))}
          </select>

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
          { id: 'packages', label: `Baterías de ${getCompanyDisplayName(activeCompany) || 'Empresa'} (${packages.length})` },
          { id: 'orders', label: `Órdenes Emitidas (${orders.length})` },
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

      {/* TAB 1: PACKAGES PER COMPANY */}
      {subTab === 'packages' && (
        <div className="space-y-4">
          {canConfigurePackages && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPkgModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--primary)',
                  color: 'var(--primary)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Crear Batería para {getCompanyDisplayName(activeCompany)}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {packages.map(pkg => {
              const exams = pkg.examIds
                .map(id => db.examCatalog.find(e => e.id === id))
                .filter((x): x is NonNullable<typeof x> => Boolean(x))
              const total = calcPackageTotal(pkg.examIds)
              const needsFasting = exams.some(e => e.fastingRequired)

              return (
                <div
                  key={pkg.id}
                  className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Layers className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-display font-bold text-base">{pkg.name}</h3>
                          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                            {pkg.description}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="mono text-base font-extrabold" style={{ color: 'var(--primary)' }}>
                          ${total.toFixed(0)}
                        </p>
                        <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                          tarifa conv.
                        </p>
                      </div>
                    </div>

                    {/* Applicable evaluation types & roles */}
                    <div className="flex flex-wrap gap-1.5">
                      {pkg.evaluationTypes.map(et => (
                        <span
                          key={et}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${EVALUATION_TYPE_META[et].badgeClass}`}
                        >
                          {EVALUATION_TYPE_META[et].short}
                        </span>
                      ))}
                      {needsFasting && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          Requiere ayuno
                        </span>
                      )}
                    </div>

                    {pkg.targetRoles.length > 0 && (
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        <strong>Cargos objetivo:</strong> {pkg.targetRoles.join(' · ')}
                      </p>
                    )}

                    {/* Included Exams */}
                    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <p
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        Exámenes incluidos ({exams.length})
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
                        Asignar esta batería a colaboradores
                      </button>
                    )}
                    {canConfigurePackages && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`¿Eliminar la batería "${pkg.name}"?`)) {
                            deleteExamPackage(pkg.id)
                          }
                        }}
                        className="p-2 rounded-xl border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                        title="Eliminar batería"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE ORDERS */}
      {subTab === 'orders' && (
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
                  <th className="py-3 px-3">Colaborador</th>
                  <th className="py-3 px-3">Batería / Tipo</th>
                  <th className="py-3 px-3">Avance Lab</th>
                  <th className="py-3 px-3">Estado Flujo</th>
                  {canCreateOrders && <th className="py-3 px-4 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {orders.map(o => {
                  const col = db.collaborators.find(c => c.id === o.collaboratorId)
                  const doneCount = o.items.filter(i => i.status === 'COMPLETADO').length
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
                        <p className="text-[11px] flex items-center gap-1" style={{ color: 'var(--muted-foreground)' }}>
                          <Calendar className="w-3 h-3" />
                          {o.scheduledDate}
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
                        <span
                          className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            EVALUATION_TYPE_META[o.evaluationType].badgeClass
                          }`}
                        >
                          {EVALUATION_TYPE_META[o.evaluationType].short}
                        </span>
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
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            o.status === 'EVALUADO_CON_CERTIFICADO'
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
                        <td className="py-3 px-4 text-right">
                          {o.status !== 'EVALUADO_CON_CERTIFICADO' && (
                            <button
                              type="button"
                              onClick={() => deleteExamOrder(o.id)}
                              className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                              title="Cancelar orden"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {orders.length === 0 && (
            <div className="p-8 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
              No hay órdenes emitidas para esta empresa.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MASTER EXAM CATALOG */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          {currentUser.role === 'superadmin' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setCatalogModalOpen(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Examen al Catálogo
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {db.examCatalog.map(ex => (
              <div
                key={ex.id}
                className="rounded-xl border p-4 space-y-2"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="mono text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
                      {ex.code} · {ex.category}
                    </span>
                    <h4 className="font-bold text-sm mt-0.5">{ex.name}</h4>
                  </div>
                  <span className="mono text-sm font-extrabold" style={{ color: 'var(--accent)' }}>
                    ${ex.priceUsd}
                  </span>
                </div>
                <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  <strong>Referencia:</strong> {ex.referenceRange}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  <strong>Preparación:</strong> {ex.preparation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN EXAMS TO COLLABORATORS */}
      {orderModalOpen && activeCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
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
                  Selecciona colaboradores y la batería o exámenes individuales a enviar a laboratorio.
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

            <form onSubmit={handleCreateOrdersSubmit} className="p-5 space-y-4 overflow-y-auto">
              {/* Step 1: Collaborators */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold">
                    1. Selecciona Colaborador(es) ({selectedColIds.length})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedColIds(
                        selectedColIds.length === collaborators.length
                          ? []
                          : collaborators.map(c => c.id),
                      )
                    }
                    className="text-[11px] font-bold cursor-pointer"
                    style={{ color: 'var(--primary)' }}
                  >
                    {selectedColIds.length === collaborators.length
                      ? 'Desmarcar todos'
                      : 'Seleccionar toda la nómina'}
                  </button>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  {collaborators.map(col => {
                    const checked = selectedColIds.includes(col.id)
                    return (
                      <label
                        key={col.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer text-xs border"
                        style={{
                          background: checked ? 'var(--primary-soft)' : 'var(--card)',
                          borderColor: checked ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedColIds(prev =>
                              checked ? prev.filter(id => id !== col.id) : [...prev, col.id],
                            )
                          }
                          className="accent-[#00529b]"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {col.nombres} {col.apellidos}
                          </p>
                          <p className="text-[10px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                            {col.puestoTrabajo} · {col.estadoLaboral}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>

              {/* Step 2: Evaluation Type, Package, Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">2. Tipo Evaluación MSP</label>
                  <select
                    value={orderEvalType}
                    onChange={e => setOrderEvalType(e.target.value as EvaluationType)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    {(['INGRESO', 'PERIODICO', 'REINTEGRO', 'RETIRO'] as const).map(t => (
                      <option key={t} value={t}>
                        {EVALUATION_TYPE_META[t].short}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Batería Base</label>
                  <select
                    value={orderPackageId}
                    onChange={e => handlePackageSelectChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    {packages.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    <option value="custom">Personalizado</option>
                  </select>
                </div>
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
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Central / Modalidad Atención</label>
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
                  {VERIS_BRANCHES.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Individual Exams Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-bold">
                    3. Exámenes incluidos ({customExamIds.length})
                  </label>
                  <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                    Est. ${calcPackageTotal(customExamIds).toFixed(0)} / colaborador
                  </span>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  {db.examCatalog.map(ex => {
                    const checked = customExamIds.includes(ex.id)
                    return (
                      <label
                        key={ex.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer"
                        style={{
                          background: checked ? 'var(--accent-soft)' : 'var(--card)',
                          borderColor: checked ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCustomExamIds(prev =>
                                checked ? prev.filter(id => id !== ex.id) : [...prev, ex.id],
                              )
                            }
                            className="accent-[#00a3a6]"
                          />
                          <span className="truncate font-medium">{ex.name}</span>
                        </span>
                        <span className="mono text-[10px] shrink-0">${ex.priceUsd}</span>
                      </label>
                    )
                  })}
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
                  disabled={selectedColIds.length === 0 || customExamIds.length === 0}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  style={{ background: 'var(--primary)' }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Generar {selectedColIds.length} Orden(es)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE COMPANY PACKAGE */}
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
                Nueva Batería · {getCompanyDisplayName(activeCompany)}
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
              <div>
                <label className="block text-xs font-bold mb-1">Nombre de la Batería *</label>
                <input
                  required
                  value={pkgName}
                  onChange={e => setPkgName(e.target.value)}
                  placeholder="Ej. Batería Operativo Cuartos Fríos"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Descripción / Protocolo</label>
                <input
                  value={pkgDesc}
                  onChange={e => setPkgDesc(e.target.value)}
                  placeholder="Aplica según matriz de riesgos del puesto..."
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  Cargos objetivo (separados por coma)
                </label>
                <input
                  value={pkgRoles}
                  onChange={e => setPkgRoles(e.target.value)}
                  placeholder="Operador, Supervisor, Bodeguero"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  Tipos de Evaluación MSP aplicables
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['INGRESO', 'PERIODICO', 'REINTEGRO', 'RETIRO'] as const).map(t => {
                    const active = pkgEvalTypes.includes(t)
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setPkgEvalTypes(prev =>
                            active ? prev.filter(x => x !== t) : [...prev, t],
                          )
                        }
                        className="px-3 py-1 rounded-full text-xs font-bold border cursor-pointer"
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
                  Selecciona Exámenes ({pkgExamIds.length}) · Total ${calcPackageTotal(pkgExamIds)}
                </label>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  {db.examCatalog.map(ex => {
                    const checked = pkgExamIds.includes(ex.id)
                    return (
                      <label
                        key={ex.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer"
                        style={{
                          background: checked ? 'var(--primary-soft)' : 'var(--card)',
                          borderColor: checked ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setPkgExamIds(prev =>
                              checked ? prev.filter(id => id !== ex.id) : [...prev, ex.id],
                            )
                          }
                          className="accent-[#00529b]"
                        />
                        <span className="truncate">{ex.name}</span>
                      </label>
                    )
                  })}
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
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <FlaskConical className="w-4 h-4" />
                  Guardar Batería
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
              <h2 className="font-display text-lg font-bold">Nuevo Examen en Catálogo</h2>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCatalogExam} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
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
                  <label className="block text-xs font-bold mb-1">Precio USD *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newExam.priceUsd}
                    onChange={e => setNewExam({ ...newExam, priceUsd: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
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
