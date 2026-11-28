import { createWorker } from 'tesseract.js'
import { evaluateExamResult } from '@/domain/examEvaluator'
import type { ExamAlertLevel, ExamOrderItem, VitalSigns } from '@/domain/types'

export interface DetectedExamMatch {
  examCode: string
  detectedValue: string
  alertLevel: ExamAlertLevel
  alertMessage: string
  confidenceHint: string
}

export interface LabPhotoScanResult {
  rawText: string
  dataUrl: string
  fileName: string
  matches: DetectedExamMatch[]
  detectedVitals: Partial<VitalSigns>
}

function norm(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export async function createCompressedThumbnail(file: File, maxWidth = 680): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Error leyendo imagen'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(String(reader.result))
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      }
      img.onerror = () => resolve(String(reader.result))
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function parseLabOcrText(
  rawText: string,
  targetExamCode?: string,
): { matches: DetectedExamMatch[]; detectedVitals: Partial<VitalSigns> } {
  const normalized = norm(rawText)
  const matches: DetectedExamMatch[] = []
  const detectedVitals: Partial<VitalSigns> = {}

  const addMatch = (examCode: string, detectedValue: string, confidenceHint: string) => {
    if (matches.some(m => m.examCode === examCode)) return
    const evalRes = evaluateExamResult(examCode, detectedValue)
    matches.push({
      examCode,
      detectedValue,
      alertLevel: evalRes.alertLevel,
      alertMessage: evalRes.alertMessage,
      confidenceHint,
    })
  }

  // ── Vital signs detection
  const bpMatch = normalized.match(/(?:t\.?a\.?|presion\s*arterial|p\.?a\.?)\s*[:=]?\s*(\d{2,3}\s*\/\s*\d{2,3})/)
  if (bpMatch) detectedVitals.presionArterial = bpMatch[1].replace(/\s+/g, '')

  const fcMatch = normalized.match(/(?:f\.?c\.?|frecuencia\s*cardiaca|pulso)\s*[:=]?\s*(\d{2,3})/)
  if (fcMatch) detectedVitals.frecuenciaCardiaca = parseInt(fcMatch[1], 10)

  const pesoMatch = normalized.match(/peso\s*[:=]?\s*(\d{2,3}(?:[.,]\d+)?)/)
  if (pesoMatch) detectedVitals.pesoKg = parseFloat(pesoMatch[1].replace(',', '.'))

  const tallaMatch = normalized.match(/(?:talla|estatura)\s*[:=]?\s*(\d{3})/)
  if (tallaMatch) detectedVitals.tallaCm = parseInt(tallaMatch[1], 10)

  const satMatch = normalized.match(/(?:sat\s*o2|spo2|saturacion)\s*[:=]?\s*(\d{2,3})/)
  if (satMatch) detectedVitals.saturacionO2 = parseInt(satMatch[1], 10)

  // ── LAB-001: Biometría Hemática (Hb, Leu, Plaq)
  const hbMatch = normalized.match(/(?:hemoglobina|hgb|\bhb\b)\s*[:=\-]?\s*(\d{1,2}(?:[.,]\d+)?)/)
  const leuMatch = normalized.match(/(?:leucocitos|globulos\s*blancos|\bwbc\b|\bleu\b)\s*[:=\-]?\s*(\d{1,2}(?:[.,]\d+)?)/)
  const plaqMatch = normalized.match(/(?:plaquetas|\bplt\b|\bplaq\b)\s*[:=\-]?\s*(\d{2,3})/)
  if (hbMatch || leuMatch || plaqMatch) {
    const parts: string[] = []
    if (hbMatch) parts.push(`Hb ${hbMatch[1].replace(',', '.')} g/dL`)
    if (leuMatch) parts.push(`Leu ${leuMatch[1].replace(',', '.')}`)
    if (plaqMatch) parts.push(`Plaq ${plaqMatch[1]}`)
    addMatch('LAB-001', parts.join(' · '), 'Detectado en Biometría Hemática')
  }

  // ── LAB-002: Glucosa Basal
  const gluMatch = normalized.match(/(?:glucosa(?:\s*basal)?|glicemia)\s*[:=\-]?\s*(\d{2,3}(?:[.,]\d+)?)/)
  if (gluMatch) {
    addMatch('LAB-002', `${gluMatch[1].replace(',', '.')} mg/dL`, 'Detectado en Glucosa Basal')
  }

  // ── LAB-003: Perfil Lipídico
  const colMatch = normalized.match(/colesterol(?:\s*total)?\s*[:=\-]?\s*(\d{2,3})/)
  const trigMatch = normalized.match(/trigliceridos?\s*[:=\-]?\s*(\d{2,3})/)
  const ldlMatch = normalized.match(/\bldl\b\s*[:=\-]?\s*(\d{2,3})/)
  const hdlMatch = normalized.match(/\bhdl\b\s*[:=\-]?\s*(\d{2,3})/)
  if (colMatch || trigMatch || ldlMatch) {
    const parts: string[] = []
    if (colMatch) parts.push(`Col ${colMatch[1]} mg/dL`)
    if (hdlMatch) parts.push(`HDL ${hdlMatch[1]}`)
    if (ldlMatch) parts.push(`LDL ${ldlMatch[1]}`)
    if (trigMatch) parts.push(`Trig ${trigMatch[1]} mg/dL`)
    addMatch('LAB-003', parts.join(' · '), 'Detectado en Perfil Lipídico')
  }

  // ── LAB-004: Perfil Hepático TGO / TGP
  const tgoMatch = normalized.match(/(?:tgo|ast)\s*[:=\-]?\s*(\d{1,3})/)
  const tgpMatch = normalized.match(/(?:tgp|alt)\s*[:=\-]?\s*(\d{1,3})/)
  if (tgoMatch || tgpMatch) {
    const parts: string[] = []
    if (tgoMatch) parts.push(`TGO ${tgoMatch[1]} U/L`)
    if (tgpMatch) parts.push(`TGP ${tgpMatch[1]} U/L`)
    addMatch('LAB-004', parts.join(' · '), 'Detectado en Perfil Hepático')
  }

  // ── LAB-005: Creatinina y Urea
  const creatMatch = normalized.match(/creatinina\s*[:=\-]?\s*(\d(?:[.,]\d+)?)/)
  const ureaMatch = normalized.match(/urea\s*[:=\-]?\s*(\d{1,3})/)
  if (creatMatch || ureaMatch) {
    const parts: string[] = []
    if (creatMatch) parts.push(`Creatinina ${creatMatch[1].replace(',', '.')} mg/dL`)
    if (ureaMatch) parts.push(`Urea ${ureaMatch[1]} mg/dL`)
    addMatch('LAB-005', parts.join(' · '), 'Detectado en Función Renal')
  }

  // ── LAB-006: EMO Orina
  if (normalized.includes('orina') || normalized.includes('emo') || normalized.includes('nitritos')) {
    const emoLine =
      rawText
        .split(/\r?\n/)
        .find(l => /orina|emo|nitritos|sedimento/i.test(l))
        ?.trim() ?? 'Orina analizada'
    addMatch('LAB-006', emoLine, 'Detectado en Elemental de Orina')
  }

  // ── LAB-007: Coproparasitario
  if (normalized.includes('copro') || normalized.includes('parasit')) {
    const coproLine =
      rawText
        .split(/\r?\n/)
        .find(l => /copro|parasit|quiste|giardia|ameba/i.test(l))
        ?.trim() ?? 'Coproparasitario analizado'
    addMatch('LAB-007', coproLine, 'Detectado en Coproparasitario')
  }

  // ── TOX-001: Colinesterasa
  const colinMatch = normalized.match(/colinesterasa\s*[:=\-]?\s*(\d[\d.,]{2,6})/)
  if (colinMatch) {
    addMatch('TOX-001', `${colinMatch[1]} U/L`, 'Detectado en Colinesterasa')
  }

  // ── TOX-002: Panel Toxicológico
  if (normalized.includes('toxicolog') || normalized.includes('thc') || normalized.includes('drogas')) {
    const isPos = normalized.includes('positivo') || normalized.includes('reactivo')
    addMatch(
      'TOX-002',
      isPos ? 'POSITIVO en panel toxicológico (verificar)' : 'Negativo en los 5 parámetros',
      'Detectado en Panel Toxicológico',
    )
  }

  // ── AUD-001: Audiometría
  const audMatch = normalized.match(/(?:audiometria|umbral|oido|4000\s*hz)[^\n]{0,35}?(\d{1,3})\s*db/)
  if (audMatch) {
    addMatch('AUD-001', `Umbral detectado ${audMatch[1]} dB`, 'Detectado en Audiometría')
  }

  // ── RES-001: Espirometría
  const fvcMatch = normalized.match(/fvc\s*[:=\-]?\s*(\d{2,3})\s*%/)
  const fevMatch = normalized.match(/fev1\s*[:=\-]?\s*(\d{2,3})\s*%/)
  if (fvcMatch || fevMatch) {
    const parts: string[] = []
    if (fvcMatch) parts.push(`FVC ${fvcMatch[1]}%`)
    if (fevMatch) parts.push(`FEV1 ${fevMatch[1]}%`)
    addMatch('RES-001', parts.join(' · '), 'Detectado en Espirometría')
  }

  // ── OFT-001: Optometría / Agudeza Visual
  const avMatch = normalized.match(/(?:agudeza\s*visual|\bav\b|optometria)[^\n]{0,25}?(20\s*\/\s*\d{2,3})/)
  const plainAv = normalized.match(/\b(20\s*\/\s*\d{2,3})\b/)
  if (avMatch || plainAv) {
    const av = (avMatch?.[1] ?? plainAv?.[1] ?? '20/20').replace(/\s+/g, '')
    addMatch('OFT-001', `AV ${av} AO`, 'Detectado en Optometría')
  }

  // ── CAR-001: Electrocardiograma
  if (normalized.includes('electrocardiograma') || normalized.includes('ekg') || normalized.includes('ritmo sinusal')) {
    const ekgLine =
      rawText
        .split(/\r?\n/)
        .find(l => /ekg|electro|sinusal|isquemia|arritmia|bloqueo/i.test(l))
        ?.trim() ?? 'Ritmo sinusal normal'
    addMatch('CAR-001', ekgLine, 'Detectado en EKG')
  }

  // ── IMG-001 / IMG-002: Radiografía
  if (normalized.includes('radiografia') || normalized.includes('torax') || normalized.includes('lumbar') || normalized.includes('lordosis')) {
    const targetCode =
      normalized.includes('lumbar') || normalized.includes('columna') || normalized.includes('lordosis')
        ? 'IMG-002'
        : 'IMG-001'
    const rxLine =
      rawText
        .split(/\r?\n/)
        .find(l => /radiografia|torax|lumbar|columna|lordosis|hernia|pulmon/i.test(l))
        ?.trim() ?? 'Estudio radiológico verificado'
    addMatch(targetCode, rxLine, 'Detectado en Imagenología')
  }

  // ── Single-exam fallback when user scans a cropped photo on a specific exam card
  if (targetExamCode && !matches.some(m => m.examCode === targetExamCode)) {
    const condensed = rawText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 1)
      .slice(0, 2)
      .join(' · ')
    if (condensed) {
      addMatch(targetExamCode, condensed, 'Texto leído desde foto del examen')
    }
  }

  return { matches, detectedVitals }
}

