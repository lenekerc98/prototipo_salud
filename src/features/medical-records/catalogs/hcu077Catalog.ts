import { createDefaultPhysicalExam } from '@/domain/catalogs'
import type {
  Collaborator,
  Hcu077Antecedente,
  FemoEvaluation,
  Hcu077CalificacionIess,
  Hcu077Consumo,
  Hcu077Data,
  Hcu077ExamenPrevio,
  PhysicalRegionEntry,
  PhysicalRegionKey,
} from '@/domain/types'

// ═══ Opciones de la Sección A (HCU-077) ═══
export const HCU077_RELIGIONES = ['Católica', 'Evangélica', 'Testigos de Jehová', 'Mormona', 'Otras']
export const HCU077_LATERALIDAD = ['Diestro', 'Zurdo', 'Ambidiestro']
export const HCU077_ORIENTACION = [
  'Lesbiana',
  'Gay',
  'Bisexual',
  'Heterosexual',
  'No sabe / no responde',
]
export const HCU077_IDENTIDAD = [
  'Femenino',
  'Masculino',
  'Trans-femenino',
  'Trans-masculino',
  'No sabe / no responde',
]

// ═══ Sección C: sugerencias para la lista de antecedentes ═══
export const HCU077_SUGERENCIAS_CLINICOS = [
  'Hipertensión arterial',
  'Diabetes mellitus tipo 2',
  'Dislipidemia',
  'Asma bronquial',
  'Hipotiroidismo',
  'Gastritis',
  'Migraña',
  'Lumbalgia crónica',
  'Obesidad',
  'Alergia a medicamentos',
  'Hospitalización',
  'COVID-19',
]
export const HCU077_SUGERENCIAS_QUIRURGICOS = [
  'Apendicectomía',
  'Colecistectomía',
  'Cesárea',
  'Herniorrafia inguinal',
  'Hernioplastia umbilical',
  'Amigdalectomía',
  'Artroscopia de rodilla',
  'Osteosíntesis por fractura',
  'Histerectomía',
  'Cirugía refractiva ocular',
]

/** Convierte un texto antiguo ("HTA; gastritis") en filas de antecedentes. */
export function antecedentesFromText(text?: string): Hcu077Antecedente[] {
  return (text ?? '')
    .split(/\n|;/)
    .map(t => t.trim())
    .filter(Boolean)
    .map(descripcion => ({ descripcion, anio: '', observacion: '' }))
}

/** Texto resumido de la lista (para impresión, PDF y fichas antiguas). */
export function antecedentesToText(list: Hcu077Antecedente[]): string {
  return list
    .filter(a => a.descripcion.trim())
    .map(a =>
      [a.descripcion.trim(), a.anio.trim() && `(${a.anio.trim()})`, a.observacion.trim() && `— ${a.observacion.trim()}`]
        .filter(Boolean)
        .join(' '),
    )
    .join('; ')
}

// ═══ Sección D: riesgos de empleos anteriores ═══
export const HCU077_RIESGOS_EMPLEO = [
  'Físico',
  'Mecánico',
  'Químico',
  'Biológico',
  'Ergonómico',
  'Psicosocial',
]

// ═══ Sección E: antecedentes familiares ═══
export const HCU077_ANT_FAMILIARES = [
  { id: '1', label: 'Enfermedad cardio-vascular' },
  { id: '2', label: 'Enfermedad metabólica' },
  { id: '3', label: 'Enfermedad neurológica' },
  { id: '4', label: 'Enfermedad oncológica' },
  { id: '5', label: 'Enfermedad infecciosa' },
  { id: '6', label: 'Enfermedad hereditaria / congénita' },
  { id: '7', label: 'Discapacidades' },
  { id: '8', label: 'Otros' },
]

// ═══ Sección I: revisión actual de órganos y sistemas ═══
export const HCU077_ORGANOS_SISTEMAS = [
  { id: '1', label: 'Piel - anexos' },
  { id: '2', label: 'Órganos de los sentidos' },
  { id: '3', label: 'Respiratorio' },
  { id: '4', label: 'Cardio-vascular' },
  { id: '5', label: 'Digestivo' },
  { id: '6', label: 'Genito - urinario' },
  { id: '7', label: 'Músculo esquelético' },
  { id: '8', label: 'Endocrino' },
  { id: '9', label: 'Hemo linfático' },
  { id: '10', label: 'Nervioso' },
]

