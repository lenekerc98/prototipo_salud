import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  HeartPulse,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  APTITUDE_META,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
  isCompanyScopedRole,
} from '@/domain/catalogs'
import { evaluateExamResult, evaluateVitalSignsAlerts } from '@/domain/examEvaluator'
import type { Collaborator, Company, ExamAlertLevel, UserAccount, VitalSigns } from '@/domain/types'
import { useApp } from '@/app/providers/AppContext'

type OptionCategory =
  | 'ALL'
  | 'INGRESO'
  | 'PERIODICO'
  | 'REINTEGRO'
  | 'RETIRO'
  | 'ACCIDENTES'
  | 'ATENCIONES'

type IndicatorId =
  | 'GLUCOSA'
  | 'COLESTEROL'
  | 'PRESION_ARTERIAL'
  | 'IMC'
  | 'HEMOGLOBINA'
  | 'HEPATICO_RENAL'
  | 'SENSORIAL_RESP'

interface IndicatorFinding {
  indicatorId: IndicatorId
  indicatorName: string
  level: Exclude<ExamAlertLevel, 'PENDIENTE'>
  rawValue: string
  detail: string
  date: string
}

interface AttendedRow {
  id: string
  collaborator: Collaborator
  company?: Company
  option: Exclude<OptionCategory, 'ALL'>
  optionLabel: string
  date: string
  folio: string
  summary: string
}

interface IndicatorSummary {
  id: IndicatorId
  title: string
  subtitle: string
  totalEvaluated: number
  bajo: number
  normal: number
  medio: number
  alto: number
}

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
}

const INDICATOR_META: Record<IndicatorId, { title: string; subtitle: string }> = {
  GLUCOSA: {
    title: 'Azúcar / Glucosa en Ayunas',
    subtitle: 'LAB-002 · Bajo <70 · Normal 70–99 · Medio 100–125 · Alto ≥126 mg/dL',
  },
  COLESTEROL: {
    title: 'Colesterol y Triglicéridos',
    subtitle: 'LAB-003 · Perfil Lipídico · Normal · Limítrofe (Medio) · Dislipidemia (Alto)',
  },
  PRESION_ARTERIAL: {
    title: 'Presión Arterial (TA)',
    subtitle: 'Signos Vitales · Hipotensión (Bajo) · Normal · Elevada (Medio) · HTA ≥140/90 (Alto)',
  },
  IMC: {
    title: 'IMC / Estado Nutricional',
    subtitle: 'Antropometría · Bajo peso <18.5 · Normal · Sobrepeso 25–29.9 · Obesidad ≥30',
  },
  HEMOGLOBINA: {
    title: 'Hemoglobina / Biometría',
    subtitle: 'LAB-001 · Anemia (Bajo <12) · Normal · Serie blanca (Medio) · Elevada (Alto)',
  },
  HEPATICO_RENAL: {
    title: 'Perfil Hepático y Renal',
    subtitle: 'LAB-004 / LAB-005 · Transaminasas (TGO/TGP), Creatinina y Urea',
  },
  SENSORIAL_RESP: {
    title: 'Audiometría, Espirometría y Visión',
    subtitle: 'AUD-001 / RES-001 / OFT-001 · Vigilancia auditiva, pulmonar y visual',
  },
}

const SEVERITY_RANK: Record<Exclude<ExamAlertLevel, 'PENDIENTE'>, number> = {
  ALTO: 4,
  BAJO: 3,
  MEDIO: 2,
  NORMAL: 1,
}

