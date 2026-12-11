const UNIDADES = [
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete',
  'veintiocho', 'veintinueve',
]
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CENTENAS = [
  '', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos',
  'ochocientos', 'novecientos',
]

function below1000(n: number): string {
  if (n === 100) return 'cien'
  const c = Math.floor(n / 100)
  const r = n % 100
  const parts: string[] = []
  if (c) parts.push(CENTENAS[c])
  if (r) {
    if (r < 30) parts.push(UNIDADES[r])
    else {
      const d = Math.floor(r / 10)
      const u = r % 10
      parts.push(u ? `${DECENAS[d]} y ${UNIDADES[u]}` : DECENAS[d])
    }
  }
  return parts.join(' ')
}

/**
 * Número entero en letras (español), para la cantidad de la receta (AM 1124: "en números y letras").
 * Ej. 21 → "veintiuno", 30 → "treinta", 1500 → "mil quinientos".
 */
export function numberToSpanishWords(value: number): string {
  const n = Math.floor(Math.abs(value))
  if (n < 1000) return n === 0 ? 'cero' : below1000(n)
  if (n < 1_000_000) {
    const miles = Math.floor(n / 1000)
    const resto = n % 1000
    const prefix = miles === 1 ? 'mil' : `${below1000(miles).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un')} mil`
    return resto ? `${prefix} ${below1000(resto)}` : prefix
  }
  return String(n)
}
