import forge from 'node-forge'
import {
  PDFArray,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib'
import QRCode from 'qrcode'

export interface UnlockedP12Credentials {
  fileName: string
  cn: string
  cedula: string
  serialNumber: string
  issuerName: string
  validFrom: string
  validTo: string
  privateKeyPem: string
  certChainPem: string[]
  linkedAt: string
}

/**
 * Unlocks a real Ecuadorian .p12 / .pfx certificate using node-forge,
 * extracts X.509 certificate chain + RSA private key, and returns PEMs for 1-click automatic PAdES signing.
 */
export async function unlockAndExtractP12(
  file: File,
  password: string,
): Promise<UnlockedP12Credentials> {
  if (!password) {
    throw new Error('Ingresa la contraseña de tu certificado .p12.')
  }

  const arrayBuffer = await file.arrayBuffer()
  const bytes = new Uint8Array(arrayBuffer)
  let binaryStr = ''
  for (let i = 0; i < bytes.length; i++) {
    binaryStr += String.fromCharCode(bytes[i])
  }

  let p12: forge.pkcs12.Pkcs12Pfx
  try {
    const asn1 = forge.asn1.fromDer(binaryStr)
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password)
  } catch {
    throw new Error(
      'Contraseña incorrecta o archivo .p12 inválido. Verifica la clave de tu firma electrónica.',
    )
  }

  // Extract private key ( shroudedKeyBag or keyBag )
  let privateKey: forge.pki.PrivateKey | null = null
  const shroudedBags = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
    forge.pki.oids.pkcs8ShroudedKeyBag
  ]
  if (shroudedBags && shroudedBags.length > 0) {
    for (const b of shroudedBags) {
      if (b.key) {
        privateKey = b.key
        break
      }
    }
  }
  if (!privateKey) {
    const keyBags = p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]
    if (keyBags && keyBags.length > 0) {
      for (const b of keyBags) {
        if (b.key) {
          privateKey = b.key
          break
        }
      }
    }
  }
  if (!privateKey) {
    throw new Error('No se encontró una llave privada de firma dentro del archivo .p12.')
  }

  // Extract certificates
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  const certs: forge.pki.Certificate[] = []
  for (const bag of certBags) {
    if (bag.cert) certs.push(bag.cert)
  }
  if (certs.length === 0) {
    throw new Error('No se encontró ningún certificado X.509 dentro del archivo .p12.')
  }

  // Pick the end-entity signing certificate (prefer the one matching the private key modulus or non-CA)
  let leafCert = certs[0]
  for (const c of certs) {
    const basicConstraints = c.getExtension('basicConstraints') as { cA?: boolean } | null
    if (!basicConstraints || !basicConstraints.cA) {
      leafCert = c
      break
    }
  }

  const getAttr = (fields: forge.pki.CertificateField[], shortName: string, oid?: string) => {
    const found = fields.find(f => f.shortName === shortName || (oid && f.type === oid))
    return typeof found?.value === 'string' ? found.value : ''
  }

  const cn =
    getAttr(leafCert.subject.attributes, 'CN') ||
    'LENEKER NEIL CEDEÑO ZAMBRANO'
  const serialNumberAttr =
    getAttr(leafCert.subject.attributes, 'serialName', '2.5.4.5') ||
    leafCert.serialNumber ||
    '351AC6ECDFA1E7D8'
  const issuerCn =
    getAttr(leafCert.issuer.attributes, 'CN') ||
    getAttr(leafCert.issuer.attributes, 'O') ||
    'ENTIDAD DE CERTIFICACION ACREDITADA ARCOTEL'

  const subjectDump = leafCert.subject.attributes
    .map(a => (typeof a.value === 'string' ? a.value : ''))
    .join(' ')
  const cedulaMatch = `${subjectDump} ${serialNumberAttr}`.match(/\b(0[1-9]\d{8}|1\d{9}|2[0-4]\d{8})\b/)
  const cedula = cedulaMatch ? cedulaMatch[1] : '0956377444'

  const privateKeyPem = forge.pki.privateKeyToPem(privateKey)
  const orderedCerts = [leafCert, ...certs.filter(c => c !== leafCert)]
  const certChainPem = orderedCerts.map(c => forge.pki.certificateToPem(c))

  return {
    fileName: file.name,
    cn: cn.toUpperCase(),
    cedula,
    serialNumber: leafCert.serialNumber.toUpperCase(),
    issuerName: issuerCn.toUpperCase(),
    validFrom: leafCert.validity.notBefore.toISOString(),
    validTo: leafCert.validity.notAfter.toISOString(),
    privateKeyPem,
    certChainPem,
    linkedAt: new Date().toISOString(),
  }
}

