import { useState } from 'react'
import { CheckCircle2, Edit3, Plus, Shield, Trash2, UserCog, X } from 'lucide-react'
import { getCompanyDisplayName, ROLE_META } from '@/domain/catalogs'
import type { UserAccount, UserRole } from '@/domain/types'
import { useApp } from '@/store/AppContext'

export function UsersRolesView({ currentUser }: { currentUser: UserAccount }) {
  const { db, addUser, updateUser, deleteUser } = useApp()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: 'demo123',
    role: 'admin_empresa' as UserRole,
    companyId: db.companies[0]?.id ?? '',
    specialty: '',
    mspRegistration: '',
  })

  function openNewUser() {
    setEditingUser(null)
    setForm({
      name: '',
      email: '',
      password: 'demo123',
      role: 'admin_empresa',
      companyId: db.companies[0]?.id ?? '',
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
      specialty: user.specialty ?? '',
      mspRegistration: user.mspRegistration ?? '',
    })
    setModalOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim() || !form.email.trim()) return
    const selectedCompany = db.companies.find(c => c.id === form.companyId)
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password || 'demo123',
      role: form.role,
      companyIds:
        form.role === 'admin_empresa' && form.companyId
          ? [form.companyId]
          : form.role === 'superadmin'
            ? []
            : db.companies.map(c => c.id),
      companyName:
        form.role === 'admin_empresa' ? getCompanyDisplayName(selectedCompany) : undefined,
      specialty: form.role === 'medico' ? form.specialty || 'Medicina Ocupacional' : undefined,
      mspRegistration: form.role === 'medico' ? form.mspRegistration || 'MSP-2026-9901' : undefined,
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Usuarios y Roles (RBAC)</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Control de acceso multi-empresa: Superadmin, Admin por Empresa, Médico Ocupacional,
            Laboratorio y Auditor SSO.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewUser}
          className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          style={{ background: 'var(--primary)' }}
        >
          <Plus className="w-4 h-4" />
          Crear Usuario / Admin Empresa
        </button>
      </div>

      {/* Roles Matrix Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {(Object.keys(ROLE_META) as UserRole[]).map(roleKey => {
          const meta = ROLE_META[roleKey]
          const count = db.users.filter(u => u.role === roleKey).length
          return (
            <div
              key={roleKey}
              className="rounded-xl border p-3.5 space-y-1.5"
              style={{ background: meta.bg, borderColor: meta.border }}
            >
              <div className="flex items-center justify-between">
                <Shield className="w-4 h-4" style={{ color: meta.color }} />
                <span className="mono text-xs font-extrabold" style={{ color: meta.color }}>
                  {count}
                </span>
              </div>
              <p className="text-xs font-extrabold leading-tight" style={{ color: meta.color }}>
                {meta.label}
              </p>
              <p className="text-[11px] leading-snug opacity-85" style={{ color: meta.color }}>
                {meta.desc}
              </p>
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
                const meta = ROLE_META[u.role]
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
                        : u.role === 'admin_empresa'
                          ? u.companyName ||
                            getCompanyDisplayName(db.companies.find(c => c.id === u.companyIds[0])) ||
                            'Empresa asignada'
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
                          title="Editar usuario y empresa asignada"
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

      {/* Modal Create User */}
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
                  onChange={e => setForm({ ...form, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                >
                  {(Object.keys(ROLE_META) as UserRole[]).map(r => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>
              {form.role === 'admin_empresa' && (
                <div>
                  <label className="block font-bold mb-1">Empresa asignada (acceso exclusivo)</label>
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
              {form.role === 'medico' && (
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
