import { useEffect, useMemo, useState } from 'react'
import { Download, FileCheck2, LayoutGrid, List, Printer, Search, ShieldCheck } from 'lucide-react'
import {
  APTITUDE_META,
  EVALUATION_TYPE_META,
  getCompanyDisplayName,
  isCompanyScopedRole,
} from '@/domain/catalogs'
import type { AptitudeCertificate, CertificateKind, UserAccount } from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { useApp } from '@/app/providers/AppContext'

export function CertificatesListView({
  currentUser,
  initialCompanyId,
}: {
  currentUser: UserAccount
  initialCompanyId?: string
}) {
  const { db } = useApp()
  const [search, setSearch] = useState('')
  const isScoped = isCompanyScopedRole(currentUser.role)
  const [companyFilter, setCompanyFilter] = useState(
    initialCompanyId
      ? initialCompanyId
      : isScoped
        ? currentUser.companyIds[0] ?? 'ALL'
        : 'ALL',
  )
  const [kindFilter, setKindFilter] = useState<'ALL' | CertificateKind>('ALL')
  const [aptitudeFilter, setAptitudeFilter] = useState('ALL')
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID')
  const [selectedCert, setSelectedCert] = useState<AptitudeCertificate | null>(null)

  useEffect(() => {
    if (initialCompanyId) setCompanyFilter(initialCompanyId)
  }, [initialCompanyId])

  const allowedCompanies = db.companies.filter(c =>
    isScoped ? currentUser.companyIds.includes(c.id) : true,
  )

  const certificates = useMemo(() => {
    return db.certificates
      .filter(cert => (isScoped ? currentUser.companyIds.includes(cert.companyId) : true))
      .filter(cert => (companyFilter === 'ALL' ? true : cert.companyId === companyFilter))
      .filter(cert =>
        kindFilter === 'ALL' ? true : (cert.certificateKind ?? 'APTITUD') === kindFilter,
      )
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
  }, [db.certificates, currentUser, companyFilter, kindFilter, aptitudeFilter, search])

  function handleExportCertificatesCsv() {
    const header =
      'Folio;TipoCertificado;CodigoVerificacion;RUC;Empresa;HC_Cedula;Colaborador;Sexo;Cargo;Area;TipoEvaluacion;Aptitud_Detalle;DiasReposo;FechaEmision;VigenteHasta;EscaneoFirmado;Medico;RegistroMSP'
    const rows = certificates.map(c => {
      const kind = c.certificateKind ?? 'APTITUD'
      const kindLabel =
        kind === 'DESCANSO_MEDICO'
          ? 'DESCANSO MEDICO'
          : kind === 'ATENCION'
            ? 'ATENCION MEDICA'
            : 'APTITUD LABORAL'
      return [
        c.folio,
        kindLabel,
        c.verificationCode,
        c.companyRuc,
        c.companyName,
        c.collaboratorCedula,
        c.collaboratorFullName,
        c.collaboratorSex,
        c.puestoTrabajo,
        c.area,
        EVALUATION_TYPE_META[c.evaluationType].short,
        kind === 'DESCANSO_MEDICO'
          ? `Reposo ${c.tipoReposo ?? 'ABSOLUTO'} (${c.reposoDesde ?? c.issueDate} a ${c.reposoHasta ?? c.validUntil})`
          : kind === 'ATENCION'
            ? `Atención ${c.medicoEspecialidad}`
            : APTITUDE_META[c.aptitud].label,
        c.diasReposo ?? 0,
        c.issueDate,
        c.validUntil,
        c.signedScan ? 'SI' : 'PENDIENTE',
        c.medicoNombre,
        c.medicoMsp,
      ]
        .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(';')
    })
    const csv = '\uFEFF' + [header, ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `certificados_medicos_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">
            Certificados Médicos (Aptitud, Descanso y Atención)
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Generados automáticamente desde FEMO, Accidentes, Vacunaciones y Consulta Externa.
            Listos para firma .p12 FirmaEC, descarga y subida de escaneo del atendido.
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

      {/* Filters & View Mode Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por folio, colaborador, HC N.° o empresa..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border text-xs outline-none"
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
              <option value="ALL">
                {isScoped ? `Mis empresas (${allowedCompanies.length})` : 'Todas las empresas'}
              </option>
              {allowedCompanies.map(c => (
                <option key={c.id} value={c.id}>
                  {getCompanyDisplayName(c)}
                </option>
              ))}
            </select>
          )}
          <select
            value={kindFilter}
            onChange={e => setKindFilter(e.target.value as 'ALL' | CertificateKind)}
            className="px-3 py-2 rounded-xl border text-xs font-bold"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          >
            <option value="ALL">Todos los tipos</option>
            <option value="APTITUD">Cert. de Aptitud</option>
            <option value="DESCANSO_MEDICO">Cert. Descanso Médico</option>
            <option value="ATENCION">Cert. de Atención</option>
          </select>
          {kindFilter !== 'DESCANSO_MEDICO' && kindFilter !== 'ATENCION' && (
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
          )}
        </div>

        <div
          className="inline-flex items-center rounded-xl border p-0.5 self-start lg:self-auto shrink-0"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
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
        </div>
      </div>

      {/* Certificates List (Table) or Grid */}
      {certificates.length > 0 && viewMode === 'LIST' ? (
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
                  <th className="py-3 px-4">Folio / Tipo</th>
                  <th className="py-3 px-3">Colaborador (HC N.°)</th>
                  <th className="py-3 px-3">Dictamen / Reposo</th>
                  <th className="py-3 px-3">Emisión / Vigencia</th>
                  <th className="py-3 px-3">Escaneo Atendido</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {certificates.map(cert => {
                  const kind = cert.certificateKind ?? 'APTITUD'
                  const apt = APTITUDE_META[cert.aptitud]
                  return (
                    <tr
                      key={cert.id}
                      className="border-b last:border-b-0 hover:bg-sky-500/[0.03]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-3 px-4">
                        <p className="mono font-bold" style={{ color: 'var(--primary)' }}>
                          {cert.folio}
                        </p>
                        <span className="text-[10px] font-bold" style={{ color: 'var(--muted-foreground)' }}>
                          {kind === 'DESCANSO_MEDICO'
                            ? 'Descanso Médico'
                            : kind === 'ATENCION'
                              ? 'Atención Médica'
                              : EVALUATION_TYPE_META[cert.evaluationType].short}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold">{cert.collaboratorFullName}</p>
                        <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          HC N.° {cert.collaboratorCedula} · {cert.companyName}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${kind === 'DESCANSO_MEDICO'
                              ? 'badge-observacion'
                              : kind === 'ATENCION'
                                ? 'badge-proceso'
                                : apt.badgeClass
                            }`}
                        >
                          {kind === 'DESCANSO_MEDICO'
                            ? `Descanso ${cert.diasReposo ?? 1} día(s)`
                            : kind === 'ATENCION'
                              ? 'Asistencia Certificada'
                              : apt.short}
                        </span>
                      </td>
                      <td className="py-3 px-3 mono text-[11px]">
                        <p>{cert.issueDate}</p>
                        <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                          Hasta: {cert.validUntil}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        {cert.signedScan ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                            ✓ Escaneado
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                            Pendiente
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedCert(cert)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Abrir / Firmar
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {certificates.map(cert => {
            const kind = cert.certificateKind ?? 'APTITUD'
            const isDescanso = kind === 'DESCANSO_MEDICO'
            const isAtencion = kind === 'ATENCION'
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
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                          {cert.folio}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDescanso
                              ? 'badge-observacion'
                              : isAtencion
                                ? 'badge-proceso'
                                : evalMeta.badgeClass
                            }`}
                        >
                          {isDescanso
                            ? 'Descanso Médico'
                            : isAtencion
                              ? 'Atención Médica'
                              : evalMeta.short}
                        </span>
                        {cert.signedScan ? (
                          <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full badge-apto">
                            ✓ Escaneado
                          </span>
                        ) : (
                          <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full badge-neutro">
                            Pend. escaneo
                          </span>
                        )}
                      </div>
                      <h3 className="font-display font-bold text-base mt-1">
                        {cert.collaboratorFullName}
                      </h3>
                      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                        <strong style={{ color: 'var(--primary)' }} className="mono">
                          HC N.° {cert.collaboratorCedula}
                        </strong>{' '}
                        · {cert.puestoTrabajo}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full shrink-0 ${isDescanso
                          ? 'badge-observacion'
                          : isAtencion
                            ? 'badge-proceso'
                            : apt.badgeClass
                        }`}
                    >
                      {isDescanso
                        ? `Descanso ${cert.diasReposo ?? 1} d`
                        : isAtencion
                          ? 'Atención'
                          : apt.label}
                    </span>
                  </div>

                  <div
                    className="rounded-xl p-3 text-xs space-y-1 border"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <p className="font-semibold truncate">{cert.companyName}</p>
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      Emisión: <strong className="mono">{cert.issueDate}</strong> ·{' '}
                      {isDescanso ? (
                        <>
                          Reposo:{' '}
                          <strong className="mono">
                            {cert.reposoDesde ?? cert.issueDate} al{' '}
                            {cert.reposoHasta ?? cert.validUntil}
                          </strong>
                        </>
                      ) : (
                        <>
                          Vigente hasta: <strong className="mono">{cert.validUntil}</strong>
                        </>
                      )}
                    </p>
                    <p className="text-[11px] line-clamp-2 pt-1">
                      {isDescanso || isAtencion
                        ? cert.recomendacionesEmpresa
                        : cert.detalleLimitaciones}
                    </p>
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
                    Ver / Firmar / Subir Escaneo
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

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
