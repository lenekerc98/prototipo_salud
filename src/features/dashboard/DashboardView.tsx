import { useMemo, useState } from 'react'
import { ArrowRight, Printer } from 'lucide-react'
import {
  APTITUDE_META,
  EVALUATION_TYPE_META,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
  getRoleMeta,
  isCompanyScopedRole,
  isMedicalRole,
} from '@/domain/catalogs'
import type { AptitudeCertificate, UserAccount } from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { useApp } from '@/app/providers/AppContext'

interface Props {
  currentUser: UserAccount
  onNavigate: (view: string) => void
  onOpenPatientConsultation?: (payload: {
    collaboratorId: string
    appointmentId?: string
  }) => void
}

export function DashboardView({ currentUser, onNavigate, onOpenPatientConsultation }: Props) {
  const { db, rolesCatalog } = useApp()
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)

  const isCompanyScoped = isCompanyScopedRole(currentUser.role)
  const isDoctor = currentUser.role === 'superadmin' || isMedicalRole(currentUser.role)

  const companies = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [currentUser, db.companies],
  )
  const allowedIdSet = useMemo(() => new Set(companies.map(c => c.id)), [companies])

  const collaborators = useMemo(
    () => db.collaborators.filter(c => allowedIdSet.has(c.companyId)),
    [db.collaborators, allowedIdSet],
  )
  const orders = useMemo(
    () => db.examOrders.filter(o => allowedIdSet.has(o.companyId)),
    [db.examOrders, allowedIdSet],
  )
  const certificates = useMemo(
    () => db.certificates.filter(c => allowedIdSet.has(c.companyId)),
    [db.certificates, allowedIdSet],
  )

  const todayIso = new Date().toISOString().slice(0, 10)
  const todayAppointments = useMemo(
    () =>
      (db.appointments ?? [])
        .filter(
          a =>
            allowedIdSet.has(a.companyId) &&
            a.date === todayIso &&
            a.status !== 'CANCELADA',
        )
        .sort((a, b) => a.time.localeCompare(b.time)),
    [db.appointments, allowedIdSet, todayIso],
  )

  const upcomingAppointmentsCount = useMemo(
    () =>
      (db.appointments ?? []).filter(
        a =>
          allowedIdSet.has(a.companyId) &&
          (a.status === 'PENDIENTE' || a.status === 'EN_ATENCION'),
      ).length,
    [db.appointments, allowedIdSet],
  )

  const inLabCount = orders.filter(
    o => o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO',
  ).length
  const readyOrders = orders.filter(o => o.status === 'LISTO_PARA_MEDICO')

  const certifiedColIds = new Set(certificates.map(c => c.collaboratorId))
  const compliancePct =
    collaborators.length > 0
      ? Math.round((certifiedColIds.size / collaborators.length) * 100)
      : 0

  const roleMeta = getRoleMeta(currentUser.role, rolesCatalog)
  const scopeLabel =
    currentUser.role === 'medico_multiempresa'
      ? `${companies.length} empresas asignadas`
      : isCompanyScoped
        ? getCompanyDisplayName(companies[0]) || currentUser.companyName || ''
        : `${companies.length} empresas en convenio`

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            {currentUser.name}
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            {roleMeta.label}
            {scopeLabel ? ` · ${scopeLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa') && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('payroll')}
                className="px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--muted)]"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                Nómina
              </button>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Reservar cita
              </button>
            </>
          )}
          {isDoctor && currentUser.role !== 'superadmin' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('clinical')}
                className="px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--muted)]"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                Historial clínico
              </button>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Agenda médica
              </button>
            </>
          )}
          {currentUser.role === 'laboratorio' && (
            <button
              type="button"
              onClick={() => onNavigate('lab')}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-white cursor-pointer"
              style={{ background: 'var(--primary)' }}
            >
              Registrar resultados ({inLabCount})
            </button>
          )}
        </div>
      </div>

      {/* Sober Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            label:
              currentUser.role === 'medico_multiempresa' || !isCompanyScoped
                ? 'Empresas / Nómina'
                : 'Colaboradores',
            value:
              currentUser.role === 'medico_multiempresa' || !isCompanyScoped
                ? `${companies.length} / ${collaborators.length}`
                : String(collaborators.length),
            sub: `${collaborators.filter(c => c.estadoLaboral !== 'RETIRADO').length} activos`,
            target: 'payroll',
          },
          {
            label: 'Citas programadas',
            value: String(upcomingAppointmentsCount),
            sub: `${todayAppointments.length} para hoy`,
            target: 'appointments',
          },
          {
            label: 'Exámenes por revisar',
            value: String(readyOrders.length),
            sub: `${inLabCount} en laboratorio`,
            target: isDoctor ? 'clinical' : 'lab',
          },
          {
            label: 'Certificados emitidos',
            value: String(certificates.length),
            sub: `${compliancePct}% de cobertura`,
            target: 'certificates',
          },
        ].map(kpi => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.target)}
            className="rounded-xl border p-4 text-left space-y-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)]/40"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <p className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
              {kpi.label}
            </p>
            <p className="mono text-2xl font-semibold">{kpi.value}</p>
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              {kpi.sub}
            </p>
          </button>
        ))}
      </div>

      {/* Main Workspace Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Today's Agenda (Doctors) or Scheduled Appointments (HR/Others) */}
        <div
          className="lg:col-span-7 rounded-xl border overflow-hidden flex flex-col"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div
            className="px-5 py-3.5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border)' }}
          >
            <div>
              <h2 className="text-sm font-semibold">Agenda de hoy</h2>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                {todayIso} · {todayAppointments.length} paciente(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="text-xs font-medium flex items-center gap-1 cursor-pointer hover:underline"
              style={{ color: 'var(--primary)' }}
            >
              <span>Ver agenda</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y flex-1" style={{ borderColor: 'var(--border)' }}>
            {todayAppointments.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                No hay citas programadas para el día de hoy.
              </div>
            ) : (
              todayAppointments.map(appt => {
                const col = db.collaborators.find(c => c.id === appt.collaboratorId)
                const comp = db.companies.find(c => c.id === appt.companyId)
                return (
                  <div
                    key={appt.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="mono font-semibold text-sm w-12 shrink-0">{appt.time}</span>
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">
                          {col ? `${col.nombres} ${col.apellidos}` : appt.folio}
                        </p>
                        <p className="truncate" style={{ color: 'var(--muted-foreground)' }}>
                          {appt.motivoMolestia}
                          {!isCompanyScoped || companies.length > 1
                            ? ` · ${getCompanyDisplayName(comp)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline-flex items-center gap-1.5" style={{ color: 'var(--muted-foreground)' }}>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            appt.status === 'ATENDIDO' ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                        />
                        <span>{appt.status === 'ATENDIDO' ? 'Atendida' : 'Programada'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isDoctor && onOpenPatientConsultation) {
                            onOpenPatientConsultation({
                              collaboratorId: appt.collaboratorId,
                              appointmentId: appt.id,
                            })
                          } else {
                            onNavigate('appointments')
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        {isDoctor && appt.status !== 'ATENDIDO' ? 'Atender' : 'Abrir'}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Right: Recent Certificates */}
        <div
          className="lg:col-span-5 rounded-xl border overflow-hidden flex flex-col"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div
            className="px-5 py-3.5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border)' }}
          >
            <h2 className="text-sm font-semibold">Certificados recientes</h2>
            <button
              type="button"
              onClick={() => onNavigate('certificates')}
              className="text-xs font-medium flex items-center gap-1 cursor-pointer hover:underline"
              style={{ color: 'var(--primary)' }}
            >
              <span>Ver todos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y flex-1" style={{ borderColor: 'var(--border)' }}>
            {certificates.slice(0, 5).map(cert => {
              const apt = APTITUDE_META[cert.aptitud]
              return (
                <div
                  key={cert.id}
                  className="px-5 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{cert.collaboratorFullName}</p>
                    <p className="text-[11px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                      {EVALUATION_TYPE_META[cert.evaluationType].short} · {cert.issueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--muted-foreground)' }}>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          cert.aptitud === 'APTO'
                            ? 'bg-emerald-500'
                            : cert.aptitud === 'NO_APTO'
                              ? 'bg-red-500'
                              : 'bg-amber-500'
                        }`}
                      />
                      <span>{apt.short}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCert(cert)}
                      className="p-1.5 rounded-lg border cursor-pointer hover:bg-[var(--muted)]"
                      style={{ borderColor: 'var(--border)' }}
                      title="Descargar PDF"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
            {certificates.length === 0 && (
              <p
                className="text-xs py-8 text-center"
                style={{ color: 'var(--muted-foreground)' }}
              >
                Sin certificados emitidos aún.
              </p>
            )}
          </div>
        </div>
      </div>

      {selectedCert && (
        <CertificateModal certificate={selectedCert} onClose={() => setSelectedCert(null)} />
      )}
    </div>
  )
}
