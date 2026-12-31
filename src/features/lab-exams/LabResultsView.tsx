import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  ScanLine,
  Search,
  Send,
  Sparkles,
  Stethoscope,
  Upload,
  X,
} from 'lucide-react'
import {
  calculateImc,
  EVALUATION_TYPE_META,
  getAllowedCompaniesForUser,
  getCompanyDisplayName,
  isCompanyScopedRole,
  isMedicalRole,
} from '@/domain/catalogs'
import {
  ALERT_LEVEL_META,
  evaluateExamResult,
  evaluateVitalSignsAlerts,
} from '@/domain/examEvaluator'
import type {
  ExamAlertLevel,
  ExamOrder,
  ExamOrderItem,
  ScannedLabPhoto,
  UserAccount,
  VitalSigns,
} from '@/domain/types'
import {
  generateDemoLabPhotoFile,
  scanLabPhotoWithOcr,
} from '@/features/lab-exams/services/labImageScanner'
import { useApp } from '@/app/providers/AppContext'
import {
  DocumentViewerModal,
  isPdf,
  readAttachment,
} from '@/shared/components/DocumentViewerModal'

interface Props {
  currentUser: UserAccount
  initialCompanyId?: string
}

const DEFAULT_VITALS: VitalSigns = {
  presionArterial: '118/76',
  frecuenciaCardiaca: 72,
  frecuenciaRespiratoria: 16,
  temperatura: 36.5,
  saturacionO2: 99,
  pesoKg: 70,
  tallaCm: 170,
  imc: 24.2,
  perimetroAbdominal: 84,
}

function getDemoNormalValue(examCode: string): string {
  switch (examCode) {
    case 'LAB-001':
      return 'Hb 14.1 g/dL · Leu 6.4 · Plaq 275'
    case 'LAB-002':
      return '86 mg/dL'
    case 'LAB-003':
      return 'Col 172 mg/dL · HDL 56 · LDL 98 · Trig 90'
    case 'LAB-004':
      return 'TGO 24 U/L · TGP 26 U/L'
    case 'LAB-005':
      return 'Creatinina 0.9 mg/dL · Urea 28 mg/dL'
    case 'LAB-006':
      return 'Aspecto claro · pH 6.0 · Nitritos/Leucocitos negativos'
    case 'LAB-007':
      return 'No se observan parásitos ni quistes'
    case 'TOX-001':
      return '8450 U/L (dentro de rango normal)'
    case 'TOX-002':
      return 'Negativo en los 5 parámetros'
    case 'AUD-001':
      return 'Umbral bilateral 20 dB en todas las frecuencias'
    case 'RES-001':
      return 'FVC 95% · FEV1 92% · FEV1/FVC 81%'
    case 'OFT-001':
      return 'AV 20/20 AO · Ishihara 14/14 normal'
    case 'CAR-001':
      return 'Ritmo sinusal 72 lpm · Sin signos de isquemia'
    case 'IMG-001':
      return 'Campos pulmonares libres · Silueta cardiaca normal'
    case 'IMG-002':
      return 'Alineación vertebral conservada · Sin alteraciones'
    case 'PSI-001':
      return 'Aprobado · Coordinación y reacción dentro de norma'
    default:
      return 'Dentro de límites normales'
  }
}

function enrichItemWithEvaluation(item: ExamOrderItem): ExamOrderItem {
  const evalRes = evaluateExamResult(item.examCode, item.resultValue)
  return {
    ...item,
    alertLevel: evalRes.alertLevel,
    alertMessage: evalRes.alertMessage,
    suggestedCie10: evalRes.suggestedCie10,
    interpretation: evalRes.interpretation,
  }
}

