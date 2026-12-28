import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileDown,
  Plus,
  Printer,
  Search,
} from 'lucide-react'
import {
  APTITUDE_META,
  calculateAge,
  EVALUATION_TYPE_META,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
} from '@/domain/catalogs'
import type {
  AptitudeCertificate,
  EvaluationType,
  ExamOrder,
  ExternalConsultationRecord,
  FemoEvaluation,
  UserAccount,
  VaccinationRecord,
  WorkAccidentRecord,
} from '@/domain/types'
import { CertificateModal } from '@/features/aptitude-certificates/CertificateModal'
import { loadSignatureConfig } from '@/features/signatures/DoctorSignatureBox'
import {
  DayOneAntecedentsBanner,
  ExternalConsultationModal,
  VaccinationModal,
  WorkAccidentModal,
} from '@/features/medical-records/components/ClinicalHistoryRecordsModals'
import {
  ClinicalRecordPrintModal,
  type PrintableClinicalRecord,
} from '@/features/medical-records/components/ClinicalRecordPrintModal'
import { FemoFormModal } from '@/features/medical-records/components/FemoFormModal'
import { FemoPrintModal } from '@/features/medical-records/components/FemoPrintModal'
import { InformedConsentModal } from '@/features/medical-records/components/InformedConsentModal'
import { PrescriptionModal } from '@/features/medical-records/components/PrescriptionModal'
import {
  generateOfficialCertHcu081Pdf,
  generateOfficialFemo123Pdf,
  generateOfficialHcu002Pdf,
  generateOfficialHcu083Pdf,
  generateOfficialLopdpAuthPdf,
} from '@/features/medical-records/pdf/mspOfficialPdfTemplates'
import { triggerPdfDownload } from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp, useApp } from '@/app/providers/AppContext'

type OptionWindowId =
  | 'INGRESO'
  | 'PERIODICO'
  | 'REINTEGRO'
  | 'RETIRO'
  | 'ACCIDENTES'
  | 'VACUNACIONES'
  | 'CONSULTA_EXTERNA'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
}

