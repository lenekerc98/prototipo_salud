import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Plus,
  Search,
  Stethoscope,
} from 'lucide-react'
import {
  APPOINTMENT_CATEGORY_LABELS,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
} from '@/domain/catalogs'
import type { MedicalAppointment, UserAccount } from '@/domain/types'
import { useApp } from '@/app/providers/AppContext'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
  onOpenPatientConsultation: (payload: {
    collaboratorId: string
    appointmentId?: string
  }) => void
  onNavigate?: (view: string) => void
}

function addDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  d.setDate(d.getDate() + delta)
  return d.toISOString().slice(0, 10)
}

function formatDisplayDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function mapStatusBadge(status: MedicalAppointment['status']) {
  switch (status) {
    case 'PENDIENTE':
      return { label: 'PENDIENTE', color: '#b45309', bg: 'rgba(245, 158, 11, 0.14)' }
    case 'EN_ATENCION':
      return { label: 'EN CURSO', color: '#1d4ed8', bg: 'rgba(37, 99, 235, 0.14)' }
    case 'ATENDIDO':
      return { label: 'COMPLETO', color: '#15803d', bg: 'rgba(22, 163, 74, 0.14)' }
    case 'CANCELADA':
      return { label: 'ANULADO', color: '#b91c1c', bg: 'rgba(220, 38, 38, 0.14)' }
  }
}

