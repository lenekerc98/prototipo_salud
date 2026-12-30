import { useState } from 'react'
import { ChevronDown, ExternalLink, Moon, Sun } from 'lucide-react'
import { BrandLogo, FontSizeControl } from '@/shared/components/BrandMark'
import { CERO_CLINIC_INFO, getCompanyDisplayName, getRoleMeta } from '@/domain/catalogs'
import { getPrefilledLoginEmail } from '@/shared/lib/accessLink'
import { useApp } from '@/app/providers/AppContext'

export function AuthPage() {
  const { db, rolesCatalog, clientInviteMode, theme, toggleTheme, loginStaff, loginCollaborator } =
    useApp()
  const [tab, setTab] = useState<'staff' | 'collaborator'>('staff')
  const [showQuickAccess, setShowQuickAccess] = useState(false)

  const [email, setEmail] = useState(() => getPrefilledLoginEmail())
  const [password, setPassword] = useState('')
  const [staffError, setStaffError] = useState('')

  const [cedula, setCedula] = useState('')
  const [colError, setColError] = useState('')

  function handleStaffSubmit(e: React.FormEvent) {
    e.preventDefault()
    const user = db.users.find(
      u => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    )
    if (!user) {
      setStaffError('Correo o contraseña incorrectos.')
      return
    }
    if (!user.active) {
      setStaffError('Esta cuenta se encuentra inactiva. Contacte al administrador.')
      return
    }
    setStaffError('')
    loginStaff(user)
  }

  function handleColSubmit(e: React.FormEvent) {
    e.preventDefault()
    const clean = cedula.replace(/\D/g, '')
    const col = db.collaborators.find(c => c.cedula === clean)
    if (!col) {
      setColError('No se encontró un colaborador registrado con ese número de cédula.')
      return
    }
    setColError('')
    loginCollaborator(col.id)
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--background)', color: 'var(--foreground)' }}
    >
      <header
        className="px-5 sm:px-8 py-3.5 border-b flex items-center justify-between gap-3"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <BrandLogo />
        <div className="flex items-center gap-2">
          <a
            href={CERO_CLINIC_INFO.resultsPortal}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex px-3 py-1.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--muted)]"
            style={{ borderColor: 'var(--border)', color: 'var(--foreground)' }}
          >
            <span>Resultados en línea</span>
            <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--muted-foreground)' }} />
          </a>
          <FontSizeControl />
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border cursor-pointer transition-colors hover:bg-[var(--muted)]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            aria-label="Cambiar modo de color"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
              Acceso al sistema
            </h1>
            <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
              Medicina ocupacional, agenda clínica y certificados
            </p>
          </div>

          <div
            className="grid grid-cols-2 rounded-lg border p-1"
            style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setTab('staff')}
              className="py-2 rounded-md text-xs sm:text-sm font-medium cursor-pointer transition-colors"
              style={{
                background: tab === 'staff' ? 'var(--card)' : 'transparent',
                color: tab === 'staff' ? 'var(--foreground)' : 'var(--muted-foreground)',
              }}
            >
              Personal y Empresas
            </button>
            <button
              type="button"
              onClick={() => setTab('collaborator')}
              className="py-2 rounded-md text-xs sm:text-sm font-medium cursor-pointer transition-colors"
              style={{
                background: tab === 'collaborator' ? 'var(--card)' : 'transparent',
                color: tab === 'collaborator' ? 'var(--foreground)' : 'var(--muted-foreground)',
              }}
            >
              Portal Colaborador
            </button>
          </div>

          {tab === 'staff' ? (
            <div
              className="rounded-xl border p-6 space-y-4"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <form onSubmit={handleStaffSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1.5">Correo electrónico</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="nombre@empresa.ec"
                    className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[#1e3a8a]"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">Contraseña</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none focus:border-[#1e3a8a]"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                {staffError && (
                  <p className="text-xs px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600">
                    {staffError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg text-sm font-medium text-white cursor-pointer transition-opacity hover:opacity-95"
                  style={{ background: '#1e3a8a' }}
                >
                  Iniciar sesión
                </button>
              </form>

              {!clientInviteMode && (
                <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => setShowQuickAccess(v => !v)}
                    className="w-full flex items-center justify-between text-xs font-medium py-1 cursor-pointer"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    <span>Acceso rápido por perfil</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${showQuickAccess ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showQuickAccess && (
                    <div className="mt-2.5 space-y-1.5 max-h-60 overflow-y-auto">
                      {db.users
                        .filter(u => u.active)
                        .map(u => {
                          const meta = getRoleMeta(u.role, rolesCatalog)
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => loginStaff(u)}
                              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors hover:bg-[var(--muted)] cursor-pointer"
                              style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium truncate">{u.name}</p>
                                <p
                                  className="text-[11px] truncate"
                                  style={{ color: 'var(--muted-foreground)' }}
                                >
                                  {u.companyName ? `${meta.shortLabel} · ${u.companyName}` : meta.label}
                                </p>
                              </div>
                              <span
                                className="text-[11px] font-medium shrink-0"
                                style={{ color: 'var(--primary)' }}
                              >
                                Entrar
                              </span>
                            </button>
                          )
                        })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              className="rounded-xl border p-6 space-y-4"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <form onSubmit={handleColSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1.5">Número de cédula</label>
                  <input
                    type="text"
                    required
                    value={cedula}
                    onChange={e => setCedula(e.target.value)}
                    placeholder="Ej. 1312456789"
                    className="w-full px-3.5 py-2.5 rounded-lg border text-sm mono outline-none focus:border-[#1e3a8a]"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                {colError && (
                  <p className="text-xs px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600">
                    {colError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg text-sm font-medium text-white cursor-pointer transition-opacity hover:opacity-95"
                  style={{ background: '#1e3a8a' }}
                >
                  Continuar
                </button>
              </form>

              {!clientInviteMode && (
                <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => setShowQuickAccess(v => !v)}
                    className="w-full flex items-center justify-between text-xs font-medium py-1 cursor-pointer"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    <span>Colaboradores registrados</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${showQuickAccess ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showQuickAccess && (
                    <div className="mt-2.5 space-y-1.5">
                      {db.collaborators.slice(0, 3).map(c => {
                        const comp = db.companies.find(x => x.id === c.companyId)
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => loginCollaborator(c.id)}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left hover:bg-[var(--muted)] cursor-pointer"
                            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium truncate">
                                {c.nombres} {c.apellidos}
                              </p>
                              <p
                                className="text-[11px] truncate"
                                style={{ color: 'var(--muted-foreground)' }}
                              >
                                CI {c.cedula} · {getCompanyDisplayName(comp)}
                              </p>
                            </div>
                            <span
                              className="text-[11px] font-medium shrink-0"
                              style={{ color: 'var(--primary)' }}
                            >
                              Abrir
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <p className="text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
            {CERO_CLINIC_INFO.city} · Tel. {CERO_CLINIC_INFO.phone}
          </p>
        </div>
      </main>
    </div>
  )
}
