import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  Lock,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  EVALUATION_TYPE_META,
  getCompanyDisplayName,
} from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  Collaborator,
  EvaluationType,
  UserAccount,
} from '@/domain/types'
import { CertificateModal } from '@/features/certificates/CertificateModal'
import {
  COLLABORATOR_STATUS_META,
  downloadPayrollCsvTemplate,
  getDemoBulkPayrollSample,
  parsePayrollFile,
  type ParsedPayrollRow,
} from '@/infrastructure/payrollParser'
import { useApp } from '@/store/AppContext'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
  section?: 'ACTIVOS' | 'RETIRADOS'
  onSectionChange?: (section: 'ACTIVOS' | 'RETIRADOS') => void
  onOpenClinicalRecord: (collaboratorId: string) => void
  onOpenOrderForCollaborator: (companyId: string, collaboratorId: string) => void
}

export function PayrollView({
  currentUser,
  initialCompanyId,
  section,
  onSectionChange,
  onOpenClinicalRecord,
  onOpenOrderForCollaborator,
}: Props) {
  const {
    db,
    addCollaborator,
    updateCollaborator,
    importCollaboratorsBulk,
    deleteCollaborator,
    notify,
  } = useApp()

  const allowedCompanies = useMemo(
    () =>
      db.companies.filter(c =>
        currentUser.role === 'superadmin' || currentUser.companyIds.length === 0
          ? true
          : currentUser.companyIds.includes(c.id),
      ),
    [db.companies, currentUser],
  )

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    initialCompanyId && allowedCompanies.some(c => c.id === initialCompanyId)
      ? initialCompanyId
      : allowedCompanies[0]?.id ?? '',
  )
  const [payrollSection, setPayrollSectionState] = useState<'ACTIVOS' | 'RETIRADOS'>(
    section ?? 'ACTIVOS',
  )
  const [yearFilter, setYearFilter] = useState<string>('ALL')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)

  function setPayrollSection(next: 'ACTIVOS' | 'RETIRADOS') {
    setPayrollSectionState(next)
    onSectionChange?.(next)
  }

  // Keep synced with Sidebar sub-menu selection (Personal Activo / Personal Retirado)
  useEffect(() => {
    if (section && section !== payrollSection) {
      setPayrollSectionState(section)
      setYearFilter('ALL')
      setStatusFilter('ALL')
    }
  }, [section, payrollSection])

  // Keep synced with Sidebar global Company Selector
  useEffect(() => {
    if (initialCompanyId && allowedCompanies.some(c => c.id === initialCompanyId)) {
      setSelectedCompanyId(initialCompanyId)
    }
  }, [initialCompanyId, allowedCompanies])

  // Bulk Upload Modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [parsedRows, setParsedRows] = useState<ParsedPayrollRow[]>([])
  const [uploadFileName, setUploadFileName] = useState('')
  const [autoAssignExams, setAutoAssignExams] = useState(true)
  const [autoEvalType, setAutoEvalType] = useState<EvaluationType>('INGRESO')
  const [autoPackageId, setAutoPackageId] = useState('')
  const [autoScheduledDate, setAutoScheduledDate] = useState(
    new Date().toISOString().slice(0, 10),
  )
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Manual Collaborator Modal (Create & Edit)
  const [manualModalOpen, setManualModalOpen] = useState(false)
  const [editingCol, setEditingCol] = useState<Collaborator | null>(null)
  const [manualForm, setManualForm] = useState({
    cedula: '',
    nombres: '',
    apellidos: '',
    fechaNacimiento: '1992-05-10',
    sexo: 'M' as 'M' | 'F',
    telefono: '099',
    email: '',
    area: 'Producción',
    puestoTrabajo: '',
    ciuo: '9329',
    fechaIngresoEmpresa: new Date().toISOString().slice(0, 10),
    fechaSalidaEmpresa: '',
    grupoPrioritario: 'Ninguno',
    tipoSangre: 'O+',
    estadoLaboral: 'EN_INGRESO' as Collaborator['estadoLaboral'],
    alergias: 'Ninguna conocida',
  })

  const activeCompanyId =
    allowedCompanies.some(c => c.id === selectedCompanyId)
      ? selectedCompanyId
      : allowedCompanies[0]?.id ?? ''
  const activeCompany = allowedCompanies.find(c => c.id === activeCompanyId)
  const companyPackages = db.examPackages.filter(p => p.companyId === activeCompanyId)

  const canUpload = currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa'
  const canViewClinical = currentUser.role === 'superadmin' || currentUser.role === 'medico'

  const companyCollaborators = useMemo(
    () => db.collaborators.filter(c => c.companyId === activeCompanyId),
    [db.collaborators, activeCompanyId],
  )

  const activePayrollCount = useMemo(
    () => companyCollaborators.filter(c => c.estadoLaboral !== 'RETIRADO').length,
    [companyCollaborators],
  )

  const retiredPayrollCount = useMemo(
    () => companyCollaborators.filter(c => c.estadoLaboral === 'RETIRADO').length,
    [companyCollaborators],
  )

  const availableYears = useMemo(() => {
    const years = new Set<string>()
    for (const c of companyCollaborators) {
      const targetDate =
        payrollSection === 'RETIRADOS'
          ? c.fechaSalidaEmpresa || c.fechaIngresoEmpresa
          : c.fechaIngresoEmpresa
      const yr = targetDate?.slice(0, 4)
      if (yr && /^\d{4}$/.test(yr)) years.add(yr)
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a))
  }, [companyCollaborators, payrollSection])

  const collaborators = useMemo(() => {
    return companyCollaborators
      .filter(c =>
        payrollSection === 'RETIRADOS'
          ? c.estadoLaboral === 'RETIRADO'
          : c.estadoLaboral !== 'RETIRADO',
      )
      .filter(c => {
        if (payrollSection === 'RETIRADOS') return true
        return statusFilter === 'ALL' ? true : c.estadoLaboral === statusFilter
      })
      .filter(c => {
        if (yearFilter === 'ALL') return true
        const targetDate =
          payrollSection === 'RETIRADOS'
            ? c.fechaSalidaEmpresa || c.fechaIngresoEmpresa
            : c.fechaIngresoEmpresa
        return (targetDate || '').startsWith(yearFilter)
      })
      .filter(c => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        return (
          `${c.nombres} ${c.apellidos}`.toLowerCase().includes(q) ||
          c.cedula.includes(q) ||
          c.puestoTrabajo.toLowerCase().includes(q) ||
          c.area.toLowerCase().includes(q)
        )
      })
  }, [companyCollaborators, payrollSection, statusFilter, yearFilter, search])

  function openUploadModal() {
    setParsedRows([])
    setUploadFileName('')
    setAutoPackageId(companyPackages[0]?.id ?? '')
    setAutoAssignExams(companyPackages.length > 0)
    setUploadModalOpen(true)
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const rows = await parsePayrollFile(file)
      setUploadFileName(file.name)
      setParsedRows(rows)
      if (rows.length === 0) {
        notify(
          'warn',
          'Archivo sin filas válidas',
          'Verifica que la primera fila tenga encabezados (Cedula, Nombres, Apellidos, Puesto).',
        )
      }
    } catch {
      notify(
        'error',
        'No se pudo leer el archivo',
        'Asegúrate de subir un archivo .xlsx o .csv válido (puedes descargar la plantilla).',
      )
    }
    e.target.value = ''
  }

  function handleLoadDemoBatch() {
    const sample = getDemoBulkPayrollSample(activeCompanyId)
    setUploadFileName(`nomina_nuevos_ingresos_${activeCompany?.ciiu ?? 'demo'}.xlsx`)
    setParsedRows(sample)
  }

  function handleConfirmBulkImport() {
    if (!activeCompanyId || parsedRows.length === 0) return
    importCollaboratorsBulk(
      activeCompanyId,
      parsedRows,
      autoAssignExams && autoPackageId
        ? {
            packageId: autoPackageId,
            evaluationType: autoEvalType,
            scheduledDate: autoScheduledDate,
          }
        : undefined,
    )
    setUploadModalOpen(false)
    setParsedRows([])
  }

  function openNewColModal() {
    setEditingCol(null)
    setManualForm({
      cedula: '',
      nombres: '',
      apellidos: '',
      fechaNacimiento: '1992-05-10',
      sexo: 'M',
      telefono: '099',
      email: '',
      area: 'Operaciones',
      puestoTrabajo: '',
      ciuo: '9329',
      fechaIngresoEmpresa: new Date().toISOString().slice(0, 10),
      fechaSalidaEmpresa: '',
      grupoPrioritario: 'Ninguno',
      tipoSangre: 'O+',
      estadoLaboral: 'EN_INGRESO',
      alergias: 'Ninguna conocida',
    })
    setManualModalOpen(true)
  }

  function openEditColModal(col: Collaborator) {
    setEditingCol(col)
    setManualForm({
      cedula: col.cedula,
      nombres: col.nombres,
      apellidos: col.apellidos,
      fechaNacimiento: col.fechaNacimiento,
      sexo: col.sexo,
      telefono: col.telefono,
      email: col.email,
      area: col.area,
      puestoTrabajo: col.puestoTrabajo,
      ciuo: col.ciuo,
      fechaIngresoEmpresa: col.fechaIngresoEmpresa || new Date().toISOString().slice(0, 10),
      fechaSalidaEmpresa: col.fechaSalidaEmpresa ?? '',
      grupoPrioritario: col.grupoPrioritario,
      tipoSangre: col.tipoSangre,
      estadoLaboral: col.estadoLaboral,
      alergias: col.alergias,
    })
    setManualModalOpen(true)
  }

  function handleExportPayrollCsv() {
    if (!activeCompany) return
    const header =
      'RUC;Empresa;Cedula;Nombres;Apellidos;FechaNacimiento;Sexo;Telefono;Email;Area;Cargo;CIUO;FechaIngreso;FechaSalida;TipoSangre;Alergias;EstadoLaboral;UltimaAptitud;FolioCertificado;VigenciaCertificado'
    const rows = collaborators.map(col => {
      const cert = db.certificates.find(c => c.collaboratorId === col.id)
      return [
        activeCompany.ruc,
        getCompanyDisplayName(activeCompany),
        col.cedula,
        col.nombres,
        col.apellidos,
        col.fechaNacimiento,
        col.sexo,
        col.telefono,
        col.email,
        col.area,
        col.puestoTrabajo,
        col.ciuo,
        col.fechaIngresoEmpresa,
        col.fechaSalidaEmpresa ?? '',
        col.tipoSangre,
        col.alergias,
        col.estadoLaboral,
        cert ? APTITUDE_META[cert.aptitud].label : 'SIN CERTIFICADO',
        cert?.folio ?? '',
        cert?.validUntil ?? '',
      ]
        .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(';')
    })
    const csv = '\uFEFF' + [header, ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const slug = getCompanyDisplayName(activeCompany).toLowerCase().replace(/[^a-z0-9]+/g, '_')
    link.download = `nomina_${payrollSection.toLowerCase()}_${slug}_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (
      !activeCompanyId ||
      !manualForm.cedula.trim() ||
      !manualForm.nombres.trim() ||
      !manualForm.fechaIngresoEmpresa.trim()
    ) {
      return
    }
    const cleanCedula = manualForm.cedula.replace(/\D/g, '')
    const computedSalida =
      manualForm.estadoLaboral === 'RETIRADO'
        ? manualForm.fechaSalidaEmpresa || new Date().toISOString().slice(0, 10)
        : undefined
    if (editingCol) {
      updateCollaborator({
        ...editingCol,
        ...manualForm,
        cedula: cleanCedula,
        fechaIngresoEmpresa: manualForm.fechaIngresoEmpresa,
        fechaSalidaEmpresa: computedSalida,
      })
    } else {
      addCollaborator({
        ...manualForm,
        companyId: activeCompanyId,
        cedula: cleanCedula,
        fechaIngresoEmpresa: manualForm.fechaIngresoEmpresa,
        fechaSalidaEmpresa: computedSalida,
      })
    }
    setManualModalOpen(false)
    setEditingCol(null)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display text-2xl font-extrabold">Nómina</h1>
            {activeCompany && (
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full border"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'rgba(0, 82, 155, 0.25)',
                  color: 'var(--primary)',
                }}
              >
                {getCompanyDisplayName(activeCompany)} · RUC {activeCompany.ruc}
              </span>
            )}
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Personal activo y personal retirado con fechas de ingreso/salida, filtro por año y carga
            masiva en Excel (.xlsx) o CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {collaborators.length > 0 && (
            <button
              type="button"
              onClick={handleExportPayrollCsv}
              className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
              title="Descargar listado actual con fechas de ingreso/salida y aptitud en CSV/Excel"
            >
              <Download className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
              Exportar Excel
            </button>
          )}

          {canUpload && activeCompany && (
            <>
              <button
                type="button"
                onClick={openUploadModal}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
              >
                <Upload className="w-3.5 h-3.5" />
                Subir Nómina (Excel / CSV)
              </button>
              <button
                type="button"
                onClick={openNewColModal}
                className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              >
                <UserPlus className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                Nuevo Colaborador
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Payroll Sections: Personal Activo vs Personal Retirado (Ex-colaboradores) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setPayrollSection('ACTIVOS')
              setYearFilter('ALL')
              setStatusFilter('ALL')
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
            style={{
              background: payrollSection === 'ACTIVOS' ? 'var(--primary)' : 'var(--card)',
              color: payrollSection === 'ACTIVOS' ? '#ffffff' : 'var(--muted-foreground)',
              border: `1px solid ${payrollSection === 'ACTIVOS' ? 'var(--primary)' : 'var(--border)'}`,
            }}
          >
            <UserCheck className="w-4 h-4" />
            Personal Activo ({activePayrollCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setPayrollSection('RETIRADOS')
              setYearFilter('ALL')
              setStatusFilter('ALL')
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
            style={{
              background: payrollSection === 'RETIRADOS' ? '#475569' : 'var(--card)',
              color: payrollSection === 'RETIRADOS' ? '#ffffff' : 'var(--muted-foreground)',
              border: `1px solid ${payrollSection === 'RETIRADOS' ? '#475569' : 'var(--border)'}`,
            }}
          >
            <UserMinus className="w-4 h-4" />
            Personal Retirado / Ex-Colaboradores ({retiredPayrollCount})
          </button>
        </div>

        {/* Year Filter (Año de Ingreso / Año de Salida) */}
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          <label className="text-xs font-bold" style={{ color: 'var(--muted-foreground)' }}>
            {payrollSection === 'RETIRADOS' ? 'Año de Salida:' : 'Año de Ingreso:'}
          </label>
          <select
            value={yearFilter}
            onChange={e => setYearFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border text-xs font-bold"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          >
            <option value="ALL">Todos los años</option>
            {availableYears.map(yr => (
              <option key={yr} value={yr}>
                Año {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Confidentiality Reminder for Company Admin */}
      {currentUser.role === 'admin_empresa' && (
        <div
          className="rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs"
          style={{
            background: 'var(--primary-soft)',
            borderColor: 'rgba(0, 82, 155, 0.25)',
          }}
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
          <p style={{ color: 'var(--foreground)' }}>
            <strong>Acceso Empresa ({getCompanyDisplayName(activeCompany)}):</strong> Puedes subir tu
            nómina, solicitar baterías de exámenes y descargar los{' '}
            <strong>Certificados de Aptitud MSP</strong>. El contenido clínico detallado de las
            fichas FEMO está protegido por reserva médica (LOPDP).
          </p>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--muted-foreground)' }}
          />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar colaborador por nombre, cédula, cargo o área..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#00529b]/25"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          />
        </div>
        {payrollSection === 'ACTIVOS' && (
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: 'Todos Activos' },
              { id: 'ACTIVO', label: 'Activos (A)' },
              { id: 'EN_INGRESO', label: 'En Ingreso (I)' },
              { id: 'REINTEGRO', label: 'Reintegro · Vacaciones (R)' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className="px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors"
                style={{
                  background: statusFilter === tab.id ? 'var(--primary)' : 'var(--card)',
                  borderColor: statusFilter === tab.id ? 'var(--primary)' : 'var(--border)',
                  color: statusFilter === tab.id ? '#ffffff' : 'var(--muted-foreground)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Collaborators Table */}
      <div
        className="rounded-2xl border overflow-hidden shadow-2xs"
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
                <th className="py-3 px-4">Colaborador / Cédula</th>
                <th className="py-3 px-3">Cargo y Área</th>
                <th className="py-3 px-3">
                  {payrollSection === 'RETIRADOS' ? 'Ingreso / Salida' : 'Fecha Ingreso'}
                </th>
                <th className="py-3 px-3">Estado Laboral</th>
                <th className="py-3 px-3">Última Aptitud MSP</th>
                <th className="py-3 px-3">Exámenes</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {collaborators.map(col => {
                const latestCert = db.certificates.find(c => c.collaboratorId === col.id)
                const openOrder = db.examOrders.find(
                  o => o.collaboratorId === col.id && o.status !== 'EVALUADO_CON_CERTIFICADO',
                )
                const femoCount = db.evaluations.filter(e => e.collaboratorId === col.id).length

                return (
                  <tr
                    key={col.id}
                    className="border-b last:border-b-0 hover:bg-sky-500/[0.03] transition-colors"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <td className="py-3 px-4">
                      <p className="font-bold text-sm">
                        {col.nombres} {col.apellidos}
                      </p>
                      <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        CI {col.cedula} · {calculateAge(col.fechaNacimiento)} años · {col.sexo} ·{' '}
                        {col.tipoSangre}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold">{col.puestoTrabajo}</p>
                      <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        {col.area} · CIUO {col.ciuo}
                      </p>
                    </td>
                    <td className="py-3 px-3 mono text-[11px]">
                      <p className="font-bold" style={{ color: 'var(--foreground)' }}>
                        Ing: {col.fechaIngresoEmpresa || '—'}
                      </p>
                      {payrollSection === 'RETIRADOS' && (
                        <p className="text-[10px] font-bold text-red-600">
                          Sal: {col.fechaSalidaEmpresa || '—'}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          col.estadoLaboral === 'ACTIVO'
                            ? 'badge-apto'
                            : col.estadoLaboral === 'EN_INGRESO'
                              ? 'badge-pendiente'
                              : col.estadoLaboral === 'REINTEGRO'
                                ? 'badge-observacion'
                                : 'badge-neutro'
                        }`}
                        title={COLLABORATOR_STATUS_META[col.estadoLaboral].desc}
                      >
                        {COLLABORATOR_STATUS_META[col.estadoLaboral].shortLabel}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {latestCert ? (
                        <div>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              APTITUDE_META[latestCert.aptitud].badgeClass
                            }`}
                          >
                            {APTITUDE_META[latestCert.aptitud].short}
                          </span>
                          <p
                            className="text-[10px] mt-1 mono"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            {EVALUATION_TYPE_META[latestCert.evaluationType].short} ·{' '}
                            {latestCert.issueDate}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          Sin certificado aún
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {openOrder ? (
                        <div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              openOrder.status === 'LISTO_PARA_MEDICO'
                                ? 'badge-proceso'
                                : 'badge-pendiente'
                            }`}
                          >
                            {openOrder.status === 'LISTO_PARA_MEDICO'
                              ? 'Listo p/ Médico'
                              : 'En Laboratorio'}
                          </span>
                          <p
                            className="mono text-[10px] mt-1"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            {openOrder.folio}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {femoCount} ficha(s)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {latestCert && (
                          <button
                            type="button"
                            onClick={() => setSelectedCert(latestCert)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer badge-apto"
                            title="Ver e imprimir Certificado de Aptitud MSP"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            Certificado
                          </button>
                        )}
                        {canUpload && (
                          <button
                            type="button"
                            onClick={() => onOpenOrderForCollaborator(col.companyId, col.id)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer hover:border-[#00529b]"
                            style={{
                              background: 'var(--background)',
                              borderColor: 'var(--border)',
                            }}
                            title="Solicitar exámenes médicos"
                          >
                            <FlaskConical className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                            Exámenes
                          </button>
                        )}
                        {canViewClinical ? (
                          <button
                            type="button"
                            onClick={() => onOpenClinicalRecord(col.id)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                            title="Abrir Historial Clínico completo (Ingreso, Periódico, Reintegro, Retiro, Accidentes y Atenciones)"
                          >
                            <Stethoscope className="w-3.5 h-3.5" />
                            Historial Clínico ({femoCount})
                          </button>
                        ) : (
                          <span
                            className="px-2 py-1.5 rounded-lg border text-[10px] font-semibold flex items-center gap-1 opacity-70"
                            style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
                            title="Historia clínica reservada al médico ocupacional (LOPDP)"
                          >
                            <Lock className="w-3 h-3" />
                            Clínica privada
                          </span>
                        )}
                        {canUpload && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditColModal(col)}
                              className="p-1.5 rounded-lg border hover:border-[#00529b] cursor-pointer"
                              style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}
                              title="Editar datos del colaborador"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `¿Eliminar a ${col.nombres} ${col.apellidos} de la nómina?`,
                                  )
                                ) {
                                  deleteCollaborator(col.id)
                                }
                              }}
                              className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                              title="Eliminar colaborador"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {collaborators.length === 0 && (
          <div className="p-10 text-center space-y-3">
            <FileSpreadsheet className="w-9 h-9 mx-auto opacity-35" />
            <p className="text-sm font-bold">No hay colaboradores en esta nómina</p>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--muted-foreground)' }}>
              Sube un archivo Excel (.xlsx) o CSV con la nómina de{' '}
              <strong>{getCompanyDisplayName(activeCompany)}</strong> o registra un colaborador
              manualmente.
            </p>
            {canUpload && (
              <button
                type="button"
                onClick={openUploadModal}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                <Upload className="w-3.5 h-3.5" />
                Subir Nómina Ahora
              </button>
            )}
          </div>
        )}
      </div>

      {/* BULK PAYROLL UPLOAD MODAL */}
      {uploadModalOpen && activeCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="font-display text-lg font-bold">
                  Subir Nómina · {getCompanyDisplayName(activeCompany)}
                </h2>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  Soporta archivos Excel (.xlsx) y CSV/TSV exportados desde tu sistema de RRHH.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Upload Dropzone + Helpers */}
              <div
                className="rounded-2xl border-2 border-dashed p-5 text-center space-y-3"
                style={{ background: 'var(--background)', borderColor: 'var(--primary)' }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,.tsv,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div
                  className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center"
                  style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                >
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-bold">
                    {uploadFileName
                      ? `Archivo cargado: ${uploadFileName}`
                      : 'Selecciona el archivo Excel (.xlsx) o CSV de nómina'}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                    Columnas recomendadas: Cédula, Nombres, Apellidos, FechaNacimiento, Sexo, Área,
                    Cargo, Teléfono, Email, EstadoLaboral
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 text-[10px]">
                    <span className="font-bold" style={{ color: 'var(--muted-foreground)' }}>
                      Parámetro EstadoLaboral por iniciales:
                    </span>
                    <span className="px-2 py-0.5 rounded-full font-bold badge-pendiente">
                      I = En Ingreso
                    </span>
                    <span className="px-2 py-0.5 rounded-full font-bold badge-apto">
                      A = Activo
                    </span>
                    <span className="px-2 py-0.5 rounded-full font-bold badge-observacion">
                      R (o RV) = Reintegro (Vacaciones)
                    </span>
                    <span className="px-2 py-0.5 rounded-full font-bold badge-neutro">
                      RT (o S) = Retiro / Salida
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    style={{ background: 'var(--primary)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Seleccionar Archivo (.xlsx / .csv)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadPayrollCsvTemplate(
                        getCompanyDisplayName(activeCompany).toLowerCase().replace(/[^a-z0-9]+/g, '_'),
                      )
                    }
                    className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar Plantilla CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDemoBatch}
                    className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Simular carga masiva (Demo)
                  </button>
                </div>
              </div>

              {/* Optional Auto-Order Creation */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
              >
                <label className="flex items-center gap-2.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAssignExams}
                    onChange={e => setAutoAssignExams(e.target.checked)}
                    disabled={companyPackages.length === 0}
                    className="accent-[#00529b]"
                  />
                  <span>
                    Generar automáticamente órdenes de exámenes para toda la nómina importada
                  </span>
                </label>

                {autoAssignExams && companyPackages.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Batería de la Empresa
                      </label>
                      <select
                        value={autoPackageId}
                        onChange={e => {
                          const id = e.target.value
                          setAutoPackageId(id)
                          const chosen = companyPackages.find(p => p.id === id)
                          if (chosen?.evaluationTypes[0]) {
                            setAutoEvalType(chosen.evaluationTypes[0])
                          }
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border text-xs"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {companyPackages.map(pkg => (
                          <option key={pkg.id} value={pkg.id}>
                            {pkg.name} ({pkg.examIds.length} ex.)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Tipo Evaluación MSP
                      </label>
                      <select
                        value={autoEvalType}
                        onChange={e => setAutoEvalType(e.target.value as EvaluationType)}
                        className="w-full px-2.5 py-2 rounded-lg border text-xs"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {(['INGRESO', 'PERIODICO', 'REINTEGRO', 'RETIRO'] as const).map(t => (
                          <option key={t} value={t}>
                            {EVALUATION_TYPE_META[t].short}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Fecha Programada
                      </label>
                      <input
                        type="date"
                        value={autoScheduledDate}
                        onChange={e => setAutoScheduledDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border text-xs"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Preview Table */}
              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">
                      Vista previa ({parsedRows.filter(r => r.valid).length} válidos de{' '}
                      {parsedRows.length})
                    </span>
                    {parsedRows.some(r => !r.valid) && (
                      <span className="text-amber-600 font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Las filas con error se omitirán
                      </span>
                    )}
                  </div>
                  <div
                    className="rounded-xl border overflow-x-auto max-h-56"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr
                          className="border-b font-bold"
                          style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                        >
                          <th className="py-2 px-3">Cédula</th>
                          <th className="py-2 px-3">Colaborador</th>
                          <th className="py-2 px-3">Área / Cargo</th>
                          <th className="py-2 px-3">Estado</th>
                          <th className="py-2 px-3">Validación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedRows.map((row, idx) => (
                          <tr
                            key={`${row.cedula}-${idx}`}
                            className="border-b last:border-b-0"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <td className="py-2 px-3 mono font-semibold">{row.cedula || '—'}</td>
                            <td className="py-2 px-3 font-medium">
                              {row.nombres} {row.apellidos}
                            </td>
                            <td className="py-2 px-3">
                              {row.puestoTrabajo} ({row.area})
                            </td>
                            <td className="py-2 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  row.estadoLaboral === 'ACTIVO'
                                    ? 'badge-apto'
                                    : row.estadoLaboral === 'EN_INGRESO'
                                      ? 'badge-pendiente'
                                      : row.estadoLaboral === 'REINTEGRO'
                                        ? 'badge-observacion'
                                        : 'badge-neutro'
                                }`}
                              >
                                {row.estadoInputRaw && row.estadoInputRaw.length <= 3 ? (
                                  <span className="mono">{row.estadoInputRaw} →</span>
                                ) : null}
                                <span>{COLLABORATOR_STATUS_META[row.estadoLaboral].shortLabel}</span>
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              {row.valid ? (
                                <span className="badge-apto px-2 py-0.5 rounded-full text-[10px] font-bold">
                                  OK
                                </span>
                              ) : (
                                <span className="badge-no-apto px-2 py-0.5 rounded-full text-[10px] font-bold">
                                  {row.error}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div
              className="px-5 py-3.5 border-t flex items-center justify-end gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={parsedRows.filter(r => r.valid).length === 0}
                onClick={handleConfirmBulkImport}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--primary)' }}
              >
                <CheckCircle2 className="w-4 h-4" />
                Importar {parsedRows.filter(r => r.valid).length} Colaboradores
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL COLLABORATOR MODAL */}
      {manualModalOpen && activeCompany && (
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
                {editingCol ? 'Editar Colaborador' : 'Nuevo Colaborador'} ·{' '}
                {getCompanyDisplayName(activeCompany)}
              </h2>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleManualSubmit}
              className="p-5 space-y-3 max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Cédula *</label>
                  <input
                    required
                    value={manualForm.cedula}
                    onChange={e => setManualForm({ ...manualForm, cedula: e.target.value })}
                    placeholder="1315..."
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nombres *</label>
                  <input
                    required
                    value={manualForm.nombres}
                    onChange={e => setManualForm({ ...manualForm, nombres: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Apellidos *</label>
                  <input
                    required
                    value={manualForm.apellidos}
                    onChange={e => setManualForm({ ...manualForm, apellidos: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Fecha Nac.</label>
                  <input
                    type="date"
                    value={manualForm.fechaNacimiento}
                    onChange={e =>
                      setManualForm({ ...manualForm, fechaNacimiento: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Sexo</label>
                  <select
                    value={manualForm.sexo}
                    onChange={e =>
                      setManualForm({ ...manualForm, sexo: e.target.value as 'M' | 'F' })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    <option value="M">Masculino</option>
                    <option value="F">Femenino</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tipo Sangre</label>
                  <select
                    value={manualForm.tipoSangre}
                    onChange={e => setManualForm({ ...manualForm, tipoSangre: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(b => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Estado</label>
                  <select
                    value={manualForm.estadoLaboral}
                    onChange={e =>
                      setManualForm({
                        ...manualForm,
                        estadoLaboral: e.target.value as Collaborator['estadoLaboral'],
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    <option value="EN_INGRESO">En Ingreso (I)</option>
                    <option value="ACTIVO">Activo (A)</option>
                    <option value="REINTEGRO">Reintegro · Vacaciones (R)</option>
                    <option value="RETIRADO">Retiro / Salida (RT)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Área *</label>
                  <input
                    required
                    value={manualForm.area}
                    onChange={e => setManualForm({ ...manualForm, area: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Cargo *</label>
                  <input
                    required
                    value={manualForm.puestoTrabajo}
                    onChange={e => setManualForm({ ...manualForm, puestoTrabajo: e.target.value })}
                    placeholder="Ej. Operador de Planta"
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">CIUO</label>
                  <input
                    value={manualForm.ciuo}
                    onChange={e => setManualForm({ ...manualForm, ciuo: e.target.value })}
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
                  <label className="block text-xs font-semibold mb-1">
                    Fecha de Ingreso a la Empresa *
                  </label>
                  <input
                    required
                    type="date"
                    value={manualForm.fechaIngresoEmpresa}
                    onChange={e =>
                      setManualForm({ ...manualForm, fechaIngresoEmpresa: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Fecha de Salida / Retiro{' '}
                    <span className="font-normal opacity-70">
                      ({manualForm.estadoLaboral === 'RETIRADO' ? 'requerida en retiro' : 'solo si se retira'})
                    </span>
                  </label>
                  <input
                    type="date"
                    required={manualForm.estadoLaboral === 'RETIRADO'}
                    disabled={manualForm.estadoLaboral !== 'RETIRADO'}
                    value={
                      manualForm.estadoLaboral === 'RETIRADO'
                        ? manualForm.fechaSalidaEmpresa || new Date().toISOString().slice(0, 10)
                        : ''
                    }
                    onChange={e =>
                      setManualForm({ ...manualForm, fechaSalidaEmpresa: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm mono disabled:opacity-45"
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
                  <label className="block text-xs font-semibold mb-1">Teléfono</label>
                  <input
                    value={manualForm.telefono}
                    onChange={e => setManualForm({ ...manualForm, telefono: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Correo electrónico</label>
                  <input
                    type="email"
                    value={manualForm.email}
                    onChange={e => setManualForm({ ...manualForm, email: e.target.value })}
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
                  onClick={() => setManualModalOpen(false)}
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
                  <Plus className="w-4 h-4" />
                  Guardar Colaborador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedCert && (
        <CertificateModal certificate={selectedCert} onClose={() => setSelectedCert(null)} />
      )}
    </div>
  )
}
