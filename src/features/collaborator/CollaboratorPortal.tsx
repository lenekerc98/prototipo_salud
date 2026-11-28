import { useState } from 'react'
import {
  Calendar,
  ClipboardList,
  FileCheck2,
  LogOut,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { BrandLogo } from '@/components/BrandMark'
import { APTITUDE_META, EVALUATION_TYPE_META, getCompanyDisplayName } from '@/domain/catalogs'
import type { AptitudeCertificate } from '@/domain/types'
import { CertificateModal } from '@/features/certificates/CertificateModal'
import { useApp } from '@/store/AppContext'

export function CollaboratorPortal({ collaboratorId }: { collaboratorId: string }) {
  const { db, theme, toggleTheme, logout } = useApp()
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)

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
              CI <span className="mono font-bold">{collaborator.cedula}</span> · Puesto:{' '}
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

        {/* Certificates Section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <h2 className="font-display text-lg font-bold">Mis Certificados de Aptitud MSP</h2>
          </div>

          {certs.length === 0 ? (
            <div
              className="rounded-xl border p-6 text-center text-sm"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
            >
              Aún no tienes certificados de aptitud emitidos. Cuando el médico finalice tu ficha FEMO
              aparecerá aquí automáticamente.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {certs.map(cert => {
                const apt = APTITUDE_META[cert.aptitud]
                const evalMeta = EVALUATION_TYPE_META[cert.evaluationType]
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
                        <p className="text-sm font-bold mt-0.5">{evalMeta.label}</p>
                        <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                          Emitido: {cert.issueDate} · Vigente hasta: {cert.validUntil}
                        </p>
                      </div>
                      <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${apt.badgeClass}`}>
                        {apt.label}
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
                      Ver / Imprimir Certificado Oficial
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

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
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            EVALUATION_TYPE_META[order.evaluationType].badgeClass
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
                      className={`text-[11px] font-bold px-3 py-1 rounded-full ${
                        order.status === 'EVALUADO_CON_CERTIFICADO'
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
    </div>
  )
}
