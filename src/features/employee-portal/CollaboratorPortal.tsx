import { useState } from 'react'
import {
  Calendar,
  CalendarClock,
  ClipboardList,
  FileCheck2,
  LogOut,
  Moon,
  Pill,
  Plus,
  Printer,
  ShieldCheck,
  Sun,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { BrandLogo } from '@/shared/components/BrandMark'
import { APTITUDE_META, EVALUATION_TYPE_META, getCompanyDisplayName } from '@/domain/catalogs'
import type { AptitudeCertificate, ExternalConsultationRecord } from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { PrescriptionModal } from '@/features/medical-records/components/PrescriptionModal'
import { useApp } from '@/app/providers/AppContext'

export function CollaboratorPortal({ collaboratorId }: { collaboratorId: string }) {
  const { db, theme, toggleTheme, logout, addAppointment } = useApp()
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)
  const [selectedRx, setSelectedRx] = useState<ExternalConsultationRecord | null>(null)
  const [showRequestForm, setShowRequestForm] = useState(false)
  const [reqDate, setReqDate] = useState(new Date().toISOString().slice(0, 10))
  const [reqTime, setReqTime] = useState('09:30')
  const [reqPriority, setReqPriority] = useState<'NORMAL' | 'PRIORITARIO'>('NORMAL')
  const [reqMotivo, setReqMotivo] = useState('')
  const [reqDetalle, setReqDetalle] = useState('')

  const collaborator = db.collaborators.find(c => c.id === collaboratorId)
  if (!collaborator) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="rounded-2xl border p-6 text-center space-y-3 max-w-sm">
          <p className="font-bold">Colaborador no encontrado</p>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 rounded-lg bg-[#00529b] text-white text-xs font-bold cursor-pointer"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    )
  }

  const company = db.companies.find(c => c.id === collaborator.companyId)
  const orders = db.examOrders.filter(o => o.collaboratorId === collaborator.id)
  const certs = db.certificates.filter(c => c.collaboratorId === collaborator.id)
  const consultations = (db.externalConsultations ?? []).filter(
    c => c.collaboratorId === collaborator.id,
  )
  const myAppointments = (db.appointments ?? []).filter(a => a.collaboratorId === collaborator.id)

  function handleRequestAppointment(e: React.FormEvent) {
    e.preventDefault()
    if (!collaborator || !reqMotivo.trim()) return
    addAppointment({
      companyId: collaborator.companyId,
      collaboratorId: collaborator.id,
      date: reqDate,
      time: reqTime,
      branch: company?.sucursalVeris ?? 'Central Guayaquil · Kennedy Norte',
      motivoMolestia: reqMotivo.trim(),
      sintomasDetalle: reqDetalle.trim() || undefined,
      prioridad: reqPriority,
      requestedBy: 'COLABORADOR',
    })
    setReqMotivo('')
    setReqDetalle('')
    setShowRequestForm(false)
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--background)', color: 'var(--foreground)' }}
    >
      <header
        className="px-4 sm:px-8 py-3.5 border-b flex items-center justify-between gap-3 sticky top-0 z-20"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <BrandLogo compact />
        <div className="flex items-center gap-2">
          <span
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            Portal del Colaborador
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={logout}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-red-500/10 hover:text-red-600"
            style={{ borderColor: 'var(--border)' }}
          >
            <LogOut className="w-3.5 h-3.5" />
            Salir
          </button>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Welcome Banner */}
        <div
          className="rounded-2xl p-6 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
        >
          <div>
            <p className="text-xs uppercase tracking-wider text-sky-100 font-semibold">
              {getCompanyDisplayName(company)} · {collaborator.area}
            </p>
            <h1 className="font-display text-2xl font-extrabold mt-1">
              Hola, {collaborator.nombres} {collaborator.apellidos}
            </h1>
            <p className="text-xs text-sky-100 mt-1">
              <span className="mono font-bold">HC N.° {collaborator.cedula}</span> · Cargo:{' '}
              {collaborator.puestoTrabajo} · Tipo de sangre: {collaborator.tipoSangre}
            </p>
          </div>
          <div className="bg-white/15 backdrop-blur-xs rounded-xl px-4 py-3 text-xs border border-white/20">
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-4 h-4" />
              Datos protegidos (LOPDP)
            </div>
            <p className="text-[11px] text-sky-100 mt-0.5">
              Solo tú y tu médico ocupacional tienen acceso a tu historial clínico.
            </p>
          </div>
        </div>

        {/* Request Medical Appointment for Discomfort */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <h2 className="font-display text-lg font-bold">
                Agendar Atención Médica por Molestia ({myAppointments.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowRequestForm(v => !v)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              {showRequestForm ? 'Cerrar formulario' : 'Solicitar Cita por Molestia'}
            </button>
          </div>

          {showRequestForm && (
            <form
              onSubmit={handleRequestAppointment}
              className="rounded-xl border p-4 space-y-3 text-xs"
              style={{ background: 'var(--card)', borderColor: 'var(--primary)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Fecha deseada *</label>
                  <input
                    required
                    type="date"
                    value={reqDate}
                    onChange={e => setReqDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Hora preferida *</label>
                  <input
                    required
                    type="time"
                    value={reqTime}
                    onChange={e => setReqTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border mono"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Nivel de molestia</label>
                  <select
                    value={reqPriority}
                    onChange={e => setReqPriority(e.target.value as 'NORMAL' | 'PRIORITARIO')}
                    className="w-full px-2.5 py-2 rounded-lg border font-bold"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="PRIORITARIO">Prioritario (molestia aguda)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">¿Qué molestia o síntoma presentas? *</label>
                <input
                  required
                  value={reqMotivo}
                  onChange={e => setReqMotivo(e.target.value)}
                  placeholder="Ej. Dolor lumbar, cefalea, malestar general..."
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Detalles adicionales (opcional)</label>
                <input
                  value={reqDetalle}
                  onChange={e => setReqDetalle(e.target.value)}
                  placeholder="Desde cuándo inició, intensidad..."
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  Enviar Solicitud al Médico Ocupacional
                </button>
              </div>
            </form>
          )}

          {myAppointments.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {myAppointments.map(appt => (
                <div
                  key={appt.id}
                  className="rounded-xl border p-3.5 text-xs flex items-start justify-between gap-2"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div>
                    <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                      {appt.folio}
                    </span>{' '}
                    · <span className="mono">{appt.date} {appt.time}</span>
                    <p className="font-bold mt-0.5">{appt.motivoMolestia}</p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${appt.status === 'ATENDIDO' ? 'badge-apto' : 'badge-pendiente'
                      }`}
                  >
                    {appt.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Certificates Section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <h2 className="font-display text-lg font-bold">
              Mis Certificados Médicos (Aptitud, Descanso y Atención)
            </h2>
          </div>

          {certs.length === 0 ? (
            <div
              className="rounded-xl border p-6 text-center text-sm"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
            >
              Aún no tienes certificados emitidos. Cuando el médico finalice tu evaluación o consulta
              aparecerán aquí automáticamente.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {certs.map(cert => {
                const apt = APTITUDE_META[cert.aptitud]
                const evalMeta = EVALUATION_TYPE_META[cert.evaluationType]
                const isDescanso = cert.certificateKind === 'DESCANSO_MEDICO'
                const isAtencion = cert.certificateKind === 'ATENCION'
                return (
                  <div
                    key={cert.id}
                    className="rounded-xl border p-4 space-y-3"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="mono text-[11px] font-bold" style={{ color: 'var(--primary)' }}>
                          {cert.folio}
                        </span>
                        <p className="text-sm font-bold mt-0.5">
                          {isDescanso
                            ? `Certificado de Descanso Médico (${cert.diasReposo ?? 1} día(s))`
                            : isAtencion
                              ? 'Certificado Médico de Atención'
                              : evalMeta.label}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                          Emitido: {cert.issueDate} ·{' '}
                          {isDescanso
                            ? `Reposo: ${cert.reposoDesde ?? cert.issueDate} al ${cert.reposoHasta ?? cert.validUntil}`
                            : `Vigente hasta: ${cert.validUntil}`}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${isDescanso
                            ? 'badge-observacion'
                            : isAtencion
                              ? 'badge-proceso'
                              : apt.badgeClass
                          }`}
                      >
                        {isDescanso ? 'DESCANSO' : isAtencion ? 'ATENCIÓN' : apt.label}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>
                      {cert.recomendacionesEmpresa}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedCert(cert)}
                      className="w-full py-2 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{ background: 'var(--primary)' }}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Ver / Descargar PDF Firmado (.p12)
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Prescriptions Section */}
        {consultations.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Pill className="w-5 h-5 text-teal-600" />
              <h2 className="font-display text-lg font-bold">
                Mis Recetas Médicas Electrónicas (.p12)
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {consultations.map(cons => (
                <div
                  key={cons.id}
                  className="rounded-xl border p-4 space-y-2 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono font-bold text-teal-600">
                      {cons.prescriptionFolio || `RX-${cons.folio}`}
                    </span>
                    <span className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      {cons.date}
                    </span>
                  </div>
                  <p className="font-bold">{cons.especialidad}</p>
                  <p className="line-clamp-2" style={{ color: 'var(--muted-foreground)' }}>
                    {cons.tratamientoReceta}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedRx(cons)}
                    className="w-full py-2 rounded-lg text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pill className="w-3.5 h-3.5" />
                    Abrir / Descargar Receta Firmada (.p12)
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Exam Orders & Preparation */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h2 className="font-display text-lg font-bold">Mis Órdenes de Exámenes y Preparación</h2>
          </div>

          {orders.length === 0 ? (
            <div
              className="rounded-xl border p-6 text-center text-sm"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
            >
              No tienes órdenes de exámenes programadas actualmente.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map(order => (
                <div
                  key={order.id}
                  className="rounded-xl border p-4 sm:p-5 space-y-3"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                          {order.folio}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${EVALUATION_TYPE_META[order.evaluationType].badgeClass
                            }`}
                        >
                          {EVALUATION_TYPE_META[order.evaluationType].short}
                        </span>
                      </div>
                      <p className="text-sm font-bold mt-1">{order.packageName}</p>
                      <p className="text-xs flex items-center gap-1.5 mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                        <Calendar className="w-3.5 h-3.5" />
                        Fecha: {order.scheduledDate} · {order.branch}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-3 py-1 rounded-full ${order.status === 'EVALUADO_CON_CERTIFICADO'
                          ? 'badge-apto'
                          : order.status === 'LISTO_PARA_MEDICO'
                            ? 'badge-proceso'
                            : 'badge-pendiente'
                        }`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    {order.items.map(item => {
                      const catalogItem = db.examCatalog.find(e => e.id === item.examId)
                      return (
                        <div
                          key={item.examId}
                          className="rounded-lg border p-2.5 flex items-start gap-2.5 text-xs"
                          style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                        >
                          {item.status === 'COMPLETADO' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <Clock className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{item.examName}</p>
                            {item.status === 'COMPLETADO' ? (
                              <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                                Completado · {item.resultValue || 'Validado'}
                              </p>
                            ) : (
                              <p
                                className="text-[11px] mt-0.5 flex items-start gap-1"
                                style={{ color: 'var(--muted-foreground)' }}
                              >
                                {catalogItem?.fastingRequired && (
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                )}
                                <span>{catalogItem?.preparation ?? 'Acudir con cédula original.'}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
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
