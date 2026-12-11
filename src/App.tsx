import { useMemo, useState } from 'react'
import {
  BarChart3,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Microscope,
  Moon,
  Stethoscope,
  Sun,
  UserCheck,
  UserCog,
  UserMinus,
  X,
} from 'lucide-react'
import { BrandLogo, DataResetControl, FontSizeControl, ToastStack } from '@/components/BrandMark'
import { CERO_CLINIC_INFO, getCompanyDisplayName, getRoleMeta } from '@/domain/catalogs'
import type { AppModuleId } from '@/domain/types'
import { UsersRolesView } from '@/features/admin/UsersRolesView'
import { AppointmentsView } from '@/features/appointments/AppointmentsView'
import { AuditComplianceView } from '@/features/audit/AuditComplianceView'
import { AuthPage } from '@/features/auth/AuthPage'
import { CertificatesListView } from '@/features/certificates/CertificatesListView'
import { SignatureVerificationPage } from '@/features/certificates/SignatureVerificationPage'
import { ClinicalHistoryView } from '@/features/clinical/ClinicalHistoryView'
import { MedicalEpidemiologyDashboard } from '@/features/clinical/MedicalEpidemiologyDashboard'
import { CollaboratorPortal } from '@/features/collaborator/CollaboratorPortal'
import { CompaniesView } from '@/features/companies/CompaniesView'
import { DashboardView } from '@/features/dashboard/DashboardView'
import { CompanyExamsView } from '@/features/exams/CompanyExamsView'
import { LabResultsView } from '@/features/lab/LabResultsView'
import { PayrollView } from '@/features/payroll/PayrollView'
import { useApp } from '@/store/AppContext'

type NavView = AppModuleId

interface NavItem {
  id: NavView
  label: string
  icon: typeof LayoutDashboard
  badge?: number
}

