import type {
  AppModuleId,
  AppointmentCategory,
  AptitudeStatus,
  EvaluationType,
  ExamCatalogItem,
  MedicalAppointment,
  PackagePeriodicity,
  PhysicalRegionEntry,
  PhysicalRegionKey,
  RetiroEvaluacion,
  RoleDefinition,
  SchedulingConfig,
  UserAccount,
  UserRole,
} from '@/domain/types'

export const BRAND_NAME = 'Centro Médico CERO'
export const BRAND_SUBTITLE = 'Rehabilitación Osteomuscular & Salud Ocupacional · ENLA S.A.'
export const MSP_AGREEMENT_LABEL = 'Acuerdo Ministerial Nro. 00025-2025 · FEMO'

export const CERO_CLINIC_INFO = {
  legalName: 'Centro de Investigación y Tratamiento de Enfermedades Laborales ENLA S.A.',
  address: 'Kennedy Norte, Av. Luis Orrantia Mz. 109 Solar 2223 y Víctor Hugo Sicouret, Ed. Rafermartz PB Of. B',
  city: 'Guayaquil, Ecuador',
  phone: '04-2680008',
  whatsapp: '0979712979',
  email: 'Terapiafisicacero@gmail.com',
  hours: 'Lun–Vie 8:00–19:00 · Sáb 8:00–13:00',
  website: 'https://www.centromedicocero.com/',
  resultsPortal: 'https://resultados.centromedicocero.com/',
}

export const VERIS_BRANCHES = [
  'Centro Médico CERO · Kennedy Norte (Ed. Rafermartz)',
  'Unidad de Fisioterapia y Rehabilitación CERO',
  'Laboratorio Clínico e Imagenología CERO',
  'Brigada In-Company (Planta del Cliente)',
]

export function getCompanyDisplayName(
  company?: { razonSocial: string; nombreComercial?: string } | null,
): string {
  if (!company) return ''
  return company.nombreComercial?.trim() || company.razonSocial
}

export const APP_MODULES_CATALOG: { id: AppModuleId; label: string; desc: string }[] = [
  { id: 'dashboard', label: 'Resumen General', desc: 'KPIs globales y accesos rápidos' },
  {
    id: 'epidemiology',
    label: 'Dashboard Médico · Vigilancia',
    desc: 'Atenciones por las 6 opciones, % glucosa/colesterol/TA/IMC y comunicación a TH (Exclusivo Médico)',
  },
  { id: 'companies', label: 'Empresas Convenio', desc: 'Gestión de empresas cliente' },
  { id: 'payroll', label: 'Nómina', desc: 'Registro y datos de empleados activos y retirados' },
  { id: 'appointments', label: 'Agendamiento / Citas', desc: 'Citas médicas cuando un empleado presenta molestias o síntomas' },
  { id: 'exams', label: 'Baterías y Órdenes Médicas', desc: 'Baterías ocupacionales y órdenes de exámenes' },
  { id: 'lab', label: 'Laboratorio / Resultados', desc: 'Signos vitales, OCR y resultados clínicos' },
  { id: 'clinical', label: 'Historial Clínico', desc: 'Historiales médicos por empleado, fichas FEMO, accidentes y atenciones' },
  { id: 'certificates', label: 'Certificados Médicos', desc: 'Certificados de Aptitud, Descanso Médico y Atención' },
  { id: 'audit', label: 'Cumplimiento y Auditoría', desc: 'Bitácora de acciones y métricas MSP' },
  { id: 'users', label: 'Usuarios y Roles', desc: 'Administración de cuentas y permisos RBAC' },
]