// ═══ Sección K: examen físico regional (13 regiones con sub-ítems, igual al formulario) ═══
export interface Hcu077Region {
  num: string
  label: string
  items: { key: string; label: string; legacy: PhysicalRegionKey }[]
}

export const HCU077_REGIONES: Hcu077Region[] = [
  {
    num: '1',
    label: 'Piel',
    items: [
      { key: '1a', label: 'Cicatrices', legacy: 'pielFaneras' },
      { key: '1b', label: 'Tatuajes', legacy: 'pielFaneras' },
      { key: '1c', label: 'Piel y faneras', legacy: 'pielFaneras' },
    ],
  },
  {
    num: '2',
    label: 'Ojos',
    items: [
      { key: '2a', label: 'Párpados', legacy: 'ojos' },
      { key: '2b', label: 'Conjuntivas', legacy: 'ojos' },
      { key: '2c', label: 'Pupilas', legacy: 'ojos' },
      { key: '2d', label: 'Córnea', legacy: 'ojos' },
      { key: '2e', label: 'Motilidad', legacy: 'ojos' },
    ],
  },
  {
    num: '3',
    label: 'Oído',
    items: [
      { key: '3a', label: 'C. auditivo externo', legacy: 'oidos' },
      { key: '3b', label: 'Pabellón', legacy: 'oidos' },
      { key: '3c', label: 'Tímpanos', legacy: 'oidos' },
    ],
  },
  {
    num: '4',
    label: 'Oro faringe',
    items: [
      { key: '4a', label: 'Labios', legacy: 'orofaringe' },
      { key: '4b', label: 'Lengua', legacy: 'orofaringe' },
      { key: '4c', label: 'Faringe', legacy: 'orofaringe' },
      { key: '4d', label: 'Amígdalas', legacy: 'orofaringe' },
      { key: '4e', label: 'Dentadura', legacy: 'orofaringe' },
    ],
  },
  {
    num: '5',
    label: 'Nariz',
    items: [
      { key: '5a', label: 'Tabique', legacy: 'orofaringe' },
      { key: '5b', label: 'Cornetes', legacy: 'orofaringe' },
      { key: '5c', label: 'Mucosas', legacy: 'orofaringe' },
      { key: '5d', label: 'Senos paranasales', legacy: 'orofaringe' },
    ],
  },
  {
    num: '6',
    label: 'Cuello',
    items: [
      { key: '6a', label: 'Tiroides / masas', legacy: 'cuello' },
      { key: '6b', label: 'Movilidad', legacy: 'cuello' },
    ],
  },
  {
    num: '7',
    label: 'Tórax',
    items: [
      { key: '7a', label: 'Mamas', legacy: 'toraxPulmones' },
      { key: '7b', label: 'Corazón', legacy: 'corazon' },
    ],
  },
  {
    num: '8',
    label: 'Tórax',
    items: [
      { key: '8a', label: 'Pulmones', legacy: 'toraxPulmones' },
      { key: '8b', label: 'Parrilla costal', legacy: 'toraxPulmones' },
    ],
  },
  {
    num: '9',
    label: 'Abdomen',
    items: [
      { key: '9a', label: 'Vísceras', legacy: 'abdomen' },
      { key: '9b', label: 'Pared abdominal', legacy: 'abdomen' },
    ],
  },
  {
    num: '10',
    label: 'Columna',
    items: [
      { key: '10a', label: 'Flexibilidad', legacy: 'columnaVertebral' },
      { key: '10b', label: 'Desviación', legacy: 'columnaVertebral' },
      { key: '10c', label: 'Dolor', legacy: 'columnaVertebral' },
    ],
  },
  {
    num: '11',
    label: 'Pelvis',
    items: [
      { key: '11a', label: 'Pelvis', legacy: 'abdomen' },
      { key: '11b', label: 'Genitales', legacy: 'abdomen' },
    ],
  },
  {
    num: '12',
    label: 'Extremidades',
    items: [
      { key: '12a', label: 'Vascular', legacy: 'extremidadesInferiores' },
      { key: '12b', label: 'Miembros superiores', legacy: 'extremidadesSuperiores' },
      { key: '12c', label: 'Miembros inferiores', legacy: 'extremidadesInferiores' },
    ],
  },
  {
    num: '13',
    label: 'Neurológico',
    items: [
      { key: '13a', label: 'Fuerza', legacy: 'neurologico' },
      { key: '13b', label: 'Sensibilidad', legacy: 'neurologico' },
      { key: '13c', label: 'Marcha', legacy: 'neurologico' },
      { key: '13d', label: 'Reflejos', legacy: 'neurologico' },
    ],
  },
]

