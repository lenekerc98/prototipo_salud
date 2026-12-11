import { useState } from 'react'
import {
  Building2,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FlaskConical,
  LayoutGrid,
  List,
  MapPin,
  Phone,
  Plus,
  Search,
  Settings2,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { getCompanyDisplayName } from '@/domain/catalogs'
import type { Company, UserAccount } from '@/domain/types'
import { useApp } from '@/app/providers/AppContext'

interface Props {
  currentUser: UserAccount
  onOpenCompanyPayroll: (companyId: string) => void
  onOpenCompanyExams: (companyId: string) => void
}

export function CompaniesView({
  currentUser,
  onOpenCompanyPayroll,
  onOpenCompanyExams,
}: Props) {
  const {
    db,
    clinicBranches,
    addClinicBranch,
    updateClinicBranch,
    deleteClinicBranch,
    addCompany,
    updateCompany,
    deleteCompany,
  } = useApp()

  const EMPTY_FORM: Omit<Company, 'id' | 'createdAt'> = {
    ruc: '',
    razonSocial: '',
    nombreComercial: '',
    ciiu: 'C1020',
    actividadEconomica: '',
    ciudad: 'Guayaquil',
    direccion: '',
    responsableNombre: '',
    responsableCargo: 'Representante Legal / Gerente General',
    responsableCedula: '',
    responsableEmail: '',
    responsableTelefono: '',
    contactoNombre: '',
    contactoEmail: '',
    telefono: '',
    sucursalVeris: clinicBranches[0] ?? 'Central Guayaquil · Kennedy Norte',
    activa: true,
  }

  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>(() => {
    try {
      return localStorage.getItem('salud123.companiesViewMode.v1') === 'LIST' ? 'LIST' : 'GRID'
    } catch {
      return 'GRID'
    }
  })
  const [modalOpen, setModalOpen] = useState(false)

  function updateViewMode(mode: 'GRID' | 'LIST') {
    setViewMode(mode)
    try {
      localStorage.setItem('salud123.companiesViewMode.v1', mode)
    } catch {
      // ignore
    }
  }
  const [editing, setEditing] = useState<Company | null>(null)
  const [form, setForm] = useState<Omit<Company, 'id' | 'createdAt'>>(EMPTY_FORM)

  // Clinic Branches Manager Modal / Drawer
  const [branchesModalOpen, setBranchesModalOpen] = useState(false)
  const [newBranchName, setNewBranchName] = useState('')
  const [editingBranchOld, setEditingBranchOld] = useState<string | null>(null)
  const [editingBranchVal, setEditingBranchVal] = useState('')

  const canManage = currentUser.role === 'superadmin'

  const visibleCompanies = db.companies
    .filter(c =>
      currentUser.role === 'superadmin' || currentUser.companyIds.length === 0
        ? true
        : currentUser.companyIds.includes(c.id),
    )
    .filter(c => {
      const q = search.toLowerCase().trim()
      if (!q) return true
      return (
        (c.nombreComercial ?? '').toLowerCase().includes(q) ||
        c.razonSocial.toLowerCase().includes(q) ||
        c.ruc.includes(q) ||
        c.ciudad.toLowerCase().includes(q) ||
        (c.responsableNombre ?? '').toLowerCase().includes(q)
      )
    })

  function openNew() {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      sucursalVeris: clinicBranches[0] ?? 'Central Guayaquil · Kennedy Norte',
    })
    setModalOpen(true)
  }

  function openEdit(c: Company) {
    setEditing(c)
    setForm({
      ruc: c.ruc,
      razonSocial: c.razonSocial,
      nombreComercial: c.nombreComercial ?? '',
      ciiu: c.ciiu,
      actividadEconomica: c.actividadEconomica,
      ciudad: c.ciudad,
      direccion: c.direccion,
      responsableNombre: c.responsableNombre ?? c.contactoNombre ?? '',
      responsableCargo: c.responsableCargo ?? 'Representante Legal / Gerente',
      responsableCedula: c.responsableCedula ?? '',
      responsableEmail: c.responsableEmail ?? c.contactoEmail ?? '',
      responsableTelefono: c.responsableTelefono ?? c.telefono ?? '',
      contactoNombre: c.contactoNombre,
      contactoEmail: c.contactoEmail,
      telefono: c.telefono,
      sucursalVeris: c.sucursalVeris || clinicBranches[0] || '',
      activa: c.activa,
    })
    setModalOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form.ruc.trim() || !form.razonSocial.trim() || !form.actividadEconomica.trim()) return
    const payload: Omit<Company, 'id' | 'createdAt'> = {
      ...form,
      ruc: form.ruc.trim(),
      razonSocial: form.razonSocial.trim(),
      nombreComercial: form.nombreComercial?.trim() || undefined,
      actividadEconomica: form.actividadEconomica.trim(),
      ciudad: form.ciudad.trim() || 'Guayaquil',
      responsableNombre: form.responsableNombre?.trim() || undefined,
      responsableCargo: form.responsableCargo?.trim() || undefined,
      responsableCedula: form.responsableCedula?.trim() || undefined,
      responsableEmail: form.responsableEmail?.trim() || undefined,
      responsableTelefono: form.responsableTelefono?.trim() || undefined,
      contactoNombre:
        form.contactoNombre.trim() || form.responsableNombre?.trim() || 'Contacto Empresa',
      contactoEmail:
        form.contactoEmail.trim() || form.responsableEmail?.trim() || '',
      telefono:
        form.telefono.trim() || form.responsableTelefono?.trim() || '',
    }
    if (editing) {
      updateCompany({ ...editing, ...payload })
    } else {
      addCompany(payload)
    }
    setModalOpen(false)
  }

  function handleAddBranchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!newBranchName.trim()) return
    addClinicBranch(newBranchName.trim())
    setForm(prev => ({ ...prev, sucursalVeris: newBranchName.trim() }))
    setNewBranchName('')
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Empresas Convenio</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Gestión multi-empresa, responsable de la empresa, contacto RRHH/SSO y centrales de la
            clínica.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setBranchesModalOpen(true)}
              className="px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--primary)',
                color: 'var(--primary)',
              }}
            >
              <Settings2 className="w-4 h-4" />
              Sedes / Centrales de la Clínica ({clinicBranches.length})
            </button>
            <button
              type="button"
              onClick={openNew}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-2 cursor-pointer shadow-xs"
              style={{ background: 'var(--primary)' }}
            >
              <Plus className="w-4 h-4" />
              Nueva Empresa
            </button>
          </div>
        )}
      </div>

      {/* Search Bar & View Mode Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--muted-foreground)' }}
          />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre, razón social, RUC, responsable o ciudad..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#00529b]/25"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          />
        </div>

        <div
          className="inline-flex items-center rounded-xl border p-0.5 self-start sm:self-auto shrink-0"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          role="group"
          aria-label="Cambiar vista de empresas entre cuadrícula y lista"
        >
          <button
            type="button"
            onClick={() => updateViewMode('GRID')}
            className="px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              background: viewMode === 'GRID' ? 'var(--primary)' : 'transparent',
              color: viewMode === 'GRID' ? '#ffffff' : 'var(--muted-foreground)',
            }}
            title="Vista en cuadrícula (Grid)"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => updateViewMode('LIST')}
            className="px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              background: viewMode === 'LIST' ? 'var(--primary)' : 'transparent',
              color: viewMode === 'LIST' ? '#ffffff' : 'var(--muted-foreground)',
            }}
            title="Vista en lista (Tabla)"
          >
            <List className="w-3.5 h-3.5" />
            Lista
          </button>
        </div>
      </div>

      {/* Company List (Table) or Cards (Grid) */}
      {visibleCompanies.length > 0 && viewMode === 'LIST' ? (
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
                  <th className="py-3 px-4">Empresa / RUC</th>
                  <th className="py-3 px-3">Responsable</th>
                  <th className="py-3 px-3">Ciudad / Central</th>
                  <th className="py-3 px-3 text-center">Nómina</th>
                  <th className="py-3 px-3 text-center">Baterías</th>
                  <th className="py-3 px-3 text-center">Certific.</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleCompanies.map(company => {
                  const cols = db.collaborators.filter(c => c.companyId === company.id)
                  const pkgs = db.examPackages.filter(p => p.companyId === company.id)
                  const certs = db.certificates.filter(c => c.companyId === company.id)
                  return (
                    <tr
                      key={company.id}
                      className="border-b last:border-b-0 hover:bg-sky-500/[0.03] transition-colors"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm">{company.razonSocial}</span>
                          <span className="mono text-[10px] font-bold px-2 py-0.5 rounded badge-apto">
                            {company.ciiu}
                          </span>
                        </div>
                        <p className="mono text-[11px] font-semibold" style={{ color: 'var(--primary)' }}>
                          RUC: {company.ruc}
                          {company.nombreComercial?.trim() ? ` · ${company.nombreComercial}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold">
                          {company.responsableNombre || company.contactoNombre || '—'}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {company.responsableTelefono || company.telefono || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium">{company.ciudad}</p>
                        <p className="text-[11px] truncate max-w-[200px]" style={{ color: 'var(--muted-foreground)' }}>
                          {company.sucursalVeris}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-center mono font-bold" style={{ color: 'var(--primary)' }}>
                        {cols.length}
                      </td>
                      <td className="py-3 px-3 text-center mono font-bold" style={{ color: 'var(--accent)' }}>
                        {pkgs.length}
                      </td>
                      <td className="py-3 px-3 text-center mono font-bold text-emerald-600">
                        {certs.length}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onOpenCompanyPayroll(company.id)}
                            className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:border-[#00529b]"
                            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                            Nómina
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenCompanyExams(company.id)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                          >
                            <FlaskConical className="w-3.5 h-3.5" />
                            Exámenes
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(company)}
                                className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                                style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                                title="Editar empresa y responsable"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `¿Eliminar ${getCompanyDisplayName(company)} y todos sus registros de prueba?`,
                                    )
                                  ) {
                                    deleteCompany(company.id)
                                  }
                                }}
                                className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                                title="Eliminar empresa"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleCompanies.map(company => {
          const cols = db.collaborators.filter(c => c.companyId === company.id)
          const pkgs = db.examPackages.filter(p => p.companyId === company.id)
          const certs = db.certificates.filter(c => c.companyId === company.id)
          const pendingOrders = db.examOrders.filter(
            o => o.companyId === company.id && o.status !== 'EVALUADO_CON_CERTIFICADO',
          )

          return (
            <div
              key={company.id}
              className="rounded-2xl border p-5 space-y-4 transition-all hover:shadow-sm"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-base truncate">
                        {company.razonSocial}
                      </h3>
                      <span className="mono text-[10px] font-bold px-2 py-0.5 rounded badge-apto">
                        {company.ciiu}
                      </span>
                    </div>
                    {company.nombreComercial?.trim() && (
                      <p className="text-[11px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                        Nombre comercial: {company.nombreComercial}
                      </p>
                    )}
                    <p className="mono text-[11px] font-semibold mt-0.5" style={{ color: 'var(--primary)' }}>
                      RUC: {company.ruc}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(company)}
                      className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                      title="Editar empresa y responsable"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `¿Eliminar ${getCompanyDisplayName(company)} y todos sus registros de prueba?`,
                          )
                        ) {
                          deleteCompany(company.id)
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="Eliminar empresa"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>
                {company.actividadEconomica}
              </p>

              {/* Responsable de la Empresa Card */}
              <div
                className="rounded-xl border p-3 text-xs space-y-1"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1"
                    style={{ color: 'var(--primary)' }}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Responsable de la Empresa
                  </span>
                  {company.responsableCargo && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-pendiente">
                      {company.responsableCargo}
                    </span>
                  )}
                </div>
                <p className="font-bold text-xs">
                  {company.responsableNombre || company.contactoNombre || 'Sin responsable registrado'}
                  {company.responsableCedula ? (
                    <span className="mono font-normal text-[11px] ml-1.5" style={{ color: 'var(--muted-foreground)' }}>
                      (CI {company.responsableCedula})
                    </span>
                  ) : null}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  Tel: {company.responsableTelefono || company.telefono || '—'} · Email:{' '}
                  {company.responsableEmail || company.contactoEmail || '—'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    {company.ciudad} · {company.sucursalVeris}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    RRHH/SSO: {company.contactoNombre} ({company.telefono})
                  </span>
                </div>
              </div>

              {/* Metrics Strip */}
              <div
                className="grid grid-cols-4 gap-2 rounded-xl p-3 text-center border"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div>
                  <p className="mono text-base font-bold" style={{ color: 'var(--primary)' }}>
                    {cols.length}
                  </p>
                  <p className="text-[10px] font-medium" style={{ color: 'var(--muted-foreground)' }}>
                    Nómina
                  </p>
                </div>
                <div>
                  <p className="mono text-base font-bold" style={{ color: 'var(--accent)' }}>
                    {pkgs.length}
                  </p>
                  <p className="text-[10px] font-medium" style={{ color: 'var(--muted-foreground)' }}>
                    Baterías
                  </p>
                </div>
                <div>
                  <p className="mono text-base font-bold text-amber-600">{pendingOrders.length}</p>
                  <p className="text-[10px] font-medium" style={{ color: 'var(--muted-foreground)' }}>
                    En curso
                  </p>
                </div>
                <div>
                  <p className="mono text-base font-bold text-emerald-600">{certs.length}</p>
                  <p className="text-[10px] font-medium" style={{ color: 'var(--muted-foreground)' }}>
                    Certific.
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenCompanyPayroll(company.id)}
                  className="flex-1 py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:border-[#00529b]"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                  Gestionar Nómina
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCompanyExams(company.id)}
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
                  style={{ background: 'var(--primary)' }}
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  Exámenes por Empresa
                </button>
              </div>
            </div>
          )
        })}
      </div>
      )}

      {visibleCompanies.length === 0 && (
        <div
          className="rounded-2xl border p-10 text-center space-y-2"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <Users className="w-8 h-8 mx-auto opacity-40" />
          <p className="text-sm font-bold">No se encontraron empresas</p>
          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
            Prueba ajustando el filtro o crea una nueva empresa convenio.
          </p>
        </div>
      )}

      {/* Modal Create/Edit Company */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="font-display text-lg font-bold">
                {editing ? 'Editar Empresa Convenio' : 'Registrar Nueva Empresa'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">RUC *</label>
                  <input
                    required
                    value={form.ruc}
                    onChange={e => setForm({ ...form, ruc: e.target.value })}
                    placeholder="0991784521001"
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Código CIIU *</label>
                  <input
                    required
                    value={form.ciiu}
                    onChange={e => setForm({ ...form, ciiu: e.target.value })}
                    placeholder="C1020"
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Razón Social *</label>
                  <input
                    required
                    value={form.razonSocial}
                    onChange={e => setForm({ ...form, razonSocial: e.target.value })}
                    placeholder="Ej. INDUSTRIAS DEL PACÍFICO S.A."
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Nombre Comercial <span className="font-normal opacity-70">(opcional)</span>
                  </label>
                  <input
                    value={form.nombreComercial ?? ''}
                    onChange={e => setForm({ ...form, nombreComercial: e.target.value })}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Actividad Económica *</label>
                <input
                  required
                  value={form.actividadEconomica}
                  onChange={e => setForm({ ...form, actividadEconomica: e.target.value })}
                  placeholder="Procesamiento industrial, logística, construcción..."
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
                  <label className="block text-xs font-semibold mb-1">Ciudad</label>
                  <input
                    value={form.ciudad}
                    onChange={e => setForm({ ...form, ciudad: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold">
                      Central / Sede de la Clínica Asignada
                    </label>
                    <button
                      type="button"
                      onClick={() => setBranchesModalOpen(true)}
                      className="text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--primary)' }}
                    >
                      <Settings2 className="w-3 h-3" />
                      Editar sedes
                    </button>
                  </div>
                  <select
                    value={form.sucursalVeris}
                    onChange={e => setForm({ ...form, sucursalVeris: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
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

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Dirección del Establecimiento (Empresa)
                </label>
                <input
                  value={form.direccion}
                  onChange={e => setForm({ ...form, direccion: e.target.value })}
                  placeholder="Ej. Sauces 5 Mz 249 / Vía a Daule Km 12.5"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>

              {/* NEW SECTION: Responsable de la Empresa (Representante Legal / Gerente) */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <p
                  className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5"
                  style={{ color: 'var(--primary)' }}
                >
                  <UserCheck className="w-4 h-4" />
                  Datos del Responsable de la Empresa (Representante / Titular)
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">
                      Nombre Completo del Responsable *
                    </label>
                    <input
                      required
                      value={form.responsableNombre ?? ''}
                      onChange={e => setForm({ ...form, responsableNombre: e.target.value })}
                      placeholder="Ej. Ing. Leneker Neil Cedeño Zambrano"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Cédula / ID</label>
                    <input
                      value={form.responsableCedula ?? ''}
                      onChange={e => setForm({ ...form, responsableCedula: e.target.value })}
                      placeholder="0956377444"
                      className="w-full px-3 py-2 rounded-xl border text-sm mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Cargo del Responsable</label>
                    <input
                      value={form.responsableCargo ?? ''}
                      onChange={e => setForm({ ...form, responsableCargo: e.target.value })}
                      placeholder="Gerente General / Rep. Legal"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Correo del Responsable</label>
                    <input
                      type="email"
                      value={form.responsableEmail ?? ''}
                      onChange={e => setForm({ ...form, responsableEmail: e.target.value })}
                      placeholder="gerencia@empresa.ec"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Teléfono Responsable</label>
                    <input
                      value={form.responsableTelefono ?? ''}
                      onChange={e => setForm({ ...form, responsableTelefono: e.target.value })}
                      placeholder="0991234567"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Contacto Operativo RRHH / SSO */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
                  Contacto Operativo RRHH / Seguridad y Salud Ocupacional (Opcional si es el mismo
                  responsable)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Contacto RRHH/SSO</label>
                    <input
                      value={form.contactoNombre}
                      onChange={e => setForm({ ...form, contactoNombre: e.target.value })}
                      placeholder="Ej. Nicole Arévalo"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Email Contacto</label>
                    <input
                      type="email"
                      value={form.contactoEmail}
                      onChange={e => setForm({ ...form, contactoEmail: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Teléfono Contacto</label>
                    <input
                      value={form.telefono}
                      onChange={e => setForm({ ...form, telefono: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
                  <CheckCircle2 className="w-4 h-4" />
                  {editing ? 'Guardar cambios' : 'Registrar empresa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manage Clinic Branches (Sedes / Centrales de la Clínica) */}
      {branchesModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="font-display text-base font-bold">
                  Editar Sedes / Centrales de la Clínica
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  Personaliza los nombres y direcciones de tus sedes o consultorios médicos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBranchesModalOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <form onSubmit={handleAddBranchSubmit} className="flex gap-2">
                <input
                  value={newBranchName}
                  onChange={e => setNewBranchName(e.target.value)}
                  placeholder="Agregar nueva sede (ej. Consultorio Central · Urdesa / Kennedy)..."
                  className="flex-1 px-3 py-2 rounded-xl border text-xs"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ background: 'var(--primary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Añadir Sede
                </button>
              </form>

              <div className="space-y-2">
                {clinicBranches.map(branch => {
                  const isEditingThis = editingBranchOld === branch
                  return (
                    <div
                      key={branch}
                      className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                    >
                      {isEditingThis ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            value={editingBranchVal}
                            onChange={e => setEditingBranchVal(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs"
                            style={{
                              background: 'var(--card)',
                              borderColor: 'var(--primary)',
                              color: 'var(--foreground)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              updateClinicBranch(branch, editingBranchVal)
                              if (form.sucursalVeris === branch && editingBranchVal.trim()) {
                                setForm(prev => ({
                                  ...prev,
                                  sucursalVeris: editingBranchVal.trim(),
                                }))
                              }
                              setEditingBranchOld(null)
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingBranchOld(null)}
                            className="px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="font-semibold truncate">{branch}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBranchOld(branch)
                                setEditingBranchVal(branch)
                              }}
                              className="p-1.5 rounded-lg border hover:border-[#00529b] cursor-pointer"
                              style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}
                              title="Renombrar sede"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={clinicBranches.length <= 1}
                              onClick={() => deleteClinicBranch(branch)}
                              className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer disabled:opacity-40"
                              title="Eliminar sede"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div
              className="px-5 py-3 border-t flex justify-end"
              style={{ borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setBranchesModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
