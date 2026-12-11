import { useMemo, useRef, useState } from 'react'
import { BarChart3, Download, ShieldCheck, Activity, Upload } from 'lucide-react'
import { getCompanyDisplayName, MSP_AGREEMENT_LABEL } from '@/domain/catalogs'
import { useApp } from '@/app/providers/AppContext'

export function AuditComplianceView() {
  const { db, exportDatabaseBackupJson, importDatabaseBackupJson } = useApp()
  const [moduleFilter, setModuleFilter] = useState('ALL')
  const importInputRef = useRef<HTMLInputElement | null>(null)

  // Anonymized Morbidity Stats (FEMO + Accidentes + Consultas Externas HCU-002)
  const topDiagnoses = useMemo(() => {
    const counts = new Map<string, { code: string; desc: string; count: number; workRelated: number }>()
    const recordDx = (dx: { code: string; description: string; relatedToWork: boolean }) => {
      const cur = counts.get(dx.code) ?? {
        code: dx.code,
        desc: dx.description,
        count: 0,
        workRelated: 0,
      }
      cur.count++
      if (dx.relatedToWork) cur.workRelated++
      counts.set(dx.code, cur)
    }
    for (const ev of db.evaluations) ev.diagnosticos.forEach(recordDx)
    for (const acc of db.workAccidents ?? []) acc.diagnosticos.forEach(recordDx)
    for (const cons of db.externalConsultations ?? []) cons.diagnosticos.forEach(recordDx)
    return [...counts.values()].sort((a, b) => b.count - a.count)
  }, [db.evaluations, db.workAccidents, db.externalConsultations])

  const totalRestDays = useMemo(() => {
    const accDays = (db.workAccidents ?? []).reduce((s, a) => s + (a.diasReposo || 0), 0)
    const consDays = (db.externalConsultations ?? []).reduce((s, c) => s + (c.diasReposo || 0), 0)
    return accDays + consDays
  }, [db.workAccidents, db.externalConsultations])

  const scannedDocsStats = useMemo(() => {
    const totalDocs =
      db.evaluations.length +
      db.certificates.length +
      (db.workAccidents?.length ?? 0) +
      (db.vaccinations?.length ?? 0) +
      (db.externalConsultations?.length ?? 0)
    const scanned =
      db.evaluations.filter(e => e.signedScan).length +
      db.certificates.filter(c => c.signedScan).length +
      (db.workAccidents ?? []).filter(a => a.signedScan).length +
      (db.vaccinations ?? []).filter(v => v.signedScan).length +
      (db.externalConsultations ?? []).filter(c => c.signedScan).length
    return { totalDocs, scanned }
  }, [db])

  function handleExportMspCsv() {
    const header = 'CodigoCIE10;Descripcion;CasosTotales;RelacionadosConTrabajo'
    const rows = topDiagnoses.map(d =>
      [d.code, d.desc, d.count, d.workRelated]
        .map(v => `"${String(v).replace(/"/g, '""')}"`)
        .join(';'),
    )
    const csv = '\uFEFF' + [header, ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `reporte_morbilidad_msp_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function handleBackupFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importDatabaseBackupJson(reader.result)
      }
    }
    reader.readAsText(file)
  }

  const filteredLogs = db.auditLogs.filter(l =>
    moduleFilter === 'ALL' ? true : l.module === moduleFilter,
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">
            Cumplimiento MSP y Auditoría SSO
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Reporte estadístico anonimizado ({MSP_AGREEMENT_LABEL}), siniestralidad, ausentismo,
            control de escaneos y respaldo completo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".json"
            onChange={handleBackupFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportMspCsv}
            className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <Download className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
            Exportar Morbilidad CSV
          </button>
          <button
            type="button"
            onClick={exportDatabaseBackupJson}
            className="px-3 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--primary)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Respaldo (.json)
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <Upload className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            Restaurar
          </button>
        </div>
      </div>

      {/* Compliance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
        <div className="rounded-2xl border p-4" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Expedientes con Firma Completa
          </p>
          <p className="mono text-2xl font-extrabold text-emerald-600 mt-1">
            {scannedDocsStats.scanned}/{scannedDocsStats.totalDocs}
          </p>
          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            Médico (.p12) + Atendido escaneado
          </p>
        </div>
        <div className="rounded-2xl border p-4" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Ausentismo / Días de Reposo
          </p>
          <p className="mono text-2xl font-extrabold text-amber-600 mt-1">{totalRestDays} días</p>
          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            Accidentes + Descanso Médico HCU-002
          </p>
        </div>
        <div className="rounded-2xl border p-4" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Accidentes Laborales
          </p>
          <p className="mono text-2xl font-extrabold text-red-600 mt-1">
            {db.workAccidents?.length ?? 0}
          </p>
          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            {(db.workAccidents ?? []).filter(a => !a.reportadoIess).length} pendiente(s) reporte IESS
          </p>
        </div>
        <div className="rounded-2xl border p-4" style={{ background: 'var(--card)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
            Atenciones / Vacunas / Citas
          </p>
          <p className="mono text-2xl font-extrabold" style={{ color: 'var(--primary)' }}>
            {(db.externalConsultations?.length ?? 0) + (db.vaccinations?.length ?? 0)}
          </p>
          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            {db.appointments?.length ?? 0} cita(s) agendadas por molestia
          </p>
        </div>
      </div>

      {/* Company Compliance Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div
          className="lg:col-span-7 rounded-2xl border p-5 space-y-3"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <BarChart3 className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              Cumplimiento de Vigilancia Ocupacional por Empresa
            </h2>
          </div>

          <div className="space-y-3">
            {db.companies.map(comp => {
              const totalCols = db.collaborators.filter(c => c.companyId === comp.id).length
              const certifiedSet = new Set(
                db.certificates.filter(c => c.companyId === comp.id).map(c => c.collaboratorId),
              )
              const pct = totalCols > 0 ? Math.round((certifiedSet.size / totalCols) * 100) : 0
              return (
                <div key={comp.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">
                      {getCompanyDisplayName(comp)}{' '}
                      <span className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                        ({comp.ciiu})
                      </span>
                    </span>
                    <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                      {certifiedSet.size}/{totalCols} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        background:
                          pct >= 75 ? '#10b981' : pct >= 40 ? '#00a3a6' : '#f59e0b',
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Anonymized CIE-10 Morbidity */}
        <div
          className="lg:col-span-5 rounded-2xl border p-5 space-y-3"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Activity className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Morbilidad Anonimizada (CIE-10)
            </h2>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            Estadística agregada sin datos nominales conforme a LOPDP y Acuerdo MSP 00025-2025.
          </p>

          <div className="space-y-2">
            {topDiagnoses.map(item => (
              <div
                key={item.code}
                className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="min-w-0">
                  <span className="mono font-bold mr-1.5" style={{ color: 'var(--primary)' }}>
                    {item.code}
                  </span>
                  <span className="truncate">{item.desc}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.workRelated > 0 && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded badge-observacion">
                      Laboral
                    </span>
                  )}
                  <span className="mono font-extrabold px-2 py-0.5 rounded-full badge-pendiente">
                    {item.count}
                  </span>
                </div>
              </div>
            ))}
            {topDiagnoses.length === 0 && (
              <p className="text-xs py-4 text-center" style={{ color: 'var(--muted-foreground)' }}>
                Sin diagnósticos registrados todavía.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Audit Log Trail */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 className="font-display font-bold text-sm">
            Bitácora de Auditoría y Trazabilidad ({filteredLogs.length})
          </h2>
          <select
            value={moduleFilter}
            onChange={e => setModuleFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border text-xs font-bold"
            style={{
              background: 'var(--background)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
            }}
          >
            <option value="ALL">Todos los módulos</option>
            <option value="AUTH">Autenticación</option>
            <option value="NOMINA">Nómina</option>
            <option value="AGENDAMIENTO">Agendamiento / Citas</option>
            <option value="EXAMENES_EMPRESA">Exámenes Empresa</option>
            <option value="LABORATORIO">Laboratorio</option>
            <option value="FEMO_MSP">Fichas FEMO MSP</option>
            <option value="HISTORIA_CLINICA">Historial / Escaneos</option>
            <option value="VIGILANCIA_MEDICA">Vigilancia Médica / Avisos TH</option>
            <option value="ACCIDENTES_LABORALES">Accidentes Laborales</option>
            <option value="VACUNACION">Vacunaciones PAI</option>
            <option value="CONSULTA_EXTERNA">Consulta Externa HCU-002</option>
            <option value="EMPRESAS">Empresas</option>
            <option value="USUARIOS">Usuarios y Roles</option>
          </select>
        </div>

        <div className="overflow-x-auto max-h-96">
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
                <th className="py-2.5 px-4">Fecha / Hora</th>
                <th className="py-2.5 px-3">Usuario / Rol</th>
                <th className="py-2.5 px-3">Módulo</th>
                <th className="py-2.5 px-4">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => (
                <tr
                  key={log.id}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <td className="py-2.5 px-4 mono text-[11px] whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-bold">{log.userName}</p>
                    <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                      {log.userRole}
                    </p>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`mono text-[10px] font-bold px-2 py-0.5 rounded-full ${log.severity === 'SUCCESS'
                          ? 'badge-apto'
                          : log.severity === 'WARN'
                            ? 'badge-observacion'
                            : 'badge-pendiente'
                        }`}
                    >
                      {log.module}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