export function ClinicalHistoryView({ currentUser, initialCompanyId }: Props) {
  const { db, notify } = useApp()

  const [selectedColId, setSelectedColId] = useState<string | null>(null)
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'ALL' | OptionWindowId>('ALL')

  // Directory filters
  const [historyScope, setHistoryScope] = useState<'TODOS' | 'CON_HISTORIAL'>('TODOS')
  const [directoryGroup, setDirectoryGroup] = useState<'ACTIVOS' | 'RETIRADOS'>('ACTIVOS')
  const [search, setSearch] = useState('')

  // Discreet dropdowns in patient header
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false)
  const [newAttentionMenuOpen, setNewAttentionMenuOpen] = useState(false)

  // Clinical Form & Print Modals
  const [femoModalState, setFemoModalState] = useState<{
    collaboratorId: string
    evalType: EvaluationType
    linkedOrder?: ExamOrder
    existingFemo?: FemoEvaluation
  } | null>(null)
  const [accidentModalOpen, setAccidentModalOpen] = useState(false)
  const [editingAccident, setEditingAccident] = useState<WorkAccidentRecord | null>(null)
  const [vaccineModalOpen, setVaccineModalOpen] = useState(false)
  const [editingVaccine, setEditingVaccine] = useState<VaccinationRecord | null>(null)
  const [consultationModalOpen, setConsultationModalOpen] = useState(false)
  const [editingConsultation, setEditingConsultation] = useState<ExternalConsultationRecord | null>(
    null,
  )
  const [consultationInitialMode, setConsultationInitialMode] = useState<
    'CONSULTA_GENERAL' | 'ESPECIALIDAD'
  >('CONSULTA_GENERAL')
  const [activeCertificate, setActiveCertificate] = useState<AptitudeCertificate | null>(null)
  const [printingFemo, setPrintingFemo] = useState<FemoEvaluation | null>(null)
  const [printingRecord, setPrintingRecord] = useState<PrintableClinicalRecord | null>(null)
  const [activePrescription, setActivePrescription] = useState<ExternalConsultationRecord | null>(
    null,
  )
  const [consentModalOpen, setConsentModalOpen] = useState(false)
  const [downloadingMspCode, setDownloadingMspCode] = useState<string | null>(null)

  useEffect(() => {
    if (selectedColId && initialCompanyId) {
      const col = db.collaborators.find(c => c.id === selectedColId)
      if (col && col.companyId !== initialCompanyId) {
        setSelectedColId(null)
        setHistoryTypeFilter('ALL')
      }
    }
  }, [initialCompanyId, selectedColId, db.collaborators])

  const recordsSummaryByCol = useMemo(() => {
    const map = new Map<
      string,
      {
        femo: number
        accidents: number
        vaccines: number
        consultations: number
        total: number
        lastDate?: string
      }
    >()
    const bump = (
      colId: string,
      field: 'femo' | 'accidents' | 'vaccines' | 'consultations',
      date?: string,
    ) => {
      const cur = map.get(colId) ?? {
        femo: 0,
        accidents: 0,
        vaccines: 0,
        consultations: 0,
        total: 0,
      }
      cur[field] += 1
      cur.total += 1
      if (date && (!cur.lastDate || date > cur.lastDate)) cur.lastDate = date
      map.set(colId, cur)
    }

    for (const e of db.evaluations) bump(e.collaboratorId, 'femo', e.evaluationDate)
    for (const a of db.workAccidents ?? []) bump(a.collaboratorId, 'accidents', a.eventDate)
    for (const v of db.vaccinations ?? []) bump(v.collaboratorId, 'vaccines', v.date)
    for (const c of db.externalConsultations ?? []) bump(c.collaboratorId, 'consultations', c.date)
    return map
  }, [db.evaluations, db.workAccidents, db.vaccinations, db.externalConsultations])

  const allowedCompanies = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [currentUser, db.companies],
  )
  const allowedCompanyIdSet = useMemo(
    () => new Set(allowedCompanies.map(c => c.id)),
    [allowedCompanies],
  )

  const companyCollaborators = useMemo(
    () =>
      db.collaborators.filter(
        c =>
          allowedCompanyIdSet.has(c.companyId) &&
          (initialCompanyId ? c.companyId === initialCompanyId : true),
      ),
    [db.collaborators, initialCompanyId, allowedCompanyIdSet],
  )

  const collaboratorsInGroup = useMemo(
    () =>
      companyCollaborators.filter(c =>
        directoryGroup === 'RETIRADOS'
          ? c.estadoLaboral === 'RETIRADO'
          : c.estadoLaboral !== 'RETIRADO',
      ),
    [companyCollaborators, directoryGroup],
  )

  const withHistoryCount = useMemo(
    () =>
      collaboratorsInGroup.filter(c => {
        const sum = recordsSummaryByCol.get(c.id)
        return Boolean(sum && sum.total > 0)
      }).length,
    [collaboratorsInGroup, recordsSummaryByCol],
  )

  const directoryCollaborators = useMemo(() => {
    return collaboratorsInGroup
      .filter(c => {
        if (historyScope === 'TODOS') return true
        const sum = recordsSummaryByCol.get(c.id)
        return Boolean(sum && sum.total > 0)
      })
      .filter(c => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        return (
          `${c.nombres} ${c.apellidos}`.toLowerCase().includes(q) ||
          c.cedula.includes(q) ||
          c.puestoTrabajo.toLowerCase().includes(q)
        )
      })
  }, [collaboratorsInGroup, historyScope, recordsSummaryByCol, search])

  const selectedCol = selectedColId
    ? db.collaborators.find(c => c.id === selectedColId && allowedCompanyIdSet.has(c.companyId)) ??
      null
    : null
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

  const colAccidents = useMemo(() => {
    if (!selectedCol) return []
    return (db.workAccidents ?? []).filter(a => a.collaboratorId === selectedCol.id)
  }, [db.workAccidents, selectedCol])

  const colVaccinations = useMemo(() => {
    if (!selectedCol) return []
    return (db.vaccinations ?? []).filter(v => v.collaboratorId === selectedCol.id)
  }, [db.vaccinations, selectedCol])

  const colConsultations = useMemo(() => {
    if (!selectedCol) return []
    return (db.externalConsultations ?? []).filter(c => c.collaboratorId === selectedCol.id)
  }, [db.externalConsultations, selectedCol])

  const femoModalCol = femoModalState
    ? db.collaborators.find(c => c.id === femoModalState.collaboratorId)
    : null
  const femoModalComp = femoModalCol
    ? db.companies.find(c => c.id === femoModalCol.companyId)
    : null

  const activeCompanyObj =
    initialCompanyId && allowedCompanyIdSet.has(initialCompanyId)
      ? db.companies.find(c => c.id === initialCompanyId)
      : allowedCompanies[0]

  /* ═══════════════════════════════════════════════════════════════════════════
     VIEW 1: CLEAN PATIENT DIRECTORY
     ═══════════════════════════════════════════════════════════════════════════ */
  if (!selectedCol || !selectedComp) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
              Historial clínico
            </h1>
            {activeCompanyObj && (
              <span
                className="text-xs font-medium px-2.5 py-0.5 rounded-md border"
                style={{
                  background: 'var(--card)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted-foreground)',
                }}
              >
                {getCompanyDisplayName(activeCompanyObj)}
              </span>
            )}
          </div>
        </div>

        {/* Clean Filters Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg border"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setHistoryScope('TODOS')}
                className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors"
                style={{
                  background: historyScope === 'TODOS' ? 'var(--primary)' : 'transparent',
                  color:
                    historyScope === 'TODOS'
                      ? 'var(--primary-foreground)'
                      : 'var(--muted-foreground)',
                }}
              >
                Todos ({collaboratorsInGroup.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryScope('CON_HISTORIAL')}
                className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors"
                style={{
                  background: historyScope === 'CON_HISTORIAL' ? 'var(--primary)' : 'transparent',
                  color:
                    historyScope === 'CON_HISTORIAL'
                      ? 'var(--primary-foreground)'
                      : 'var(--muted-foreground)',
                }}
              >
                Con atenciones ({withHistoryCount})
              </button>
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg border"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setDirectoryGroup('ACTIVOS')}
                className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors"
                style={{
                  background: directoryGroup === 'ACTIVOS' ? 'var(--muted)' : 'transparent',
                  color:
                    directoryGroup === 'ACTIVOS' ? 'var(--foreground)' : 'var(--muted-foreground)',
                }}
              >
                Activos
              </button>
              <button
                type="button"
                onClick={() => setDirectoryGroup('RETIRADOS')}
                className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors"
                style={{
                  background: directoryGroup === 'RETIRADOS' ? 'var(--muted)' : 'transparent',
                  color:
                    directoryGroup === 'RETIRADOS'
                      ? 'var(--foreground)'
                      : 'var(--muted-foreground)',
                }}
              >
                Retirados
              </button>
            </div>
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted-foreground)' }}
            />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nombre, cédula o cargo..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border text-xs outline-none focus:border-[#1e3a8a]"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            />
          </div>
        </div>

        {/* Clean Patient Table */}
        {directoryCollaborators.length === 0 ? (
          <div
            className="rounded-xl border p-10 text-center text-xs"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--border)',
              color: 'var(--muted-foreground)',
            }}
          >
            No se encontraron colaboradores en este filtro.
          </div>
        ) : (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px] font-medium"
                    style={{
                      background: 'var(--muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    <th className="py-3 px-4">HC / Cédula</th>
                    <th className="py-3 px-3">Paciente</th>
                    <th className="py-3 px-3">Puesto y área</th>
                    <th className="py-3 px-3">Atenciones</th>
                    <th className="py-3 px-3">Última fecha</th>
                    <th className="py-3 px-4 text-right">Expediente</th>
                  </tr>
                </thead>
                <tbody>
                  {directoryCollaborators.map(col => {
                    const readyOrder = db.examOrders.find(
                      o => o.collaboratorId === col.id && o.status === 'LISTO_PARA_MEDICO',
                    )
                    const summary = recordsSummaryByCol.get(col.id) ?? {
                      femo: 0,
                      accidents: 0,
                      vaccines: 0,
                      consultations: 0,
                      total: 0,
                    }
                    return (
                      <tr
                        key={col.id}
                        onClick={() => {
                          setSelectedColId(col.id)
                          setHistoryTypeFilter('ALL')
                        }}
                        className="border-b last:border-b-0 transition-colors hover:bg-[var(--muted)]/50 cursor-pointer"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <td className="py-3.5 px-4 mono font-medium">{col.cedula}</td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm">
                              {col.nombres} {col.apellidos}
                            </span>
                            {readyOrder && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Exámenes listos
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-medium">{col.puestoTrabajo}</p>
                          <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                            {col.area}
                          </p>
                        </td>
                        <td className="py-3.5 px-3" style={{ color: 'var(--muted-foreground)' }}>
                          {summary.total === 0
                            ? 'Sin registros'
                            : `${summary.total} atención(es)`}
                        </td>
                        <td
                          className="py-3.5 px-3 mono text-[11px]"
                          style={{ color: 'var(--muted-foreground)' }}
                        >
                          {summary.lastDate ?? '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span
                            className="inline-flex items-center gap-1 text-xs font-medium"
                            style={{ color: 'var(--primary)' }}
                          >
                            Abrir
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    )
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     VIEW 2: CLEAN PATIENT CLINICAL EXPEDIENTE
     ═══════════════════════════════════════════════════════════════════════════ */
  function startNewAttention(
    kind:
      | 'INGRESO'
      | 'PERIODICO'
      | 'REINTEGRO'
      | 'RETIRO'
      | 'CONSULTA_GENERAL'
      | 'ESPECIALIDAD'
      | 'VACUNACIONES'
      | 'ACCIDENTES',
  ) {
    if (!selectedCol) return
    setNewAttentionMenuOpen(false)
    if (
      kind === 'INGRESO' ||
      kind === 'PERIODICO' ||
      kind === 'REINTEGRO' ||
      kind === 'RETIRO'
    ) {
      const matchingOpenOrder = colOrders.find(
        o => o.evaluationType === kind && o.status !== 'EVALUADO_CON_CERTIFICADO',
      )
      setFemoModalState({
        collaboratorId: selectedCol.id,
        evalType: kind,
        linkedOrder: matchingOpenOrder,
      })
    } else if (kind === 'CONSULTA_GENERAL' || kind === 'ESPECIALIDAD') {
      setEditingConsultation(null)
      setConsultationInitialMode(kind)
      setConsultationModalOpen(true)
    } else if (kind === 'VACUNACIONES') {
      setEditingVaccine(null)
      setVaccineModalOpen(true)
    } else if (kind === 'ACCIDENTES') {
      setEditingAccident(null)
      setAccidentModalOpen(true)
    }
  }

  const openOrders = colOrders.filter(o => o.status !== 'EVALUADO_CON_CERTIFICADO')

  type UnifiedAttentionItem =
    | { kind: 'FEMO'; category: EvaluationType; date: string; id: string; data: FemoEvaluation }
    | {
        kind: 'ACCIDENTE'
        category: 'ACCIDENTES'
        date: string
        id: string
        data: (typeof colAccidents)[number]
      }
    | {
        kind: 'VACUNA'
        category: 'VACUNACIONES'
        date: string
        id: string
        data: (typeof colVaccinations)[number]
      }
    | {
        kind: 'CONSULTA'
        category: 'CONSULTA_EXTERNA'
        date: string
        id: string
        data: (typeof colConsultations)[number]
      }

  const allAttentionItems: UnifiedAttentionItem[] = [
    ...colEvaluations.map(ev => ({
      kind: 'FEMO' as const,
      category: ev.evaluationType,
      date: ev.evaluationDate,
      id: ev.id,
      data: ev,
    })),
    ...colAccidents.map(acc => ({
      kind: 'ACCIDENTE' as const,
      category: 'ACCIDENTES' as const,
      date: acc.eventDate,
      id: acc.id,
      data: acc,
    })),
    ...colVaccinations.map(vac => ({
      kind: 'VACUNA' as const,
      category: 'VACUNACIONES' as const,
      date: vac.date,
      id: vac.id,
      data: vac,
    })),
    ...colConsultations.map(cons => ({
      kind: 'CONSULTA' as const,
      category: 'CONSULTA_EXTERNA' as const,
      date: cons.date,
      id: cons.id,
      data: cons,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const filteredAttentionItems =
    historyTypeFilter === 'ALL'
      ? allAttentionItems
      : allAttentionItems.filter(item => item.category === historyTypeFilter)

  const categoryLabels: Record<OptionWindowId, string> = {
    INGRESO: 'Evaluación de ingreso',
    PERIODICO: 'Evaluación periódica',
    REINTEGRO: 'Evaluación de reintegro',
    RETIRO: 'Evaluación de retiro',
    ACCIDENTES: 'Accidente laboral',
    VACUNACIONES: 'Vacunación',
    CONSULTA_EXTERNA: 'Consulta médica',
  }

  const categoryFilterPills: { id: 'ALL' | OptionWindowId; label: string; count: number }[] = [
    { id: 'ALL', label: 'Todas', count: allAttentionItems.length },
    {
      id: 'INGRESO',
      label: 'Ingreso',
      count: colEvaluations.filter(e => e.evaluationType === 'INGRESO').length,
    },
    {
      id: 'PERIODICO',
      label: 'Periódico',
      count: colEvaluations.filter(e => e.evaluationType === 'PERIODICO').length,
    },
    {
      id: 'REINTEGRO',
      label: 'Reintegro',
      count: colEvaluations.filter(e => e.evaluationType === 'REINTEGRO').length,
    },
    {
      id: 'RETIRO',
      label: 'Retiro',
      count: colEvaluations.filter(e => e.evaluationType === 'RETIRO').length,
    },
    { id: 'CONSULTA_EXTERNA', label: 'Consultas', count: colConsultations.length },
    { id: 'VACUNACIONES', label: 'Vacunas', count: colVaccinations.length },
    { id: 'ACCIDENTES', label: 'Accidentes', count: colAccidents.length },
  ]

  async function handleDownloadOfficialMspForm(
    code: 'HCU_123' | 'HCU_081' | 'HCU_002' | 'HCU_083' | 'LOPDP',
  ) {
    if (!selectedCol || !selectedComp) return
    setPdfMenuOpen(false)
    setDownloadingMspCode(code)
    try {
      const cfg = loadSignatureConfig()
      const activeCreds = cfg.mode === 'FIRMA_EC' ? cfg.p12Creds : undefined
      const doctorManualSig = cfg.mode === 'IMAGE' ? cfg.imageDataUrl : undefined
      const signedAtIso = formatEcuadorIsoTimestamp(new Date())
      const medico = {
        name: currentUser.name,
        specialty: currentUser.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
        mspRegistration: currentUser.mspRegistration ?? 'MSP-1024-88914',
      }
      const latestColCert = [...db.certificates]
        .filter(c => c.collaboratorId === selectedCol.id)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate))[0]

      let res: { bytes: Uint8Array; fileName: string; signed: boolean }
      if (code === 'HCU_123') {
        res = await generateOfficialFemo123Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          db,
          evaluation: colEvaluations[0],
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else if (code === 'HCU_081') {
        res = await generateOfficialCertHcu081Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          certificate: latestColCert,
          evaluation: colEvaluations[0],
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else if (code === 'HCU_002') {
        res = await generateOfficialHcu002Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          db,
          consultation: colConsultations[0],
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else if (code === 'HCU_083') {
        res = await generateOfficialHcu083Pdf({
          collaborator: selectedCol,
          company: selectedComp,
          db,
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      } else {
        res = await generateOfficialLopdpAuthPdf({
          collaborator: selectedCol,
          company: selectedComp,
          medico,
          creds: activeCreds,
          doctorManualSignatureDataUrl: doctorManualSig,
          signedAtIso,
        })
      }
      triggerPdfDownload(res.bytes, res.fileName)
    } catch (err) {
      notify(
        'error',
        'No se pudo generar el documento PDF',
        err instanceof Error ? err.message : undefined,
      )
    } finally {
      setDownloadingMspCode(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setSelectedColId(null)
            setHistoryTypeFilter('ALL')
          }}
          className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--muted)]"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Directorio de pacientes</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConsentModalOpen(true)}
            className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--muted)]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            Consentimiento{selectedCol.consentScan ? ' ✓' : ''}
          </button>

          {/* Discreet PDF Exports Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPdfMenuOpen(v => !v)}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--muted)]"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{downloadingMspCode ? 'Generando...' : 'Exportar formato PDF'}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {pdfMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setPdfMenuOpen(false)} />
                <div
                  className="absolute right-0 mt-1.5 w-64 rounded-xl border shadow-lg py-1.5 z-50 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  {(
                    [
                      { id: 'HCU_123', label: 'Ficha ocupacional (HCU-123)' },
                      { id: 'HCU_081', label: 'Certificado de aptitud (HCU-081)' },
                      { id: 'HCU_002', label: 'Consulta externa (HCU-002)' },
                      { id: 'HCU_083', label: 'Registro de vacunas (HCU-083)' },
                      { id: 'LOPDP', label: 'Autorización de datos (LOPDP)' },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void handleDownloadOfficialMspForm(opt.id)}
                      className="w-full px-3.5 py-2 text-left hover:bg-[var(--muted)] cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Clean Primary Action: Nueva atención */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNewAttentionMenuOpen(v => !v)}
              className="px-4 py-1.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--primary)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva atención</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {newAttentionMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNewAttentionMenuOpen(false)}
                />
                <div
                  className="absolute right-0 mt-1.5 w-60 rounded-xl border shadow-lg py-1.5 z-50 text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                >
                  {[
                    { id: 'INGRESO' as const, label: 'Evaluación de ingreso' },
                    { id: 'PERIODICO' as const, label: 'Evaluación periódica' },
                    { id: 'REINTEGRO' as const, label: 'Evaluación de reintegro' },
                    { id: 'RETIRO' as const, label: 'Evaluación de retiro' },
                    { id: 'CONSULTA_GENERAL' as const, label: 'Consulta médica general' },
                    { id: 'ESPECIALIDAD' as const, label: 'Consulta por especialidad' },
                    { id: 'VACUNACIONES' as const, label: 'Vacunación ocupacional' },
                    { id: 'ACCIDENTES' as const, label: 'Accidente laboral' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => startNewAttention(opt.id)}
                      className="w-full px-3.5 py-2 text-left hover:bg-[var(--muted)] cursor-pointer font-medium"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Clean Single Patient Summary Card */}
      <div
        className="rounded-xl border p-5 space-y-4"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg sm:text-xl font-semibold">
                {selectedCol.nombres} {selectedCol.apellidos}
              </h1>
              <span className="mono text-xs" style={{ color: 'var(--muted-foreground)' }}>
                HC {selectedCol.cedula}
              </span>
              <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                · {calculateAge(selectedCol.fechaNacimiento)} años ·{' '}
                {selectedCol.sexo === 'M' ? 'Masculino' : 'Femenino'}
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
              {selectedCol.puestoTrabajo} ({selectedCol.area}) ·{' '}
              {getCompanyDisplayName(selectedComp)} · Ingreso:{' '}
              {selectedCol.fechaIngresoEmpresa || '—'}
            </p>
          </div>
        </div>

        <DayOneAntecedentsBanner
          collaborator={selectedCol}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
        />

        {/* Quick Clean Action Strip (No numbers, no rainbow colors, no prompt text) */}
        <div
          className="pt-3 border-t flex flex-wrap items-center gap-2 text-xs"
          style={{ borderColor: 'var(--border)' }}
        >
          <span className="font-medium mr-1" style={{ color: 'var(--muted-foreground)' }}>
            Registrar:
          </span>
          {(
            [
              { id: 'INGRESO' as const, label: 'Ingreso' },
              { id: 'PERIODICO' as const, label: 'Periódica' },
              { id: 'REINTEGRO' as const, label: 'Reintegro' },
              { id: 'RETIRO' as const, label: 'Retiro' },
              { id: 'CONSULTA_GENERAL' as const, label: 'Consulta médica' },
              { id: 'VACUNACIONES' as const, label: 'Vacunación' },
              { id: 'ACCIDENTES' as const, label: 'Accidente' },
            ] as const
          ).map(btn => (
            <button
              key={btn.id}
              type="button"
              onClick={() => startNewAttention(btn.id)}
              className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors hover:bg-[var(--muted)]"
              style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Subtle Pending Lab Orders Notice */}
      {openOrders.length > 0 && (
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          {openOrders.map(ord => (
            <div
              key={ord.id}
              className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    ord.status === 'LISTO_PARA_MEDICO' ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                <span>
                  <strong>{ord.packageName}</strong> (
                  {EVALUATION_TYPE_META[ord.evaluationType].short}) ·{' '}
                  {ord.items.filter(i => i.status === 'COMPLETADO').length}/{ord.items.length}{' '}
                  exámenes completados
                </span>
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
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Revisar en ficha
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Clean Chronological Clinical Timeline */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 className="text-sm font-semibold">
            Atenciones registradas ({allAttentionItems.length})
          </h2>

          <div className="flex flex-wrap gap-1">
            {categoryFilterPills
              .filter(p => p.id === 'ALL' || p.count > 0)
              .map(pill => {
                const active = historyTypeFilter === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setHistoryTypeFilter(pill.id)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors"
                    style={{
                      background: active ? 'var(--primary)' : 'transparent',
                      color: active ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                    }}
                  >
                    {pill.label} ({pill.count})
                  </button>
                )
              })}
          </div>
        </div>

        {filteredAttentionItems.length === 0 ? (
          <div
            className="px-5 py-10 text-center text-xs"
            style={{ color: 'var(--muted-foreground)' }}
          >
            Sin atenciones registradas en este expediente.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {filteredAttentionItems.map(item => {
              const label = categoryLabels[item.category]

              if (item.kind === 'FEMO') {
                const ev = item.data
                const cert = ev.certificateId
                  ? db.certificates.find(c => c.id === ev.certificateId)
                  : undefined
                const apt = APTITUDE_META[ev.aptitud]
                const dxText = ev.diagnosticos
                  .map(d => `${d.code} ${d.description}`)
                  .join(' · ')
                return (
                  <div
                    key={`femo-${ev.id}`}
                    className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mono font-medium" style={{ color: 'var(--muted-foreground)' }}>
                          {ev.evaluationDate}
                        </span>
                        <span className="font-semibold text-sm">{label}</span>
                        <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--muted-foreground)' }}>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ev.aptitud === 'APTO'
                                ? 'bg-emerald-500'
                                : ev.aptitud === 'NO_APTO'
                                  ? 'bg-red-500'
                                  : 'bg-amber-500'
                            }`}
                          />
                          <span>
                            {ev.evaluationType === 'PERIODICO' ? 'Control periódico' : apt.short}
                          </span>
                        </span>
                        {ev.proximoControlDias && (
                          <span style={{ color: 'var(--muted-foreground)' }}>
                            · Próximo control: {ev.proximoControlDias} días
                          </span>
                        )}
                      </div>
                      <p className="truncate" style={{ color: 'var(--muted-foreground)' }}>
                        {dxText || ev.puestoEvaluado} · {ev.medicoNombre}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setFemoModalState({
                            collaboratorId: selectedCol.id,
                            evalType: ev.evaluationType,
                            existingFemo: ev,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintingFemo(ev)}
                        className="px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Ficha{ev.signedScan ? ' ✓' : ''}</span>
                      </button>
                      {cert && (
                        <button
                          type="button"
                          onClick={() => setActiveCertificate(cert)}
                          className="px-3 py-1.5 rounded-lg font-medium text-white cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          Certificado{cert.signedScan ? ' ✓' : ''}
                        </button>
                      )}
                    </div>
                  </div>
                )
              }

              if (item.kind === 'ACCIDENTE') {
                const acc = item.data
                const cert = acc.certificateId
                  ? db.certificates.find(c => c.id === acc.certificateId)
                  : undefined
                return (
                  <div
                    key={`acc-${acc.id}`}
                    className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mono font-medium" style={{ color: 'var(--muted-foreground)' }}>
                          {acc.eventDate}
                        </span>
                        <span className="font-semibold text-sm">{label}</span>
                        <span style={{ color: 'var(--muted-foreground)' }}>
                          · {acc.tipoLesion} ({acc.parteCuerpo})
                        </span>
                      </div>
                      <p className="truncate" style={{ color: 'var(--muted-foreground)' }}>
                        {acc.descripcionEvento} · Reposo: {acc.diasReposo} día(s)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccident(acc)
                          setAccidentModalOpen(true)
                        }}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintingRecord({ kind: 'ACCIDENTE', record: acc })}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Ficha{acc.signedScan ? ' ✓' : ''}
                      </button>
                      {cert && (
                        <button
                          type="button"
                          onClick={() => setActiveCertificate(cert)}
                          className="px-3 py-1.5 rounded-lg font-medium text-white cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          Certificado
                        </button>
                      )}
                    </div>
                  </div>
                )
              }

              if (item.kind === 'VACUNA') {
                const vac = item.data
                const cert = vac.certificateId
                  ? db.certificates.find(c => c.id === vac.certificateId)
                  : undefined
                return (
                  <div
                    key={`vac-${vac.id}`}
                    className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mono font-medium" style={{ color: 'var(--muted-foreground)' }}>
                          {vac.date}
                        </span>
                        <span className="font-semibold text-sm">{vac.vacunaNombre}</span>
                        <span style={{ color: 'var(--muted-foreground)' }}>
                          · {vac.dosis.replace(/_/g, ' ')} · Lote {vac.lote}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVaccine(vac)
                          setVaccineModalOpen(true)
                        }}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintingRecord({ kind: 'VACUNA', record: vac })}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Registro{vac.signedScan ? ' ✓' : ''}
                      </button>
                      {cert && (
                        <button
                          type="button"
                          onClick={() => setActiveCertificate(cert)}
                          className="px-3 py-1.5 rounded-lg font-medium text-white cursor-pointer"
                          style={{ background: 'var(--primary)' }}
                        >
                          Certificado
                        </button>
                      )}
                    </div>
                  </div>
                )
              }

              const cons = item.data
              const cert = cons.certificateId
                ? db.certificates.find(c => c.id === cons.certificateId)
                : undefined
              return (
                <div
                  key={`cons-${cons.id}`}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono font-medium" style={{ color: 'var(--muted-foreground)' }}>
                        {cons.date}
                      </span>
                      <span className="font-semibold text-sm">{cons.especialidad}</span>
                      <span style={{ color: 'var(--muted-foreground)' }}>
                        · {cons.motivoConsulta}
                      </span>
                    </div>
                    <p className="truncate" style={{ color: 'var(--muted-foreground)' }}>
                      {cons.tratamientoReceta} · {cons.medicoNombre}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingConsultation(cons)
                        setConsultationInitialMode(cons.tipoAtencion)
                        setConsultationModalOpen(true)
                      }}
                      className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintingRecord({ kind: 'CONSULTA', record: cons })}
                      className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      Ficha{cons.signedScan ? ' ✓' : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePrescription(cons)}
                      className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer hover:bg-[var(--muted)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      Receta
                    </button>
                    {cert && (
                      <button
                        type="button"
                        onClick={() => setActiveCertificate(cert)}
                        className="px-3 py-1.5 rounded-lg font-medium text-white cursor-pointer"
                        style={{ background: 'var(--primary)' }}
                      >
                        Certificado
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* MODALS */}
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
          onFemoSaved={femo => setPrintingFemo(femo)}
        />
      )}

      {accidentModalOpen && (
        <WorkAccidentModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
          existingRecord={editingAccident ?? undefined}
          onClose={() => {
            setAccidentModalOpen(false)
            setEditingAccident(null)
          }}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => setPrintingRecord({ kind: 'ACCIDENTE', record })}
        />
      )}

      {vaccineModalOpen && (
        <VaccinationModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
          existingRecord={editingVaccine ?? undefined}
          onClose={() => {
            setVaccineModalOpen(false)
            setEditingVaccine(null)
          }}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => setPrintingRecord({ kind: 'VACUNA', record })}
        />
      )}

      {consultationModalOpen && (
        <ExternalConsultationModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          evaluations={colEvaluations}
          accidentsCount={colAccidents.length}
          vaccinesCount={colVaccinations.length}
          consultationsCount={colConsultations.length}
          initialTipoAtencion={consultationInitialMode}
          existingRecord={editingConsultation ?? undefined}
          onClose={() => {
            setConsultationModalOpen(false)
            setEditingConsultation(null)
          }}
          onCertificateEmitted={cert => setActiveCertificate(cert)}
          onRecordCreated={record => setPrintingRecord({ kind: 'CONSULTA', record })}
        />
      )}

      {activeCertificate && (
        <CertificateModal
          certificate={activeCertificate}
          onClose={() => setActiveCertificate(null)}
        />
      )}

      {printingFemo && (
        <FemoPrintModal
          evaluation={printingFemo}
          collaborator={selectedCol}
          company={selectedComp}
          linkedCertificate={
            printingFemo.evaluationType !== 'PERIODICO' && printingFemo.certificateId
              ? db.certificates.find(c => c.id === printingFemo.certificateId)
              : undefined
          }
          onOpenCertificate={cert => {
            setPrintingFemo(null)
            setActiveCertificate(cert)
          }}
          onClose={() => setPrintingFemo(null)}
        />
      )}

      {printingRecord && (
        <ClinicalRecordPrintModal
          item={printingRecord}
          collaborator={selectedCol}
          company={selectedComp}
          linkedCertificate={
            printingRecord.record.certificateId
              ? db.certificates.find(c => c.id === printingRecord.record.certificateId)
              : undefined
          }
          onOpenCertificate={cert => {
            setPrintingRecord(null)
            setActiveCertificate(cert)
          }}
          onOpenPrescription={cons => {
            setPrintingRecord(null)
            setActivePrescription(cons)
          }}
          onClose={() => setPrintingRecord(null)}
        />
      )}

      {activePrescription && (
        <PrescriptionModal
          consultation={activePrescription}
          collaborator={selectedCol}
          company={selectedComp}
          onClose={() => setActivePrescription(null)}
        />
      )}

      {consentModalOpen && (
        <InformedConsentModal
          collaborator={selectedCol}
          company={selectedComp}
          currentUser={currentUser}
          onClose={() => setConsentModalOpen(false)}
        />
      )}
    </div>
  )
}
