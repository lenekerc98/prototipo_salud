export type BuiltinUserRole =
  | 'superadmin'
  | 'medico'
  | 'medico_empresa'
  | 'medico_multiempresa'
  | 'laboratorio'
  | 'admin_empresa'
  | 'auditor'

export type UserRole = BuiltinUserRole | (string & {})

export type AppModuleId =
  | 'dashboard'
  | 'epidemiology'
  | 'companies'
  | 'payroll'
  | 'appointments'
  | 'exams'
  | 'lab'
  | 'clinical'
  | 'certificates'
  | 'audit'
  | 'users'

export interface RoleDefinition {
  id: UserRole
  label: string
  shortLabel: string
  desc: string
  color: string
  bg: string
  border: string
  modules: AppModuleId[]
  isSystem?: boolean
}

export type EvaluationType = 'INGRESO' | 'PERIODICO' | 'REINTEGRO' | 'RETIRO'

export type PackagePeriodicity =
  | 'UNICA_VEZ'
  | 'ANUAL'
  | 'SEMESTRAL'
  | 'TRIMESTRAL'
  | 'POR_EVENTO'

export type AptitudeStatus =
  | 'APTO'
  | 'APTO_OBSERVACION'
  | 'APTO_LIMITACIONES'
  | 'NO_APTO'

export type ExamAlertLevel = 'PENDIENTE' | 'BAJO' | 'NORMAL' | 'MEDIO' | 'ALTO'

export type ExamCategory =
  | 'Laboratorio'
  | 'Imagenología'
  | 'Audiología y Respiratorio'
  | 'Oftalmología'
  | 'Cardiología'
  | 'Toxicología'
  | 'Psicología'

export type PhysicalRegionKey =
  | 'pielFaneras'
  | 'ojos'
  | 'oidos'
  | 'orofaringe'
  | 'cuello'
  | 'toraxPulmones'
  | 'corazon'
  | 'abdomen'
  | 'columnaVertebral'
  | 'extremidadesSuperiores'
  | 'extremidadesInferiores'
  | 'neurologico'

export interface UserAccount {
  id: string
  name: string
  email: string
  password: string
  role: UserRole
  companyIds: string[]
  companyName?: string
  specialty?: string
  mspRegistration?: string
  active: boolean
}

export interface Company {
  id: string
  ruc: string
  razonSocial: string
  nombreComercial?: string
  ciiu: string
  actividadEconomica: string
  ciudad: string
  direccion: string
  responsableNombre?: string
  responsableCargo?: string
  responsableCedula?: string
  responsableEmail?: string
  responsableTelefono?: string
  contactoNombre: string
  contactoEmail: string
  telefono: string
  sucursalVeris: string
  activa: boolean
  createdAt: string
}

export interface ExamCatalogItem {
  id: string
  code: string
  name: string
  category: ExamCategory
  priceUsd: number
  fastingRequired: boolean
  preparation: string
  referenceRange: string
  unit?: string
}

export interface CompanyExamPackage {
  id: string
  companyId: string
  name: string
  description: string
  targetRoles: string[]
  evaluationTypes: EvaluationType[]
  periodicity?: PackagePeriodicity
  examIds: string[]
  active: boolean
}

export interface Collaborator {
  id: string
  companyId: string
  cedula: string
  nombres: string
  apellidos: string
  fechaNacimiento: string
  sexo: 'M' | 'F'
  telefono: string
  email: string
  area: string
  puestoTrabajo: string
  ciuo: string
  fechaIngresoEmpresa: string
  fechaSalidaEmpresa?: string
  grupoPrioritario: string
  tipoSangre: string
  estadoLaboral: 'ACTIVO' | 'EN_INGRESO' | 'REINTEGRO' | 'RETIRADO'
  alergias: string
  intolerancias?: string
  consentScan?: ScannedSignedDocument
  createdAt: string
}

export interface VitalSignsHistoryEntry {
  id: string
  companyId: string
  collaboratorId: string
  appointmentId?: string
  orderId?: string
  recordedAt: string // YYYY-MM-DD HH:mm
  date: string // YYYY-MM-DD
  vitals: VitalSigns
  responsibleName: string
  responsibleRole?: string
  notes?: string
}