export function DoctorDailyQueueView({
  currentUser,
  initialCompanyId,
  onOpenPatientConsultation,
  onNavigate,
}: Props) {
  const { db, updateAppointmentStatus } = useApp()
  const todayIso = new Date().toISOString().slice(0, 10)
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'PENDIENTE' | 'EN_ATENCION' | 'ATENDIDO' | 'CANCELADA'
  >('ALL')

  const allowedCompanies = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [currentUser, db.companies],
  )
  const allowedCompanyIdSet = useMemo(
    () => new Set(allowedCompanies.map(c => c.id)),
    [allowedCompanies],
  )

  const monthPrefix = selectedDate.slice(0, 7)

  const monthStats = useMemo(() => {
    const all = (db.appointments ?? []).filter(
      a =>
        allowedCompanyIdSet.has(a.companyId) &&
        (!initialCompanyId || allowedCompanies.length <= 1 || a.companyId === initialCompanyId) &&
        a.date.startsWith(monthPrefix),
    )
    return {
      inProgress: all.filter(a => a.status === 'EN_ATENCION').length,
      completed: all.filter(a => a.status === 'ATENDIDO').length,
      pending: all.filter(a => a.status === 'PENDIENTE').length,
      cancelled: all.filter(a => a.status === 'CANCELADA').length,
    }
  }, [db.appointments, allowedCompanyIdSet, initialCompanyId, allowedCompanies.length, monthPrefix])

  const dayAppointments = useMemo(() => {
    return (db.appointments ?? [])
      .filter(a => allowedCompanyIdSet.has(a.companyId))
      .filter(a => a.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time))
  }, [db.appointments, allowedCompanyIdSet, selectedDate])

  const filteredDayAppointments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return dayAppointments
      .filter(a => (statusFilter === 'ALL' ? true : a.status === statusFilter))
      .filter(a => {
        if (!q) return true
        const col = db.collaborators.find(c => c.id === a.collaboratorId)
        const comp = db.companies.find(c => c.id === a.companyId)
        return (
          `${col?.nombres ?? ''} ${col?.apellidos ?? ''}`.toLowerCase().includes(q) ||
          (col?.cedula ?? '').includes(q) ||
          `hc${col?.cedula ?? ''}`.includes(q) ||
          a.motivoMolestia.toLowerCase().includes(q) ||
          getCompanyDisplayName(comp).toLowerCase().includes(q)
        )
      })
  }, [dayAppointments, statusFilter, search, db.collaborators, db.companies])

  const daySummary = useMemo(
    () => ({
      total: dayAppointments.length,
      pending: dayAppointments.filter(a => a.status === 'PENDIENTE').length,
      inProgress: dayAppointments.filter(a => a.status === 'EN_ATENCION').length,
      completed: dayAppointments.filter(a => a.status === 'ATENDIDO').length,
      cancelled: dayAppointments.filter(a => a.status === 'CANCELADA').length,
    }),
    [dayAppointments],
  )

  function handleAttendAppointment(appt: MedicalAppointment) {
    if (appt.status === 'PENDIENTE') {
      updateAppointmentStatus(appt.id, 'EN_ATENCION')
    }
    onOpenPatientConsultation({
      collaboratorId: appt.collaboratorId,
      appointmentId: appt.id,
    })
  }

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            Panel de Atenciones
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            {currentUser.name}
            {currentUser.specialty ? ` · ${currentUser.specialty}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('clinical')}
                className="px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--muted)]"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                Pacientes / Historial
              </button>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                Gestionar turnos
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 Clean Monthly KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Atenciones en progreso', value: monthStats.inProgress, accent: '#1d4ed8' },
          { label: 'Atenciones completadas', value: monthStats.completed, accent: '#15803d' },
          { label: 'Atenciones pendientes', value: monthStats.pending, accent: '#b45309' },
          { label: 'Atenciones anuladas', value: monthStats.cancelled, accent: '#b91c1c' },
        ].map(card => (
          <div
            key={card.label}
            className="rounded-xl border p-4 flex items-center justify-between"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                {card.label}
              </p>
              <p className="text-2xl font-bold mt-1" style={{ color: card.accent }}>
                {card.value}
              </p>
            </div>
            <span
              className="w-2.5 h-10 rounded-full opacity-25"
              style={{ background: card.accent }}
            />
          </div>
        ))}
      </div>

      {/* Daily Queue Card */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        {/* Queue Header with Date Nav */}
        <div
          className="px-5 py-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold">
              Lista de turnos del día: {formatDisplayDate(selectedDate)}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDate(d => addDays(d, -1))}
                className="px-2.5 py-1 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--muted)]"
                style={{ borderColor: 'var(--border)' }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayIso)}
                className="px-3 py-1 rounded-md text-xs font-medium text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(d => addDays(d, 1))}
                className="px-2.5 py-1 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--muted)]"
                style={{ borderColor: 'var(--border)' }}
              >
                Siguiente
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={e => e.target.value && setSelectedDate(e.target.value)}
                className="ml-1 px-2 py-1 rounded-md border text-xs"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar paciente, cédula o HC..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            />
          </div>
        </div>

        {/* Summary Filter Strip */}
        <div
          className="px-5 py-2.5 border-b flex flex-wrap items-center gap-2 text-xs"
          style={{ borderColor: 'var(--border)', background: 'var(--muted)' }}
        >
          {[
            { id: 'ALL' as const, label: `Total Pacientes: ${daySummary.total}` },
            { id: 'PENDIENTE' as const, label: `Citas Pendientes: ${daySummary.pending}` },
            { id: 'EN_ATENCION' as const, label: `Citas En Curso: ${daySummary.inProgress}` },
            { id: 'ATENDIDO' as const, label: `Citas Completadas: ${daySummary.completed}` },
            { id: 'CANCELADA' as const, label: `Citas Anuladas: ${daySummary.cancelled}` },
          ].map(pill => {
            const active = statusFilter === pill.id
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--primary)' : 'var(--card)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                  color: active ? '#fff' : 'var(--foreground)',
                }}
              >
                {pill.label}
              </button>
            )
          })}
        </div>

        {/* Queue Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted-foreground)',
                }}
              >
                <th className="py-3 px-4">Turno / Hora</th>
                <th className="py-3 px-3">Historia Clínica</th>
                <th className="py-3 px-3">Paciente</th>
                <th className="py-3 px-3">Empresa</th>
                <th className="py-3 px-3">Servicio / Motivo</th>
                <th className="py-3 px-3">Tipo</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filteredDayAppointments.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-xs"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    No hay turnos registrados para el {formatDisplayDate(selectedDate)}.
                  </td>
                </tr>
              ) : (
                filteredDayAppointments.map((appt, index) => {
                  const col = db.collaborators.find(c => c.id === appt.collaboratorId)
                  const comp = db.companies.find(c => c.id === appt.companyId)
                  const badge = mapStatusBadge(appt.status)
                  const serviceLabel = appt.category
                    ? APPOINTMENT_CATEGORY_LABELS[appt.category]
                    : appt.motivoMolestia

                  return (
                    <tr
                      key={appt.id}
                      className="border-b transition-colors hover:bg-[var(--muted)]/40"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">
                        <span className="inline-block w-6 text-[var(--muted-foreground)]">
                          #{index + 1}
                        </span>
                        {appt.time}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] font-semibold">
                        HC{col?.cedula ?? '---'}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold">
                          {col ? `${col.apellidos} ${col.nombres}` : 'Paciente'}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          CI {col?.cedula ?? '---'} · {col?.puestoTrabajo ?? ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[11px]">
                        {getCompanyDisplayName(comp) || 'Particular'}
                      </td>
                      <td className="py-3 px-3 max-w-[260px]">
                        <p className="font-medium truncate">{serviceLabel}</p>
                        {appt.motivoMolestia && appt.motivoMolestia !== serviceLabel && (
                          <p
                            className="text-[11px] truncate"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            {appt.motivoMolestia}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="px-2 py-0.5 rounded text-[10.5px] font-medium border"
                          style={{
                            borderColor:
                              appt.prioridad === 'PRIORITARIO'
                                ? 'rgba(220, 38, 38, 0.35)'
                                : 'var(--border)',
                            color:
                              appt.prioridad === 'PRIORITARIO'
                                ? '#b91c1c'
                                : 'var(--muted-foreground)',
                          }}
                        >
                          {appt.prioridad === 'PRIORITARIO' ? 'Prioritario' : 'Normal'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold"
                          style={{ background: badge.bg, color: badge.color }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {appt.status !== 'CANCELADA' && (
                          <button
                            type="button"
                            onClick={() => handleAttendAppointment(appt)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                            style={{
                              background:
                                appt.status === 'ATENDIDO' ? '#475569' : 'var(--primary)',
                            }}
                            title="Abrir consulta del paciente"
                          >
                            {appt.status === 'ATENDIDO' ? (
                              <>
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                Ver ficha
                              </>
                            ) : (
                              <>
                                <Stethoscope className="w-3.5 h-3.5" />
                                Atender
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
