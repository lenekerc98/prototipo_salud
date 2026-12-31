import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Award,
  Bell,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FlaskConical,
  Heart,
  Home,
  LogOut,
  Mail,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  User,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import { BrandLogo, DataResetControl, FontSizeControl, ToastStack } from '@/shared/components/BrandMark'
import {
  CERO_CLINIC_INFO,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
  getRoleMeta,
  isMedicalRole,
} from '@/domain/catalogs'
import type { AppModuleId } from '@/domain/types'
import { UsersRolesView } from '@/features/users/UsersRolesView'
import { AppointmentsView } from '@/features/appointments/AppointmentsView'
import { AuditComplianceView } from '@/features/reports/AuditComplianceView'
import { AuthPage } from '@/features/auth/AuthPage'
import { CertificatesListView } from '@/features/aptitude-certificates/CertificatesListView'
import { SignatureVerificationPage } from '@/features/signatures/SignatureVerificationPage'
import { ClinicalHistoryView } from '@/features/medical-records/ClinicalHistoryView'
import { MedicalEpidemiologyDashboard } from '@/features/reports/MedicalEpidemiologyDashboard'
import { CollaboratorPortal } from '@/features/employee-portal/CollaboratorPortal'
import { CompaniesView } from '@/features/companies/CompaniesView'
import { DashboardView } from '@/features/dashboard/DashboardView'
import { DoctorDailyQueueView } from '@/features/consultation/DoctorDailyQueueView'
import { PatientConsultationWorkspace } from '@/features/consultation/PatientConsultationWorkspace'
import { CompanyExamsView } from '@/features/lab-exams/CompanyExamsView'
import { LabResultsView } from '@/features/lab-exams/LabResultsView'
import { PayrollView } from '@/features/employees/PayrollView'
import { useApp } from '@/app/providers/AppContext'

type NavView = AppModuleId
type NavGroupKey = 'OPERACION' | 'GESTION' | 'DOCUMENTACION' | 'ADMINISTRACION'

interface NavItem {
  id: NavView
  group: NavGroupKey
  label: string
  icon: typeof Home
  badge?: number
}

const NAV_GROUP_ORDER: { key: NavGroupKey; title: string }[] = [
  { key: 'OPERACION', title: 'OPERACIÓN' },
  { key: 'GESTION', title: 'GESTIÓN' },
  { key: 'DOCUMENTACION', title: 'DOCUMENTACIÓN' },
  { key: 'ADMINISTRACION', title: 'ADMINISTRACIÓN' },
]

function getInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Dra\.|Ing\.|Lic\.|Msc\.)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'CM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export default function App() {
  const { db, rolesCatalog, session, theme, toggleTheme, loginStaff, loginCollaborator, logout } =
    useApp()
  const [activeView, setActiveView] = useState<NavView>('dashboard')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [globalSearch, setGlobalSearch] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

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
  const [payrollMenuOpen, setPayrollMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [activePatientConsultation, setActivePatientConsultation] = useState<{
    collaboratorId: string
    appointmentId?: string
  } | null>(null)

  // Ctrl+K shortcut for global quick search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        setSearchFocused(true)
      }
      if (e.key === 'Escape') {
        setSearchFocused(false)
        setProfileMenuOpen(false)
        setNotificationsOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const currentUser =
    session?.mode === 'staff' && session.user
      ? db.users.find(u => u.id === session.user!.id) ?? session.user
      : null

  const allowedCompaniesForUser = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [db.companies, currentUser],
  )

  const allowedCompanyIdSet = useMemo(
    () => new Set(allowedCompaniesForUser.map(c => c.id)),
    [allowedCompaniesForUser],
  )

  const pendingLabCount = db.examOrders.filter(
    o =>
      allowedCompanyIdSet.has(o.companyId) &&
      (o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO'),
  ).length
  const readyDoctorCount = db.examOrders.filter(
    o => allowedCompanyIdSet.has(o.companyId) && o.status === 'LISTO_PARA_MEDICO',
  ).length
  const pendingAppointmentsCount = (db.appointments ?? []).filter(
    a =>
      allowedCompanyIdSet.has(a.companyId) &&
      (a.status === 'PENDIENTE' || a.status === 'EN_ATENCION'),
  ).length

  const todayIso = new Date().toISOString().slice(0, 10)
  const todayDoctorAppointments = useMemo(() => {
    if (!currentUser) return []
    return (db.appointments ?? [])
      .filter(
        a =>
          a.date === todayIso &&
          a.status !== 'CANCELADA' &&
          allowedCompanyIdSet.has(a.companyId),
      )
      .sort((a, b) => a.time.localeCompare(b.time))
  }, [db.appointments, todayIso, allowedCompanyIdSet, currentUser])

  const navItems = useMemo<NavItem[]>(() => {
    const all: NavItem[] = [
      { id: 'dashboard', group: 'OPERACION', label: 'Resumen general', icon: Home },
      { id: 'epidemiology', group: 'OPERACION', label: 'Dashboard médico', icon: Activity },
      { id: 'companies', group: 'GESTION', label: 'Empresas convenio', icon: Building2 },
      { id: 'payroll', group: 'GESTION', label: 'Nómina', icon: Users },
      {
        id: 'appointments',
        group: 'GESTION',
        label: 'Agendamiento',
        icon: Calendar,
        badge: pendingAppointmentsCount || undefined,
      },
      { id: 'exams', group: 'GESTION', label: 'Baterías y órdenes médicas', icon: ClipboardList },
      {
        id: 'lab',
        group: 'GESTION',
        label: 'Laboratorio',
        icon: FlaskConical,
        badge: pendingLabCount || undefined,
      },
      {
        id: 'clinical',
        group: 'DOCUMENTACION',
        label: 'Historial clínico',
        icon: Heart,
        badge: readyDoctorCount || undefined,
      },
      { id: 'certificates', group: 'DOCUMENTACION', label: 'Certificados médicos', icon: Award },
      {
        id: 'audit',
        group: 'ADMINISTRACION',
        label: 'Auditoría y cumplimiento',
        icon: ShieldCheck,
      },
      { id: 'users', group: 'ADMINISTRACION', label: 'Usuarios y roles', icon: User },
    ]

    if (!currentUser) return []
    const roleDef = getRoleMeta(currentUser.role, rolesCatalog)
    return all.filter(item => roleDef.modules.includes(item.id))
  }, [currentUser, pendingLabCount, readyDoctorCount, pendingAppointmentsCount, rolesCatalog])

  const activeCompanyId =
    focusedCompanyId && allowedCompaniesForUser.some(c => c.id === focusedCompanyId)
      ? focusedCompanyId
      : allowedCompaniesForUser[0]?.id ?? ''

  const searchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase()
    if (!q || !currentUser) return []
    const allowedIds = new Set(allowedCompaniesForUser.map(c => c.id))
    return db.collaborators
      .filter(c => allowedIds.has(c.companyId))
      .filter(
        c =>
          `${c.nombres} ${c.apellidos}`.toLowerCase().includes(q) ||
          c.cedula.includes(q) ||
          c.puestoTrabajo.toLowerCase().includes(q),
      )
      .slice(0, 6)
  }, [globalSearch, currentUser, db.collaborators, allowedCompaniesForUser])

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

  if (activePatientConsultation) {
    return (
      <>
        <PatientConsultationWorkspace
          collaboratorId={activePatientConsultation.collaboratorId}
          appointmentId={activePatientConsultation.appointmentId}
          currentUser={currentUser}
          onExit={() => setActivePatientConsultation(null)}
        />
        <ToastStack />
      </>
    )
  }

  const effectiveView: NavView = navItems.some(n => n.id === activeView)
    ? activeView
    : navItems[0]?.id ?? 'dashboard'

  const activePayrollCount = db.collaborators.filter(
    c => c.companyId === activeCompanyId && c.estadoLaboral !== 'RETIRADO',
  ).length
  const retiredPayrollCount = db.collaborators.filter(
    c => c.companyId === activeCompanyId && c.estadoLaboral === 'RETIRADO',
  ).length
  const roleMeta = getRoleMeta(currentUser.role, rolesCatalog)
  const firstDemoCol = db.collaborators.find(c => c.companyId === activeCompanyId) ?? db.collaborators[0]

  function handleQuickSwitchUser(userId: string) {
    const nextUser = db.users.find(u => u.id === userId)
    if (!nextUser) return
    loginStaff(nextUser)
    setActivePatientConsultation(null)
    setFocusedCompanyId(undefined)
    setActiveView('dashboard')
    setProfileMenuOpen(false)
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

      {/* ═══ CLEAN GROUPED SIDEBAR (Inspired by Image 2 + Centro Médico CERO Palette) ═══ */}
      <aside
        data-print-hide
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[252px] border-r flex flex-col transition-transform lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        {/* Brand Top */}
        <div className="px-4 py-4 flex items-center justify-between gap-2">
          <BrandLogo compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg lg:hidden cursor-pointer"
            style={{ color: 'var(--muted-foreground)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Subtle Company Selector */}
        {allowedCompaniesForUser.length > 0 && (
          <div className="px-4 pb-3">
            <select
              value={activeCompanyId}
              onChange={e => setFocusedCompanyId(e.target.value)}
              disabled={allowedCompaniesForUser.length <= 1}
              className="w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer transition-colors"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
              title="Empresa convenio activa"
            >
              {allowedCompaniesForUser.map(c => (
                <option key={c.id} value={c.id}>
                  {getCompanyDisplayName(c)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 4 Spacious Grouped Navigation Sections */}
        <nav className="flex-1 px-3 pt-3 pb-4 space-y-6 overflow-y-auto">
          {NAV_GROUP_ORDER.map(grp => {
            const items = navItems.filter(it => it.group === grp.key)
            if (items.length === 0) return null
            return (
              <div key={grp.key} className="space-y-0.5">
                <p
                  className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.09em]"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  {grp.title}
                </p>

                {items.map(item => {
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
                          data-active={active}
                          className="nav-item w-full px-3 py-2.5 rounded-xl text-[14px] flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            color: active ? 'var(--primary)' : 'var(--foreground)',
                            fontWeight: active ? 700 : 500,
                          }}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <item.icon
                              className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8}
                              style={{ color: active ? 'var(--primary)' : 'var(--muted-foreground)' }}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {payrollMenuOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                          )}
                        </button>

                        {payrollMenuOpen && (
                          <div
                            className="ml-5 pl-3 border-l space-y-0.5"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPayrollSection('ACTIVOS')
                                setActiveView('payroll')
                                setMobileMenuOpen(false)
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-1.5 cursor-pointer"
                              style={{
                                background:
                                  active && payrollSection === 'ACTIVOS'
                                    ? 'var(--primary-soft)'
                                    : 'transparent',
                                color:
                                  active && payrollSection === 'ACTIVOS'
                                    ? 'var(--primary)'
                                    : 'var(--muted-foreground)',
                                fontWeight: active && payrollSection === 'ACTIVOS' ? 700 : 500,
                              }}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>Activos</span>
                              </span>
                              <span className="mono text-[11px]">{activePayrollCount}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPayrollSection('RETIRADOS')
                                setActiveView('payroll')
                                setMobileMenuOpen(false)
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-1.5 cursor-pointer"
                              style={{
                                background:
                                  active && payrollSection === 'RETIRADOS'
                                    ? 'var(--muted)'
                                    : 'transparent',
                                color:
                                  active && payrollSection === 'RETIRADOS'
                                    ? 'var(--foreground)'
                                    : 'var(--muted-foreground)',
                                fontWeight: active && payrollSection === 'RETIRADOS' ? 700 : 500,
                              }}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <UserMinus className="w-3.5 h-3.5 shrink-0" />
                                <span>Retirados</span>
                              </span>
                              <span className="mono text-[11px]">{retiredPayrollCount}</span>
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
                      data-active={active}
                      className="nav-item w-full px-3 py-2.5 rounded-xl text-[14px] flex items-center justify-between gap-2 cursor-pointer"
                      style={{
                        color: active ? 'var(--primary)' : 'var(--foreground)',
                        fontWeight: active ? 700 : 500,
                      }}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <item.icon
                          className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8}
                          style={{ color: active ? 'var(--primary)' : 'var(--muted-foreground)' }}
                        />
                        <span className="truncate text-left leading-snug">{item.label}</span>
                      </span>
                      {active ? (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: 'var(--accent)' }}
                        />
                      ) : item.badge !== undefined && item.badge > 0 ? (
                        <span
                          className="mono text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </nav>
      </aside>

      {/* ═══ MAIN CONTENT AREA ═══ */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Modern Topbar (Inspired by Image 3) */}
        <header
          data-print-hide
          className="px-4 sm:px-7 py-3 border-b flex items-center justify-between gap-3 sticky top-0 z-30"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          {/* Left: Mobile menu + Crisp Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-xl border lg:hidden cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
              aria-label="Abrir menú"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-medium" style={{ color: 'var(--muted-foreground)' }}>
                Espacio de trabajo
              </span>
              <ChevronRight
                className="w-3.5 h-3.5 hidden sm:inline shrink-0"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <span className="font-bold truncate">
                {navItems.find(n => n.id === effectiveView)?.label ?? 'Resumen general'}
              </span>
            </div>
          </div>

          {/* Right: Live Quick Search + Resultados CERO + Font Size + User Avatar Dropdown */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Global Search (Ctrl K) */}
            <div className="relative hidden md:block w-56 lg:w-64">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                ref={searchInputRef}
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onChange={e => {
                  setGlobalSearch(e.target.value)
                  setSearchFocused(true)
                }}
                placeholder="Buscar colaborador..."
                className="w-full pl-8 pr-12 py-1.5 rounded-xl border text-xs outline-none transition-colors focus:border-[#273E97]"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
              <span
                className="mono text-[10px] font-semibold px-1.5 py-0.5 rounded border absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted-foreground)',
                }}
              >
                Ctrl K
              </span>

              {searchFocused && globalSearch.trim().length > 0 && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setSearchFocused(false)} />
                  <div
                    className="absolute right-0 mt-2 w-80 rounded-2xl border shadow-xl p-2 z-50 space-y-1"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                  >
                    {searchMatches.length === 0 ? (
                      <p className="text-xs px-3 py-2" style={{ color: 'var(--muted-foreground)' }}>
                        Sin colaboradores para "{globalSearch}".
                      </p>
                    ) : (
                      searchMatches.map(col => (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => {
                            setFocusedCompanyId(col.companyId)
                            setActiveView('clinical')
                            setGlobalSearch('')
                            setSearchFocused(false)
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--muted)]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {col.nombres} {col.apellidos}
                            </p>
                            <p className="mono text-[10.5px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                              HC {col.cedula} · {col.puestoTrabajo}
                            </p>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>

            <a
              href={CERO_CLINIC_INFO.resultsPortal}
              target="_blank"
              rel="noreferrer"
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors hover:bg-[var(--muted)]"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
              title="Portal de resultados en línea"
            >
              <span>Resultados</span>
              <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--muted-foreground)' }} />
            </a>

            {(currentUser.role === 'superadmin' || isMedicalRole(currentUser.role)) &&
              (db.schedulingConfig?.inAppDoctorAlerts ?? true) && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(v => !v)}
                    className="relative p-2 rounded-lg border cursor-pointer transition-colors hover:bg-[var(--muted)]"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                    title="Agenda y notificaciones del día"
                    aria-label="Notificaciones de agenda del día"
                  >
                    <Bell className="w-4 h-4" />
                    {todayDoctorAppointments.filter(a => a.status !== 'ATENDIDO').length > 0 && (
                      <span
                        className="w-2 h-2 rounded-full absolute top-1.5 right-1.5"
                        style={{ background: 'var(--primary)' }}
                      />
                    )}
                  </button>

                  {notificationsOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setNotificationsOpen(false)}
                      />
                      <div
                        className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border shadow-xl z-50 overflow-hidden"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                      >
                        <div
                          className="px-4 py-3 border-b flex items-center justify-between gap-2"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <div>
                            <p className="text-xs font-semibold">Pacientes programados hoy</p>
                            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                              {todayDoctorAppointments.length} atención(es) en agenda ({todayIso})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveView('appointments')
                              setNotificationsOpen(false)
                            }}
                            className="text-xs font-medium cursor-pointer hover:underline"
                            style={{ color: 'var(--primary)' }}
                          >
                            Ver agenda
                          </button>
                        </div>

                        <div className="max-h-64 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
                          {todayDoctorAppointments.length === 0 ? (
                            <p
                              className="px-4 py-5 text-xs text-center"
                              style={{ color: 'var(--muted-foreground)' }}
                            >
                              No hay citas programadas para hoy.
                            </p>
                          ) : (
                            todayDoctorAppointments.map(appt => {
                              const col = db.collaborators.find(c => c.id === appt.collaboratorId)
                              const comp = db.companies.find(c => c.id === appt.companyId)
                              return (
                                <button
                                  key={appt.id}
                                  type="button"
                                  onClick={() => {
                                    setFocusedCompanyId(appt.companyId)
                                    setActiveView('appointments')
                                    setNotificationsOpen(false)
                                  }}
                                  className="w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--muted)]"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="mono text-xs font-semibold shrink-0">
                                      {appt.time}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-xs font-medium truncate">
                                        {col ? `${col.nombres} ${col.apellidos}` : appt.folio}
                                      </p>
                                      <p
                                        className="text-[11px] truncate"
                                        style={{ color: 'var(--muted-foreground)' }}
                                      >
                                        {appt.motivoMolestia} · {getCompanyDisplayName(comp)}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      appt.status === 'ATENDIDO' ? 'bg-emerald-500' : 'bg-blue-600'
                                    }`}
                                  />
                                </button>
                              )
                            })
                          )}
                        </div>

                        <div
                          className="px-4 py-2.5 border-t flex items-center justify-between gap-2 text-[11px]"
                          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                        >
                          <span style={{ color: 'var(--muted-foreground)' }}>
                            {(db.schedulingConfig?.dailyEmailToDoctor ?? true)
                              ? `Resumen por correo activo (${db.schedulingConfig?.dailyEmailTime ?? '07:00'})`
                              : 'Resumen por correo desactivado'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const subject = `Agenda médica del día (${todayIso})`
                              const lines = todayDoctorAppointments.map(a => {
                                const c = db.collaborators.find(x => x.id === a.collaboratorId)
                                return `• ${a.time} — ${c ? `${c.nombres} ${c.apellidos}` : a.folio} · ${a.motivoMolestia}`
                              })
                              const body = `Agenda de hoy (${todayIso}):\n\n${lines.join('\n') || 'Sin citas registradas.'}`
                              window.location.href = `mailto:${encodeURIComponent(currentUser.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
                            }}
                            className="inline-flex items-center gap-1 font-medium cursor-pointer hover:underline"
                            style={{ color: 'var(--primary)' }}
                          >
                            <Mail className="w-3 h-3" />
                            <span>Enviar a mi correo</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

            <FontSizeControl />

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border cursor-pointer"
              style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              title="Cambiar tema claro / oscuro"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* User Profile Pill + Popover (Role Switch, Datos Demo, Logout) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen(v => !v)}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-xl border cursor-pointer transition-colors hover:border-[#273E97]"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0"
                  style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                >
                  {getInitials(currentUser.name)}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-bold max-w-[140px] truncate">{currentUser.name}</p>
                  <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                    {roleMeta.label}
                  </p>
                </div>
                <ChevronDown
                  className="w-3.5 h-3.5 hidden sm:block"
                  style={{ color: 'var(--muted-foreground)' }}
                />
              </button>

              {profileMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setProfileMenuOpen(false)} />
                  <div
                    className="absolute right-0 mt-2 w-72 rounded-2xl border shadow-xl p-3.5 z-50 space-y-3"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                  >
                    <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
                      <p className="text-xs font-extrabold">{currentUser.name}</p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {roleMeta.label} · {currentUser.email}
                      </p>
                    </div>

                    {currentUser.role === 'superadmin' && (
                      <div>
                        <label
                          className="block text-[11px] font-medium mb-1"
                          style={{ color: 'var(--muted-foreground)' }}
                        >
                          Cambiar perfil activo
                        </label>
                        <select
                          value={currentUser.id}
                          onChange={e => handleQuickSwitchUser(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border text-xs font-medium"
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
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      {currentUser.role === 'superadmin' ? <DataResetControl /> : <span />}
                      <button
                        type="button"
                        onClick={logout}
                        className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-red-500/10 text-red-600"
                        style={{ borderColor: 'rgba(220, 38, 38, 0.30)' }}
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-5 sm:p-7 max-w-7xl w-full mx-auto">
          {effectiveView === 'dashboard' &&
            (isMedicalRole(currentUser.role) ? (
              <DoctorDailyQueueView
                currentUser={currentUser}
                initialCompanyId={activeCompanyId}
                onOpenPatientConsultation={payload => setActivePatientConsultation(payload)}
                onNavigate={view => setActiveView(view as NavView)}
              />
            ) : (
              <DashboardView
                currentUser={currentUser}
                onNavigate={view => setActiveView(view as NavView)}
                onOpenPatientConsultation={payload => setActivePatientConsultation(payload)}
              />
            ))}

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

          {effectiveView === 'lab' && (
            <LabResultsView currentUser={currentUser} initialCompanyId={activeCompanyId} />
          )}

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
