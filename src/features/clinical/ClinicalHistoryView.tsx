import { useMemo, useState } from 'react'
import {
  Calendar,
  FileCheck2,
  FilePlus2,
  FlaskConical,
  Printer,
  Search,
  Stethoscope,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  EVALUATION_TYPE_META,
  getCompanyDisplayName,
} from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  EvaluationType,
  ExamOrder,
  FemoEvaluation,
  UserAccount,
} from '@/domain/types'
import { CertificateModal } from '@/features/certificates/CertificateModal'
import { FemoFormModal } from '@/features/clinical/FemoFormModal'
import { FemoPrintModal } from '@/features/clinical/FemoPrintModal'
import { useApp } from '@/store/AppContext'

interface Props {
  currentUser: UserAccount
  initialCollaboratorId?: string
}

export function ClinicalHistoryView({ currentUser, initialCollaboratorId }: Props) {
  const { db } = useApp()
  const [companyFilter, setCompanyFilter] = useState('ALL')
  const [directoryGroup, setDirectoryGroup] = useState<'ACTIVOS' | 'RETIRADOS'>('ACTIVOS')
  const [search, setSearch] = useState('')
  const [selectedColId, setSelectedColId] = useState<string>(
    initialCollaboratorId ?? db.collaborators[0]?.id ?? '',
  )
  const [femoModalState, setFemoModalState] = useState<{
    collaboratorId: string
    evalType: EvaluationType
    linkedOrder?: ExamOrder
    existingFemo?: FemoEvaluation
  } | null>(null)
  const [activeCertificate, setActiveCertificate] = useState<AptitudeCertificate | null>(null)
  const [printingFemo, setPrintingFemo] = useState<FemoEvaluation | null>(null)

  const readyQueue = useMemo(
    () =>
      db.examOrders.filter(
        o =>
          o.status === 'LISTO_PARA_MEDICO' &&
          (companyFilter === 'ALL' ? true : o.companyId === companyFilter),
      ),
    [db.examOrders, companyFilter],
  )

  const reintegroDirectQueue = useMemo(
    () =>
      db.collaborators
        .filter(c => c.estadoLaboral === 'REINTEGRO')
        .filter(c => (companyFilter === 'ALL' ? true : c.companyId === companyFilter))
        .filter(
          c =>
            !db.examOrders.some(
              o =>
                o.collaboratorId === c.id &&
                o.evaluationType === 'REINTEGRO' &&
                o.status !== 'EVALUADO_CON_CERTIFICADO',
            ),
        ),
    [db.collaborators, db.examOrders, companyFilter],
  )

  const collaborators = useMemo(() => {
    return db.collaborators
      .filter(c => (companyFilter === 'ALL' ? true : c.companyId === companyFilter))
      .filter(c =>
        directoryGroup === 'RETIRADOS'
          ? c.estadoLaboral === 'RETIRADO'
          : c.estadoLaboral !== 'RETIRADO',
      )
      .filter(c => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        return (
          `${c.nombres} ${c.apellidos}`.toLowerCase().includes(q) ||
          c.cedula.includes(q) ||
          c.puestoTrabajo.toLowerCase().includes(q)
        )
      })
  }, [db.collaborators, companyFilter, directoryGroup, search])

  const selectedCol =
    db.collaborators.find(c => c.id === selectedColId) ?? collaborators[0] ?? null
  const selectedComp = selectedCol
    ? db.companies.find(c => c.id === selectedCol.companyId) ?? null
    : null

  const colEvaluations = useMemo(() => {
    if (!selectedCol) return []
    return db.evaluations
      .filter(e => e.collaboratorId === selectedCol.id)
      .sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate))
  }, [db.evaluations, selectedCol])

  const colOrders = useMemo(() => {
    if (!selectedCol) return []
    return db.examOrders.filter(o => o.collaboratorId === selectedCol.id)
  }, [db.examOrders, selectedCol])

  const femoModalCol = femoModalState
    ? db.collaborators.find(c => c.id === femoModalState.collaboratorId)
    : null
  const femoModalComp = femoModalCol
    ? db.companies.find(c => c.id === femoModalCol.companyId)
    : null

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">
            Historia Clínica Ocupacional · Fichas FEMO MSP
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Historial completo por colaborador (Ingreso, Periódicos, Reintegro, Retiro), diagnósticos
            CIE-10 desde exámenes y emisión automática del Certificado de Aptitud.
          </p>
        </div>

        <select
          value={companyFilter}
          onChange={e => setCompanyFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border text-xs font-bold self-start sm:self-auto"
          style={{
            background: 'var(--card)',
            borderColor: 'var(--border)',
            color: 'var(--foreground)',
          }}
        >
          <option value="ALL">Todas las empresas ({db.companies.length})</option>
          {db.companies.map(c => (
            <option key={c.id} value={c.id}>
              {getCompanyDisplayName(c)}
            </option>
          ))}
        </select>
      </div>

      {/* Priority Queue: Ready from Lab OR Direct Reintegro Interview */}
      {(readyQueue.length > 0 || reintegroDirectQueue.length > 0) && (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{
            background: 'var(--primary-soft)',
            borderColor: 'rgba(0, 82, 155, 0.28)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                Cola de Atención Médica · Exámenes Listos y Reintegros por Entrevista (
                {readyQueue.length + reintegroDirectQueue.length})
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {reintegroDirectQueue.map(col => {
              const comp = db.companies.find(c => c.id === col.companyId)
              return (
                <div
                  key={`reintegro-${col.id}`}
                  className="rounded-xl border p-3.5 flex flex-col justify-between gap-2.5"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="mono text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                        PASE DIRECTO · SIN LAB
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${EVALUATION_TYPE_META.REINTEGRO.badgeClass}`}
                      >
                        {EVALUATION_TYPE_META.REINTEGRO.short}
                      </span>
                    </div>
                    <p className="font-bold text-sm mt-1">
                      {col.nombres} {col.apellidos}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      {getCompanyDisplayName(comp)} · {col.puestoTrabajo}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                      <span className="text-sky-600 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Entrevista clínica de reintegro (preguntas)
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedColId(col.id)
                      setFemoModalState({
                        collaboratorId: col.id,
                        evalType: 'REINTEGRO',
                      })
                    }}
                    className="w-full py-2 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                    Abrir Entrevista FEMO de Reintegro
                  </button>
                </div>
              )
            })}
            {readyQueue.map(order => {
              const col = db.collaborators.find(c => c.id === order.collaboratorId)
              const comp = db.companies.find(c => c.id === order.companyId)
              const altered = order.items.filter(i => i.interpretation === 'ALTERADO').length
              return (
                <div
                  key={order.id}
                  className="rounded-xl border p-3.5 flex flex-col justify-between gap-2.5"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="mono text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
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
                    <p className="font-bold text-sm mt-1">
                      {col?.nombres} {col?.apellidos}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      {getCompanyDisplayName(comp)} · {col?.puestoTrabajo}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                      <span className="text-emerald-600 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {order.items.length} exámenes listos
                      </span>
                      {altered > 0 && (
                        <span className="text-amber-600 font-semibold flex items-center gap-0.5">
                          <AlertTriangle className="w-3 h-3" />
                          {altered} alterado(s)
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!col) return
                      setSelectedColId(col.id)
                      setFemoModalState({
                        collaboratorId: col.id,
                        evalType: order.evaluationType,
                        linkedOrder: order,
                      })
                    }}
                    className="w-full py-2 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                    Abrir Ficha FEMO y Emitir Aptitud
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Main Master-Detail Clinical Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Directory */}
        <div
          className="lg:col-span-4 rounded-2xl border overflow-hidden"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div className="p-3 border-b space-y-2" style={{ borderColor: 'var(--border)' }}>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setDirectoryGroup('ACTIVOS')}
                className="py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors"
                style={{
                  background: directoryGroup === 'ACTIVOS' ? 'var(--primary)' : 'var(--background)',
                  color: directoryGroup === 'ACTIVOS' ? '#fff' : 'var(--muted-foreground)',
                  borderColor: directoryGroup === 'ACTIVOS' ? 'var(--primary)' : 'var(--border)',
                }}
              >
                Personal Activo
              </button>
              <button
                type="button"
                onClick={() => setDirectoryGroup('RETIRADOS')}
                className="py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors"
                style={{
                  background: directoryGroup === 'RETIRADOS' ? '#475569' : 'var(--background)',
                  color: directoryGroup === 'RETIRADOS' ? '#fff' : 'var(--muted-foreground)',
                  borderColor: directoryGroup === 'RETIRADOS' ? '#475569' : 'var(--border)',
                }}
              >
                Ex-Colaboradores
              </button>
            </div>
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar colaborador o cédula..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
            {collaborators.map(col => {
              const comp = db.companies.find(c => c.id === col.companyId)
              const active = selectedCol?.id === col.id
              const latestCert = db.certificates.find(c => c.collaboratorId === col.id)
              const hasReadyOrder = db.examOrders.some(
                o => o.collaboratorId === col.id && o.status === 'LISTO_PARA_MEDICO',
              )

              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setSelectedColId(col.id)}
                  className="w-full text-left p-3.5 transition-colors cursor-pointer block"
                  style={{
                    background: active ? 'var(--primary-soft)' : 'transparent',
                    borderLeft: active ? '3px solid var(--primary)' : '3px solid transparent',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {col.nombres} {col.apellidos}
                      </p>
                      <p className="mono text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                        CI {col.cedula} · {getCompanyDisplayName(comp)}
                      </p>
                      <p className="text-[10px] truncate mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                        {col.puestoTrabajo}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {hasReadyOrder && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded badge-proceso">
                          Exámenes listos
                        </span>
                      )}
                      {latestCert && (
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            APTITUDE_META[latestCert.aptitud].badgeClass
                          }`}
                        >
                          {APTITUDE_META[latestCert.aptitud].short}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
            {collaborators.length === 0 && (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--muted-foreground)' }}>
                Sin colaboradores en el filtro actual.
              </div>
            )}
          </div>
        </div>

        {/* Right Collaborator Dossier & Timeline */}
        <div className="lg:col-span-8 space-y-4">
          {selectedCol && selectedComp ? (
            <>
              {/* Collaborator Banner + New FEMO Buttons */}
              <div
                className="rounded-2xl border p-5 space-y-4"
                style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-xl font-extrabold">
                        {selectedCol.nombres} {selectedCol.apellidos}
                      </h2>
                      <span className="mono text-xs font-bold px-2 py-0.5 rounded badge-pendiente">
                        CI {selectedCol.cedula}
                      </span>
                    </div>
                    <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                      <strong>{getCompanyDisplayName(selectedComp)}</strong> (RUC {selectedComp.ruc}) ·{' '}
                      {selectedCol.puestoTrabajo} · {selectedCol.area}
                    </p>
                    <div className="flex flex-wrap gap-3 mt-2 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                      <span>Edad: {calculateAge(selectedCol.fechaNacimiento)} años</span>
                      <span>Sexo: {selectedCol.sexo === 'M' ? 'Masculino' : 'Femenino'}</span>
                      <span>Sangre: {selectedCol.tipoSangre}</span>
                      <span>Alergias: {selectedCol.alergias}</span>
                    </div>
                  </div>
                </div>

                {/* Quick New MSP Evaluation Buttons (Filtered to matching active order or collaborator status) */}
                {(() => {
                  const openOrders = colOrders.filter(o => o.status !== 'EVALUADO_CON_CERTIFICADO')
                  const openOrderTypes = Array.from(
                    new Set(openOrders.map(o => o.evaluationType)),
                  )
                  const inferredTypeFromStatus: EvaluationType =
                    selectedCol.estadoLaboral === 'EN_INGRESO'
                      ? 'INGRESO'
                      : selectedCol.estadoLaboral === 'REINTEGRO'
                        ? 'REINTEGRO'
                        : selectedCol.estadoLaboral === 'RETIRADO'
                          ? 'RETIRO'
                          : 'PERIODICO'
                  const allowedEvalTypes: EvaluationType[] =
                    openOrderTypes.length > 0 ? openOrderTypes : [inferredTypeFromStatus]

                  return (
                    <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                      <p
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        Llenar Ficha Ocupacional MSP (FEMO) — Tipo definido por el plan / estado del colaborador
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {allowedEvalTypes.map(type => {
                          const matchingOrder =
                            openOrders.find(
                              o => o.evaluationType === type && o.status === 'LISTO_PARA_MEDICO',
                            ) ?? openOrders.find(o => o.evaluationType === type)
                          return (
                            <button
                              key={type}
                              type="button"
                              onClick={() =>
                                setFemoModalState({
                                  collaboratorId: selectedCol.id,
                                  evalType: type,
                                  linkedOrder: matchingOrder,
                                })
                              }
                              className="px-4 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all hover:opacity-95"
                              style={{
                                background: 'var(--primary)',
                                color: '#fff',
                                borderColor: 'var(--primary)',
                              }}
                            >
                              <FilePlus2 className="w-3.5 h-3.5" />
                              Abrir Ficha FEMO de {EVALUATION_TYPE_META[type].short}
                              {matchingOrder ? ` (${matchingOrder.folio})` : ''}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}
              </div>

              {/* Active Lab Orders for this Collaborator */}
              {colOrders.filter(o => o.status !== 'EVALUADO_CON_CERTIFICADO').length > 0 && (
                <div
                  className="rounded-2xl border p-4 space-y-2.5"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <FlaskConical className="w-4 h-4" />
                    Órdenes de Exámenes Recientes / En Curso
                  </h3>
                  {colOrders
                    .filter(o => o.status !== 'EVALUADO_CON_CERTIFICADO')
                    .map(ord => (
                      <div
                        key={ord.id}
                        className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                      >
                        <div>
                          <span className="mono font-bold" style={{ color: 'var(--primary)' }}>
                            {ord.folio}
                          </span>{' '}
                          · <strong>{ord.packageName}</strong> (
                          {EVALUATION_TYPE_META[ord.evaluationType].short})
                          <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                            {ord.items.filter(i => i.status === 'COMPLETADO').length}/
                            {ord.items.length} exámenes completados · Estado:{' '}
                            <strong>{ord.status.replace(/_/g, ' ')}</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFemoModalState({
                              collaboratorId: selectedCol.id,
                              evalType: ord.evaluationType,
                              linkedOrder: ord,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          Cargar en Ficha FEMO →
                        </button>
                      </div>
                    ))}
                </div>
              )}

              {/* Chronological Clinical History Timeline */}
              <div className="space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted-foreground)' }}>
                  Línea de Tiempo · Historia Clínica Ocupacional ({colEvaluations.length} fichas)
                </h3>

                {colEvaluations.length === 0 ? (
                  <div
                    className="rounded-2xl border p-8 text-center space-y-2"
                    style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                  >
                    <Stethoscope className="w-8 h-8 mx-auto opacity-35" />
                    <p className="text-sm font-bold">Expediente listo para primera ficha FEMO</p>
                    <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                      Haz clic en <strong>+ Ingreso</strong> o en una orden lista para completar la
                      ficha MSP y generar automáticamente el Certificado de Aptitud.
                    </p>
                  </div>
                ) : (
                  colEvaluations.map(ev => {
                    const cert = ev.certificateId
                      ? db.certificates.find(c => c.id === ev.certificateId)
                      : undefined
                    const apt = APTITUDE_META[ev.aptitud]
                    const evalMeta = EVALUATION_TYPE_META[ev.evaluationType]

                    return (
                      <div
                        key={ev.id}
                        className="rounded-2xl border p-4 sm:p-5 space-y-3"
                        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                                {ev.folio}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${evalMeta.badgeClass}`}>
                                {evalMeta.short}
                              </span>
                              <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${apt.badgeClass}`}>
                                {apt.label}
                              </span>
                              {ev.status === 'BORRADOR' && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-neutro">
                                  BORRADOR
                                </span>
                              )}
                            </div>
                            <p className="text-xs mt-1 flex items-center gap-1.5" style={{ color: 'var(--muted-foreground)' }}>
                              <Calendar className="w-3.5 h-3.5" />
                              Fecha: {ev.evaluationDate} · Cargo: {ev.puestoEvaluado} ·{' '}
                              {ev.medicoNombre}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setFemoModalState({
                                  collaboratorId: selectedCol.id,
                                  evalType: ev.evaluationType,
                                  existingFemo: ev,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer"
                              style={{ borderColor: 'var(--border)', background: 'var(--background)' }}
                            >
                              Editar FEMO
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintingFemo(ev)}
                              className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              style={{
                                borderColor: 'var(--primary)',
                                color: 'var(--primary)',
                                background: 'var(--primary-soft)',
                              }}
                              title="Imprimir Ficha FEMO Completa en formato oficial A4"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Imprimir FEMO
                            </button>
                            {cert && (
                              <button
                                type="button"
                                onClick={() => setActiveCertificate(cert)}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                                style={{ background: 'var(--primary)' }}
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Certificado
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Diagnoses CIE-10 */}
                        <div className="flex flex-wrap gap-1.5">
                          {ev.diagnosticos.map((dx, i) => (
                            <span
                              key={`${dx.code}-${i}`}
                              className="text-[11px] px-2.5 py-1 rounded-lg border font-medium"
                              style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                            >
                              <strong className="mono mr-1" style={{ color: 'var(--primary)' }}>
                                {dx.code}
                              </strong>
                              {dx.description}
                              {dx.relatedToWork && (
                                <span className="ml-1.5 text-[10px] font-bold text-amber-600">
                                  (Laboral)
                                </span>
                              )}
                            </span>
                          ))}
                        </div>

                        {/* Vitals & Recommendations */}
                        <div
                          className="rounded-xl p-3 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2"
                          style={{ background: 'var(--background)' }}
                        >
                          <div>
                            <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                              Signos Vitales · Exámenes ({ev.resultadosExamenes.length})
                            </span>
                            <p className="mono text-[11px] mt-0.5">
                              TA {ev.signosVitales.presionArterial} · FC {ev.signosVitales.frecuenciaCardiaca} ·
                              IMC {ev.signosVitales.imc}
                            </p>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--muted-foreground)' }}>
                              Recomendaciones
                            </span>
                            <p className="text-[11px] mt-0.5 line-clamp-2">{ev.recomendaciones}</p>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </>
          ) : (
            <div
              className="rounded-2xl border p-12 text-center text-sm"
              style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}
            >
              Selecciona un colaborador de la lista para visualizar su Historia Clínica Ocupacional.
            </div>
          )}
        </div>
      </div>

      {/* FEMO Modal */}
      {femoModalState && femoModalCol && femoModalComp && (
        <FemoFormModal
          collaborator={femoModalCol}
          company={femoModalComp}
          currentUser={currentUser}
          initialEvaluationType={femoModalState.evalType}
          linkedOrder={femoModalState.linkedOrder}
          existingFemo={femoModalState.existingFemo}
          onClose={() => setFemoModalState(null)}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
        />
      )}

      {/* Printable Certificate Modal */}
      {activeCertificate && (
        <CertificateModal
          certificate={activeCertificate}
          onClose={() => setActiveCertificate(null)}
        />
      )}

      {/* Printable Official FEMO A4 Modal */}
      {printingFemo && selectedCol && selectedComp && (
        <FemoPrintModal
          evaluation={printingFemo}
          collaborator={selectedCol}
          company={selectedComp}
          onClose={() => setPrintingFemo(null)}
        />
      )}

      {/* Subtle shortcut badge if user wants to inspect all certificates */}
      {db.certificates.length > 0 && (
        <div className="hidden">
          <FileCheck2 />
        </div>
      )}
    </div>
  )
}