export interface MedicalProcedureRecord {
  id: string
  folio: string
  companyId: string
  collaboratorId: string
  appointmentId?: string
  date: string
  procedureName: string
  cie10Code: string
  cie10Description: string
  description: string
  medicoNombre: string
  medicoMsp: string
  createdAt: string
}

export interface VitalSigns {
  presionArterial: string
  frecuenciaCardiaca: number
  frecuenciaRespiratoria: number
  temperatura: number
  saturacionO2: number
  pesoKg: number
  tallaCm: number
  imc: number
  perimetroAbdominal?: number
}

export interface ExamOrderItem {
  examId: string
  examCode: string
  examName: string
  category: ExamCategory
  status: 'PENDIENTE' | 'MUESTRA_TOMADA' | 'COMPLETADO'
  resultValue: string
  unit?: string
  referenceRange: string
  interpretation: 'PENDIENTE' | 'NORMAL' | 'ALTERADO'
  alertLevel?: ExamAlertLevel
  alertMessage?: string
  suggestedCie10?: string[]
  entryMode?: 'MANUAL' | 'OCR_FOTO'
  sourcePhotoName?: string
  observations?: string
  completedAt?: string
  completedBy?: string
}

export interface ScannedLabPhoto {
  id: string
  fileName: string
  mimeType?: string // image/* (OCR) o application/pdf (informe adjunto)
  dataUrl: string
  extractedText: string
  detectedCodes: string[]
  scannedAt: string
}

export interface ExamOrder {
  id: string
  folio: string
  companyId: string
  collaboratorId: string
  evaluationType: EvaluationType
  packageId?: string
  packageName: string
  periodKey?: string
  periodLabel?: string
  scheduledDate: string
  branch: string
  status:
    | 'PROGRAMADO'
    | 'EN_LABORATORIO'
    | 'LISTO_PARA_MEDICO'
    | 'EVALUADO_CON_CERTIFICADO'
  items: ExamOrderItem[]
  vitals?: VitalSigns
  scannedPhotos?: ScannedLabPhoto[]
  notes?: string
  createdAt: string
  createdBy: string
}

export interface RiskFactorSelection {
  fisicos: string[]
  mecanicos: string[]
  quimicos: string[]
  biologicos: string[]
  ergonomicos: string[]
  psicosociales: string[]
}

export interface PhysicalRegionEntry {
  status: 'SP' | 'CP'
  finding: string
}

export interface FemoDiagnosis {
  code: string
  description: string
  type: 'PRESUNTIVO' | 'DEFINITIVO'
  relatedToWork: boolean
}

export interface FemoExamSnapshot {
  examCode: string
  examName: string
  category: ExamCategory
  date: string
  resultValue: string
  referenceRange: string
  interpretation: 'PENDIENTE' | 'NORMAL' | 'ALTERADO'
  alertLevel?: ExamAlertLevel
  alertMessage?: string
  suggestedCie10?: string[]
  entryMode?: 'MANUAL' | 'OCR_FOTO'
  observations?: string
  // Informe adjuntado directamente en la ficha (ej. examen externo que trae el colaborador)
  attachment?: { fileName: string; mimeType: string; dataUrl: string }
}

// ═══ Campos completos del formulario oficial HCU-077 (Evaluación Inicial / Preocupacional MSP) ═══
export type SiNo = 'SI' | 'NO' | ''

export interface Hcu077ExamenPrevio {
  realizado: SiNo
  tiempoAnios: string
  resultado: string
}

export interface Hcu077Consumo {
  consume: SiNo
  tiempoMeses: string
  cantidad: string
  exConsumidor: boolean
  abstinenciaMeses: string
}

export interface Hcu077EmpleoAnterior {
  empresa: string
  puesto: string
  actividades: string
  tiempoMeses: string
  riesgos: string[] // FÍSICO, MECÁNICO, QUÍMICO, BIOLÓGICO, ERGONÓMICO, PSICOSOCIAL
  observaciones: string
}

