import { PDFDocument, type PDFFont, type PDFPage, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import {
  APTITUDE_META,
  BRAND_NAME,
  calculateAge,
  EPP_OPTIONS,
  EVALUATION_TYPE_META,
  PHYSICAL_REGIONS,
  resolveRetiroEvaluacion,
} from '@/domain/catalogs'
import { evaluateExamResult } from '@/domain/examEvaluator'
import type {
  AppDatabase,
  AptitudeCertificate,
  Collaborator,
  Company,
  ExternalConsultationRecord,
  FemoEvaluation,
  FemoExamSnapshot,
  UserAccount,
  VaccinationRecord,
  VitalSigns,
} from '@/domain/types'
import { buildHcu083Grid, type Hcu083Row } from '@/features/medical-records/catalogs/hcu083Catalog'
import {
  buildFemoEppChecklist,
  buildFemoRiskGroups,
  buildFullChecklist,
  buildLabOrderGroups,
  buildPhysioPlanGroups,
  countChecked,
  hasLabOrder,
  hasPhysioPlan,
  type FullChecklistGroup,
} from '@/features/medical-records/catalogs/fullFormChecklists'
import {
  buildFirmaEcOfficialQrText,
  signPdfDocumentWithP12,
  toWinAnsiSafe,
  type UnlockedP12Credentials,
} from '@/shared/lib/p12PdfSigner'

/* ═══════════════════════════════════════════════════════════════════════════
   1. AUTOMATIC LIVE COLLABORATOR DATA CARRYOVER ENGINE
   Arrastra automáticamente datos de nómina, antecedentes, signos vitales,
   exámenes de laboratorio, accidentes y vacunas del colaborador en tiempo real.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface SplitFullName {
  primerApellido: string
  segundoApellido: string
  primerNombre: string
  segundoNombre: string
}

export function splitCollaboratorNames(nombres: string, apellidos: string): SplitFullName {
  const apParts = apellidos.trim().split(/\s+/).filter(Boolean)
  const nomParts = nombres.trim().split(/\s+/).filter(Boolean)
  return {
    primerApellido: apParts[0] ?? '',
    segundoApellido: apParts.slice(1).join(' '),
    primerNombre: nomParts[0] ?? '',
    segundoNombre: nomParts.slice(1).join(' '),
  }
}

/**
 * Collects the collaborator's latest completed exam results from all ExamOrders,
 * deduplicated by examCode (most recent first), ready to auto-populate Bloque J (FEMO)
 * or Bloque F (Hb / Glucosa in HCU-002).
 */
export function collectCollaboratorLatestExams(
  collaboratorId: string,
  db: AppDatabase,
): FemoExamSnapshot[] {
  const orders = [...db.examOrders]
    .filter(o => o.collaboratorId === collaboratorId)
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))

  const seen = new Set<string>()
  const snapshots: FemoExamSnapshot[] = []

  for (const ord of orders) {
    for (const it of ord.items) {
      if (!it.resultValue && it.status === 'PENDIENTE') continue
      const key = it.examCode.toUpperCase()
      if (seen.has(key)) continue
      seen.add(key)
      const evalRes = evaluateExamResult(it.examCode, it.resultValue)
      snapshots.push({
        examCode: it.examCode,
        examName: it.examName,
        category: it.category,
        date: it.completedAt ? it.completedAt.slice(0, 10) : ord.scheduledDate,
        resultValue: it.resultValue || 'Pendiente',
        referenceRange: it.referenceRange,
        interpretation: it.interpretation,
        alertLevel: it.alertLevel ?? evalRes.alertLevel,
        alertMessage: it.alertMessage ?? evalRes.alertMessage,
        suggestedCie10: it.suggestedCie10 ?? evalRes.suggestedCie10,
        entryMode: it.entryMode,
        observations: it.observations,
      })
    }
  }
  return snapshots
}

export interface CollaboratorCarryoverProfile {
  latestFemo?: FemoEvaluation
  latestConsultation?: ExternalConsultationRecord
  latestCertificate?: AptitudeCertificate
  latestVitals?: VitalSigns
  latestExams: FemoExamSnapshot[]
  allVaccinations: VaccinationRecord[]
  accidentsSummary: string
  antecedentesPersonales: string
  antecedentesQuirurgicos: string
  antecedentesFamiliares: string
  latestGlucosa?: string
  latestHemoglobina?: string
}

