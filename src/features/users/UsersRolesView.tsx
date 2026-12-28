import { useState } from 'react'
import { CheckCircle2, Edit3, Plus, Shield, Trash2, UserCog, X } from 'lucide-react'
import {
  APP_MODULES_CATALOG,
  getCompanyDisplayName,
  getRoleMeta,
  isCompanyScopedRole,
  isMedicalRole,
} from '@/domain/catalogs'
import type { AppModuleId, RoleDefinition, UserAccount, UserRole } from '@/domain/types'
import { useApp } from '@/app/providers/AppContext'

const ROLE_COLOR_PRESETS = [
  { label: 'Azul Clínico', color: '#00529b', bg: 'rgba(0, 82, 155, 0.10)', border: 'rgba(0, 82, 155, 0.30)' },
  { label: 'Turquesa Médico', color: '#0d9488', bg: 'rgba(13, 148, 136, 0.10)', border: 'rgba(13, 148, 136, 0.30)' },
  { label: 'Violeta Laboratorio', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)', border: 'rgba(124, 58, 237, 0.30)' },
  { label: 'Ámbar Empresarial', color: '#d97706', bg: 'rgba(217, 119, 6, 0.10)', border: 'rgba(217, 119, 6, 0.32)' },
  { label: 'Celeste Auditoría', color: '#0284c7', bg: 'rgba(2, 132, 199, 0.10)', border: 'rgba(2, 132, 199, 0.30)' },
  { label: 'Verde Operativo', color: '#16a34a', bg: 'rgba(22, 163, 74, 0.10)', border: 'rgba(22, 163, 74, 0.30)' },
  { label: 'Rosa Enfermería', color: '#db2777', bg: 'rgba(219, 39, 119, 0.10)', border: 'rgba(219, 39, 119, 0.30)' },
]

