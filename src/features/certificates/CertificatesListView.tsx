import { useMemo, useState } from 'react'
import { Download, FileCheck2, Printer, Search, ShieldCheck } from 'lucide-react'
import { APTITUDE_META, EVALUATION_TYPE_META, getCompanyDisplayName } from '@/domain/catalogs'
import type { AptitudeCertificate, UserAccount } from '@/domain/types'
import { CertificateModal } from '@/features/certificates/CertificateModal'
import { useApp } from '@/store/AppContext'

export function CertificatesListView({ currentUser }: { currentUser: UserAccount }) {
  const { db } = useApp()
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState(
    currentUser.role === 'admin_empresa' ? currentUser.companyIds[0] ?? 'ALL' : 'ALL',
  )
  const [aptitudeFilter, setAptitudeFilter] = useState('ALL')
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)

  const allowedCompanies = db.companies.filter(c =>
    currentUser.role === 'admin_empresa' ? currentUser.companyIds.includes(c.id) : true,
  )

  const certificates = useMemo(() => {
    return db.certificates
      .filter(cert =>
        currentUser.role === 'admin_empresa'
          ? currentUser.companyIds.includes(cert.companyId)
          : true,
      )
      .filter(cert => (companyFilter === 'ALL' ? true : cert.companyId === companyFilter))
      .filter(cert => (aptitudeFilter === 'ALL' ? true : cert.aptitud === aptitudeFilter))
      .filter(cert => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        return (
          cert.collaboratorFullName.toLowerCase().includes(q) ||
          cert.collaboratorCedula.includes(q) ||
          cert.folio.toLowerCase().includes(q) ||
          cert.companyName.toLowerCase().includes(q)
        )
      })
  }, [db.certificates, currentUser, companyFilter, aptitudeFilter, search])

  function handleExportCertificatesCsv() {
    const header =
      'Folio;CodigoVerificacion;RUC;Empresa;Cedula;Colaborador;Sexo;Cargo;Area;TipoEvaluacion;Aptitud;FechaEmision;VigenteHasta;Medico;RegistroMSP'
    const rows = certificates.map(c =>
      [
        c.folio,
        c.verificationCode,
        c.companyRuc,
        c.companyName,
        c.collaboratorCedula,
        c.collaboratorFullName,
        c.collaboratorSex,
        c.puestoTrabajo,
        c.area,
        EVALUATION_TYPE_META[c.evaluationType].short,
        APTITUDE_META[c.aptitud].label,
        c.issueDate,
        c.validUntil,
        c.medicoNombre,
        c.medicoMsp,
      ]
        .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(';'),
    )
    const csv = '\uFEFF' + [header, ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `certificados_aptitud_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">
            Certificados de Aptitud MSP
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Generados automáticamente al emitir cada ficha FEMO. Listos para imprimir o entregar al
            área de Talento Humano / SSO cumpliendo LOPDP.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {certificates.length > 0 && (
            <button
              type="button"
              onClick={handleExportCertificatesCsv}
              className="px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              <Download className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
              Exportar Excel (CSV)
            </button>
          )}
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <ShieldCheck className="w-4 h-4" />
            {certificates.length} Certificados Emitidos
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--muted-foreground)' }}
          />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por folio, colaborador, cédula o empresa..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm outline-none"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          />
        </div>
        {allowedCompanies.length > 1 && (
          <select
            value={companyFilter}
            onChange={e => setCompanyFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border text-xs font-bold"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          >
            <option value="ALL">Todas las empresas</option>
            {allowedCompanies.map(c => (
              <option key={c.id} value={c.id}>
                {getCompanyDisplayName(c)}
              </option>
            ))}
          </select>
        )}
        <select
          value={aptitudeFilter}
          onChange={e => setAptitudeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border text-xs font-bold"
          style={{
            background: 'var(--card)',
            borderColor: 'var(--border)',
            color: 'var(--foreground)',
          }}
        >
          <option value="ALL">Todas las aptitudes</option>
          <option value="APTO">Apto</option>
          <option value="APTO_OBSERVACION">Apto en observación</option>
          <option value="APTO_LIMITACIONES">Apto con limitaciones</option>
          <option value="NO_APTO">No apto</option>
        </select>
      </div>

      {/* Certificates Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {certificates.map(cert => {
          const apt = APTITUDE_META[cert.aptitud]
          const evalMeta = EVALUATION_TYPE_META[cert.evaluationType]
          return (
            <div
              key={cert.id}
              className="rounded-2xl border p-5 flex flex-col justify-between gap-3.5"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                        {cert.folio}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${evalMeta.badgeClass}`}>
                        {evalMeta.short}
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-base mt-1">
                      {cert.collaboratorFullName}
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                      CI <span className="mono">{cert.collaboratorCedula}</span> · {cert.puestoTrabajo}
                    </p>
                  </div>
                  <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full shrink-0 ${apt.badgeClass}`}>
                    {apt.label}
                  </span>
                </div>

                <div
                  className="rounded-xl p-3 text-xs space-y-1 border"
                  style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                >
                  <p className="font-semibold truncate">{cert.companyName}</p>
                  <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    Emisión: <strong className="mono">{cert.issueDate}</strong> · Vigente hasta:{' '}
                    <strong className="mono">{cert.validUntil}</strong>
                  </p>
                  <p className="text-[11px] line-clamp-2 pt-1">{cert.detalleLimitaciones}</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                <span className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                  Cód: {cert.verificationCode}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCert(cert)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Ver / Imprimir Certificado
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {certificates.length === 0 && (
        <div
          className="rounded-2xl border p-10 text-center space-y-2"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <FileCheck2 className="w-8 h-8 mx-auto opacity-35" />
          <p className="text-sm font-bold">No hay certificados en este filtro</p>
          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
            Los certificados aparecen aquí automáticamente cuando el médico emite una ficha FEMO.
          </p>
        </div>
      )}

      {selectedCert && (
        <CertificateModal certificate={selectedCert} onClose={() => setSelectedCert(null)} />
      )}
    </div>
  )
}