export interface Hcu077CalificacionIess {
  descripcion: string
  calificado: SiNo
  especificar: string
  fecha: string
  observaciones: string
}

export interface Hcu077NovedadLaboratorio {
  examCode: string
  examName: string
  resultValue: string
  alertLevel?: ExamAlertLevel
  nota: string
}

export interface Hcu077Antecedente {
  descripcion: string
  anio: string
  observacion: string
}

export interface Hcu077Data {
  // A. Datos del usuario
  religion: string
  lateralidad: string
  orientacionSexual: string
  identidadGenero: string
  discapacidad: { tiene: SiNo; tipo: string; porcentaje: string }
  // C. Antecedentes personales (uno por fila)
  antecedentesClinicosLista?: Hcu077Antecedente[]
  antecedentesQuirurgicosLista?: Hcu077Antecedente[]
  ginecoObstetricos?: {
    menarquia: string
    ciclos: string
    fum: string
    gestas: string
    partos: string
    cesareas: string
    abortos: string
    hijosVivos: string
    hijosMuertos: string
    vidaSexualActiva: SiNo
    planificacion: SiNo
    planificacionTipo: string
    papanicolaou: Hcu077ExamenPrevio
    colposcopia: Hcu077ExamenPrevio
    ecoMamario: Hcu077ExamenPrevio
    mamografia: Hcu077ExamenPrevio
  }
  reproductivosMasculinos?: {
    antigenoProstatico: Hcu077ExamenPrevio
    ecoProstatico: Hcu077ExamenPrevio
    planificacion: SiNo
    planificacionTipo: string
    hijosVivos: string
    hijosMuertos: string
  }
  consumos: {
    tabaco: Hcu077Consumo
    alcohol: Hcu077Consumo
    otrasDrogas: Hcu077Consumo & { cual: string }
  }
  estiloVida: {
    actividadFisica: SiNo
    actividadFisicaCual: string
    actividadFisicaTiempo: string
    medicacion: SiNo
    medicacionCual: string
    medicacionCantidad: string
  }
  // D. Antecedentes de trabajo
  empleosAnteriores: Hcu077EmpleoAnterior[]
  accidenteTrabajo: Hcu077CalificacionIess
  enfermedadProfesional: Hcu077CalificacionIess
  // E. Antecedentes familiares (numerales marcados 1-8)
  antecedentesFamiliaresTipos: string[]
  // G. Actividades extra laborales
  actividadesExtraLaborales: string
  // I. Revisión actual de órganos y sistemas (numerales marcados 1-10)
  revisionOrganos: string[]
  revisionOrganosDescripcion: string
  // K. Examen físico regional (sub-ítems marcados con patología, ej. "1a")
  examenFisicoRegional: string[]
  examenFisicoObservaciones: string
  // L. Resultados de exámenes
  resultadosObservaciones: string
  novedadesLaboratorio: Hcu077NovedadLaboratorio[]
  // N. Aptitud (observación separada de la limitación)
  aptitudObservacion: string
  aptitudReubicacion?: string // HCU-079 H: reubicación
  // HCU-078 C: incidentes; HCU-080 B: presuntos no reportados ni calificados
  incidentes?: string
  accidentePresuntoNoReportado?: string
  enfermedadPresuntaNoReportada?: string
  // HCU-078 E / HCU-077 F: tiempo en el puesto y medidas preventivas
  riesgoTiempoTrabajoMeses?: string
  medidasPreventivas?: string
  // P. Datos del profesional
  profesionalHora: string
}

// HCU-080 (G) y HCU-081 (D): Evaluación médica de retiro
export interface RetiroEvaluacion {
  realizada: 'SI' | 'NO' | 'NO_APLICA'
  condicionDiagnostico: 'PRESUNTIVA' | 'DEFINITIVA' | 'NO_APLICA'
  relacionadaTrabajo: 'SI' | 'NO' | 'NO_APLICA'
  observaciones: string
}

