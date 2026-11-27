import { useState } from 'react'
import {
  ArrowRight,
  Building2,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  Printer,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react'
import { APTITUDE_META, EVALUATION_TYPE_META, ROLE_META } from '@/domain/catalogs'
import type { AptitudeCertificate, UserAccount } from '@/domain/types'
import { CertificateModal } from '@/features/certificates/CertificateModal'
import { useApp } from '@/store/AppContext'

interface Props {
  currentUser: UserAccount
  onNavigate: (view: string) => void
}

export function DashboardView({ currentUser, onNavigate }: Props) {
  const { db } = useApp()
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)

  const isCompanyScoped = currentUser.role === 'admin_empresa'
  const scopedIds = isCompanyScoped ? currentUser.companyIds : null

  const companies = scopedIds
    ? db.companies.filter(c => scopedIds.includes(c.id))
    : db.companies
  const collaborators = scopedIds
    ? db.collaborators.filter(c => scopedIds.includes(c.companyId))
    : db.collaborators
  const orders = scopedIds
    ? db.examOrders.filter(o => scopedIds.includes(o.companyId))
    : db.examOrders
  const certificates = scopedIds
    ? db.certificates.filter(c => scopedIds.includes(c.companyId))
    : db.certificates
  const evaluations = scopedIds
    ? db.evaluations.filter(e => scopedIds.includes(e.companyId))
    : db.evaluations

  const inLabCount = orders.filter(
    o => o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO',
  ).length
  const readyForDoctorCount = orders.filter(o => o.status === 'LISTO_PARA_MEDICO').length

  const certifiedColIds = new Set(certificates.map(c => c.collaboratorId))
  const compliancePct =
    collaborators.length > 0
      ? Math.round((certifiedColIds.size / collaborators.length) * 100)
      : 0

  const aptCounts = {
    APTO: certificates.filter(c => c.aptitud === 'APTO').length,
    APTO_OBSERVACION: certificates.filter(c => c.aptitud === 'APTO_OBSERVACION').length,
    APTO_LIMITACIONES: certificates.filter(c => c.aptitud === 'APTO_LIMITACIONES').length,
    NO_APTO: certificates.filter(c => c.aptitud === 'NO_APTO').length,
  }

  const evalTypeCounts = {
    INGRESO: evaluations.filter(e => e.evaluationType === 'INGRESO').length,
    PERIODICO: evaluations.filter(e => e.evaluationType === 'PERIODICO').length,
    REINTEGRO: evaluations.filter(e => e.evaluationType === 'REINTEGRO').length,
    RETIRO: evaluations.filter(e => e.evaluationType === 'RETIRO').length,
  }

  const roleMeta = ROLE_META[currentUser.role]

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div
        className="rounded-2xl p-6 text-white shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ background: 'linear-gradient(135deg, #00529b 0%, #0077b6 55%, #00a3a6 100%)' }}
      >
        <div>
          <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25">
            {roleMeta.label}
            {currentUser.companyName ? ` · ${currentUser.companyName}` : ''}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-2">
            Bienvenido, {currentUser.name}
          </h1>
          <p className="text-xs sm:text-sm text-sky-100 mt-1 max-w-2xl">
            {isCompanyScoped
              ? `Gestiona la nómina de ${currentUser.companyName}, asigna exámenes ocupacionales y descarga los Certificados de Aptitud MSP.`
              : 'Control integral de empresas convenio, nóminas, laboratorio ocupacional, fichas FEMO (Acuerdo MSP 00025-2025) y certificados automáticos.'}
          </p>
        </div>

        {/* Quick Actions by Role */}
        <div className="flex flex-wrap gap-2 shrink-0">
          {(currentUser.role === 'superadmin' || currentUser.role === 'admin_empresa') && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('payroll')}
                className="px-3.5 py-2 rounded-xl bg-white text-[#00529b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs hover:bg-sky-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Subir Nómina
              </button>
              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Exámenes Empresa
              </button>
            </>
          )}
          {(currentUser.role === 'superadmin' || currentUser.role === 'medico') && (
            <button
              type="button"
              onClick={() => onNavigate('clinical')}
              className="px-3.5 py-2 rounded-xl bg-white text-[#00529b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs hover:bg-sky-50"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Cola Médica FEMO ({readyForDoctorCount})
            </button>
          )}
          {currentUser.role === 'laboratorio' && (
            <button
              type="button"
              onClick={() => onNavigate('lab')}
              className="px-3.5 py-2 rounded-xl bg-white text-[#00529b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs hover:bg-sky-50"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Cargar Resultados Lab ({inLabCount})
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: isCompanyScoped ? 'Colaboradores en Nómina' : 'Empresas / Colaboradores',
            value: isCompanyScoped
              ? String(collaborators.length)
              : `${companies.length} / ${collaborators.length}`,
            sub: `${collaborators.filter(c => c.estadoLaboral === 'EN_INGRESO').length} en proceso de ingreso`,
            icon: isCompanyScoped ? Users : Building2,
            color: 'var(--primary)',
          },
          {
            label: 'En Laboratorio / Pend.',
            value: String(inLabCount),
            sub: 'Órdenes esperando resultados',
            icon: FlaskConical,
            color: '#7c3aed',
          },
          {
            label: 'Listos para Médico',
            value: String(readyForDoctorCount),
            sub: 'Exámenes completos → FEMO',
            icon: Stethoscope,
            color: 'var(--accent)',
          },
          {
            label: 'Certificados MSP',
            value: `${certificates.length}`,
            sub: `${compliancePct}% cobertura de nómina`,
            icon: FileCheck2,
            color: '#059669',
          },
        ].map(kpi => (
          <div
            key={kpi.label}
            className="rounded-2xl border p-4 sm:p-5 space-y-2"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--muted-foreground)' }}
              >
                {kpi.label}
              </span>
              <kpi.icon className="w-4 h-4 shrink-0" style={{ color: kpi.color }} />
            </div>
            <p className="mono text-2xl sm:text-3xl font-extrabold" style={{ color: kpi.color }}>
              {kpi.value}
            </p>
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              {kpi.sub}
            </p>
          </div>
        ))}
      </div>

      {/* Middle Analytics & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Aptitude Breakdown */}
        <div
          className="lg:col-span-7 rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base">
                Distribución de Aptitud Médica MSP
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Consolidado de certificados emitidos bajo Acuerdo Ministerial 00025-2025
              </p>
            </div>
            <ShieldCheck className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['APTO', 'APTO_OBSERVACION', 'APTO_LIMITACIONES', 'NO_APTO'] as const).map(key => {
              const meta = APTITUDE_META[key]
              const count = aptCounts[key]
              const pct = certificates.length > 0 ? Math.round((count / certificates.length) * 100) : 0
              return (
                <div
                  key={key}
                  className="rounded-xl border p-3 space-y-1"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <span className={`inline-block text-[9px] font-extrabold px-2 py-0.5 rounded-full ${meta.badgeClass}`}>
                    {meta.short}
                  </span>
                  <p className="mono text-2xl font-extrabold">{count}</p>
                  <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                    {pct}% del total
                  </p>
                </div>
              )
            })}
          </div>

          {/* Moments Breakdown */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted-foreground)' }}>
              Fichas FEMO por Etapa Laboral
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['INGRESO', 'PERIODICO', 'REINTEGRO', 'RETIRO'] as const).map(t => (
                <div
                  key={t}
                  className="rounded-lg border px-3 py-2 flex items-center justify-between text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <span className="font-semibold">{EVALUATION_TYPE_META[t].short}</span>
                  <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                    {evalTypeCounts[t]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Certificates Ready to Print */}
        <div
          className="lg:col-span-5 rounded-2xl border p-5 space-y-3"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base">Certificados Recientes</h2>
            <button
              type="button"
              onClick={() => onNavigate('certificates')}
              className="text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{ color: 'var(--primary)' }}
            >
              Ver todos <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {certificates.slice(0, 4).map(cert => {
              const apt = APTITUDE_META[cert.aptitud]
              return (
                <div
                  key={cert.id}
                  className="rounded-xl border p-3 flex items-center justify-between gap-2 text-xs"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{cert.collaboratorFullName}</p>
                    <p className="text-[10px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                      {cert.folio} · {EVALUATION_TYPE_META[cert.evaluationType].short} ·{' '}
                      {cert.issueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${apt.badgeClass}`}>
                      {apt.short}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCert(cert)}
                      className="p-1.5 rounded-lg border hover:border-[#00529b] cursor-pointer"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                      title="Imprimir certificado"
                    >
                      <Printer className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                    </button>
                  </div>
                </div>
              )
            })}
            {certificates.length === 0 && (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--muted-foreground)' }}>
                Aún no hay certificados emitidos.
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
