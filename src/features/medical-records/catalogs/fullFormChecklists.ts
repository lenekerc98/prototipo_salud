import { EPP_OPTIONS, RISK_FACTOR_OPTIONS } from '@/domain/catalogs'
import type {
  ConsultationLabOrderRequest,
  FemoEvaluation,
  PhysiotherapyPlan,
  RiskFactorSelection,
} from '@/domain/types'
import {
  LAB_ORDER_SECTIONS,
  PHYSIO_PLAN_GROUPS,
} from '@/features/medical-records/catalogs/clinicalOrdersCatalog'

/**
 * Impresión de FORMULARIO COMPLETO: en papel/PDF se muestran TODAS las opciones
 * del formato oficial y se marca con X únicamente lo seleccionado por el médico.
 * Las opciones personalizadas (no incluidas en el catálogo) se añaden al final del grupo.
 */
export interface FullChecklistItem {
  label: string
  checked: boolean
}

export interface FullChecklistGroup {
  title: string
  subtitle?: string
  items: FullChecklistItem[]
}

const norm = (s: string) => s.trim().toLowerCase()

export function buildFullChecklist(
  options: readonly string[],
  selected: readonly string[] | undefined,
): FullChecklistItem[] {
  const sel = new Set((selected ?? []).map(norm))
  const known = new Set(options.map(norm))
  const items = options.map(label => ({ label, checked: sel.has(norm(label)) }))
  for (const extra of selected ?? []) {
    if (extra.trim() && !known.has(norm(extra))) items.push({ label: extra, checked: true })
  }
  return items
}

export function countChecked(groups: FullChecklistGroup[]): number {
  return groups.reduce((acc, g) => acc + g.items.filter(i => i.checked).length, 0)
}

/** FEMO · Bloque G: 6 categorías de factores de riesgo con todas sus opciones. */
export function buildFemoRiskGroups(risks: RiskFactorSelection | undefined): FullChecklistGroup[] {
  const cats: [keyof RiskFactorSelection, string][] = [
    ['fisicos', 'FÍSICOS'],
    ['mecanicos', 'MECÁNICOS'],
    ['quimicos', 'QUÍMICOS'],
    ['biologicos', 'BIOLÓGICOS'],
    ['ergonomicos', 'ERGONÓMICOS'],
    ['psicosociales', 'PSICOSOCIALES'],
  ]
  return cats.map(([key, title]) => ({
    title,
    items: buildFullChecklist(RISK_FACTOR_OPTIONS[key], risks?.[key]),
  }))
}

/** FEMO · Bloque M: catálogo completo de EPP. */
export function buildFemoEppChecklist(ev: FemoEvaluation | undefined): FullChecklistItem[] {
  return buildFullChecklist(EPP_OPTIONS, ev?.eppRecomendado)
}

/** Orden de laboratorio completa (23 secciones · anverso y reverso). */
export function buildLabOrderGroups(
  req: ConsultationLabOrderRequest | undefined,
  face?: 'ANVERSO' | 'REVERSO',
): FullChecklistGroup[] {
  const selected = req?.selectedTests ?? []
  return LAB_ORDER_SECTIONS.filter(s => !face || s.face === face).map(sec => ({
    title: sec.title,
    items: buildFullChecklist(
      sec.tests,
      selected.filter(t => t.section === sec.title).map(t => t.testName),
    ),
  }))
}

/** Plan de terapia física y rehabilitación completo (5 bloques). */
export function buildPhysioPlanGroups(plan: PhysiotherapyPlan | undefined): FullChecklistGroup[] {
  const selected = plan?.selectedItems ?? []
  return PHYSIO_PLAN_GROUPS.map(grp => ({
    title: grp.title,
    items: buildFullChecklist(
      grp.items,
      selected.filter(s => s.group === grp.title).map(s => s.item),
    ),
  }))
}

export function hasLabOrder(req: ConsultationLabOrderRequest | undefined): boolean {
  return Boolean(req && (req.selectedTests.length > 0 || req.otrosExamenes?.trim()))
}

export function hasPhysioPlan(plan: PhysiotherapyPlan | undefined): boolean {
  return Boolean(plan && plan.selectedItems.length > 0)
}
