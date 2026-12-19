/**
 * Catálogos oficiales bajo demanda (servidos desde `/public/*.json`):
 *  - CIUO-08 (436 grupos primarios de ocupaciones, INEC/OIT)
 *  - CIIU Rev. 4.0 Ecuador (426 clases de actividades económicas, SRI/INEC/Supercias)
 *
 * Mismo patrón de carga diferida que `loadFullCie10()` (/cie10.json) para no
 * engordar el bundle principal de Vite.
 */

export interface OfficialCodeEntry {
  code: string
  name: string
  group: string
}

type RawCodeRow = { c: string; n: string; g: string }

let ciuoCache: Promise<OfficialCodeEntry[]> | null = null
let ciiuCache: Promise<OfficialCodeEntry[]> | null = null

function mapRows(rows: RawCodeRow[]): OfficialCodeEntry[] {
  return rows.map(r => ({ code: r.c, name: r.n, group: r.g }))
}

export function loadCiuo08(): Promise<OfficialCodeEntry[]> {
  if (!ciuoCache) {
    ciuoCache = fetch(`${import.meta.env.BASE_URL}ciuo08.json`)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<RawCodeRow[]>
      })
      .then(mapRows)
      .catch(err => {
        ciuoCache = null
        throw err
      })
  }
  return ciuoCache
}

export function loadCiiu4(): Promise<OfficialCodeEntry[]> {
  if (!ciiuCache) {
    ciiuCache = fetch(`${import.meta.env.BASE_URL}ciiu4.json`)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<RawCodeRow[]>
      })
      .then(mapRows)
      .catch(err => {
        ciiuCache = null
        throw err
      })
  }
  return ciiuCache
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function searchOfficialCodes(
  list: OfficialCodeEntry[],
  query: string,
  limit = 25,
): OfficialCodeEntry[] {
  const q = normalize(query.trim())
  if (!q) return list.slice(0, limit)
  const qCode = q.replace(/\s/g, '').toUpperCase()
  const terms = q.split(/\s+/).filter(Boolean)
  const byCode: OfficialCodeEntry[] = []
  const byText: OfficialCodeEntry[] = []

  for (const item of list) {
    if (item.code.toUpperCase().startsWith(qCode)) {
      byCode.push(item)
    } else {
      const hay = normalize(`${item.name} ${item.group}`)
      if (terms.every(t => hay.includes(t))) byText.push(item)
    }
    if (byCode.length >= limit) break
  }
  return [...byCode, ...byText].slice(0, limit)
}

export function findOfficialCode(
  list: OfficialCodeEntry[],
  code: string | undefined | null,
): OfficialCodeEntry | undefined {
  if (!code) return undefined
  const key = code.trim().toUpperCase()
  return list.find(item => item.code.toUpperCase() === key)
}