export function MedicalEpidemiologyDashboard({ currentUser, initialCompanyId }: Props) {
  const { db, recordThFollowUpNotice, notify } = useApp()

  const [scope, setScope] = useState<'ACTIVE_COMPANY' | 'ALL'>(
    initialCompanyId ? 'ACTIVE_COMPANY' : 'ALL',
  )
  const [selectedOption, setSelectedOption] = useState<OptionCategory>('ALL')
  const [selectedIndicator, setSelectedIndicator] = useState<'ALL' | IndicatorId>('ALL')
  const [severityFilter, setSeverityFilter] = useState<'ALTERADOS' | 'ALTO' | 'MEDIO' | 'BAJO'>(
    'ALTERADOS',
  )
  const [searchFindings, setSearchFindings] = useState('')
  const [searchAttended, setSearchAttended] = useState('')

  // Modal: Communicate confidentially to TH (RRHH)
  const [thModalTarget, setThModalTarget] = useState<{
    collaborator: Collaborator
    company?: Company
    findings: IndicatorFinding[]
  } | null>(null)
  const [thCustomMessage, setThCustomMessage] = useState('')

  const allowedCompanies = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [currentUser, db.companies],
  )
  const allowedCompanyIdSet = useMemo(
    () => new Set(allowedCompanies.map(c => c.id)),
    [allowedCompanies],
  )

  const activeCompanyObj =
    initialCompanyId && allowedCompanyIdSet.has(initialCompanyId)
      ? db.companies.find(c => c.id === initialCompanyId)
      : allowedCompanies[0]

  const scopedCollaborators = useMemo(() => {
    return db.collaborators.filter(
      c =>
        allowedCompanyIdSet.has(c.companyId) &&
        (scope === 'ACTIVE_COMPANY' && activeCompanyObj
          ? c.companyId === activeCompanyObj.id
          : true),
    )
  }, [db.collaborators, scope, activeCompanyObj, allowedCompanyIdSet])

  const scopedColIdSet = useMemo(
    () => new Set(scopedCollaborators.map(c => c.id)),
    [scopedCollaborators],
  )

  const colMap = useMemo(
    () => new Map(db.collaborators.map(c => [c.id, c])),
    [db.collaborators],
  )
  const compMap = useMemo(() => new Map(db.companies.map(c => [c.id, c])), [db.companies])

  /* ═══════════════════════════════════════════════════════════════════════════
     1. ATTENDED COLLABORATORS ACROSS ALL 6 OPTIONS
     ═══════════════════════════════════════════════════════════════════════════ */
  const attendedRows = useMemo<AttendedRow[]>(() => {
    const rows: AttendedRow[] = []

    for (const ev of db.evaluations) {
      if (!scopedColIdSet.has(ev.collaboratorId)) continue
      const col = colMap.get(ev.collaboratorId)
      if (!col) continue
      const optMap: Record<typeof ev.evaluationType, { opt: Exclude<OptionCategory, 'ALL'>; lbl: string }> = {
        INGRESO: { opt: 'INGRESO', lbl: '1. Ingreso' },
        PERIODICO: { opt: 'PERIODICO', lbl: '2. Periódico' },
        REINTEGRO: { opt: 'REINTEGRO', lbl: '3. Reintegro' },
        RETIRO: { opt: 'RETIRO', lbl: '4. Retiro' },
      }
      rows.push({
        id: `ev-${ev.id}`,
        collaborator: col,
        company: compMap.get(col.companyId),
        option: optMap[ev.evaluationType].opt,
        optionLabel: optMap[ev.evaluationType].lbl,
        date: ev.evaluationDate,
        folio: ev.folio,
        summary:
          ev.evaluationType === 'PERIODICO'
            ? 'Historia Clínica Periódica'
            : APTITUDE_META[ev.aptitud].label,
      })
    }

    for (const acc of db.workAccidents ?? []) {
      if (!scopedColIdSet.has(acc.collaboratorId)) continue
      const col = colMap.get(acc.collaboratorId)
      if (!col) continue
      rows.push({
        id: `acc-${acc.id}`,
        collaborator: col,
        company: compMap.get(col.companyId),
        option: 'ACCIDENTES',
        optionLabel: '5. Accidente Laboral',
        date: acc.eventDate,
        folio: acc.folio,
        summary: `${acc.tipoLesion} · ${acc.diasReposo} d reposo`,
      })
    }

    for (const vac of db.vaccinations ?? []) {
      if (!scopedColIdSet.has(vac.collaboratorId)) continue
      const col = colMap.get(vac.collaboratorId)
      if (!col) continue
      rows.push({
        id: `vac-${vac.id}`,
        collaborator: col,
        company: compMap.get(col.companyId),
        option: 'ATENCIONES',
        optionLabel: '6. Atención · Vacunación',
        date: vac.date,
        folio: vac.folio,
        summary: `${vac.vacunaNombre} (${vac.dosis.replace(/_/g, ' ')})`,
      })
    }

    for (const cons of db.externalConsultations ?? []) {
      if (!scopedColIdSet.has(cons.collaboratorId)) continue
      const col = colMap.get(cons.collaboratorId)
      if (!col) continue
      rows.push({
        id: `cons-${cons.id}`,
        collaborator: col,
        company: compMap.get(col.companyId),
        option: 'ATENCIONES',
        optionLabel: `6. Atención · ${cons.especialidad}`,
        date: cons.date,
        folio: cons.folio,
        summary: cons.motivoConsulta,
      })
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date))
  }, [
    db.evaluations,
    db.workAccidents,
    db.vaccinations,
    db.externalConsultations,
    scopedColIdSet,
    colMap,
    compMap,
  ])

  const optionCards = useMemo(() => {
    const uniqueColsFor = (opt: Exclude<OptionCategory, 'ALL'>) =>
      new Set(attendedRows.filter(r => r.option === opt).map(r => r.collaborator.id)).size
    const totalCountFor = (opt: Exclude<OptionCategory, 'ALL'>) =>
      attendedRows.filter(r => r.option === opt).length
    const vacCount = (db.vaccinations ?? []).filter(v => scopedColIdSet.has(v.collaboratorId)).length
    const consCount = (db.externalConsultations ?? []).filter(c =>
      scopedColIdSet.has(c.collaboratorId),
    ).length
    const totalPayroll = scopedCollaborators.length || 1

    return [
      {
        id: 'INGRESO' as const,
        title: '1. Ingreso',
        count: totalCountFor('INGRESO'),
        people: uniqueColsFor('INGRESO'),
        pct: Math.round((uniqueColsFor('INGRESO') / totalPayroll) * 100),
        icon: UserPlus,
        color: '#00529b',
        bg: 'rgba(0, 82, 155, 0.09)',
      },
      {
        id: 'PERIODICO' as const,
        title: '2. Periódico',
        count: totalCountFor('PERIODICO'),
        people: uniqueColsFor('PERIODICO'),
        pct: Math.round((uniqueColsFor('PERIODICO') / totalPayroll) * 100),
        icon: Calendar,
        color: '#7c3aed',
        bg: 'rgba(124, 58, 237, 0.09)',
      },
      {
        id: 'REINTEGRO' as const,
        title: '3. Reintegro',
        count: totalCountFor('REINTEGRO'),
        people: uniqueColsFor('REINTEGRO'),
        pct: Math.round((uniqueColsFor('REINTEGRO') / totalPayroll) * 100),
        icon: RefreshCw,
        color: '#d97706',
        bg: 'rgba(217, 119, 6, 0.11)',
      },
      {
        id: 'RETIRO' as const,
        title: '4. Retiro',
        count: totalCountFor('RETIRO'),
        people: uniqueColsFor('RETIRO'),
        pct: Math.round((uniqueColsFor('RETIRO') / totalPayroll) * 100),
        icon: LogOut,
        color: '#475569',
        bg: 'rgba(71, 85, 105, 0.12)',
      },
      {
        id: 'ACCIDENTES' as const,
        title: '5. Accidentes Lab.',
        count: totalCountFor('ACCIDENTES'),
        people: uniqueColsFor('ACCIDENTES'),
        pct: Math.round((uniqueColsFor('ACCIDENTES') / totalPayroll) * 100),
        icon: ShieldAlert,
        color: '#dc2626',
        bg: 'rgba(220, 38, 38, 0.09)',
      },
      {
        id: 'ATENCIONES' as const,
        title: '6. Atenciones Méd.',
        count: totalCountFor('ATENCIONES'),
        people: uniqueColsFor('ATENCIONES'),
        pct: Math.round((uniqueColsFor('ATENCIONES') / totalPayroll) * 100),
        sub: `${vacCount} Vac. · ${consCount} Cons.`,
        icon: ClipboardList,
        color: '#0d9488',
        bg: 'rgba(13, 148, 136, 0.10)',
      },
    ]
  }, [attendedRows, db.vaccinations, db.externalConsultations, scopedColIdSet, scopedCollaborators.length])

  const filteredAttendedRows = useMemo(() => {
    return attendedRows
      .filter(r => (selectedOption === 'ALL' ? true : r.option === selectedOption))
      .filter(r => {
        const q = searchAttended.toLowerCase().trim()
        if (!q) return true
        return (
          `${r.collaborator.nombres} ${r.collaborator.apellidos}`.toLowerCase().includes(q) ||
          r.collaborator.cedula.includes(q) ||
          r.folio.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q)
        )
      })
  }, [attendedRows, selectedOption, searchAttended])

  /* ═══════════════════════════════════════════════════════════════════════════
     2. CLINICAL & LAB BIOMARKERS (% BAJO / NORMAL / MEDIO / ALTO)
     ═══════════════════════════════════════════════════════════════════════════ */
  const { indicatorSummaries, collaboratorFindings } = useMemo(() => {
    // Store latest/highest-priority finding per (collaboratorId, indicatorId)
    const perColIndicator = new Map<string, Map<IndicatorId, IndicatorFinding>>()

    const recordIndicator = (colId: string, finding: IndicatorFinding) => {
      if (!scopedColIdSet.has(colId)) return
      let colBucket = perColIndicator.get(colId)
      if (!colBucket) {
        colBucket = new Map()
        perColIndicator.set(colId, colBucket)
      }
      const existing = colBucket.get(finding.indicatorId)
      // Prefer newer date; if same date, prefer higher clinical severity
      if (
        !existing ||
        finding.date > existing.date ||
        (finding.date === existing.date &&
          SEVERITY_RANK[finding.level] > SEVERITY_RANK[existing.level])
      ) {
        colBucket.set(finding.indicatorId, finding)
      }
    }

    const mapExamCodeToIndicator = (code: string, name: string): IndicatorId | null => {
      const upper = code.toUpperCase()
      const lower = name.toLowerCase()
      if (upper === 'LAB-002' || lower.includes('glucosa') || lower.includes('azucar') || lower.includes('hba1c')) {
        return 'GLUCOSA'
      }
      if (upper === 'LAB-003' || lower.includes('lipid') || lower.includes('colesterol') || lower.includes('triglic')) {
        return 'COLESTEROL'
      }
      if (upper === 'LAB-001' || lower.includes('biometr') || lower.includes('hemogram') || lower.includes('hemoglob')) {
        return 'HEMOGLOBINA'
      }
      if (upper === 'LAB-004' || upper === 'LAB-005' || lower.includes('hepat') || lower.includes('renal') || lower.includes('creatinina')) {
        return 'HEPATICO_RENAL'
      }
      if (upper === 'AUD-001' || upper === 'RES-001' || upper === 'OFT-001' || lower.includes('audio') || lower.includes('espiro') || lower.includes('opto')) {
        return 'SENSORIAL_RESP'
      }
      return null
    }

    const ingestVitals = (colId: string, vitals: VitalSigns | undefined, date: string) => {
      if (!vitals) return
      const alerts = evaluateVitalSignsAlerts(vitals)
      const bpAlert = alerts.find(a => a.field === 'Presión Arterial')
      recordIndicator(colId, {
        indicatorId: 'PRESION_ARTERIAL',
        indicatorName: 'Presión Arterial (TA)',
        level: bpAlert ? bpAlert.level : 'NORMAL',
        rawValue: `${vitals.presionArterial} mmHg`,
        detail: bpAlert ? bpAlert.message : `TA ${vitals.presionArterial} mmHg dentro de rango normal.`,
        date,
      })
      if (vitals.imc > 0) {
        const imcAlert = alerts.find(a => a.field === 'IMC')
        recordIndicator(colId, {
          indicatorId: 'IMC',
          indicatorName: 'IMC / Nutricional',
          level: imcAlert ? imcAlert.level : 'NORMAL',
          rawValue: `IMC ${vitals.imc} kg/m²`,
          detail: imcAlert ? imcAlert.message : `IMC ${vitals.imc} kg/m² en rango normopeso.`,
          date,
        })
      }
    }

    // 1) Exam Orders (completed lab items + vitals)
    for (const order of db.examOrders) {
      if (!scopedColIdSet.has(order.collaboratorId)) continue
      ingestVitals(order.collaboratorId, order.vitals, order.scheduledDate)
      for (const item of order.items) {
        if (!item.resultValue?.trim() || item.status !== 'COMPLETADO') continue
        const ind = mapExamCodeToIndicator(item.examCode, item.examName)
        if (!ind) continue
        const evRes = evaluateExamResult(item.examCode, item.resultValue)
        const level =
          evRes.alertLevel !== 'PENDIENTE'
            ? evRes.alertLevel
            : item.alertLevel && item.alertLevel !== 'PENDIENTE'
              ? item.alertLevel
              : item.interpretation === 'ALTERADO'
                ? 'ALTO'
                : 'NORMAL'
        recordIndicator(order.collaboratorId, {
          indicatorId: ind,
          indicatorName: INDICATOR_META[ind].title,
          level,
          rawValue: item.resultValue,
          detail: evRes.alertTitle || item.alertMessage || item.resultValue,
          date: item.completedAt?.slice(0, 10) || order.scheduledDate,
        })
      }
    }

    // 2) FEMO Evaluations (exam snapshots + vitals)
    for (const ev of db.evaluations) {
      if (!scopedColIdSet.has(ev.collaboratorId)) continue
      ingestVitals(ev.collaboratorId, ev.signosVitales, ev.evaluationDate)
      for (const snap of ev.resultadosExamenes) {
        if (!snap.resultValue?.trim() || snap.interpretation === 'PENDIENTE') continue
        const ind = mapExamCodeToIndicator(snap.examCode, snap.examName)
        if (!ind) continue
        const evRes = evaluateExamResult(snap.examCode, snap.resultValue)
        const level =
          evRes.alertLevel !== 'PENDIENTE'
            ? evRes.alertLevel
            : snap.alertLevel && snap.alertLevel !== 'PENDIENTE'
              ? snap.alertLevel
              : snap.interpretation === 'ALTERADO'
                ? 'ALTO'
                : 'NORMAL'
        recordIndicator(ev.collaboratorId, {
          indicatorId: ind,
          indicatorName: INDICATOR_META[ind].title,
          level,
          rawValue: snap.resultValue,
          detail: evRes.alertTitle || snap.alertMessage || snap.resultValue,
          date: snap.date || ev.evaluationDate,
        })
      }
    }

    // 3) Accidents, Vaccinations & Consultations (vitals)
    for (const acc of db.workAccidents ?? []) {
      if (scopedColIdSet.has(acc.collaboratorId)) {
        ingestVitals(acc.collaboratorId, acc.signosVitales, acc.eventDate)
      }
    }
    for (const vac of db.vaccinations ?? []) {
      if (scopedColIdSet.has(vac.collaboratorId)) {
        ingestVitals(vac.collaboratorId, vac.signosVitales, vac.date)
      }
    }
    for (const cons of db.externalConsultations ?? []) {
      if (scopedColIdSet.has(cons.collaboratorId)) {
        ingestVitals(cons.collaboratorId, cons.signosVitales, cons.date)
      }
    }

    // Aggregate Indicator Summaries
    const allIds: IndicatorId[] = [
      'GLUCOSA',
      'COLESTEROL',
      'PRESION_ARTERIAL',
      'IMC',
      'HEMOGLOBINA',
      'HEPATICO_RENAL',
      'SENSORIAL_RESP',
    ]

    const summaries: IndicatorSummary[] = allIds.map(id => {
      let bajo = 0
      let normal = 0
      let medio = 0
      let alto = 0
      for (const bucket of perColIndicator.values()) {
        const f = bucket.get(id)
        if (!f) continue
        if (f.level === 'BAJO') bajo++
        else if (f.level === 'NORMAL') normal++
        else if (f.level === 'MEDIO') medio++
        else if (f.level === 'ALTO') alto++
      }
      return {
        id,
        title: INDICATOR_META[id].title,
        subtitle: INDICATOR_META[id].subtitle,
        totalEvaluated: bajo + normal + medio + alto,
        bajo,
        normal,
        medio,
        alto,
      }
    })

    // Build list of collaborators with altered findings (ALTO / MEDIO / BAJO)
    const findingsList: {
      collaborator: Collaborator
      company?: Company
      findings: IndicatorFinding[]
      maxSeverity: Exclude<ExamAlertLevel, 'PENDIENTE'>
    }[] = []

    for (const [colId, bucket] of perColIndicator.entries()) {
      const col = colMap.get(colId)
      if (!col) continue
      const altered = [...bucket.values()]
        .filter(f => f.level !== 'NORMAL')
        .sort((a, b) => SEVERITY_RANK[b.level] - SEVERITY_RANK[a.level])
      if (altered.length === 0) continue
      findingsList.push({
        collaborator: col,
        company: compMap.get(col.companyId),
        findings: altered,
        maxSeverity: altered[0].level,
      })
    }

    findingsList.sort((a, b) => SEVERITY_RANK[b.maxSeverity] - SEVERITY_RANK[a.maxSeverity])

    return { indicatorSummaries: summaries, collaboratorFindings: findingsList }
  }, [
    db.examOrders,
    db.evaluations,
    db.workAccidents,
    db.vaccinations,
    db.externalConsultations,
    scopedColIdSet,
    colMap,
    compMap,
  ])

  const filteredFindings = useMemo(() => {
    return collaboratorFindings
      .map(row => {
        const matchingFindings = row.findings.filter(f => {
          const indMatch = selectedIndicator === 'ALL' ? true : f.indicatorId === selectedIndicator
          const sevMatch =
            severityFilter === 'ALTERADOS' ? f.level !== 'NORMAL' : f.level === severityFilter
          return indMatch && sevMatch
        })
        return { ...row, matchingFindings }
      })
      .filter(row => row.matchingFindings.length > 0)
      .filter(row => {
        const q = searchFindings.toLowerCase().trim()
        if (!q) return true
        return (
          `${row.collaborator.nombres} ${row.collaborator.apellidos}`.toLowerCase().includes(q) ||
          row.collaborator.cedula.includes(q) ||
          row.collaborator.puestoTrabajo.toLowerCase().includes(q) ||
          row.matchingFindings.some(f => f.rawValue.toLowerCase().includes(q))
        )
      })
  }, [collaboratorFindings, selectedIndicator, severityFilter, searchFindings])

  function openThNoticeModal(target: {
    collaborator: Collaborator
    company?: Company
    findings: IndicatorFinding[]
  }) {
    const compName = getCompanyDisplayName(target.company) || 'la empresa'
    const thContact = target.company?.contactoNombre || 'Equipo de Talento Humano (TH)'
    const draft = `Estimado(a) ${thContact} (${compName}):

Conforme al programa de vigilancia de salud ocupacional (Acuerdo MSP 00025-2025) y respetando la confidencialidad médica establecida en la LOPDP, solicito su colaboración para comunicar al colaborador ${target.collaborator.nombres} ${target.collaborator.apellidos} (CI ${target.collaborator.cedula} · ${target.collaborator.puestoTrabajo}) que debe acercarse al Departamento Médico Ocupacional para entrega de resultados y seguimiento preventivo prioritario.

Por normativa de reserva médica, el detalle clínico será explicado directamente al colaborador en consulta.

Atentamente,
${currentUser.name}
${currentUser.role === 'medico_multiempresa' ? 'Médico Ocupacional Delegado Multi-Empresa' : currentUser.role === 'medico_empresa' ? 'Médico Ocupacional Delegado de Empresa' : 'Médico Ocupacional'} · Reg. MSP: ${currentUser.mspRegistration ?? 'MSP-1024-88914'}`
    setThCustomMessage(draft)
    setThModalTarget(target)
  }

  function handleSendOrCopyTh(channel: 'CORREO_TH' | 'MENSAJE_COPIADO' | 'REGISTRO_INTERNO') {
    if (!thModalTarget) return
    const reasonForDoctor = thModalTarget.findings
      .map(f => `${f.indicatorName}: ${f.rawValue} (${f.level})`)
      .join(' | ')

    if (channel === 'MENSAJE_COPIADO' && navigator.clipboard) {
      void navigator.clipboard.writeText(thCustomMessage)
    }

    if (channel === 'CORREO_TH') {
      const to = thModalTarget.company?.contactoEmail || thModalTarget.company?.responsableEmail || ''
      const subject = encodeURIComponent(
        `Seguimiento Médico Ocupacional Prioritario · ${thModalTarget.collaborator.nombres} ${thModalTarget.collaborator.apellidos}`,
      )
      const body = encodeURIComponent(thCustomMessage)
      window.open(`mailto:${to}?subject=${subject}&body=${body}`, '_blank')
    }

    recordThFollowUpNotice({
      companyId: thModalTarget.collaborator.companyId,
      collaboratorId: thModalTarget.collaborator.id,
      sentBy: currentUser.name,
      channel,
      messagePreview: thCustomMessage.slice(0, 180),
      reasonSummaryForDoctor: reasonForDoctor,
    })
    setThModalTarget(null)
  }

  function handleExportEpidemiologyCsv() {
    const header =
      'Indicador;Evaluados;Bajo_Cant;Bajo_Pct;Normal_Cant;Normal_Pct;Medio_Cant;Medio_Pct;Alto_Cant;Alto_Pct'
    const rows = indicatorSummaries.map(s => {
      const pct = (n: number) => (s.totalEvaluated > 0 ? Math.round((n / s.totalEvaluated) * 100) : 0)
      return [
        s.title,
        s.totalEvaluated,
        s.bajo,
        `${pct(s.bajo)}%`,
        s.normal,
        `${pct(s.normal)}%`,
        s.medio,
        `${pct(s.medio)}%`,
        s.alto,
        `${pct(s.alto)}%`,
      ]
        .map(v => `"${String(v).replace(/"/g, '""')}"`)
        .join(';')
    })
    const csv = '\uFEFF' + [header, ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `dashboard_medico_vigilancia_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    notify('success', 'Reporte epidemiológico exportado')
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display text-2xl font-extrabold flex items-center gap-2">
              <HeartPulse className="w-6 h-6" style={{ color: 'var(--primary)' }} />
              Dashboard Médico · Vigilancia Epidemiológica
            </h1>
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full badge-apto">
              <Lock className="w-3 h-3" />
              Exclusivo Médico Ocupacional (LOPDP)
            </span>
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Control de personal atendido por las 6 opciones, porcentajes de glucosa/azúcar,
            colesterol, presión arterial e IMC (Bajo / Normal / Medio / Alto) y aviso confidencial a
            Talento Humano (TH).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCompanyObj && allowedCompanies.length > 1 && (
            <div
              className="inline-flex items-center rounded-xl border p-0.5"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setScope('ACTIVE_COMPANY')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                style={{
                  background: scope === 'ACTIVE_COMPANY' ? 'var(--primary)' : 'transparent',
                  color: scope === 'ACTIVE_COMPANY' ? '#fff' : 'var(--muted-foreground)',
                }}
              >
                {getCompanyDisplayName(activeCompanyObj)}
              </button>
              <button
                type="button"
                onClick={() => setScope('ALL')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                style={{
                  background: scope === 'ALL' ? 'var(--primary)' : 'transparent',
                  color: scope === 'ALL' ? '#fff' : 'var(--muted-foreground)',
                }}
              >
                {isCompanyScopedRole(currentUser.role)
                  ? `Mis Empresas (${allowedCompanies.length})`
                  : 'Todas las Empresas'}
              </button>
            </div>
          )}
          {activeCompanyObj && allowedCompanies.length === 1 && (
            <span
              className="px-3 py-1.5 rounded-xl border text-xs font-bold"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--primary)',
              }}
            >
              Empresa exclusiva: {getCompanyDisplayName(activeCompanyObj)}
            </span>
          )}

          <button
            type="button"
            onClick={handleExportEpidemiologyCsv}
            className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <Download className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
            Exportar Indicadores CSV
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          BLOQUE 1: QUIÉNES FUERON ATENDIDOS DE ACUERDO A LAS 6 OPCIONES
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: 'var(--primary)' }} />
            1. Personal Atendido según las 6 Opciones del Historial Clínico
          </h2>
          <span className="text-xs font-semibold" style={{ color: 'var(--muted-foreground)' }}>
            Nómina analizada: <strong className="mono">{scopedCollaborators.length}</strong>{' '}
            colaboradores ·{' '}
            <strong className="mono">{attendedRows.length}</strong> atenciones registradas
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {optionCards.map(card => {
            const active = selectedOption === card.id
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedOption(active ? 'ALL' : card.id)}
                className="rounded-2xl border p-3.5 text-left space-y-2 cursor-pointer transition-all hover:shadow-sm"
                style={{
                  background: active ? card.bg : 'var(--card)',
                  borderColor: active ? card.color : 'var(--border)',
                  borderWidth: active ? '2px' : '1px',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: card.bg, color: card.color }}
                  >
                    <card.icon className="w-4 h-4" />
                  </div>
                  <span
                    className="mono text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                    style={{ background: card.bg, color: card.color }}
                  >
                    {card.pct}%
                  </span>
                </div>
                <div>
                  <p className="font-bold text-xs truncate">{card.title}</p>
                  <p className="mono text-xl font-extrabold mt-0.5" style={{ color: card.color }}>
                    {card.count}
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                    {card.sub ?? `${card.people} persona(s)`}
                  </p>
                </div>
              </button>
            )
          })}
        </div>

        {/* Attended Collaborators Table */}
        <div
          className="rounded-2xl border overflow-hidden"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold">
                Quiénes fueron atendidos (
                {selectedOption === 'ALL'
                  ? 'Todas las 6 opciones'
                  : optionCards.find(c => c.id === selectedOption)?.title}
                : {filteredAttendedRows.length})
              </span>
              {selectedOption !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedOption('ALL')}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-pendiente cursor-pointer"
                >
                  Ver las 6 opciones ×
                </button>
              )}
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                value={searchAttended}
                onChange={e => setSearchAttended(e.target.value)}
                placeholder="Buscar atendido, HC N.° o folio..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-60">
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
                  <th className="py-2.5 px-4">HC N.°</th>
                  <th className="py-2.5 px-3">Colaborador / Cargo</th>
                  <th className="py-2.5 px-3">Opción Atendida</th>
                  <th className="py-2.5 px-3">Fecha / Folio</th>
                  <th className="py-2.5 px-4">Resultado / Resumen</th>
                </tr>
              </thead>
              <tbody>
                {filteredAttendedRows.slice(0, 30).map(row => (
                  <tr
                    key={row.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <td className="py-2.5 px-4 mono font-bold" style={{ color: 'var(--primary)' }}>
                      {row.collaborator.cedula}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold">
                        {row.collaborator.nombres} {row.collaborator.apellidos}
                      </p>
                      <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                        {row.collaborator.puestoTrabajo} · {getCompanyDisplayName(row.company)}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-proceso">
                        {row.optionLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 mono text-[11px]">
                      {row.date} · <span className="opacity-70">{row.folio}</span>
                    </td>
                    <td className="py-2.5 px-4 text-[11px]">{row.summary}</td>
                  </tr>
                ))}
                {filteredAttendedRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-6 text-center text-xs"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      Sin atenciones registradas en esta opción todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          BLOQUE 2: PORCENTAJES DE AZÚCAR, COLESTEROL, TA, IMC, HEMOGLOBINA...
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            2. Semáforo Epidemiológico (% Bajo · Normal · Medio · Alto)
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Bajo
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Normal
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Medio (Límite)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Alto (Crítico)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {indicatorSummaries.map(ind => {
            const pct = (n: number) =>
              ind.totalEvaluated > 0 ? Math.round((n / ind.totalEvaluated) * 100) : 0
            const bajoPct = pct(ind.bajo)
            const normPct = pct(ind.normal)
            const medPct = pct(ind.medio)
            const altoPct = pct(ind.alto)
            const alteredTotal = ind.bajo + ind.medio + ind.alto
            const active = selectedIndicator === ind.id

            return (
              <button
                key={ind.id}
                type="button"
                onClick={() => setSelectedIndicator(active ? 'ALL' : ind.id)}
                className="rounded-2xl border p-4 text-left space-y-3 cursor-pointer transition-all hover:shadow-sm"
                style={{
                  background: active ? 'var(--primary-soft)' : 'var(--card)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                  borderWidth: active ? '2px' : '1px',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-extrabold text-sm">{ind.title}</h3>
                    <p className="text-[10px] leading-snug mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      {ind.subtitle}
                    </p>
                  </div>
                  <span
                    className={`mono text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                      ind.alto > 0
                        ? 'badge-alto'
                        : alteredTotal > 0
                          ? 'badge-medio'
                          : 'badge-apto'
                    }`}
                  >
                    {ind.totalEvaluated} eval.
                  </span>
                </div>

                {/* Stacked Percentage Bar */}
                <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                  {ind.bajo > 0 && (
                    <div
                      style={{ width: `${bajoPct}%` }}
                      className="bg-blue-600 h-full"
                      title={`Bajo: ${ind.bajo} (${bajoPct}%)`}
                    />
                  )}
                  {ind.normal > 0 && (
                    <div
                      style={{ width: `${normPct}%` }}
                      className="bg-emerald-500 h-full"
                      title={`Normal: ${ind.normal} (${normPct}%)`}
                    />
                  )}
                  {ind.medio > 0 && (
                    <div
                      style={{ width: `${medPct}%` }}
                      className="bg-amber-500 h-full"
                      title={`Medio: ${ind.medio} (${medPct}%)`}
                    />
                  )}
                  {ind.alto > 0 && (
                    <div
                      style={{ width: `${altoPct}%` }}
                      className="bg-red-600 h-full"
                      title={`Alto: ${ind.alto} (${altoPct}%)`}
                    />
                  )}
                </div>

                {/* Exact % Breakdown */}
                <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                  <div className="rounded-lg py-1 bg-blue-500/10 text-blue-700 dark:text-blue-400">
                    <p className="mono font-extrabold">{bajoPct}%</p>
                    <p className="text-[9px]">Bajo ({ind.bajo})</p>
                  </div>
                  <div className="rounded-lg py-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <p className="mono font-extrabold">{normPct}%</p>
                    <p className="text-[9px]">Normal ({ind.normal})</p>
                  </div>
                  <div className="rounded-lg py-1 bg-amber-500/10 text-amber-700 dark:text-amber-400">
                    <p className="mono font-extrabold">{medPct}%</p>
                    <p className="text-[9px]">Medio ({ind.medio})</p>
                  </div>
                  <div className="rounded-lg py-1 bg-red-500/10 text-red-700 dark:text-red-400">
                    <p className="mono font-extrabold">{altoPct}%</p>
                    <p className="text-[9px]">Alto ({ind.alto})</p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          BLOQUE 3: COLABORADORES CON HALLAZGOS + COMUNICACIÓN A TH (LOPDP)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section
        className="rounded-2xl border overflow-hidden"
        style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
      >
        <div
          className="px-5 py-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-display text-base font-extrabold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              3. Seguimiento Nominal de Valores Alterados y Aviso a Talento Humano (TH) (
              {filteredFindings.length})
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              Solo el médico ve el valor clínico; el aviso a TH solicita citar al colaborador sin
              revelar diagnósticos (LOPDP).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedIndicator}
              onChange={e => setSelectedIndicator(e.target.value as 'ALL' | IndicatorId)}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              <option value="ALL">Todos los indicadores</option>
              {(Object.keys(INDICATOR_META) as IndicatorId[]).map(k => (
                <option key={k} value={k}>
                  {INDICATOR_META[k].title}
                </option>
              ))}
            </select>
            <select
              value={severityFilter}
              onChange={e =>
                setSeverityFilter(e.target.value as 'ALTERADOS' | 'ALTO' | 'MEDIO' | 'BAJO')
              }
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold"
              style={{
                background: 'var(--background)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)',
              }}
            >
              <option value="ALTERADOS">Todos los alterados</option>
              <option value="ALTO">Solo ALTO (Crítico)</option>
              <option value="MEDIO">Solo MEDIO (Límite)</option>
              <option value="BAJO">Solo BAJO</option>
            </select>
            <div className="relative w-52">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--muted-foreground)' }}
              />
              <input
                value={searchFindings}
                onChange={e => setSearchFindings(e.target.value)}
                placeholder="Buscar colaborador..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>
          </div>
        </div>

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
                <th className="py-3 px-4">Colaborador (HC N.°)</th>
                <th className="py-3 px-3">Hallazgos Clínicos Detectados (Solo Médico)</th>
                <th className="py-3 px-3">Comunicación a TH</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filteredFindings.map(row => {
                const lastNotice = (db.thFollowUpNotices ?? []).find(
                  n => n.collaboratorId === row.collaborator.id,
                )
                return (
                  <tr
                    key={row.collaborator.id}
                    className="border-b last:border-b-0 hover:bg-sky-500/[0.03]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <td className="py-3 px-4">
                      <p className="font-bold text-sm">
                        {row.collaborator.nombres} {row.collaborator.apellidos}
                      </p>
                      <p className="mono text-[11px]" style={{ color: 'var(--primary)' }}>
                        HC N.° {row.collaborator.cedula}
                      </p>
                      <p className="text-[10.5px]" style={{ color: 'var(--muted-foreground)' }}>
                        {row.collaborator.puestoTrabajo} · {getCompanyDisplayName(row.company)}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        {row.matchingFindings.map((f, idx) => (
                          <span
                            key={`${f.indicatorId}-${idx}`}
                            className={`text-[10.5px] font-bold px-2.5 py-1 rounded-lg ${
                              f.level === 'ALTO'
                                ? 'badge-alto'
                                : f.level === 'BAJO'
                                  ? 'badge-bajo'
                                  : 'badge-medio'
                            }`}
                            title={f.detail}
                          >
                            {f.indicatorName}: {f.rawValue} ({f.level})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {lastNotice ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full badge-apto">
                            <CheckCircle2 className="w-3 h-3" />
                            TH Notificado
                          </span>
                          <p className="mono text-[10px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                            {lastNotice.sentAt}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-observacion">
                          Pendiente avisar a TH
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          openThNoticeModal({
                            collaborator: row.collaborator,
                            company: row.company,
                            findings: row.matchingFindings,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--primary)' }}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Comunicar a TH
                      </button>
                    </td>
                  </tr>
                )
              })}
              {filteredFindings.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-xs"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    <Stethoscope className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                    No se registran valores alterados en este filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MODAL: CONFIDENCIAL COMMUNICATION TO TALENTO HUMANO (TH) */}
      {thModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div
            className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                  Comunicar Seguimiento a Talento Humano (TH)
                </h2>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  Contacto TH: <strong>{thModalTarget.company?.contactoNombre || 'RRHH'}</strong> ·{' '}
                  {thModalTarget.company?.contactoEmail || 'Sin correo'} ·{' '}
                  {thModalTarget.company?.telefono || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setThModalTarget(null)}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Doctor-only summary */}
              <div
                className="rounded-xl border p-3 space-y-1.5"
                style={{ background: 'rgba(239, 68, 68, 0.06)', borderColor: 'rgba(239, 68, 68, 0.25)' }}
              >
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-red-700 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Referencia Clínica Privada (Solo Médico — NO se envía a TH)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {thModalTarget.findings.map((f, i) => (
                    <span
                      key={i}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        f.level === 'ALTO'
                          ? 'badge-alto'
                          : f.level === 'BAJO'
                            ? 'badge-bajo'
                            : 'badge-medio'
                      }`}
                    >
                      {f.indicatorName}: {f.rawValue} ({f.level})
                    </span>
                  ))}
                </div>
              </div>

              {/* Editable LOPDP-safe TH message */}
              <div>
                <label className="block font-bold mb-1">
                  Mensaje Confidencial para Talento Humano (Sin diagnósticos · LOPDP)
                </label>
                <textarea
                  rows={8}
                  value={thCustomMessage}
                  onChange={e => setThCustomMessage(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border text-xs leading-relaxed"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => handleSendOrCopyTh('REGISTRO_INTERNO')}
                  className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Solo Marcar Notificado
                </button>
                <button
                  type="button"
                  onClick={() => handleSendOrCopyTh('MENSAJE_COPIADO')}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: '#0d9488' }}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar para WhatsApp / TH
                </button>
                <button
                  type="button"
                  onClick={() => handleSendOrCopyTh('CORREO_TH')}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Enviar Correo a TH
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