export async function scanLabPhotoWithOcr(
  file: File,
  options?: {
    targetExamCode?: string
    onProgress?: (pct: number, statusLabel: string) => void
  },
): Promise<LabPhotoScanResult> {
  options?.onProgress?.(5, 'Preparando imagen...')
  const dataUrl = await createCompressedThumbnail(file)

  options?.onProgress?.(15, 'Iniciando motor OCR médico (Español)...')
  const worker = await createWorker('spa', 1, {
    logger: msg => {
      if (msg.status === 'recognizing text') {
        const pct = Math.min(95, Math.round(35 + msg.progress * 60))
        options?.onProgress?.(pct, 'Leyendo valores del resultado en la foto...')
      } else if (msg.status === 'loading language traineddata') {
        const pct = Math.min(34, Math.round(15 + msg.progress * 18))
        options?.onProgress?.(pct, 'Cargando diccionario OCR español...')
      }
    },
  })

  try {
    const {
      data: { text },
    } = await worker.recognize(file)
    options?.onProgress?.(98, 'Interpretando rangos clínicos (Bajo / Normal / Medio / Alto)...')
    const parsed = parseLabOcrText(text, options?.targetExamCode)
    options?.onProgress?.(100, 'Escaneo completado')
    return {
      rawText: text.trim(),
      dataUrl,
      fileName: file.name,
      matches: parsed.matches,
      detectedVitals: parsed.detectedVitals,
    }
  } finally {
    await worker.terminate()
  }
}