export const DEFAULT_ROLES: RoleDefinition[] = [
  {
    id: 'superadmin',
    label: 'Superadministrador',
    shortLabel: 'Superadmin',
    desc: 'Todas las empresas, catálogos, roles y auditoría global',
    color: '#273E97',
    bg: 'rgba(39, 62, 151, 0.10)',
    border: 'rgba(39, 62, 151, 0.30)',
    modules: [
      'dashboard',
      'epidemiology',
      'companies',
      'payroll',
      'appointments',
      'exams',
      'lab',
      'clinical',
      'certificates',
      'audit',
      'users',
    ],
    isSystem: true,
  },
  {
    id: 'medico',
    label: 'Médico Ocupacional (Admin Clínica)',
    shortLabel: 'Médico Admin',
    desc: 'Gestión médica multi-empresa (Clínica CERO), fichas FEMO, vigilancia y aptitud',
    color: '#E06F1C',
    bg: 'rgba(224, 111, 28, 0.12)',
    border: 'rgba(224, 111, 28, 0.32)',
    modules: [
      'dashboard',
      'epidemiology',
      'companies',
      'payroll',
      'appointments',
      'lab',
      'clinical',
      'certificates',
    ],
    isSystem: true,
  },
  {
    id: 'medico_empresa',
    label: 'Médico Delegado de Empresa',
    shortLabel: 'Médico Empresa',
    desc: 'Médico ocupacional exclusivo de 1 empresa: vigilancia, fichas FEMO, citas y certificados MSP',
    color: '#0d9488',
    bg: 'rgba(13, 148, 136, 0.10)',
    border: 'rgba(13, 148, 136, 0.30)',
    modules: [
      'dashboard',
      'epidemiology',
      'payroll',
      'appointments',
      'lab',
      'clinical',
      'certificates',
    ],
    isSystem: true,
  },
  {
    id: 'medico_multiempresa',
    label: 'Médico Delegado Multi-Empresa',
    shortLabel: 'Médico Multi-Emp.',
    desc: 'Médico ocupacional a cargo de varias empresas específicas (grupo/cartera), sin acceso al resto de la clínica',
    color: '#00529b',
    bg: 'rgba(0, 82, 155, 0.10)',
    border: 'rgba(0, 82, 155, 0.30)',
    modules: [
      'dashboard',
      'epidemiology',
      'payroll',
      'appointments',
      'lab',
      'clinical',
      'certificates',
    ],
    isSystem: true,
  },
  {
    id: 'laboratorio',
    label: 'Laboratorio y Enfermería',
    shortLabel: 'Laboratorio',
    desc: 'Toma de signos vitales, carga de resultados de exámenes',
    color: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.10)',
    border: 'rgba(124, 58, 237, 0.30)',
    modules: ['dashboard', 'lab'],
    isSystem: true,
  },
  {
    id: 'admin_empresa',
    label: 'Admin de Empresa (RRHH/SSO)',
    shortLabel: 'Admin Empresa',
    desc: 'Sube nómina, solicita exámenes y descarga certificados de su empresa',
    color: '#d97706',
    bg: 'rgba(217, 119, 6, 0.10)',
    border: 'rgba(217, 119, 6, 0.32)',
    modules: ['dashboard', 'payroll', 'appointments', 'exams', 'certificates'],
    isSystem: true,
  },
  {
    id: 'auditor',
    label: 'Auditor SSO / Cumplimiento',
    shortLabel: 'Auditor SSO',
    desc: 'Indicadores estadísticos MSP/MDT y bitácora de auditoría',
    color: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.10)',
    border: 'rgba(2, 132, 199, 0.30)',
    modules: ['dashboard', 'companies', 'certificates', 'audit'],
    isSystem: true,
  },
]

export const ROLE_META: Record<
  string,
  {
    label: string
    shortLabel: string
    desc: string
    color: string
    bg: string
    border: string
  }
> = Object.fromEntries(
  DEFAULT_ROLES.map(r => [
    r.id,
    {
      label: r.label,
      shortLabel: r.shortLabel,
      desc: r.desc,
      color: r.color,
      bg: r.bg,
      border: r.border,
    },
  ]),
)

export function isCompanyScopedRole(role: UserRole): boolean {
  return (
    role === 'admin_empresa' ||
    role === 'medico_empresa' ||
    role === 'medico_multiempresa'
  )
}

export function isMedicalRole(role: UserRole): boolean {
  return (
    role === 'medico' ||
    role === 'medico_empresa' ||
    role === 'medico_multiempresa'
  )
}

export function getAllowedCompaniesForUser<T extends { id: string }>(
  user: Pick<UserAccount, 'role' | 'companyIds'> | null | undefined,
  companies: T[],
): T[] {
  if (!user) return []
  if (user.role === 'superadmin') return companies
  if (isCompanyScopedRole(user.role)) {
    return companies.filter(c => user.companyIds.includes(c.id))
  }
  return user.companyIds.length === 0
    ? companies
    : companies.filter(c => user.companyIds.includes(c.id))
}