export interface ScannedSignedDocument {
  fileName: string
  mimeType: string
  dataUrl: string
  uploadedAt: string
  uploadedBy: string
  sizeKb: number
  signatureSource?: 'SCAN' | 'MANUAL_PAD'
}

export interface FemoEvaluation {
  id: string
  folio: string
  formCode: 'SNS-MSP/HCU-FEMO/2025'
  companyId: string
  collaboratorId: string
  orderId?: string
  evaluationType: EvaluationType
  evaluationDate: string
  puestoEvaluado: string
  actividadesPuesto: string
  // Campos específicos obligatorios MSP AM 00025-2025 por tipo de acción
  fechaIngresoTrabajo?: string // Ingreso (eq. HCU-077)
  empleosAnteriores?: string // Ingreso (eq. HCU-077)
  seguimientoCambios?: string // Periódico (eq. HCU-078)
  fechaReingreso?: string // Reintegro (eq. HCU-079)
  motivoAusencia?: string // Reintegro (eq. HCU-079)
  diasAusencia?: number // Reintegro (eq. HCU-079)
  certificadoRespaldoIess?: string // Reintegro (eq. HCU-079)
  requiereAdaptacionPuesto?: string // Reintegro (eq. HCU-079)
  fechaUltimoDiaLaboral?: string // Retiro (eq. HCU-080)
  accidentesDuranteRelacion?: string // Retiro (eq. HCU-080)
  declaracionSaludEgreso?: string // Retiro (eq. HCU-080)
  hcu077?: Hcu077Data // Detalle completo de secciones A–Q del formulario HCU-077
  retiroEvaluacion?: RetiroEvaluacion // Retiro (HCU-080 G / HCU-081 D)
  motivoConsulta: string
  enfermedadActual: string
  antecedentesClinicos: string
  antecedentesQuirurgicos: string
  antecedentesFamiliares: string
  habitosToxicos: {
    tabaco: string
    alcohol: string
    otrasDrogas: string
  }
  actividadFisica: string
  medicacionHabitual: string
  accidentesLaboralesPrevios: string
  enfermedadesProfesionalesPrevias: string
  factoresRiesgo: RiskFactorSelection
  signosVitales: VitalSigns
  examenFisico: Record<PhysicalRegionKey, PhysicalRegionEntry>
  resultadosExamenes: FemoExamSnapshot[]
  diagnosticos: FemoDiagnosis[]
  aptitud: AptitudeStatus
  detalleLimitaciones: string
  recomendaciones: string
  eppRecomendado: string[]
  periodicidadControlMeses: number
  proximoControlDias?: number
  consentimientoTitular: boolean
  acuerdoConfidencialidad: boolean
  medicoNombre: string
  medicoMsp: string
  medicoEspecialidad: string
  status: 'BORRADOR' | 'EMITIDO'
  certificateId?: string
  signedAt?: string
  signedScan?: ScannedSignedDocument
  createdAt: string
  updatedAt: string
}

export type CertificateKind = 'APTITUD' | 'ATENCION' | 'DESCANSO_MEDICO'

export interface AptitudeCertificate {
  id: string
  folio: string
  verificationCode: string
  femoId: string
  certificateKind?: CertificateKind
  companyId: string
  companyRuc: string
  companyName: string
  companyCiiu: string
  collaboratorId: string
  collaboratorCedula: string
  collaboratorFullName: string
  collaboratorSex: 'M' | 'F'
  puestoTrabajo: string
  area: string
  evaluationType: EvaluationType
  issueDate: string
  signedAt?: string
  validUntil: string
  aptitud: AptitudeStatus
  detalleLimitaciones: string
  recomendacionesEmpresa: string
  eppRecomendado: string[]
  medicoNombre: string
  medicoMsp: string
  medicoEspecialidad: string
  sucursal: string
  originLabel?: string
  retiroEvaluacion?: RetiroEvaluacion // HCU-081 sección D
  // Campos específicos para Certificado de Descanso Médico o Certificado de Atención
  diasReposo?: number
  reposoDesde?: string
  reposoHasta?: string
  tipoReposo?: 'ABSOLUTO' | 'RELATIVO'
  horaAtencion?: string
  diagnosticoCertificado?: string
  signedScan?: ScannedSignedDocument
}