/**
 * Generates a realistic high-contrast PNG lab report image matching the current order's exams
 * so users can test real Tesseract OCR + automatic Bajo/Medio/Alto alerts in 1 click.
 */
export async function generateDemoLabPhotoFile(
  items: ExamOrderItem[],
  collaboratorName: string,
): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = Math.max(580, 260 + items.length * 56)
  const ctx = canvas.getContext('2d')!

  // Clean paper background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Header bar
  ctx.fillStyle = '#00529b'
  ctx.fillRect(0, 0, canvas.width, 82)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 28px Arial, sans-serif'
  ctx.fillText('SALUD123 · INFORME DE LABORATORIO CLINICO', 36, 44)
  ctx.font = '16px Arial, sans-serif'
  ctx.fillText('Guayaquil, Ecuador · Muestra validada para evaluacion ocupacional', 36, 68)

  // Patient metadata
  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 20px Arial, sans-serif'
  ctx.fillText(`PACIENTE: ${collaboratorName.toUpperCase()}`, 36, 122)
  ctx.font = '18px Arial, sans-serif'
  ctx.fillText('TA: 138/88 mmHg    FC: 78    Peso: 84 kg    Talla: 170 cm    SatO2: 98%', 36, 156)

  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(36, 178)
  ctx.lineTo(924, 178)
  ctx.stroke()

  // Demo sample lines containing realistic BAJO, MEDIO, ALTO & NORMAL results
  const demoLineForCode = (code: string, name: string): string => {
    switch (code) {
      case 'LAB-001':
        return 'Hemoglobina: 11.2 g/dL   Leucocitos: 6.5   Plaquetas: 245'
      case 'LAB-002':
        return 'Glucosa Basal: 134 mg/dL'
      case 'LAB-003':
        return 'Colesterol Total: 224 mg/dL   HDL: 46   LDL: 138   Trigliceridos: 185 mg/dL'
      case 'LAB-004':
        return 'TGO: 54 U/L   TGP: 62 U/L'
      case 'LAB-005':
        return 'Creatinina: 1.0 mg/dL   Urea: 30 mg/dL'
      case 'LAB-006':
        return 'Orina EMO: Aspecto claro pH 6.0 Nitritos negativos'
      case 'LAB-007':
        return 'Coproparasitario: No se observan parasitos ni quistes Negativo'
      case 'TOX-001':
        return 'Colinesterasa: 4900 U/L'
      case 'TOX-002':
        return 'Panel Toxicologico Drogas: Negativo en 5 parametros'
      case 'AUD-001':
        return 'Audiometria umbral 4000 Hz: 35 dB'
      case 'RES-001':
        return 'Espirometria FVC: 76%   FEV1: 74%'
      case 'OFT-001':
        return 'Agudeza Visual Optometria: 20/40'
      case 'CAR-001':
        return 'Electrocardiograma EKG: Ritmo sinusal normal 74 lpm'
      case 'IMG-001':
        return 'Radiografia Torax: Campos pulmonares libres normal'
      case 'IMG-002':
        return 'Radiografia Columna Lumbar: Rectificacion leve de lordosis'
      case 'PSI-001':
        return 'Psicosensometrico: Aprobado dentro de norma'
      default:
        return `${name}: Normal`
    }
  }

  let y = 222
  ctx.font = 'bold 21px Courier New, monospace'
  ctx.fillStyle = '#0f172a'
  for (const item of items) {
    ctx.fillText(demoLineForCode(item.examCode, item.examName), 36, y)
    y += 50
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('No se pudo generar la imagen de prueba'))
        return
      }
      resolve(new File([blob], 'foto_resultado_laboratorio_demo.png', { type: 'image/png' }))
    }, 'image/png')
  })
}
