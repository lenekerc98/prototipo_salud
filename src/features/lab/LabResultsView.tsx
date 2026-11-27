import { useMemo, useState } from 'react'
import {
  Activity,
  CheckCircle2,
  FlaskConical,
  Search,
  Send,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react'
import { calculateImc, EVALUATION_TYPE_META } from '@/domain/catalogs'
import type { ExamOrder, ExamOrderItem, UserAccount, VitalSigns } from '@/domain/types'
import { useApp } from '@/store/AppContext'

interface Props {
  currentUser: UserAccount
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
      return '8.450 U/L (dentro de rango normal)'
    case 'TOX-002':
      return 'Negativo en los 5 parámetros'
    case 'AUD-001':
      return 'Umbral bilateral ≤ 20 dB en todas las frecuencias'
    case 'RES-001':
      return 'FVC 95% · FEV1 92% · FEV1/FVC 81% (Normal)'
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

export function LabResultsView({ currentUser }: Props) {
  const { db, updateExamOrderLab } = useApp()
  const [companyFilter, setCompanyFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('PENDING')
  const [search, setSearch] = useState('')
  const [editingOrder, setEditingOrder] = useState<ExamOrder | null>(null)
  const [draftItems, setDraftItems] = useState<ExamOrderItem[]>([])
  const [draftVitals, setDraftVitals] = useState<VitalSigns>(DEFAULT_VITALS)

  const canEditLab =
    currentUser.role === 'superadmin' ||
    currentUser.role === 'laboratorio' ||
    currentUser.role === 'medico'

  const filteredOrders = useMemo(() => {
    return db.examOrders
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
          (comp?.nombreComercial ?? '').toLowerCase().includes(q)
        )
      })
  }, [db.examOrders, db.collaborators, db.companies, companyFilter, statusFilter, search])

  function openOrderEditor(order: ExamOrder) {
    setEditingOrder(order)
    setDraftItems(order.items.map(i => ({ ...i })))
    setDraftVitals(order.vitals ? { ...order.vitals } : { ...DEFAULT_VITALS })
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

  function fillNormalDemoResults() {
    const today = new Date().toISOString().slice(0, 10)
    setDraftItems(prev =>
      prev.map(item => ({
        ...item,
        status: 'COMPLETADO',
        resultValue: item.resultValue || getDemoNormalValue(item.examCode),
        interpretation: item.interpretation === 'PENDIENTE' ? 'NORMAL' : item.interpretation,
        completedAt: today,
        completedBy: currentUser.name,
      })),
    )
  }

  function handleSaveLab(markReadyForDoctor: boolean) {
    if (!editingOrder) return
    const today = new Date().toISOString().slice(0, 10)
    const normalizedItems: ExamOrderItem[] = draftItems.map(item => {
      const hasVal = item.resultValue.trim().length > 0
      if (markReadyForDoctor || hasVal) {
        return {
          ...item,
          status: hasVal || markReadyForDoctor ? 'COMPLETADO' : item.status,
          resultValue: hasVal ? item.resultValue : getDemoNormalValue(item.examCode),
          interpretation: item.interpretation === 'PENDIENTE' ? 'NORMAL' : item.interpretation,
          completedAt: item.completedAt ?? today,
          completedBy: item.completedBy ?? currentUser.name,
        }
      }
      return item
    })

    updateExamOrderLab(editingOrder.id, normalizedItems, draftVitals, markReadyForDoctor)
    setEditingOrder(null)
  }

  const pendingCount = db.examOrders.filter(
    o => o.status === 'PROGRAMADO' || o.status === 'EN_LABORATORIO',
  ).length
  const readyCount = db.examOrders.filter(o => o.status === 'LISTO_PARA_MEDICO').length

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">
            Laboratorio, Enfermería y Resultados
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Registra signos vitales y resultados de exámenes complementarios; al completarlos se
            precargan automáticamente en la ficha FEMO del médico.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl font-bold badge-pendiente">
            {pendingCount} Pendientes Lab
          </span>
          <span className="px-3 py-1.5 rounded-xl font-bold badge-proceso">
            {readyCount} Listos p/ Médico
          </span>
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
          <option value="ALL">Todas las empresas</option>
          {db.companies.map(c => (
            <option key={c.id} value={c.id}>
              {c.nombreComercial}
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

      {/* Orders List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredOrders.map(order => {
          const col = db.collaborators.find(c => c.id === order.collaboratorId)
          const comp = db.companies.find(c => c.id === order.companyId)
          const done = order.items.filter(i => i.status === 'COMPLETADO').length
          const altered = order.items.filter(i => i.interpretation === 'ALTERADO').length

          return (
            <div
              key={order.id}
              className="rounded-2xl border p-4 sm:p-5 space-y-3"
              style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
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
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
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
                  <h3 className="font-display font-bold text-base mt-1">
                    {col ? `${col.nombres} ${col.apellidos}` : order.collaboratorId}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    {comp?.nombreComercial} · CI <span className="mono">{col?.cedula}</span> ·{' '}
                    {col?.puestoTrabajo}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="mono text-sm font-extrabold" style={{ color: 'var(--accent)' }}>
                    {done}/{order.items.length}
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                    exámenes
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {order.items.map(it => (
                  <span
                    key={it.examId}
                    className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                      it.interpretation === 'ALTERADO'
                        ? 'badge-observacion'
                        : it.status === 'COMPLETADO'
                          ? 'badge-apto'
                          : 'badge-neutro'
                    }`}
                  >
                    {it.examCode}: {it.examName.split(' ')[0]}
                  </span>
                ))}
              </div>

              {altered > 0 && (
                <p className="text-[11px] font-semibold text-amber-600">
                  ⚠ {altered} examen(es) con hallazgo alterado — destacado para valoración médica.
                </p>
              )}

              <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  Fecha: {order.scheduledDate} · {order.packageName}
                </span>
                {canEditLab && (
                  <button
                    type="button"
                    onClick={() => openOrderEditor(order)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    style={{
                      background:
                        order.status === 'EN_LABORATORIO' || order.status === 'PROGRAMADO'
                          ? 'var(--primary)'
                          : 'var(--accent)',
                    }}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    {order.status === 'EN_LABORATORIO' || order.status === 'PROGRAMADO'
                      ? 'Ingresar Resultados'
                      : 'Ver / Editar Resultados'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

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

      {/* MODAL: LAB RESULTS & VITALS ENTRY */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs">
          <div
            className="w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
          >
            {(() => {
              const col = db.collaborators.find(c => c.id === editingOrder.collaboratorId)
              const comp = db.companies.find(c => c.id === editingOrder.companyId)
              return (
                <div
                  className="px-5 py-4 border-b flex items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="mono text-xs font-bold" style={{ color: 'var(--primary)' }}>
                        {editingOrder.folio}
                      </span>
                      <span className="text-xs font-bold">
                        · {col?.nombres} {col?.apellidos} (CI {col?.cedula})
                      </span>
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      {comp?.nombreComercial} · {editingOrder.packageName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={fillNormalDemoResults}
                      className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      style={{
                        background: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Autocompletar normales (Demo)
                    </button>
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
              {/* Vitals & Anthropometry */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                    <Activity className="w-4 h-4" />
                    Enfermería · Signos Vitales y Antropometría (se precargan en FEMO)
                  </h3>
                  <span className="mono text-xs font-bold px-2.5 py-0.5 rounded-full badge-pendiente">
                    IMC: {draftVitals.imc} kg/m²
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Presión Arterial</label>
                    <input
                      value={draftVitals.presionArterial}
                      onChange={e => updateVitalField('presionArterial', e.target.value)}
                      placeholder="120/80"
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">FC (lpm)</label>
                    <input
                      type="number"
                      value={draftVitals.frecuenciaCardiaca}
                      onChange={e => updateVitalField('frecuenciaCardiaca', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">SatO2 (%)</label>
                    <input
                      type="number"
                      value={draftVitals.saturacionO2}
                      onChange={e => updateVitalField('saturacionO2', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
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
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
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
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Talla (cm)</label>
                    <input
                      type="number"
                      value={draftVitals.tallaCm}
                      onChange={e => updateVitalField('tallaCm', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border mono"
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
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
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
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
                      style={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                  </div>
                </div>
              </div>

              {/* Exam Results Table */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                  Resultados de Exámenes Complementarios ({draftItems.length})
                </h3>
                {draftItems.map((item, idx) => (
                  <div
                    key={item.examId}
                    className="rounded-xl border p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
                    style={{ background: 'var(--background)', borderColor: 'var(--border)' }}
                  >
                    <div className="md:col-span-4">
                      <span className="mono text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
                        {item.examCode} · {item.category}
                      </span>
                      <p className="text-xs font-bold mt-0.5">{item.examName}</p>
                      <p className="text-[10px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                        Ref: {item.referenceRange}
                      </p>
                    </div>
                    <div className="md:col-span-5 space-y-1.5">
                      <input
                        value={item.resultValue}
                        onChange={e => {
                          const val = e.target.value
                          setDraftItems(prev =>
                            prev.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    resultValue: val,
                                    status: val.trim() ? 'COMPLETADO' : 'PENDIENTE',
                                    interpretation:
                                      val.trim() && x.interpretation === 'PENDIENTE'
                                        ? 'NORMAL'
                                        : x.interpretation,
                                  }
                                : x,
                            ),
                          )
                        }}
                        placeholder="Ingresa resultado (ej. 88 mg/dL · Normal)"
                        className="w-full px-3 py-2 rounded-lg border text-xs"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      />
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
                    <div className="md:col-span-3 flex flex-col gap-1.5">
                      <select
                        value={item.interpretation}
                        onChange={e =>
                          setDraftItems(prev =>
                            prev.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    interpretation: e.target.value as ExamOrderItem['interpretation'],
                                  }
                                : x,
                            ),
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-lg border text-xs font-bold"
                        style={{
                          background: 'var(--card)',
                          borderColor: 'var(--border)',
                          color: 'var(--foreground)',
                        }}
                      >
                        <option value="PENDIENTE">Pendiente</option>
                        <option value="NORMAL">Normal</option>
                        <option value="ALTERADO">Alterado (Alerta)</option>
                      </select>
                      <span
                        className={`text-[10px] text-center font-bold py-0.5 rounded-full ${
                          item.interpretation === 'ALTERADO'
                            ? 'badge-observacion'
                            : item.interpretation === 'NORMAL'
                              ? 'badge-apto'
                              : 'badge-neutro'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                ))}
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
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  <Send className="w-3 h-3" />
                  Finalizar y Derivar a Médico
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
