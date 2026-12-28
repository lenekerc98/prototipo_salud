import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import {
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
  isMedicalRole,
} from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  ExternalConsultationRecord,
  MedicalAppointment,
  UserAccount,
} from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { ExternalConsultationModal } from '@/features/medical-records/components/ClinicalHistoryRecordsModals'
import {
  ClinicalRecordPrintModal,
  type PrintableClinicalRecord,
} from '@/features/medical-records/components/ClinicalRecordPrintModal'
import { PrescriptionModal } from '@/features/medical-records/components/PrescriptionModal'
import { useApp } from '@/app/providers/AppContext'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
}

export function AppointmentsView({ currentUser, initialCompanyId }: Props) {
  const {
    db,
    clinicBranches,
    addAppointment,
    updateAppointmentStatus,
    deleteAppointment,
  } = useApp()

  const [statusFilter, setStatusFilter] = useState<'ALL' | MedicalAppointment['status']>('PENDIENTE')
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<'LIST' | 'GRID'>('LIST')

  // New Appointment Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [formColId, setFormColId] = useState('')
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10))
  const [formTime, setFormTime] = useState('09:00')
  const [formBranch, setFormBranch] = useState(clinicBranches[0] ?? 'Central Guayaquil · Kennedy Norte')
  const [formPriority, setFormPriority] = useState<'NORMAL' | 'PRIORITARIO'>('NORMAL')
  const [formMotivo, setFormMotivo] = useState('')
  const [formDetalle, setFormDetalle] = useState('')

  // Direct Clinical Attendance Flow from Appointment
  const [attendingAppt, setAttendingAppt] = useState<MedicalAppointment | null>(null)
  const [printingRecord, setPrintingRecord] = useState<{
    item: PrintableClinicalRecord
    colId: string
    compId: string
  } | null>(null)
  const [activeCertificate, setActiveCertificate] = useState<AptitudeCertificate | null>(null)
  const [activePrescription, setActivePrescription] = useState<{
    consultation: ExternalConsultationRecord
    colId: string
    compId: string
  } | null>(null)

  const canAttend = currentUser.role === 'superadmin' || isMedicalRole(currentUser.role)

  const allowedCompanyIdSet = useMemo(
    () => new Set(getAllowedCompaniesForUser(currentUser, db.companies).map(c => c.id)),
    [currentUser, db.companies],
  )

  const activeCompanyObj =
    initialCompanyId && allowedCompanyIdSet.has(initialCompanyId)
      ? db.companies.find(c => c.id === initialCompanyId)
      : undefined

  const companyCollaborators = useMemo(
    () =>
      db.collaborators.filter(
        c =>
          allowedCompanyIdSet.has(c.companyId) &&
          (initialCompanyId ? c.companyId === initialCompanyId : true) &&
          c.estadoLaboral !== 'RETIRADO',
      ),
    [db.collaborators, initialCompanyId, allowedCompanyIdSet],
  )

  const companyAppointments = useMemo(
    () =>
      (db.appointments ?? []).filter(
        a =>
          allowedCompanyIdSet.has(a.companyId) &&
          (initialCompanyId ? a.companyId === initialCompanyId : true),
      ),
    [db.appointments, initialCompanyId, allowedCompanyIdSet],
  )

  const filteredAppointments = useMemo(() => {
    return companyAppointments
      .filter(a => (statusFilter === 'ALL' ? true : a.status === statusFilter))
      .filter(a => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        const col = db.collaborators.find(c => c.id === a.collaboratorId)
        return (
          a.folio.toLowerCase().includes(q) ||
          a.motivoMolestia.toLowerCase().includes(q) ||
          (col ? `${col.nombres} ${col.apellidos}`.toLowerCase().includes(q) : false) ||
          (col ? col.cedula.includes(q) : false)
        )
      })
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
  }, [companyAppointments, statusFilter, search, db.collaborators])

  const counts = {
    PENDIENTE: companyAppointments.filter(a => a.status === 'PENDIENTE').length,
    EN_ATENCION: companyAppointments.filter(a => a.status === 'EN_ATENCION').length,
    ATENDIDO: companyAppointments.filter(a => a.status === 'ATENDIDO').length,
    ALL: companyAppointments.length,
  }

  function openNewModal() {
    setFormColId(companyCollaborators[0]?.id ?? '')
    setFormDate(new Date().toISOString().slice(0, 10))
    setFormTime('09:00')
    setFormBranch(activeCompanyObj?.sucursalVeris ?? clinicBranches[0] ?? '')
    setFormPriority('NORMAL')
    setFormMotivo('')
    setFormDetalle('')
    setModalOpen(true)
  }

  function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault()
    if (!formColId || !formMotivo.trim()) return
    const col = db.collaborators.find(c => c.id === formColId)
    if (!col) return
    addAppointment({
      companyId: col.companyId,
      collaboratorId: col.id,
      date: formDate,
      time: formTime,
      branch: formBranch,
      motivoMolestia: formMotivo.trim(),
      sintomasDetalle: formDetalle.trim() || undefined,
      prioridad: formPriority,
      requestedBy: currentUser.role === 'admin_empresa' ? 'EMPRESA' : 'MEDICO',
    })
    setModalOpen(false)
  }

  const attendingCol = attendingAppt
    ? db.collaborators.find(c => c.id === attendingAppt.collaboratorId)
    : undefined
  const attendingComp = attendingAppt
    ? db.companies.find(c => c.id === attendingAppt.companyId)
    : undefined

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display text-2xl font-extrabold">
              Agendamiento · Citas por Molestia
            </h1>
            {activeCompanyObj && (
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full border"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'rgba(0, 82, 155, 0.25)',
                  color: 'var(--primary)',
                }}
              >
                {getCompanyDisplayName(activeCompanyObj)}
              </span>
            )}
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Agenda y evalúa colaboradores que presenten molestias o síntomas para atención médica
            ocupacional (HCU-002, receta electrónica .p12 y certificado de descanso/atención).
          </p>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          disabled={companyCollaborators.length === 0}
          className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto disabled:opacity-45"
          style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
        >
          <Plus className="w-4 h-4" />
          Agendar Cita por Molestia
        </button>
      </div>

      {/* Filters & View Mode Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'PENDIENTE' as const, label: 'Pendientes', count: counts.PENDIENTE },
              { id: 'EN_ATENCION' as const, label: 'En Atención', count: counts.EN_ATENCION },
              { id: 'ATENDIDO' as const, label: 'Atendidas', count: counts.ATENDIDO },
              { id: 'ALL' as const, label: 'Todas', count: counts.ALL },
            ] as const
          ).map(tab => {
            const active = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: active ? 'var(--primary)' : 'var(--card)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                  color: active ? '#fff' : 'var(--muted-foreground)',
                }}
              >
                {tab.label}
                <span
                  className="mono text-[10px] px-1.5 py-0.2 rounded-full"
                  style={{
                    background: active ? 'rgba(255,255,255,0.22)' : 'var(--muted)',
                    color: active ? '#fff' : 'var(--muted-foreground)',
                  }}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar cita, empleado o molestia..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            />
          </div>
          <div
            className="inline-flex items-center rounded-xl border p-0.5 shrink-0"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{
                background: viewMode === 'LIST' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'LIST' ? '#fff' : 'var(--muted-foreground)',
              }}
            >
              <List className="w-3.5 h-3.5" />
              Lista
            </button>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{
                background: viewMode === 'GRID' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'GRID' ? '#fff' : 'var(--muted-foreground)',
              }}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
          </div>
        </div>
      </div>

      {/* Appointments List or Grid */}
      {filteredAppointments.length === 0 ? (
        <div
          className="rounded-2xl border p-10 text-center space-y-2.5"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <CalendarClock className="w-9 h-9 mx-auto opacity-35" />
          <p className="text-sm font-bold">No hay citas agendadas en este filtro</p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--muted-foreground)' }}>
            Los empleados pueden solicitar cita por molestia desde su Portal del Colaborador o
            puedes agendarla directamente aquí.
          </p>
        </div>
      ) : viewMode === 'LIST' ? (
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
                  <th className="py-3 px-4">Folio / Fecha</th>
                  <th className="py-3 px-3">Colaborador (HC N.°)</th>
                  <th className="py-3 px-3">Molestia / Síntomas</th>
                  <th className="py-3 px-3">Prioridad / Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.map(appt => {
                  const col = db.collaborators.find(c => c.id === appt.collaboratorId)
                  return (
                    <tr
                      key={appt.id}
                      className="border-b last:border-b-0 hover:bg-sky-500/[0.03]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-3 px-4">
                        <p className="mono font-bold" style={{ color: 'var(--primary)' }}>
                          {appt.folio}
                        </p>
                        <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {appt.date} · {appt.time}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-sm">
                          {col ? `${col.nombres} ${col.apellidos}` : 'Colaborador'}
                        </p>
                        <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          HC N.° {col?.cedula ?? '—'} · {col?.puestoTrabajo}
                        </p>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <p className="font-semibold">{appt.motivoMolestia}</p>
                        {appt.sintomasDetalle && (
                          <p className="text-[11px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                            {appt.sintomasDetalle}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {appt.prioridad === 'PRIORITARIO' && (
                            <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full badge-no-apto flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              Prioritario
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              appt.status === 'ATENDIDO'
                                ? 'badge-apto'
                                : appt.status === 'EN_ATENCION'
                                  ? 'badge-proceso'
                                  : appt.status === 'CANCELADA'
                                    ? 'badge-neutro'
                                    : 'badge-pendiente'
                            }`}
                          >
                            {appt.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {canAttend && appt.status !== 'ATENDIDO' && appt.status !== 'CANCELADA' && (
                            <button
                              type="button"
                              onClick={() => {
                                updateAppointmentStatus(appt.id, 'EN_ATENCION')
                                setAttendingAppt(appt)
                              }}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                              style={{ background: 'var(--primary)' }}
                            >
                              <Stethoscope className="w-3.5 h-3.5" />
                              Atender (HCU-002)
                            </button>
                          )}
                          {appt.status === 'ATENDIDO' && (
                            <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Evaluado
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`¿Eliminar cita ${appt.folio}?`)) {
                                deleteAppointment(appt.id)
                              }
                            }}
                            className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                            title="Eliminar cita"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredAppointments.map(appt => {
            const col = db.collaborators.find(c => c.id === appt.collaboratorId)
            return (
              <div
                key={appt.id}
                className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                      {appt.folio}
                    </span>
                    <div className="flex items-center gap-1">
                      {appt.prioridad === 'PRIORITARIO' && (
                        <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full badge-no-apto">
                          Prioritario
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          appt.status === 'ATENDIDO'
                            ? 'badge-apto'
                            : appt.status === 'EN_ATENCION'
                              ? 'badge-proceso'
                              : 'badge-pendiente'
                        }`}
                      >
                        {appt.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <p className="font-bold text-sm">
                    {col ? `${col.nombres} ${col.apellidos}` : 'Colaborador'}
                  </p>
                  <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    HC N.° {col?.cedula ?? '—'} · <Clock className="w-3 h-3 inline" /> {appt.date}{' '}
                    {appt.time}
                  </p>
                  <p className="text-xs font-semibold pt-1">{appt.motivoMolestia}</p>
                  {appt.sintomasDetalle && (
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      {appt.sintomasDetalle}
                    </p>
                  )}
                </div>

                <div
                  className="pt-2.5 border-t flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {canAttend && appt.status !== 'ATENDIDO' ? (
                    <button
                      type="button"
                      onClick={() => {
                        updateAppointmentStatus(appt.id, 'EN_ATENCION')
                        setAttendingAppt(appt)
                      }}
                      className="flex-1 py-1.5 px-3 rounded-lg text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                      style={{ background: 'var(--primary)' }}
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      Atender (HCU-002)
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-emerald-600">
                      {appt.status === 'ATENDIDO' ? '✓ Evaluado' : 'En espera'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteAppointment(appt.id)}
                    className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* NEW APPOINTMENT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
                <CalendarClock className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                Agendar Cita por Molestia
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold mb-1">Empleado de la Nómina *</label>
                <select
                  required
                  value={formColId}
                  onChange={e => setFormColId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border font-semibold"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                >
                  {companyCollaborators.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nombres} {c.apellidos} · HC N.° {c.cedula} ({c.puestoTrabajo})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Fecha *</label>
                  <input
                    required
                    type="date"
                    value={formDate}
                    onChange={e => setFormDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Hora *</label>
                  <input
                    required
                    type="time"
                    value={formTime}
                    onChange={e => setFormTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Prioridad</label>
                  <select
                    value={formPriority}
                    onChange={e => setFormPriority(e.target.value as 'NORMAL' | 'PRIORITARIO')}
                    className="w-full px-2.5 py-2 rounded-xl border font-bold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="PRIORITARIO">Prioritario (Molestia aguda)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Sede / Consultorio</label>
                <select
                  value={formBranch}
                  onChange={e => setFormBranch(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                >
                  {clinicBranches.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">Motivo de la Molestia *</label>
                <input
                  required
                  value={formMotivo}
                  onChange={e => setFormMotivo(e.target.value)}
                  placeholder="Ej. Dolor lumbar desde ayer, cefalea intensa, malestar gripal..."
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Detalle de Síntomas (Opcional)</label>
                <textarea
                  rows={2}
                  value={formDetalle}
                  onChange={e => setFormDetalle(e.target.value)}
                  placeholder="Tiempo de evolución, intensidad, relación con actividad laboral..."
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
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
                  className="px-5 py-2 rounded-xl font-bold text-white cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  Confirmar Cita
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIRECT CONSULTATION MODAL FROM APPOINTMENT */}
      {attendingAppt && attendingCol && attendingComp && (
        <ExternalConsultationModal
          collaborator={attendingCol}
          company={attendingComp}
          currentUser={currentUser}
          evaluations={db.evaluations.filter(e => e.collaboratorId === attendingCol.id)}
          accidentsCount={(db.workAccidents ?? []).filter(a => a.collaboratorId === attendingCol.id).length}
          vaccinesCount={(db.vaccinations ?? []).filter(v => v.collaboratorId === attendingCol.id).length}
          consultationsCount={(db.externalConsultations ?? []).filter(c => c.collaboratorId === attendingCol.id).length}
          initialMotivo={`${attendingAppt.motivoMolestia}${attendingAppt.sintomasDetalle ? ` — ${attendingAppt.sintomasDetalle}` : ''}`}
          onClose={() => setAttendingAppt(null)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => {
            updateAppointmentStatus(attendingAppt.id, 'ATENDIDO', record.id)
            setPrintingRecord({
              item: { kind: 'CONSULTA', record },
              colId: attendingCol.id,
              compId: attendingComp.id,
            })
          }}
        />
      )}

      {/* POST-ATTENTION PRINT / PRESCRIPTION / CERTIFICATE MODALS */}
      {printingRecord && (() => {
        const col = db.collaborators.find(c => c.id === printingRecord.colId)
        const comp = db.companies.find(c => c.id === printingRecord.compId)
        if (!col || !comp) return null
        return (
          <ClinicalRecordPrintModal
            item={printingRecord.item}
            collaborator={col}
            company={comp}
            linkedCertificate={
              printingRecord.item.record.certificateId
                ? db.certificates.find(c => c.id === printingRecord.item.record.certificateId)
                : undefined
            }
            onOpenCertificate={cert => {
              setPrintingRecord(null)
              setActiveCertificate(cert)
            }}
            onOpenPrescription={cons => {
              setPrintingRecord(null)
              setActivePrescription({ consultation: cons, colId: col.id, compId: comp.id })
            }}
            onClose={() => setPrintingRecord(null)}
          />
        )
      })()}

      {activePrescription && (() => {
        const col = db.collaborators.find(c => c.id === activePrescription.colId)
        const comp = db.companies.find(c => c.id === activePrescription.compId)
        if (!col || !comp) return null
        return (
          <PrescriptionModal
            consultation={activePrescription.consultation}
            collaborator={col}
            company={comp}
            onClose={() => setActivePrescription(null)}
          />
        )
      })()}

      {activeCertificate && (
        <CertificateModal
          certificate={activeCertificate}
          onClose={() => setActiveCertificate(null)}
        />
      )}
    </div>
  )
}
