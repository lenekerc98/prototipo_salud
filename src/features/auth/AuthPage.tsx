import { useState } from 'react'
import {
  Building2,
  ClipboardCheck,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserCheck,
  ArrowRight,
} from 'lucide-react'
import { BrandLogo, DataResetControl, FontSizeControl } from '@/shared/components/BrandMark'
import { CERO_CLINIC_INFO, getCompanyDisplayName, getRoleMeta, MSP_AGREEMENT_LABEL } from '@/domain/catalogs'
import { useApp } from '@/app/providers/AppContext'

export function AuthPage() {
  const { db, rolesCatalog, theme, toggleTheme, loginStaff, loginCollaborator } = useApp()
  const [tab, setTab] = useState<'staff' | 'collaborator'>('staff')

  // Staff form
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [staffError, setStaffError] = useState('')

  // Collaborator form
  const [cedula, setCedula] = useState('')
  const [colError, setColError] = useState('')

  function handleStaffSubmit(e: React.FormEvent) {
    e.preventDefault()
    const user = db.users.find(
      u => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    )
    if (!user) {
      setStaffError(
        'Credenciales incorrectas. Usa una cuenta de prueba rápida abajo o verifica email/contraseña.',
      )
      return
    }
    if (!user.active) {
      setStaffError('Esta cuenta se encuentra desactivada. Contacta al Superadministrador.')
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
      setColError('No encontramos un colaborador registrado con esa cédula.')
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
      {/* Top Navbar */}
      <header
        className="px-4 sm:px-8 py-3.5 border-b-4 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30"
        style={{ background: 'var(--card)', borderColor: '#E06F1C' }}
      >
        <BrandLogo />
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={CERO_CLINIC_INFO.resultsPortal}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-lg text-xs font-extrabold text-white flex items-center gap-1.5 transition-opacity hover:opacity-90"
            style={{ background: '#E06F1C' }}
          >
            <span>Resultados en Línea</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={CERO_CLINIC_INFO.website}
            target="_blank"
            rel="noreferrer"
            className="hidden md:inline-flex px-2.5 py-1.5 rounded-lg border text-xs font-bold items-center gap-1"
            style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--primary)' }}
          >
            centromedicocero.com
          </a>
          <FontSizeControl />
          <DataResetControl />
          <button
            type="button"
            onClick={toggleTheme}
            className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
            title="Cambiar modo claro / oscuro"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Veris-inspired Value Proposition */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border"
            style={{
              background: 'var(--primary-soft)',
              borderColor: 'rgba(0, 82, 155, 0.25)',
              color: 'var(--primary)',
            }}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{MSP_AGREEMENT_LABEL}</span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              <span style={{ color: 'var(--primary)' }}>Centro Médico CERO</span> ·{' '}
              <span style={{ color: 'var(--accent)' }}>Medicina Ocupacional</span> y Rehabilitación
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>
              Plataforma corporativa de <strong>ENLA S.A.</strong> para gestión de nóminas convenio,
              exámenes de laboratorio, fichas oficiales MSP (FEMO, Consulta Externa HCU-002, Vacunas
              HCU-083), planes de terapia física y firma electrónica FirmaEC / manual.
            </p>
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
            >
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>Kennedy Norte · Ed. Rafermartz PB Of. B · Guayaquil</span>
              </span>
              <span className="flex items-center gap-1.5 font-semibold shrink-0" style={{ color: 'var(--primary)' }}>
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{CERO_CLINIC_INFO.phone} / {CERO_CLINIC_INFO.whatsapp}</span>
              </span>
            </div>
          </div>

          {/* Feature Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {[
              {
                icon: FileSpreadsheet,
                title: 'Nómina y Exámenes por Empresa',
                desc: 'Carga masiva Excel/CSV y asignación automática de baterías según puesto.',
              },
              {
                icon: Stethoscope,
                title: 'Historia Clínica & FEMO MSP',
                desc: 'Exámenes integrados, diagnóstico CIE-10 y línea de tiempo completa por colaborador.',
              },
              {
                icon: ClipboardCheck,
                title: 'Certificado de Aptitud Automático',
                desc: 'Generado al instante con los datos precargados del trabajador para imprimir.',
              },
              {
                icon: Lock,
                title: 'Confidencialidad y Roles (LOPDP)',
                desc: 'Multi-empresa con Superadmin, Admin de Empresa, Médico, Laboratorio y Auditor.',
              },
            ].map(item => (
              <div
                key={item.title}
                className="rounded-xl border p-3.5 flex items-start gap-3"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <item.icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">{item.title}</p>
                  <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--muted-foreground)' }}>
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Live Demo Metrics Strip */}
          <div
            className="rounded-xl border px-4 py-3 grid grid-cols-4 gap-2 text-center"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="mono text-lg font-bold" style={{ color: 'var(--primary)' }}>
                {db.companies.length}
              </p>
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                Empresas
              </p>
            </div>
            <div>
              <p className="mono text-lg font-bold" style={{ color: 'var(--primary)' }}>
                {db.collaborators.length}
              </p>
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                Nómina
              </p>
            </div>
            <div>
              <p className="mono text-lg font-bold" style={{ color: 'var(--accent)' }}>
                {db.evaluations.length}
              </p>
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                Fichas FEMO
              </p>
            </div>
            <div>
              <p className="mono text-lg font-bold text-emerald-600">{db.certificates.length}</p>
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                Certificados
              </p>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6">
          <div className="max-w-lg mx-auto">
            {/* Switcher Tabs */}
            <div
              className="grid grid-cols-2 rounded-xl border p-1 mb-4"
              style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setTab('staff')}
                className="py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                style={{
                  background: tab === 'staff' ? 'var(--card)' : 'transparent',
                  color: tab === 'staff' ? 'var(--primary)' : 'var(--muted-foreground)',
                  boxShadow: tab === 'staff' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Building2 className="w-4 h-4" />
                Acceso Clínico / Empresas
              </button>
              <button
                type="button"
                onClick={() => setTab('collaborator')}
                className="py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                style={{
                  background: tab === 'collaborator' ? 'var(--card)' : 'transparent',
                  color: tab === 'collaborator' ? 'var(--primary)' : 'var(--muted-foreground)',
                  boxShadow: tab === 'collaborator' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <UserCheck className="w-4 h-4" />
                Portal del Colaborador
              </button>
            </div>

            {tab === 'staff' ? (
              <div
                className="rounded-2xl border p-5 sm:p-6 shadow-sm space-y-5"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold">Panel de Gestión y Roles</h2>
                    <span
                      className="mono text-[10px] font-bold px-2 py-0.5 rounded uppercase"
                      style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                    >
                      RBAC Multi-Empresa
                    </span>
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                    Ingresa con tu cuenta o selecciona un perfil demo para probar cada rol.
                  </p>
                </div>

                {/* Role Pills Preview */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {rolesCatalog.map(meta => (
                    <div
                      key={meta.id}
                      className="rounded-lg px-2 py-1.5 border text-center"
                      style={{ background: meta.bg, borderColor: meta.border }}
                    >
                      <p
                        className="text-[10px] font-bold uppercase tracking-wide truncate"
                        style={{ color: meta.color }}
                      >
                        {meta.shortLabel}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Credentials Form */}
                <form onSubmit={handleStaffSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Correo electrónico</label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="usuario@salud123.ec"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#00529b]/25"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Contraseña</label>
                    <input
                      type="password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#00529b]/25"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  {staffError && (
                    <p className="text-xs px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600">
                      {staffError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer transition-opacity hover:opacity-95 shadow-xs flex items-center justify-center gap-2"
                    style={{ background: 'linear-gradient(135deg, #00529b 0%, #0077b6 100%)' }}
                  >
                    Ingresar al sistema
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Quick Demo Accounts */}
                <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                  <p
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Acceso rápido de prueba (1 clic entra directo)
                  </p>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                    {db.users
                      .filter(u => u.active)
                      .map(u => {
                        const meta = getRoleMeta(u.role, rolesCatalog)
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => loginStaff(u)}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all hover:border-[#00529b] cursor-pointer group"
                            style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate group-hover:text-[#00529b]">
                                {u.name}
                              </p>
                              <p className="mono text-[10px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                                {u.email}
                                {u.companyName ? ` · ${u.companyName}` : ''}
                              </p>
                            </div>
                            <span
                              className="mono text-[9px] px-2 py-0.5 rounded-md font-bold uppercase border shrink-0"
                              style={{
                                background: meta.bg,
                                color: meta.color,
                                borderColor: meta.border,
                              }}
                            >
                              {meta.shortLabel}
                            </span>
                          </button>
                        )
                      })}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="rounded-2xl border p-5 sm:p-6 shadow-sm space-y-5"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div>
                  <h2 className="font-display text-xl font-bold">Portal del Colaborador</h2>
                  <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                    Consulta tus citas de exámenes ocupacionales, indicaciones de preparación (ayuno)
                    y descarga tu Certificado de Aptitud MSP.
                  </p>
                </div>

                <form onSubmit={handleColSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Número de Cédula</label>
                    <input
                      type="text"
                      value={cedula}
                      onChange={e => setCedula(e.target.value)}
                      placeholder="Ej. 1312456789"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm mono outline-none focus:ring-2 focus:ring-[#00529b]/25"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  {colError && (
                    <p className="text-xs px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600">
                      {colError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer transition-opacity hover:opacity-95 flex items-center justify-center gap-2"
                    style={{ background: 'linear-gradient(135deg, #00a3a6 0%, #00529b 100%)' }}
                  >
                    Consultar mis exámenes y certificados
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                  <p
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Colaboradores de ejemplo
                  </p>
                  {db.collaborators.slice(0, 3).map(c => {
                    const comp = db.companies.find(x => x.id === c.companyId)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => loginCollaborator(c.id)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left hover:border-[#00a3a6] cursor-pointer"
                        style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                      >
                        <div>
                          <p className="text-xs font-bold">
                            {c.nombres} {c.apellidos}
                          </p>
                          <p className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                            CI {c.cedula} · {getCompanyDisplayName(comp)}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold text-[#00a3a6]">Ver portal →</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
