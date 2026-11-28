import { useState } from 'react'
import {
  Building2,
  Edit3,
  FileSpreadsheet,
  FlaskConical,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  X,
  CheckCircle2,
} from 'lucide-react'
import { getCompanyDisplayName, VERIS_BRANCHES } from '@/domain/catalogs'
import type { Company, UserAccount } from '@/domain/types'
import { useApp } from '@/store/AppContext'

interface Props {
  currentUser: UserAccount
  onOpenCompanyPayroll: (companyId: string) => void
  onOpenCompanyExams: (companyId: string) => void
}

const EMPTY_FORM: Omit<Company, 'id' | 'createdAt'> = {
  ruc: '',
  razonSocial: '',
  nombreComercial: '',
  ciiu: 'C1020',
  actividadEconomica: '',
  ciudad: 'Guayaquil',
  direccion: '',
  contactoNombre: '',
  contactoEmail: '',
  telefono: '',
  sucursalVeris: VERIS_BRANCHES[0],
  activa: true,
}

export function CompaniesView({
  currentUser,
  onOpenCompanyPayroll,
  onOpenCompanyExams,
}: Props) {
  const { db, addCompany, updateCompany, deleteCompany } = useApp()
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Company | null>(null)
  const [form, setForm] = useState<Omit<Company, 'id' | 'createdAt'>>(EMPTY_FORM)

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
        c.ciudad.toLowerCase().includes(q)
      )
    })

  function openNew() {
    setEditing(null)
    setForm(EMPTY_FORM)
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
      contactoNombre: c.contactoNombre,
      contactoEmail: c.contactoEmail,
      telefono: c.telefono,
      sucursalVeris: c.sucursalVeris,
      activa: c.activa,
    })
    setModalOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form.ruc.trim() || !form.razonSocial.trim() || !form.actividadEconomica.trim()) return
    const payload = {
      ...form,
      ruc: form.ruc.trim(),
      razonSocial: form.razonSocial.trim(),
      nombreComercial: form.nombreComercial?.trim() || undefined,
      actividadEconomica: form.actividadEconomica.trim(),
      ciudad: form.ciudad.trim() || 'Guayaquil',
    }
    if (editing) {
      updateCompany({ ...editing, ...payload })
    } else {
      addCompany(payload)
    }
    setModalOpen(false)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Empresas Convenio</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Gestión multi-empresa, RUC, actividad CIIU, convenios de exámenes y nóminas activas.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-2 cursor-pointer shadow-xs self-start sm:self-auto"
            style={{ background: 'var(--primary)' }}
          >
            <Plus className="w-4 h-4" />
            Nueva Empresa
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search
          className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
          style={{ color: 'var(--muted-foreground)' }}
        />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por nombre, razón social, RUC o ciudad..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#00529b]/25"
          style={{
            background: 'var(--card)',
            borderColor: 'var(--border)',
            color: 'var(--foreground)',
          }}
        />
      </div>

      {/* Company Cards Grid */}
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
                      title="Editar empresa"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    {company.ciudad} · {company.sucursalVeris.split('·')[0].trim()}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    {company.contactoNombre} ({company.telefono})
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
            className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden"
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

            <form onSubmit={handleSave} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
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
                  <label className="block text-xs font-semibold mb-1">Central Salud123 Asignada</label>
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
                    {VERIS_BRANCHES.map(b => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Dirección del Establecimiento</label>
                <input
                  value={form.direccion}
                  onChange={e => setForm({ ...form, direccion: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Contacto RRHH/SSO</label>
                  <input
                    value={form.contactoNombre}
                    onChange={e => setForm({ ...form, contactoNombre: e.target.value })}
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
                  <label className="block text-xs font-semibold mb-1">Teléfono</label>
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
    </div>
  )
}