export function collectCollaboratorCarryoverProfile(
  collaborator: Collaborator,
  db: AppDatabase,
): CollaboratorCarryoverProfile {
  const evals = [...db.evaluations]
    .filter(e => e.collaboratorId === collaborator.id)
    .sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate))
  const latestFemo = evals[0]

  const consults = [...(db.externalConsultations ?? [])]
    .filter(c => c.collaboratorId === collaborator.id)
    .sort((a, b) => b.date.localeCompare(a.date))
  const latestConsultation = consults[0]

  const certs = [...db.certificates]
    .filter(c => c.collaboratorId === collaborator.id)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
  const latestCertificate = certs[0]

  const latestExams = collectCollaboratorLatestExams(collaborator.id, db)

  const allVaccinations = [...(db.vaccinations ?? [])]
    .filter(v => v.collaboratorId === collaborator.id)
    .sort((a, b) => a.date.localeCompare(b.date))

  const accidents = [...(db.workAccidents ?? [])]
    .filter(a => a.collaboratorId === collaborator.id)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate))

  const accidentsSummary =
    accidents.length > 0
      ? accidents
          .map(
            a =>
              `${a.eventDate}: ${a.tipoEvento.replace(/_/g, ' ')} - ${a.tipoLesion} (${a.parteCuerpo})`,
          )
          .join(' | ')
      : latestFemo?.accidentesLaboralesPrevios || 'No registra accidentes laborales previos.'

  const latestVitals =
    latestConsultation?.signosVitales ??
    latestFemo?.signosVitales ??
    db.examOrders
      .filter(o => o.collaboratorId === collaborator.id && o.vitals)
      .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0]?.vitals

  const glucosaExam = latestExams.find(
    ex => /GLUC/i.test(ex.examCode) || /glucosa/i.test(ex.examName),
  )
  const hbExam = latestExams.find(
    ex => /BIOM|HB|HEMO/i.test(ex.examCode) || /hemoglobina|biometria/i.test(ex.examName),
  )

  return {
    latestFemo,
    latestConsultation,
    latestCertificate,
    latestVitals,
    latestExams,
    allVaccinations,
    accidentsSummary,
    antecedentesPersonales:
      latestFemo?.antecedentesClinicos || 'Niega patologías crónicas relevantes.',
    antecedentesQuirurgicos:
      latestFemo?.antecedentesQuirurgicos || 'Niega cirugías mayores.',
    antecedentesFamiliares:
      latestFemo?.antecedentesFamiliares || 'Sin antecedentes heredofamiliares relevantes.',
    latestGlucosa: glucosaExam?.resultValue,
    latestHemoglobina: hbExam?.resultValue,
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. PDF-LIB OFFICIAL MSP GRID DRAWING PRIMITIVES (A4 = 595.28 x 841.89 pt)
   ═══════════════════════════════════════════════════════════════════════════ */

const PAGE_W = 595.28
const PAGE_H = 841.89
const M_X = 26
const CONTENT_W = PAGE_W - M_X * 2 // 543.28 pt

const C_NAVY = rgb(0.153, 0.243, 0.592) // Centro Medico CERO Cobalt (#273E97)
const C_SEC_BG = rgb(0.87, 0.9, 0.97) // Soft CERO blue-gray section bar
const C_SUB_BG = rgb(0.95, 0.96, 0.99) // Subtle header cell bg
const C_BORDER = rgb(0.32, 0.38, 0.46)
const C_DARK = rgb(0.08, 0.11, 0.16)
const C_MUTED = rgb(0.36, 0.42, 0.5)
const C_WHITE = rgb(1, 1, 1)
const C_TEAL = rgb(0.878, 0.435, 0.11) // Centro Medico CERO Burnt Orange (#E06F1C)
const C_GREEN_BG = rgb(0.91, 0.98, 0.94)
const C_GREEN_TXT = rgb(0.04, 0.45, 0.28)
const C_AMBER_BG = rgb(0.99, 0.95, 0.86)
const C_RED_TXT = rgb(0.75, 0.14, 0.14)

interface PdfFonts {
  bold: PDFFont
  regular: PDFFont
  mono: PDFFont
}

async function embedFonts(pdfDoc: PDFDocument): Promise<PdfFonts> {
  return {
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    mono: await pdfDoc.embedFont(StandardFonts.CourierBold),
  }
}

function safe(v: string | number | undefined | null): string {
  if (v === undefined || v === null) return ''
  return toWinAnsiSafe(String(v))
}

function wrapLines(
  rawText: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const clean = safe(rawText).trim()
  if (!clean) return ['']
  const words = clean.split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      // Truncate an excessively long single token if needed
      let token = w
      while (token.length > 3 && font.widthOfTextAtSize(token, size) > maxWidth) {
        token = token.slice(0, -1)
      }
      current = token
    }
    if (lines.length >= maxLines) break
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  } else if (lines.length === maxLines && words.length > 1) {
    const last = lines[maxLines - 1]
    if (last && !last.endsWith('...') && font.widthOfTextAtSize(last + '...', size) <= maxWidth) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 1))}...`
    }
  }
  return lines.length > 0 ? lines : ['']
}

function drawOfficialTopBanner(
  page: PDFPage,
  fonts: PdfFonts,
  opts: {
    formTitle: string
    subtitle: string
    hcNumber: string
    folio: string
    pageBadge?: string
  },
): number {
  const topY = PAGE_H - 22
  const bannerH = 38
  const y = topY - bannerH

  page.drawRectangle({
    x: M_X,
    y,
    width: CONTENT_W,
    height: bannerH,
    color: C_NAVY,
  })
  page.drawRectangle({
    x: M_X,
    y,
    width: CONTENT_W,
    height: 2.5,
    color: C_TEAL,
  })
  page.drawText('REPUBLICA DEL ECUADOR · MINISTERIO DE SALUD PUBLICA (SNS-MSP)', {
    x: M_X + 8,
    y: y + 27,
    size: 6.5,
    font: fonts.bold,
    color: rgb(0.76, 0.92, 0.96),
  })
  page.drawText(safe(opts.formTitle), {
    x: M_X + 8,
    y: y + 14.5,
    size: 9.5,
    font: fonts.bold,
    color: C_WHITE,
  })
  page.drawText(safe(opts.subtitle), {
    x: M_X + 8,
    y: y + 4.5,
    size: 6.5,
    font: fonts.regular,
    color: rgb(0.86, 0.92, 0.98),
  })

  // Right metadata pill inside banner
  const rightX = M_X + CONTENT_W - 148
  page.drawRectangle({
    x: rightX,
    y: y + 4,
    width: 142,
    height: 30,
    color: C_WHITE,
  })
  page.drawText(`HC N.: ${safe(opts.hcNumber)}`, {
    x: rightX + 5,
    y: y + 23.5,
    size: 7.3,
    font: fonts.mono,
    color: C_NAVY,
  })
  page.drawText(`Folio: ${safe(opts.folio)}`, {
    x: rightX + 5,
    y: y + 14.5,
    size: 6.4,
    font: fonts.regular,
    color: C_DARK,
  })
  if (opts.pageBadge) {
    page.drawText(safe(opts.pageBadge), {
      x: rightX + 5,
      y: y + 6.5,
      size: 6.0,
      font: fonts.bold,
      color: C_TEAL,
    })
  }

  return y - 5
}

function drawSectionBar(
  page: PDFPage,
  fonts: PdfFonts,
  yTop: number,
  title: string,
  rightHint?: string,
): number {
  const h = 13.5
  const y = yTop - h
  page.drawRectangle({
    x: M_X,
    y,
    width: CONTENT_W,
    height: h,
    color: C_SEC_BG,
    borderColor: C_BORDER,
    borderWidth: 0.65,
  })
  page.drawText(safe(title), {
    x: M_X + 5,
    y: y + 4,
    size: 7.2,
    font: fonts.bold,
    color: C_NAVY,
  })
  if (rightHint) {
    const cleanHint = safe(rightHint)
    const w = fonts.regular.widthOfTextAtSize(cleanHint, 6)
    page.drawText(cleanHint, {
      x: M_X + CONTENT_W - w - 5,
      y: y + 4.3,
      size: 6,
      font: fonts.regular,
      color: C_MUTED,
    })
  }
  return y
}

interface GridCellDef {
  width: number // proportion (sum can be anything, normalized to CONTENT_W)
  label?: string
  value: string
  bg?: ReturnType<typeof rgb>
  boldValue?: boolean
  valueColor?: ReturnType<typeof rgb>
  maxLines?: number
  fontSize?: number
}

function drawGridRow(
  page: PDFPage,
  fonts: PdfFonts,
  yTop: number,
  height: number,
  cells: GridCellDef[],
): number {
  const totalWeight = cells.reduce((acc, c) => acc + c.width, 0)
  const y = yTop - height
  let curX = M_X

  for (const c of cells) {
    const w = (c.width / totalWeight) * CONTENT_W
    page.drawRectangle({
      x: curX,
      y,
      width: w,
      height,
      color: c.bg ?? C_WHITE,
      borderColor: C_BORDER,
      borderWidth: 0.55,
    })

    const hasLabel = Boolean(c.label)
    if (hasLabel) {
      page.drawText(safe(c.label!), {
        x: curX + 3.5,
        y: y + height - 7.5,
        size: 5.4,
        font: fonts.bold,
        color: C_MUTED,
      })
    }

    const valFont = c.boldValue ? fonts.bold : fonts.regular
    const valSize = c.fontSize ?? 6.8
    const maxLines = c.maxLines ?? Math.max(1, Math.floor((height - (hasLabel ? 10 : 4)) / (valSize + 2)))
    const lines = wrapLines(c.value, valFont, valSize, Math.max(20, w - 7), maxLines)
    let textY = hasLabel ? y + height - 15.5 : y + height - 9.5
    for (const ln of lines) {
      if (textY < y + 1.5) break
      page.drawText(ln, {
        x: curX + 3.5,
        y: textY,
        size: valSize,
        font: valFont,
        color: c.valueColor ?? C_DARK,
      })
      textY -= valSize + 1.8
    }

    curX += w
  }
  return y
}

function drawCheckboxItem(
  page: PDFPage,
  fonts: PdfFonts,
  x: number,
  y: number,
  label: string,
  checked: boolean,
  size = 6.5,
): number {
  const boxS = 8
  page.drawRectangle({
    x,
    y: y - 1,
    width: boxS,
    height: boxS,
    color: checked ? C_NAVY : C_WHITE,
    borderColor: C_BORDER,
    borderWidth: 0.65,
  })
  if (checked) {
    page.drawText('X', {
      x: x + 1.7,
      y: y + 0.6,
      size: 6.5,
      font: fonts.bold,
      color: C_WHITE,
    })
  }
  const txt = safe(label)
  page.drawText(txt, {
    x: x + boxS + 3.5,
    y: y + 0.8,
    size,
    font: checked ? fonts.bold : fonts.regular,
    color: checked ? C_NAVY : C_DARK,
  })
  return x + boxS + 3.5 + fonts.bold.widthOfTextAtSize(txt, size) + 10
}

/* ── FORMULARIO COMPLETO: todas las opciones con casilla, X solo en lo seleccionado ── */

function fitText(text: string, font: PDFFont, size: number, maxW: number): string {
  let t = safe(text)
  if (font.widthOfTextAtSize(t, size) <= maxW) return t
  while (t.length > 3 && font.widthOfTextAtSize(`${t}...`, size) > maxW) t = t.slice(0, -1)
  return `${t}...`
}

function drawMiniCheck(
  page: PDFPage,
  fonts: PdfFonts,
  x: number,
  y: number,
  label: string,
  checked: boolean,
  size: number,
  maxW: number,
) {
  const box = size + 0.6
  page.drawRectangle({
    x,
    y: y - 0.8,
    width: box,
    height: box,
    color: checked ? C_NAVY : C_WHITE,
    borderColor: C_BORDER,
    borderWidth: 0.5,
  })
  if (checked) {
    page.drawText('X', { x: x + 1.15, y: y + 0.2, size: size - 0.3, font: fonts.bold, color: C_WHITE })
  }
  const font = checked ? fonts.bold : fonts.regular
  page.drawText(fitText(label, font, size, maxW - box - 3), {
    x: x + box + 2.5,
    y,
    size,
    font,
    color: checked ? C_NAVY : C_DARK,
  })
}

/** Fila de N recuadros (uno por grupo) con TODAS las opciones listadas. Devuelve el nuevo yTop. */
function drawChecklistBoxRow(
  page: PDFPage,
  fonts: PdfFonts,
  yTop: number,
  groups: FullChecklistGroup[],
  size = 5.6,
): number {
  const colW = CONTENT_W / groups.length
  const headerH = 10
  const lineH = size + 2.7
  const rows = Math.max(1, ...groups.map(g => g.items.length))
  const height = headerH + rows * lineH + 4
  const y = yTop - height
  groups.forEach((g, i) => {
    const x = M_X + i * colW
    page.drawRectangle({ x, y, width: colW, height, color: C_WHITE, borderColor: C_BORDER, borderWidth: 0.55 })
    page.drawRectangle({ x, y: yTop - headerH, width: colW, height: headerH, color: C_SUB_BG, borderColor: C_BORDER, borderWidth: 0.55 })
    const marked = g.items.filter(it => it.checked).length
    page.drawText(fitText(`${g.title} (${marked})`, fonts.bold, 5.8, colW - 6), {
      x: x + 3,
      y: yTop - headerH + 3,
      size: 5.8,
      font: fonts.bold,
      color: C_NAVY,
    })
    g.items.forEach((it, j) => {
      drawMiniCheck(page, fonts, x + 3, yTop - headerH - 2 - (j + 1) * lineH + 2.2, it.label, it.checked, size, colW - 5)
    })
  })
  return y
}

function checklistLineH(size: number) {
  return size + 2.3
}

/** Simula drawChecklistFlow y devuelve cuántas páginas ocuparía (para autoajustar el tamaño de letra). */
function countChecklistFlowPages(groups: FullChecklistGroup[], columns: number, size: number, available: number): number {
  const lineH = checklistLineH(size)
  const headerH = 9.5
  const gap = 4
  let pages = 1
  let col = 0
  let used = 0
  const nextColumn = () => {
    col += 1
    if (col >= columns) {
      pages += 1
      col = 0
    }
    used = 0
  }
  for (const g of groups) {
    if (available - used - headerH - lineH * 2 < 0) nextColumn()
    used += headerH + 1
    for (let i = 0; i < g.items.length; i++) {
      if (available - used - lineH < 0) {
        nextColumn()
        used += headerH + 1
      }
      used += lineH
    }
    used += gap
  }
  return pages
}

/**
 * Distribuye grupos de casillas en columnas que fluyen de arriba-abajo y de izquierda-derecha,
 * creando páginas nuevas cuando se llena la hoja (orden de laboratorio / plan de terapia).
 */
function drawChecklistFlow(
  groups: FullChecklistGroup[],
  opts: {
    fonts: PdfFonts
    columns: number
    size?: number
    bottomY: number
    newPage: () => { page: PDFPage; yTop: number }
  },
): void {
  const { fonts, columns, newPage } = opts
  const size = opts.size ?? 5.4
  const lineH = checklistLineH(size)
  const headerH = 9.5
  const gap = 4
  const colW = (CONTENT_W - gap * (columns - 1)) / columns
  let { page, yTop } = newPage()
  let col = 0
  let y = yTop
  // Si todo cabe en una hoja, reparte el contenido de forma equilibrada entre las columnas.
  const totalH = groups.reduce((acc, g) => acc + headerH + 1 + g.items.length * lineH + gap, 0)
  const bottomY =
    totalH <= columns * (yTop - opts.bottomY)
      ? Math.max(opts.bottomY, yTop - (totalH / columns + headerH + lineH * 2))
      : opts.bottomY

  const nextColumn = () => {
    col += 1
    if (col >= columns) {
      const np = newPage()
      page = np.page
      yTop = np.yTop
      col = 0
    }
    y = yTop
  }

  for (const g of groups) {
    if (y - headerH - lineH * 2 < bottomY) nextColumn()
    const drawHeader = (cont: boolean) => {
      const x = M_X + col * (colW + gap)
      page.drawRectangle({ x, y: y - headerH, width: colW, height: headerH, color: C_NAVY })
      const marked = g.items.filter(it => it.checked).length
      page.drawText(fitText(`${g.title}${cont ? ' (cont.)' : ''} · ${marked}`, fonts.bold, 5.6, colW - 6), {
        x: x + 3,
        y: y - headerH + 2.8,
        size: 5.6,
        font: fonts.bold,
        color: C_WHITE,
      })
      y -= headerH + 1
    }
    drawHeader(false)
    for (const it of g.items) {
      if (y - lineH < bottomY) {
        nextColumn()
        drawHeader(true)
      }
      const x = M_X + col * (colW + gap)
      y -= lineH
      if (it.checked) {
        page.drawRectangle({ x, y: y - 1.6, width: colW, height: lineH, color: C_AMBER_BG })
      }
      drawMiniCheck(page, fonts, x + 2, y, it.label, it.checked, size, colW - 3)
    }
    y -= gap
  }
}

function drawOfficialFooterLine(
  page: PDFPage,
  fonts: PdfFonts,
  leftCode: string,
  rightTitle: string,
) {
  page.drawLine({
    start: { x: M_X, y: 24 },
    end: { x: M_X + CONTENT_W, y: 24 },
    thickness: 0.6,
    color: C_BORDER,
  })
  page.drawText(safe(leftCode), {
    x: M_X,
    y: 14,
    size: 6.5,
    font: fonts.bold,
    color: C_NAVY,
  })
  const cleanRight = safe(rightTitle)
  const w = fonts.bold.widthOfTextAtSize(cleanRight, 6.5)
  page.drawText(cleanRight, {
    x: M_X + CONTENT_W - w,
    y: 14,
    size: 6.5,
    font: fonts.bold,
    color: C_DARK,
  })
}

async function embedSignatureImage(pdfDoc: PDFDocument, dataUrl?: string) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null
  try {
    const [header, b64] = dataUrl.split(',')
    if (!b64) return null
    const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))
    if (header.includes('image/png')) {
      return await pdfDoc.embedPng(bytes)
    }
    if (header.includes('image/jpeg') || header.includes('image/jpg')) {
      return await pdfDoc.embedJpg(bytes)
    }
    return null
  } catch {
    return null
  }
}

async function drawOfficialSignatureBlocks(
  pdfDoc: PDFDocument,
  page: PDFPage,
  fonts: PdfFonts,
  boxY: number,
  opts: {
    leftHeader: string
    rightHeader: string
    medicoNombre: string
    medicoEspecialidad: string
    medicoMsp: string
    collaboratorFullName: string
    collaboratorCedula: string
    verificationCode: string
    signedAtIso: string
    creds?: UnlockedP12Credentials
    doctorManualSignatureDataUrl?: string
    collaboratorManualSignatureDataUrl?: string
    reason: string
  },
): Promise<[number, number, number, number]> {
  const boxH = 82
  const halfW = (CONTENT_W - 8) / 2
  const leftX = M_X
  const rightX = M_X + halfW + 8

  // Left Box: Doctor / FirmaEC
  page.drawRectangle({
    x: leftX,
    y: boxY,
    width: halfW,
    height: boxH,
    color: C_WHITE,
    borderColor: C_BORDER,
    borderWidth: 0.7,
  })
  page.drawRectangle({
    x: leftX,
    y: boxY + boxH - 12,
    width: halfW,
    height: 12,
    color: C_SEC_BG,
    borderColor: C_BORDER,
    borderWidth: 0.6,
  })
  page.drawText(safe(opts.leftHeader), {
    x: leftX + 4,
    y: boxY + boxH - 8.8,
    size: 6.2,
    font: fonts.bold,
    color: C_NAVY,
  })

  if (opts.creds) {
    const safeSignerCn = safe(opts.creds.cn)
    const qrText = buildFirmaEcOfficialQrText({
      signerName: safeSignerCn,
      reason: safe(opts.reason),
      location: 'Guayaquil - Ecuador',
      signedAtIso: opts.signedAtIso,
    })
    const qrDataUrl = await QRCode.toDataURL(qrText, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 140,
    })
    const qrBase64 = qrDataUrl.split(',')[1]
    const qrBytes = Uint8Array.from(atob(qrBase64), ch => ch.charCodeAt(0))
    const qrImg = await pdfDoc.embedPng(qrBytes)

    page.drawImage(qrImg, {
      x: leftX + 6,
      y: boxY + 24,
      width: 42,
      height: 42,
    })
    page.drawText('Firmado electronicamente por:', {
      x: leftX + 54,
      y: boxY + 58,
      size: 6,
      font: fonts.regular,
      color: C_MUTED,
    })
    const cnLines = wrapLines(safeSignerCn, fonts.bold, 7.2, halfW - 60, 2)
    let cnY = boxY + 48
    for (const ln of cnLines) {
      page.drawText(ln, {
        x: leftX + 54,
        y: cnY,
        size: 7.2,
        font: fonts.bold,
        color: C_DARK,
      })
      cnY -= 8.5
    }
    page.drawText('Validar unicamente con FirmaEC', {
      x: leftX + 54,
      y: boxY + 29,
      size: 5.5,
      font: fonts.bold,
      color: C_GREEN_TXT,
    })
    page.drawText(`Fecha: ${safe(opts.signedAtIso.slice(0, 19).replace('T', ' '))}`, {
      x: leftX + 54,
      y: boxY + 22,
      size: 5.4,
      font: fonts.mono,
      color: C_MUTED,
    })
  } else {
    const docSigImg = await embedSignatureImage(pdfDoc, opts.doctorManualSignatureDataUrl)
    if (docSigImg) {
      const maxW = halfW - 28
      const maxH = 44
      const scale = Math.min(maxW / docSigImg.width, maxH / docSigImg.height)
      const w = docSigImg.width * scale
      const h = docSigImg.height * scale
      page.drawImage(docSigImg, {
        x: leftX + (halfW - w) / 2,
        y: boxY + 21 + (maxH - h) / 2,
        width: w,
        height: h,
      })
    } else {
      page.drawText('Espacio para firma electronica (.p12) o firma manual / sello', {
        x: leftX + 8,
        y: boxY + 42,
        size: 6.2,
        font: fonts.regular,
        color: C_MUTED,
      })
    }
  }

  page.drawLine({
    start: { x: leftX + 8, y: boxY + 19 },
    end: { x: leftX + halfW - 8, y: boxY + 19 },
    thickness: 0.55,
    color: C_MUTED,
  })
  page.drawText(safe(opts.medicoNombre), {
    x: leftX + 8,
    y: boxY + 11,
    size: 6.6,
    font: fonts.bold,
    color: C_DARK,
  })
  page.drawText(`${safe(opts.medicoEspecialidad)} · Reg. MSP: ${safe(opts.medicoMsp)}`, {
    x: leftX + 8,
    y: boxY + 3.5,
    size: 5.8,
    font: fonts.regular,
    color: C_NAVY,
  })

  // Right Box: Collaborator Signature / Fingerprint
  page.drawRectangle({
    x: rightX,
    y: boxY,
    width: halfW,
    height: boxH,
    color: C_WHITE,
    borderColor: C_BORDER,
    borderWidth: 0.7,
  })
  page.drawRectangle({
    x: rightX,
    y: boxY + boxH - 12,
    width: halfW,
    height: 12,
    color: C_SEC_BG,
    borderColor: C_BORDER,
    borderWidth: 0.6,
  })
  page.drawText(safe(opts.rightHeader), {
    x: rightX + 4,
    y: boxY + boxH - 8.8,
    size: 6.2,
    font: fonts.bold,
    color: C_NAVY,
  })

  // Optional fingerprint box on far right
  page.drawRectangle({
    x: rightX + halfW - 46,
    y: boxY + 23,
    width: 38,
    height: 43,
    borderColor: rgb(0.75, 0.8, 0.86),
    borderWidth: 0.6,
  })
  page.drawText('HUELLA', {
    x: rightX + halfW - 39,
    y: boxY + 42,
    size: 5.2,
    font: fonts.regular,
    color: C_MUTED,
  })

  // Embed collaborator manual signature PNG if captured on screen
  const colSigImg = await embedSignatureImage(pdfDoc, opts.collaboratorManualSignatureDataUrl)
  if (colSigImg) {
    const maxW = halfW - 68
    const maxH = 44
    const scale = Math.min(maxW / colSigImg.width, maxH / colSigImg.height)
    const w = colSigImg.width * scale
    const h = colSigImg.height * scale
    page.drawImage(colSigImg, {
      x: rightX + 8 + (maxW - w) / 2,
      y: boxY + 21 + (maxH - h) / 2,
      width: w,
      height: h,
    })
  }

  page.drawLine({
    start: { x: rightX + 8, y: boxY + 19 },
    end: { x: rightX + halfW - 52, y: boxY + 19 },
    thickness: 0.55,
    color: C_MUTED,
  })
  page.drawText(safe(opts.collaboratorFullName), {
    x: rightX + 8,
    y: boxY + 11,
    size: 6.8,
    font: fonts.bold,
    color: C_DARK,
  })
  page.drawText(
    `CI / HC N.: ${safe(opts.collaboratorCedula)} · Cod: ${safe(opts.verificationCode)}`,
    {
      x: rightX + 8,
      y: boxY + 3.5,
      size: 5.8,
      font: fonts.regular,
      color: C_MUTED,
    },
  )

  return [leftX, boxY, leftX + halfW, boxY + boxH]
}

async function finalizePdf(
  pdfDoc: PDFDocument,
  sigPage: PDFPage,
  sigRect: [number, number, number, number],
  creds: UnlockedP12Credentials | undefined,
  signedAtIso: string,
  reason: string,
): Promise<{ bytes: Uint8Array; signed: boolean }> {
  if (creds) {
    const bytes = await signPdfDocumentWithP12(pdfDoc, sigPage, sigRect, creds, {
      signedAtIso,
      reason,
      location: 'Guayaquil - Ecuador',
    })
    return { bytes, signed: true }
  }
  const bytes = await pdfDoc.save()
  return { bytes, signed: false }
}

function drawBlockAInstitutionUser(
  page: PDFPage,
  fonts: PdfFonts,
  yTop: number,
  collaborator: Collaborator,
  company: Company,
  extra?: { puesto?: string; fecha?: string; hojaLabel?: string },
): number {
  const split = splitCollaboratorNames(collaborator.nombres, collaborator.apellidos)
  const age = calculateAge(collaborator.fechaNacimiento)
  let y = drawSectionBar(
    page,
    fonts,
    yTop,
    'A. DATOS DEL ESTABLECIMIENTO - EMPRESA Y USUARIO / PACIENTE',
    extra?.hojaLabel ?? `HC N. ${collaborator.cedula}`,
  )
  y = drawGridRow(page, fonts, y, 22, [
    { width: 2.6, label: 'INSTITUCION DEL SISTEMA / EMPRESA', value: company.razonSocial, boldValue: true },
    { width: 1.2, label: 'RUC', value: company.ruc },
    { width: 0.7, label: 'CIIU', value: company.ciiu },
    { width: 1.5, label: 'ESTABLECIMIENTO DE SALUD', value: `${BRAND_NAME} (${company.sucursalVeris})` },
    { width: 1.1, label: 'N. HISTORIA CLINICA', value: collaborator.cedula, boldValue: true, valueColor: C_NAVY },
    { width: 0.8, label: 'N. ARCHIVO', value: collaborator.cedula.slice(-6) },
  ])
  y = drawGridRow(page, fonts, y, 22, [
    { width: 1.5, label: 'PRIMER APELLIDO', value: split.primerApellido, boldValue: true },
    { width: 1.5, label: 'SEGUNDO APELLIDO', value: split.segundoApellido || '-' },
    { width: 1.5, label: 'PRIMER NOMBRE', value: split.primerNombre, boldValue: true },
    { width: 1.5, label: 'SEGUNDO NOMBRE', value: split.segundoNombre || '-' },
    { width: 0.6, label: 'SEXO', value: collaborator.sexo === 'M' ? 'M' : 'F', boldValue: true },
    { width: 0.7, label: 'EDAD', value: `${age} a.` },
    { width: 0.7, label: 'G. SANG.', value: collaborator.tipoSangre || '-' },
  ])
  y = drawGridRow(page, fonts, y, 20, [
    { width: 2.2, label: 'PUESTO DE TRABAJO (CIUO)', value: `${extra?.puesto || collaborator.puestoTrabajo} (${collaborator.ciuo || 'N/A'})` },
    { width: 1.5, label: 'AREA / DEPARTAMENTO', value: collaborator.area },
    { width: 1.1, label: 'FECHA INGRESO', value: collaborator.fechaIngresoEmpresa || '-' },
    { width: 1.1, label: 'FECHA EVALUACION', value: extra?.fecha || new Date().toISOString().slice(0, 10) },
    { width: 2.1, label: 'ALERGIAS / GRUPO PRIORITARIO', value: `${collaborator.alergias || 'Ninguna'} · ${collaborator.grupoPrioritario || 'Ninguno'}` },
  ])
  return y
}

/* ═══════════════════════════════════════════════════════════════════════════
   FORMAT 1: FEMO 2025 (SNS-MSP / HCU-form.123 / 2025) — 2 PAGES A4
   ═══════════════════════════════════════════════════════════════════════════ */

export async function generateOfficialFemo123Pdf(params: {
  collaborator: Collaborator
  company: Company
  db: AppDatabase
  evaluation?: FemoEvaluation
  medico: Pick<UserAccount, 'name' | 'specialty' | 'mspRegistration'>
  creds?: UnlockedP12Credentials
  doctorManualSignatureDataUrl?: string
  collaboratorManualSignatureDataUrl?: string
  signedAtIso: string
}): Promise<{ bytes: Uint8Array; fileName: string; signed: boolean }> {
  const { collaborator, company, db, medico, creds, doctorManualSignatureDataUrl, signedAtIso } = params
  const profile = collectCollaboratorCarryoverProfile(collaborator, db)
  const ev = params.evaluation ?? profile.latestFemo
  const collaboratorManualSignatureDataUrl =
    params.collaboratorManualSignatureDataUrl ??
    (ev?.signedScan?.signatureSource === 'MANUAL_PAD' ? ev.signedScan.dataUrl : undefined)
  const today = new Date().toISOString().slice(0, 10)
  const evalType = ev?.evaluationType ?? 'PERIODICO'
  const evalMeta = EVALUATION_TYPE_META[evalType]
  const folio = ev?.folio ?? `FEMO-${collaborator.cedula}-${today.replace(/-/g, '')}`
  const mergedExams =
    ev && ev.resultadosExamenes.length > 0 ? ev.resultadosExamenes : profile.latestExams
  const vitals: VitalSigns = ev?.signosVitales ??
    profile.latestVitals ?? {
      presionArterial: '--/--',
      frecuenciaCardiaca: 0,
      frecuenciaRespiratoria: 0,
      temperatura: 0,
      saturacionO2: 0,
      pesoKg: 0,
      tallaCm: 0,
      imc: 0,
      perimetroAbdominal: 0,
    }

  const pdfDoc = await PDFDocument.create()
  const fonts = await embedFonts(pdfDoc)

  /* ── PAGE 1 (Bloques A - F) ── */
  const p1 = pdfDoc.addPage([PAGE_W, PAGE_H])
  let y = drawOfficialTopBanner(p1, fonts, {
    formTitle: 'FORMULARIO DE EVALUACION MEDICA OCUPACIONAL (FEMO)',
    subtitle: `Acuerdo Ministerial MSP Nro. 00025-2025 · Tipo: ${evalMeta.short.toUpperCase()}`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'SNS-MSP/HCU-form.123/2025 (1/2)',
  })

  y = drawBlockAInstitutionUser(p1, fonts, y, collaborator, company, {
    puesto: ev?.puestoEvaluado ?? collaborator.puestoTrabajo,
    fecha: ev?.evaluationDate ?? today,
    hojaLabel: 'HOJA 1 DE 2',
  })

  // B. MOTIVO DE CONSULTA Y TIPO DE EVALUACION
  y = drawSectionBar(p1, fonts, y - 3, 'B. MOTIVO DE CONSULTA Y TIPO DE EVALUACION OCUPACIONAL')
  const checkBarH = 18
  p1.drawRectangle({
    x: M_X,
    y: y - checkBarH,
    width: CONTENT_W,
    height: checkBarH,
    color: C_SUB_BG,
    borderColor: C_BORDER,
    borderWidth: 0.55,
  })
  let cx = M_X + 8
  const cy = y - 12.5
  cx = drawCheckboxItem(p1, fonts, cx, cy, 'INGRESO / INICIO', evalType === 'INGRESO')
  cx = drawCheckboxItem(p1, fonts, cx + 10, cy, 'PERIODICA', evalType === 'PERIODICO')
  cx = drawCheckboxItem(p1, fonts, cx + 10, cy, 'REINTEGRO', evalType === 'REINTEGRO')
  drawCheckboxItem(p1, fonts, cx + 10, cy, 'RETIRO', evalType === 'RETIRO')
  y -= checkBarH

  let specificDetail = ev?.actividadesPuesto || `Actividades propias del cargo ${collaborator.puestoTrabajo}.`
  if (evalType === 'INGRESO' && ev?.empleosAnteriores) {
    specificDetail = `Empleos anteriores: ${ev.empleosAnteriores} · ${specificDetail}`
  } else if (evalType === 'REINTEGRO') {
    specificDetail = `Reingreso: ${ev?.fechaReingreso || today} · Motivo ausencia: ${ev?.motivoAusencia || 'N/A'} (${ev?.diasAusencia ?? 0} dias · Resp. IESS: ${ev?.certificadoRespaldoIess || 'N/A'}) · Adaptacion: ${ev?.requiereAdaptacionPuesto || 'Ninguna'}`
  } else if (evalType === 'RETIRO') {
    specificDetail = `Ultimo dia laboral: ${ev?.fechaUltimoDiaLaboral || collaborator.fechaSalidaEmpresa || today} · Accidentes en relacion laboral: ${ev?.accidentesDuranteRelacion || 'Ninguno'} · Declaracion egreso: ${ev?.declaracionSaludEgreso || 'Informado.'}`
  } else if (evalType === 'PERIODICO' && ev?.seguimientoCambios) {
    specificDetail = `Seguimiento periodico: ${ev.seguimientoCambios}`
  }

  y = drawGridRow(p1, fonts, y, 30, [
    { width: 1.8, label: 'MOTIVO DE CONSULTA', value: ev?.motivoConsulta || evalMeta.label, maxLines: 2 },
    { width: 3.2, label: 'DESCRIPCION DEL PUESTO / DETALLE ESPECIFICO AM 00025-2025', value: specificDetail, maxLines: 2 },
  ])

  // C. ANTECEDENTES PERSONALES, HABITOS Y FAMILIARES
  y = drawSectionBar(p1, fonts, y - 3, 'C. ANTECEDENTES PERSONALES, HABITOS TOXICOS Y ANTECEDENTES FAMILIARES')
  y = drawGridRow(p1, fonts, y, 34, [
    { width: 2.5, label: 'ANTECEDENTES CLINICOS / PATOLOGICOS PERSONALES', value: ev?.antecedentesClinicos || profile.antecedentesPersonales, maxLines: 3 },
    { width: 2.5, label: 'ANTECEDENTES QUIRURGICOS Y ALERGIAS', value: `${ev?.antecedentesQuirurgicos || profile.antecedentesQuirurgicos} · Alergias: ${collaborator.alergias || 'Ninguna'}`, maxLines: 3 },
  ])
  const hab = ev?.habitosToxicos ?? profile.latestFemo?.habitosToxicos
  y = drawGridRow(p1, fonts, y, 26, [
    { width: 1.6, label: 'HABITOS TOXICOS', value: `Tabaco: ${hab?.tabaco || 'No'} · Alcohol: ${hab?.alcohol || 'No'} · Drogas: ${hab?.otrasDrogas || 'Niega'}`, maxLines: 2 },
    { width: 1.4, label: 'ACTIVIDAD FISICA / MEDICACION', value: `${ev?.actividadFisica || 'Moderada'} · Med: ${ev?.medicacionHabitual || 'Ninguna'}`, maxLines: 2 },
    { width: 2.0, label: 'ANTECEDENTES FAMILIARES', value: ev?.antecedentesFamiliares || profile.antecedentesFamiliares, maxLines: 2 },
  ])

  // D. ENFERMEDAD O PROBLEMA ACTUAL
  y = drawSectionBar(p1, fonts, y - 3, 'D. ENFERMEDAD O PROBLEMA ACTUAL')
  y = drawGridRow(p1, fonts, y, 28, [
    {
      width: 1,
      value: ev?.enfermedadActual || 'Colaborador asintomatico al momento de la evaluacion medica ocupacional.',
      maxLines: 3,
    },
  ])

  // E. CONSTANTES VITALES Y ANTROPOMETRIA
  y = drawSectionBar(p1, fonts, y - 3, 'E. CONSTANTES VITALES Y ANTROPOMETRIA')
  y = drawGridRow(pageOr(p1), fonts, y, 24, [
    { width: 1.2, label: 'PRESION ARTERIAL', value: vitals.presionArterial || '--/--', boldValue: true },
    { width: 0.9, label: 'TEMP (C)', value: vitals.temperatura ? `${vitals.temperatura}` : '--' },
    { width: 0.9, label: 'FC (lpm)', value: vitals.frecuenciaCardiaca ? `${vitals.frecuenciaCardiaca}` : '--' },
    { width: 0.9, label: 'FR (rpm)', value: vitals.frecuenciaRespiratoria ? `${vitals.frecuenciaRespiratoria}` : '--' },
    { width: 0.9, label: 'SAT O2 (%)', value: vitals.saturacionO2 ? `${vitals.saturacionO2}%` : '--' },
    { width: 0.9, label: 'PESO (kg)', value: vitals.pesoKg ? `${vitals.pesoKg}` : '--' },
    { width: 0.9, label: 'TALLA (cm)', value: vitals.tallaCm ? `${vitals.tallaCm}` : '--' },
    { width: 0.9, label: 'IMC', value: vitals.imc ? `${vitals.imc}` : '--', boldValue: true },
    { width: 1.1, label: 'PER. ABD (cm)', value: vitals.perimetroAbdominal ? `${vitals.perimetroAbdominal}` : '--' },
  ])

  // F. EXAMEN FISICO REGIONAL Y SISTEMICO (12 regiones en 4 filas x 3 columnas)
  y = drawSectionBar(p1, fonts, y - 3, 'F. EXAMEN FISICO REGIONAL Y SISTEMICO', 'SP = Sin Patologia · CP = Con Patologia')
  for (let i = 0; i < PHYSICAL_REGIONS.length; i += 3) {
    const trio = PHYSICAL_REGIONS.slice(i, i + 3)
    y = drawGridRow(
      p1,
      fonts,
      y,
      34,
      trio.map(reg => {
        const entry = ev?.examenFisico?.[reg.key]
        const st = entry?.status ?? 'SP'
        return {
          width: 1,
          label: `${reg.label.toUpperCase()} [${st}]`,
          value: entry?.finding || 'Sin patologia aparente.',
          bg: st === 'CP' ? C_AMBER_BG : C_WHITE,
          valueColor: st === 'CP' ? C_RED_TXT : C_DARK,
          maxLines: 2,
          fontSize: 6.4,
        }
      }),
    )
  }

  drawOfficialFooterLine(
    p1,
    fonts,
    'SNS-MSP / HCU-form.123 / 2025',
    'EVALUACION MEDICA OCUPACIONAL (FEMO) - HOJA 1 DE 2',
  )

  /* ── PAGE 2 (Bloques G - P) ── */
  const p2 = pdfDoc.addPage([PAGE_W, PAGE_H])
  let y2 = drawOfficialTopBanner(p2, fonts, {
    formTitle: 'FORMULARIO DE EVALUACION MEDICA OCUPACIONAL (FEMO)',
    subtitle: `${company.razonSocial} · Colaborador: ${collaborator.apellidos} ${collaborator.nombres}`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'SNS-MSP/HCU-form.123/2025 (2/2)',
  })

  // G. FACTORES DE RIESGO DEL PUESTO DE TRABAJO ACTUAL
  const risks = ev?.factoresRiesgo ?? profile.latestFemo?.factoresRiesgo
  const riskGroups = buildFemoRiskGroups(risks)
  y2 = drawSectionBar(
    p2,
    fonts,
    y2,
    'G. FACTORES DE RIESGO DEL PUESTO DE TRABAJO ACTUAL',
    `Marcar con X la exposicion · ${countChecked(riskGroups)} marcado(s)`,
  )
  y2 = drawChecklistBoxRow(p2, fonts, y2, riskGroups.slice(0, 3))
  y2 = drawChecklistBoxRow(p2, fonts, y2, riskGroups.slice(3, 6))

  // H & I. ACTIVIDAD LABORAL / ACCIDENTES / ACTIVIDADES EXTRALABORALES
  y2 = drawSectionBar(p2, fonts, y2 - 3, 'H. ACTIVIDAD LABORAL / ACCIDENTES / ENFERMEDADES OCUPACIONALES · I. ACTIVIDADES EXTRALABORALES')
  y2 = drawGridRow(p2, fonts, y2, 32, [
    { width: 2.3, label: 'H. ACCIDENTES LABORALES / ENFERMEDADES PROFESIONALES', value: `${profile.accidentsSummary} · Enf. Prof.: ${ev?.enfermedadesProfesionalesPrevias || 'Ninguna'}`, maxLines: 3 },
    { width: 1.2, label: 'I. ACTIVIDADES EXTRA LABORALES', value: ev?.actividadFisica || 'Sin actividades extralaborales de riesgo reportadas.', maxLines: 3 },
  ])

  // J. RESULTADOS DE EXAMENES GENERALES Y ESPECIFICOS REALIZADOS (Auto-arrastrados!)
  y2 = drawSectionBar(
    p2,
    fonts,
    y2 - 3,
    'J. RESULTADOS DE EXAMENES GENERALES Y ESPECIFICOS REALIZADOS',
    `${mergedExams.length} examen(es) arrastrados del expediente`,
  )
  y2 = drawGridRow(p2, fonts, y2, 13, [
    { width: 0.9, value: 'FECHA', boldValue: true, bg: C_SUB_BG, fontSize: 6 },
    { width: 2.3, value: 'EXAMEN / PRUEBA', boldValue: true, bg: C_SUB_BG, fontSize: 6 },
    { width: 1.5, value: 'RESULTADO', boldValue: true, bg: C_SUB_BG, fontSize: 6 },
    { width: 1.3, value: 'REFERENCIA', boldValue: true, bg: C_SUB_BG, fontSize: 6 },
    { width: 1.0, value: 'ESTADO', boldValue: true, bg: C_SUB_BG, fontSize: 6 },
  ])
  const examRows = mergedExams.slice(0, 7)
  if (examRows.length === 0) {
    y2 = drawGridRow(p2, fonts, y2, 18, [
      { width: 1, value: 'Sin resultados de examenes de laboratorio o gabinete registrados a la fecha.', valueColor: C_MUTED },
    ])
  } else {
    for (const ex of examRows) {
      const isAlt = ex.interpretation === 'ALTERADO' || ex.alertLevel === 'ALTO' || ex.alertLevel === 'BAJO'
      y2 = drawGridRow(p2, fonts, y2, 15, [
        { width: 0.9, value: ex.date || today, fontSize: 6.2 },
        { width: 2.3, value: `${ex.examCode} - ${ex.examName}`, fontSize: 6.2, boldValue: true },
        { width: 1.5, value: ex.resultValue, fontSize: 6.2, valueColor: isAlt ? C_RED_TXT : C_DARK, boldValue: isAlt },
        { width: 1.3, value: ex.referenceRange, fontSize: 6.0, valueColor: C_MUTED },
        {
          width: 1.0,
          value: ex.alertLevel && ex.alertLevel !== 'PENDIENTE' ? ex.alertLevel : ex.interpretation,
          fontSize: 6.2,
          boldValue: true,
          bg: isAlt ? C_AMBER_BG : C_GREEN_BG,
          valueColor: isAlt ? C_RED_TXT : C_GREEN_TXT,
        },
      ])
    }
  }

  // K. DIAGNOSTICO (CIE-10)
  y2 = drawSectionBar(p2, fonts, y2 - 3, 'K. DIAGNOSTICO (CONFIDENCIALIDAD MEDICA - LOPDP)', 'PRE = Presuntivo · DEF = Definitivo')
  const diags = ev?.diagnosticos ?? []
  if (diags.length === 0) {
    y2 = drawGridRow(p2, fonts, y2, 18, [
      { width: 1, value: 'Z00.0 - Examen medico general ocupacional (Sin patologia aguda identificada). [DEF]' },
    ])
  } else {
    for (const d of diags.slice(0, 4)) {
      y2 = drawGridRow(p2, fonts, y2, 15, [
        { width: 0.9, value: d.code, boldValue: true, valueColor: C_NAVY, fontSize: 6.4 },
        { width: 3.7, value: d.description, fontSize: 6.4 },
        { width: 0.7, value: d.type === 'DEFINITIVO' ? 'DEF' : 'PRE', boldValue: true, fontSize: 6.2 },
        { width: 1.1, value: d.relatedToWork ? 'Rel. Trabajo: SI' : 'Rel. Trabajo: NO', fontSize: 6.0 },
      ])
    }
  }

  // L. APTITUD MEDICA PARA EL TRABAJO
  const aptStatus = ev?.aptitud ?? 'APTO'
  const isPeriodic = evalType === 'PERIODICO'
  y2 = drawSectionBar(
    p2,
    fonts,
    y2 - 3,
    'L. APTITUD MEDICA PARA EL TRABAJO',
    isPeriodic ? 'Control Periodico (Solo Historia Clinica)' : 'AM 00025-2025',
  )
  const aptBarH = 20
  p2.drawRectangle({
    x: M_X,
    y: y2 - aptBarH,
    width: CONTENT_W,
    height: aptBarH,
    color: C_SUB_BG,
    borderColor: C_BORDER,
    borderWidth: 0.55,
  })
  let ax = M_X + 8
  const ay = y2 - 13.5
  ax = drawCheckboxItem(p2, fonts, ax, ay, 'APTO', !isPeriodic && aptStatus === 'APTO')
  ax = drawCheckboxItem(p2, fonts, ax + 6, ay, 'APTO EN OBSERVACION', !isPeriodic && aptStatus === 'APTO_OBSERVACION')
  ax = drawCheckboxItem(p2, fonts, ax + 6, ay, 'APTO CON LIMITACIONES', !isPeriodic && aptStatus === 'APTO_LIMITACIONES')
  drawCheckboxItem(p2, fonts, ax + 6, ay, 'NO APTO', !isPeriodic && aptStatus === 'NO_APTO')
  y2 -= aptBarH

  y2 = drawGridRow(p2, fonts, y2, 24, [
    {
      width: 1,
      label: isPeriodic ? 'NOTA DE VIGILANCIA PERIODICA' : 'OBSERVACIONES / LIMITACIONES DE APTITUD',
      value: isPeriodic
        ? 'Evaluacion periodica de vigilancia ocupacional: se registra unicamente en Historia Clinica (no emite Certificado de Aptitud).'
        : ev?.detalleLimitaciones || `${APTITUDE_META[aptStatus].label}. Sin restricciones adicionales.`,
      maxLines: 2,
    },
  ])

  // M & N. RECOMENDACIONES / TRATAMIENTO / EPP / RETIRO
  y2 = drawSectionBar(p2, fonts, y2 - 3, 'M. RECOMENDACIONES Y/O TRATAMIENTO · EPP · N. EVALUACION DE RETIRO')
  y2 = drawGridRow(p2, fonts, y2, 28, [
    {
      width: 2.8,
      label: 'M. RECOMENDACIONES / TRATAMIENTO / CONTROL',
      value: `${ev?.recomendaciones || 'Mantener pausas activas, uso correcto de EPP y control ocupacional anual.'} (Control cada ${ev?.periodicidadControlMeses ?? 12} meses)`,
      maxLines: 2,
    },
    {
      width: 1.7,
      label: 'N. CONDICION AL RETIRO',
      value: evalType === 'RETIRO' ? ev?.declaracionSaludEgreso || 'Evaluado al egreso.' : 'No aplica (evaluacion distinta a retiro).',
      maxLines: 2,
    },
  ])
  const eppItems = buildFemoEppChecklist(ev)
  const eppHalf = Math.ceil(eppItems.length / 2)
  y2 = drawChecklistBoxRow(p2, fonts, y2, [
    { title: 'EPP RECOMENDADO', items: eppItems.slice(0, eppHalf) },
    { title: 'EPP RECOMENDADO (CONT.)', items: eppItems.slice(eppHalf) },
  ])

  // O & P. FIRMAS
  const sigBoxY = Math.max(34, Math.min(y2 - 88, 125))
  const sigRect = await drawOfficialSignatureBlocks(pdfDoc, p2, fonts, sigBoxY, {
    leftHeader: 'O. DATOS DEL PROFESIONAL DE SALUD (FIRMA ELECTRONICA)',
    rightHeader: 'P. FIRMA O HUELLA DEL TRABAJADOR',
    medicoNombre: ev?.medicoNombre ?? medico.name,
    medicoEspecialidad: ev?.medicoEspecialidad ?? medico.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
    medicoMsp: ev?.medicoMsp ?? medico.mspRegistration ?? 'MSP-1024-88914',
    collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
    collaboratorCedula: collaborator.cedula,
    verificationCode: folio,
    signedAtIso,
    creds,
    doctorManualSignatureDataUrl,
    collaboratorManualSignatureDataUrl,
    reason: `FEMO ${evalMeta.short} (${folio}) - AM 00025-2025`,
  })

  drawOfficialFooterLine(
    p2,
    fonts,
    'SNS-MSP / HCU-form.123 / 2025',
    'EVALUACION MEDICA OCUPACIONAL (FEMO) - HOJA 2 DE 2',
  )

  const { bytes, signed } = await finalizePdf(
    pdfDoc,
    p2,
    sigRect,
    creds,
    signedAtIso,
    `Formulario FEMO ${evalMeta.short} MSP`,
  )
  return {
    bytes,
    fileName: `HCU-123_FEMO_${collaborator.cedula}_${folio}${signed ? '_firmado' : ''}.pdf`,
    signed,
  }
}

function pageOr(p: PDFPage): PDFPage {
  return p
}

/* ═══════════════════════════════════════════════════════════════════════════
   FORMAT 2: CERTIFICADO OCUPACIONAL (SNS-MSP / Form.HCU081 / 2025) — 1 PAGE A4
   También soporta CMD-MSP (Descanso Médico) y CMA-MSP (Atención Médica).
   ═══════════════════════════════════════════════════════════════════════════ */

export async function generateOfficialCertHcu081Pdf(params: {
  collaborator: Collaborator
  company: Company
  certificate?: AptitudeCertificate
  evaluation?: FemoEvaluation
  medico: Pick<UserAccount, 'name' | 'specialty' | 'mspRegistration'>
  creds?: UnlockedP12Credentials
  doctorManualSignatureDataUrl?: string
  collaboratorManualSignatureDataUrl?: string
  signedAtIso: string
}): Promise<{ bytes: Uint8Array; fileName: string; signed: boolean }> {
  const { collaborator, company, certificate, evaluation, medico, creds, doctorManualSignatureDataUrl, signedAtIso } = params
  const collaboratorManualSignatureDataUrl =
    params.collaboratorManualSignatureDataUrl ??
    (certificate?.signedScan?.signatureSource === 'MANUAL_PAD'
      ? certificate.signedScan.dataUrl
      : undefined)
  const today = new Date().toISOString().slice(0, 10)
  const certKind = certificate?.certificateKind ?? 'APTITUD'
  const isDescanso = certKind === 'DESCANSO_MEDICO'
  const isAtencion = certKind === 'ATENCION'

  const evalType = certificate?.evaluationType ?? evaluation?.evaluationType ?? 'INGRESO'
  const aptStatus = certificate?.aptitud ?? evaluation?.aptitud ?? 'APTO'
  const aptMeta = APTITUDE_META[aptStatus]
  const folio = certificate?.folio ?? `CERT-HCU081-${collaborator.cedula}`
  const verificationCode = certificate?.verificationCode ?? folio
  const issueDate = certificate?.issueDate ?? evaluation?.evaluationDate ?? today
  const validUntil = certificate?.validUntil ?? today

  const pdfDoc = await PDFDocument.create()
  const fonts = await embedFonts(pdfDoc)
  const page = pdfDoc.addPage([PAGE_W, PAGE_H])

  const bannerTitle = isDescanso
    ? 'CERTIFICADO MEDICO DE DESCANSO / REPOSO (CMD-MSP)'
    : isAtencion
      ? 'CERTIFICADO MEDICO DE ATENCION (CMA-MSP)'
      : 'CERTIFICADO DE EVALUACION MEDICA OCUPACIONAL'

  let y = drawOfficialTopBanner(page, fonts, {
    formTitle: bannerTitle,
    subtitle: isDescanso
      ? `${BRAND_NAME} · Prescripcion de Reposo Medico · Valido para RRHH / IESS`
      : isAtencion
        ? `${BRAND_NAME} · Constancia de Asistencia a Consulta Externa`
        : `${BRAND_NAME} · Acuerdo Ministerial MSP Nro. 00025-2025 · Anexo Certificado de Aptitud`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: isDescanso
      ? 'CMD-MSP / REPOSO MEDICO'
      : isAtencion
        ? 'CMA-MSP / ATENCION'
        : 'SNS-MSP / Form.HCU081 / 2025',
  })

  // A. DATOS DEL ESTABLECIMIENTO - EMPRESA Y USUARIO
  y = drawBlockAInstitutionUser(page, fonts, y, collaborator, company, {
    puesto: certificate?.puestoTrabajo ?? evaluation?.puestoEvaluado ?? collaborator.puestoTrabajo,
    fecha: issueDate,
    hojaLabel: `COD. VERIFICACION: ${verificationCode}`,
  })

  // B. DATOS GENERALES / TIPO DE EVALUACION
  y = drawSectionBar(page, fonts, y - 5, 'B. DATOS GENERALES DE LA EVALUACION')
  y = drawGridRow(page, fonts, y, 20, [
    { width: 1.3, label: 'FECHA DE EMISION', value: issueDate, boldValue: true },
    { width: 1.3, label: 'VIGENTE HASTA', value: validUntil, boldValue: true },
    { width: 1.4, label: 'CIUDAD / SEDE', value: `${company.ciudad} · ${certificate?.sucursal ?? company.sucursalVeris}` },
    { width: 2.0, label: 'ORIGEN / REFERENCIA', value: certificate?.originLabel ?? EVALUATION_TYPE_META[evalType].label },
  ])

  const evalBoxH = 22
  page.drawRectangle({
    x: M_X,
    y: y - evalBoxH,
    width: CONTENT_W,
    height: evalBoxH,
    color: C_SUB_BG,
    borderColor: C_BORDER,
    borderWidth: 0.55,
  })
  let ex = M_X + 8
  const ey = y - 14.5
  page.drawText('EVALUACION:', { x: ex, y: ey + 1, size: 6.5, font: fonts.bold, color: C_NAVY })
  ex += 62
  if (isDescanso || isAtencion) {
    ex = drawCheckboxItem(page, fonts, ex, ey, 'DESCANSO MEDICO', isDescanso)
    drawCheckboxItem(page, fonts, ex + 14, ey, 'ATENCION MEDICA AMBULATORIA', isAtencion)
  } else {
    ex = drawCheckboxItem(page, fonts, ex, ey, 'INGRESO', evalType === 'INGRESO')
    ex = drawCheckboxItem(page, fonts, ex + 10, ey, 'PERIODICO', evalType === 'PERIODICO')
    ex = drawCheckboxItem(page, fonts, ex + 10, ey, 'REINTEGRO', evalType === 'REINTEGRO')
    drawCheckboxItem(page, fonts, ex + 10, ey, 'RETIRO', evalType === 'RETIRO')
  }
  y -= evalBoxH

  // C. CERTIFICACION / APTITUD MEDICA LABORAL
  y = drawSectionBar(
    page,
    fonts,
    y - 5,
    isDescanso
      ? 'C. PRESCRIPCION DE DESCANSO MEDICO / REPOSO'
      : isAtencion
        ? 'C. CONSTANCIA DE ATENCION MEDICA'
        : 'C. APTITUD MEDICA PARA EL TRABAJO',
  )

  const legalParagraph = isDescanso
    ? `Con este documento certifico que el(la) colaborador(a) ${collaborator.nombres} ${collaborator.apellidos}, portador(a) de la cedula de ciudadania N. ${collaborator.cedula}, fue evaluado(a) medicamente y requiere ${certificate?.diasReposo ?? 1} dia(s) de REPOSO ${certificate?.tipoReposo ?? 'ABSOLUTO'}, comprendidos desde el ${certificate?.reposoDesde ?? issueDate} hasta el ${certificate?.reposoHasta ?? validUntil}.`
    : isAtencion
      ? `Con este documento certifico que el(la) colaborador(a) ${collaborator.nombres} ${collaborator.apellidos}, portador(a) de la cedula de ciudadania N. ${collaborator.cedula}, asistio a consulta medica en el servicio de ${certificate?.medicoEspecialidad ?? medico.specialty ?? 'Medicina Ocupacional'} el dia ${issueDate}${certificate?.horaAtencion ? ` a las ${certificate.horaAtencion}` : ''}.`
      : `Con este documento certifico que el trabajador se ha sometido a la evaluacion medica requerida para (${EVALUATION_TYPE_META[evalType].short.toUpperCase()}) y se ha determinado su aptitud medica laboral para el cargo de ${certificate?.puestoTrabajo ?? collaborator.puestoTrabajo}. La presente certificacion se expide con base en el Formulario de Evaluacion Medica Ocupacional (FEMO), el cual tiene caracter de confidencial.`

  y = drawGridRow(page, fonts, y, 42, [
    { width: 1, value: legalParagraph, maxLines: 4, fontSize: 7.2 },
  ])

  if (!isDescanso && !isAtencion) {
    const aptH = 24
    page.drawRectangle({
      x: M_X,
      y: y - aptH,
      width: CONTENT_W,
      height: aptH,
      color: C_GREEN_BG,
      borderColor: C_BORDER,
      borderWidth: 0.6,
    })
    let ax = M_X + 10
    const ay = y - 15.5
    ax = drawCheckboxItem(page, fonts, ax, ay, 'APTO', aptStatus === 'APTO', 7.2)
    ax = drawCheckboxItem(page, fonts, ax + 10, ay, 'APTO EN OBSERVACION', aptStatus === 'APTO_OBSERVACION', 7.2)
    ax = drawCheckboxItem(page, fonts, ax + 10, ay, 'APTO CON LIMITACIONES', aptStatus === 'APTO_LIMITACIONES', 7.2)
    drawCheckboxItem(page, fonts, ax + 10, ay, 'NO APTO', aptStatus === 'NO_APTO', 7.2)
    y -= aptH

    y = drawGridRow(page, fonts, y, 44, [
      {
        width: 1,
        label: 'DETALLE DE OBSERVACIONES / LIMITACIONES / RESTRICCIONES LABORALES',
        value:
          certificate?.detalleLimitaciones ||
          evaluation?.detalleLimitaciones ||
          `${aptMeta.label}. Sin restricciones laborales especificas.`,
        maxLines: 4,
        fontSize: 7.2,
      },
    ])
  } else if (isDescanso && certificate?.diagnosticoCertificado) {
    y = drawGridRow(page, fonts, y, 28, [
      {
        width: 1,
        label: 'DIAGNOSTICO CIE-10 (AUTORIZADO PARA DESCANSO MEDICO / IESS)',
        value: certificate.diagnosticoCertificado,
        boldValue: true,
        valueColor: C_NAVY,
      },
    ])
  }

  // D. EVALUACION MEDICA DE RETIRO (Si aplica)
  if (!isDescanso && !isAtencion) {
    y = drawSectionBar(page, fonts, y - 5, 'D. EVALUACION MEDICA DE RETIRO')
    const r = resolveRetiroEvaluacion(evalType, certificate?.retiroEvaluacion)
    const retiroRows: { label: string; opts: [string, boolean][] }[] = [
      {
        label: 'El usuario se realizo la evaluacion medica de retiro',
        opts: [
          ['SI', r.realizada === 'SI'],
          ['NO', r.realizada === 'NO'],
          ['NO APLICA', r.realizada === 'NO_APLICA'],
        ],
      },
      {
        label: 'Condicion del diagnostico',
        opts: [
          ['PRESUNTIVA', r.condicionDiagnostico === 'PRESUNTIVA'],
          ['DEFINITIVA', r.condicionDiagnostico === 'DEFINITIVA'],
          ['NO APLICA', r.condicionDiagnostico === 'NO_APLICA'],
        ],
      },
      {
        label: 'La condicion de salud esta relacionada con el trabajo',
        opts: [
          ['SI', r.relacionadaTrabajo === 'SI'],
          ['NO', r.relacionadaTrabajo === 'NO'],
          ['NO APLICA', r.relacionadaTrabajo === 'NO_APLICA'],
        ],
      },
    ]
    const rowH = 14
    const retH = rowH * retiroRows.length
    page.drawRectangle({
      x: M_X,
      y: y - retH,
      width: CONTENT_W,
      height: retH,
      color: C_WHITE,
      borderColor: C_BORDER,
      borderWidth: 0.55,
    })
    retiroRows.forEach((row, i) => {
      const ry = y - rowH * i - 10
      if (i > 0) {
        page.drawLine({
          start: { x: M_X, y: y - rowH * i },
          end: { x: M_X + CONTENT_W, y: y - rowH * i },
          thickness: 0.35,
          color: C_BORDER,
        })
      }
      page.drawText(row.label, { x: M_X + 8, y: ry + 1, size: 6.8, font: fonts.regular, color: C_DARK })
      let rx = M_X + 250
      for (const [lbl, on] of row.opts) {
        rx = drawCheckboxItem(page, fonts, rx, ry, lbl, on) + 12
      }
    })
    y -= retH
  }

  // E. RECOMENDACIONES / OBSERVACIONES Y EPP
  y = drawSectionBar(page, fonts, y - 5, 'E. RECOMENDACIONES / OBSERVACIONES Y EQUIPOS DE PROTECCION PERSONAL (EPP)')
  y = drawGridRow(page, fonts, y, 30, [
    {
      width: 1,
      label: 'RECOMENDACIONES PARA LA EMPRESA Y EL TRABAJADOR',
      value:
        certificate?.recomendacionesEmpresa ||
        evaluation?.recomendaciones ||
        'Cumplir con el uso permanente del EPP asignado, pausas activas y controles de vigilancia de la salud ocupacional.',
      maxLines: 3,
      fontSize: 7.1,
    },
  ])
  const certEpp = buildFullChecklist(
    EPP_OPTIONS,
    certificate?.eppRecomendado?.length ? certificate.eppRecomendado : evaluation?.eppRecomendado ?? [],
  )
  const certEppHalf = Math.ceil(certEpp.length / 2)
  y = drawChecklistBoxRow(page, fonts, y, [
    { title: 'EPP RECOMENDADO', items: certEpp.slice(0, certEppHalf) },
    { title: 'EPP RECOMENDADO (CONT.)', items: certEpp.slice(certEppHalf) },
  ])

  // Confidentiality legal note
  y = drawGridRow(page, fonts, y - 4, 26, [
    {
      width: 1,
      bg: C_SUB_BG,
      value:
        'CONFIDENCIALIDAD MEDICA (LOPDP y AM 00025-2025): Este certificado omite diagnosticos clinicos sensibles (CIE-10) salvo expresa autorizacion legal para tramite de reposo IESS. La historia clinica completa permanece bajo custodia medica exclusiva.',
      fontSize: 6.3,
      valueColor: C_MUTED,
      maxLines: 2,
    },
  ])

  // F & G. FIRMAS
  const sigBoxY = Math.max(42, Math.min(y - 96, 150))
  const sigRect = await drawOfficialSignatureBlocks(pdfDoc, page, fonts, sigBoxY, {
    leftHeader: 'F. DATOS DEL PROFESIONAL DE SALUD (FIRMA ELECTRONICA)',
    rightHeader: 'G. FIRMA DEL USUARIO / RECIBI CONFORME',
    medicoNombre: certificate?.medicoNombre ?? evaluation?.medicoNombre ?? medico.name,
    medicoEspecialidad:
      certificate?.medicoEspecialidad ??
      evaluation?.medicoEspecialidad ??
      medico.specialty ??
      'Medicina del Trabajo y Salud Ocupacional',
    medicoMsp: certificate?.medicoMsp ?? evaluation?.medicoMsp ?? medico.mspRegistration ?? 'MSP-1024-88914',
    collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
    collaboratorCedula: collaborator.cedula,
    verificationCode,
    signedAtIso,
    creds,
    doctorManualSignatureDataUrl,
    collaboratorManualSignatureDataUrl,
    reason: `${bannerTitle} (${folio})`,
  })

  drawOfficialFooterLine(
    page,
    fonts,
    isDescanso ? 'CMD-MSP / SALUD123' : isAtencion ? 'CMA-MSP / SALUD123' : 'SNS-MSP / Form.HCU081 / 2025',
    'CERTIFICADO DE EVALUACION MEDICA OCUPACIONAL',
  )

  const { bytes, signed } = await finalizePdf(
    pdfDoc,
    page,
    sigRect,
    creds,
    signedAtIso,
    bannerTitle,
  )
  return {
    bytes,
    fileName: `HCU-081_Certificado_${collaborator.cedula}_${folio}${signed ? '_firmado' : ''}.pdf`,
    signed,
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   FORMAT 3: CONSULTA EXTERNA (SNS-MSP / HCU-form.002 / 2021) — 2 PAGES A4
   Fiel a la estructura oficial Bloques A–G (Hoja 1) y Bloques H–K (Hoja 2).
   ═══════════════════════════════════════════════════════════════════════════ */

export async function generateOfficialHcu002Pdf(params: {
  collaborator: Collaborator
  company: Company
  db: AppDatabase
  consultation?: ExternalConsultationRecord
  medico: Pick<UserAccount, 'name' | 'specialty' | 'mspRegistration'>
  creds?: UnlockedP12Credentials
  doctorManualSignatureDataUrl?: string
  collaboratorManualSignatureDataUrl?: string
  signedAtIso: string
}): Promise<{ bytes: Uint8Array; fileName: string; signed: boolean }> {
  const { collaborator, company, db, medico, creds, doctorManualSignatureDataUrl, signedAtIso } = params
  const profile = collectCollaboratorCarryoverProfile(collaborator, db)
  const cons = params.consultation ?? profile.latestConsultation
  const collaboratorManualSignatureDataUrl =
    params.collaboratorManualSignatureDataUrl ??
    (cons?.signedScan?.signatureSource === 'MANUAL_PAD' ? cons.signedScan.dataUrl : undefined)
  const today = new Date().toISOString().slice(0, 10)
  const nowTime = new Date().toTimeString().slice(0, 5)
  const folio = cons?.folio ?? `HCU002-${collaborator.cedula}-${today.replace(/-/g, '')}`
  const sv: VitalSigns = cons?.signosVitales ??
    profile.latestVitals ?? {
      presionArterial: '--/--',
      frecuenciaCardiaca: 0,
      frecuenciaRespiratoria: 0,
      temperatura: 0,
      saturacionO2: 0,
      pesoKg: 0,
      tallaCm: 0,
      imc: 0,
      perimetroAbdominal: 0,
    }

  const pdfDoc = await PDFDocument.create()
  const fonts = await embedFonts(pdfDoc)

  /* ── PAGE 1: CONSULTA EXTERNA - ANAMNESIS (1) (Bloques A - G) ── */
  const p1 = pdfDoc.addPage([PAGE_W, PAGE_H])
  let y = drawOfficialTopBanner(p1, fonts, {
    formTitle: 'FORMULARIO DE CONSULTA EXTERNA - ANAMNESIS',
    subtitle: `Historia Clinica Unica (HCU) · Especialidad: ${cons?.especialidad ?? 'Medicina General / Ocupacional'}`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'SNS-MSP / HCU-form.002 / 2021 (1)',
  })

  // A. DATOS DEL ESTABLECIMIENTO Y USUARIO / PACIENTE (2x6 exact table)
  y = drawBlockAInstitutionUser(p1, fonts, y, collaborator, company, {
    fecha: cons?.date ?? today,
    hojaLabel: 'HOJA 1 · ANAMNESIS',
  })

  // B. MOTIVO DE CONSULTA (Primera / Subsecuente)
  y = drawSectionBar(
    p1,
    fonts,
    y - 4,
    'B. MOTIVO DE CONSULTA',
    cons?.tipoConsulta === 'SUBSECUENTE' ? 'SUBSECUENTE [X]' : 'PRIMERA VEZ [X]',
  )
  const tipoH = 16
  p1.drawRectangle({
    x: M_X,
    y: y - tipoH,
    width: CONTENT_W,
    height: tipoH,
    color: C_SUB_BG,
    borderColor: C_BORDER,
    borderWidth: 0.55,
  })
  let bx = M_X + 8
  bx = drawCheckboxItem(p1, fonts, bx, y - 11.5, 'PRIMERA', cons?.tipoConsulta !== 'SUBSECUENTE')
  bx = drawCheckboxItem(p1, fonts, bx + 16, y - 11.5, 'SUBSECUENTE', cons?.tipoConsulta === 'SUBSECUENTE')
  p1.drawText(`Servicio / Especialidad: ${safe(cons?.especialidad ?? 'Medicina General')}`, {
    x: bx + 20,
    y: y - 10.5,
    size: 6.5,
    font: fonts.bold,
    color: C_NAVY,
  })
  y -= tipoH
  y = drawGridRow(p1, fonts, y, 36, [
    {
      width: 1,
      value: cons?.motivoConsulta || 'Consulta medica ambulatoria / control ocupacional.',
      maxLines: 3,
      fontSize: 7.2,
    },
  ])

  // C. ANTECEDENTES PATOLOGICOS PERSONALES (1-10 + arrastre automático de expediente)
  y = drawSectionBar(
    p1,
    fonts,
    y - 4,
    'C. ANTECEDENTES PATOLOGICOS PERSONALES',
    'DATOS CLINICO-QUIRURGICOS, OBSTETRICOS, ALERGICOS RELEVANTES',
  )
  const patCategories = [
    '1. CARDIOPATIA',
    '2. HIPERTENSION',
    '3. ENF. C. VASC.',
    '4. ENDOCRINO MET.',
    '5. CANCER',
    '6. TUBERCULOSIS',
    '7. ENF. MENTAL',
    '8. ENF. INFECC.',
    '9. MAL FORMACION',
    '10. OTRO',
  ]
  // Con ficha HCU-002 estructurada se usan las casillas del médico; si no, se infieren del texto arrastrado
  const h002 = cons?.hcu002
  const antPerText = h002
    ? [h002.antecedentesPersonalesDesc, `Quirurgicos: ${profile.antecedentesQuirurgicos}`, `Alergias: ${collaborator.alergias || 'Ninguna'}`]
        .filter(Boolean)
        .join(' · ')
    : `${profile.antecedentesPersonales} · Quirurgicos: ${profile.antecedentesQuirurgicos} · Alergias: ${collaborator.alergias || 'Ninguna'}`
  const isMarked = (ids: string[] | undefined, cat: string, text: string) => {
    if (ids) return ids.includes(cat.split('.')[0].trim())
    const kw = cat.split('.')[1]?.trim().slice(0, 6) ?? ''
    return new RegExp(kw, 'i').test(text)
  }
  y = drawGridRow(
    p1,
    fonts,
    y,
    18,
    patCategories.map(cat => {
      const matched = isMarked(h002?.antecedentesPersonales, cat, antPerText)
      return {
        width: 1,
        value: `${cat.split('.')[0]}. ${matched ? '[X]' : '[ ]'}`,
        label: cat.replace(/^\d+\.\s*/, '').slice(0, 11),
        bg: matched ? C_AMBER_BG : C_SUB_BG,
        boldValue: matched,
        fontSize: 5.8,
      }
    }),
  )
  y = drawGridRow(p1, fonts, y, 42, [
    { width: 1, value: antPerText, maxLines: 4, fontSize: 6.9 },
  ])

  // D. ANTECEDENTES PATOLOGICOS FAMILIARES (1-10 + arrastre automático)
  y = drawSectionBar(p1, fonts, y - 4, 'D. ANTECEDENTES PATOLOGICOS FAMILIARES')
  const antFamText = h002 ? h002.antecedentesFamiliaresDesc || 'Sin antecedentes familiares patologicos.' : profile.antecedentesFamiliares
  y = drawGridRow(
    p1,
    fonts,
    y,
    18,
    patCategories.map(cat => {
      const matched = isMarked(h002?.antecedentesFamiliares, cat, antFamText)
      return {
        width: 1,
        value: `${cat.split('.')[0]}. ${matched ? '[X]' : '[ ]'}`,
        label: cat.replace(/^\d+\.\s*/, '').slice(0, 11),
        bg: matched ? C_AMBER_BG : C_SUB_BG,
        boldValue: matched,
        fontSize: 5.8,
      }
    }),
  )
  y = drawGridRow(p1, fonts, y, 36, [
    { width: 1, value: antFamText, maxLines: 3, fontSize: 6.9 },
  ])

  // E. ENFERMEDAD O PROBLEMA ACTUAL
  y = drawSectionBar(
    p1,
    fonts,
    y - 4,
    'E. ENFERMEDAD O PROBLEMA ACTUAL',
    'CRONOLOGIA - LOCALIZACION - CARACTERISTICAS - INTENSIDAD - FRECUENCIA',
  )
  y = drawGridRow(p1, fonts, y, 76, [
    {
      width: 1,
      value: cons?.enfermedadActual || 'Paciente acude a valoracion clinica ambulatoria. Sin hallazgos agudos reportados.',
      maxLines: 7,
      fontSize: 7.2,
    },
  ])

  // F. CONSTANTES VITALES Y ANTROPOMETRIA (13 columnas exactas del HCU-form.002/2021)
  y = drawSectionBar(p1, fonts, y - 4, 'F. CONSTANTES VITALES Y ANTROPOMETRIA')
  y = drawGridRow(p1, fonts, y, 28, [
    { width: 1.2, label: 'FECHA', value: cons?.date ?? today, fontSize: 6.0 },
    { width: 0.75, label: 'HORA', value: cons?.horaAtencion ?? nowTime, fontSize: 6.0 },
    { width: 0.75, label: 'TEMP(C)', value: sv.temperatura ? `${sv.temperatura}` : '--', fontSize: 6.2 },
    { width: 1.0, label: 'P.A. mmHg', value: sv.presionArterial || '--', boldValue: true, fontSize: 6.2 },
    { width: 0.75, label: 'PULSO', value: sv.frecuenciaCardiaca ? `${sv.frecuenciaCardiaca}` : '--', fontSize: 6.2 },
    { width: 0.7, label: 'F.R.', value: sv.frecuenciaRespiratoria ? `${sv.frecuenciaRespiratoria}` : '--', fontSize: 6.2 },
    { width: 0.75, label: 'PESO kg', value: sv.pesoKg ? `${sv.pesoKg}` : '--', fontSize: 6.2 },
    { width: 0.75, label: 'TALLA cm', value: sv.tallaCm ? `${sv.tallaCm}` : '--', fontSize: 6.2 },
    { width: 0.75, label: 'IMC', value: sv.imc ? `${sv.imc}` : '--', boldValue: true, fontSize: 6.2 },
    { width: 0.8, label: 'P. ABD', value: sv.perimetroAbdominal ? `${sv.perimetroAbdominal}` : '--', fontSize: 6.2 },
    { width: 0.9, label: 'HB g/dL', value: h002?.hemoglobinaCapilar ? `${h002.hemoglobinaCapilar}` : profile.latestHemoglobina?.slice(0, 10) || '--', fontSize: 5.8 },
    { width: 0.95, label: 'GLUC mg/dL', value: h002?.glucosaCapilar ? `${h002.glucosaCapilar}` : profile.latestGlucosa?.slice(0, 10) || '--', fontSize: 5.8 },
    { width: 0.8, label: 'SpO2 %', value: sv.saturacionO2 ? `${sv.saturacionO2}%` : '--', fontSize: 6.2 },
  ])

  // G. REVISION ACTUAL DE ORGANOS Y SISTEMAS
  y = drawSectionBar(p1, fonts, y - 4, 'G. REVISION ACTUAL DE ORGANOS Y SISTEMAS', 'MARCAR CON PATOLOGIA')
  y = drawGridRow(
    p1,
    fonts,
    y,
    18,
    (
      [
        ['1', 'SENTIDOS'], ['2', 'RESPIRATORIO'], ['3', 'CARDIOVASC.'], ['4', 'DIGESTIVO'], ['5', 'GENITAL'],
        ['6', 'URINARIO'], ['7', 'MUSC-ESQ.'], ['8', 'ENDOCRINO'], ['9', 'HEMO-LINF.'], ['10', 'NERVIOSO'],
      ] as const
    ).map(([id, label]) => {
      const on = h002?.revisionOrganos.includes(id) ?? false
      return {
        width: 1,
        label,
        value: h002 ? `${id}. ${on ? '[X]' : '[ ]'}` : `${id}.`,
        bg: on ? C_AMBER_BG : C_SUB_BG,
        boldValue: on,
        fontSize: 5.8,
      }
    }),
  )
  y = drawGridRow(p1, fonts, y, Math.max(58, y - 34), [
    {
      width: 1,
      value:
        cons?.revisionOrganosSistemas ||
        'Organos de los sentidos, respiratorio, cardiovascular, digestivo, genitourinario, musculo-esqueletico, endocrino, hemolinfatico y nervioso sin patologia aparente.',
      maxLines: 6,
      fontSize: 7.0,
    },
  ])

  drawOfficialFooterLine(
    p1,
    fonts,
    'SNS-MSP / HCU-form.002 / 2021',
    'CONSULTA EXTERNA - ANAMNESIS (1)',
  )

  /* ── PAGE 2: CONSULTA EXTERNA - EXAMEN FISICO Y PRESCRIPCIONES (2) (Bloques H - K) ── */
  const p2 = pdfDoc.addPage([PAGE_W, PAGE_H])
  let y2 = drawOfficialTopBanner(p2, fonts, {
    formTitle: 'FORMULARIO DE CONSULTA EXTERNA - EXAMEN FISICO Y PRESCRIPCIONES',
    subtitle: `${company.razonSocial} · Paciente: ${collaborator.apellidos} ${collaborator.nombres}`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'SNS-MSP / HCU-form.002 / 2021 (2)',
  })

  // H. EXAMEN FISICO (Regional 1R-15R / Sistemico 1S-10S)
  y2 = drawSectionBar(p2, fonts, y2, 'H. EXAMEN FISICO (REGIONAL 1R-15R / SISTEMICO 1S-10S)')
  // Casillas marcadas = con patología (solo en fichas HCU-002 estructuradas)
  const h002p2 = cons?.hcu002
  const regionCells = (
    items: [string, string][],
    marked: string[] | undefined,
  ) =>
    items.map(([id, label]) => {
      const on = marked?.includes(id) ?? false
      return {
        width: 1,
        label,
        value: `${id} ${marked ? (on ? '[X]' : '[ ]') : ''}`.trim(),
        bg: on ? C_AMBER_BG : C_SUB_BG,
        boldValue: on,
        fontSize: 5.6,
      }
    })
  y2 = drawGridRow(
    p2,
    fonts,
    y2,
    18,
    regionCells(
      [
        ['1R', 'PIEL'], ['2R', 'CABEZA'], ['3R', 'OJOS'], ['4R', 'OIDOS'], ['5R', 'NARIZ'], ['6R', 'BOCA'],
        ['7R', 'OROFAR.'], ['8R', 'CUELLO'], ['9R', 'AXIL-MAM'], ['10R', 'TORAX'], ['11R', 'ABDOMEN'],
        ['12R', 'COLUMNA'], ['13R', 'INGLE'], ['14R', 'MMSS'], ['15R', 'MMII'],
      ],
      h002p2?.examenRegional,
    ),
  )
  y2 = drawGridRow(
    p2,
    fonts,
    y2,
    18,
    regionCells(
      [
        ['1S', 'SENTIDOS'], ['2S', 'RESPIR.'], ['3S', 'CARDIOV.'], ['4S', 'DIGEST.'], ['5S', 'GENITAL'],
        ['6S', 'URINARIO'], ['7S', 'MUSC-ESQ'], ['8S', 'ENDOCR.'], ['9S', 'HEMO-LIN'], ['10S', 'NEUROL.'],
      ],
      h002p2?.examenSistemico,
    ),
  )
  y2 = drawGridRow(p2, fonts, y2, 96, [
    {
      width: 1,
      label: 'HALLAZGOS DEL EXAMEN FISICO REGIONAL Y SISTEMICO',
      value:
        cons?.examenFisicoResumen ||
        'Paciente consciente, orientado en tiempo, espacio y persona. Cardiopulmonar ruidos normales sin sobreañadidos. Abdomen blando, depresible, no doloroso. Extremidades simetricas sin edemas.',
      maxLines: 9,
      fontSize: 7.2,
    },
  ])

  // I. DIAGNOSTICO (6 filas oficiales CIE-10 PRE/DEF)
  y2 = drawSectionBar(p2, fonts, y2 - 5, 'I. DIAGNOSTICO', 'PRE = PRESUNTIVO · DEF = DEFINITIVO')
  y2 = drawGridRow(p2, fonts, y2, 14, [
    { width: 0.4, value: 'N.', boldValue: true, bg: C_SUB_BG, fontSize: 6.2 },
    { width: 4.5, value: 'DESCRIPCION DEL DIAGNOSTICO', boldValue: true, bg: C_SUB_BG, fontSize: 6.2 },
    { width: 0.9, value: 'CIE-10', boldValue: true, bg: C_SUB_BG, fontSize: 6.2 },
    { width: 0.5, value: 'PRE', boldValue: true, bg: C_SUB_BG, fontSize: 6.2 },
    { width: 0.5, value: 'DEF', boldValue: true, bg: C_SUB_BG, fontSize: 6.2 },
  ])
  const consDiags = cons?.diagnosticos ?? []
  for (let i = 0; i < 6; i++) {
    const d = consDiags[i]
    y2 = drawGridRow(p2, fonts, y2, 16, [
      { width: 0.4, value: `${i + 1}.`, boldValue: true, fontSize: 6.5 },
      { width: 4.5, value: d ? d.description : '', fontSize: 6.6 },
      { width: 0.9, value: d ? d.code : '', boldValue: true, valueColor: C_NAVY, fontSize: 6.5 },
      { width: 0.5, value: d && d.type === 'PRESUNTIVO' ? 'X' : '', boldValue: true, fontSize: 6.8 },
      { width: 0.5, value: d && d.type === 'DEFINITIVO' ? 'X' : '', boldValue: true, fontSize: 6.8 },
    ])
  }

  // J. PLAN DE TRATAMIENTO (Diagnostico, Terapeutico, Examenes y Educacional)
  y2 = drawSectionBar(p2, fonts, y2 - 5, 'J. PLAN DE TRATAMIENTO', 'DIAGNOSTICO, TERAPEUTICO Y EDUCACIONAL')
  const medsStr =
    cons?.medications && cons.medications.length > 0
      ? cons.medications
          .map(
            (m, idx) =>
              `${idx + 1}) ${m.medicamento} ${m.concentracion}${m.formaFarmaceutica ? ` ${m.formaFarmaceutica}` : ''}${m.cantidad ? ` #${m.cantidad}` : ''} - ${m.dosis} (${m.via}) ${m.frecuencia} x ${m.duracion}${m.indicaciones ? ` [${m.indicaciones}]` : ''}`,
          )
          .join(' | ')
      : cons?.tratamientoReceta || 'Medidas generales e hidratacion. Control segun evolucion.'

  const reqExamNames =
    cons?.requestedExamIds && cons.requestedExamIds.length > 0
      ? cons.requestedExamIds
          .map(id => db.examCatalog.find(ex => ex.id === id)?.name)
          .filter(Boolean)
          .join(', ')
      : hasLabOrder(cons?.labOrderRequest)
        ? `${countChecked(buildLabOrderGroups(cons!.labOrderRequest))} examen(es) - ver Orden de Laboratorio completa (hoja anexa).`
        : 'Ninguno solicitado en esta consulta.'

  y2 = drawGridRow(p2, fonts, y2, 74, [
    {
      width: 1,
      label: 'PLAN TERAPEUTICO / PRESCRIPCION FARMACOLOGICA',
      value: medsStr,
      maxLines: 6,
      fontSize: 7.0,
    },
  ])
  y2 = drawGridRow(p2, fonts, y2, 46, [
    {
      width: 2.2,
      label: 'EXAMENES COMPLEMENTARIOS SOLICITADOS',
      value: reqExamNames,
      maxLines: 3,
      fontSize: 6.8,
    },
    {
      width: 2.8,
      label: 'RECOMENDACIONES, REPOSO Y SIGNOS DE ALARMA',
      value: `${cons?.recomendaciones || 'Control ambulatorio.'}${cons?.diasReposo ? ` · Reposo: ${cons.diasReposo} dia(s).` : ''}${cons?.signosAlarma ? ` · Alarma: ${cons.signosAlarma}` : ''}`,
      maxLines: 3,
      fontSize: 6.8,
    },
  ])

  // K. DATOS DEL PROFESIONAL RESPONSABLE + FIRMAS
  const sigBoxY = Math.max(40, Math.min(y2 - 92, 138))
  const sigRect = await drawOfficialSignatureBlocks(pdfDoc, p2, fonts, sigBoxY, {
    leftHeader: 'K. DATOS DEL PROFESIONAL RESPONSABLE (FIRMA ELECTRONICA .P12)',
    rightHeader: 'FIRMA DEL PACIENTE / RECEPCION DE INDICACIONES',
    medicoNombre: cons?.medicoNombre ?? medico.name,
    medicoEspecialidad: cons?.especialidad ?? medico.specialty ?? 'Medicina General / Ocupacional',
    medicoMsp: cons?.medicoMsp ?? medico.mspRegistration ?? 'MSP-1024-88914',
    collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
    collaboratorCedula: collaborator.cedula,
    verificationCode: folio,
    signedAtIso,
    creds,
    doctorManualSignatureDataUrl,
    collaboratorManualSignatureDataUrl,
    reason: `Consulta Externa HCU-002 (${folio})`,
  })

  drawOfficialFooterLine(
    p2,
    fonts,
    'SNS-MSP / HCU-form.002 / 2021',
    'CONSULTA EXTERNA - EXAMEN FISICO Y PRESCRIPCIONES (2)',
  )

  // HOJAS ANEXAS: Orden de laboratorio y Plan de terapia física COMPLETOS (todas las opciones, X en lo solicitado)
  if (cons && hasLabOrder(cons.labOrderRequest)) {
    const req = cons.labOrderRequest!
    for (const face of ['ANVERSO', 'REVERSO'] as const) {
      drawClinicalOrderAnnexPages(pdfDoc, fonts, {
        groups: buildLabOrderGroups(req, face),
        columns: 4,
        formTitle: 'ORDEN DE EXAMENES DE LABORATORIO CLINICO',
        subtitle: `${BRAND_NAME} · Hoja ${face === 'ANVERSO' ? 'anverso' : 'reverso'} · Marcar con X los examenes solicitados`,
        badge: `ORDEN LAB · ${face}`,
        folio: req.folio ?? folio,
        collaborator,
        company,
        date: cons.date,
        medicoNombre: cons.medicoNombre,
        medicoMsp: cons.medicoMsp,
        infoCells: [
          { width: 1.2, label: 'SERVICIO', value: req.servicio.replace(/_/g, ' ') },
          { width: 0.9, label: 'PRIORIDAD', value: req.prioridad, boldValue: req.prioridad === 'URGENTE' },
          { width: 1.1, label: 'ANTICOAGULANTES', value: (req.recibeAnticoagulantes ?? 'NO_APLICA').replace(/_/g, ' ') },
          { width: 2.2, label: 'MEDICAMENTOS ADMINISTRADOS', value: req.medicamentosAdministrados || 'Ninguno' },
        ],
        bottomNote:
          face === 'REVERSO' && req.otrosExamenes?.trim()
            ? `OTROS EXAMENES: ${req.otrosExamenes}`
            : undefined,
        footerRight: `ORDEN DE LABORATORIO - ${face} (${countChecked(buildLabOrderGroups(req))} solicitados)`,
      })
    }
  }
  if (cons && hasPhysioPlan(cons.physioPlan)) {
    const plan = cons.physioPlan!
    drawClinicalOrderAnnexPages(pdfDoc, fonts, {
      groups: buildPhysioPlanGroups(plan),
      columns: 3,
      size: 6.4,
      formTitle: 'PLAN DE TRATAMIENTO DE TERAPIA FISICA Y REHABILITACION',
      subtitle: `${BRAND_NAME} · Marcar con X las modalidades indicadas`,
      badge: 'PLAN TERAPIA FISICA',
      folio: plan.folio ?? folio,
      collaborator,
      company,
      date: cons.date,
      medicoNombre: cons.medicoNombre,
      medicoMsp: cons.medicoMsp,
      infoCells: [
        { width: 1, label: 'N. DE TERAPIAS', value: `${plan.numTerapias}`, boldValue: true },
        {
          width: 3.5,
          label: 'DIAGNOSTICO',
          value: cons.diagnosticos.map(d => `${d.code} ${d.description}`).join('; ') || cons.motivoConsulta,
        },
      ],
      bottomNote: plan.observaciones?.trim() ? `OBSERVACIONES: ${plan.observaciones}` : undefined,
      footerRight: `PLAN DE TERAPIA FISICA (${countChecked(buildPhysioPlanGroups(plan))} indicados)`,
    })
  }

  const { bytes, signed } = await finalizePdf(
    pdfDoc,
    p2,
    sigRect,
    creds,
    signedAtIso,
    'Formulario Consulta Externa SNS-MSP/HCU-form.002/2021',
  )
  return {
    bytes,
    fileName: `HCU-002_ConsultaExterna_${collaborator.cedula}_${folio}${signed ? '_firmado' : ''}.pdf`,
    signed,
  }
}

/** Hojas anexas (orden de laboratorio / plan de terapia) con el formulario completo. */
function drawClinicalOrderAnnexPages(
  pdfDoc: PDFDocument,
  fonts: PdfFonts,
  o: {
    groups: FullChecklistGroup[]
    columns: number
    size?: number
    formTitle: string
    subtitle: string
    badge: string
    folio: string
    collaborator: Collaborator
    company: Company
    date: string
    medicoNombre: string
    medicoMsp: string
    infoCells: GridCellDef[]
    bottomNote?: string
    footerRight: string
  },
) {
  const pages: PDFPage[] = []
  const reservedBottom = 30 + 34 // pie + franja de solicitante
  const bottomY = reservedBottom + (o.bottomNote ? 22 : 0)
  // Banner (65) + 2 filas de datos (40) + margen (5) por página
  const available = PAGE_H - 65 - 40 - 5 - bottomY
  let size = o.size ?? 5.4
  while (size > 4.6 && countChecklistFlowPages(o.groups, o.columns, size, available) > 1) size -= 0.1
  drawChecklistFlow(o.groups, {
    fonts,
    columns: o.columns,
    size,
    bottomY,
    newPage: () => {
      const page = pdfDoc.addPage([PAGE_W, PAGE_H])
      pages.push(page)
      let y = drawOfficialTopBanner(page, fonts, {
        formTitle: o.formTitle,
        subtitle: o.subtitle,
        hcNumber: o.collaborator.cedula,
        folio: o.folio,
        pageBadge: o.badge,
      })
      y = drawGridRow(page, fonts, y, 20, [
        { width: 2.4, label: 'PACIENTE', value: `${o.collaborator.apellidos} ${o.collaborator.nombres}`, boldValue: true },
        { width: 1.1, label: 'CEDULA / HC', value: o.collaborator.cedula },
        { width: 0.6, label: 'EDAD', value: `${calculateAge(o.collaborator.fechaNacimiento)} a` },
        { width: 0.5, label: 'SEXO', value: o.collaborator.sexo },
        { width: 2.0, label: 'EMPRESA', value: o.company.razonSocial },
        { width: 0.9, label: 'FECHA', value: o.date },
      ])
      y = drawGridRow(page, fonts, y, 20, o.infoCells)
      return { page, yTop: y - 5 }
    },
  })
  pages.forEach((page, i) => {
    const isLast = i === pages.length - 1
    if (isLast && o.bottomNote) {
      drawGridRow(page, fonts, reservedBottom + 22, 20, [{ width: 1, value: o.bottomNote, maxLines: 2, fontSize: 6.4 }])
    }
    drawGridRow(page, fonts, reservedBottom, 30, [
      { width: 3, label: 'PROFESIONAL SOLICITANTE', value: `${o.medicoNombre} · Reg. MSP ${o.medicoMsp}`, boldValue: true },
      { width: 2.2, label: 'FIRMA Y SELLO', value: 'Firmado electronicamente en el formulario HCU-002 (hoja 2).', fontSize: 6 },
    ])
    drawOfficialFooterLine(page, fonts, 'CENTRO MEDICO CERO · ANEXO HCU-002', `${o.footerRight}${pages.length > 1 ? ` - ${i + 1}/${pages.length}` : ''}`)
  })
}

/* ═══════════════════════════════════════════════════════════════════════════
   FORMAT 4: REGISTRO DE INMUNIZACIONES (SNS-MSP / HCU-form.083) — 1 PAGE A4
   Consolida automáticamente TODAS las dosis aplicadas al colaborador.
   ═══════════════════════════════════════════════════════════════════════════ */

export async function generateOfficialHcu083Pdf(params: {
  collaborator: Collaborator
  company: Company
  db: AppDatabase
  focusVaccination?: VaccinationRecord
  medico: Pick<UserAccount, 'name' | 'specialty' | 'mspRegistration'>
  creds?: UnlockedP12Credentials
  doctorManualSignatureDataUrl?: string
  collaboratorManualSignatureDataUrl?: string
  signedAtIso: string
}): Promise<{ bytes: Uint8Array; fileName: string; signed: boolean }> {
  const { collaborator, company, db, focusVaccination, medico, creds, doctorManualSignatureDataUrl, signedAtIso } = params
  const allVaccines = [...(db.vaccinations ?? [])]
    .filter(v => v.collaboratorId === collaborator.id)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (focusVaccination && !allVaccines.some(v => v.id === focusVaccination.id)) {
    allVaccines.push(focusVaccination)
  }

  const today = new Date().toISOString().slice(0, 10)
  const folio = focusVaccination?.folio ?? `HCU083-${collaborator.cedula}`
  const latestVac = focusVaccination ?? allVaccines[allVaccines.length - 1]
  const collaboratorManualSignatureDataUrl =
    params.collaboratorManualSignatureDataUrl ??
    (latestVac?.signedScan?.signatureSource === 'MANUAL_PAD'
      ? latestVac.signedScan.dataUrl
      : undefined)

  const pdfDoc = await PDFDocument.create()
  const fonts = await embedFonts(pdfDoc)
  const page = pdfDoc.addPage([PAGE_W, PAGE_H])

  let y = drawOfficialTopBanner(page, fonts, {
    formTitle: 'REGISTRO DE INMUNIZACIONES / VACUNACION OCUPACIONAL',
    subtitle: `${BRAND_NAME} · Programa Ampliado de Inmunizaciones (PAI Adultos MSP) · Registro Acumulado`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'SNS-MSP / HCU-form.083',
  })

  // A. DATOS DEL ESTABLECIMIENTO - EMPRESA Y USUARIO
  y = drawBlockAInstitutionUser(page, fonts, y, collaborator, company, {
    fecha: latestVac?.date ?? today,
    hojaLabel: `${allVaccines.length} DOSIS REGISTRADA(S)`,
  })

  // B. INMUNIZACIONES (tabla oficial HCU-083: filas fijas + vacunas por tipo de empresa y riesgo)
  y = drawSectionBar(page, fonts, y - 5, 'B. INMUNIZACIONES', 'Dosis registradas del colaborador')
  const W083 = [1.5, 0.6, 0.8, 0.8, 0.6, 1.5, 1.4, 1.4]
  y = drawGridRow(
    page,
    fonts,
    y,
    18,
    ['VACUNAS', 'DOSIS', 'FECHA', 'LOTE', 'ESQUEMA COMPLETO (X)', 'RESPONSABLE DE LA VACUNACION', 'ESTABLECIMIENTO DONDE SE COLOCO', 'OBSERVACIONES'].map(
      (value, i) => ({ width: W083[i], value, boldValue: true, bg: C_SUB_BG, fontSize: 5.2, maxLines: 2 }),
    ),
  )
  const grid083 = buildHcu083Grid(allVaccines)
  const ROW083 = 11.5
  const drawVaccineGroup = (nombre: string, rows: Hcu083Row[]) => {
    rows.forEach((row, i) => {
      const v = row.record
      const bg = v && focusVaccination?.id === v.id ? C_GREEN_BG : C_WHITE
      y = drawGridRow(page, fonts, y, ROW083, [
        { width: W083[0], value: i === 0 ? nombre : '', boldValue: true, fontSize: 5.8, bg: C_WHITE },
        { width: W083[1], value: row.single ? 'UNICA' : `${row.dosis}°`, fontSize: 5.8, bg },
        { width: W083[2], value: v?.date ?? '', fontSize: 5.8, bg },
        { width: W083[3], value: v?.lote ?? '', fontSize: 5.6, bg },
        { width: W083[4], value: v?.esquemaCompleto ? 'X' : '', boldValue: true, fontSize: 6.2, bg },
        { width: W083[5], value: v ? v.responsableVacunacion ?? v.medicoNombre : '', fontSize: 5.2, bg },
        { width: W083[6], value: v ? v.establecimientoVacunacion ?? BRAND_NAME : '', fontSize: 5.2, bg },
        { width: W083[7], value: v?.observaciones ?? '', fontSize: 5.2, bg },
      ])
    })
  }
  for (const f of grid083.fijas) drawVaccineGroup(f.vaccine.nombre.toUpperCase(), f.rows)
  y = drawGridRow(page, fonts, y, 12, [
    { width: 1, value: 'INMUNIZACIONES DE ACUERDO AL TIPO DE EMPRESA Y RIESGO', boldValue: true, bg: C_SUB_BG, fontSize: 5.8 },
  ])
  if (grid083.riesgo.length === 0) {
    y = drawGridRow(page, fonts, y, ROW083, [
      { width: 1, value: 'Sin vacunas adicionales registradas por riesgo laboral.', valueColor: C_MUTED, fontSize: 5.8 },
    ])
  } else {
    // Solo las dosis registradas (y al menos una fila) para que entre en una hoja
    for (const r of grid083.riesgo.slice(0, 4)) {
      drawVaccineGroup(r.nombre.toUpperCase(), r.rows.filter((row, j) => row.record || j === 0))
    }
  }

  // Last vaccination vitals & ESAVI note
  if (latestVac) {
    const sv = latestVac.signosVitales
    y = drawSectionBar(page, fonts, y - 5, 'C. SIGNOS VITALES PREVIOS Y VIGILANCIA POST-VACUNACION (ESAVI) - ULTIMA APLICACION')
    y = drawGridRow(page, fonts, y, 26, [
      {
        width: 2.5,
        label: 'SIGNOS VITALES REGISTRADOS',
        value: `TA: ${sv.presionArterial} · FC: ${sv.frecuenciaCardiaca} lpm · FR: ${sv.frecuenciaRespiratoria} rpm · Temp: ${sv.temperatura} C · SatO2: ${sv.saturacionO2}%`,
      },
      {
        width: 2.5,
        label: 'REACCION ADVERSA (ESAVI) / OBSERVACIONES',
        value: `${latestVac.reaccionAdversa || 'Ninguna reaccion adversa inmediata.'} · ${latestVac.observaciones || ''}`,
      },
    ])
  }

  // Official MSP yellow fever / PAI note
  y = drawGridRow(page, fonts, y - 5, 24, [
    {
      width: 1,
      bg: C_SUB_BG,
      value:
        'NOTA: La vacuna contra la Fiebre Amarilla es obligatoria para quien viva o se desplace a la Region Amazonica, hasta los 59 anos de edad. Conserve este registro como respaldo de su esquema ocupacional de inmunizacion.',
      fontSize: 6.2,
      valueColor: C_MUTED,
      maxLines: 2,
    },
  ])

  const sigBoxY = Math.max(42, Math.min(y - 94, 140))
  const sigRect = await drawOfficialSignatureBlocks(pdfDoc, page, fonts, sigBoxY, {
    leftHeader: 'RESPONSABLE DE LA VACUNACION / MEDICO OCUPACIONAL (.P12)',
    rightHeader: 'FIRMA O HUELLA DEL TRABAJADOR',
    medicoNombre: latestVac?.medicoNombre ?? medico.name,
    medicoEspecialidad: medico.specialty ?? 'Medicina del Trabajo · PAI Ocupacional',
    medicoMsp: latestVac?.medicoMsp ?? medico.mspRegistration ?? 'MSP-1024-88914',
    collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
    collaboratorCedula: collaborator.cedula,
    verificationCode: folio,
    signedAtIso,
    creds,
    doctorManualSignatureDataUrl,
    collaboratorManualSignatureDataUrl,
    reason: `Registro de Vacunacion Ocupacional HCU-083 (${folio})`,
  })

  drawOfficialFooterLine(
    page,
    fonts,
    'SNS-MSP / HCU-form.083',
    'REGISTRO NOMINAL DE INMUNIZACIONES OCUPACIONALES (PAI)',
  )

  const { bytes, signed } = await finalizePdf(
    pdfDoc,
    page,
    sigRect,
    creds,
    signedAtIso,
    'Registro de Vacunacion Ocupacional SNS-MSP/HCU-form.083',
  )
  return {
    bytes,
    fileName: `HCU-083_Vacunacion_${collaborator.cedula}_${folio}${signed ? '_firmado' : ''}.pdf`,
    signed,
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   FORMAT 5: AUTORIZACION DE USO DE DATOS Y EVALUACION MEDICA (AM 00025-2025)
   2 páginas A4 fieles a 04_Autorizacion_Uso_Datos_y_Evaluacion_Medica_FEMO_MSP.pdf
   con Cláusulas 1–7 y datos del colaborador/empresa arrastrados automáticamente.
   ═══════════════════════════════════════════════════════════════════════════ */

function formatSpanishLongDate(isoDate: string): { day: string; month: string; year: string } {
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ]
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00`)
  if (Number.isNaN(d.getTime())) return { day: '01', month: 'enero', year: '2026' }
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: months[d.getMonth()] ?? 'enero',
    year: String(d.getFullYear()),
  }
}