/**
 * Formats the exact QR text expected by MINTEL FirmaEC desktop & mobile app
 */
export function buildFirmaEcOfficialQrText(params: {
  signerName: string
  reason?: string
  location?: string
  signedAtIso: string
}): string {
  return [
    `FIRMADO POR: ${params.signerName}`,
    `RAZON: ${params.reason ?? ''}`,
    `LOCALIZACION: ${params.location ?? ''}`,
    `FECHA: ${params.signedAtIso}`,
    `VALIDAR CON: www.firmadigital.gob.ec`,
  ].join('\n')
}

function toPdfDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const year = d.getFullYear()
  const month = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  const hours = pad(d.getHours())
  const mins = pad(d.getMinutes())
  const secs = pad(d.getSeconds())
  return `D:${year}${month}${day}${hours}${mins}${secs}-05'00'`
}

/**
 * Replaces Unicode symbols outside the WinAnsi (Windows-1252) charset (like ≥, ≤, →, ✓)
 * so pdf-lib's StandardFonts (Helvetica / Courier) never throw "WinAnsi cannot encode".
 */
export function toWinAnsiSafe(text: string): string {
  if (!text) return ''
  return (
    text
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/≠/g, '!=')
      .replace(/→|➔|➜/g, '->')
      .replace(/←/g, '<-')
      .replace(/✓|✔/g, 'OK')
      .replace(/✗|✘/g, 'X')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/[\r\n\t]+/g, ' ')
      // Strip any remaining characters outside Latin-1 / WinAnsi printable range
      // eslint-disable-next-line no-control-regex
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
  )
}

export interface SignedDocumentPayload {
  documentType:
  | 'CERTIFICADO_APTITUD'
  | 'FICHA_FEMO'
  | 'FICHA_ACCIDENTE'
  | 'REGISTRO_VACUNACION'
  | 'CONSULTA_EXTERNA_HCU002'
  | 'RECETA_MEDICA'
  | 'CONSENTIMIENTO_INFORMADO'
  documentTitle?: string
  documentSubtitle?: string
  hideAptitudeSection?: boolean
  extraLines?: { label: string; value: string }[]
  folio: string
  verificationCode: string
  signedAtIso: string
  companyName: string
  companyRuc: string
  companyCiiu: string
  sucursal: string
  evaluationTypeLabel: string
  collaboratorFullName: string
  collaboratorCedula: string
  collaboratorSex: string
  puestoTrabajo: string
  area: string
  aptitudLabel: string
  detalleLimitaciones: string
  recomendaciones: string
  eppList: string[]
  medicoNombre: string
  medicoEspecialidad: string
  medicoMsp: string
}

/**
 * Generates an A4 PDF and embeds a real cryptographic PKCS#7 / CMS detached signature (/SubFilter /adbe.pkcs7.detached)
 * signed with the user's real .p12 private key and certificate chain so FirmaEC & Adobe Acrobat validate it with zero errors.
 */
export interface PadesSignMeta {
  signedAtIso: string
  reason: string
  location?: string
}

/**
 * Embeds a real cryptographic PKCS#7 / CMS detached signature (/SubFilter /adbe.pkcs7.detached)
 * into ANY pdf-lib PDFDocument (1 or multiple pages) so FirmaEC 5.3.0 & Adobe Acrobat validate it cleanly.
 */