export interface WorkAccidentRecord {
  id: string
  folio: string
  companyId: string
  collaboratorId: string
  eventDate: string
  eventTime: string
  areaLugar: string
  tipoEvento: 'ACCIDENTE_TRABAJO' | 'INCIDENTE' | 'TRAYECTO_IN_ITINERE'
  parteCuerpo: string
  tipoLesion: string
  agenteCausal: string
  descripcionEvento: string
  atencionInicial: string
  signosVitales: VitalSigns
  diagnosticos: FemoDiagnosis[]
  diasReposo: number
  reportadoIess: boolean
  usabaEpp?: boolean
  eppDetalle?: string
  testigos?: string
  aptitud: AptitudeStatus
  detalleLimitaciones: string
  recomendaciones: string
  certificateId?: string
  signedScan?: ScannedSignedDocument
  medicoNombre: string
  medicoMsp: string
  createdAt: string
}

export interface VaccinationRecord {
  id: string
  folio: string
  companyId: string
  collaboratorId: string
  date: string
  vacunaNombre: string
  dosis: string
  lote: string
  laboratorioFabricante?: string
  fechaCaducidad?: string
  viaAplicacion: 'INTRAMUSCULAR' | 'SUBCUTANEA' | 'ORAL'
  sitioAnatomico?: string
  proximaDosis?: string
  reaccionAdversa: string
  // HCU-083: esquema completo, responsable y establecimiento donde se colocó
  esquemaCompleto?: boolean
  responsableVacunacion?: string
  establecimientoVacunacion?: string
  signosVitales: VitalSigns
  aptitud: AptitudeStatus
  observaciones: string
  certificateId?: string
  signedScan?: ScannedSignedDocument
  medicoNombre: string
  medicoMsp: string
  createdAt: string
}

export interface PrescriptionMedication {
  medicamento: string // Nombre genérico (DCI), sin siglas ni abreviaturas
  formaFarmaceutica?: string // Tableta, cápsula, jarabe, crema…
  cantidad?: number // Cantidad a dispensar (se imprime en números y letras)
  fueraCnmb?: boolean // Medicamento fuera del Cuadro Nacional de Medicamentos Básicos
  concentracion: string
  dosis: string
  via: string
  frecuencia: string
  duracion: string
  indicaciones?: string
}

export interface ConsultationLabOrderRequest {
  folio?: string
  servicio: 'CONSULTA_EXTERNA' | 'EMERGENCIA' | 'HOSPITALIZACION'
  prioridad: 'RUTINA' | 'URGENTE'
  medicamentosAdministrados?: string
  recibeAnticoagulantes?: 'SI' | 'NO' | 'NO_APLICA'
  selectedTests: { section: string; testName: string }[]
  otrosExamenes?: string
}

export interface PhysiotherapyPlan {
  folio?: string
  numTerapias: number
  selectedItems: { group: string; item: string }[]
  observaciones?: string
}

export type AppointmentCategory =
  | 'REVISION_EXAMENES'
  | 'EVALUACION_PERIODICA'
  | 'EVALUACION_INGRESO'
  | 'CONTROL_SEGUIMIENTO'
  | 'CONSULTA_MOLESTIA'

export interface SchedulingConfig {
  minLeadDays: number
  defaultReviewCycleDays: number
  openBookingDaysBefore: number
  slotDurationMinutes: 20 | 30
  workdayStart: string
  workdayEnd: string
  dailyEmailToDoctor: boolean
  dailyEmailTime: string
  inAppDoctorAlerts: boolean
  lastDigestSentAt?: string
}