export function getHcu077RegionItemLabel(key: string): string {
  for (const reg of HCU077_REGIONES) {
    const it = reg.items.find(i => i.key === key)
    if (it) return `${reg.num}${key.slice(reg.num.length)}. ${reg.label} – ${it.label}`
  }
  return key
}

/** Convierte los sub-ítems marcados del HCU-077 al resumen de 12 regiones usado en impresión y PDF. */
export function deriveLegacyPhysicalExam(
  marked: string[],
  observaciones: string,
): Record<PhysicalRegionKey, PhysicalRegionEntry> {
  const result = createDefaultPhysicalExam()
  for (const reg of HCU077_REGIONES) {
    for (const it of reg.items) {
      if (!marked.includes(it.key)) continue
      const entry = result[it.legacy]
      const piece = `${it.key} ${it.label}`
      result[it.legacy] = {
        status: 'CP',
        finding: entry.finding ? `${entry.finding}; ${piece}` : piece,
      }
    }
  }
  if (observaciones.trim()) {
    for (const key of Object.keys(result) as PhysicalRegionKey[]) {
      if (result[key].status === 'CP') {
        result[key] = { ...result[key], finding: `${result[key].finding} · ${observaciones.trim()}` }
        break
      }
    }
  }
  return result
}

// ═══ Valores iniciales ═══
const EMPTY_EXAMEN_PREVIO: Hcu077ExamenPrevio = { realizado: '', tiempoAnios: '', resultado: '' }
const EMPTY_CONSUMO: Hcu077Consumo = {
  consume: '',
  tiempoMeses: '',
  cantidad: '',
  exConsumidor: false,
  abstinenciaMeses: '',
}
const EMPTY_CALIFICACION: Hcu077CalificacionIess = {
  descripcion: '',
  calificado: '',
  especificar: '',
  fecha: '',
  observaciones: '',
}

export function createEmptyHcu077(collaborator: Collaborator): Hcu077Data {
  return {
    religion: '',
    lateralidad: '',
    orientacionSexual: '',
    identidadGenero: '',
    discapacidad: { tiene: '', tipo: '', porcentaje: '' },
    ginecoObstetricos:
      collaborator.sexo === 'F'
        ? {
            menarquia: '',
            ciclos: '',
            fum: '',
            gestas: '',
            partos: '',
            cesareas: '',
            abortos: '',
            hijosVivos: '',
            hijosMuertos: '',
            vidaSexualActiva: '',
            planificacion: '',
            planificacionTipo: '',
            papanicolaou: { ...EMPTY_EXAMEN_PREVIO },
            colposcopia: { ...EMPTY_EXAMEN_PREVIO },
            ecoMamario: { ...EMPTY_EXAMEN_PREVIO },
            mamografia: { ...EMPTY_EXAMEN_PREVIO },
          }
        : undefined,
    reproductivosMasculinos:
      collaborator.sexo === 'M'
        ? {
            antigenoProstatico: { ...EMPTY_EXAMEN_PREVIO },
            ecoProstatico: { ...EMPTY_EXAMEN_PREVIO },
            planificacion: '',
            planificacionTipo: '',
            hijosVivos: '',
            hijosMuertos: '',
          }
        : undefined,
    consumos: {
      tabaco: { ...EMPTY_CONSUMO },
      alcohol: { ...EMPTY_CONSUMO },
      otrasDrogas: { ...EMPTY_CONSUMO, cual: '' },
    },
    estiloVida: {
      actividadFisica: '',
      actividadFisicaCual: '',
      actividadFisicaTiempo: '',
      medicacion: '',
      medicacionCual: '',
      medicacionCantidad: '',
    },
    empleosAnteriores: [],
    accidenteTrabajo: { ...EMPTY_CALIFICACION },
    enfermedadProfesional: { ...EMPTY_CALIFICACION },
    antecedentesFamiliaresTipos: [],
    actividadesExtraLaborales: '',
    revisionOrganos: [],
    revisionOrganosDescripcion: '',
    examenFisicoRegional: [],
    examenFisicoObservaciones: '',
    resultadosObservaciones: '',
    novedadesLaboratorio: [],
    aptitudObservacion: '',
    profesionalHora: '',
  }
}

