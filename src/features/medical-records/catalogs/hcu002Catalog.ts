import type { Hcu002Data } from '@/domain/types'

/**
 * Formulario SNS-MSP / HCU-form.002 / 2021 · Consulta externa.
 * Las casillas se marcan cuando HAY patología; lo no marcado se entiende sin patología.
 */

/** C y D. Antecedentes patológicos personales / familiares. */
export const HCU002_ANTECEDENTES = [
  { id: '1', label: 'Cardiopatía' },
  { id: '2', label: 'Hipertensión' },
  { id: '3', label: 'Enf. cerebro vascular' },
  { id: '4', label: 'Endocrino metabólico' },
  { id: '5', label: 'Cáncer' },
  { id: '6', label: 'Tuberculosis' },
  { id: '7', label: 'Enf. mental' },
  { id: '8', label: 'Enf. infecciosa' },
  { id: '9', label: 'Mal formación' },
  { id: '10', label: 'Otro' },
] as const

/** G. Revisión actual de órganos y sistemas. */
export const HCU002_ORGANOS = [
  { id: '1', label: 'Órganos de los sentidos' },
  { id: '2', label: 'Respiratorio' },
  { id: '3', label: 'Cardiovascular' },
  { id: '4', label: 'Digestivo' },
  { id: '5', label: 'Genital' },
  { id: '6', label: 'Urinario' },
  { id: '7', label: 'Músculo esquelético' },
  { id: '8', label: 'Endocrino' },
  { id: '9', label: 'Hemo linfático' },
  { id: '10', label: 'Nervioso' },
] as const

/** H. Examen físico regional (1R–15R). */
export const HCU002_REGIONAL = [
  { id: '1R', label: 'Piel - faneras' },
  { id: '2R', label: 'Cabeza' },
  { id: '3R', label: 'Ojos' },
  { id: '4R', label: 'Oídos' },
  { id: '5R', label: 'Nariz' },
  { id: '6R', label: 'Boca' },
  { id: '7R', label: 'Oro faringe' },
  { id: '8R', label: 'Cuello' },
  { id: '9R', label: 'Axilas - mamas' },
  { id: '10R', label: 'Tórax' },
  { id: '11R', label: 'Abdomen' },
  { id: '12R', label: 'Columna vertebral' },
  { id: '13R', label: 'Ingle - periné' },
  { id: '14R', label: 'Miembros superiores' },
  { id: '15R', label: 'Miembros inferiores' },
] as const

/** H. Examen físico sistémico (1S–10S). */
export const HCU002_SISTEMICO = [
  { id: '1S', label: 'Órganos de los sentidos' },
  { id: '2S', label: 'Respiratorio' },
  { id: '3S', label: 'Cardiovascular' },
  { id: '4S', label: 'Digestivo' },
  { id: '5S', label: 'Genital' },
  { id: '6S', label: 'Urinario' },
  { id: '7S', label: 'Músculo esquelético' },
  { id: '8S', label: 'Endocrino' },
  { id: '9S', label: 'Hemo linfático' },
  { id: '10S', label: 'Neurológico' },
] as const

/** El formulario impreso tiene 6 filas de diagnóstico. */
export const HCU002_MAX_DIAGNOSTICOS = 6

export function createEmptyHcu002(previous?: Hcu002Data): Hcu002Data {
  return {
    // Los antecedentes se arrastran de la consulta anterior; lo del día (G, H, F) empieza vacío
    antecedentesPersonales: previous?.antecedentesPersonales ?? [],
    antecedentesPersonalesDesc: previous?.antecedentesPersonalesDesc ?? '',
    antecedentesFamiliares: previous?.antecedentesFamiliares ?? [],
    antecedentesFamiliaresDesc: previous?.antecedentesFamiliaresDesc ?? '',
    revisionOrganos: [],
    examenRegional: [],
    examenSistemico: [],
  }
}

function labelsOf(list: readonly { id: string; label: string }[], ids: string[]): string {
  return list
    .filter(x => ids.includes(x.id))
    .map(x => `${x.id}. ${x.label}`)
    .join(', ')
}

/** Texto resumido (campos heredados, impresión y PDF) de una sección con casillas + descripción. */
export function summarizeChecks(
  list: readonly { id: string; label: string }[],
  ids: string[],
  descripcion: string,
  sinPatologia = 'Sin patología aparente.',
): string {
  const marcadas = labelsOf(list, ids)
  const desc = descripcion.trim()
  if (!marcadas && !desc) return sinPatologia
  if (!marcadas) return desc
  return desc ? `Con patología en: ${marcadas} — ${desc}` : `Con patología en: ${marcadas}.`
}

/** Formas farmacéuticas frecuentes (receta AM 1124: forma farmacéutica obligatoria). */
export const FORMAS_FARMACEUTICAS = [
  'Tableta',
  'Tableta recubierta',
  'Cápsula',
  'Jarabe',
  'Suspensión oral',
  'Solución oral (gotas)',
  'Solución inyectable',
  'Polvo para inyección',
  'Crema',
  'Ungüento',
  'Gel',
  'Solución oftálmica',
  'Solución ótica',
  'Inhalador (aerosol)',
  'Supositorio',
  'Óvulo',
  'Parche transdérmico',
  'Sobre (polvo oral)',
] as const

export const VIAS_ADMINISTRACION = [
  'Oral',
  'Sublingual',
  'Intramuscular',
  'Intravenosa',
  'Subcutánea',
  'Tópica',
  'Oftálmica',
  'Ótica',
  'Nasal',
  'Inhalatoria',
  'Rectal',
  'Vaginal',
] as const