export interface MedicalAppointment {
  id: string
  folio: string
  companyId: string
  collaboratorId: string
  date: string
  time: string
  branch: string
  category?: AppointmentCategory
  linkedOrderId?: string
  motivoMolestia: string
  sintomasDetalle?: string
  prioridad: 'NORMAL' | 'PRIORITARIO'
  status: 'PENDIENTE' | 'EN_ATENCION' | 'ATENDIDO' | 'CANCELADA'
  requestedBy: 'COLABORADOR' | 'MEDICO' | 'EMPRESA'
  consultationId?: string
  createdAt: string
}

// Formulario SNS-MSP/HCU-form.002/2021 (Consulta externa): casillas marcadas con patología
export interface Hcu002Data {
  antecedentesPersonales: string[] // C: 1-10
  antecedentesPersonalesDesc: string
  antecedentesFamiliares: string[] // D: 1-10
  antecedentesFamiliaresDesc: string
  revisionOrganos: string[] // G: 1-10
  examenRegional: string[] // H: 1R-15R
  examenSistemico: string[] // H: 1S-10S
  hemoglobinaCapilar?: number // F: g/dL
  glucosaCapilar?: number // F: mg/dL
}

export interface ExternalConsultationRecord {
  id: string
  folio: string
  formCode: string
  companyId: string
  collaboratorId: string
  date: string
  tipoConsulta?: 'PRIMERA_VEZ' | 'SUBSECUENTE'
  tipoAtencion: 'CONSULTA_GENERAL' | 'ESPECIALIDAD'
  especialidad: string
  motivoConsulta: string
  enfermedadActual: string
  signosVitales: VitalSigns
  revisionOrganosSistemas?: string
  examenFisicoResumen: string
  hcu002?: Hcu002Data
  diagnosticos: FemoDiagnosis[]
  tratamientoReceta: string
  prescriptionFolio?: string
  medications?: PrescriptionMedication[]
  signosAlarma?: string
  ciudad?: string
  proximaCita?: string
  alergiasFarmacologicas?: string
  recomendacionesNoFarmacologicas?: string
  examenesComplementariosCheck?: boolean
  requestedExamIds?: string[]
  requestedExamOrderId?: string
  labOrderRequest?: ConsultationLabOrderRequest
  physioPlan?: PhysiotherapyPlan
  diasReposo: number
  certificateChoice?: 'NINGUNO' | CertificateKind
  reposoDesde?: string
  reposoHasta?: string
  tipoReposo?: 'ABSOLUTO' | 'RELATIVO'
  horaAtencion?: string
  incluirCie10EnCertificado?: boolean
  aptitud: AptitudeStatus
  detalleLimitaciones: string
  recomendaciones: string
  certificateId?: string
  signedScan?: ScannedSignedDocument
  medicoNombre: string
  medicoMsp: string
  createdAt: string
}

export interface AuditLogEntry {
  id: string
  timestamp: string
  userName: string
  userRole: string
  companyId?: string
  module: string
  action: string
  detail: string
  severity: 'INFO' | 'SUCCESS' | 'WARN'
}

export interface ThFollowUpNotice {
  id: string
  companyId: string
  collaboratorId: string
  sentAt: string
  sentBy: string
  channel: 'CORREO_TH' | 'MENSAJE_COPIADO' | 'REGISTRO_INTERNO'
  messagePreview: string
  reasonSummaryForDoctor: string
}

export interface AppDatabase {
  users: UserAccount[]
  roles?: RoleDefinition[]
  clinicBranches?: string[]
  companies: Company[]
  examCatalog: ExamCatalogItem[]
  examPackages: CompanyExamPackage[]
  collaborators: Collaborator[]
  examOrders: ExamOrder[]
  evaluations: FemoEvaluation[]
  certificates: AptitudeCertificate[]
  workAccidents?: WorkAccidentRecord[]
  vaccinations?: VaccinationRecord[]
  externalConsultations?: ExternalConsultationRecord[]
  appointments?: MedicalAppointment[]
  schedulingConfig?: SchedulingConfig
  vitalSignsHistory?: VitalSignsHistoryEntry[]
  medicalProcedures?: MedicalProcedureRecord[]
  thFollowUpNotices?: ThFollowUpNotice[]
  auditLogs: AuditLogEntry[]
}
