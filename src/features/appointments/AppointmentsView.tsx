import { useMemo, useState } from 'react'
import {
  Calendar,
  Check,
  Mail,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import {
  APPOINTMENT_CATEGORY_LABELS,
  getAllowedCompaniesForUser,
  getAvailableBookingDates,
  getCompanyDisplayName,
  getDailyTimeSlots,
  getOccupiedSlotsForDate,
  isMedicalRole,
} from '@/domain/catalogs'
import type {
  AppointmentCategory,
  AptitudeCertificate,
  EvaluationType,
  ExternalConsultationRecord,
  FemoEvaluation,
  MedicalAppointment,
  UserAccount,
} from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { ExternalConsultationModal } from '@/features/medical-records/components/ClinicalHistoryRecordsModals'
import {
  ClinicalRecordPrintModal,
  type PrintableClinicalRecord,
} from '@/features/medical-records/components/ClinicalRecordPrintModal'
import { FemoFormModal } from '@/features/medical-records/components/FemoFormModal'
import { FemoPrintModal } from '@/features/medical-records/components/FemoPrintModal'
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
    schedulingConfig,
    updateSchedulingConfig,
    addAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    deleteAppointment,
    sendDoctorDailyDigestEmail,
  } = useApp()

  const [statusFilter, setStatusFilter] = useState<'HOY' | 'PENDIENTE' | 'ATENDIDO' | 'ALL'>('PENDIENTE')
  const [search, setSearch] = useState('')

  // Booking / Reschedule Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [reschedulingAppt, setReschedulingAppt] = useState<MedicalAppointment | null>(null)
  const [confirmedAppt, setConfirmedAppt] = useState<{
    appt: MedicalAppointment
    fullDateLabel: string
  } | null>(null)

  const [formColId, setFormColId] = useState('')
  const [formCategory, setFormCategory] = useState<AppointmentCategory>('REVISION_EXAMENES')
  const [formDate, setFormDate] = useState('')
  const [formTime, setFormTime] = useState('08:30')
  const [formBranch, setFormBranch] = useState(clinicBranches[0] ?? '')
  const [formPriority, setFormPriority] = useState<'NORMAL' | 'PRIORITARIO'>('NORMAL')
  const [formMotivo, setFormMotivo] = useState('')
  const [formDetalle, setFormDetalle] = useState('')

  // Scheduling Parameters Modal (Superadmin / Médico Admin)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [cfgDraft, setCfgDraft] = useState(schedulingConfig)

  // Clinical Attendance Flow (FEMO for Evaluations/Exam Reviews, HCU-002 for Consultations)
  const [attendingConsultationAppt, setAttendingConsultationAppt] =
    useState<MedicalAppointment | null>(null)
  const [attendingFemoAppt, setAttendingFemoAppt] = useState<{
    appt: MedicalAppointment
    evalType: EvaluationType
  } | null>(null)
  const [printingFemo, setPrintingFemo] = useState<{
    femo: FemoEvaluation
    colId: string
    compId: string
  } | null>(null)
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
  const canConfigureRules =
    currentUser.role === 'superadmin' || currentUser.role === 'medico'

  const allowedCompanies = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [currentUser, db.companies],
  )
  const allowedCompanyIdSet = useMemo(
    () => new Set(allowedCompanies.map(c => c.id)),
    [allowedCompanies],
  )

  const activeCompanyObj =
    initialCompanyId && allowedCompanyIdSet.has(initialCompanyId)
      ? db.companies.find(c => c.id === initialCompanyId)
      : allowedCompanies[0]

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

  const todayIso = new Date().toISOString().slice(0, 10)

  const filteredAppointments = useMemo(() => {
    return companyAppointments
      .filter(a => {
        if (statusFilter === 'HOY') return a.date === todayIso && a.status !== 'CANCELADA'
        if (statusFilter === 'PENDIENTE') {
          return a.status === 'PENDIENTE' || a.status === 'EN_ATENCION'
        }
        if (statusFilter === 'ATENDIDO') return a.status === 'ATENDIDO'
        return true
      })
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
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
  }, [companyAppointments, statusFilter, search, db.collaborators, todayIso])

  const counts = {
    HOY: companyAppointments.filter(a => a.date === todayIso && a.status !== 'CANCELADA').length,
    PENDIENTE: companyAppointments.filter(
      a => a.status === 'PENDIENTE' || a.status === 'EN_ATENCION',
    ).length,
    ATENDIDO: companyAppointments.filter(a => a.status === 'ATENDIDO').length,
    ALL: companyAppointments.length,
  }

  // Compute available dates & time slots respecting parameterized lead days
  const effectiveLeadDays =
    formCategory === 'CONSULTA_MOLESTIA' ? 0 : schedulingConfig.minLeadDays
  const availableDates = useMemo(
    () => getAvailableBookingDates(schedulingConfig, 8, effectiveLeadDays),
    [schedulingConfig, effectiveLeadDays],
  )
  const dailySlots = useMemo(() => getDailyTimeSlots(schedulingConfig), [schedulingConfig])

  const selectedBookingCompanyId = useMemo(() => {
    if (reschedulingAppt) return reschedulingAppt.companyId
    const col = db.collaborators.find(c => c.id === formColId)
    return col?.companyId ?? activeCompanyObj?.id ?? ''
  }, [reschedulingAppt, db.collaborators, formColId, activeCompanyObj])

  const activeBookingDate =
    availableDates.some(d => d.dateIso === formDate)
      ? formDate
      : availableDates[0]?.dateIso ?? todayIso

  const occupiedSlots = useMemo(
    () =>
      getOccupiedSlotsForDate(
        db.appointments,
        selectedBookingCompanyId ? [selectedBookingCompanyId] : [],
        activeBookingDate,
        reschedulingAppt?.id,
      ),
    [db.appointments, selectedBookingCompanyId, activeBookingDate, reschedulingAppt],
  )

  const activeBookingSlot = !occupiedSlots.has(formTime)
    ? formTime
    : dailySlots.find(s => !occupiedSlots.has(s)) ?? dailySlots[0] ?? '08:30'

  function openNewModal() {
    const firstDate = getAvailableBookingDates(
      schedulingConfig,
      8,
      schedulingConfig.minLeadDays,
    )[0]
    const firstCol = companyCollaborators[0]
    const initDate = firstDate?.dateIso ?? todayIso
    const taken = getOccupiedSlotsForDate(
      db.appointments,
      firstCol ? [firstCol.companyId] : [],
      initDate,
    )
    const firstFreeSlot = dailySlots.find(s => !taken.has(s)) ?? '08:30'

    setReschedulingAppt(null)
    setConfirmedAppt(null)
    setFormColId(firstCol?.id ?? '')
    setFormCategory('REVISION_EXAMENES')
    setFormDate(initDate)
    setFormTime(firstFreeSlot)
    setFormBranch(activeCompanyObj?.sucursalVeris ?? clinicBranches[0] ?? '')
    setFormPriority('NORMAL')
    setFormMotivo('')
    setFormDetalle('')
    setModalOpen(true)
  }

  function openRescheduleModal(appt: MedicalAppointment) {
    setReschedulingAppt(appt)
    setConfirmedAppt(null)
    setFormColId(appt.collaboratorId)
    setFormCategory(appt.category ?? 'REVISION_EXAMENES')
    setFormDate(appt.date)
    setFormTime(appt.time)
    setFormBranch(appt.branch)
    setFormPriority(appt.prioridad)
    setFormMotivo(appt.motivoMolestia)
    setFormDetalle(appt.sintomasDetalle ?? '')
    setModalOpen(true)
  }

  function handleSaveBooking(e: React.FormEvent) {
    e.preventDefault()
    const chosenDateObj = availableDates.find(d => d.dateIso === activeBookingDate)
    const fullDateLabel = chosenDateObj?.fullLabel ?? activeBookingDate

    if (reschedulingAppt) {
      rescheduleAppointment(reschedulingAppt.id, {
        date: activeBookingDate,
        time: activeBookingSlot,
        branch: formBranch,
      })
      setConfirmedAppt({
        appt: {
          ...reschedulingAppt,
          date: activeBookingDate,
          time: activeBookingSlot,
          branch: formBranch,
        },
        fullDateLabel,
      })
      setReschedulingAppt(null)
      return
    }

    const col = db.collaborators.find(c => c.id === formColId)
    if (!col) return
    const defaultLabel = APPOINTMENT_CATEGORY_LABELS[formCategory]
    const motivo = formMotivo.trim() || defaultLabel

    const created = addAppointment(
      {
        companyId: col.companyId,
        collaboratorId: col.id,
        date: activeBookingDate,
        time: activeBookingSlot,
        branch: formBranch,
        category: formCategory,
        motivoMolestia: motivo,
        sintomasDetalle: formDetalle.trim() || undefined,
        prioridad: formPriority,
        requestedBy: currentUser.role === 'admin_empresa' ? 'EMPRESA' : 'MEDICO',
      },
      { silentToast: true },
    )
    setConfirmedAppt({ appt: created, fullDateLabel })
  }

  function handleAttendAppointment(appt: MedicalAppointment) {
    updateAppointmentStatus(appt.id, 'EN_ATENCION')
    if (
      appt.category === 'EVALUACION_INGRESO' ||
      appt.category === 'EVALUACION_PERIODICA' ||
      appt.category === 'REVISION_EXAMENES'
    ) {
      const evalType: EvaluationType =
        appt.category === 'EVALUACION_INGRESO' ? 'INGRESO' : 'PERIODICO'
      setAttendingFemoAppt({ appt, evalType })
    } else {
      setAttendingConsultationAppt(appt)
    }
  }

  function openSettingsModal() {
    setCfgDraft(schedulingConfig)
    setSettingsOpen(true)
  }

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault()
    updateSchedulingConfig(cfgDraft)
    setSettingsOpen(false)
  }

  const attendingCol = attendingConsultationAppt
    ? db.collaborators.find(c => c.id === attendingConsultationAppt.collaboratorId)
    : undefined
  const attendingComp = attendingConsultationAppt
    ? db.companies.find(c => c.id === attendingConsultationAppt.companyId)
    : undefined

  const femoCol = attendingFemoAppt
    ? db.collaborators.find(c => c.id === attendingFemoAppt.appt.collaboratorId)
    : undefined
  const femoComp = attendingFemoAppt
    ? db.companies.find(c => c.id === attendingFemoAppt.appt.companyId)
    : undefined
  const femoLinkedOrder = useMemo(() => {
    if (!attendingFemoAppt || !femoCol) return undefined
    if (attendingFemoAppt.appt.linkedOrderId) {
      return db.examOrders.find(o => o.id === attendingFemoAppt.appt.linkedOrderId)
    }
    return db.examOrders.find(
      o =>
        o.collaboratorId === femoCol.id &&
        o.status !== 'EVALUADO_CON_CERTIFICADO',
    )
  }, [attendingFemoAppt, femoCol, db.examOrders])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Agenda médica</h1>
            {activeCompanyObj && (
              <span
                className="text-xs font-medium px-2.5 py-0.5 rounded-md border"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted-foreground)',
                }}
              >
                {getCompanyDisplayName(activeCompanyObj)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAttend && counts.HOY > 0 && (
            <button
              type="button"
              onClick={() =>
                sendDoctorDailyDigestEmail(currentUser, todayIso, { openMailClient: true })
              }
              className="px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              title="Enviar resumen de pacientes de hoy al correo del médico"
            >
              <Mail className="w-3.5 h-3.5" style={{ color: 'var(--muted-foreground)' }} />
              <span>Resumen de hoy por correo</span>
            </button>
          )}

          {canConfigureRules && (
            <button
              type="button"
              onClick={openSettingsModal}
              className="px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <Settings2 className="w-3.5 h-3.5" style={{ color: 'var(--muted-foreground)' }} />
              <span>Parámetros</span>
            </button>
          )}

          <button
            type="button"
            onClick={openNewModal}
            disabled={companyCollaborators.length === 0}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            style={{ background: 'var(--primary)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Reservar cita</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border self-start"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          {(
            [
              { id: 'HOY' as const, label: 'Hoy', count: counts.HOY },
              { id: 'PENDIENTE' as const, label: 'Programadas', count: counts.PENDIENTE },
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
                className="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--primary)' : 'transparent',
                  color: active ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                }}
              >
                <span>{tab.label}</span>
                <span className="mono text-[11px] opacity-80">{tab.count}</span>
              </button>
            )
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--muted-foreground)' }}
          />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar paciente, cédula o motivo..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border text-xs outline-none focus:border-[#1e3a8a]"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          />
        </div>
      </div>

      {/* Appointments Table */}
      {filteredAppointments.length === 0 ? (
        <div
          className="rounded-xl border p-10 text-center space-y-2"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <Calendar className="w-7 h-7 mx-auto opacity-35" />
          <p className="text-sm font-medium">No hay citas registradas en esta vista</p>
        </div>
      ) : (
        <div
          className="rounded-xl border overflow-hidden"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b text-[11px] font-medium"
                  style={{
                    background: 'var(--muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  <th className="py-3 px-4">Fecha y hora</th>
                  <th className="py-3 px-3">Paciente</th>
                  <th className="py-3 px-3">Tipo / Motivo</th>
                  <th className="py-3 px-3">Sede</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.map(appt => {
                  const col = db.collaborators.find(c => c.id === appt.collaboratorId)
                  const isToday = appt.date === todayIso
                  return (
                    <tr
                      key={appt.id}
                      className="border-b last:border-b-0 transition-colors hover:bg-[var(--muted)]/50"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="mono text-xs font-semibold">
                          {appt.date} · {appt.time}
                        </p>
                        {isToday && (
                          <span className="text-[11px] font-medium" style={{ color: 'var(--primary)' }}>
                            Hoy
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-medium text-sm">
                          {col ? `${col.nombres} ${col.apellidos}` : 'Colaborador'}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          CI {col?.cedula ?? '—'} · {col?.puestoTrabajo}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 max-w-xs">
                        <p className="font-medium text-xs">{appt.motivoMolestia}</p>
                        {appt.sintomasDetalle && (
                          <p
                            className="text-[11px] truncate mt-0.5"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            {appt.sintomasDetalle}
                          </p>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-3 text-[11px] max-w-[180px] truncate"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        {appt.branch}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              appt.status === 'ATENDIDO'
                                ? 'bg-emerald-500'
                                : appt.prioridad === 'PRIORITARIO'
                                  ? 'bg-amber-500'
                                  : 'bg-blue-600'
                            }`}
                          />
                          <span>
                            {appt.status === 'ATENDIDO'
                              ? 'Atendida'
                              : appt.status === 'EN_ATENCION'
                                ? 'En atención'
                                : appt.prioridad === 'PRIORITARIO'
                                  ? 'Prioritaria'
                                  : 'Programada'}
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {appt.status !== 'ATENDIDO' && appt.status !== 'CANCELADA' && (
                            <button
                              type="button"
                              onClick={() => openRescheduleModal(appt)}
                              className="px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--muted)]"
                              style={{ borderColor: 'var(--border)' }}
                            >
                              Reprogramar
                            </button>
                          )}
                          {canAttend && appt.status !== 'ATENDIDO' && appt.status !== 'CANCELADA' && (
                            <button
                              type="button"
                              onClick={() => handleAttendAppointment(appt)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                              style={{ background: 'var(--primary)' }}
                            >
                              Atender
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`¿Eliminar cita del ${appt.date} ${appt.time}?`)) {
                                deleteAppointment(appt.id)
                              }
                            }}
                            className="p-1.5 rounded-lg border text-red-500 hover:bg-red-500/10 cursor-pointer"
                            style={{ borderColor: 'var(--border)' }}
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
      )}

      {/* BOOKING & AVAILABILITY MODAL (WITH QUIET CONFIRMATION) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div
            className="w-full max-w-2xl rounded-xl border shadow-xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="text-base font-semibold">
                {confirmedAppt
                  ? 'Reserva confirmada'
                  : reschedulingAppt
                    ? 'Reprogramar cita'
                    : 'Reservar cita médica'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false)
                  setConfirmedAppt(null)
                  setReschedulingAppt(null)
                }}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmedAppt ? (
              <div className="p-6 space-y-5">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-600">
                    <Check className="w-4 h-4" />
                    <span>Cita confirmada</span>
                  </div>
                  <p className="text-lg font-semibold">
                    {confirmedAppt.fullDateLabel} a las {confirmedAppt.appt.time}
                  </p>
                  <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
                    {confirmedAppt.appt.motivoMolestia} · {confirmedAppt.appt.branch}
                  </p>
                </div>

                <div
                  className="pt-4 border-t flex items-center justify-between gap-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => openRescheduleModal(confirmedAppt.appt)}
                    className="px-3.5 py-2 rounded-lg border font-medium cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Cambiar horario
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false)
                      setConfirmedAppt(null)
                    }}
                    className="px-4 py-2 rounded-lg font-medium text-white cursor-pointer"
                    style={{ background: 'var(--primary)' }}
                  >
                    Listo
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveBooking} className="p-5 space-y-4 text-xs">
                {!reschedulingAppt && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        className="block font-medium mb-1.5"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        Colaborador
                      </label>
                      <select
                        required
                        value={formColId}
                        onChange={e => setFormColId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {companyCollaborators.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.nombres} {c.apellidos} · CI {c.cedula}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        className="block font-medium mb-1.5"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        Tipo de atención
                      </label>
                      <select
                        value={formCategory}
                        onChange={e => {
                          const cat = e.target.value as AppointmentCategory
                          setFormCategory(cat)
                          const nextDates = getAvailableBookingDates(
                            schedulingConfig,
                            8,
                            cat === 'CONSULTA_MOLESTIA' ? 0 : schedulingConfig.minLeadDays,
                          )
                          if (nextDates[0]) setFormDate(nextDates[0].dateIso)
                        }}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{
                          background: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {(Object.keys(APPOINTMENT_CATEGORY_LABELS) as AppointmentCategory[]).map(
                          k => (
                            <option key={k} value={k}>
                              {APPOINTMENT_CATEGORY_LABELS[k]}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      className="block font-medium mb-1.5"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Sede de atención
                    </label>
                    <select
                      value={formBranch}
                      onChange={e => setFormBranch(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    >
                      {clinicBranches.map(b => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="block font-medium mb-1.5"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Observación o motivo (opcional)
                    </label>
                    <input
                      value={formMotivo}
                      onChange={e => setFormMotivo(e.target.value)}
                      placeholder={APPOINTMENT_CATEGORY_LABELS[formCategory]}
                      className="w-full px-3 py-2 rounded-lg border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                </div>

                {/* Visual Date Selector */}
                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Fecha disponible
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {availableDates.map(d => {
                      const selected = d.dateIso === activeBookingDate
                      return (
                        <button
                          key={d.dateIso}
                          type="button"
                          onClick={() => setFormDate(d.dateIso)}
                          className="py-2 px-1 rounded-lg border text-center cursor-pointer transition-colors"
                          style={{
                            background: selected ? 'var(--primary-soft)' : 'var(--background)',
                            borderColor: selected ? 'var(--primary)' : 'var(--border)',
                            color: selected ? 'var(--primary)' : 'var(--foreground)',
                            fontWeight: selected ? 600 : 400,
                          }}
                        >
                          <span className="block text-[11px] opacity-75">{d.shortDay}</span>
                          <span className="block text-xs mt-0.5">
                            {d.dayNum} {d.monthShort}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Visual Time Slot Selector */}
                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Horarios disponibles
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                    {dailySlots.map(slot => {
                      const busy = occupiedSlots.has(slot)
                      const selected = !busy && slot === activeBookingSlot
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={busy}
                          onClick={() => setFormTime(slot)}
                          className={`py-2 rounded-lg border mono text-xs font-medium transition-colors ${
                            busy
                              ? 'opacity-35 line-through cursor-not-allowed'
                              : 'cursor-pointer'
                          }`}
                          style={{
                            background: selected ? 'var(--primary)' : 'var(--background)',
                            borderColor: selected ? 'var(--primary)' : 'var(--border)',
                            color: selected ? 'var(--primary-foreground)' : 'var(--foreground)',
                          }}
                        >
                          {slot}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div
                  className="flex items-center justify-end gap-2 pt-3 border-t"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false)
                      setReschedulingAppt(null)
                    }}
                    className="px-4 py-2 rounded-lg border font-medium cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg font-medium text-white cursor-pointer"
                    style={{ background: 'var(--primary)' }}
                  >
                    Confirmar cita
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* SCHEDULING PARAMETERS MODAL */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div
            className="w-full max-w-lg rounded-xl border shadow-xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="text-base font-semibold">Parámetros de agenda y revisiones</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Días mínimos para habilitar cita
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={cfgDraft.minLeadDays}
                    onChange={e =>
                      setCfgDraft({
                        ...cfgDraft,
                        minLeadDays: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>

                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Plazo de acuerdo entre revisiones (días)
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={730}
                    value={cfgDraft.defaultReviewCycleDays}
                    onChange={e =>
                      setCfgDraft({
                        ...cfgDraft,
                        defaultReviewCycleDays: Math.max(7, Number(e.target.value) || 180),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>

                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Abrir agenda antes del vencimiento (días)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={cfgDraft.openBookingDaysBefore}
                    onChange={e =>
                      setCfgDraft({
                        ...cfgDraft,
                        openBookingDaysBefore: Math.max(1, Number(e.target.value) || 15),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm mono"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>

                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Duración de cada bloque
                  </label>
                  <select
                    value={cfgDraft.slotDurationMinutes}
                    onChange={e =>
                      setCfgDraft({
                        ...cfgDraft,
                        slotDurationMinutes: Number(e.target.value) === 20 ? 20 : 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  >
                    <option value={20}>20 minutos</option>
                    <option value={30}>30 minutos</option>
                  </select>
                </div>
              </div>

              <div
                className="pt-3 border-t space-y-2.5"
                style={{ borderColor: 'var(--border)' }}
              >
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgDraft.dailyEmailToDoctor}
                    onChange={e =>
                      setCfgDraft({ ...cfgDraft, dailyEmailToDoctor: e.target.checked })
                    }
                  />
                  <span>Enviar resumen diario de agenda al correo del médico (07:00)</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgDraft.inAppDoctorAlerts}
                    onChange={e =>
                      setCfgDraft({ ...cfgDraft, inAppDoctorAlerts: e.target.checked })
                    }
                  />
                  <span>Mostrar notificación de pacientes del día en la barra del médico</span>
                </label>
              </div>

              <div
                className="flex justify-end gap-2 pt-3 border-t"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="px-4 py-2 rounded-lg border font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg font-medium text-white cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FEMO EVALUATION MODAL (for Ingreso / Periódico / Revisión de Exámenes) */}
      {attendingFemoAppt && femoCol && femoComp && (
        <FemoFormModal
          collaborator={femoCol}
          company={femoComp}
          currentUser={currentUser}
          initialEvaluationType={attendingFemoAppt.evalType}
          linkedOrder={femoLinkedOrder}
          onClose={() => setAttendingFemoAppt(null)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onFemoSaved={(femo, cert) => {
            updateAppointmentStatus(attendingFemoAppt.appt.id, 'ATENDIDO', femo.id)
            setAttendingFemoAppt(null)
            if (cert) {
              setActiveCertificate(cert)
            } else {
              setPrintingFemo({ femo, colId: femoCol.id, compId: femoComp.id })
            }
          }}
        />
      )}

      {printingFemo && (() => {
        const col = db.collaborators.find(c => c.id === printingFemo.colId)
        const comp = db.companies.find(c => c.id === printingFemo.compId)
        if (!col || !comp) return null
        return (
          <FemoPrintModal
            evaluation={printingFemo.femo}
            collaborator={col}
            company={comp}
            onClose={() => setPrintingFemo(null)}
          />
        )
      })()}

      {/* DIRECT CONSULTATION MODAL (HCU-002) */}
      {attendingConsultationAppt && attendingCol && attendingComp && (
        <ExternalConsultationModal
          collaborator={attendingCol}
          company={attendingComp}
          currentUser={currentUser}
          evaluations={db.evaluations.filter(e => e.collaboratorId === attendingCol.id)}
          accidentsCount={
            (db.workAccidents ?? []).filter(a => a.collaboratorId === attendingCol.id).length
          }
          vaccinesCount={
            (db.vaccinations ?? []).filter(v => v.collaboratorId === attendingCol.id).length
          }
          consultationsCount={
            (db.externalConsultations ?? []).filter(c => c.collaboratorId === attendingCol.id)
              .length
          }
          initialMotivo={`${attendingConsultationAppt.motivoMolestia}${attendingConsultationAppt.sintomasDetalle ? ` — ${attendingConsultationAppt.sintomasDetalle}` : ''}`}
          onClose={() => setAttendingConsultationAppt(null)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => {
            updateAppointmentStatus(attendingConsultationAppt.id, 'ATENDIDO', record.id)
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