export const DEFAULT_SCHEDULING_CONFIG: SchedulingConfig = {
  minLeadDays: 3,
  defaultReviewCycleDays: 180,
  openBookingDaysBefore: 15,
  slotDurationMinutes: 30,
  workdayStart: '08:30',
  workdayEnd: '16:30',
  dailyEmailToDoctor: true,
  dailyEmailTime: '07:00',
  inAppDoctorAlerts: true,
}

export const APPOINTMENT_CATEGORY_LABELS: Record<AppointmentCategory, string> = {
  REVISION_EXAMENES: 'Revisión periódica de exámenes',
  EVALUACION_PERIODICA: 'Evaluación médica periódica',
  EVALUACION_INGRESO: 'Evaluación de ingreso',
  CONTROL_SEGUIMIENTO: 'Control médico de seguimiento',
  CONSULTA_MOLESTIA: 'Consulta médica por síntomas',
}

export interface BookingDateOption {
  dateIso: string
  shortDay: string
  dayNum: string
  monthShort: string
  fullLabel: string
}

export function getAvailableBookingDates(
  config: SchedulingConfig = DEFAULT_SCHEDULING_CONFIG,
  count = 8,
  overrideLeadDays?: number,
): BookingDateOption[] {
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
  const fullDays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const lead = Math.max(0, overrideLeadDays ?? config.minLeadDays)

  const cursor = new Date()
  cursor.setHours(12, 0, 0, 0)
  let addedLead = 0
  while (addedLead < lead) {
    cursor.setDate(cursor.getDate() + 1)
    if (cursor.getDay() !== 0) {
      addedLead++
    }
  }
  if (cursor.getDay() === 0) {
    cursor.setDate(cursor.getDate() + 1)
  }

  const out: BookingDateOption[] = []
  while (out.length < count) {
    if (cursor.getDay() !== 0) {
      const y = cursor.getFullYear()
      const m = String(cursor.getMonth() + 1).padStart(2, '0')
      const d = String(cursor.getDate()).padStart(2, '0')
      out.push({
        dateIso: `${y}-${m}-${d}`,
        shortDay: dayNames[cursor.getDay()],
        dayNum: d,
        monthShort: months[cursor.getMonth()],
        fullLabel: `${fullDays[cursor.getDay()]} ${cursor.getDate()} ${months[cursor.getMonth()]}`,
      })
    }
    cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

export function getDailyTimeSlots(
  config: SchedulingConfig = DEFAULT_SCHEDULING_CONFIG,
): string[] {
  const parseMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    return (h || 8) * 60 + (m || 0)
  }
  const start = parseMin(config.workdayStart || '08:30')
  const end = parseMin(config.workdayEnd || '16:30')
  const step = config.slotDurationMinutes || 30
  const slots: string[] = []
  for (let t = start; t <= end - step; t += step) {
    // Pausa de almuerzo 12:30 a 14:00
    if (t >= 12 * 60 + 30 && t < 14 * 60) continue
    const hh = String(Math.floor(t / 60)).padStart(2, '0')
    const mm = String(t % 60).padStart(2, '0')
    slots.push(`${hh}:${mm}`)
  }
  return slots
}

export function getOccupiedSlotsForDate(
  appointments: MedicalAppointment[] | undefined,
  companyIds: string[],
  dateIso: string,
  excludeAppointmentId?: string,
): Set<string> {
  const occupied = new Set<string>()
  if (!appointments) return occupied
  const compSet = new Set(companyIds)
  for (const a of appointments) {
    if (a.id === excludeAppointmentId) continue
    if (a.status === 'CANCELADA') continue
    if (a.date === dateIso && (compSet.size === 0 || compSet.has(a.companyId))) {
      occupied.add(a.time)
    }
  }
  return occupied
}

export function getRoleMeta(
  roleId: UserRole,
  customRoles?: RoleDefinition[],
): RoleDefinition {
  const found =
    customRoles?.find(r => r.id === roleId) ?? DEFAULT_ROLES.find(r => r.id === roleId)
  if (found) return found
  return {
    id: roleId,
    label: String(roleId),
    shortLabel: String(roleId),
    desc: 'Rol personalizado del sistema',
    color: '#273E97',
    bg: 'rgba(39, 62, 151, 0.10)',
    border: 'rgba(39, 62, 151, 0.30)',
    modules: ['dashboard'],
  }
}

export const EVALUATION_TYPE_META: Record<
  EvaluationType,
  { label: string; short: string; desc: string; badgeClass: string }
> = {
  INGRESO: {
    label: 'Evaluación de Ingreso (Pre-ocupacional)',
    short: 'Ingreso',
    desc: 'Previa a la vinculación laboral para validar aptitud basal',
    badgeClass: 'badge-pendiente',
  },
  PERIODICO: {
    label: 'Evaluación Periódica',
    short: 'Periódico',
    desc: 'Vigilancia epidemiológica anual/semestral según matriz de riesgos',
    badgeClass: 'badge-proceso',
  },
  REINTEGRO: {
    label: 'Evaluación de Reintegro',
    short: 'Reintegro',
    desc: 'Retorno tras ausencia prolongada por enfermedad o accidente',
    badgeClass: 'badge-observacion',
  },
  RETIRO: {
    label: 'Evaluación de Retiro (Salida)',
    short: 'Retiro',
    desc: 'Constancia médica del estado de salud al finalizar la relación laboral',
    badgeClass: 'badge-neutro',
  },
}

export const PERIODICITY_META: Record<
  PackagePeriodicity,
  { label: string; short: string; desc: string }
> = {
  UNICA_VEZ: {
    label: 'Única vez (Vínculo laboral)',
    short: 'Única vez',
    desc: 'Se realiza 1 sola vez por colaborador (Ingreso o Retiro)',
  },
  ANUAL: {
    label: 'Anual (Cada 12 meses)',
    short: 'Anual',
    desc: 'Reutilizable por año calendario (2026, 2027, 2028...)',
  },
  SEMESTRAL: {
    label: 'Semestral (Cada 6 meses)',
    short: 'Semestral',
    desc: 'Dos periodos al año (Semestre 1 y Semestre 2)',
  },
  TRIMESTRAL: {
    label: 'Trimestral (Cada 3 meses)',
    short: 'Trimestral',
    desc: 'Cuatro controles al año (T1, T2, T3 y T4)',
  },
  POR_EVENTO: {
    label: 'Por Evento / Retorno',
    short: 'Por evento',
    desc: 'Según evento de reintegro por vacaciones o ausencia médica',
  },
}

export function resolvePackagePeriodicity(
  pkg?: { evaluationTypes?: EvaluationType[]; periodicity?: PackagePeriodicity } | null,
): PackagePeriodicity {
  if (pkg?.periodicity) return pkg.periodicity
  const evalType = pkg?.evaluationTypes?.[0] ?? 'INGRESO'
  if (evalType === 'PERIODICO') return 'ANUAL'
  if (evalType === 'REINTEGRO') return 'POR_EVENTO'
  return 'UNICA_VEZ'
}

export function getPeriodOptionsForPackage(
  periodicity: PackagePeriodicity,
  baseYear = new Date().getFullYear(),
): { key: string; label: string }[] {
  const years = [baseYear, baseYear + 1, baseYear + 2, baseYear - 1]
  switch (periodicity) {
    case 'UNICA_VEZ':
      return [{ key: 'UNICO', label: 'Única vez (Vínculo actual)' }]
    case 'ANUAL':
      return years.map(y => ({ key: String(y), label: `Año ${y} (Anual)` }))
    case 'SEMESTRAL':
      return [baseYear, baseYear + 1].flatMap(y => [
        { key: `${y}-S1`, label: `${y} · Semestre 1 (Ene–Jun)` },
        { key: `${y}-S2`, label: `${y} · Semestre 2 (Jul–Dic)` },
      ])
    case 'TRIMESTRAL':
      return [baseYear, baseYear + 1].flatMap(y => [
        { key: `${y}-T1`, label: `${y} · Trimestre 1` },
        { key: `${y}-T2`, label: `${y} · Trimestre 2` },
        { key: `${y}-T3`, label: `${y} · Trimestre 3` },
        { key: `${y}-T4`, label: `${y} · Trimestre 4` },
      ])
    case 'POR_EVENTO':
      return [baseYear, baseYear + 1].flatMap(y => [
        { key: `${y}-R1`, label: `${y} · Reintegro 1` },
        { key: `${y}-R2`, label: `${y} · Reintegro 2` },
        { key: `${y}-R3`, label: `${y} · Reintegro 3` },
      ])
  }
}

export function resolveOrderPeriodKey(
  order: { periodKey?: string; evaluationType: EvaluationType; scheduledDate: string },
  pkg?: { evaluationTypes?: EvaluationType[]; periodicity?: PackagePeriodicity } | null,
): string {
  if (order.periodKey) return order.periodKey
  const periodicity = resolvePackagePeriodicity(pkg ?? { evaluationTypes: [order.evaluationType] })
  if (periodicity === 'UNICA_VEZ') return 'UNICO'
  const year = order.scheduledDate?.slice(0, 4) || String(new Date().getFullYear())
  const month = parseInt(order.scheduledDate?.slice(5, 7) || '1', 10)
  if (periodicity === 'SEMESTRAL') {
    return `${year}-${month <= 6 ? 'S1' : 'S2'}`
  }
  if (periodicity === 'TRIMESTRAL') {
    const q = Math.min(4, Math.max(1, Math.ceil(month / 3)))
    return `${year}-T${q}`
  }
  if (periodicity === 'POR_EVENTO') {
    return `${year}-R1`
  }
  return year
}

export const APTITUDE_META: Record<
  AptitudeStatus,
  { label: string; short: string; badgeClass: string; color: string; bgPrint: string }
> = {
  APTO: {
    label: 'APTO',
    short: 'Apto',
    badgeClass: 'badge-apto',
    color: '#15803d',
    bgPrint: '#dcfce7',
  },
  APTO_OBSERVACION: {
    label: 'APTO EN OBSERVACIÓN',
    short: 'En observación',
    badgeClass: 'badge-observacion',
    color: '#b45309',
    bgPrint: '#fef3c7',
  },
  APTO_LIMITACIONES: {
    label: 'APTO CON LIMITACIONES',
    short: 'Con limitaciones',
    badgeClass: 'badge-limitaciones',
    color: '#c2410c',
    bgPrint: '#ffedd5',
  },
  NO_APTO: {
    label: 'NO APTO',
    short: 'No apto',
    badgeClass: 'badge-no-apto',
    color: '#b91c1c',
    bgPrint: '#fee2e2',
  },
}

export const EXAM_CATALOG: ExamCatalogItem[] = [
  {
    id: 'ex-bio',
    code: 'LAB-001',
    name: 'Biometría Hemática Completa',
    category: 'Laboratorio',
    priceUsd: 12,
    fastingRequired: false,
    preparation: 'Sin preparación especial; hidratación normal.',
    referenceRange: 'Hb 12.0–17.0 g/dL · Leu 4.5–10.5 x10³/µL · Plaq 150–450',
    unit: 'g/dL',
  },
  {
    id: 'ex-glu',
    code: 'LAB-002',
    name: 'Glucosa Basal en Ayunas',
    category: 'Laboratorio',
    priceUsd: 7,
    fastingRequired: true,
    preparation: 'Ayuno estricto de 8 a 10 horas.',
    referenceRange: '70 – 99 mg/dL',
    unit: 'mg/dL',
  },
  {
    id: 'ex-lip',
    code: 'LAB-003',
    name: 'Perfil Lipídico (Colesterol Total, HDL, LDL, Triglicéridos)',
    category: 'Laboratorio',
    priceUsd: 18,
    fastingRequired: true,
    preparation: 'Ayuno de 10 a 12 horas; evitar alcohol 24h antes.',
    referenceRange: 'Col < 200 mg/dL · Trig < 150 mg/dL · LDL < 130 mg/dL',
    unit: 'mg/dL',
  },
  {
    id: 'ex-hep',
    code: 'LAB-004',
    name: 'Perfil Hepático (TGO / TGP)',
    category: 'Laboratorio',
    priceUsd: 14,
    fastingRequired: true,
    preparation: 'Ayuno de 8 horas.',
    referenceRange: 'TGO < 40 U/L · TGP < 41 U/L',
    unit: 'U/L',
  },
  {
    id: 'ex-ren',
    code: 'LAB-005',
    name: 'Creatinina y Urea Sérica',
    category: 'Laboratorio',
    priceUsd: 11,
    fastingRequired: true,
    preparation: 'Ayuno de 8 horas.',
    referenceRange: 'Creatinina 0.6–1.3 mg/dL · Urea 15–45 mg/dL',
    unit: 'mg/dL',
  },
  {
    id: 'ex-emo',
    code: 'LAB-006',
    name: 'Elemental y Microscópico de Orina (EMO)',
    category: 'Laboratorio',
    priceUsd: 8,
    fastingRequired: false,
    preparation: 'Primera orina de la mañana, chorro medio en frasco estéril.',
    referenceRange: 'Aspecto claro · pH 5–7 · Nitritos/Leucocitos negativos',
  },
  {
    id: 'ex-cop',
    code: 'LAB-007',
    name: 'Coproparasitario (Manipuladores de Alimentos)',
    category: 'Laboratorio',
    priceUsd: 9,
    fastingRequired: false,
    preparation: 'Muestra fresca en envase estéril entregada en menos de 2h.',
    referenceRange: 'No se observan parásitos ni quistes',
  },
  {
    id: 'ex-col',
    code: 'TOX-001',
    name: 'Colinesterasa Eritrocitaria (Exposición Agroquímicos)',
    category: 'Toxicología',
    priceUsd: 24,
    fastingRequired: false,
    preparation: 'Evitar exposición a plaguicidas 12h antes de la muestra.',
    referenceRange: '5.300 – 12.900 U/L',
    unit: 'U/L',
  },
  {
    id: 'ex-tox',
    code: 'TOX-002',
    name: 'Panel Toxicológico en Orina (5 Drogas)',
    category: 'Toxicología',
    priceUsd: 28,
    fastingRequired: false,
    preparation: 'Toma supervisada con cadena de custodia.',
    referenceRange: 'Negativo para THC, COC, AMP, OPI, BZO',
  },
  {
    id: 'ex-aud',
    code: 'AUD-001',
    name: 'Audiometría Tonal Ocupacional',
    category: 'Audiología y Respiratorio',
    priceUsd: 22,
    fastingRequired: false,
    preparation: 'Reposo auditivo de al menos 12 horas previas sin ruido intenso.',
    referenceRange: 'Umbral bilateral ≤ 25 dB en frecuencias 500–8000 Hz',
    unit: 'dB',
  },
  {
    id: 'ex-esp',
    code: 'RES-001',
    name: 'Espirometría Forzada (Norma ATS/ERS)',
    category: 'Audiología y Respiratorio',
    priceUsd: 25,
    fastingRequired: false,
    preparation: 'No fumar 4h antes; evitar comida pesada 2h antes.',
    referenceRange: 'FVC ≥ 80% · FEV1 ≥ 80% · FEV1/FVC ≥ 70%',
    unit: '% predicho',
  },
  {
    id: 'ex-opt',
    code: 'OFT-001',
    name: 'Optometría / Agudeza Visual y Test de Ishihara',
    category: 'Oftalmología',
    priceUsd: 16,
    fastingRequired: false,
    preparation: 'Traer lentes de uso habitual si utiliza corrección óptica.',
    referenceRange: 'AV 20/20 – 20/25 AO · Visión cromática normal',
  },
  {
    id: 'ex-ekg',
    code: 'CAR-001',
    name: 'Electrocardiograma (EKG 12 Derivaciones)',
    category: 'Cardiología',
    priceUsd: 26,
    fastingRequired: false,
    preparation: 'Evitar cremas corporales y cafeína 2h antes.',
    referenceRange: 'Ritmo sinusal 60–100 lpm · Sin signos de isquemia',
  },
  {
    id: 'ex-rx-tor',
    code: 'IMG-001',
    name: 'Radiografía Estándar de Tórax (PA)',
    category: 'Imagenología',
    priceUsd: 28,
    fastingRequired: false,
    preparation: 'Retirar objetos metálicos en tórax y cuello.',
    referenceRange: 'Campos pulmonares libres · Silueta cardiomediastínica normal',
  },
  {
    id: 'ex-rx-lum',
    code: 'IMG-002',
    name: 'Radiografía Columna Lumbosacra (AP y Lateral)',
    category: 'Imagenología',
    priceUsd: 34,
    fastingRequired: false,
    preparation: 'Ropa cómoda sin piezas metálicas.',
    referenceRange: 'Alineación conservada · Espacios intervertebrales preservados',
  },
  {
    id: 'ex-psi',
    code: 'PSI-001',
    name: 'Evaluación Psicosensométrica / Trabajo en Altura y Conducción',
    category: 'Psicología',
    priceUsd: 30,
    fastingRequired: false,
    preparation: 'Descanso nocturno adecuado (≥ 7h).',
    referenceRange: 'Coordinación bimanual, atención y reacción dentro de norma',
  },
]

export const CIE10_CATALOG: { code: string; description: string; category: string }[] = [
  { code: 'Z00.0', description: 'Examen médico general (Sin hallazgos patológicos)', category: 'Control' },
  { code: 'Z02.1', description: 'Examen preempleo / Evaluación ocupacional de ingreso', category: 'Control' },
  { code: 'Z10.0', description: 'Examen de salud ocupacional de rutina', category: 'Control' },
  { code: 'H52.1', description: 'Miopía', category: 'Oftalmología' },
  { code: 'H52.2', description: 'Astigmatismo', category: 'Oftalmología' },
  { code: 'H52.4', description: 'Presbicia', category: 'Oftalmología' },
  { code: 'H83.3', description: 'Efectos del ruido sobre el oído interno (Trauma acústico)', category: 'Audiología' },
  { code: 'H90.3', description: 'Hipoacusia neurosensorial, bilateral', category: 'Audiología' },
  { code: 'M54.5', description: 'Lumbago no especificado', category: 'Musculoesquelético' },
  { code: 'M54.2', description: 'Cervicalgia', category: 'Musculoesquelético' },
  { code: 'M75.1', description: 'Síndrome de manguito rotador', category: 'Musculoesquelético' },
  { code: 'G56.0', description: 'Síndrome del túnel carpiano', category: 'Musculoesquelético' },
  { code: 'I10', description: 'Hipertensión esencial (primaria)', category: 'Cardiovascular' },
  { code: 'I83.9', description: 'Venas varicosas de los miembros inferiores sin úlcera', category: 'Cardiovascular' },
  { code: 'E11.9', description: 'Diabetes mellitus tipo 2, sin complicaciones', category: 'Metabólico' },
  { code: 'E66.0', description: 'Obesidad debida a exceso de calorías', category: 'Metabólico' },
  { code: 'E78.5', description: 'Hiperlipidemia, no especificada (Dislipidemia)', category: 'Metabólico' },
  { code: 'R73.0', description: 'Anormalidad en prueba de tolerancia a la glucosa (Glucemia alterada)', category: 'Metabólico' },
  { code: 'J30.4', description: 'Rinitis alérgica, no especificada', category: 'Respiratorio' },
  { code: 'J45.9', description: 'Asma, no especificada', category: 'Respiratorio' },
  { code: 'L23.9', description: 'Dermatitis alérgica de contacto', category: 'Dermatología' },
  { code: 'K29.7', description: 'Gastritis, no especificada', category: 'Digestivo' },
  { code: 'A09.0', description: 'Parasitosis / Gastroenteritis infecciosa', category: 'Infeccioso' },
  { code: 'D50.9', description: 'Anemia por deficiencia de hierro', category: 'Hematología' },
  { code: 'F43.0', description: 'Reacción al estrés agudo / Sobrecarga laboral', category: 'Salud Mental' },
]

export const RISK_FACTOR_OPTIONS = {
  fisicos: [
    'Ruido industrial (> 85 dB)',
    'Vibraciones mano-brazo / cuerpo entero',
    'Temperaturas extremas (frío / cuartos fríos)',
    'Temperaturas extremas (calor / radiación solar)',
    'Iluminación deficiente o deslumbramiento',
    'Radiaciones no ionizantes (pantallas PVD)',
  ],
  mecanicos: [
    'Maquinaria en movimiento / atrapamiento',
    'Trabajo en alturas (> 1.80 m)',
    'Conducción de vehículos / montacargas',
    'Herramientas cortopunzantes',
    'Caída al mismo o distinto nivel',
    'Manejo de cargas suspendidas',
  ],
  quimicos: [
    'Polvos orgánicos / inorgánicos',
    'Gases y vapores (amoniaco, solventes)',
    'Plaguicidas / agroquímicos organofosforados',
    'Productos de limpieza y desinfección industrial',
    'Humos metálicos de soldadura',
  ],
  biologicos: [
    'Manipulación de alimentos / materia orgánica',
    'Hongos, bacterias o virus en ambiente húmedo',
    'Exposición a fluidos biológicos',
    'Vectores en campo agrícola',
  ],
  ergonomicos: [
    'Levantamiento manual de cargas',
    'Movimientos repetitivos de miembros superiores',
    'Bipedestación prolongada (> 6h)',
    'Postura sedente prolongada / PVD',
    'Posturas forzadas de columna',
  ],
  psicosociales: [
    'Turnos rotativos / trabajo nocturno',
    'Alta demanda de ritmo de producción',
    'Atención a clientes / presión de plazos',
    'Aislamiento o viajes prolongados en ruta',
  ],
} as const

export const PHYSICAL_REGIONS: { key: PhysicalRegionKey; label: string }[] = [
  { key: 'pielFaneras', label: '1. Piel y faneras' },
  { key: 'ojos', label: '2. Ojos (conjuntivas, reflejos)' },
  { key: 'oidos', label: '3. Oídos (conducto, membrana timpánica)' },
  { key: 'orofaringe', label: '4. Nariz, boca y orofaringe' },
  { key: 'cuello', label: '5. Cuello (tiroides, adenopatías)' },
  { key: 'toraxPulmones', label: '6. Tórax y pulmones (auscultación)' },
  { key: 'corazon', label: '7. Corazón (ruidos cardiacos)' },
  { key: 'abdomen', label: '8. Abdomen (palpación, hernias)' },
  { key: 'columnaVertebral', label: '9. Columna vertebral (curvaturas, Lasègue)' },
  { key: 'extremidadesSuperiores', label: '10. Extremidades superiores (Phalen, Tinel)' },
  { key: 'extremidadesInferiores', label: '11. Extremidades inferiores (várices, marcha)' },
  { key: 'neurologico', label: '12. Sistema neurológico (Romberg, coordinación)' },
]

export const EPP_OPTIONS = [
  'Protección auditiva (orejeras / tapones)',
  'Lentes de seguridad / corrección óptica permanente',
  'Mascarilla N95 / Respirador con filtros',
  'Guantes anticorte / nitrilo industrial',
  'Botas de seguridad con punta de acero',
  'Casco de seguridad dieléctrico',
  'Arnés anticaídas y línea de vida (trabajo en alturas)',
  'Faja / pausas activas ergonómicas',
  'Ropa térmica para cuartos fríos',
  'Cofia, mascarilla y mandil sanitario',
]

export function createDefaultPhysicalExam(): Record<PhysicalRegionKey, PhysicalRegionEntry> {
  return {
    pielFaneras: { status: 'SP', finding: '' },
    ojos: { status: 'SP', finding: '' },
    oidos: { status: 'SP', finding: '' },
    orofaringe: { status: 'SP', finding: '' },
    cuello: { status: 'SP', finding: '' },
    toraxPulmones: { status: 'SP', finding: '' },
    corazon: { status: 'SP', finding: '' },
    abdomen: { status: 'SP', finding: '' },
    columnaVertebral: { status: 'SP', finding: '' },
    extremidadesSuperiores: { status: 'SP', finding: '' },
    extremidadesInferiores: { status: 'SP', finding: '' },
    neurologico: { status: 'SP', finding: '' },
  }
}

export function calculateImc(pesoKg: number, tallaCm: number): number {
  if (!pesoKg || !tallaCm || tallaCm <= 0) return 0
  const m = tallaCm / 100
  return Number((pesoKg / (m * m)).toFixed(1))
}

export function calculateAge(birthDate: string): number {
  if (!birthDate) return 0
  const today = new Date()
  const dob = new Date(birthDate)
  if (Number.isNaN(dob.getTime())) return 0
  let age = today.getFullYear() - dob.getFullYear()
  const monthDiff = today.getMonth() - dob.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--
  }
  return age
}

export function addMonthsIso(isoDate: string, months: number): string {
  const date = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(date.getTime())) return isoDate
  date.setMonth(date.getMonth() + months)
  return date.toISOString().slice(0, 10)
}

/**
 * Valores de la sección "Evaluación médica de retiro" (HCU-081 D) para imprimir el certificado.
 * Fuera de una evaluación de retiro todo es "No aplica"; certificados antiguos de retiro sin el dato
 * se muestran como evaluación realizada.
 */
export function resolveRetiroEvaluacion(
  evaluationType: EvaluationType,
  retiro?: RetiroEvaluacion,
): RetiroEvaluacion {
  if (evaluationType !== 'RETIRO') {
    return { realizada: 'NO_APLICA', condicionDiagnostico: 'NO_APLICA', relacionadaTrabajo: 'NO_APLICA', observaciones: '' }
  }
  return (
    retiro ?? { realizada: 'SI', condicionDiagnostico: 'NO_APLICA', relacionadaTrabajo: 'NO_APLICA', observaciones: '' }
  )
}