export default function App() {
  const { db, rolesCatalog, session, theme, toggleTheme, loginStaff, logout } = useApp()
  const [activeView, setActiveView] = useState<NavView>('dashboard')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showQrVerifier, setShowQrVerifier] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('verificar') === 'firmaec'
    } catch {
      return false
    }
  })

  // Deep-link context between views
  const [focusedCompanyId, setFocusedCompanyId] = useState<string | undefined>(undefined)
  const [payrollSection, setPayrollSection] = useState<'ACTIVOS' | 'RETIRADOS'>('ACTIVOS')
  const [payrollMenuOpen, setPayrollMenuOpen] = useState(true)

  const currentUser =
    session?.mode === 'staff' && session.user
      ? db.users.find(u => u.id === session.user!.id) ?? session.user
      : null

  const pendingLabCount = db.examOrders.filter(
    o => o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO',
  ).length
  const readyDoctorCount = db.examOrders.filter(o => o.status === 'LISTO_PARA_MEDICO').length
  const pendingAppointmentsCount = (db.appointments ?? []).filter(
    a => a.status === 'PENDIENTE' || a.status === 'EN_ATENCION',
  ).length

  const navItems = useMemo<NavItem[]>(() => {
    const all: NavItem[] = [
      {
        id: 'dashboard',
        label: 'Resumen General',
        icon: LayoutDashboard,
      },
      {
        id: 'epidemiology',
        label: 'Dashboard Médico',
        icon: HeartPulse,
      },
      {
        id: 'companies',
        label: 'Empresas Convenio',
        icon: Building2,
      },
      {
        id: 'payroll',
        label: 'Nómina',
        icon: FileSpreadsheet,
      },
      {
        id: 'appointments',
        label: 'Agendamiento / Citas',
        icon: CalendarClock,
        badge: pendingAppointmentsCount || undefined,
      },
      {
        id: 'exams',
        label: 'Exámenes por Empresa',
        icon: FlaskConical,
      },
      {
        id: 'lab',
        label: 'Laboratorio / Resultados',
        icon: Microscope,
        badge: pendingLabCount || undefined,
      },
      {
        id: 'clinical',
        label: 'Historial Clínico',
        icon: Stethoscope,
        badge: readyDoctorCount || undefined,
      },
      {
        id: 'certificates',
        label: 'Certificados Médicos',
        icon: FileCheck2,
      },
      {
        id: 'audit',
        label: 'Cumplimiento y Auditoría',
        icon: BarChart3,
      },
      {
        id: 'users',
        label: 'Usuarios y Roles',
        icon: UserCog,
      },
    ]

    if (!currentUser) return []
    const roleDef = getRoleMeta(currentUser.role, rolesCatalog)
    return all.filter(item => roleDef.modules.includes(item.id))
  }, [currentUser, pendingLabCount, readyDoctorCount, pendingAppointmentsCount, rolesCatalog])

  const allowedCompaniesForUser = useMemo(() => {
    if (!currentUser) return []
    return db.companies.filter(c =>
      currentUser.role === 'superadmin' || currentUser.companyIds.length === 0
        ? true
        : currentUser.companyIds.includes(c.id),
    )
  }, [db.companies, currentUser])

  if (showQrVerifier) {
    return (
      <SignatureVerificationPage
        onClose={() => {
          window.history.replaceState({}, '', window.location.pathname)
          setShowQrVerifier(false)
        }}
      />
    )
  }

  // Render Auth or Collaborator Portal when not staff
  if (!session) {
    return (
      <>
        <AuthPage />
        <ToastStack />
      </>
    )
  }

  if (session.mode === 'collaborator' && session.collaboratorId) {
    return (
      <>
        <CollaboratorPortal collaboratorId={session.collaboratorId} />
        <ToastStack />
      </>
    )
  }

  if (!currentUser) {
    return (
      <>
        <AuthPage />
        <ToastStack />
      </>
    )
  }

  const effectiveView: NavView = navItems.some(n => n.id === activeView)
    ? activeView
    : navItems[0]?.id ?? 'dashboard'

  const activeCompanyId =
    focusedCompanyId && allowedCompaniesForUser.some(c => c.id === focusedCompanyId)
      ? focusedCompanyId
      : allowedCompaniesForUser[0]?.id ?? ''
  const activeCompanyObj = allowedCompaniesForUser.find(c => c.id === activeCompanyId)
  const activePayrollCount = db.collaborators.filter(
    c => c.companyId === activeCompanyId && c.estadoLaboral !== 'RETIRADO',
  ).length
  const retiredPayrollCount = db.collaborators.filter(
    c => c.companyId === activeCompanyId && c.estadoLaboral === 'RETIRADO',
  ).length

  const roleMeta = getRoleMeta(currentUser.role, rolesCatalog)

  function handleQuickSwitchUser(userId: string) {
    const nextUser = db.users.find(u => u.id === userId)
    if (!nextUser) return
    loginStaff(nextUser)
    setFocusedCompanyId(undefined)
    setActiveView('dashboard')
  }

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ background: 'var(--background)', color: 'var(--foreground)' }}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        data-print-hide
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 border-r flex flex-col transition-transform lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-4 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <BrandLogo compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg lg:hidden cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Role Badge Card + Global Company Selector */}
        <div className="p-3 space-y-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
          <div
            className="rounded-xl border p-2.5 space-y-0.5"
            style={{ background: roleMeta.bg, borderColor: roleMeta.border }}
          >
            <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: roleMeta.color }}>
              {roleMeta.label}
            </p>
            <p className="text-xs font-bold truncate" style={{ color: 'var(--foreground)' }}>
              {currentUser.name}
            </p>
          </div>

          {/* Empresa Activa (Selector Global en el Sidebar) */}
          {allowedCompaniesForUser.length > 0 && (
            <div className="space-y-1">
              <label
                className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--primary)' }}
              >
                <span className="flex items-center gap-1">
                  <Building2 className="w-3 h-3" />
                  Empresa Activa
                </span>
                <span className="mono text-[9px] opacity-75">
                  {allowedCompaniesForUser.length} conv.
                </span>
              </label>
              <select
                value={activeCompanyId}
                onChange={e => {
                  setFocusedCompanyId(e.target.value)
                }}
                disabled={allowedCompaniesForUser.length <= 1}
                className="w-full px-2.5 py-2 rounded-xl border text-[11px] font-bold outline-none focus:ring-2 focus:ring-[#00529b]/25"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--primary)',
                  color: 'var(--foreground)',
                }}
                title="Selecciona la empresa de trabajo para Nómina y Exámenes"
              >
                {allowedCompaniesForUser.map(c => (
                  <option key={c.id} value={c.id}>
                    {getCompanyDisplayName(c)} · {c.ruc}
                  </option>
                ))}
              </select>
              {activeCompanyObj && (
                <p className="mono text-[9.5px] truncate px-0.5" style={{ color: 'var(--muted-foreground)' }}>
                  RUC {activeCompanyObj.ruc} · {activeCompanyObj.ciudad}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            const active = effectiveView === item.id

            if (item.id === 'payroll') {
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (effectiveView === 'payroll') {
                        setPayrollMenuOpen(v => !v)
                      } else {
                        setActiveView('payroll')
                        setPayrollMenuOpen(true)
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-all"
                    style={{
                      background: active ? 'var(--primary)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--foreground)',
                    }}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {payrollMenuOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    )}
                  </button>

                  {payrollMenuOpen && (
                    <div
                      className="ml-4 pl-2.5 border-l space-y-1"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPayrollSection('ACTIVOS')
                          setActiveView('payroll')
                          setMobileMenuOpen(false)
                        }}
                        className="w-full px-2.5 py-2 rounded-lg text-[11px] font-bold flex items-center justify-between gap-1.5 cursor-pointer transition-all"
                        style={{
                          background:
                            active && payrollSection === 'ACTIVOS'
                              ? 'var(--primary-soft)'
                              : 'transparent',
                          color:
                            active && payrollSection === 'ACTIVOS'
                              ? 'var(--primary)'
                              : 'var(--muted-foreground)',
                        }}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Personal Activo</span>
                        </span>
                        <span
                          className="mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-full"
                          style={{
                            background: 'var(--muted)',
                            color:
                              active && payrollSection === 'ACTIVOS'
                                ? 'var(--primary)'
                                : 'var(--muted-foreground)',
                          }}
                        >
                          {activePayrollCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPayrollSection('RETIRADOS')
                          setActiveView('payroll')
                          setMobileMenuOpen(false)
                        }}
                        className="w-full px-2.5 py-2 rounded-lg text-[11px] font-bold flex items-center justify-between gap-1.5 cursor-pointer transition-all"
                        style={{
                          background:
                            active && payrollSection === 'RETIRADOS'
                              ? 'rgba(71, 85, 105, 0.14)'
                              : 'transparent',
                          color:
                            active && payrollSection === 'RETIRADOS'
                              ? 'var(--foreground)'
                              : 'var(--muted-foreground)',
                        }}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <UserMinus className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Personal Retirado</span>
                        </span>
                        <span
                          className="mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-full"
                          style={{
                            background: 'var(--muted)',
                            color: 'var(--muted-foreground)',
                          }}
                        >
                          {retiredPayrollCount}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id)
                  setMobileMenuOpen(false)
                }}
                className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-all"
                style={{
                  background: active ? 'var(--primary)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--foreground)',
                }}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-full"
                    style={{
                      background: active ? 'rgba(255,255,255,0.22)' : 'var(--accent-soft)',
                      color: active ? '#ffffff' : 'var(--accent)',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Quick Demo Role Switcher & Logout */}
        <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
          <div>
            <label
              className="block text-[10px] font-bold uppercase tracking-wider mb-1"
              style={{ color: 'var(--muted-foreground)' }}
            >
              Cambiar Rol Rápido (Demo)
            </label>
            <select
              value={currentUser.id}
              onChange={e => handleQuickSwitchUser(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              {db.users
                .filter(u => u.active)
                .map(u => (
                  <option key={u.id} value={u.id}>
                    {getRoleMeta(u.role, rolesCatalog).shortLabel}:{' '}
                    {u.companyName ?? u.name.split(' ')[0]}
                  </option>
                ))}
            </select>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-red-500/10 hover:text-red-600 transition-colors"
            style={{ borderColor: 'var(--border)' }}
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header
          data-print-hide
          className="px-4 sm:px-6 py-3 border-b flex items-center justify-between gap-3 sticky top-0 z-30"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-lg border lg:hidden cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
              aria-label="Abrir menú"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                {navItems.find(n => n.id === effectiveView)?.label ?? 'Panel'}
              </p>
              <p className="text-[10px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                Centro Médico CERO (ENLA S.A.) · Salud Ocupacional MSP · Acuerdo 00025-2025
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={CERO_CLINIC_INFO.resultsPortal}
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors hover:opacity-90"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'rgba(224, 111, 28, 0.35)',
                color: 'var(--accent)',
              }}
              title="Abrir el portal oficial de resultados de laboratorio en línea de Centro Médico CERO"
            >
              <span>Resultados CERO</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <FontSizeControl />
            <DataResetControl />
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border cursor-pointer"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              title="Cambiar tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {effectiveView === 'dashboard' && (
            <DashboardView
              currentUser={currentUser}
              onNavigate={view => setActiveView(view as NavView)}
            />
          )}

          {effectiveView === 'epidemiology' && (
            <MedicalEpidemiologyDashboard
              currentUser={currentUser}
              initialCompanyId={activeCompanyId}
            />
          )}

          {effectiveView === 'companies' && (
            <CompaniesView
              currentUser={currentUser}
              onOpenCompanyPayroll={companyId => {
                setFocusedCompanyId(companyId)
                setActiveView('payroll')
              }}
              onOpenCompanyExams={companyId => {
                setFocusedCompanyId(companyId)
                setActiveView('exams')
              }}
            />
          )}

          {effectiveView === 'payroll' && (
            <PayrollView
              currentUser={currentUser}
              initialCompanyId={activeCompanyId}
              section={payrollSection}
              onSectionChange={setPayrollSection}
            />
          )}

          {effectiveView === 'appointments' && (
            <AppointmentsView
              currentUser={currentUser}
              initialCompanyId={activeCompanyId}
            />
          )}

          {effectiveView === 'exams' && (
            <CompanyExamsView
              currentUser={currentUser}
              initialCompanyId={activeCompanyId}
            />
          )}

          {effectiveView === 'lab' && <LabResultsView currentUser={currentUser} />}

          {effectiveView === 'clinical' && (
            <ClinicalHistoryView
              currentUser={currentUser}
              initialCompanyId={activeCompanyId}
            />
          )}

          {effectiveView === 'certificates' && (
            <CertificatesListView
              currentUser={currentUser}
              initialCompanyId={activeCompanyId}
            />
          )}

          {effectiveView === 'audit' && <AuditComplianceView />}

          {effectiveView === 'users' && <UsersRolesView currentUser={currentUser} />}
        </main>
      </div>

      <ToastStack />
    </div>
  )
}