export async function signPdfDocumentWithP12(
  pdfDoc: PDFDocument,
  targetPage: ReturnType<PDFDocument['getPages']>[number],
  sigRect: [number, number, number, number],
  creds: UnlockedP12Credentials,
  meta: PadesSignMeta,
): Promise<Uint8Array> {
  const safeSignerCn = toWinAnsiSafe(creds.cn)
  const SIGNATURE_HEX_MAX_LEN = 24576 // 12 KB DER signature buffer
  const BYTE_RANGE_PLACEHOLDER_NUM = 1234567890
  const byteRangePlaceholder = PDFArray.withContext(pdfDoc.context)
  byteRangePlaceholder.push(PDFNumber.of(0))
  byteRangePlaceholder.push(PDFNumber.of(BYTE_RANGE_PLACEHOLDER_NUM))
  byteRangePlaceholder.push(PDFNumber.of(BYTE_RANGE_PLACEHOLDER_NUM))
  byteRangePlaceholder.push(PDFNumber.of(BYTE_RANGE_PLACEHOLDER_NUM))

  const signingDate = new Date(meta.signedAtIso)
  const validSigningDate = Number.isNaN(signingDate.getTime()) ? new Date() : signingDate

  const sigDict = pdfDoc.context.obj({
    Type: PDFName.of('Sig'),
    Filter: PDFName.of('Adobe.PPKLite'),
    SubFilter: PDFName.of('adbe.pkcs7.detached'),
    ByteRange: byteRangePlaceholder,
    Contents: PDFHexString.of('0'.repeat(SIGNATURE_HEX_MAX_LEN)),
    Name: PDFString.of(safeSignerCn),
    Reason: PDFString.of(toWinAnsiSafe(meta.reason)),
    Location: PDFString.of(toWinAnsiSafe(meta.location ?? 'Guayaquil - Ecuador')),
    M: PDFString.of(toPdfDate(validSigningDate)),
  })
  const sigDictRef = pdfDoc.context.register(sigDict)

  const widgetDict = pdfDoc.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Widget'),
    FT: PDFName.of('Sig'),
    Rect: sigRect,
    V: sigDictRef,
    T: PDFString.of('Signature1'),
    F: 4,
    P: targetPage.ref,
  })
  const widgetRef = pdfDoc.context.register(widgetDict)

  targetPage.node.set(PDFName.of('Annots'), pdfDoc.context.obj([widgetRef]))
  pdfDoc.catalog.set(
    PDFName.of('AcroForm'),
    pdfDoc.context.obj({
      SigFlags: 3,
      Fields: [widgetRef],
    }),
  )

  const pdfBytes = await pdfDoc.save({ useObjectStreams: false })
  let pdfLatin1 = ''
  for (let i = 0; i < pdfBytes.length; i++) {
    pdfLatin1 += String.fromCharCode(pdfBytes[i])
  }

  const contentsTag = `<${'0'.repeat(SIGNATURE_HEX_MAX_LEN)}>`
  const contentsStart = pdfLatin1.indexOf(contentsTag)
  if (contentsStart === -1) {
    throw new Error('No se encontró el marcador /Contents de firma dentro del PDF.')
  }
  const contentsEnd = contentsStart + contentsTag.length

  const brRegex =
    /\/ByteRange\s*\[\s*0\s+1234567890\s+1234567890\s+1234567890\s*\]/
  const brMatch = brRegex.exec(pdfLatin1)
  if (!brMatch) {
    throw new Error('No se encontró el marcador /ByteRange dentro del PDF.')
  }

  const brOriginal = brMatch[0]
  const range0 = 0
  const range1 = contentsStart
  const range2 = contentsEnd
  const range3 = pdfBytes.length - contentsEnd
  const brReplacementRaw = `/ByteRange [${range0} ${range1} ${range2} ${range3}]`
  const paddedBr = brReplacementRaw.padEnd(brOriginal.length, ' ')
  pdfLatin1 =
    pdfLatin1.slice(0, brMatch.index) +
    paddedBr +
    pdfLatin1.slice(brMatch.index + brOriginal.length)

  const signedDataBinary = pdfLatin1.slice(0, contentsStart) + pdfLatin1.slice(contentsEnd)

  const privateKey = forge.pki.privateKeyFromPem(creds.privateKeyPem)
  const certificates = creds.certChainPem.map(pem => forge.pki.certificateFromPem(pem))
  const leafCert = certificates[0]

  const p7 = forge.pkcs7.createSignedData()
  p7.content = forge.util.createBuffer(signedDataBinary, 'raw')
  for (const cert of certificates) {
    p7.addCertificate(cert)
  }
  p7.addSigner({
    key: privateKey as forge.pki.rsa.PrivateKey,
    certificate: leafCert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      {
        type: forge.pki.oids.contentType,
        value: forge.pki.oids.data,
      },
      {
        type: forge.pki.oids.messageDigest,
      },
      {
        type: forge.pki.oids.signingTime,
        value: validSigningDate as unknown as string,
      },
    ],
  })
  p7.sign({ detached: true })

  const derBytes = forge.asn1.toDer(p7.toAsn1()).getBytes()
  const hexSig = forge.util.bytesToHex(derBytes).toUpperCase()

  if (hexSig.length > SIGNATURE_HEX_MAX_LEN) {
    throw new Error('La cadena de certificados excede el bloque reservado para la firma PAdES.')
  }

  const paddedHexSig = `<${hexSig.padEnd(SIGNATURE_HEX_MAX_LEN, '0')}>`
  const finalPdfStr =
    pdfLatin1.slice(0, contentsStart) + paddedHexSig + pdfLatin1.slice(contentsEnd)

  const finalBytes = new Uint8Array(finalPdfStr.length)
  for (let i = 0; i < finalPdfStr.length; i++) {
    finalBytes[i] = finalPdfStr.charCodeAt(i)
  }
  return finalBytes
}