export function UsersRolesView({ currentUser }: { currentUser: UserAccount }) {
  const {
    db,
    rolesCatalog,
    addUser,
    updateUser,
    deleteUser,
    addRole,
    updateRole,
    deleteRole,
  } = useApp()

  // User Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: 'demo123',
    role: 'admin_empresa' as UserRole,
    companyId: db.companies[0]?.id ?? '',
    companyIds: db.companies.slice(0, 2).map(c => c.id),
    specialty: '',
    mspRegistration: '',
  })

  // Role Create / Edit Modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null)
  const [roleForm, setRoleForm] = useState<{
    label: string
    shortLabel: string
    desc: string
    color: string
    modules: AppModuleId[]
  }>({
    label: '',
    shortLabel: '',
    desc: '',
    color: ROLE_COLOR_PRESETS[0].color,
    modules: ['dashboard', 'payroll', 'certificates'],
  })

  function openNewUser() {
    setEditingUser(null)
    setForm({
      name: '',
      email: '',
      password: 'demo123',
      role: 'admin_empresa',
      companyId: db.companies[0]?.id ?? '',
      companyIds: db.companies.slice(0, 2).map(c => c.id),
      specialty: '',
      mspRegistration: '',
    })
    setModalOpen(true)
  }

  function openEditUser(user: UserAccount) {
    setEditingUser(user)
    setForm({
      name: user.name,
      email: user.email,
      password: user.password,
      role: user.role,
      companyId: user.companyIds[0] ?? db.companies[0]?.id ?? '',
      companyIds:
        user.companyIds.length > 0
          ? [...user.companyIds]
          : db.companies.slice(0, 2).map(c => c.id),
      specialty: user.specialty ?? '',
      mspRegistration: user.mspRegistration ?? '',
    })
    setModalOpen(true)
  }

  function toggleFormCompany(compId: string) {
    setForm(prev => {
      const exists = prev.companyIds.includes(compId)
      if (exists && prev.companyIds.length <= 1) return prev
      const nextIds = exists
        ? prev.companyIds.filter(id => id !== compId)
        : [...prev.companyIds, compId]
      return {
        ...prev,
        companyIds: nextIds,
        companyId: nextIds[0] ?? prev.companyId,
      }
    })
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim() || !form.email.trim()) return
    const selectedCompany = db.companies.find(c => c.id === form.companyId)
    const isScoped = isCompanyScopedRole(form.role)
    const assignedCompanyIds =
      form.role === 'medico_multiempresa'
        ? form.companyIds.length > 0
          ? form.companyIds
          : form.companyId
            ? [form.companyId]
            : []
        : isScoped && form.companyId
          ? [form.companyId]
          : form.role === 'superadmin'
            ? []
            : db.companies.map(c => c.id)

    const assignedNames = assignedCompanyIds
      .map(id => getCompanyDisplayName(db.companies.find(c => c.id === id)))
      .filter(Boolean)

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password || 'demo123',
      role: form.role,
      companyIds: assignedCompanyIds,
      companyName:
        form.role === 'medico_multiempresa'
          ? assignedNames.length > 1
            ? `${assignedNames[0]} (+${assignedNames.length - 1})`
            : assignedNames[0]
          : isScoped
            ? getCompanyDisplayName(selectedCompany)
            : undefined,
      specialty: isMedicalRole(form.role)
        ? form.specialty ||
          (form.role === 'medico_multiempresa'
            ? 'Médico Ocupacional Delegado Multi-Empresa'
            : form.role === 'medico_empresa'
              ? 'Médico Ocupacional Delegado de Empresa'
              : 'Medicina Ocupacional')
        : undefined,
      mspRegistration: isMedicalRole(form.role)
        ? form.mspRegistration || 'MSP-2026-9901'
        : undefined,
      active: editingUser ? editingUser.active : true,
    }
    if (editingUser) {
      updateUser({ ...editingUser, ...payload })
    } else {
      addUser(payload)
    }
    setModalOpen(false)
    setEditingUser(null)
  }

  function openNewRoleModal() {
    setEditingRole(null)
    setRoleForm({
      label: '',
      shortLabel: '',
      desc: '',
      color: ROLE_COLOR_PRESETS[5].color,
      modules: ['dashboard', 'payroll', 'lab'],
    })
    setRoleModalOpen(true)
  }

  function openEditRoleModal(role: RoleDefinition) {
    setEditingRole(role)
    setRoleForm({
      label: role.label,
      shortLabel: role.shortLabel,
      desc: role.desc,
      color: role.color,
      modules: [...role.modules],
    })
    setRoleModalOpen(true)
  }

  function toggleRoleModule(modId: AppModuleId) {
    setRoleForm(prev => {
      const exists = prev.modules.includes(modId)
      const next = exists ? prev.modules.filter(m => m !== modId) : [...prev.modules, modId]
      return {
        ...prev,
        modules: next.length > 0 ? next : ['dashboard'],
      }
    })
  }

  function handleSaveRole(e: React.FormEvent) {
    e.preventDefault()
    if (!roleForm.label.trim()) return
    const preset =
      ROLE_COLOR_PRESETS.find(p => p.color === roleForm.color) ?? ROLE_COLOR_PRESETS[0]
    const slugId =
      editingRole?.id ??
      `rol_${roleForm.label
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}_${Date.now().toString(36).slice(-3)}`

    const rolePayload: RoleDefinition = {
      id: slugId,
      label: roleForm.label.trim(),
      shortLabel: (roleForm.shortLabel.trim() || roleForm.label.trim()).slice(0, 20),
      desc: roleForm.desc.trim() || 'Rol configurado con permisos personalizados',
      color: preset.color,
      bg: preset.bg,
      border: preset.border,
      modules: roleForm.modules,
      isSystem: editingRole?.isSystem ?? false,
    }

    if (editingRole) {
      updateRole(rolePayload)
    } else {
      addRole(rolePayload)
    }
    setRoleModalOpen(false)
    setEditingRole(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Usuarios y Roles (RBAC)</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Crea y modifica roles (permisos de módulos del menú) y administra las cuentas de
            usuarios multi-empresa.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewRoleModal}
            className="px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--primary)',
              color: 'var(--primary)',
            }}
          >
            <Shield className="w-4 h-4" />
            + Crear Nuevo Rol
          </button>
          <button
            type="button"
            onClick={openNewUser}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--primary)' }}
          >
            <Plus className="w-4 h-4" />
            Crear Usuario / Admin Empresa
          </button>
        </div>
      </div>

      {/* Roles Matrix Cards (Editable & Deletable!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {rolesCatalog.map(roleDef => {
          const count = db.users.filter(u => u.role === roleDef.id).length
          return (
            <div
              key={roleDef.id}
              className="rounded-xl border p-3.5 flex flex-col justify-between gap-2.5"
              style={{ background: roleDef.bg, borderColor: roleDef.border }}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: roleDef.color }}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    {roleDef.shortLabel}
                  </span>
                  <span
                    className="mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-white/70 dark:bg-slate-900/50"
                    style={{ color: roleDef.color }}
                  >
                    {count} usr.
                  </span>
                </div>
                <p className="text-xs font-extrabold leading-tight" style={{ color: roleDef.color }}>
                  {roleDef.label}
                </p>
                <p className="text-[11px] leading-snug opacity-85" style={{ color: roleDef.color }}>
                  {roleDef.desc}
                </p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {roleDef.modules.map(modId => {
                    const modMeta = APP_MODULES_CATALOG.find(m => m.id === modId)
                    return (
                      <span
                        key={modId}
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/75 dark:bg-slate-900/60"
                        style={{ color: roleDef.color }}
                      >
                        {modMeta?.label.split(' ')[0] ?? modId}
                      </span>
                    )
                  })}
                </div>
              </div>

              <div
                className="flex items-center justify-between gap-1.5 pt-2 border-t"
                style={{ borderColor: roleDef.border }}
              >
                <button
                  type="button"
                  onClick={() => openEditRoleModal(roleDef)}
                  className="flex-1 py-1 px-2 rounded-lg text-[10px] font-bold bg-white/85 dark:bg-slate-900/75 hover:bg-white flex items-center justify-center gap-1 cursor-pointer"
                  style={{ color: roleDef.color }}
                  title="Modificar nombre, descripción y permisos de módulos de este rol"
                >
                  <Edit3 className="w-3 h-3" />
                  Modificar Rol
                </button>
                {!roleDef.isSystem && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`¿Eliminar el rol "${roleDef.label}"?`)) {
                        deleteRole(roleDef.id)
                      }
                    }}
                    className="p-1 rounded-lg bg-white/85 text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Eliminar rol personalizado"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Users Table */}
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
                <th className="py-3 px-4">Usuario</th>
                <th className="py-3 px-3">Rol</th>
                <th className="py-3 px-3">Alcance / Empresa</th>
                <th className="py-3 px-3">Clave Demo</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {db.users.map(u => {
                const meta = getRoleMeta(u.role, rolesCatalog)
                const isSelf = u.id === currentUser.id
                return (
                  <tr
                    key={u.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <td className="py-3 px-4">
                      <p className="font-bold text-sm">{u.name}</p>
                      <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {u.email}
                      </p>
                      {u.mspRegistration && (
                        <p className="mono text-[10px]" style={{ color: 'var(--accent)' }}>
                          {u.mspRegistration}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className="mono text-[10px] px-2.5 py-1 rounded-full font-bold border"
                        style={{
                          background: meta.bg,
                          color: meta.color,
                          borderColor: meta.border,
                        }}
                      >
                        {meta.shortLabel}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {u.role === 'superadmin'
                        ? 'Global · Todas las empresas'
                        : u.role === 'medico_multiempresa'
                          ? `Multi-empresa (${u.companyIds.length}) · ${
                              u.companyIds
                                .map(id =>
                                  getCompanyDisplayName(db.companies.find(c => c.id === id)),
                                )
                                .filter(Boolean)
                                .join(', ') ||
                              u.companyName ||
                              'Empresas asignadas'
                            }`
                          : isCompanyScopedRole(u.role)
                            ? `Exclusivo · ${
                                u.companyName ||
                                getCompanyDisplayName(
                                  db.companies.find(c => c.id === u.companyIds[0]),
                                ) ||
                                'Empresa asignada'
                              }`
                            : `${u.companyIds.length || db.companies.length} empresas asignadas`}
                    </td>
                    <td className="py-3 px-3 mono text-[11px]">{u.password}</td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => updateUser({ ...u, active: !u.active })}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer disabled:opacity-60 ${
                          u.active ? 'badge-apto' : 'badge-neutro'
                        }`}
                      >
                        {u.active ? 'ACTIVO' : 'INACTIVO'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="p-1.5 rounded-lg border hover:border-[#00529b] cursor-pointer"
                          style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}
                          title="Editar usuario y rol asignado"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`¿Eliminar usuario ${u.email}?`)) {
                                deleteUser(u.id)
                              }
                            }}
                            className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                            title="Eliminar usuario"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* Modal Create / Edit Role (Permisos de Módulos RBAC) */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Shield className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                {editingRole ? `Modificar Rol: ${editingRole.label}` : 'Crear Nuevo Rol del Sistema'}
              </h2>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">Nombre del Rol *</label>
                  <input
                    required
                    value={roleForm.label}
                    onChange={e => setRoleForm({ ...roleForm, label: e.target.value })}
                    placeholder="Ej. Enfermería Ocupacional / Coordinador"
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Etiqueta corta *</label>
                  <input
                    required
                    value={roleForm.shortLabel}
                    onChange={e => setRoleForm({ ...roleForm, shortLabel: e.target.value })}
                    placeholder="Ej. Enfermería"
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
                <label className="block font-bold mb-1">Descripción / Alcance del Rol</label>
                <input
                  value={roleForm.desc}
                  onChange={e => setRoleForm({ ...roleForm, desc: e.target.value })}
                  placeholder="Ej. Toma de signos vitales, triaje y consulta de nómina..."
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Color distintivo del Rol</label>
                <div className="flex flex-wrap gap-2">
                  {ROLE_COLOR_PRESETS.map(p => {
                    const selected = roleForm.color === p.color
                    return (
                      <button
                        key={p.color}
                        type="button"
                        onClick={() => setRoleForm({ ...roleForm, color: p.color })}
                        className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                        style={{
                          background: p.bg,
                          borderColor: selected ? p.color : p.border,
                          color: p.color,
                          borderWidth: selected ? '2px' : '1px',
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ background: p.color }}
                        />
                        {p.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold">
                  Permisos de Módulos del Menú ({roleForm.modules.length} habilitados) *
                </label>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-xl border max-h-56 overflow-y-auto"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  {APP_MODULES_CATALOG.map(mod => {
                    const checked = roleForm.modules.includes(mod.id)
                    const lockedSuperadminUsers =
                      editingRole?.id === 'superadmin' && mod.id === 'users'
                    return (
                      <label
                        key={mod.id}
                        className="flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors"
                        style={{
                          background: checked ? 'var(--primary-soft)' : 'var(--card)',
                          borderColor: checked ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={lockedSuperadminUsers}
                          onChange={() => toggleRoleModule(mod.id)}
                          className="mt-0.5 accent-[#00529b]"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-xs leading-tight">{mod.label}</p>
                          <p
                            className="text-[10px] leading-snug mt-0.5"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            {mod.desc}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>

              <div
                className="flex justify-end gap-2 pt-3 border-t"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {editingRole ? 'Guardar Cambios del Rol' : 'Crear Rol'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Create / Edit User */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <UserCog className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                {editingUser ? 'Editar Usuario del Sistema' : 'Nuevo Usuario del Sistema'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nombre completo *</label>
                <input
                  required
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Ing. Marcos Paredes (RRHH)"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Correo *</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    placeholder="rrhh@empresa.ec"
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Contraseña</label>
                  <input
                    value={form.password}
                    onChange={e => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Rol asignado</label>
                <select
                  value={form.role}
                  onChange={e => {
                    const nextRole = e.target.value as UserRole
                    setForm(prev => ({
                      ...prev,
                      role: nextRole,
                      companyIds:
                        nextRole === 'medico_multiempresa' && prev.companyIds.length < 2
                          ? db.companies.slice(0, 2).map(c => c.id)
                          : prev.companyIds,
                    }))
                  }}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                >
                  {rolesCatalog.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              {(form.role === 'admin_empresa' || form.role === 'medico_empresa') && (
                <div>
                  <label className="block font-bold mb-1">
                    {form.role === 'medico_empresa'
                      ? 'Empresa asignada al Médico Delegado (1 empresa exclusiva)'
                      : 'Empresa asignada (acceso exclusivo)'}
                  </label>
                  <select
                    value={form.companyId}
                    onChange={e => setForm({ ...form, companyId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    {db.companies.map(c => (
                      <option key={c.id} value={c.id}>
                        {getCompanyDisplayName(c)} (RUC {c.ruc})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {form.role === 'medico_multiempresa' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-bold">
                      Empresas asignadas ({form.companyIds.length} seleccionadas) *
                    </label>
                    <span className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                      Solo verá estas empresas
                    </span>
                  </div>
                  <div
                    className="space-y-1 p-2.5 rounded-xl border max-h-40 overflow-y-auto"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    {db.companies.map(c => {
                      const checked = form.companyIds.includes(c.id)
                      return (
                        <label
                          key={c.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer"
                          style={{
                            background: checked ? 'var(--primary-soft)' : 'var(--card)',
                            borderColor: checked ? 'var(--primary)' : 'var(--border)',
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFormCompany(c.id)}
                              className="accent-[#00529b]"
                            />
                            <span className="font-bold truncate">{getCompanyDisplayName(c)}</span>
                          </span>
                          <span
                            className="mono text-[10px] shrink-0"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            RUC {c.ruc}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
              {isMedicalRole(form.role) && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">Registro MSP</label>
                    <input
                      value={form.mspRegistration}
                      onChange={e => setForm({ ...form, mspRegistration: e.target.value })}
                      placeholder="MSP-1024-..."
                      className="w-full px-3 py-2 rounded-xl border text-sm mono"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Especialidad</label>
                    <input
                      value={form.specialty}
                      onChange={e => setForm({ ...form, specialty: e.target.value })}
                      placeholder="Medicina del Trabajo"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Guardar Usuario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