export function LabResultsView({ currentUser, initialCompanyId }: Props) {
  const { db, updateExamOrderLab, addVitalSignsEntry, notify } = useApp()
  const isScoped = isCompanyScopedRole(currentUser.role)
  const allowedCompanies = useMemo(
    () => getAllowedCompaniesForUser(currentUser, db.companies),
    [currentUser, db.companies],
  )
  const allowedCompanyIdSet = useMemo(
    () => new Set(allowedCompanies.map(c => c.id)),
    [allowedCompanies],
  )
  const [companyFilter, setCompanyFilter] = useState(() => {
    if (isScoped) {
      if (initialCompanyId && allowedCompanyIdSet.has(initialCompanyId)) return initialCompanyId
      return allowedCompanies[0]?.id ?? 'ALL'
    }
    return 'ALL'
  })

  useEffect(() => {
    if (isScoped && initialCompanyId && allowedCompanyIdSet.has(initialCompanyId)) {
      setCompanyFilter(initialCompanyId)
    }
  }, [isScoped, initialCompanyId, allowedCompanyIdSet])
  const [statusFilter, setStatusFilter] = useState<string>('PENDING')
  const [search, setSearch] = useState('')
  const [editingOrder, setEditingOrder] = useState<ExamOrder | null>(null)
  const [draftItems, setDraftItems] = useState<ExamOrderItem[]>([])
  const [draftVitals, setDraftVitals] = useState<VitalSigns>(DEFAULT_VITALS)
  const [draftPhotos, setDraftPhotos] = useState<ScannedLabPhoto[]>([])

  // Entry mode: Automatic Photo OCR vs Manual (user can always edit manually!)
  const [entryMode, setEntryMode] = useState<'AUTO_OCR' | 'MANUAL'>('AUTO_OCR')
  const [scanning, setScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [scanStatus, setScanStatus] = useState('')
  const [showRawOcrId, setShowRawOcrId] = useState<string | null>(null)
  const [previewPhoto, setPreviewPhoto] = useState<ScannedLabPhoto | null>(null)
  const fullScanInputRef = useRef<HTMLInputElement | null>(null)

  // Quick Nursing Vital Signs Modal
  const [vitalsModalOpen, setVitalsModalOpen] = useState(false)
  const [vitalsColId, setVitalsColId] = useState('')
  const [quickVitals, setQuickVitals] = useState<VitalSigns>({ ...DEFAULT_VITALS })

  const allowedCollaborators = useMemo(
    () =>
      db.collaborators
        .filter(c => allowedCompanyIdSet.has(c.companyId) && c.estadoLaboral !== 'RETIRADO')
        .sort((a, b) => `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`)),
    [db.collaborators, allowedCompanyIdSet],
  )

  function openQuickVitalsModal() {
    const todayIso = new Date().toISOString().slice(0, 10)
    const todayAppt = (db.appointments ?? []).find(
      a => a.date === todayIso && a.status !== 'CANCELADA' && allowedCompanyIdSet.has(a.companyId),
    )
    setVitalsColId(todayAppt?.collaboratorId ?? allowedCollaborators[0]?.id ?? '')
    setQuickVitals({ ...DEFAULT_VITALS })
    setVitalsModalOpen(true)
  }

  function updateQuickVitalField<K extends keyof VitalSigns>(field: K, value: VitalSigns[K]) {
    setQuickVitals(prev => {
      const next = { ...prev, [field]: value }
      if (field === 'pesoKg' || field === 'tallaCm') {
        next.imc = calculateImc(next.pesoKg, next.tallaCm)
      }
      return next
    })
  }

  function handleSaveQuickVitals() {
    const col = db.collaborators.find(c => c.id === vitalsColId)
    if (!col) {
      notify('warn', 'Selecciona un paciente')
      return
    }
    addVitalSignsEntry({
      companyId: col.companyId,
      collaboratorId: col.id,
      vitals: quickVitals,
      responsibleName: currentUser.name,
    })
    setVitalsModalOpen(false)
  }

  const canEditLab =
    currentUser.role === 'superadmin' ||
    currentUser.role === 'laboratorio' ||
    isMedicalRole(currentUser.role)

  const filteredOrders = useMemo(() => {
    return db.examOrders
      .filter(o => allowedCompanyIdSet.has(o.companyId))
      .filter(o => (companyFilter === 'ALL' ? true : o.companyId === companyFilter))
      .filter(o => {
        if (statusFilter === 'PENDING') {
          return o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO'
        }
        if (statusFilter === 'READY') return o.status === 'LISTO_PARA_MEDICO'
        if (statusFilter === 'DONE') return o.status === 'EVALUADO_CON_CERTIFICADO'
        return true
      })
      .filter(o => {
        const q = search.toLowerCase().trim()
        if (!q) return true
        const col = db.collaborators.find(c => c.id === o.collaboratorId)
        const comp = db.companies.find(c => c.id === o.companyId)
        return (
          o.folio.toLowerCase().includes(q) ||
          `${col?.nombres ?? ''} ${col?.apellidos ?? ''}`.toLowerCase().includes(q) ||
          (col?.cedula ?? '').includes(q) ||
          getCompanyDisplayName(comp).toLowerCase().includes(q) ||
          (comp?.razonSocial ?? '').toLowerCase().includes(q)
        )
      })
  }, [db.examOrders, db.collaborators, db.companies, companyFilter, statusFilter, search])

  function openOrderEditor(order: ExamOrder) {
    setEditingOrder(order)
    setDraftItems(order.items.map(i => enrichItemWithEvaluation({ ...i })))
    setDraftVitals(order.vitals ? { ...order.vitals } : { ...DEFAULT_VITALS })
    setDraftPhotos(order.scannedPhotos ? [...order.scannedPhotos] : [])
    setScanning(false)
    setScanProgress(0)
    setScanStatus('')
  }

  function updateVitalField<K extends keyof VitalSigns>(field: K, value: VitalSigns[K]) {
    setDraftVitals(prev => {
      const next = { ...prev, [field]: value }
      if (field === 'pesoKg' || field === 'tallaCm') {
        next.imc = calculateImc(next.pesoKg, next.tallaCm)
      }
      return next
    })
  }

  function handleManualResultChange(idx: number, val: string) {
    const today = new Date().toISOString().slice(0, 10)
    setDraftItems(prev =>
      prev.map((x, i) => {
        if (i !== idx) return x
        const evalRes = evaluateExamResult(x.examCode, val)
        return {
          ...x,
          resultValue: val,
          status: val.trim() ? 'COMPLETADO' : 'PENDIENTE',
          interpretation: evalRes.interpretation,
          alertLevel: evalRes.alertLevel,
          alertMessage: evalRes.alertMessage,
          suggestedCie10: evalRes.suggestedCie10,
          entryMode: 'MANUAL',
          completedAt: val.trim() ? today : undefined,
          completedBy: val.trim() ? currentUser.name : undefined,
        }
      }),
    )
  }

  // Informe en PDF: se adjunta a la orden (o al examen elegido) sin OCR; el médico lo ve desde la ficha
  async function attachLabPdf(file: File, targetExamIndex?: number) {
    const read = await readAttachment(file)
    if (!read.ok) {
      notify('warn', 'No se pudo adjuntar el PDF', read.error)
      return
    }
    const targetItem = targetExamIndex !== undefined ? draftItems[targetExamIndex] : undefined
    const linkedCodes = targetItem ? [targetItem.examCode] : draftItems.map(i => i.examCode)
    if (targetExamIndex !== undefined) {
      setDraftItems(prev =>
        prev.map((item, idx) => (idx === targetExamIndex ? { ...item, sourcePhotoName: file.name } : item)),
      )
    }
    setDraftPhotos(prev =>
      [
        {
          id: `doc-${Date.now()}`,
          fileName: file.name,
          mimeType: 'application/pdf',
          dataUrl: read.doc.dataUrl,
          extractedText: '',
          detectedCodes: linkedCodes,
          scannedAt: new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ].slice(0, 5),
    )
    notify(
      'success',
      'Informe PDF adjuntado',
      targetItem
        ? `Vinculado a ${targetItem.examName}. Ingrese el resultado manualmente.`
        : 'Vinculado a todos los exámenes de la orden. Ingrese los resultados manualmente.',
    )
  }

  async function processLabImage(file: File, targetExamIndex?: number) {
    if (!editingOrder) return
    if (isPdf({ mimeType: file.type, fileName: file.name })) {
      await attachLabPdf(file, targetExamIndex)
      return
    }
    const targetItem = targetExamIndex !== undefined ? draftItems[targetExamIndex] : undefined
    setScanning(true)
    setScanProgress(5)
    setScanStatus('Iniciando lectura óptica (OCR)...')

    try {
      const result = await scanLabPhotoWithOcr(file, {
        targetExamCode: targetItem?.examCode,
        onProgress: (pct, label) => {
          setScanProgress(pct)
          setScanStatus(label)
        },
      })

      const today = new Date().toISOString().slice(0, 10)
      let matchedCount = 0

      // Auto-fill matched exams
      setDraftItems(prev =>
        prev.map((item, idx) => {
          if (targetExamIndex !== undefined && idx !== targetExamIndex) return item
          const found = result.matches.find(m => m.examCode === item.examCode)
          if (!found) return item
          matchedCount++
          const evalRes = evaluateExamResult(item.examCode, found.detectedValue)
          return {
            ...item,
            resultValue: found.detectedValue,
            status: 'COMPLETADO',
            interpretation: evalRes.interpretation,
            alertLevel: evalRes.alertLevel,
            alertMessage: evalRes.alertMessage,
            suggestedCie10: evalRes.suggestedCie10,
            entryMode: 'OCR_FOTO',
            sourcePhotoName: file.name,
            completedAt: today,
            completedBy: currentUser.name,
          }
        }),
      )

      // Auto-fill vitals if detected in the report photo
      if (Object.keys(result.detectedVitals).length > 0 && targetExamIndex === undefined) {
        setDraftVitals(prev => {
          const merged = { ...prev, ...result.detectedVitals }
          merged.imc = calculateImc(merged.pesoKg, merged.tallaCm)
          return merged
        })
      }

      const photoRecord: ScannedLabPhoto = {
        id: `photo-${Date.now()}`,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        dataUrl: result.dataUrl,
        extractedText: result.rawText,
        detectedCodes: result.matches.map(m => m.examCode),
        scannedAt: new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
      }
      setDraftPhotos(prev => [photoRecord, ...prev].slice(0, 5))

      if (matchedCount > 0) {
        const alertMatches = result.matches.filter(
          m => m.alertLevel === 'ALTO' || m.alertLevel === 'MEDIO' || m.alertLevel === 'BAJO',
        ).length
        notify(
          alertMatches > 0 ? 'warn' : 'success',
          `Foto escaneada: ${matchedCount} examen(es) rellenados automáticamente`,
          alertMatches > 0
            ? `Se detectaron ${alertMatches} alerta(s) de rango (Bajo/Medio/Alto). Revisa y ajusta si lo necesitas.`
            : 'Todos los valores detectados quedaron dentro de rango normal.',
        )
      } else {
        notify(
          'warn',
          'Imagen leída, pero no coincidió con los exámenes de esta orden',
          'Revisa el texto detectado o ingresa los resultados manualmente.',
        )
      }
    } catch {
      notify(
        'error',
        'No se pudo procesar la foto con OCR',
        'Verifica que el archivo sea una imagen clara (JPG/PNG) o ingresa los valores en modo manual.',
      )
    } finally {
      setScanning(false)
    }
  }

  async function handleRunDemoPhotoScan() {
    if (!editingOrder) return
    const col = db.collaborators.find(c => c.id === editingOrder.collaboratorId)
    const demoFile = await generateDemoLabPhotoFile(
      draftItems,
      col ? `${col.nombres} ${col.apellidos}` : 'Colaborador Demo',
    )
    await processLabImage(demoFile)
  }

  function fillNormalDemoResults() {
    const today = new Date().toISOString().slice(0, 10)
    setDraftItems(prev =>
      prev.map(item => {
        const val = item.resultValue || getDemoNormalValue(item.examCode)
        const evalRes = evaluateExamResult(item.examCode, val)
        return {
          ...item,
          status: 'COMPLETADO',
          resultValue: val,
          interpretation: evalRes.interpretation,
          alertLevel: evalRes.alertLevel,
          alertMessage: evalRes.alertMessage,
          suggestedCie10: evalRes.suggestedCie10,
          entryMode: item.entryMode ?? 'MANUAL',
          completedAt: today,
          completedBy: currentUser.name,
        }
      }),
    )
  }

  function handleSaveLab(markReadyForDoctor: boolean) {
    if (!editingOrder) return
    const today = new Date().toISOString().slice(0, 10)
    const normalizedItems: ExamOrderItem[] = draftItems.map(item => {
      const val =
        item.resultValue.trim() ||
        (markReadyForDoctor ? getDemoNormalValue(item.examCode) : '')
      if (!val) return item
      const evalRes = evaluateExamResult(item.examCode, val)
      return {
        ...item,
        status: 'COMPLETADO',
        resultValue: val,
        alertLevel: evalRes.alertLevel,
        alertMessage: evalRes.alertMessage,
        suggestedCie10: evalRes.suggestedCie10,
        interpretation: evalRes.interpretation,
        completedAt: item.completedAt ?? today,
        completedBy: item.completedBy ?? currentUser.name,
      }
    })

    updateExamOrderLab(editingOrder.id, normalizedItems, draftVitals, markReadyForDoctor, draftPhotos)
    setEditingOrder(null)
  }

  const pendingCount = db.examOrders.filter(
    o =>
      allowedCompanyIdSet.has(o.companyId) &&
      (o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO'),
  ).length
  const readyCount = db.examOrders.filter(
    o => allowedCompanyIdSet.has(o.companyId) && o.status === 'LISTO_PARA_MEDICO',
  ).length

  const vitalAlerts = useMemo(() => evaluateVitalSignsAlerts(draftVitals), [draftVitals])
  const draftAlertCounts = useMemo(() => {
    return {
      ALTO: draftItems.filter(i => i.alertLevel === 'ALTO').length,
      MEDIO: draftItems.filter(i => i.alertLevel === 'MEDIO').length,
      BAJO: draftItems.filter(i => i.alertLevel === 'BAJO').length,
      NORMAL: draftItems.filter(i => i.alertLevel === 'NORMAL').length,
    }
  }, [draftItems])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            Laboratorio y resultados
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className="px-3 py-1.5 rounded-lg border font-medium"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            {pendingCount} pendientes
          </span>
          <span
            className="px-3 py-1.5 rounded-lg border font-medium"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            {readyCount} listos para médico
          </span>
          {canEditLab && (
            <button
              type="button"
              onClick={openQuickVitalsModal}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--primary)' }}
            >
              <Activity className="w-3.5 h-3.5" />
              Signos vitales
            </button>
          )}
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
            type="text"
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
          {allowedCompanies.length > 1 && (
            <option value="ALL">
              {isScoped ? `Mis empresas (${allowedCompanies.length})` : 'Todas las empresas'}
            </option>
          )}
          {allowedCompanies.map(c => (
            <option key={c.id} value={c.id}>
              {getCompanyDisplayName(c)}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'PENDING', label: 'Pendientes' },
            { id: 'READY', label: 'Listos p/ Médico' },
            { id: 'DONE', label: 'Evaluados' },
            { id: 'ALL', label: 'Todos' },
          ].map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className="px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer"
              style={{
                background: statusFilter === f.id ? 'var(--primary)' : 'var(--card)',
                borderColor: statusFilter === f.id ? 'var(--primary)' : 'var(--border)',
                color: statusFilter === f.id ? '#fff' : 'var(--muted-foreground)',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table (Clean Clinical List) */}
      {filteredOrders.length > 0 && (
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
                  <th className="py-3 px-4">Orden / Fecha</th>
                  <th className="py-3 px-3">Paciente</th>
                  <th className="py-3 px-3">Batería</th>
                  <th className="py-3 px-3">Avance</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map(order => {
                  const col = db.collaborators.find(c => c.id === order.collaboratorId)
                  const comp = db.companies.find(c => c.id === order.companyId)
                  const done = order.items.filter(i => i.status === 'COMPLETADO').length
                  const evaluatedItems = order.items.map(it => {
                    const lvl =
                      it.alertLevel ?? evaluateExamResult(it.examCode, it.resultValue).alertLevel
                    return { ...it, resolvedLevel: lvl }
                  })
                  const alteredCount = evaluatedItems.filter(
                    i =>
                      i.resolvedLevel === 'ALTO' ||
                      i.resolvedLevel === 'MEDIO' ||
                      i.resolvedLevel === 'BAJO',
                  ).length

                  return (
                    <tr
                      key={order.id}
                      className="border-b last:border-b-0 transition-colors hover:bg-[var(--muted)]/50"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="mono font-medium">{order.folio}</p>
                        <p className="mono text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {order.scheduledDate}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-medium text-sm">
                          {col ? `${col.nombres} ${col.apellidos}` : order.collaboratorId}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          CI {col?.cedula} · {getCompanyDisplayName(comp)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-medium">{order.packageName}</p>
                        <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                          {EVALUATION_TYPE_META[order.evaluationType].short}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="mono font-medium">
                          {done}/{order.items.length}
                        </span>
                        {alteredCount > 0 && (
                          <span className="block text-[11px] text-amber-600">
                            {alteredCount} fuera de rango
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              order.status === 'EVALUADO_CON_CERTIFICADO' ||
                              order.status === 'LISTO_PARA_MEDICO'
                                ? 'bg-emerald-500'
                                : 'bg-blue-600'
                            }`}
                          />
                          <span>
                            {order.status === 'EVALUADO_CON_CERTIFICADO'
                              ? 'Evaluado'
                              : order.status === 'LISTO_PARA_MEDICO'
                                ? 'Listo para médico'
                                : 'Pendiente'}
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {canEditLab && (
                          <button
                            type="button"
                            onClick={() => openOrderEditor(order)}
                            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                            style={{ background: 'var(--primary)' }}
                          >
                            {order.status === 'EN_LABORATORIO' || order.status === 'PROGRAMADO'
                              ? 'Registrar resultados'
                              : 'Abrir'}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {filteredOrders.length === 0 && (
        <div
          className="rounded-2xl border p-10 text-center space-y-2"
          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
        >
          <FlaskConical className="w-8 h-8 mx-auto opacity-35" />
          <p className="text-sm font-bold">No hay órdenes en este filtro</p>
          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
            Cuando una empresa solicite exámenes o importe nómina con batería, aparecerán aquí.
          </p>
        </div>
      )}

      {/* MODAL: LAB RESULTS, LIVE ALERTS & OCR PHOTO SCANNER */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-xs">
          <div
            className="w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            {(() => {
              const col = db.collaborators.find(c => c.id === editingOrder.collaboratorId)
              const comp = db.companies.find(c => c.id === editingOrder.companyId)
              return (
                <div
                  className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                        {editingOrder.folio}
                      </span>
                      <span className="text-sm font-bold">
                        · {col?.nombres} {col?.apellidos} (CI {col?.cedula})
                      </span>
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      {getCompanyDisplayName(comp)} · {editingOrder.packageName}
                    </p>
                  </div>

                  {/* Mode Switcher: Automatic Photo OCR vs Manual */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <div
                      className="inline-flex rounded-xl border p-0.5 text-[11px] font-bold"
                      style={{ background: 'var(--muted)', borderColor: 'var(--border)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setEntryMode('AUTO_OCR')}
                        className="px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                        style={{
                          background: entryMode === 'AUTO_OCR' ? 'var(--primary)' : 'transparent',
                          color: entryMode === 'AUTO_OCR' ? '#fff' : 'var(--muted-foreground)',
                        }}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Automático (Foto OCR)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryMode('MANUAL')}
                        className="px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                        style={{
                          background: entryMode === 'MANUAL' ? 'var(--primary)' : 'transparent',
                          color: entryMode === 'MANUAL' ? '#fff' : 'var(--muted-foreground)',
                        }}
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                        Solo Manual
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingOrder(null)}
                      className="p-1.5 rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            })()}

            <div className="p-5 space-y-5 overflow-y-auto">
              {/* LIVE CLINICAL ALERTS SUMMARY BAR */}
              {(draftAlertCounts.ALTO > 0 ||
                draftAlertCounts.MEDIO > 0 ||
                draftAlertCounts.BAJO > 0 ||
                vitalAlerts.length > 0) && (
                <div
                  className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{
                    background:
                      draftAlertCounts.ALTO > 0
                        ? 'rgba(239, 68, 68, 0.08)'
                        : 'rgba(245, 158, 11, 0.08)',
                    borderColor: draftAlertCounts.ALTO > 0 ? '#ef4444' : '#f59e0b',
                  }}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle
                      className="w-4 h-4 shrink-0"
                      style={{ color: draftAlertCounts.ALTO > 0 ? '#dc2626' : '#d97706' }}
                    />
                    <span>
                      Alertas clínicas activas detectadas automáticamente (se resaltarán en la
                      Ficha FEMO del médico):
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draftAlertCounts.ALTO > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold badge-alto">
                        {draftAlertCounts.ALTO} ALTO
                      </span>
                    )}
                    {draftAlertCounts.MEDIO > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold badge-medio">
                        {draftAlertCounts.MEDIO} MEDIO
                      </span>
                    )}
                    {draftAlertCounts.BAJO > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold badge-bajo">
                        {draftAlertCounts.BAJO} BAJO
                      </span>
                    )}
                    {vitalAlerts.length > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold badge-observacion">
                        {vitalAlerts.length} Signos Vitales
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* ATTACH / IMPORT LAB REPORT PANEL */}
              {entryMode === 'AUTO_OCR' && (
                <div
                  className="rounded-xl border p-4 space-y-3"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <input
                    ref={fullScanInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={e => {
                      const f = e.target.files?.[0]
                      if (f) void processLabImage(f)
                      e.target.value = ''
                    }}
                    className="hidden"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold">
                        Importar informe de laboratorio (imagen o PDF)
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                        Adjunta el resultado para lectura óptica o completa los valores directamente en la tabla inferior.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => fullScanInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
                      style={{ background: 'var(--primary)' }}
                    >
                      {scanning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Adjuntar archivo
                    </button>
                  </div>

                  {/* Progress Bar */}
                  {scanning && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {scanStatus}
                        </span>
                        <span className="mono">{scanProgress}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${scanProgress}%`,
                            background: 'linear-gradient(90deg, #00529b, #00a3a6)',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Scanned Photos Strip */}
                  {draftPhotos.length > 0 && (
                    <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'rgba(0,82,155,0.2)' }}>
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                        Fotos e informes de esta orden ({draftPhotos.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {draftPhotos.map(photo => (
                          <div
                            key={photo.id}
                            className="rounded-xl border p-2 flex items-center gap-2.5 text-[11px]"
                            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                          >
                            {isPdf(photo) ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto(photo)}
                                className="w-11 h-11 rounded-lg border flex flex-col items-center justify-center cursor-pointer text-[9px] font-extrabold"
                                style={{ borderColor: 'var(--border)', color: '#dc2626' }}
                              >
                                <FileText className="w-4 h-4" />
                                PDF
                              </button>
                            ) : (
                              <img
                                src={photo.dataUrl}
                                alt={photo.fileName}
                                className="w-11 h-11 rounded-lg object-cover border cursor-pointer"
                                style={{ borderColor: 'var(--border)' }}
                                onClick={() => setPreviewPhoto(photo)}
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold truncate max-w-[160px]">{photo.fileName}</p>
                              <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                                {photo.detectedCodes.length} detectado(s) · {photo.scannedAt}
                              </p>
                              <div className="flex gap-2 mt-0.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewPhoto(photo)}
                                  className="text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                                  style={{ color: 'var(--primary)' }}
                                >
                                  <Eye className="w-3 h-3" /> {isPdf(photo) ? 'Ver PDF' : 'Ver foto'}
                                </button>
                                {!isPdf(photo) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowRawOcrId(prev => (prev === photo.id ? null : photo.id))
                                  }
                                  className="text-[10px] font-bold cursor-pointer"
                                  style={{ color: 'var(--accent)' }}
                                >
                                  {showRawOcrId === photo.id ? 'Ocultar texto' : 'Ver texto OCR'}
                                </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      {showRawOcrId && (
                        <pre
                          className="mono text-[10px] p-3 rounded-xl border max-h-32 overflow-y-auto whitespace-pre-wrap"
                          style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                        >
                          {draftPhotos.find(p => p.id === showRawOcrId)?.extractedText ||
                            '(Sin texto legible)'}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Vitals & Anthropometry */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--primary)' }}
                  >
                    <Activity className="w-4 h-4" />
                    Enfermería · Signos Vitales y Antropometría (se precargan en FEMO)
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="mono text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                      IMC: {draftVitals.imc} kg/m²
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Presión Arterial</label>
                    <input
                      value={draftVitals.presionArterial}
                      onChange={e => updateVitalField('presionArterial', e.target.value)}
                      placeholder="120/80"
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">FC (lpm)</label>
                    <input
                      type="number"
                      value={draftVitals.frecuenciaCardiaca}
                      onChange={e => updateVitalField('frecuenciaCardiaca', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">SatO2 (%)</label>
                    <input
                      type="number"
                      value={draftVitals.saturacionO2}
                      onChange={e => updateVitalField('saturacionO2', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={draftVitals.temperatura}
                      onChange={e => updateVitalField('temperatura', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Peso (kg)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={draftVitals.pesoKg}
                      onChange={e => updateVitalField('pesoKg', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Talla (cm)</label>
                    <input
                      type="number"
                      value={draftVitals.tallaCm}
                      onChange={e => updateVitalField('tallaCm', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">FR (rpm)</label>
                    <input
                      type="number"
                      value={draftVitals.frecuenciaRespiratoria}
                      onChange={e =>
                        updateVitalField('frecuenciaRespiratoria', Number(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Perím. Abd. (cm)</label>
                    <input
                      type="number"
                      value={draftVitals.perimetroAbdominal ?? 85}
                      onChange={e =>
                        updateVitalField('perimetroAbdominal', Number(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--border)',
                        color: 'var(--foreground)',
                      }}
                    />
                  </div>
                </div>

                {/* Live Vitals Alerts */}
                {vitalAlerts.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {vitalAlerts.map((va, idx) => (
                      <div
                        key={idx}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1.5 ${
                          ALERT_LEVEL_META[va.level].badgeClass
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          <strong>{va.level}:</strong> {va.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Exam Results List with Live Bajo/Normal/Medio/Alto Indicators */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                    Resultados de Exámenes Complementarios ({draftItems.length})
                  </h3>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full badge-bajo">BAJO</span>
                    <span className="px-2 py-0.5 rounded-full badge-apto">NORMAL</span>
                    <span className="px-2 py-0.5 rounded-full badge-medio">MEDIO</span>
                    <span className="px-2 py-0.5 rounded-full badge-alto">ALTO</span>
                  </div>
                </div>

                {draftItems.map((item, idx) => {
                  const evalRes = evaluateExamResult(item.examCode, item.resultValue)
                  const level: ExamAlertLevel = evalRes.alertLevel
                  const levelMeta = ALERT_LEVEL_META[level]
                  const hasAlert = level === 'BAJO' || level === 'MEDIO' || level === 'ALTO'

                  return (
                    <div
                      key={item.examId}
                      className="rounded-xl border p-3.5 space-y-2.5 transition-all"
                      style={{
                        background: hasAlert ? levelMeta.softBg : 'var(--background)',
                        borderColor: hasAlert ? levelMeta.borderColor : 'var(--border)',
                      }}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                        <div className="md:col-span-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="mono text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
                              {item.examCode} · {item.category}
                            </span>
                            {item.entryMode === 'OCR_FOTO' && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded badge-pendiente flex items-center gap-0.5">
                                <Camera className="w-2.5 h-2.5" />
                                Auto OCR
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold mt-0.5">{item.examName}</p>
                          <p className="text-[10px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                            Ref: {item.referenceRange}
                          </p>
                        </div>

                        <div className="md:col-span-5 space-y-1.5">
                          <div className="flex gap-1.5">
                            <input
                              value={item.resultValue}
                              onChange={e => handleManualResultChange(idx, e.target.value)}
                              placeholder="Ej. 132 mg/dL, Hb 11.4, 34 dB, 20/40..."
                              className="flex-1 px-3 py-2 rounded-lg border text-xs font-medium"
                              style={{
                                background: 'var(--card)',
                                borderColor: hasAlert ? levelMeta.borderColor : 'var(--border)',
                                color: 'var(--foreground)',
                              }}
                            />
                            <label
                              className="px-2.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 hover:border-[#00529b]"
                              style={{
                                background: 'var(--card)',
                                borderColor: 'var(--border)',
                                color: 'var(--primary)',
                              }}
                              title="Subir foto o PDF solo para este examen"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                className="hidden"
                                disabled={scanning}
                                onChange={e => {
                                  const f = e.target.files?.[0]
                                  if (f) void processLabImage(f, idx)
                                  e.target.value = ''
                                }}
                              />
                            </label>
                          </div>
                          <input
                            value={item.observations ?? ''}
                            onChange={e =>
                              setDraftItems(prev =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, observations: e.target.value } : x,
                                ),
                              )
                            }
                            placeholder="Observación clínica opcional..."
                            className="w-full px-3 py-1.5 rounded-lg border text-[11px]"
                            style={{
                              background: 'var(--card)',
                              borderColor: 'var(--border)',
                              color: 'var(--foreground)',
                            }}
                          />
                        </div>

                        {/* 4-Level Automatic Severity Gauge (Read-only, auto-calculated from exam result) */}
                        <div className="md:col-span-3 space-y-1.5">
                          <div
                            className="grid grid-cols-4 gap-1 select-none"
                            title="Calculado automáticamente según el valor del examen"
                          >
                            {(['BAJO', 'NORMAL', 'MEDIO', 'ALTO'] as const).map(lvl => {
                              const active = level === lvl
                              const m = ALERT_LEVEL_META[lvl]
                              return (
                                <span
                                  key={lvl}
                                  className={`py-1.5 rounded-md text-[9px] font-extrabold text-center transition-all border ${
                                    active ? m.badgeClass : 'opacity-45'
                                  }`}
                                  style={
                                    active
                                      ? { borderWidth: '1.5px', borderColor: m.accentColor }
                                      : {
                                          background: 'var(--card)',
                                          borderColor: 'var(--border)',
                                          color: 'var(--muted-foreground)',
                                        }
                                  }
                                >
                                  {lvl}
                                </span>
                              )
                            })}
                          </div>
                          <p
                            className="text-[10px] font-bold text-center"
                            style={{ color: levelMeta.accentColor }}
                          >
                            {levelMeta.label} (Auto)
                          </p>
                        </div>
                      </div>

                      {/* Real-time Clinical Alert Banner when BAJO / MEDIO / ALTO */}
                      {hasAlert && (
                        <div
                          className={`rounded-lg px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${levelMeta.badgeClass}`}
                        >
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              <strong>{evalRes.alertTitle}:</strong>{' '}
                              {item.alertMessage || evalRes.alertMessage}
                            </span>
                          </div>
                          {(item.suggestedCie10?.length || evalRes.suggestedCie10.length) > 0 && (
                            <span className="mono text-[10px] font-extrabold px-2 py-0.5 rounded bg-white/70 text-slate-900">
                              CIE-10 sugerido:{' '}
                              {(item.suggestedCie10?.length
                                ? item.suggestedCie10
                                : evalRes.suggestedCie10
                              ).join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div
              className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                Cancelar
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveLab(false)}
                  className="px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Guardar avance
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveLab(true)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  Finalizar y enviar a médico
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal rápido de toma de Signos Vitales (Enfermería) */}
      {vitalsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="text-base font-semibold">Registro de Signos Vitales</h2>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  Responsable: {currentUser.name} · Visible de inmediato en la consulta médica
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVitalsModalOpen(false)}
                className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Paciente</label>
                <select
                  value={vitalsColId}
                  onChange={e => setVitalsColId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                >
                  {allowedCollaborators.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.apellidos} {c.nombres} · CI {c.cedula}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    TA (mmHg)
                  </label>
                  <input
                    type="text"
                    value={quickVitals.presionArterial}
                    onChange={e => updateQuickVitalField('presionArterial', e.target.value)}
                    placeholder="120/80"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    FC (lpm)
                  </label>
                  <input
                    type="number"
                    value={quickVitals.frecuenciaCardiaca}
                    onChange={e => updateQuickVitalField('frecuenciaCardiaca', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    FR (rpm)
                  </label>
                  <input
                    type="number"
                    value={quickVitals.frecuenciaRespiratoria}
                    onChange={e => updateQuickVitalField('frecuenciaRespiratoria', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    SpO2 (%)
                  </label>
                  <input
                    type="number"
                    value={quickVitals.saturacionO2}
                    onChange={e => updateQuickVitalField('saturacionO2', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Temp. (°C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={quickVitals.temperatura}
                    onChange={e => updateQuickVitalField('temperatura', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Peso (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={quickVitals.pesoKg}
                    onChange={e => updateQuickVitalField('pesoKg', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Talla (cm)
                  </label>
                  <input
                    type="number"
                    value={quickVitals.tallaCm}
                    onChange={e => updateQuickVitalField('tallaCm', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    IMC (auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={quickVitals.imc}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-semibold"
                    style={{ background: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              </div>
            </div>

            <div
              className="px-5 py-3.5 border-t flex items-center justify-end gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setVitalsModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveQuickVitals}
                className="px-4 py-2 rounded-lg text-xs font-medium text-white cursor-pointer"
                style={{ background: 'var(--primary)' }}
              >
                Guardar signos vitales
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visor de foto o PDF del informe */}
      {previewPhoto && (
        <DocumentViewerModal
          doc={{
            fileName: previewPhoto.fileName,
            mimeType: previewPhoto.mimeType ?? 'image/jpeg',
            dataUrl: previewPhoto.dataUrl,
          }}
          title="Informe de laboratorio"
          onClose={() => setPreviewPhoto(null)}
        />
      )}
    </div>
  )
}