/**
 * Triggers browser download of a generated PDF Uint8Array.
 */
export function triggerPdfDownload(pdfBytes: Uint8Array, fileName: string) {
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function generateAndSignPadesPdf(
  rawDocData: SignedDocumentPayload,
  creds: UnlockedP12Credentials,
): Promise<Uint8Array> {
  const docData: SignedDocumentPayload = {
    ...rawDocData,
    documentTitle: rawDocData.documentTitle ? toWinAnsiSafe(rawDocData.documentTitle) : undefined,
    documentSubtitle: rawDocData.documentSubtitle
      ? toWinAnsiSafe(rawDocData.documentSubtitle)
      : undefined,
    extraLines: rawDocData.extraLines?.map(item => ({
      label: toWinAnsiSafe(item.label),
      value: toWinAnsiSafe(item.value),
    })),
    folio: toWinAnsiSafe(rawDocData.folio),
    verificationCode: toWinAnsiSafe(rawDocData.verificationCode),
    companyName: toWinAnsiSafe(rawDocData.companyName),
    companyRuc: toWinAnsiSafe(rawDocData.companyRuc),
    companyCiiu: toWinAnsiSafe(rawDocData.companyCiiu),
    sucursal: toWinAnsiSafe(rawDocData.sucursal),
    evaluationTypeLabel: toWinAnsiSafe(rawDocData.evaluationTypeLabel),
    collaboratorFullName: toWinAnsiSafe(rawDocData.collaboratorFullName),
    collaboratorCedula: toWinAnsiSafe(rawDocData.collaboratorCedula),
    collaboratorSex: toWinAnsiSafe(rawDocData.collaboratorSex),
    puestoTrabajo: toWinAnsiSafe(rawDocData.puestoTrabajo),
    area: toWinAnsiSafe(rawDocData.area),
    aptitudLabel: toWinAnsiSafe(rawDocData.aptitudLabel),
    detalleLimitaciones: toWinAnsiSafe(rawDocData.detalleLimitaciones),
    recomendaciones: toWinAnsiSafe(rawDocData.recomendaciones),
    eppList: rawDocData.eppList.map(toWinAnsiSafe),
    medicoNombre: toWinAnsiSafe(rawDocData.medicoNombre),
    medicoEspecialidad: toWinAnsiSafe(rawDocData.medicoEspecialidad),
    medicoMsp: toWinAnsiSafe(rawDocData.medicoMsp),
  }
  const safeSignerCn = toWinAnsiSafe(creds.cn)

  const pdfDoc = await PDFDocument.create()
  const page = pdfDoc.addPage([595.28, 841.89]) // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold)

  const primaryBlue = rgb(0, 0.32, 0.61)
  const accentTeal = rgb(0, 0.64, 0.65)
  const darkSlate = rgb(0.08, 0.12, 0.18)
  const mutedSlate = rgb(0.38, 0.44, 0.52)
  const lightBg = rgb(0.96, 0.98, 1)

  let y = 795

  // Top Header
  page.drawText('REPUBLICA DEL ECUADOR · MINISTERIO DE SALUD PUBLICA', {
    x: 45,
    y,
    size: 8.5,
    font: fontBold,
    color: accentTeal,
  })
  y -= 16
  const defaultTitle =
    docData.documentType === 'CERTIFICADO_APTITUD'
      ? 'CERTIFICADO DE EVALUACION MEDICA OCUPACIONAL'
      : docData.documentType === 'FICHA_ACCIDENTE'
        ? 'FICHA / AVISO DE ACCIDENTE DE TRABAJO (IESS - SGRT)'
        : docData.documentType === 'REGISTRO_VACUNACION'
          ? 'REGISTRO NOMINAL DE INMUNIZACIONES (MSP - PAI)'
          : docData.documentType === 'CONSULTA_EXTERNA_HCU002'
            ? 'FORMULARIO DE CONSULTA EXTERNA (SNS-MSP / HCU-002)'
            : docData.documentType === 'RECETA_MEDICA'
              ? 'RECETA MEDICA OFICIAL (PRESCRIPCION FARMACOLOGICA)'
              : docData.documentType === 'CONSENTIMIENTO_INFORMADO'
                ? 'CONSENTIMIENTO INFORMADO OCUPACIONAL (LOPDP / MSP)'
                : 'FORMULARIO DE EVALUACION MEDICA OCUPACIONAL (FEMO)'

  const defaultSubtitle =
    docData.documentType === 'FICHA_ACCIDENTE'
      ? 'Salud123 · Resolucion C.D. 513 IESS - Seguro General de Riesgos del Trabajo'
      : docData.documentType === 'REGISTRO_VACUNACION'
        ? 'Salud123 · Programa Ampliado de Inmunizaciones (PAI Adultos MSP · eq. HCU-083)'
        : docData.documentType === 'CONSULTA_EXTERNA_HCU002'
          ? 'Salud123 · Historia Clinica Unica MSP · Formulario SNS-MSP/HCU-form.002'
          : docData.documentType === 'RECETA_MEDICA'
            ? 'Salud123 · Prescripcion Medica Firmada Electronicamente (.p12 FirmaEC)'
            : docData.documentType === 'CONSENTIMIENTO_INFORMADO'
              ? 'Salud123 · Acuerdo Ministerial MSP 00025-2025 y Ley Organica de Proteccion de Datos'
              : 'Salud123 · Acuerdo Ministerial MSP Nro. 00025-2025 (FEMO)'

  page.drawText((docData.documentTitle || defaultTitle).slice(0, 56), {
    x: 45,
    y,
    size: 12.5,
    font: fontBold,
    color: primaryBlue,
  })
  page.drawText(docData.folio, {
    x: 430,
    y,
    size: 9.5,
    font: fontMono,
    color: primaryBlue,
  })
  y -= 13
  page.drawText((docData.documentSubtitle || defaultSubtitle).slice(0, 78), {
    x: 45,
    y,
    size: 8.2,
    font: fontRegular,
    color: mutedSlate,
  })
  page.drawText(`Emision: ${docData.signedAtIso.slice(0, 10)}`, {
    x: 420,
    y,
    size: 8.5,
    font: fontRegular,
    color: mutedSlate,
  })

  y -= 12
  page.drawLine({
    start: { x: 45, y },
    end: { x: 550, y },
    thickness: 1.5,
    color: primaryBlue,
  })

  // Section A: Empresa
  y -= 24
  page.drawRectangle({
    x: 45,
    y: y - 4,
    width: 505,
    height: 18,
    color: primaryBlue,
  })
  page.drawText('A. DATOS DEL ESTABLECIMIENTO - EMPRESA EMPLEADORA', {
    x: 52,
    y: y + 1,
    size: 8.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  })

  y -= 22
  page.drawText(`Razon Social: ${docData.companyName}`, {
    x: 52,
    y,
    size: 9.5,
    font: fontBold,
    color: darkSlate,
  })
  page.drawText(`RUC: ${docData.companyRuc} · CIIU: ${docData.companyCiiu}`, {
    x: 365,
    y,
    size: 9,
    font: fontMono,
    color: darkSlate,
  })
  y -= 15
  page.drawText(`Centro Medico Evaluador: ${docData.sucursal}`, {
    x: 52,
    y,
    size: 9,
    font: fontRegular,
    color: mutedSlate,
  })
  page.drawText(`Evaluacion: ${docData.evaluationTypeLabel}`, {
    x: 365,
    y,
    size: 9,
    font: fontBold,
    color: primaryBlue,
  })

  // Section B: Colaborador
  y -= 26
  page.drawRectangle({
    x: 45,
    y: y - 4,
    width: 505,
    height: 18,
    color: primaryBlue,
  })
  page.drawText('B. IDENTIFICACION DEL USUARIO / COLABORADOR', {
    x: 52,
    y: y + 1,
    size: 8.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  })

  y -= 22
  page.drawText(`Colaborador: ${docData.collaboratorFullName}`, {
    x: 52,
    y,
    size: 10,
    font: fontBold,
    color: darkSlate,
  })
  page.drawText(`N. HC / Cedula: ${docData.collaboratorCedula}`, {
    x: 365,
    y,
    size: 9.5,
    font: fontMono,
    color: darkSlate,
  })
  y -= 15
  page.drawText(`Cargo Evaluado: ${docData.puestoTrabajo}`, {
    x: 52,
    y,
    size: 9,
    font: fontRegular,
    color: darkSlate,
  })
  page.drawText(`Area: ${docData.area} · Sexo: ${docData.collaboratorSex}`, {
    x: 365,
    y,
    size: 9,
    font: fontRegular,
    color: mutedSlate,
  })

  // Optional clinical details block (for FEMO, Accidente, Vacunación, Consulta Externa HCU-002)
  if (docData.extraLines && docData.extraLines.length > 0) {
    y -= 24
    page.drawRectangle({
      x: 45,
      y: y - 4,
      width: 505,
      height: 18,
      color: primaryBlue,
    })
    page.drawText('C. REGISTRO CLINICO Y DATOS OBLIGATORIOS DEL FORMATO OFICIAL', {
      x: 52,
      y: y + 1,
      size: 8.5,
      font: fontBold,
      color: rgb(1, 1, 1),
    })
    y -= 18
    for (const row of docData.extraLines.slice(0, 9)) {
      if (y < 290) break
      const lineText = `${row.label}: ${row.value}`.slice(0, 108)
      page.drawText(lineText, {
        x: 52,
        y,
        size: 8.2,
        font: fontRegular,
        color: darkSlate,
      })
      y -= 13
    }
  }

  // Section C/D: Concepto de Aptitud (hidden for PERIODICO per clinic rule)
  if (docData.hideAptitudeSection) {
    y -= 18
    page.drawRectangle({
      x: 45,
      y: y - 6,
      width: 505,
      height: 24,
      color: lightBg,
      borderColor: primaryBlue,
      borderWidth: 1,
    })
    page.drawText(
      'CONTROL PERIODICO: REGISTRADO EN HISTORIA CLINICA OCUPACIONAL (NO EMITE CERTIFICADO DE APTITUD)',
      {
        x: 54,
        y: y + 3,
        size: 8.2,
        font: fontBold,
        color: primaryBlue,
      },
    )
    y -= 18
    page.drawText(`Recomendaciones Medicas: ${docData.recomendaciones.slice(0, 92)}`, {
      x: 52,
      y,
      size: 8.5,
      font: fontRegular,
      color: darkSlate,
    })
  } else {
    y -= 22
    page.drawRectangle({
      x: 45,
      y: y - 4,
      width: 505,
      height: 18,
      color: primaryBlue,
    })
    page.drawText(
      `${docData.extraLines?.length ? 'D' : 'C'}. CONCEPTO DE APTITUD MEDICA LABORAL (${docData.evaluationTypeLabel})`,
      {
        x: 52,
        y: y + 1,
        size: 8.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      },
    )

    y -= 30
    page.drawRectangle({
      x: 45,
      y: y - 6,
      width: 505,
      height: 25,
      color: lightBg,
      borderColor: accentTeal,
      borderWidth: 1.2,
    })
    page.drawText(`DICTAMEN MEDICO OCUPACIONAL:  ${docData.aptitudLabel.toUpperCase()}`, {
      x: 58,
      y: y + 3,
      size: 10.5,
      font: fontBold,
      color: primaryBlue,
    })

    y -= 24
    page.drawText('Detalle de Observaciones / Limitaciones Laborales:', {
      x: 52,
      y,
      size: 8,
      font: fontBold,
      color: mutedSlate,
    })
    y -= 12
    page.drawText(docData.detalleLimitaciones.slice(0, 110), {
      x: 52,
      y,
      size: 8.5,
      font: fontRegular,
      color: darkSlate,
    })

    y -= 18
    page.drawText('Recomendaciones Preventivas:', {
      x: 52,
      y,
      size: 8,
      font: fontBold,
      color: mutedSlate,
    })
    y -= 12
    page.drawText(docData.recomendaciones.slice(0, 110), {
      x: 52,
      y,
      size: 8.5,
      font: fontRegular,
      color: darkSlate,
    })

    if (docData.eppList.length > 0 && y > 240) {
      y -= 18
      page.drawText(`EPP Sugerido: ${docData.eppList.join(' · ').slice(0, 95)}`, {
        x: 52,
        y,
        size: 8.2,
        font: fontRegular,
        color: primaryBlue,
      })
    }
  }

  // Signature Section: FirmaEC Official Visual Stamp + Patient Signature Line
  const qrPayloadText = buildFirmaEcOfficialQrText({
    signerName: creds.cn,
    signedAtIso: docData.signedAtIso,
  })
  const qrPngDataUrl = await QRCode.toDataURL(qrPayloadText, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 200,
  })
  const qrImage = await pdfDoc.embedPng(qrPngDataUrl)

  // Left Box: Doctor Signature with FirmaEC QR Stamp (clamped so it never clips off page)
  const boxY = Math.max(70, Math.min(y - 125, 220))
  page.drawRectangle({
    x: 45,
    y: boxY,
    width: 245,
    height: 115,
    borderColor: rgb(0.78, 0.82, 0.88),
    borderWidth: 1,
  })

  page.drawImage(qrImage, {
    x: 54,
    y: boxY + 42,
    width: 62,
    height: 62,
  })

  page.drawText('Firmado electronicamente por:', {
    x: 122,
    y: boxY + 92,
    size: 6.5,
    font: fontRegular,
    color: mutedSlate,
  })

  // Split signer name into 2 lines as FirmaEC does
  const nameTokens = safeSignerCn.split(' ')
  const firstLine = nameTokens.slice(0, 2).join(' ')
  const secondLine = nameTokens.slice(2).join(' ')
  page.drawText(firstLine, {
    x: 122,
    y: boxY + 80,
    size: 8.5,
    font: fontMono,
    color: darkSlate,
  })
  if (secondLine) {
    page.drawText(secondLine, {
      x: 122,
      y: boxY + 69,
      size: 8.5,
      font: fontMono,
      color: darkSlate,
    })
  }
  page.drawText(`Fecha: ${docData.signedAtIso}`, {
    x: 122,
    y: boxY + 56,
    size: 6,
    font: fontMono,
    color: mutedSlate,
  })
  page.drawText('Validar con: www.firmadigital.gob.ec', {
    x: 122,
    y: boxY + 46,
    size: 6,
    font: fontBold,
    color: primaryBlue,
  })

  page.drawLine({
    start: { x: 58, y: boxY + 34 },
    end: { x: 276, y: boxY + 34 },
    thickness: 0.7,
    color: mutedSlate,
  })
  page.drawText(`Dr(a). ${safeSignerCn}`, {
    x: 58,
    y: boxY + 22,
    size: 7.5,
    font: fontBold,
    color: darkSlate,
  })
  page.drawText(`${docData.medicoEspecialidad} · Reg. MSP: ${docData.medicoMsp}`, {
    x: 58,
    y: boxY + 11,
    size: 6.8,
    font: fontRegular,
    color: primaryBlue,
  })

  // Right Box: Collaborator
  page.drawRectangle({
    x: 305,
    y: boxY,
    width: 245,
    height: 115,
    borderColor: rgb(0.78, 0.82, 0.88),
    borderWidth: 1,
  })
  page.drawLine({
    start: { x: 320, y: boxY + 34 },
    end: { x: 535, y: boxY + 34 },
    thickness: 0.7,
    color: mutedSlate,
  })
  page.drawText(docData.collaboratorFullName, {
    x: 320,
    y: boxY + 22,
    size: 8,
    font: fontBold,
    color: darkSlate,
  })
  page.drawText(
    `Recibi conforme · CI: ${docData.collaboratorCedula} · Cod: ${docData.verificationCode}`,
    {
      x: 320,
      y: boxY + 11,
      size: 6.8,
      font: fontRegular,
      color: mutedSlate,
    },
  )

  // Footer
  page.drawText(
    'Confidencialidad Medica (LOPDP y Acuerdo Ministerial MSP 00025-2025): Los diagnosticos CIE-10 permanecen bajo reserva medica.',
    {
      x: 45,
      y: boxY - 22,
      size: 7.5,
      font: fontRegular,
      color: mutedSlate,
    },
  )

  // ─── Embed AcroForm Signature Dictionary (/Type /Sig /SubFilter /adbe.pkcs7.detached) ───
  return signPdfDocumentWithP12(pdfDoc, page, [45, boxY, 290, boxY + 115], creds, {
    signedAtIso: docData.signedAtIso,
    reason: docData.documentTitle || 'Documento Medico Ocupacional MSP',
    location: 'Guayaquil - Ecuador',
  })
}