/**
 * Para fichas posteriores (periódica, reintegro, retiro) arrastra los antecedentes ya registrados
 * (A, C, D, E, G) y deja vacío lo que el médico debe llenar en cada consulta (I, K, L, N, P).
 */
export function carryOverHcu077(collaborator: Collaborator, previous?: FemoEvaluation): Hcu077Data {
  const base = createEmptyHcu077(collaborator)
  const prev = previous?.hcu077
  if (!prev) return base
  return {
    ...base,
    religion: prev.religion,
    lateralidad: prev.lateralidad,
    orientacionSexual: prev.orientacionSexual,
    identidadGenero: prev.identidadGenero,
    discapacidad: prev.discapacidad,
    ginecoObstetricos: prev.ginecoObstetricos ?? base.ginecoObstetricos,
    reproductivosMasculinos: prev.reproductivosMasculinos ?? base.reproductivosMasculinos,
    consumos: prev.consumos,
    estiloVida: prev.estiloVida,
    empleosAnteriores: prev.empleosAnteriores,
    accidenteTrabajo: prev.accidenteTrabajo,
    enfermedadProfesional: prev.enfermedadProfesional,
    antecedentesFamiliaresTipos: prev.antecedentesFamiliaresTipos,
    actividadesExtraLaborales: prev.actividadesExtraLaborales,
    // Los incidentes y presuntos no reportados son propios de cada ficha: no se heredan
    riesgoTiempoTrabajoMeses: prev.riesgoTiempoTrabajoMeses,
    medidasPreventivas: prev.medidasPreventivas,
  }
}

/** Resumen de texto de un consumo para los campos heredados (habitosToxicos). */
export function summarizeConsumo(label: string, c: Hcu077Consumo): string {
  if (c.consume === 'SI') {
    const parts = [`Sí`]
    if (c.tiempoMeses) parts.push(`${c.tiempoMeses} meses`)
    if (c.cantidad) parts.push(c.cantidad)
    return parts.join(' · ')
  }
  if (c.exConsumidor) {
    return `Ex consumidor${c.abstinenciaMeses ? ` (abstinencia ${c.abstinenciaMeses} meses)` : ''}`
  }
  if (c.consume === 'NO') return `No consume ${label.toLowerCase()}`
  return ''
}

// ═══ CIE-10 oficial del MSP Ecuador, cargado bajo demanda desde /cie10.json ═══
// Fuente: catálogo CIE del sistema RDACAA del MSP (gitlab.com/MSP_EC/rdacaa, base_rdacaa/Scripts/SCRIPTS_SQLITE/CIE.sql).
// Incluye solo los códigos habilitados para registrar diagnóstico y su restricción por sexo (F/M).
export type Cie10Entry = { code: string; description: string; sex?: 'F' | 'M' }
let cie10Cache: Promise<Cie10Entry[]> | null = null

export function loadFullCie10(): Promise<Cie10Entry[]> {
  if (!cie10Cache) {
    cie10Cache = fetch(`${import.meta.env.BASE_URL}cie10.json`)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<[string, string, ('F' | 'M')?][]>
      })
      .then(rows => rows.map(([code, description, sex]) => (sex ? { code, description, sex } : { code, description })))
      .catch(err => {
        cie10Cache = null
        throw err
      })
  }
  return cie10Cache
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

export function searchCie10(list: Cie10Entry[], query: string, limit = 30): Cie10Entry[] {
  const q = normalize(query.trim())
  if (!q) return []
  const qCode = q.replace(/\s/g, '').toUpperCase()
  const terms = q.split(/\s+/).filter(Boolean)
  const byCode: Cie10Entry[] = []
  const byText: Cie10Entry[] = []
  for (const item of list) {
    if (item.code.replace('.', '').startsWith(qCode.replace('.', '')) || item.code.startsWith(qCode)) {
      byCode.push(item)
    } else {
      const desc = normalize(item.description)
      if (terms.every(t => desc.includes(t))) byText.push(item)
    }
    if (byCode.length >= limit) break
  }
  return [...byCode, ...byText].slice(0, limit)
}
