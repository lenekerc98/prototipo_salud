import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  addMonthsIso,
  DEFAULT_ROLES,
  DEFAULT_SCHEDULING_CONFIG,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
  getPeriodOptionsForPackage,
  getRoleMeta,
  isMedicalRole,
  resolveOrderPeriodKey,
  resolvePackagePeriodicity,
  VERIS_BRANCHES,
} from '@/domain/catalogs'
import type {
  AppDatabase,
  AptitudeCertificate,
  AuditLogEntry,
  Collaborator,
  Company,
  CompanyExamPackage,
  EvaluationType,
  ExamCatalogItem,
  ExamOrder,
  ExamOrderItem,
  ExternalConsultationRecord,
  FemoEvaluation,
  MedicalAppointment,
  MedicalProcedureRecord,
  RoleDefinition,
  ScannedLabPhoto,
  ScannedSignedDocument,
  SchedulingConfig,
  ThFollowUpNotice,
  UserAccount,
  VaccinationRecord,
  VitalSigns,
  VitalSignsHistoryEntry,
  WorkAccidentRecord,
} from '@/domain/types'
import {
  clearOperationalRecords,
  getAutoResetOnBoot,
  loadDatabase,
  resetDatabaseToSeed,
  saveDatabase,
  SESSION_STORAGE_KEY,
  setAutoResetOnBoot,
} from '@/app/resetLocalOperations'
import {
  consumeAccessInviteFromWindow,
  isClientInviteMode,
  setClientInviteMode,
  setPrefilledLoginEmail,
} from '@/shared/lib/accessLink'
import type { ParsedPayrollRow } from '@/features/employees/services/payrollParser'

export interface ActiveSession {
  mode: 'staff' | 'collaborator'
  user?: UserAccount
  collaboratorId?: string
}

export interface ToastMessage {
  id: string
  type: 'success' | 'info' | 'warn' | 'error'
  title: string
  description?: string
}

interface AppContextValue {
  db: AppDatabase
  session: ActiveSession | null
  clientInviteMode: boolean
  theme: 'light' | 'dark'
  autoResetOnBoot: boolean
  bootWasReset: boolean
  toasts: ToastMessage[]
  toggleTheme: () => void
  setAutoReset: (enabled: boolean) => void
  notify: (type: ToastMessage['type'], title: string, description?: string) => void
  dismissToast: (id: string) => void
  loginStaff: (user: UserAccount) => void
  loginCollaborator: (collaboratorId: string) => void
  logout: () => void
  // Data lifecycle
  resetToSeed: () => void
  clearOperations: () => void
  exportDatabaseBackupJson: () => void
  importDatabaseBackupJson: (rawJson: string) => boolean
  // Companies & Clinic Branches
  clinicBranches: string[]
  addClinicBranch: (branchName: string) => void
  updateClinicBranch: (oldName: string, newName: string) => void
  deleteClinicBranch: (branchName: string) => void
  addCompany: (company: Omit<Company, 'id' | 'createdAt'>) => Company
  updateCompany: (company: Company) => void
  deleteCompany: (companyId: string) => void
  // Exam catalog & packages
  addExamToCatalog: (item: Omit<ExamCatalogItem, 'id'>) => void
  updateExamInCatalog: (item: ExamCatalogItem) => void
  deleteExamFromCatalog: (examId: string) => void
  addExamPackage: (pkg: Omit<CompanyExamPackage, 'id'>) => void
  updateExamPackage: (pkg: CompanyExamPackage, syncPendingOrders?: boolean) => void
  deleteExamPackage: (pkgId: string) => void
  // Collaborators (Nómina)
  addCollaborator: (col: Omit<Collaborator, 'id' | 'createdAt'>) => Collaborator
  importCollaboratorsBulk: (
    companyId: string,
    rows: ParsedPayrollRow[],
    autoOrderConfig?: { packageId: string; evaluationType: EvaluationType; scheduledDate: string },
  ) => { added: number; skipped: number; ordersCreated: number }
  updateCollaborator: (col: Collaborator) => void
  deleteCollaborator: (colId: string) => void
  // Exam orders & lab
  createExamOrder: (input: {
    companyId: string
    collaboratorId: string
    evaluationType: EvaluationType
    packageId?: string
    packageName: string
    periodKey?: string
    periodLabel?: string
    examIds: string[]
    scheduledDate: string
    branch: string
    notes?: string
  }) => { order: ExamOrder; created: boolean }
  updateExamOrder: (
    orderId: string,
    patch: { scheduledDate: string; branch: string; notes?: string },
  ) => void
  updateExamOrderLab: (
    orderId: string,
    items: ExamOrderItem[],
    vitals: VitalSigns | undefined,
    markReadyForDoctor: boolean,
    scannedPhotos?: ScannedLabPhoto[],
  ) => void
  deleteExamOrder: (orderId: string) => void
  // FEMO MSP & Automatic Aptitude Certificate
  saveFemoEvaluation: (
    evaluation: Omit<FemoEvaluation, 'id' | 'folio' | 'createdAt' | 'updatedAt'> & {
      id?: string
      folio?: string
    },
  ) => { femo: FemoEvaluation; certificate?: AptitudeCertificate }
  // Clinical History Additional Items (Accidents, Vaccinations, External Consultations -> Aptitude Certificate)
  addWorkAccident: (
    input: Omit<WorkAccidentRecord, 'id' | 'folio' | 'createdAt' | 'certificateId'>,
  ) => { record: WorkAccidentRecord; certificate?: AptitudeCertificate }
  addVaccination: (
    input: Omit<VaccinationRecord, 'id' | 'folio' | 'createdAt' | 'certificateId'>,
  ) => { record: VaccinationRecord; certificate?: AptitudeCertificate }
  addExternalConsultation: (
    input: Omit<ExternalConsultationRecord, 'id' | 'folio' | 'formCode' | 'createdAt' | 'certificateId'>,
  ) => { record: ExternalConsultationRecord; certificate?: AptitudeCertificate; examOrder?: ExamOrder }
  updateWorkAccident: (
    recordId: string,
    input: Omit<WorkAccidentRecord, 'id' | 'folio' | 'createdAt' | 'certificateId' | 'signedScan'>,
  ) => { record?: WorkAccidentRecord; certificate?: AptitudeCertificate }
  updateVaccination: (
    recordId: string,
    input: Omit<VaccinationRecord, 'id' | 'folio' | 'createdAt' | 'certificateId' | 'signedScan'>,
  ) => { record?: VaccinationRecord; certificate?: AptitudeCertificate }
  updateExternalConsultation: (
    recordId: string,
    input: Omit<
      ExternalConsultationRecord,
      'id' | 'folio' | 'formCode' | 'createdAt' | 'certificateId' | 'signedScan' | 'prescriptionFolio'
    >,
  ) => { record?: ExternalConsultationRecord; certificate?: AptitudeCertificate }
  deleteWorkAccident: (recordId: string) => void
  deleteVaccination: (recordId: string) => void
  deleteExternalConsultation: (recordId: string) => void
  // Nursing Vital Signs History & Medical Procedures
  addVitalSignsEntry: (
    input: Omit<VitalSignsHistoryEntry, 'id' | 'recordedAt' | 'date' | 'responsibleName' | 'responsibleRole'> & {
      date?: string
      responsibleName?: string
    },
  ) => VitalSignsHistoryEntry
  addMedicalProcedure: (
    input: Omit<MedicalProcedureRecord, 'id' | 'folio' | 'createdAt' | 'medicoNombre' | 'medicoMsp'>,
  ) => MedicalProcedureRecord
  deleteMedicalProcedure: (recordId: string) => void
  // Appointments & Scheduling Parameters
  schedulingConfig: SchedulingConfig
  updateSchedulingConfig: (patch: Partial<SchedulingConfig>) => void
  addAppointment: (
    input: Omit<MedicalAppointment, 'id' | 'folio' | 'status' | 'createdAt'>,
    options?: { silentToast?: boolean },
  ) => MedicalAppointment
  rescheduleAppointment: (
    appointmentId: string,
    patch: { date: string; time: string; branch?: string },
  ) => void
  updateAppointmentStatus: (
    appointmentId: string,
    status: MedicalAppointment['status'],
    consultationId?: string,
  ) => void
  deleteAppointment: (appointmentId: string) => void
  sendDoctorDailyDigestEmail: (
    doctor: UserAccount,
    dateIso?: string,
    options?: { openMailClient?: boolean },
  ) => { count: number; subject: string; body: string }
  recordThFollowUpNotice: (
    input: Omit<ThFollowUpNotice, 'id' | 'sentAt'>,
  ) => ThFollowUpNotice
  attachSignedScan: (
    targetType: 'FEMO' | 'ACCIDENTE' | 'VACUNA' | 'CONSULTA' | 'CERTIFICADO' | 'CONSENTIMIENTO',
    recordId: string,
    scan: ScannedSignedDocument | undefined,
  ) => void
  // Users & roles
  rolesCatalog: RoleDefinition[]
  addUser: (user: Omit<UserAccount, 'id'>) => void
  updateUser: (user: UserAccount) => void
  deleteUser: (userId: string) => void
  addRole: (role: RoleDefinition) => void
  updateRole: (role: RoleDefinition) => void
  deleteRole: (roleId: string) => void
}

const AppContext = createContext<AppContextValue | null>(null)

function nowStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function formatEcuadorIsoTimestamp(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const year = d.getFullYear()
  const month = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  const hours = pad(d.getHours())
  const minutes = pad(d.getMinutes())
  const seconds = pad(d.getSeconds())
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}-05:00`
}

function makeCode(prefix: string, seq: number): string {
  return `${prefix}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`
}

function loadInitialBootState(): {
  initialDb: AppDatabase
  initialSession: ActiveSession | null
  inviteMode: boolean
} {
  const loaded = loadDatabase()
  const invite = consumeAccessInviteFromWindow()

  if (invite) {
    const nextCompanies = [...loaded.companies]
    for (const incomingComp of invite.companies ?? []) {
      const idx = nextCompanies.findIndex(c => c.id === incomingComp.id)
      if (idx >= 0) {
        nextCompanies[idx] = { ...nextCompanies[idx], ...incomingComp }
      } else {
        nextCompanies.push(incomingComp)
      }
    }

    const incomingUser: UserAccount = { ...invite.user, active: true }
    const nextUsers = [...loaded.users]
    const uIdx = nextUsers.findIndex(
      u => u.id === incomingUser.id || u.email.toLowerCase() === incomingUser.email.toLowerCase(),
    )
    if (uIdx >= 0) {
      nextUsers[uIdx] = incomingUser
    } else {
      nextUsers.unshift(incomingUser)
    }

    const updatedDb: AppDatabase = {
      ...loaded,
      companies: nextCompanies,
      users: nextUsers,
    }
    saveDatabase(updatedDb)

    const guestMode = incomingUser.role !== 'superadmin'
    setClientInviteMode(guestMode)

    if (invite.autoLogin) {
      setPrefilledLoginEmail('')
      const nextSess: ActiveSession = { mode: 'staff', user: incomingUser }
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSess))
      } catch {
        // ignore
      }
      return { initialDb: updatedDb, initialSession: nextSess, inviteMode: guestMode }
    }

    setPrefilledLoginEmail(incomingUser.email)
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // ignore
    }
    return { initialDb: updatedDb, initialSession: null, inviteMode: guestMode }
  }

  let savedSession: ActiveSession | null = null
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    savedSession = raw ? (JSON.parse(raw) as ActiveSession) : null
  } catch {
    savedSession = null
  }

  return {
    initialDb: loaded,
    initialSession: savedSession,
    inviteMode: isClientInviteMode(),
  }
}

export function AppProvider({
  children,
  bootWasReset,
}: {
  children: React.ReactNode
  bootWasReset: boolean
}) {
  const [bootState] = useState(() => loadInitialBootState())
  const [db, setDb] = useState<AppDatabase>(bootState.initialDb)
  const [session, setSession] = useState<ActiveSession | null>(bootState.initialSession)
  const [clientInviteMode, setClientInviteModeState] = useState<boolean>(bootState.inviteMode)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('salud123.theme')
    return saved === 'dark' ? 'dark' : 'light'
  })
  const [autoResetOnBoot, setAutoResetState] = useState<boolean>(() => getAutoResetOnBoot())
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('salud123.theme', theme)
  }, [theme])

  useEffect(() => {
    saveDatabase(db)
  }, [db])

  useEffect(() => {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY)
    }
  }, [session])

  function notify(type: ToastMessage['type'], title: string, description?: string) {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts(prev => [...prev.slice(-3), { id, type, title, description }])
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, 4500)
  }

  function dismissToast(id: string) {
    setToasts(prev => prev.filter(t => t.id !== id))
  }

  const clinicBranches = useMemo<string[]>(() => {
    return db.clinicBranches && db.clinicBranches.length > 0
      ? db.clinicBranches
      : [...VERIS_BRANCHES]
  }, [db.clinicBranches])

  function addClinicBranch(branchName: string) {
    const clean = branchName.trim()
    if (!clean) return
    setDb(prev => {
      const current =
        prev.clinicBranches && prev.clinicBranches.length > 0
          ? prev.clinicBranches
          : [...VERIS_BRANCHES]
      if (current.some(b => b.toLowerCase() === clean.toLowerCase())) return prev
      return {
        ...prev,
        clinicBranches: [...current, clean],
      }
    })
    notify('success', 'Central / Sede agregada', clean)
  }

  function updateClinicBranch(oldName: string, newName: string) {
    const clean = newName.trim()
    if (!clean || clean === oldName) return
    setDb(prev => {
      const current =
        prev.clinicBranches && prev.clinicBranches.length > 0
          ? prev.clinicBranches
          : [...VERIS_BRANCHES]
      return {
        ...prev,
        clinicBranches: current.map(b => (b === oldName ? clean : b)),
        companies: prev.companies.map(c =>
          c.sucursalVeris === oldName ? { ...c, sucursalVeris: clean } : c,
        ),
        examOrders: prev.examOrders.map(o =>
          o.branch === oldName ? { ...o, branch: clean } : o,
        ),
      }
    })
    notify('success', 'Central / Sede actualizada', `${oldName} → ${clean}`)
  }

  function deleteClinicBranch(branchName: string) {
    if (clinicBranches.length <= 1) {
      notify('warn', 'Debe existir al menos 1 sede/central activa en la clínica')
      return
    }
    setDb(prev => {
      const current =
        prev.clinicBranches && prev.clinicBranches.length > 0
          ? prev.clinicBranches
          : [...VERIS_BRANCHES]
      return {
        ...prev,
        clinicBranches: current.filter(b => b !== branchName),
      }
    })
    notify('warn', 'Central / Sede eliminada', branchName)
  }

  const rolesCatalog = useMemo<RoleDefinition[]>(() => {
    const saved = db.roles ?? []
    const merged: RoleDefinition[] = DEFAULT_ROLES.map(def => {
      const override = saved.find(r => r.id === def.id)
      if (!override) return def
      let ensuredModules = [...override.modules]
      if (def.id === 'superadmin' && !ensuredModules.includes('appointments')) {
        ensuredModules = [...ensuredModules, 'appointments']
      }
      if (
        (def.id === 'superadmin' || isMedicalRole(def.id)) &&
        !ensuredModules.includes('epidemiology')
      ) {
        ensuredModules = [...ensuredModules, 'epidemiology']
      }
      return { ...def, ...override, modules: ensuredModules, isSystem: true }
    })
    for (const custom of saved) {
      if (!merged.some(m => m.id === custom.id)) {
        merged.push(custom)
      }
    }
    return merged
  }, [db.roles])

  function actorMeta() {
    if (session?.mode === 'staff' && session.user) {
      return {
        userName: session.user.name,
        userRole: getRoleMeta(session.user.role, rolesCatalog).label,
      }
    }
    return { userName: 'Sistema', userRole: 'Plataforma' }
  }

  function appendAudit(
    draft: AppDatabase,
    entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'userName' | 'userRole'>,
  ): AuditLogEntry[] {
    const actor = actorMeta()
    const item: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowStamp(),
      userName: actor.userName,
      userRole: actor.userRole,
      ...entry,
    }
    return [item, ...draft.auditLogs].slice(0, 200)
  }

  function toggleTheme() {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'))
  }

  function setAutoReset(enabled: boolean) {
    setAutoResetOnBoot(enabled)
    setAutoResetState(enabled)
    notify(
      'info',
      enabled ? 'Limpieza automática al iniciar activada' : 'Limpieza automática desactivada',
      enabled
        ? 'Al reiniciar npm run dev se restaurarán los datos iniciales limpios.'
        : 'Tus cambios locales permanecerán guardados entre reinicios.',
    )
  }

  function loginStaff(user: UserAccount) {
    if (user.role === 'superadmin') {
      setClientInviteMode(false)
      setClientInviteModeState(false)
    }
    setPrefilledLoginEmail('')
    setSession({ mode: 'staff', user })
    const rMeta = getRoleMeta(user.role, rolesCatalog)
    setDb(prev => ({
      ...prev,
      auditLogs: [
        {
          id: `aud-login-${Date.now()}`,
          timestamp: nowStamp(),
          userName: user.name,
          userRole: rMeta.label,
          companyId: user.companyIds[0],
          module: 'AUTH',
          action: 'INICIO_SESION',
          detail: `Acceso al sistema con perfil ${rMeta.label} (${user.email}).`,
          severity: 'INFO' as const,
        },
        ...prev.auditLogs,
      ].slice(0, 200),
    }))
  }

  function loginCollaborator(collaboratorId: string) {
    setSession({ mode: 'collaborator', collaboratorId })
  }

  function logout() {
    setSession(null)
  }

  function resetToSeed() {
    const seed = resetDatabaseToSeed()
    setDb(seed)
    notify(
      'success',
      'Datos demo restaurados',
      'Se restablecieron las empresas, nóminas, exámenes, fichas FEMO y certificados iniciales.',
    )
  }

  function clearOperations() {
    setDb(prev => clearOperationalRecords(prev))
    notify(
      'warn',
      'Registros operativos eliminados',
      'Nóminas, órdenes, fichas y certificados fueron vaciados. Listo para cargar desde cero.',
    )
  }

  // ─── Companies ─────────────────────────────────────────────────────────────

  function addCompany(input: Omit<Company, 'id' | 'createdAt'>): Company {
    const company: Company = {
      ...input,
      id: `emp-${Date.now()}`,
      createdAt: todayIso(),
    }
    setDb(prev => ({
      ...prev,
      companies: [company, ...prev.companies],
      auditLogs: appendAudit(prev, {
        companyId: company.id,
        module: 'EMPRESAS',
        action: 'EMPRESA_CREADA',
        detail: `Se registró la empresa ${getCompanyDisplayName(company)} (RUC ${company.ruc}).`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Empresa registrada', getCompanyDisplayName(company))
    return company
  }

  function updateCompany(company: Company) {
    setDb(prev => ({
      ...prev,
      companies: prev.companies.map(c => (c.id === company.id ? company : c)),
      auditLogs: appendAudit(prev, {
        companyId: company.id,
        module: 'EMPRESAS',
        action: 'EMPRESA_ACTUALIZADA',
        detail: `Actualizados datos corporativos de ${getCompanyDisplayName(company)}.`,
        severity: 'INFO',
      }),
    }))
    notify('success', 'Empresa actualizada', getCompanyDisplayName(company))
  }

  function deleteCompany(companyId: string) {
    const target = db.companies.find(c => c.id === companyId)
    setDb(prev => ({
      ...prev,
      companies: prev.companies.filter(c => c.id !== companyId),
      examPackages: prev.examPackages.filter(p => p.companyId !== companyId),
      collaborators: prev.collaborators.filter(col => col.companyId !== companyId),
      examOrders: prev.examOrders.filter(o => o.companyId !== companyId),
      evaluations: prev.evaluations.filter(e => e.companyId !== companyId),
      certificates: prev.certificates.filter(c => c.companyId !== companyId),
      auditLogs: appendAudit(prev, {
        module: 'EMPRESAS',
        action: 'EMPRESA_ELIMINADA',
        detail: `Se eliminó la empresa ${getCompanyDisplayName(target) || companyId} y sus registros asociados.`,
        severity: 'WARN',
      }),
    }))
    notify('warn', 'Empresa eliminada', getCompanyDisplayName(target))
  }

  // ─── Exam Catalog & Packages ───────────────────────────────────────────────

  function addExamToCatalog(item: Omit<ExamCatalogItem, 'id'>) {
    const created: ExamCatalogItem = { ...item, id: `ex-${Date.now()}` }
    setDb(prev => ({
      ...prev,
      examCatalog: [...prev.examCatalog, created],
      auditLogs: appendAudit(prev, {
        module: 'CATALOGO_EXAMENES',
        action: 'EXAMEN_AGREGADO',
        detail: `Nuevo examen agregado al catálogo: ${created.code} · ${created.name}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Examen agregado al catálogo', created.name)
  }

  function updateExamInCatalog(item: ExamCatalogItem) {
    setDb(prev => ({
      ...prev,
      examCatalog: prev.examCatalog.map(ex => (ex.id === item.id ? item : ex)),
      auditLogs: appendAudit(prev, {
        module: 'CATALOGO_EXAMENES',
        action: 'EXAMEN_ACTUALIZADO',
        detail: `Actualizado examen del catálogo: ${item.code} · ${item.name}.`,
        severity: 'INFO',
      }),
    }))
    notify('success', 'Examen actualizado', item.name)
  }

  function deleteExamFromCatalog(examId: string) {
    const target = db.examCatalog.find(e => e.id === examId)
    setDb(prev => ({
      ...prev,
      examCatalog: prev.examCatalog.filter(e => e.id !== examId),
      examPackages: prev.examPackages.map(pkg => ({
        ...pkg,
        examIds: pkg.examIds.filter(id => id !== examId),
      })),
      auditLogs: appendAudit(prev, {
        module: 'CATALOGO_EXAMENES',
        action: 'EXAMEN_ELIMINADO',
        detail: `Eliminado examen del catálogo: ${target?.code ?? examId} · ${target?.name ?? ''}.`,
        severity: 'WARN',
      }),
    }))
    notify('warn', 'Examen eliminado del catálogo', target?.name)
  }

  function addExamPackage(pkg: Omit<CompanyExamPackage, 'id'>) {
    const created: CompanyExamPackage = { ...pkg, id: `pkg-${Date.now()}` }
    setDb(prev => ({
      ...prev,
      examPackages: [created, ...prev.examPackages],
      auditLogs: appendAudit(prev, {
        companyId: pkg.companyId,
        module: 'EXAMENES_EMPRESA',
        action: 'PAQUETE_CREADO',
        detail: `Creada batería "${pkg.name}" con ${pkg.examIds.length} exámenes.`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Batería de exámenes creada', pkg.name)
  }

  function updateExamPackage(pkg: CompanyExamPackage, syncPendingOrders = false) {
    let syncedOrdersCount = 0
    setDb(prev => {
      const nextOrders = syncPendingOrders
        ? prev.examOrders.map(o => {
          if (
            o.packageId !== pkg.id ||
            (o.status !== 'PROGRAMADO' && o.status !== 'EN_LABORATORIO')
          ) {
            return o
          }
          syncedOrdersCount++
          // Conserva resultados ya completados; sincroniza los exámenes pendientes con el plan actualizado
          const existingById = new Map(o.items.map(it => [it.examId, it]))
          const nextItems: ExamOrderItem[] = []

          for (const eid of pkg.examIds) {
            const found = existingById.get(eid)
            if (found) {
              nextItems.push(found)
            } else {
              const ex = prev.examCatalog.find(e => e.id === eid)
              if (ex) {
                nextItems.push({
                  examId: ex.id,
                  examCode: ex.code,
                  examName: ex.name,
                  category: ex.category,
                  status: 'PENDIENTE',
                  resultValue: '',
                  unit: ex.unit,
                  referenceRange: ex.referenceRange,
                  interpretation: 'PENDIENTE',
                })
              }
            }
          }

          // Mantener cualquier examen ya completado aunque se haya quitado del plan
          for (const oldItem of o.items) {
            if (oldItem.status === 'COMPLETADO' && !nextItems.some(x => x.examId === oldItem.examId)) {
              nextItems.push(oldItem)
            }
          }

          return {
            ...o,
            packageName: pkg.name,
            evaluationType: pkg.evaluationTypes[0] ?? o.evaluationType,
            items: nextItems,
          }
        })
        : prev.examOrders

      return {
        ...prev,
        examPackages: prev.examPackages.map(p => (p.id === pkg.id ? pkg : p)),
        examOrders: nextOrders,
        auditLogs: appendAudit(prev, {
          companyId: pkg.companyId,
          module: 'EXAMENES_EMPRESA',
          action: 'PAQUETE_ACTUALIZADO',
          detail: `Actualizado plan "${pkg.name}" (${pkg.examIds.length} exámenes)${syncedOrdersCount > 0 ? ` · sincronizadas ${syncedOrdersCount} orden(es) pendientes` : ''
            }.`,
          severity: 'INFO',
        }),
      }
    })
    notify(
      'success',
      'Plan de exámenes actualizado',
      syncPendingOrders
        ? `${pkg.name} actualizado y sincronizado en órdenes pendientes en laboratorio.`
        : pkg.name,
    )
  }

  function deleteExamPackage(pkgId: string) {
    const hasOrders = db.examOrders.some(o => o.packageId === pkgId)
    if (hasOrders) {
      notify(
        'warn',
        'No se puede eliminar este plan',
        'Ya existen órdenes asignadas a colaboradores con este plan. Puedes editarlo sin eliminar el historial.',
      )
      return
    }
    setDb(prev => ({
      ...prev,
      examPackages: prev.examPackages.filter(p => p.id !== pkgId),
    }))
    notify('warn', 'Plan eliminado')
  }

  // ─── Collaborators (Nómina) ────────────────────────────────────────────────

  function addCollaborator(input: Omit<Collaborator, 'id' | 'createdAt'>): Collaborator {
    const col: Collaborator = {
      ...input,
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: todayIso(),
    }
    setDb(prev => ({
      ...prev,
      collaborators: [col, ...prev.collaborators],
      auditLogs: appendAudit(prev, {
        companyId: col.companyId,
        module: 'NOMINA',
        action: 'COLABORADOR_AGREGADO',
        detail: `Ingresado colaborador ${col.nombres} ${col.apellidos} (CI ${col.cedula}) · ${col.puestoTrabajo}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Colaborador registrado', `${col.nombres} ${col.apellidos}`)
    return col
  }

  function importCollaboratorsBulk(
    companyId: string,
    rows: ParsedPayrollRow[],
    autoOrderConfig?: { packageId: string; evaluationType: EvaluationType; scheduledDate: string },
  ) {
    const validRows = rows.filter(r => r.valid)
    const existingCedulas = new Set(
      db.collaborators.filter(c => c.companyId === companyId).map(c => c.cedula),
    )

    const company = db.companies.find(c => c.id === companyId)
    const pkg = autoOrderConfig
      ? db.examPackages.find(p => p.id === autoOrderConfig.packageId)
      : undefined

    const newCollaborators: Collaborator[] = []
    const newOrders: ExamOrder[] = []
    let skipped = 0
    let seq = db.examOrders.length + 101

    for (const row of validRows) {
      if (existingCedulas.has(row.cedula)) {
        skipped++
        continue
      }
      existingCedulas.add(row.cedula)
      const colId = `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      newCollaborators.push({
        id: colId,
        companyId,
        cedula: row.cedula,
        nombres: row.nombres,
        apellidos: row.apellidos,
        fechaNacimiento: row.fechaNacimiento,
        sexo: row.sexo,
        telefono: row.telefono,
        email: row.email,
        area: row.area,
        puestoTrabajo: row.puestoTrabajo,
        ciuo: row.ciuo,
        fechaIngresoEmpresa: row.fechaIngresoEmpresa || todayIso(),
        fechaSalidaEmpresa:
          row.fechaSalidaEmpresa || (row.estadoLaboral === 'RETIRADO' ? todayIso() : undefined),
        grupoPrioritario: 'Ninguno',
        tipoSangre: row.tipoSangre,
        estadoLaboral: row.estadoLaboral,
        alergias: row.alergias,
        createdAt: todayIso(),
      })

      if (pkg && autoOrderConfig) {
        const pkgPeriodicity = resolvePackagePeriodicity(pkg)
        const defaultPeriod = getPeriodOptionsForPackage(pkgPeriodicity)[0]
        const items: ExamOrderItem[] = pkg.examIds
          .map(eid => db.examCatalog.find(e => e.id === eid))
          .filter((e): e is ExamCatalogItem => Boolean(e))
          .map(ex => ({
            examId: ex.id,
            examCode: ex.code,
            examName: ex.name,
            category: ex.category,
            status: 'PENDIENTE',
            resultValue: '',
            unit: ex.unit,
            referenceRange: ex.referenceRange,
            interpretation: 'PENDIENTE',
          }))

        newOrders.push({
          id: `ord-${Date.now()}-${seq}`,
          folio: makeCode('ORD', seq++),
          companyId,
          collaboratorId: colId,
          evaluationType: autoOrderConfig.evaluationType,
          packageId: pkg.id,
          packageName: pkg.name,
          periodKey: defaultPeriod?.key,
          periodLabel: defaultPeriod?.label,
          scheduledDate: autoOrderConfig.scheduledDate,
          branch: company?.sucursalVeris ?? 'Central Guayaquil · Kennedy Norte',
          status: 'EN_LABORATORIO',
          items,
          createdAt: todayIso(),
          createdBy: actorMeta().userName,
        })
      }
    }

    if (newCollaborators.length > 0) {
      setDb(prev => ({
        ...prev,
        collaborators: [...newCollaborators, ...prev.collaborators],
        examOrders: [...newOrders, ...prev.examOrders],
        auditLogs: appendAudit(prev, {
          companyId,
          module: 'NOMINA',
          action: 'CARGA_MASIVA_NOMINA',
          detail: `Importados ${newCollaborators.length} colaboradores para ${getCompanyDisplayName(company) || companyId}${newOrders.length > 0 ? ` y generadas ${newOrders.length} órdenes de exámenes (${pkg?.name})` : ''
            }.`,
          severity: 'SUCCESS',
        }),
      }))
    }

    notify(
      newCollaborators.length > 0 ? 'success' : 'warn',
      `Nómina procesada: ${newCollaborators.length} cargados`,
      skipped > 0
        ? `${skipped} omitidos por cédula duplicada.${newOrders.length ? ` ${newOrders.length} órdenes enviadas a laboratorio.` : ''}`
        : newOrders.length > 0
          ? `${newOrders.length} órdenes de exámenes enviadas automáticamente a laboratorio.`
          : 'Colaboradores disponibles para asignación de exámenes y fichas FEMO.',
    )

    return { added: newCollaborators.length, skipped, ordersCreated: newOrders.length }
  }

  function updateCollaborator(col: Collaborator) {
    setDb(prev => ({
      ...prev,
      collaborators: prev.collaborators.map(c => (c.id === col.id ? col : c)),
    }))
    notify('success', 'Colaborador actualizado', `${col.nombres} ${col.apellidos}`)
  }

  function deleteCollaborator(colId: string) {
    const col = db.collaborators.find(c => c.id === colId)
    setDb(prev => ({
      ...prev,
      collaborators: prev.collaborators.filter(c => c.id !== colId),
      examOrders: prev.examOrders.filter(o => o.collaboratorId !== colId),
      evaluations: prev.evaluations.filter(e => e.collaboratorId !== colId),
      certificates: prev.certificates.filter(c => c.collaboratorId !== colId),
      auditLogs: appendAudit(prev, {
        companyId: col?.companyId,
        module: 'NOMINA',
        action: 'COLABORADOR_ELIMINADO',
        detail: `Eliminado registro de ${col ? `${col.nombres} ${col.apellidos}` : colId}.`,
        severity: 'WARN',
      }),
    }))
    notify('warn', 'Colaborador eliminado')
  }

  // ─── Exam Orders & Lab ─────────────────────────────────────────────────────

  function createExamOrder(input: {
    companyId: string
    collaboratorId: string
    evaluationType: EvaluationType
    packageId?: string
    packageName: string
    periodKey?: string
    periodLabel?: string
    examIds: string[]
    scheduledDate: string
    branch: string
    notes?: string
  }): { order: ExamOrder; created: boolean } {
    const col = db.collaborators.find(c => c.id === input.collaboratorId)
    const pkg = input.packageId ? db.examPackages.find(p => p.id === input.packageId) : undefined
    const targetPeriodKey =
      input.periodKey ||
      resolveOrderPeriodKey(
        {
          evaluationType: input.evaluationType,
          scheduledDate: input.scheduledDate,
        },
        pkg,
      )

    const existingDuplicate = input.packageId
      ? db.examOrders.find(
        o =>
          o.collaboratorId === input.collaboratorId &&
          o.packageId === input.packageId &&
          resolveOrderPeriodKey(o, pkg) === targetPeriodKey,
      )
      : undefined

    if (existingDuplicate) {
      notify(
        'warn',
        'Plan ya asignado en este periodo',
        `${col ? `${col.nombres} ${col.apellidos}` : 'El colaborador'} ya tiene asignado "${input.packageName}" en ${input.periodLabel ?? targetPeriodKey} (${existingDuplicate.folio}). Selecciona otro año/periodo si corresponde a un nuevo control.`,
      )
      return { order: existingDuplicate, created: false }
    }

    const seq = db.examOrders.length + 101
    const items: ExamOrderItem[] = input.examIds
      .map(id => db.examCatalog.find(e => e.id === id))
      .filter((e): e is ExamCatalogItem => Boolean(e))
      .map(ex => ({
        examId: ex.id,
        examCode: ex.code,
        examName: ex.name,
        category: ex.category,
        status: 'PENDIENTE',
        resultValue: '',
        unit: ex.unit,
        referenceRange: ex.referenceRange,
        interpretation: 'PENDIENTE',
      }))

    const order: ExamOrder = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      folio: makeCode('ORD', seq),
      companyId: input.companyId,
      collaboratorId: input.collaboratorId,
      evaluationType: input.evaluationType,
      packageId: input.packageId,
      packageName: input.packageName,
      periodKey: targetPeriodKey,
      periodLabel: input.periodLabel ?? targetPeriodKey,
      scheduledDate: input.scheduledDate,
      branch: input.branch,
      status: 'EN_LABORATORIO',
      items,
      notes: input.notes,
      createdAt: todayIso(),
      createdBy: actorMeta().userName,
    }

    setDb(prev => ({
      ...prev,
      collaborators: prev.collaborators.map(c => {
        if (c.id !== input.collaboratorId) return c
        if (input.evaluationType === 'INGRESO') {
          return { ...c, estadoLaboral: 'EN_INGRESO' as const }
        }
        if (input.evaluationType === 'REINTEGRO') {
          return { ...c, estadoLaboral: 'REINTEGRO' as const }
        }
        return c
      }),
      examOrders: [order, ...prev.examOrders],
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'EXAMENES_EMPRESA',
        action: 'ORDEN_GENERADA',
        detail: `Orden ${order.folio} (${input.evaluationType}) con ${items.length} exámenes para ${col ? `${col.nombres} ${col.apellidos}` : input.collaboratorId
          }.`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', `Orden ${order.folio} generada`, `${items.length} exámenes enviados a laboratorio.`)
    return { order, created: true }
  }

  function updateExamOrder(
    orderId: string,
    patch: { scheduledDate: string; branch: string; notes?: string },
  ) {
    const target = db.examOrders.find(o => o.id === orderId)
    if (!target || target.status === 'EVALUADO_CON_CERTIFICADO') {
      notify('warn', 'Orden cerrada', 'No se puede modificar una orden que ya tiene certificado emitido.')
      return
    }
    setDb(prev => ({
      ...prev,
      examOrders: prev.examOrders.map(o =>
        o.id === orderId
          ? {
            ...o,
            scheduledDate: patch.scheduledDate,
            branch: patch.branch,
            notes: patch.notes,
          }
          : o,
      ),
      auditLogs: appendAudit(prev, {
        companyId: target.companyId,
        module: 'EXAMENES_EMPRESA',
        action: 'ORDEN_REPROGRAMADA',
        detail: `Actualizada orden ${target.folio}: fecha ${patch.scheduledDate} · ${patch.branch}.`,
        severity: 'INFO',
      }),
    }))
    notify('success', `Orden ${target.folio} actualizada`, `${patch.scheduledDate} · ${patch.branch}`)
  }

  function updateExamOrderLab(
    orderId: string,
    items: ExamOrderItem[],
    vitals: VitalSigns | undefined,
    markReadyForDoctor: boolean,
    scannedPhotos?: ScannedLabPhoto[],
  ) {
    const order = db.examOrders.find(o => o.id === orderId)
    const allCompleted = items.every(i => i.status === 'COMPLETADO')
    const nextStatus: ExamOrder['status'] =
      markReadyForDoctor || allCompleted ? 'LISTO_PARA_MEDICO' : 'EN_LABORATORIO'

    const actor = actorMeta()
    setDb(prev => {
      const nextVitalHistory = [...(prev.vitalSignsHistory ?? [])]
      if (vitals && order) {
        const entry: VitalSignsHistoryEntry = {
          id: `vs-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          companyId: order.companyId,
          collaboratorId: order.collaboratorId,
          orderId: order.id,
          recordedAt: nowStamp(),
          date: todayIso(),
          vitals,
          responsibleName: actor.userName,
          responsibleRole: actor.userRole,
          notes: `Registrado con orden ${order.folio}`,
        }
        const existingIdx = nextVitalHistory.findIndex(
          v => v.orderId === order.id && v.date === entry.date,
        )
        if (existingIdx >= 0) {
          nextVitalHistory[existingIdx] = entry
        } else {
          nextVitalHistory.unshift(entry)
        }
      }
      return {
        ...prev,
        examOrders: prev.examOrders.map(o =>
          o.id === orderId
            ? {
              ...o,
              items,
              vitals,
              scannedPhotos: scannedPhotos ?? o.scannedPhotos,
              status: nextStatus,
            }
            : o,
        ),
        vitalSignsHistory: nextVitalHistory,
        auditLogs: appendAudit(prev, {
          companyId: order?.companyId,
          module: 'LABORATORIO',
          action: nextStatus === 'LISTO_PARA_MEDICO' ? 'RESULTADOS_ENVIADOS_MEDICO' : 'RESULTADOS_GUARDADOS',
          detail: `Actualizados resultados de exámenes para orden ${order?.folio ?? orderId} (${items.filter(i => i.status === 'COMPLETADO').length
            }/${items.length} completados).`,
          severity: nextStatus === 'LISTO_PARA_MEDICO' ? 'SUCCESS' : 'INFO',
        }),
      }
    })

    notify(
      'success',
      nextStatus === 'LISTO_PARA_MEDICO'
        ? 'Resultados derivados a Médico Ocupacional'
        : 'Resultados guardados en progreso',
      nextStatus === 'LISTO_PARA_MEDICO'
        ? 'El médico ya puede abrir la ficha FEMO con todos los exámenes precargados.'
        : 'Puedes continuar editando los exámenes pendientes.',
    )
  }

  function deleteExamOrder(orderId: string) {
    setDb(prev => ({
      ...prev,
      examOrders: prev.examOrders.filter(o => o.id !== orderId),
    }))
    notify('warn', 'Orden de exámenes eliminada')
  }

  // ─── FEMO MSP & Automatic Aptitude Certificate ─────────────────────────────

  function saveFemoEvaluation(
    input: Omit<FemoEvaluation, 'id' | 'folio' | 'createdAt' | 'updatedAt'> & {
      id?: string
      folio?: string
    },
  ): { femo: FemoEvaluation; certificate?: AptitudeCertificate } {
    const existing = input.id ? db.evaluations.find(e => e.id === input.id) : undefined
    const seq = db.evaluations.length + 110
    const femoId = existing?.id ?? `femo-${Date.now()}`
    const folio = existing?.folio ?? input.folio ?? makeCode('FEMO', seq)

    const company = db.companies.find(c => c.id === input.companyId)
    const collaborator = db.collaborators.find(c => c.id === input.collaboratorId)
    const emissionTimestamp = formatEcuadorIsoTimestamp(new Date())

    let generatedCert: AptitudeCertificate | undefined
    const requiresAptitudeAndCertificate = input.evaluationType !== 'PERIODICO'

    if (input.status === 'EMITIDO' && requiresAptitudeAndCertificate && company && collaborator) {
      const existingCert = existing?.certificateId
        ? db.certificates.find(c => c.id === existing.certificateId)
        : undefined

      const certId = existingCert?.id ?? `cert-${Date.now()}`
      const certFolio = existingCert?.folio ?? makeCode('CERT-MSP', seq)
      const initials = `${collaborator.nombres[0] ?? 'X'}${collaborator.apellidos[0] ?? 'X'}`.toUpperCase()
      const aptShort = input.aptitud.slice(0, 4).toUpperCase()
      const verificationCode =
        existingCert?.verificationCode ??
        `S123-${input.evaluationDate.slice(2, 7).replace('-', '')}-${initials}${collaborator.cedula.slice(-2)}-${aptShort}`

      generatedCert = {
        id: certId,
        folio: certFolio,
        verificationCode,
        femoId,
        companyId: company.id,
        companyRuc: company.ruc,
        companyName: company.razonSocial,
        companyCiiu: company.ciiu,
        collaboratorId: collaborator.id,
        collaboratorCedula: collaborator.cedula,
        collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
        collaboratorSex: collaborator.sexo,
        puestoTrabajo: input.puestoEvaluado || collaborator.puestoTrabajo,
        area: collaborator.area,
        evaluationType: input.evaluationType,
        issueDate: input.evaluationDate,
        signedAt: emissionTimestamp,
        validUntil: addMonthsIso(input.evaluationDate, input.periodicidadControlMeses || 12),
        aptitud: input.aptitud,
        detalleLimitaciones:
          input.detalleLimitaciones.trim() ||
          (input.aptitud === 'APTO'
            ? 'Sin restricciones médicas para el desempeño del puesto evaluado.'
            : 'Cumplir seguimiento médico según recomendaciones.'),
        recomendacionesEmpresa:
          input.recomendaciones.trim() || 'Mantener programa de vigilancia de salud ocupacional y uso de EPP.',
        eppRecomendado: input.eppRecomendado,
        medicoNombre: input.medicoNombre,
        medicoMsp: input.medicoMsp,
        medicoEspecialidad: input.medicoEspecialidad,
        sucursal: company.sucursalVeris,
        retiroEvaluacion: input.evaluationType === 'RETIRO' ? input.retiroEvaluacion : undefined,
      }
    }

    const femo: FemoEvaluation = {
      ...input,
      id: femoId,
      folio,
      certificateId: generatedCert?.id ?? existing?.certificateId,
      signedAt: input.status === 'EMITIDO' ? emissionTimestamp : existing?.signedAt,
      createdAt: existing?.createdAt ?? todayIso(),
      updatedAt: todayIso(),
    }

    setDb(prev => {
      const nextEvaluations = existing
        ? prev.evaluations.map(e => (e.id === femoId ? femo : e))
        : [femo, ...prev.evaluations]

      const nextCertificates = generatedCert
        ? prev.certificates.some(c => c.id === generatedCert!.id)
          ? prev.certificates.map(c => (c.id === generatedCert!.id ? generatedCert! : c))
          : [generatedCert, ...prev.certificates]
        : prev.certificates

      const nextOrders =
        femo.orderId && femo.status === 'EMITIDO'
          ? prev.examOrders.map(o =>
            o.id === femo.orderId ? { ...o, status: 'EVALUADO_CON_CERTIFICADO' as const } : o,
          )
          : prev.examOrders

      const nextCollaborators =
        femo.status === 'EMITIDO'
          ? prev.collaborators.map(c => {
            if (c.id !== femo.collaboratorId) return c
            if (femo.evaluationType === 'INGRESO' && femo.aptitud !== 'NO_APTO') {
              return { ...c, estadoLaboral: 'ACTIVO' as const }
            }
            if (femo.evaluationType === 'REINTEGRO' && femo.aptitud !== 'NO_APTO') {
              return { ...c, estadoLaboral: 'ACTIVO' as const }
            }
            if (femo.evaluationType === 'RETIRO') {
              return {
                ...c,
                estadoLaboral: 'RETIRADO' as const,
                fechaSalidaEmpresa: c.fechaSalidaEmpresa || femo.evaluationDate || todayIso(),
              }
            }
            return c
          })
          : prev.collaborators

      return {
        ...prev,
        evaluations: nextEvaluations,
        certificates: nextCertificates,
        examOrders: nextOrders,
        collaborators: nextCollaborators,
        auditLogs: appendAudit(prev, {
          companyId: femo.companyId,
          module: 'FEMO_MSP',
          action: femo.status === 'EMITIDO' ? 'FEMO_Y_CERTIFICADO_EMITIDOS' : 'FEMO_BORRADOR_GUARDADO',
          detail:
            femo.status === 'EMITIDO'
              ? `Emitida ficha ${femo.folio} (${femo.evaluationType}) para ${collaborator ? `${collaborator.nombres} ${collaborator.apellidos}` : femo.collaboratorId
              } · Certificado ${generatedCert?.folio ?? ''} (${femo.aptitud}).`
              : `Guardado borrador de ficha ${femo.folio}.`,
          severity: femo.status === 'EMITIDO' ? 'SUCCESS' : 'INFO',
        }),
      }
    })

    if (generatedCert) {
      notify(
        'success',
        `Certificado ${generatedCert.folio} generado automáticamente`,
        'Los datos del colaborador se precargaron listos para imprimir y compartir con la empresa.',
      )
    } else if (femo.status === 'EMITIDO' && femo.evaluationType === 'PERIODICO') {
      notify(
        'success',
        `Ficha Periódica ${femo.folio} guardada en Historia Clínica`,
        'Las evaluaciones periódicas se archivan en la historia clínica ocupacional (sin emitir Certificado de Aptitud).',
      )
    } else {
      notify('info', `Borrador ${femo.folio} guardado`, 'Puedes retomarlo cuando desees emitir la ficha.')
    }

    return { femo, certificate: generatedCert }
  }

  // ─── Clinical History: Accidents, Vaccinations & External Consultations ────

  function buildAuxiliaryCertificate(params: {
    companyId: string
    collaboratorId: string
    refId: string
    issueDate: string
    aptitud: AptitudeCertificate['aptitud']
    detalleLimitaciones: string
    recomendaciones: string
    medicoNombre: string
    medicoMsp: string
    medicoEspecialidad?: string
    originLabel: string
    certificateKind?: AptitudeCertificate['certificateKind']
    diasReposo?: number
    reposoDesde?: string
    reposoHasta?: string
    tipoReposo?: 'ABSOLUTO' | 'RELATIVO'
    horaAtencion?: string
    diagnosticoCertificado?: string
  }): AptitudeCertificate | undefined {
    const company = db.companies.find(c => c.id === params.companyId)
    const collaborator = db.collaborators.find(c => c.id === params.collaboratorId)
    if (!company || !collaborator) return undefined

    const kind = params.certificateKind ?? 'APTITUD'
    const seq = db.certificates.length + 301
    const certId = `cert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
    const prefix =
      kind === 'DESCANSO_MEDICO' ? 'CMD-MSP' : kind === 'ATENCION' ? 'CMA-MSP' : 'CERT-MSP'
    const folio = makeCode(prefix, seq)
    const initials = `${collaborator.nombres[0] ?? 'X'}${collaborator.apellidos[0] ?? 'X'}`.toUpperCase()
    const aptShort =
      kind === 'DESCANSO_MEDICO'
        ? 'DESC'
        : kind === 'ATENCION'
          ? 'ATEN'
          : params.aptitud.slice(0, 4).toUpperCase()
    const verificationCode = `S123-${params.issueDate.slice(2, 7).replace('-', '')}-${initials}${collaborator.cedula.slice(-2)}-${aptShort}`

    return {
      id: certId,
      folio,
      verificationCode,
      femoId: params.refId,
      certificateKind: kind,
      companyId: company.id,
      companyRuc: company.ruc,
      companyName: company.razonSocial,
      companyCiiu: company.ciiu,
      collaboratorId: collaborator.id,
      collaboratorCedula: collaborator.cedula,
      collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
      collaboratorSex: collaborator.sexo,
      puestoTrabajo: collaborator.puestoTrabajo,
      area: collaborator.area,
      evaluationType: 'REINTEGRO',
      originLabel: params.originLabel,
      issueDate: params.issueDate,
      signedAt: formatEcuadorIsoTimestamp(new Date()),
      validUntil:
        kind === 'DESCANSO_MEDICO' && params.reposoHasta
          ? params.reposoHasta
          : addMonthsIso(params.issueDate, 6),
      aptitud: params.aptitud,
      detalleLimitaciones:
        params.detalleLimitaciones.trim() ||
        'Sin restricciones médicas adicionales tras la atención registrada.',
      recomendacionesEmpresa:
        params.recomendaciones.trim() ||
        'Cumplir seguimiento ocupacional y recomendaciones médicas emitidas.',
      eppRecomendado: [],
      medicoNombre: params.medicoNombre,
      medicoMsp: params.medicoMsp,
      medicoEspecialidad:
        params.medicoEspecialidad ?? 'Medicina del Trabajo y Salud Ocupacional',
      sucursal: company.sucursalVeris,
      diasReposo: params.diasReposo,
      reposoDesde: params.reposoDesde,
      reposoHasta: params.reposoHasta,
      tipoReposo: params.tipoReposo,
      horaAtencion: params.horaAtencion,
      diagnosticoCertificado: params.diagnosticoCertificado,
    }
  }

  function addWorkAccident(
    input: Omit<WorkAccidentRecord, 'id' | 'folio' | 'createdAt' | 'certificateId'>,
  ) {
    const seq = (db.workAccidents?.length ?? 0) + 1
    const id = `acc-${Date.now()}`
    const folio = makeCode('ACC', seq)
    const cert = buildAuxiliaryCertificate({
      companyId: input.companyId,
      collaboratorId: input.collaboratorId,
      refId: folio,
      issueDate: input.eventDate,
      aptitud: input.aptitud,
      detalleLimitaciones: input.detalleLimitaciones,
      recomendaciones: input.recomendaciones,
      medicoNombre: input.medicoNombre,
      medicoMsp: input.medicoMsp,
      originLabel: `Accidente Laboral (${folio})`,
    })

    const record: WorkAccidentRecord = {
      ...input,
      id,
      folio,
      certificateId: cert?.id,
      createdAt: todayIso(),
    }

    setDb(prev => ({
      ...prev,
      workAccidents: [record, ...(prev.workAccidents ?? [])],
      certificates: cert ? [cert, ...prev.certificates] : prev.certificates,
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'ACCIDENTES_LABORALES',
        action: 'ACCIDENTE_Y_APTITUD_REGISTRADOS',
        detail: `Registrado accidente laboral ${folio} (${input.tipoLesion}) con signos vitales y certificado ${cert?.folio ?? ''}.`,
        severity: 'WARN',
      }),
    }))
    notify(
      'success',
      `Accidente ${folio} y Certificado de Aptitud emitidos`,
      'Registrado en el historial clínico con signos vitales.',
    )
    return { record, certificate: cert }
  }

  function addVaccination(
    input: Omit<VaccinationRecord, 'id' | 'folio' | 'createdAt' | 'certificateId'>,
  ) {
    const seq = (db.vaccinations?.length ?? 0) + 1
    const id = `vac-${Date.now()}`
    const folio = makeCode('VAC', seq)
    const cert = buildAuxiliaryCertificate({
      companyId: input.companyId,
      collaboratorId: input.collaboratorId,
      refId: folio,
      issueDate: input.date,
      aptitud: input.aptitud,
      detalleLimitaciones: `Vacunación aplicada: ${input.vacunaNombre} (${input.dosis.replace(/_/g, ' ')}) · Lote ${input.lote}.`,
      recomendaciones:
        input.observaciones ||
        (input.proximaDosis
          ? `Acudir a próxima dosis programada el ${input.proximaDosis}.`
          : 'Esquema de inmunización registrado sin reacciones adversas.'),
      medicoNombre: input.medicoNombre,
      medicoMsp: input.medicoMsp,
      originLabel: `Atención Médica · Vacunación (${input.vacunaNombre})`,
    })

    const record: VaccinationRecord = {
      ...input,
      id,
      folio,
      certificateId: cert?.id,
      createdAt: todayIso(),
    }

    setDb(prev => ({
      ...prev,
      vaccinations: [record, ...(prev.vaccinations ?? [])],
      certificates: cert ? [cert, ...prev.certificates] : prev.certificates,
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'VACUNACIONES',
        action: 'VACUNA_Y_APTITUD_REGISTRADAS',
        detail: `Registrada vacuna ${input.vacunaNombre} (${folio}) con signos vitales y certificado ${cert?.folio ?? ''}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify(
      'success',
      `Vacunación ${folio} y Certificado de Aptitud emitidos`,
      `${input.vacunaNombre} · Lote ${input.lote}`,
    )
    return { record, certificate: cert }
  }

  function addExternalConsultation(
    input: Omit<
      ExternalConsultationRecord,
      'id' | 'folio' | 'formCode' | 'createdAt' | 'certificateId'
    >,
  ) {
    const seq = (db.externalConsultations?.length ?? 0) + 1
    const id = `cex-${Date.now()}`
    const folio = makeCode('HCU002', seq)
    const prescriptionFolio = makeCode('RX-MSP', seq)
    const choice = input.certificateChoice ?? (input.diasReposo > 0 ? 'DESCANSO_MEDICO' : 'ATENCION')

    const diagnosticoCertificado =
      input.incluirCie10EnCertificado && input.diagnosticos.length > 0
        ? input.diagnosticos.map(d => `${d.code} · ${d.description}`).join('; ')
        : undefined

    // If doctor selected exams from the 23-section lab sheet or internal catalog, create a linked ExamOrder
    let createdExamOrder: ExamOrder | undefined
    const requestedIds = (input.requestedExamIds ?? []).filter(Boolean)
    const labOrderTests = input.labOrderRequest?.selectedTests ?? []
    if (requestedIds.length > 0 || labOrderTests.length > 0) {
      const comp = db.companies.find(c => c.id === input.companyId)
      const orderSeq = db.examOrders.length + 101
      const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
      const orderFolio = makeCode('ORD', orderSeq)
      const catalogItems: ExamOrderItem[] = requestedIds
        .map(eid => db.examCatalog.find(ex => ex.id === eid))
        .filter((ex): ex is ExamCatalogItem => Boolean(ex))
        .map(
          (ex): ExamOrderItem => ({
            examId: ex.id,
            examCode: ex.code,
            examName: ex.name,
            category: ex.category,
            status: 'PENDIENTE',
            resultValue: '',
            referenceRange: ex.referenceRange,
            interpretation: 'PENDIENTE',
          }),
        )
      const sheetItems: ExamOrderItem[] = labOrderTests.map((t, idx): ExamOrderItem => {
        const matched = db.examCatalog.find(ex =>
          ex.name.toLowerCase().includes(t.testName.toLowerCase().slice(0, 10)),
        )
        return {
          examId: matched?.id ?? `lab-custom-${idx + 1}`,
          examCode: matched?.code ?? `LAB-${String(idx + 1).padStart(2, '0')}`,
          examName: t.testName,
          category: matched?.category ?? 'Laboratorio',
          status: 'PENDIENTE',
          resultValue: '',
          referenceRange: matched?.referenceRange ?? 'Según método de laboratorio',
          interpretation: 'PENDIENTE',
          observations: t.section,
        }
      })
      const items = sheetItems.length > 0 ? sheetItems : catalogItems

      if (items.length > 0) {
        createdExamOrder = {
          id: orderId,
          folio: orderFolio,
          companyId: input.companyId,
          collaboratorId: input.collaboratorId,
          evaluationType: 'REINTEGRO',
          packageName: `Orden Laboratorio Consulta (${folio})`,
          periodKey: `CEX-${input.date}`,
          periodLabel: `Consulta ${input.date}`,
          scheduledDate: input.date,
          branch: comp?.sucursalVeris ?? clinicBranches[0] ?? 'Central Guayaquil · Kennedy Norte',
          status: 'PROGRAMADO',
          items,
          vitals: input.signosVitales,
          notes: `Pruebas solicitadas por ${input.medicoNombre} en Consulta Externa ${folio} (${input.labOrderRequest?.prioridad ?? 'RUTINA'}).`,
          createdAt: todayIso(),
          createdBy: input.medicoNombre,
        }
      }
    }

    const labOrderWithFolio =
      input.labOrderRequest &&
      (input.labOrderRequest.selectedTests.length > 0 || input.labOrderRequest.otrosExamenes?.trim())
        ? {
            ...input.labOrderRequest,
            folio: input.labOrderRequest.folio || makeCode('ORD-LAB', seq),
          }
        : undefined

    const physioPlanWithFolio =
      input.physioPlan && input.physioPlan.selectedItems.length > 0
        ? {
            ...input.physioPlan,
            folio: input.physioPlan.folio || makeCode('TER-FIS', seq),
          }
        : undefined

    const cert =
      choice === 'NINGUNO'
        ? undefined
        : buildAuxiliaryCertificate({
          companyId: input.companyId,
          collaboratorId: input.collaboratorId,
          refId: folio,
          issueDate: input.date,
          aptitud: input.aptitud,
          detalleLimitaciones: input.detalleLimitaciones,
          recomendaciones: input.recomendaciones,
          medicoNombre: input.medicoNombre,
          medicoMsp: input.medicoMsp,
          medicoEspecialidad: input.especialidad,
          certificateKind: choice,
          diasReposo: choice === 'DESCANSO_MEDICO' ? Math.max(1, input.diasReposo || 1) : 0,
          reposoDesde: choice === 'DESCANSO_MEDICO' ? input.reposoDesde || input.date : undefined,
          reposoHasta: choice === 'DESCANSO_MEDICO' ? input.reposoHasta : undefined,
          tipoReposo: choice === 'DESCANSO_MEDICO' ? input.tipoReposo ?? 'ABSOLUTO' : undefined,
          horaAtencion: input.horaAtencion,
          diagnosticoCertificado,
          originLabel:
            choice === 'DESCANSO_MEDICO'
              ? `Certificado de Descanso Médico (${Math.max(1, input.diasReposo || 1)} día(s)) · ${input.especialidad}`
              : choice === 'ATENCION'
                ? `Certificado Médico de Atención · ${input.especialidad}`
                : input.tipoAtencion === 'ESPECIALIDAD'
                  ? `Consulta Externa · Especialidad (${input.especialidad})`
                  : 'Consulta Externa · Medicina General',
        })

    const record: ExternalConsultationRecord = {
      ...input,
      id,
      folio,
      prescriptionFolio,
      formCode: 'SNS-MSP/HCU-002',
      requestedExamOrderId: createdExamOrder?.id,
      labOrderRequest: labOrderWithFolio,
      physioPlan: physioPlanWithFolio,
      certificateChoice: choice,
      certificateId: cert?.id,
      createdAt: todayIso(),
    }

    const certLabel =
      choice === 'DESCANSO_MEDICO'
        ? `Certificado de Descanso Médico (${Math.max(1, input.diasReposo || 1)} día(s))`
        : choice === 'ATENCION'
          ? 'Certificado Médico de Atención'
          : choice === 'APTITUD'
            ? 'Certificado de Aptitud'
            : 'Sin certificado adicional'

    setDb(prev => ({
      ...prev,
      externalConsultations: [record, ...(prev.externalConsultations ?? [])],
      examOrders: createdExamOrder ? [createdExamOrder, ...prev.examOrders] : prev.examOrders,
      certificates: cert ? [cert, ...prev.certificates] : prev.certificates,
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'CONSULTA_EXTERNA',
        action: 'CONSULTA_HCU002_EMITIDA',
        detail: `Registrada Consulta Externa ${folio} (${input.especialidad}) · Receta ${prescriptionFolio} · ${certLabel} ${cert?.folio ?? ''}${createdExamOrder ? ` · Orden Lab ${createdExamOrder.folio} (${createdExamOrder.items.length} pruebas)` : ''}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify(
      'success',
      cert ? `Consulta ${folio}, Receta ${prescriptionFolio} y ${certLabel}` : `Consulta ${folio} y Receta ${prescriptionFolio} guardadas`,
      createdExamOrder
        ? `Orden de Laboratorio ${createdExamOrder.folio} (${createdExamOrder.items.length} pruebas) enviada a Laboratorio.`
        : `${input.especialidad} · Guardado en historial clínico.`,
    )
    return { record, certificate: cert, examOrder: createdExamOrder }
  }

  function updateWorkAccident(
    recordId: string,
    input: Omit<WorkAccidentRecord, 'id' | 'folio' | 'createdAt' | 'certificateId' | 'signedScan'>,
  ) {
    const existing = (db.workAccidents ?? []).find(a => a.id === recordId)
    if (!existing) return {}
    const updated: WorkAccidentRecord = {
      ...existing,
      ...input,
      id: existing.id,
      folio: existing.folio,
      createdAt: existing.createdAt,
      certificateId: existing.certificateId,
      signedScan: existing.signedScan,
    }
    const existingCert = existing.certificateId
      ? db.certificates.find(c => c.id === existing.certificateId)
      : undefined
    const updatedCert: AptitudeCertificate | undefined = existingCert
      ? {
          ...existingCert,
          issueDate: input.eventDate,
          aptitud: input.aptitud,
          detalleLimitaciones:
            input.detalleLimitaciones ||
            `Evento laboral (${input.tipoLesion} en ${input.parteCuerpo}). Reposo: ${input.diasReposo} día(s).`,
          recomendacionesEmpresa: input.recomendaciones,
          medicoNombre: input.medicoNombre,
          medicoMsp: input.medicoMsp,
        }
      : undefined

    setDb(prev => ({
      ...prev,
      workAccidents: (prev.workAccidents ?? []).map(a => (a.id === recordId ? updated : a)),
      certificates: updatedCert
        ? prev.certificates.map(c => (c.id === updatedCert.id ? updatedCert : c))
        : prev.certificates,
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'ACCIDENTES_LABORALES',
        action: 'ACCIDENTE_EDITADO',
        detail: `Actualizado registro de accidente laboral ${existing.folio}.`,
        severity: 'INFO',
      }),
    }))
    notify('success', `Accidente ${existing.folio} actualizado`, 'Cambios guardados en el historial.')
    return { record: updated, certificate: updatedCert }
  }

  function updateVaccination(
    recordId: string,
    input: Omit<VaccinationRecord, 'id' | 'folio' | 'createdAt' | 'certificateId' | 'signedScan'>,
  ) {
    const existing = (db.vaccinations ?? []).find(v => v.id === recordId)
    if (!existing) return {}
    const updated: VaccinationRecord = {
      ...existing,
      ...input,
      id: existing.id,
      folio: existing.folio,
      createdAt: existing.createdAt,
      certificateId: existing.certificateId,
      signedScan: existing.signedScan,
    }
    const existingCert = existing.certificateId
      ? db.certificates.find(c => c.id === existing.certificateId)
      : undefined
    const updatedCert: AptitudeCertificate | undefined = existingCert
      ? {
          ...existingCert,
          issueDate: input.date,
          aptitud: input.aptitud,
          detalleLimitaciones: `Vacunación aplicada: ${input.vacunaNombre} (${input.dosis.replace(/_/g, ' ')}) · Lote ${input.lote}.`,
          recomendacionesEmpresa:
            input.observaciones ||
            (input.proximaDosis
              ? `Acudir a próxima dosis programada el ${input.proximaDosis}.`
              : 'Esquema de inmunización registrado sin reacciones adversas.'),
          originLabel: `Atención Médica · Vacunación (${input.vacunaNombre})`,
          medicoNombre: input.medicoNombre,
          medicoMsp: input.medicoMsp,
        }
      : undefined

    setDb(prev => ({
      ...prev,
      vaccinations: (prev.vaccinations ?? []).map(v => (v.id === recordId ? updated : v)),
      certificates: updatedCert
        ? prev.certificates.map(c => (c.id === updatedCert.id ? updatedCert : c))
        : prev.certificates,
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'VACUNACION',
        action: 'VACUNACION_EDITADA',
        detail: `Actualizado registro de vacunación ${existing.folio} (${input.vacunaNombre}).`,
        severity: 'INFO',
      }),
    }))
    notify('success', `Vacunación ${existing.folio} actualizada`, `${input.vacunaNombre} · Lote ${input.lote}`)
    return { record: updated, certificate: updatedCert }
  }

  function updateExternalConsultation(
    recordId: string,
    input: Omit<
      ExternalConsultationRecord,
      'id' | 'folio' | 'formCode' | 'createdAt' | 'certificateId' | 'signedScan' | 'prescriptionFolio'
    >,
  ) {
    const existing = (db.externalConsultations ?? []).find(c => c.id === recordId)
    if (!existing) return {}
    const choice = input.certificateChoice ?? (input.diasReposo > 0 ? 'DESCANSO_MEDICO' : 'ATENCION')
    const diagnosticoCertificado =
      input.incluirCie10EnCertificado && input.diagnosticos.length > 0
        ? input.diagnosticos.map(d => `${d.code} · ${d.description}`).join('; ')
        : undefined

    let nextCert: AptitudeCertificate | undefined
    const existingCert = existing.certificateId
      ? db.certificates.find(c => c.id === existing.certificateId)
      : undefined

    if (choice !== 'NINGUNO') {
      if (existingCert) {
        nextCert = {
          ...existingCert,
          certificateKind: choice,
          issueDate: input.date,
          validUntil:
            choice === 'DESCANSO_MEDICO'
              ? input.reposoHasta || input.date
              : existingCert.validUntil,
          aptitud: input.aptitud,
          detalleLimitaciones: input.detalleLimitaciones,
          recomendacionesEmpresa: input.recomendaciones,
          medicoNombre: input.medicoNombre,
          medicoMsp: input.medicoMsp,
          medicoEspecialidad: input.especialidad,
          diasReposo: choice === 'DESCANSO_MEDICO' ? Math.max(1, input.diasReposo || 1) : 0,
          reposoDesde: choice === 'DESCANSO_MEDICO' ? input.reposoDesde || input.date : undefined,
          reposoHasta: choice === 'DESCANSO_MEDICO' ? input.reposoHasta || input.date : undefined,
          tipoReposo: choice === 'DESCANSO_MEDICO' ? input.tipoReposo ?? 'ABSOLUTO' : undefined,
          horaAtencion: input.horaAtencion,
          diagnosticoCertificado,
        }
      } else {
        nextCert = buildAuxiliaryCertificate({
          companyId: input.companyId,
          collaboratorId: input.collaboratorId,
          refId: existing.folio,
          issueDate: input.date,
          aptitud: input.aptitud,
          detalleLimitaciones: input.detalleLimitaciones,
          recomendaciones: input.recomendaciones,
          medicoNombre: input.medicoNombre,
          medicoMsp: input.medicoMsp,
          medicoEspecialidad: input.especialidad,
          certificateKind: choice,
          diasReposo: choice === 'DESCANSO_MEDICO' ? Math.max(1, input.diasReposo || 1) : 0,
          reposoDesde: choice === 'DESCANSO_MEDICO' ? input.reposoDesde || input.date : undefined,
          reposoHasta: choice === 'DESCANSO_MEDICO' ? input.reposoHasta || input.date : undefined,
          tipoReposo: choice === 'DESCANSO_MEDICO' ? input.tipoReposo ?? 'ABSOLUTO' : undefined,
          horaAtencion: input.horaAtencion,
          diagnosticoCertificado,
          originLabel:
            input.tipoAtencion === 'ESPECIALIDAD'
              ? `Atención Médica · Especialidad (${input.especialidad})`
              : 'Atención Médica · Consulta General (HCU-002)',
        })
      }
    }

    const updated: ExternalConsultationRecord = {
      ...existing,
      ...input,
      id: existing.id,
      folio: existing.folio,
      formCode: existing.formCode,
      prescriptionFolio: existing.prescriptionFolio,
      createdAt: existing.createdAt,
      signedScan: existing.signedScan,
      certificateId: nextCert?.id,
    }

    setDb(prev => {
      let nextCerts = prev.certificates
      if (nextCert) {
        const exists = prev.certificates.some(c => c.id === nextCert!.id)
        nextCerts = exists
          ? prev.certificates.map(c => (c.id === nextCert!.id ? nextCert! : c))
          : [nextCert, ...prev.certificates]
      } else if (existing.certificateId) {
        nextCerts = prev.certificates.filter(c => c.id !== existing.certificateId)
      }
      return {
        ...prev,
        externalConsultations: (prev.externalConsultations ?? []).map(c =>
          c.id === recordId ? updated : c,
        ),
        certificates: nextCerts,
        auditLogs: appendAudit(prev, {
          companyId: input.companyId,
          module: 'CONSULTA_EXTERNA',
          action: 'CONSULTA_EDITADA',
          detail: `Actualizada consulta externa HCU-002 (${existing.folio}).`,
          severity: 'INFO',
        }),
      }
    })
    notify('success', `Consulta ${existing.folio} actualizada`, 'Cambios guardados en el historial clínico.')
    return { record: updated, certificate: nextCert }
  }

  function deleteWorkAccident(recordId: string) {
    setDb(prev => {
      const target = (prev.workAccidents ?? []).find(a => a.id === recordId)
      return {
        ...prev,
        workAccidents: (prev.workAccidents ?? []).filter(a => a.id !== recordId),
        certificates: target?.certificateId
          ? prev.certificates.filter(c => c.id !== target.certificateId)
          : prev.certificates,
        auditLogs: appendAudit(prev, {
          companyId: target?.companyId,
          module: 'ACCIDENTES_LABORALES',
          action: 'ACCIDENTE_ELIMINADO',
          detail: `Eliminado registro de accidente ${target?.folio ?? recordId}.`,
          severity: 'WARN',
        }),
      }
    })
    notify('warn', 'Registro de accidente eliminado')
  }

  function deleteVaccination(recordId: string) {
    setDb(prev => {
      const target = (prev.vaccinations ?? []).find(v => v.id === recordId)
      return {
        ...prev,
        vaccinations: (prev.vaccinations ?? []).filter(v => v.id !== recordId),
        certificates: target?.certificateId
          ? prev.certificates.filter(c => c.id !== target.certificateId)
          : prev.certificates,
        auditLogs: appendAudit(prev, {
          companyId: target?.companyId,
          module: 'VACUNACION',
          action: 'VACUNACION_ELIMINADA',
          detail: `Eliminado registro de vacunación ${target?.folio ?? recordId}.`,
          severity: 'WARN',
        }),
      }
    })
    notify('warn', 'Registro de vacunación eliminado')
  }

  function deleteExternalConsultation(recordId: string) {
    setDb(prev => {
      const target = (prev.externalConsultations ?? []).find(c => c.id === recordId)
      return {
        ...prev,
        externalConsultations: (prev.externalConsultations ?? []).filter(c => c.id !== recordId),
        certificates: target?.certificateId
          ? prev.certificates.filter(c => c.id !== target.certificateId)
          : prev.certificates,
        auditLogs: appendAudit(prev, {
          companyId: target?.companyId,
          module: 'CONSULTA_EXTERNA',
          action: 'CONSULTA_ELIMINADA',
          detail: `Eliminada consulta externa ${target?.folio ?? recordId}.`,
          severity: 'WARN',
        }),
      }
    })
    notify('warn', 'Consulta externa eliminada')
  }

  const schedulingConfig = useMemo<SchedulingConfig>(
    () => ({
      ...DEFAULT_SCHEDULING_CONFIG,
      ...(db.schedulingConfig ?? {}),
    }),
    [db.schedulingConfig],
  )

  function updateSchedulingConfig(patch: Partial<SchedulingConfig>) {
    setDb(prev => ({
      ...prev,
      schedulingConfig: {
        ...DEFAULT_SCHEDULING_CONFIG,
        ...(prev.schedulingConfig ?? {}),
        ...patch,
      },
    }))
    notify('success', 'Parámetros de agenda actualizados')
  }

  function addAppointment(
    input: Omit<MedicalAppointment, 'id' | 'folio' | 'status' | 'createdAt'>,
    options?: { silentToast?: boolean },
  ): MedicalAppointment {
    const seq = (db.appointments?.length ?? 0) + 1
    const appt: MedicalAppointment = {
      ...input,
      id: `cit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      folio: makeCode('CITA', seq),
      status: 'PENDIENTE',
      createdAt: nowStamp(),
    }
    const col = db.collaborators.find(c => c.id === input.collaboratorId)
    setDb(prev => ({
      ...prev,
      appointments: [appt, ...(prev.appointments ?? [])],
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'AGENDAMIENTO',
        action: 'CITA_AGENDADA',
        detail: `Cita ${appt.folio} reservada para ${col ? `${col.nombres} ${col.apellidos}` : input.collaboratorId} (${input.date} ${input.time}) · ${input.motivoMolestia}.`,
        severity: input.prioridad === 'PRIORITARIO' ? 'WARN' : 'INFO',
      }),
    }))
    if (!options?.silentToast) {
      notify('success', 'Cita confirmada', `${input.date} a las ${input.time} · ${input.branch}`)
    }
    return appt
  }

  function rescheduleAppointment(
    appointmentId: string,
    patch: { date: string; time: string; branch?: string },
  ) {
    setDb(prev => {
      const target = (prev.appointments ?? []).find(a => a.id === appointmentId)
      return {
        ...prev,
        appointments: (prev.appointments ?? []).map(a =>
          a.id === appointmentId
            ? {
                ...a,
                date: patch.date,
                time: patch.time,
                branch: patch.branch ?? a.branch,
              }
            : a,
        ),
        auditLogs: appendAudit(prev, {
          companyId: target?.companyId,
          module: 'AGENDAMIENTO',
          action: 'CITA_REPROGRAMADA',
          detail: `Cita ${target?.folio ?? appointmentId} reprogramada a ${patch.date} ${patch.time}.`,
          severity: 'INFO',
        }),
      }
    })
    notify('success', 'Cita reprogramada', `${patch.date} a las ${patch.time}`)
  }

  function sendDoctorDailyDigestEmail(
    doctor: UserAccount,
    dateIso: string = todayIso(),
    options?: { openMailClient?: boolean },
  ): { count: number; subject: string; body: string } {
    const allowedIds = new Set(
      getAllowedCompaniesForUser(doctor, db.companies).map(c => c.id),
    )
    const dayAppointments = (db.appointments ?? [])
      .filter(
        a =>
          a.date === dateIso &&
          a.status !== 'CANCELADA' &&
          allowedIds.has(a.companyId),
      )
      .sort((a, b) => a.time.localeCompare(b.time))

    const lines = dayAppointments.map(a => {
      const col = db.collaborators.find(c => c.id === a.collaboratorId)
      const comp = db.companies.find(c => c.id === a.companyId)
      return `• ${a.time} — ${col ? `${col.nombres} ${col.apellidos} (CI ${col.cedula})` : a.collaboratorId} · ${getCompanyDisplayName(comp)} · ${a.motivoMolestia}`
    })

    const subject = `Agenda médica del día (${dateIso}) · ${dayAppointments.length} atención(es)`
    const body = [
      `Estimado(a) ${doctor.name}:`,
      '',
      `Resumen de pacientes programados para ${dateIso}:`,
      '',
      ...(lines.length > 0 ? lines : ['• Sin citas programadas en esta fecha.']),
      '',
      'Centro Médico CERO',
    ].join('\n')

    setDb(prev => ({
      ...prev,
      schedulingConfig: {
        ...DEFAULT_SCHEDULING_CONFIG,
        ...(prev.schedulingConfig ?? {}),
        lastDigestSentAt: nowStamp(),
      },
    }))

    if (options?.openMailClient && typeof window !== 'undefined') {
      window.location.href = `mailto:${encodeURIComponent(doctor.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    }

    return { count: dayAppointments.length, subject, body }
  }

  function updateAppointmentStatus(
    appointmentId: string,
    status: MedicalAppointment['status'],
    consultationId?: string,
  ) {
    setDb(prev => {
      const target = (prev.appointments ?? []).find(a => a.id === appointmentId)
      return {
        ...prev,
        appointments: (prev.appointments ?? []).map(a =>
          a.id === appointmentId
            ? { ...a, status, consultationId: consultationId ?? a.consultationId }
            : a,
        ),
        auditLogs: appendAudit(prev, {
          companyId: target?.companyId,
          module: 'AGENDAMIENTO',
          action: `CITA_${status}`,
          detail: `Cita ${target?.folio ?? appointmentId} actualizada a ${status}.`,
          severity: status === 'ATENDIDO' ? 'SUCCESS' : 'INFO',
        }),
      }
    })
  }

  function deleteAppointment(appointmentId: string) {
    setDb(prev => ({
      ...prev,
      appointments: (prev.appointments ?? []).filter(a => a.id !== appointmentId),
    }))
    notify('warn', 'Cita eliminada')
  }

  function recordThFollowUpNotice(
    input: Omit<ThFollowUpNotice, 'id' | 'sentAt'>,
  ): ThFollowUpNotice {
    const notice: ThFollowUpNotice = {
      ...input,
      id: `thn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sentAt: nowStamp(),
    }
    const col = db.collaborators.find(c => c.id === input.collaboratorId)
    setDb(prev => ({
      ...prev,
      thFollowUpNotices: [notice, ...(prev.thFollowUpNotices ?? [])],
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'VIGILANCIA_MEDICA',
        action: 'AVISO_CONFIDENCIAL_TH_ENVIADO',
        detail: `Comunicado a Talento Humano (LOPDP sin diagnóstico) para citar a seguimiento a ${col ? `${col.nombres} ${col.apellidos} (HC N.° ${col.cedula})` : input.collaboratorId}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify(
      'success',
      'Comunicación a TH registrada',
      col ? `Seguimiento notificado para ${col.nombres} ${col.apellidos} (sin exponer diagnóstico).` : undefined,
    )
    return notice
  }

  function exportDatabaseBackupJson() {
    const json = JSON.stringify(db, null, 2)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `salud123_respaldo_${todayIso()}.json`
    link.click()
    URL.revokeObjectURL(url)
    notify('success', 'Respaldo descargado', `salud123_respaldo_${todayIso()}.json`)
  }

  function importDatabaseBackupJson(rawJson: string): boolean {
    try {
      const parsed = JSON.parse(rawJson) as Partial<AppDatabase>
      if (!Array.isArray(parsed.companies) || !Array.isArray(parsed.collaborators)) {
        notify('error', 'Archivo de respaldo inválido', 'El JSON no corresponde a Salud123.')
        return false
      }
      setDb({
        users: parsed.users ?? db.users,
        roles: parsed.roles ?? db.roles,
        clinicBranches: parsed.clinicBranches ?? db.clinicBranches,
        companies: parsed.companies,
        examCatalog: parsed.examCatalog ?? db.examCatalog,
        examPackages: parsed.examPackages ?? [],
        collaborators: parsed.collaborators,
        examOrders: parsed.examOrders ?? [],
        evaluations: parsed.evaluations ?? [],
        certificates: parsed.certificates ?? [],
        workAccidents: parsed.workAccidents ?? [],
        vaccinations: parsed.vaccinations ?? [],
        externalConsultations: parsed.externalConsultations ?? [],
        appointments: parsed.appointments ?? [],
        schedulingConfig: parsed.schedulingConfig ?? db.schedulingConfig,
        auditLogs: parsed.auditLogs ?? [],
      })
      notify('success', 'Respaldo restaurado correctamente')
      return true
    } catch {
      notify('error', 'No se pudo importar el respaldo', 'Verifica que sea un archivo .json válido.')
      return false
    }
  }

  // ─── Users & Roles ─────────────────────────────────────────────────────────

  function addUser(input: Omit<UserAccount, 'id'>) {
    const user: UserAccount = { ...input, id: `usr-${Date.now()}` }
    const rMeta = getRoleMeta(user.role, rolesCatalog)
    setDb(prev => ({
      ...prev,
      users: [user, ...prev.users],
      auditLogs: appendAudit(prev, {
        companyId: user.companyIds[0],
        module: 'USUARIOS',
        action: 'USUARIO_CREADO',
        detail: `Creado usuario ${user.name} (${user.email}) con rol ${rMeta.label}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Usuario creado', `${user.name} · ${rMeta.shortLabel}`)
  }

  function updateUser(user: UserAccount) {
    const rMeta = getRoleMeta(user.role, rolesCatalog)
    setDb(prev => ({
      ...prev,
      users: prev.users.map(u => (u.id === user.id ? user : u)),
      auditLogs: appendAudit(prev, {
        companyId: user.companyIds[0],
        module: 'USUARIOS',
        action: 'USUARIO_ACTUALIZADO',
        detail: `Actualizados permisos/estado de ${user.name} (${rMeta.label}).`,
        severity: 'INFO',
      }),
    }))
    notify('success', 'Usuario actualizado', user.name)
  }

  function deleteUser(userId: string) {
    const u = db.users.find(x => x.id === userId)
    setDb(prev => ({
      ...prev,
      users: prev.users.filter(x => x.id !== userId),
      auditLogs: appendAudit(prev, {
        module: 'USUARIOS',
        action: 'USUARIO_ELIMINADO',
        detail: `Eliminado usuario ${u?.email ?? userId}.`,
        severity: 'WARN',
      }),
    }))
    notify('warn', 'Usuario eliminado')
  }

  function addRole(role: RoleDefinition) {
    setDb(prev => {
      const current = prev.roles ?? [...DEFAULT_ROLES]
      const exists = current.some(r => r.id === role.id)
      const nextRoles = exists
        ? current.map(r => (r.id === role.id ? role : r))
        : [...current, role]
      return {
        ...prev,
        roles: nextRoles,
        auditLogs: appendAudit(prev, {
          module: 'USUARIOS',
          action: 'ROL_CREADO',
          detail: `Creado rol "${role.label}" (${role.modules.length} módulos habilitados).`,
          severity: 'SUCCESS',
        }),
      }
    })
    notify('success', 'Rol creado', `${role.label} (${role.modules.length} módulos)`)
  }

  function updateRole(role: RoleDefinition) {
    setDb(prev => {
      const current = prev.roles ?? [...DEFAULT_ROLES]
      const exists = current.some(r => r.id === role.id)
      const nextRoles = exists
        ? current.map(r => (r.id === role.id ? role : r))
        : [...current, role]
      return {
        ...prev,
        roles: nextRoles,
        auditLogs: appendAudit(prev, {
          module: 'USUARIOS',
          action: 'ROL_MODIFICADO',
          detail: `Modificado rol "${role.label}" (${role.modules.length} módulos habilitados).`,
          severity: 'INFO',
        }),
      }
    })
    notify('success', 'Rol actualizado', `${role.label} · ${role.modules.length} módulos`)
  }

  function attachSignedScan(
    targetType: 'FEMO' | 'ACCIDENTE' | 'VACUNA' | 'CONSULTA' | 'CERTIFICADO' | 'CONSENTIMIENTO',
    recordId: string,
    scan: ScannedSignedDocument | undefined,
  ) {
    setDb(prev => {
      const next = { ...prev }
      let detailLabel = `${targetType} (${recordId})`
      if (targetType === 'FEMO') {
        const target = prev.evaluations.find(e => e.id === recordId)
        if (target) detailLabel = `FEMO ${target.folio}`
        next.evaluations = prev.evaluations.map(e =>
          e.id === recordId ? { ...e, signedScan: scan, updatedAt: nowStamp() } : e,
        )
      } else if (targetType === 'ACCIDENTE') {
        const target = (prev.workAccidents ?? []).find(a => a.id === recordId)
        if (target) detailLabel = `Accidente ${target.folio}`
        next.workAccidents = (prev.workAccidents ?? []).map(a =>
          a.id === recordId ? { ...a, signedScan: scan } : a,
        )
      } else if (targetType === 'VACUNA') {
        const target = (prev.vaccinations ?? []).find(v => v.id === recordId)
        if (target) detailLabel = `Vacunación ${target.folio}`
        next.vaccinations = (prev.vaccinations ?? []).map(v =>
          v.id === recordId ? { ...v, signedScan: scan } : v,
        )
      } else if (targetType === 'CONSULTA') {
        const target = (prev.externalConsultations ?? []).find(c => c.id === recordId)
        if (target) detailLabel = `Consulta HCU-002 ${target.folio}`
        next.externalConsultations = (prev.externalConsultations ?? []).map(c =>
          c.id === recordId ? { ...c, signedScan: scan } : c,
        )
      } else if (targetType === 'CERTIFICADO') {
        const target = prev.certificates.find(c => c.id === recordId)
        if (target) detailLabel = `Certificado ${target.folio}`
        next.certificates = prev.certificates.map(c =>
          c.id === recordId ? { ...c, signedScan: scan } : c,
        )
      } else if (targetType === 'CONSENTIMIENTO') {
        const target = prev.collaborators.find(c => c.id === recordId)
        if (target) detailLabel = `Consentimiento LOPDP HC N.° ${target.cedula}`
        next.collaborators = prev.collaborators.map(c =>
          c.id === recordId ? { ...c, consentScan: scan } : c,
        )
      }

      next.auditLogs = appendAudit(prev, {
        module: 'HISTORIA_CLINICA',
        action: scan ? 'DOCUMENTO_FIRMADO_ESCANEO_SUBIDO' : 'DOCUMENTO_FIRMADO_ESCANEO_ELIMINADO',
        detail: scan
          ? `Adjuntado escaneo con firma del atendido (${scan.fileName}) en ${detailLabel}.`
          : `Retirado escaneo adjunto en ${detailLabel}.`,
        severity: scan ? 'SUCCESS' : 'INFO',
      })
      return next
    })
    if (scan) {
      notify('success', 'Documento escaneado guardado', `${scan.fileName} (${scan.sizeKb} KB)`)
    } else {
      notify('info', 'Adjunto escaneado retirado')
    }
  }

  function addVitalSignsEntry(
    input: Omit<
      VitalSignsHistoryEntry,
      'id' | 'recordedAt' | 'date' | 'responsibleName' | 'responsibleRole'
    > & { date?: string; responsibleName?: string },
  ): VitalSignsHistoryEntry {
    const actor = actorMeta()
    const entry: VitalSignsHistoryEntry = {
      id: `vs-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      companyId: input.companyId,
      collaboratorId: input.collaboratorId,
      appointmentId: input.appointmentId,
      orderId: input.orderId,
      recordedAt: nowStamp(),
      date: input.date || todayIso(),
      vitals: input.vitals,
      responsibleName: input.responsibleName || actor.userName,
      responsibleRole: actor.userRole,
      notes: input.notes,
    }
    setDb(prev => ({
      ...prev,
      vitalSignsHistory: [entry, ...(prev.vitalSignsHistory ?? [])],
      examOrders: input.orderId
        ? prev.examOrders.map(o => (o.id === input.orderId ? { ...o, vitals: input.vitals } : o))
        : prev.examOrders,
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'ENFERMERIA',
        action: 'SIGNOS_VITALES_REGISTRADOS',
        detail: `Signos vitales registrados (TA ${input.vitals.presionArterial}, FC ${input.vitals.frecuenciaCardiaca}, IMC ${input.vitals.imc}) por ${entry.responsibleName}.`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Signos vitales registrados', `TA ${input.vitals.presionArterial} · FC ${input.vitals.frecuenciaCardiaca} lpm`)
    return entry
  }

  function addMedicalProcedure(
    input: Omit<MedicalProcedureRecord, 'id' | 'folio' | 'createdAt' | 'medicoNombre' | 'medicoMsp'>,
  ): MedicalProcedureRecord {
    const actor = actorMeta()
    const currentUser = session?.mode === 'staff' ? session.user : undefined
    const seq = (db.medicalProcedures ?? []).length + 1
    const record: MedicalProcedureRecord = {
      ...input,
      id: `proc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      folio: makeCode('PROC', seq),
      medicoNombre: currentUser?.name ?? actor.userName,
      medicoMsp: currentUser?.mspRegistration ?? 'MSP-00000',
      createdAt: nowStamp(),
    }
    setDb(prev => ({
      ...prev,
      medicalProcedures: [record, ...(prev.medicalProcedures ?? [])],
      auditLogs: appendAudit(prev, {
        companyId: input.companyId,
        module: 'HISTORIA_CLINICA',
        action: 'PROCEDIMIENTO_MEDICO_REGISTRADO',
        detail: `${record.folio} · ${record.procedureName} (${record.cie10Code}).`,
        severity: 'SUCCESS',
      }),
    }))
    notify('success', 'Procedimiento guardado', `${record.procedureName}`)
    return record
  }

  function deleteMedicalProcedure(recordId: string) {
    setDb(prev => ({
      ...prev,
      medicalProcedures: (prev.medicalProcedures ?? []).filter(p => p.id !== recordId),
    }))
    notify('info', 'Procedimiento eliminado')
  }

  function deleteRole(roleId: string) {
    const target = rolesCatalog.find(r => r.id === roleId)
    if (target?.isSystem) {
      notify('warn', 'Los roles base del sistema solo pueden editarse, no eliminarse')
      return
    }
    const inUse = db.users.some(u => u.role === roleId)
    if (inUse) {
      notify(
        'warn',
        'No se puede eliminar este rol',
        'Hay usuarios asignados a este rol. Cámbiales de rol primero.',
      )
      return
    }
    setDb(prev => ({
      ...prev,
      roles: (prev.roles ?? []).filter(r => r.id !== roleId),
      auditLogs: appendAudit(prev, {
        module: 'USUARIOS',
        action: 'ROL_ELIMINADO',
        detail: `Eliminado rol personalizado "${target?.label ?? roleId}".`,
        severity: 'WARN',
      }),
    }))
    notify('warn', 'Rol eliminado')
  }

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      session,
      clientInviteMode,
      theme,
      autoResetOnBoot,
      bootWasReset,
      toasts,
      toggleTheme,
      setAutoReset,
      notify,
      dismissToast,
      loginStaff,
      loginCollaborator,
      logout,
      resetToSeed,
      clearOperations,
      exportDatabaseBackupJson,
      importDatabaseBackupJson,
      clinicBranches,
      addClinicBranch,
      updateClinicBranch,
      deleteClinicBranch,
      addCompany,
      updateCompany,
      deleteCompany,
      addExamToCatalog,
      updateExamInCatalog,
      deleteExamFromCatalog,
      addExamPackage,
      updateExamPackage,
      deleteExamPackage,
      addCollaborator,
      importCollaboratorsBulk,
      updateCollaborator,
      deleteCollaborator,
      createExamOrder,
      updateExamOrder,
      updateExamOrderLab,
      deleteExamOrder,
      saveFemoEvaluation,
      addWorkAccident,
      addVaccination,
      addExternalConsultation,
      updateWorkAccident,
      updateVaccination,
      updateExternalConsultation,
      deleteWorkAccident,
      deleteVaccination,
      deleteExternalConsultation,
      addVitalSignsEntry,
      addMedicalProcedure,
      deleteMedicalProcedure,
      schedulingConfig,
      updateSchedulingConfig,
      addAppointment,
      rescheduleAppointment,
      updateAppointmentStatus,
      deleteAppointment,
      sendDoctorDailyDigestEmail,
      recordThFollowUpNotice,
      attachSignedScan,
      rolesCatalog,
      addUser,
      updateUser,
      deleteUser,
      addRole,
      updateRole,
      deleteRole,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      db,
      session,
      clientInviteMode,
      theme,
      autoResetOnBoot,
      bootWasReset,
      toasts,
      rolesCatalog,
      clinicBranches,
      schedulingConfig,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider')
  return ctx
}
