import { useMemo, useState } from 'react'
import {
  Check,
  LogOut,
  Moon,
  Plus,
  Printer,
  Sun,
  X,
} from 'lucide-react'
import { BrandLogo, FontSizeControl } from '@/shared/components/BrandMark'
import {
  APPOINTMENT_CATEGORY_LABELS,
  APTITUDE_META,
  EVALUATION_TYPE_META,
  getAvailableBookingDates,
  getCompanyDisplayName,
  getDailyTimeSlots,
  getOccupiedSlotsForDate,
} from '@/domain/catalogs'
import type {
  AppointmentCategory,
  AptitudeCertificate,
  ExternalConsultationRecord,
  MedicalAppointment,
} from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { PrescriptionModal } from '@/features/medical-records/components/PrescriptionModal'
import { useApp } from '@/app/providers/AppContext'

export function CollaboratorPortal({ collaboratorId }: { collaboratorId: string }) {
  const {
    db,
    theme,
    toggleTheme,
    logout,
    clinicBranches,
    schedulingConfig,
    addAppointment,
    rescheduleAppointment,
  } = useApp()

  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)
  const [selectedRx, setSelectedRx] = useState<ExternalConsultationRecord | null>(null)

  const [bookingOpen, setBookingOpen] = useState(false)
  const [editingAppt, setEditingAppt] = useState<MedicalAppointment | null>(null)
  const [confirmedInfo, setConfirmedInfo] = useState<{
    dateLabel: string
    time: string
    branch: string
    reason: string
  } | null>(null)

  const [reqCategory, setReqCategory] = useState<AppointmentCategory>('REVISION_EXAMENES')
  const [reqDate, setReqDate] = useState('')
  const [reqTime, setReqTime] = useState('09:00')
  const [reqBranch, setReqBranch] = useState('')
  const [reqMotivo, setReqMotivo] = useState('')

  const collaborator = db.collaborators.find(c => c.id === collaboratorId)
  const company = collaborator
    ? db.companies.find(c => c.id === collaborator.companyId)
    : undefined

  const leadDays = reqCategory === 'CONSULTA_MOLESTIA' ? 0 : schedulingConfig.minLeadDays
  const availableDates = useMemo(
    () => getAvailableBookingDates(schedulingConfig, 8, leadDays),
    [schedulingConfig, leadDays],
  )
  const dailySlots = useMemo(() => getDailyTimeSlots(schedulingConfig), [schedulingConfig])

  const activeDate =
    availableDates.some(d => d.dateIso === reqDate)
      ? reqDate
      : availableDates[0]?.dateIso ?? new Date().toISOString().slice(0, 10)

  const occupiedSlots = useMemo(
    () =>
      getOccupiedSlotsForDate(
        db.appointments,
        collaborator ? [collaborator.companyId] : [],
        activeDate,
        editingAppt?.id,
      ),
    [db.appointments, collaborator, activeDate, editingAppt],
  )

  const activeSlot = !occupiedSlots.has(reqTime)
    ? reqTime
    : dailySlots.find(s => !occupiedSlots.has(s)) ?? dailySlots[0] ?? '08:30'

  if (!collaborator) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="rounded-xl border p-6 text-center space-y-3 max-w-sm">
          <p className="font-semibold">Colaborador no encontrado</p>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 rounded-lg text-white text-xs font-medium cursor-pointer"
            style={{ background: 'var(--primary)' }}
          >
            Volver al inicio
          </button>
        </div>
      </div>
    )
  }

  const orders = db.examOrders.filter(o => o.collaboratorId === collaborator.id)
  const certs = db.certificates.filter(c => c.collaboratorId === collaborator.id)
  const consultations = (db.externalConsultations ?? []).filter(
    c => c.collaboratorId === collaborator.id,
  )
  const myAppointments = (db.appointments ?? [])
    .filter(a => a.collaboratorId === collaborator.id && a.status !== 'CANCELADA')
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))

  const readyOrder = orders.find(o => o.status === 'LISTO_PARA_MEDICO')

  function openNewBooking(defaultCat: AppointmentCategory = 'REVISION_EXAMENES') {
    const dates = getAvailableBookingDates(
      schedulingConfig,
      8,
      defaultCat === 'CONSULTA_MOLESTIA' ? 0 : schedulingConfig.minLeadDays,
    )
    const d0 = dates[0]?.dateIso ?? new Date().toISOString().slice(0, 10)
    const taken = getOccupiedSlotsForDate(
      db.appointments,
      collaborator ? [collaborator.companyId] : [],
      d0,
    )
    setEditingAppt(null)
    setConfirmedInfo(null)
    setReqCategory(defaultCat)
    setReqDate(d0)
    setReqTime(dailySlots.find(s => !taken.has(s)) ?? '08:30')
    setReqBranch(company?.sucursalVeris ?? clinicBranches[0] ?? 'Central Guayaquil · Kennedy Norte')
    setReqMotivo('')
    setBookingOpen(true)
  }

  function openReschedule(appt: MedicalAppointment) {
    setEditingAppt(appt)
    setConfirmedInfo(null)
    setReqCategory(appt.category ?? 'REVISION_EXAMENES')
    setReqDate(appt.date)
    setReqTime(appt.time)
    setReqBranch(appt.branch)
    setReqMotivo(appt.motivoMolestia)
    setBookingOpen(true)
  }

  function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault()
    if (!collaborator) return
    const dateObj = availableDates.find(d => d.dateIso === activeDate)
    const dateLabel = dateObj?.fullLabel ?? activeDate
    const branch = reqBranch || company?.sucursalVeris || clinicBranches[0] || ''
    const reason = reqMotivo.trim() || APPOINTMENT_CATEGORY_LABELS[reqCategory]

    if (editingAppt) {
      rescheduleAppointment(editingAppt.id, {
        date: activeDate,
        time: activeSlot,
        branch,
      })
    } else {
      addAppointment(
        {
          companyId: collaborator.companyId,
          collaboratorId: collaborator.id,
          date: activeDate,
          time: activeSlot,
          branch,
          category: reqCategory,
          linkedOrderId: readyOrder?.id,
          motivoMolestia: reason,
          prioridad: 'NORMAL',
          requestedBy: 'COLABORADOR',
        },
        { silentToast: true },
      )
    }

    setConfirmedInfo({
      dateLabel,
      time: activeSlot,
      branch,
      reason,
    })
    setEditingAppt(null)
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--background)', color: 'var(--foreground)' }}
    >
      <header
        className="px-5 sm:px-8 py-3.5 border-b flex items-center justify-between gap-3 sticky top-0 z-20"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <BrandLogo compact />
        <div className="flex items-center gap-2">
          <FontSizeControl />
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            aria-label="Cambiar modo de color"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={logout}
            className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-red-500/10 hover:text-red-600"
            style={{ borderColor: 'var(--border)' }}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-7 space-y-6">
        {/* Clean Patient Header */}
        <div
          className="rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">
              {collaborator.nombres} {collaborator.apellidos}
            </h1>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              {getCompanyDisplayName(company)} · {collaborator.puestoTrabajo} · CI{' '}
              {collaborator.cedula}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openNewBooking(readyOrder ? 'REVISION_EXAMENES' : 'EVALUACION_PERIODICA')
            }
            className="px-4 py-2.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            style={{ background: 'var(--primary)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Reservar cita médica</span>
          </button>
        </div>

        {/* Subtle Prompt if Lab Results Ready */}
        {readyOrder && !bookingOpen && (
          <div
            className="rounded-xl border px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span>
                Tus resultados de <strong>{readyOrder.packageName}</strong> están listos para
                revisión médica.
              </span>
            </div>
            <button
              type="button"
              onClick={() => openNewBooking('REVISION_EXAMENES')}
              className="font-medium cursor-pointer hover:underline"
              style={{ color: 'var(--primary)' }}
            >
              Seleccionar fecha y hora
            </button>
          </div>
        )}

        {/* Quiet Inline Booking Card / Confirmation */}
        {bookingOpen && (
          <section
            className="rounded-xl border p-5 space-y-4"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {confirmedInfo
                  ? 'Cita reservada'
                  : editingAppt
                    ? 'Reprogramar cita'
                    : 'Agendar atención médica'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setBookingOpen(false)
                  setConfirmedInfo(null)
                  setEditingAppt(null)
                }}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmedInfo ? (
              <div className="space-y-4 pt-1">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                    <Check className="w-4 h-4" />
                    <span>Cita confirmada</span>
                  </div>
                  <p className="text-lg font-semibold">
                    {confirmedInfo.dateLabel} a las {confirmedInfo.time}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    {confirmedInfo.reason} · {confirmedInfo.branch}
                  </p>
                </div>
                <div
                  className="pt-3 border-t flex items-center justify-between text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span style={{ color: 'var(--muted-foreground)' }}>
                    Recuerda asistir 10 minutos antes con tu cédula.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingOpen(false)
                      setConfirmedInfo(null)
                    }}
                    className="px-4 py-2 rounded-lg font-medium text-white cursor-pointer"
                    style={{ background: 'var(--primary)' }}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      className="block font-medium mb-1.5"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Motivo de la cita
                    </label>
                    <select
                      value={reqCategory}
                      onChange={e => setReqCategory(e.target.value as AppointmentCategory)}
                      className="w-full px-3 py-2 rounded-lg border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    >
                      <option value="REVISION_EXAMENES">Revisión periódica de exámenes</option>
                      <option value="EVALUACION_PERIODICA">Evaluación médica periódica</option>
                      <option value="CONTROL_SEGUIMIENTO">Control de seguimiento</option>
                      <option value="CONSULTA_MOLESTIA">Consulta médica por síntomas</option>
                    </select>
                  </div>

                  <div>
                    <label
                      className="block font-medium mb-1.5"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Sede
                    </label>
                    <select
                      value={reqBranch}
                      onChange={e => setReqBranch(e.target.value)}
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
                </div>

                {reqCategory === 'CONSULTA_MOLESTIA' && (
                  <div>
                    <label
                      className="block font-medium mb-1.5"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Describe brevemente tu molestia
                    </label>
                    <input
                      required
                      value={reqMotivo}
                      onChange={e => setReqMotivo(e.target.value)}
                      placeholder="Ej. Dolor lumbar, malestar general..."
                      className="w-full px-3 py-2 rounded-lg border text-sm"
                      style={{
                        background: 'var(--background)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                )}

                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Fecha disponible
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {availableDates.map(d => {
                      const sel = d.dateIso === activeDate
                      return (
                        <button
                          key={d.dateIso}
                          type="button"
                          onClick={() => setReqDate(d.dateIso)}
                          className="py-2 px-1 rounded-lg border text-center cursor-pointer"
                          style={{
                            background: sel ? 'var(--primary-soft)' : 'var(--background)',
                            borderColor: sel ? 'var(--primary)' : 'var(--border)',
                            color: sel ? 'var(--primary)' : 'var(--foreground)',
                            fontWeight: sel ? 600 : 400,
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

                <div>
                  <label
                    className="block font-medium mb-1.5"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    Horario disponible
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                    {dailySlots.map(slot => {
                      const busy = occupiedSlots.has(slot)
                      const sel = !busy && slot === activeSlot
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={busy}
                          onClick={() => setReqTime(slot)}
                          className={`py-2 rounded-lg border mono text-xs font-medium ${
                            busy ? 'opacity-35 line-through cursor-not-allowed' : 'cursor-pointer'
                          }`}
                          style={{
                            background: sel ? 'var(--primary)' : 'var(--background)',
                            borderColor: sel ? 'var(--primary)' : 'var(--border)',
                            color: sel ? 'var(--primary-foreground)' : 'var(--foreground)',
                          }}
                        >
                          {slot}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBookingOpen(false)}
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
          </section>
        )}

        {/* Mis Citas */}
        {myAppointments.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold">Mis citas médicas</h2>
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              {myAppointments.map(appt => (
                <div
                  key={appt.id}
                  className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div>
                    <p className="font-medium text-sm">
                      {appt.date} · {appt.time}
                    </p>
                    <p style={{ color: 'var(--muted-foreground)' }}>
                      {appt.motivoMolestia} · {appt.branch}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          appt.status === 'ATENDIDO' ? 'bg-emerald-500' : 'bg-blue-600'
                        }`}
                      />
                      <span>{appt.status === 'ATENDIDO' ? 'Atendida' : 'Confirmada'}</span>
                    </span>
                    {appt.status !== 'ATENDIDO' && (
                      <button
                        type="button"
                        onClick={() => openReschedule(appt)}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Reprogramar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Mis Certificados */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold">Certificados médicos</h2>
          {certs.length === 0 ? (
            <div
              className="rounded-xl border p-6 text-center text-xs"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--muted-foreground)',
              }}
            >
              Aún no registras certificados emitidos.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {certs.map(cert => {
                const apt = APTITUDE_META[cert.aptitud]
                const evalMeta = EVALUATION_TYPE_META[cert.evaluationType]
                const isDescanso = cert.certificateKind === 'DESCANSO_MEDICO'
                const isAtencion = cert.certificateKind === 'ATENCION'
                return (
                  <div
                    key={cert.id}
                    className="rounded-xl border p-4 flex flex-col justify-between gap-3"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="mono" style={{ color: 'var(--muted-foreground)' }}>
                          {cert.issueDate}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>
                            {isDescanso ? 'Descanso médico' : isAtencion ? 'Atención' : apt.short}
                          </span>
                        </span>
                      </div>
                      <p className="text-sm font-semibold">
                        {isDescanso
                          ? `Descanso médico (${cert.diasReposo ?? 1} día(s))`
                          : isAtencion
                            ? 'Certificado de atención'
                            : evalMeta.label}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                        Vigente hasta {cert.validUntil}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCert(cert)}
                      className="w-full py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--muted)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Descargar PDF</span>
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Mis Recetas */}
        {consultations.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold">Recetas médicas</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {consultations.map(cons => (
                <div
                  key={cons.id}
                  className="rounded-xl border p-4 flex flex-col justify-between gap-3 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{cons.especialidad}</span>
                      <span className="mono" style={{ color: 'var(--muted-foreground)' }}>
                        {cons.date}
                      </span>
                    </div>
                    <p className="line-clamp-2" style={{ color: 'var(--muted-foreground)' }}>
                      {cons.tratamientoReceta}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRx(cons)}
                    className="w-full py-2 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Ver receta PDF
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Órdenes de Exámenes e Indicaciones */}
        {orders.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold">Exámenes e indicaciones</h2>
            <div className="space-y-3">
              {orders.map(order => (
                <div
                  key={order.id}
                  className="rounded-xl border p-4 space-y-3"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{order.packageName}</p>
                      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                        {order.scheduledDate} · {order.branch}
                      </p>
                    </div>
                    <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                      {order.status === 'EVALUADO_CON_CERTIFICADO'
                        ? 'Evaluado'
                        : order.status === 'LISTO_PARA_MEDICO'
                          ? 'Resultados listos'
                          : 'Programado'}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {order.items.map(item => {
                      const catalogItem = db.examCatalog.find(e => e.id === item.examId)
                      return (
                        <div
                          key={item.examId}
                          className="rounded-lg border px-3 py-2 flex items-start justify-between gap-2"
                          style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate">{item.examName}</p>
                            <p
                              className="text-[11px] mt-0.5"
                              style={{ color: 'var(--muted-foreground)' }}
                            >
                              {item.status === 'COMPLETADO'
                                ? 'Resultado registrado'
                                : catalogItem?.preparation ?? 'Asistir con cédula'}
                            </p>
                          </div>
                          <span
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              item.status === 'COMPLETADO' ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {selectedCert && (
        <CertificateModal certificate={selectedCert} onClose={() => setSelectedCert(null)} />
      )}

      {selectedRx && company && (
        <PrescriptionModal
          consultation={selectedRx}
          collaborator={collaborator}
          company={company}
          onClose={() => setSelectedRx(null)}
        />
      )}
    </div>
  )
}