function drawParagraphBlock(
  page: PDFPage,
  fonts: PdfFonts,
  yTop: number,
  title: string | null,
  paragraphs: string[],
  fontSize = 8.4,
): number {
  let y = yTop
  if (title) {
    page.drawText(safe(title), {
      x: M_X + 6,
      y: y - 10,
      size: 8.6,
      font: fonts.bold,
      color: C_NAVY,
    })
    y -= 16
  }
  for (const para of paragraphs) {
    const lines = wrapLines(para, fonts.regular, fontSize, CONTENT_W - 12, 16)
    for (const ln of lines) {
      page.drawText(ln, {
        x: M_X + 6,
        y: y - fontSize,
        size: fontSize,
        font: fonts.regular,
        color: C_DARK,
      })
      y -= fontSize + 3.2
    }
    y -= 5
  }
  return y
}

export async function generateOfficialLopdpAuthPdf(params: {
  collaborator: Collaborator
  company: Company
  medico: Pick<UserAccount, 'name' | 'specialty' | 'mspRegistration'>
  creds?: UnlockedP12Credentials
  doctorManualSignatureDataUrl?: string
  collaboratorManualSignatureDataUrl?: string
  signedAtIso: string
}): Promise<{ bytes: Uint8Array; fileName: string; signed: boolean }> {
  const { collaborator, company, medico, creds, doctorManualSignatureDataUrl, signedAtIso } = params
  const collaboratorManualSignatureDataUrl =
    params.collaboratorManualSignatureDataUrl ??
    (collaborator.consentScan?.signatureSource === 'MANUAL_PAD'
      ? collaborator.consentScan.dataUrl
      : undefined)
  const today = new Date().toISOString().slice(0, 10)
  const dt = formatSpanishLongDate(today)
  const folio = `AUTH-LOPDP-${collaborator.cedula}`
  const fullName = `${collaborator.nombres} ${collaborator.apellidos}`

  const pdfDoc = await PDFDocument.create()
  const fonts = await embedFonts(pdfDoc)

  /* ── PAGE 1: CLAUSULA PRIMERA Y SEGUNDA ── */
  const p1 = pdfDoc.addPage([PAGE_W, PAGE_H])
  let y = drawOfficialTopBanner(p1, fonts, {
    formTitle: 'AUTORIZACION DEL TRATAMIENTO DE LA INFORMACION EN SALUD OCUPACIONAL',
    subtitle: 'Y DE LA PRACTICA MEDICA ASISTENCIAL OCUPACIONAL · Acuerdo Ministerial MSP 00025-2025',
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'AM 00025-2025 · LOPDP (1/2)',
  })

  y -= 6
  y = drawParagraphBlock(p1, fonts, y, 'CLAUSULA PRIMERA. - FINALIDAD:', [
    'En cumplimiento de lo dispuesto en la Ley Organica de Proteccion de Datos Personales, el titular de los datos personales otorga su consentimiento libre, especifico, informado e inequivoco para el tratamiento de su informacion con la finalidad de dar cumplimiento a las normativas aplicables en materia de salud ocupacional y al proceso de vigilancia de salud del trabajador, siempre que su uso sea unicamente en el ambito ocupacional para prevencion y garantia de ambientes saludables del trabajo.',
    'El tratamiento de los datos personales se realizara exclusivamente en el ambito ocupacional, con el objeto de prevenir riesgos laborales y garantizar condiciones laborales seguras y saludables, con el proposito de verificar la aptitud del trabajador para desempeñar sus funciones. Dicho tratamiento se regira por los principios de licitud, transparencia, proporcionalidad y seguridad, asegurando en todo momento la confidencialidad e integridad de la informacion conforme a la normativa legal vigente.',
    'El titular de los datos podra ejercer, en cualquier momento, su derecho de acceso, rectificacion, cancelacion, eliminacion, oposicion, portabilidad y suspension del tratamiento, conforme a los procedimientos establecidos en la Ley.',
  ])

  y = drawParagraphBlock(p1, fonts, y - 4, 'CLAUSULA SEGUNDA. - BASE LEGAL:', [
    'Constitucion de la Republica del Ecuador: El articulo 20 establece que el Estado garantizara la clausula de conciencia a toda persona, y el secreto profesional. El articulo 66 numeral 19 reconoce el derecho a la proteccion de datos de caracter personal; la recoleccion, archivo, procesamiento, distribucion o difusion requeriran la autorizacion del titular o el mandato de la ley. El articulo 362 ordena que los servicios de salud garantizaran el consentimiento informado, el acceso a la informacion y la confidencialidad de la informacion de los pacientes.',
    'Ley Organica de Salud: Articulo 7 manda que toda persona tiene derecho: f) Tener una historia clinica unica redactada en terminos precisos, comprensibles y completos; asi como la confidencialidad respecto de la informacion en ella contenida; h) Ejercer la autonomia de su voluntad a traves del consentimiento por escrito y tomar decisiones respecto a su estado de salud y procedimientos de diagnostico y tratamiento.',
    'Ley Organica de Proteccion de Datos Personales (LOPDP): Art. 7.- Tratamiento legitimo de datos personales: El tratamiento sera legitimo y licito por consentimiento del titular para el tratamiento de sus datos personales, para una o varias finalidades especificas. Art. 8.- Consentimiento: Se podra tratar y comunicar datos personales cuando se cuente con la manifestacion de la voluntad del titular para hacerlo, de forma libre, especifica, informada e inequivoca.',
  ])

  drawOfficialFooterLine(
    p1,
    fonts,
    'MSP ECUADOR · AM 00025-2025 (LOPDP)',
    'AUTORIZACION DE USO DE DATOS Y EVALUACION MEDICA - HOJA 1 DE 2',
  )

  /* ── PAGE 2: CLAUSULAS TERCERA A SEPTIMA (CON DATOS ARRASTRADOS) + FIRMAS ── */
  const p2 = pdfDoc.addPage([PAGE_W, PAGE_H])
  let y2 = drawOfficialTopBanner(p2, fonts, {
    formTitle: 'AUTORIZACION DEL TRATAMIENTO DE LA INFORMACION EN SALUD OCUPACIONAL',
    subtitle: `Titular: ${fullName} · CI: ${collaborator.cedula} · Empresa: ${company.razonSocial}`,
    hcNumber: collaborator.cedula,
    folio,
    pageBadge: 'AM 00025-2025 · LOPDP (2/2)',
  })

  y2 -= 6
  y2 = drawParagraphBlock(p2, fonts, y2, 'CLAUSULA TERCERA. - DATOS TRATADOS:', [
    'El suscrito declara haber sido debidamente informado y acepta la aplicacion del Formulario de Evaluaciones Medicas Ocupacionales (FEMO), asi como el tratamiento de sus datos personales recolectados en dicho contexto, cuya finalidad principal es la proteccion de su salud, bienestar y la de la poblacion trabajadora, en el marco del cumplimiento de las obligaciones legales en materia de salud ocupacional.',
  ])

  y2 = drawParagraphBlock(p2, fonts, y2 - 2, 'CLAUSULA CUARTA. - RESPONSABILIDAD:', [
    'El titular de los datos reconoce y acepta que es de su exclusiva responsabilidad informar de forma oportuna y veraz cualquier sintoma, condicion medica o cambio relevante en su estado de salud que pueda tener implicaciones en el ambito laboral, con el fin de permitir una adecuada vigilancia de la salud ocupacional y la implementacion de medidas preventivas necesarias.',
  ])

  // Highlighted auto-filled Clause 5!
  y2 = drawParagraphBlock(p2, fonts, y2 - 2, 'CLAUSULA QUINTA. - AUTORIZACION DEL TITULAR:', [
    `Yo, ${fullName.toUpperCase()}, portador(a) de la cedula de ciudadania No. ${collaborator.cedula}, colaborador(a) en el cargo de ${collaborator.puestoTrabajo} (${collaborator.area}), otorgo mi consentimiento libre, previo, informado, especifico e inequivoco a la Empresa/Institucion ${company.razonSocial.toUpperCase()} (RUC ${company.ruc}) y al profesional medico correspondiente (${medico.name} · Reg. ${medico.mspRegistration ?? 'MSP'}), para la realizacion del examen clinico ocupacional, de conformidad con los signos o sintomas identificados.`,
    'Asimismo, autorizo el tratamiento de mis datos personales con caracter estadistico y/o numerico, relacionados con la Medicina Ocupacional, que incluyen mis antecedentes medicos, resultados de evaluaciones clinicas y cualquier otra informacion necesaria para cumplir con los objetivos de la vigilancia de la salud laboral y la garantia de un entorno de trabajo seguro y saludable.',
    'Declaro haber sido debidamente informado(a) de que los datos personales y medicos obtenidos a traves del Formulario de Evaluaciones Medicas Ocupacionales seran tratados conforme a los principios de confidencialidad, seguridad, minimizacion y necesidad, garantizando en todo momento el resguardo de mi privacidad y el anonimato en los reportes generados.',
  ])

  y2 = drawParagraphBlock(p2, fonts, y2 - 2, 'CLAUSULA SEXTA. - PLAZO:', [
    `La presente autorizacion tendra vigencia durante el ejercicio de mis actividades en la empresa ${company.razonSocial.toUpperCase()}.`,
  ])

  y2 = drawParagraphBlock(p2, fonts, y2 - 2, 'CLAUSULA SEPTIMA. - ACEPTACION DE LAS PARTES:', [
    'El incumplimiento de las disposiciones establecidas en el presente documento dara lugar a la adopcion de las medidas correspondientes en los ambitos administrativo y penal, conforme a la normativa vigente.',
    `En la ciudad de ${company.ciudad || 'Guayaquil'}, a los ${dt.day} dias del mes de ${dt.month} de ${dt.year}.`,
  ])

  const sigBoxY = Math.max(40, Math.min(y2 - 88, 125))
  const sigRect = await drawOfficialSignatureBlocks(pdfDoc, p2, fonts, sigBoxY, {
    leftHeader: 'PROFESIONAL MEDICO RESPONSABLE (FIRMA ELECTRONICA .P12)',
    rightHeader: 'FIRMA O HUELLA DEL TRABAJADOR (TITULAR DE DATOS)',
    medicoNombre: medico.name,
    medicoEspecialidad: medico.specialty ?? 'Medicina del Trabajo y Salud Ocupacional',
    medicoMsp: medico.mspRegistration ?? 'MSP-1024-88914',
    collaboratorFullName: fullName,
    collaboratorCedula: collaborator.cedula,
    verificationCode: folio,
    signedAtIso,
    creds,
    doctorManualSignatureDataUrl,
    collaboratorManualSignatureDataUrl,
    reason: `Autorizacion Uso de Datos LOPDP AM 00025-2025 (${collaborator.cedula})`,
  })

  drawOfficialFooterLine(
    p2,
    fonts,
    'MSP ECUADOR · AM 00025-2025 (LOPDP)',
    'AUTORIZACION DE USO DE DATOS Y EVALUACION MEDICA - HOJA 2 DE 2',
  )

  const { bytes, signed } = await finalizePdf(
    pdfDoc,
    p2,
    sigRect,
    creds,
    signedAtIso,
    'Autorizacion Tratamiento de Informacion en Salud Ocupacional AM 00025-2025',
  )
  return {
    bytes,
    fileName: `Autorizacion_LOPDP_${collaborator.cedula}${signed ? '_firmado' : ''}.pdf`,
    signed,
  }
}
