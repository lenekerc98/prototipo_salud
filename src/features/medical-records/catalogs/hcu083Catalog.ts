import type { VaccinationRecord } from '@/domain/types'

/**
 * Esquema del formulario SNS-MSP / HCU-form.083 (Registro de vacunas ocupacionales).
 * Filas fijas del formato oficial + hasta 4 vacunas "de acuerdo al tipo de empresa y riesgo" (5 dosis c/u).
 */
export interface Hcu083Vaccine {
  id: string
  nombre: string
  /** Número de dosis del esquema; 1 = dosis única. */
  dosis: number
  /** Fragmentos (sin tildes, minúsculas) para reconocer registros antiguos de texto libre. */
  aliases: string[]
  nota?: string
}

export const HCU083_ESQUEMA_FIJO: Hcu083Vaccine[] = [
  { id: 'TD', nombre: 'Tétanos - Difteria (dT)', dosis: 5, aliases: ['tetanos', 'antitetanica', 'difteria', 'td ', '(td', 'dt)'] },
  { id: 'HEPA', nombre: 'Hepatitis A', dosis: 3, aliases: ['hepatitis a'] },
  { id: 'HEPB', nombre: 'Hepatitis B', dosis: 3, aliases: ['hepatitis b'] },
  { id: 'INFLU', nombre: 'Influenza estacionaria', dosis: 1, aliases: ['influenza'] },
  {
    id: 'FA',
    nombre: 'Fiebre Amarilla',
    dosis: 1,
    aliases: ['fiebre amarilla'],
    nota: 'Obligatoria para quien viva o se desplace a la Región Amazónica, hasta los 59 años.',
  },
  { id: 'SR', nombre: 'Sarampión - Rubéola (SR)', dosis: 2, aliases: ['sarampion', 'rubeola', 'srp', '(sr)'] },
]

/** Sugerencias para las vacunas por tipo de empresa y riesgo. */
export const HCU083_SUGERENCIAS_RIESGO = [
  'COVID-19',
  'Neumococo',
  'Rabia (pre-exposición)',
  'Fiebre tifoidea',
  'Varicela',
  'Meningococo',
  'Virus del Papiloma Humano (VPH)',
]

export const HCU083_MAX_DOSIS_RIESGO = 5
export const HCU083_MAX_VACUNAS_RIESGO = 4

export const HCU083_NOTA_FIEBRE_AMARILLA =
  'La vacuna contra la Fiebre Amarilla es obligatoria para quien viva o se desplace a la Región Amazónica, hasta los 59 años.'

const norm = (s: string) =>
  ` ${s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()} `

/** Vacuna del esquema fijo a la que corresponde un nombre registrado (o undefined si es por riesgo). */
export function matchHcu083Vaccine(nombre: string): Hcu083Vaccine | undefined {
  const n = norm(nombre)
  return HCU083_ESQUEMA_FIJO.find(v => v.aliases.some(a => n.includes(a)))
}

/** Clave de dosis que se guarda en el registro: DOSIS_1…DOSIS_5 o DOSIS_UNICA. */
export function doseKey(n: number, single: boolean): string {
  return single ? 'DOSIS_UNICA' : `DOSIS_${n}`
}

/** Número de dosis de una clave (acepta los formatos antiguos 1RA_DOSIS, UNICA…). 0 = no reconocida. */
export function doseNumber(dosis: string): number {
  const d = dosis.toUpperCase()
  if (d.includes('UNICA')) return 1
  const m = d.match(/(\d)/)
  return m ? Number(m[1]) : 0
}

export function doseLabel(dosis: string): string {
  const d = dosis.toUpperCase()
  if (d.includes('UNICA')) return 'Dosis única'
  if (d.includes('REFUERZO')) return 'Refuerzo'
  const n = doseNumber(dosis)
  return n ? `${n}.ª dosis` : dosis.replace(/_/g, ' ')
}

export interface Hcu083Row {
  vacuna: string
  vaccineId?: string
  /** Número de dosis (1…n). */
  dosis: number
  single: boolean
  record?: VaccinationRecord
}

export interface Hcu083Grid {
  fijas: { vaccine: Hcu083Vaccine; rows: Hcu083Row[] }[]
  riesgo: { nombre: string; rows: Hcu083Row[] }[]
}

/** Distribuye los registros del colaborador en la tabla oficial (fecha más antigua primero). */
export function buildHcu083Grid(records: VaccinationRecord[]): Hcu083Grid {
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date))
  const fijas = HCU083_ESQUEMA_FIJO.map(vaccine => ({
    vaccine,
    rows: Array.from({ length: vaccine.dosis }, (_, i) => ({
      vacuna: vaccine.nombre,
      vaccineId: vaccine.id,
      dosis: i + 1,
      single: vaccine.dosis === 1,
    })) as Hcu083Row[],
  }))
  const riesgoMap = new Map<string, Hcu083Row[]>()

  const place = (rows: Hcu083Row[], r: VaccinationRecord) => {
    const n = doseNumber(r.dosis)
    // Dosis indicada si está libre; si no (o es un refuerzo sin número), la siguiente fila libre
    const target = (n && rows[n - 1] && !rows[n - 1].record ? rows[n - 1] : undefined) ?? rows.find(x => !x.record)
    if (target) target.record = r
  }

  for (const r of sorted) {
    const fixed = matchHcu083Vaccine(r.vacunaNombre)
    if (fixed) {
      place(fijas.find(f => f.vaccine.id === fixed.id)!.rows, r)
      continue
    }
    const key = r.vacunaNombre.trim()
    if (!riesgoMap.has(key)) {
      riesgoMap.set(
        key,
        Array.from({ length: HCU083_MAX_DOSIS_RIESGO }, (_, i) => ({ vacuna: key, dosis: i + 1, single: false })),
      )
    }
    place(riesgoMap.get(key)!, r)
  }

  return {
    fijas,
    riesgo: [...riesgoMap.entries()].map(([nombre, rows]) => ({ nombre, rows })),
  }
}

/** ¿El esquema de la vacuna queda completo con los registros dados? */
export function isSchemeComplete(rows: Hcu083Row[]): boolean {
  return rows.some(r => r.record?.esquemaCompleto) || rows.every(r => r.record)
}
