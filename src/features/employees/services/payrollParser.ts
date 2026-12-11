import readXlsxFile from 'read-excel-file'
import type { Collaborator } from '@/domain/types'

export interface ParsedPayrollRow {
  cedula: string
  nombres: string
  apellidos: string
  fechaNacimiento: string
  sexo: 'M' | 'F'
  telefono: string
  email: string
  area: string
  puestoTrabajo: string
  ciuo: string
  fechaIngresoEmpresa: string
  fechaSalidaEmpresa?: string
  tipoSangre: string
  alergias: string
  estadoLaboral: Collaborator['estadoLaboral']
  estadoInputRaw?: string
  valid: boolean
  error?: string
}

export const COLLABORATOR_STATUS_META: Record<
  Collaborator['estadoLaboral'],
  { code: string; altCodes: string; label: string; shortLabel: string; desc: string }
> = {
  EN_INGRESO: {
    code: 'I',
    altCodes: 'I / EI / IN',
    label: 'En Ingreso',
    shortLabel: 'En Ingreso (I)',
    desc: 'Pre-ingreso o etapa inicial de vinculación',
  },
  ACTIVO: {
    code: 'A',
    altCodes: 'A / AC',
    label: 'Activo',
    shortLabel: 'Activo (A)',
    desc: 'Ya superó la etapa de ingreso y labora normalmente',
  },
  REINTEGRO: {
    code: 'R',
    altCodes: 'R / RV / RE',
    label: 'Reintegro (Vacaciones / Ausencia)',
    shortLabel: 'Reintegro (R)',
    desc: 'Retorno de vacaciones, permiso o ausencia médica',
  },
  RETIRADO: {
    code: 'RT',
    altCodes: 'RT / S / X',
    label: 'Retiro / Salida',
    shortLabel: 'Retiro (RT)',
    desc: 'Apartado o desvinculado de la empresa',
  },
}

function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function normalizeDate(val: unknown, fallback: string): string {
  if (!val) return fallback
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10)
  }
  const str = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    const [, d, m, y] = dmy
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return fallback
}

function normalizeSex(val: unknown): 'M' | 'F' {
  const s = String(val ?? '')
    .trim()
    .toUpperCase()
  if (s.startsWith('F') || s.startsWith('M') === false && s.includes('MUJ')) return 'F'
  return 'M'
}

export function normalizeStatus(val: unknown): Collaborator['estadoLaboral'] {
  const s = String(val ?? '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  // Por defecto todo nuevo colaborador que ingresa sin estado explícito entra como EN_INGRESO
  if (!s) return 'EN_INGRESO'

  // Iniciales exactas (1 a 3 letras) en la plantilla
  if (s === 'I' || s === 'EI' || s === 'IN' || s === 'ING') return 'EN_INGRESO'
  if (s === 'A' || s === 'AC' || s === 'ACT') return 'ACTIVO'
  if (s === 'R' || s === 'RV' || s === 'RE' || s === 'REI' || s === 'V' || s === 'VAC') {
    return 'REINTEGRO'
  }
  if (s === 'RT' || s === 'RET' || s === 'S' || s === 'SA' || s === 'SAL' || s === 'X' || s === 'B') {
    return 'RETIRADO'
  }

  // Palabras completas o parciales
  if (s.includes('INGRESO') || s.includes('NUEVO') || s.includes('PREEMPLEO')) return 'EN_INGRESO'
  if (s.includes('REINTEGRO') || s.includes('VACACION')) return 'REINTEGRO'
  if (s.includes('RETIR') || s.includes('SALIDA') || s.includes('APARTADO') || s.includes('BAJA')) {
    return 'RETIRADO'
  }
  return 'ACTIVO'
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  result.push(current.trim())
  return result
}

function mapRawMatrixToRows(matrix: unknown[][]): ParsedPayrollRow[] {
  if (matrix.length < 2) return []
  const headers = matrix[0].map(cell => normalizeHeader(String(cell ?? '')))

  const findCol = (...candidates: string[]) => {
    const exactIdx = headers.findIndex(h => candidates.some(c => h === c))
    if (exactIdx >= 0) return exactIdx
    return headers.findIndex(h =>
      candidates.some(c => c.length >= 3 && h.includes(c)),
    )
  }

  const idxCedula = findCol('cedula', 'ci', 'identificacion', 'dni', 'documento')
  const idxNombres = findCol('nombres', 'nombre', 'firstname')
  const idxApellidos = findCol('apellidos', 'apellido', 'lastname')
  const idxNombreCompleto = findCol('nombrecompleto', 'colaborador', 'empleado', 'trabajador')
  const idxFechaNac = findCol('fechanacimiento', 'nacimiento', 'fnacimiento', 'dob')
  const idxSexo = findCol('sexo', 'genero')
  const idxTelefono = findCol('telefono', 'celular', 'movil', 'phone')
  const idxEmail = findCol('email', 'correo', 'mail')
  const idxArea = findCol('area', 'departamento', 'unidad', 'seccion')
  const idxPuesto = findCol('puesto', 'cargo', 'puestotrabajo', 'rol')
  const idxCiuo = findCol('ciuo', 'codigociuo')
  const idxIngreso = findCol('fechaingreso', 'ingreso', 'contratacion')
  const idxSalida = findCol('fechasalida', 'fecharetiro', 'salida', 'retiro', 'egreso')
  const idxSangre = findCol('tiposangre', 'sangre', 'gruposanguineo')
  const idxAlergias = findCol('alergias', 'alergia')
  const idxEstado = findCol('estado', 'estadolaboral', 'tipo')

  const today = new Date().toISOString().slice(0, 10)
  const rows: ParsedPayrollRow[] = []

  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r]
    if (!row || row.every(cell => cell === null || cell === undefined || String(cell).trim() === '')) {
      continue
    }

    const get = (idx: number) => (idx >= 0 && idx < row.length ? row[idx] : '')
    const cedula = String(get(idxCedula) ?? '')
      .replace(/\D/g, '')
      .trim()

    let nombres = String(get(idxNombres) ?? '').trim()
    let apellidos = String(get(idxApellidos) ?? '').trim()

    if (!nombres && !apellidos && idxNombreCompleto >= 0) {
      const full = String(get(idxNombreCompleto) ?? '')
        .trim()
        .split(/\s+/)
      nombres = full.slice(0, Math.ceil(full.length / 2)).join(' ')
      apellidos = full.slice(Math.ceil(full.length / 2)).join(' ')
    }

    const area = String(get(idxArea) ?? '').trim() || 'Operaciones'
    const puestoTrabajo = String(get(idxPuesto) ?? '').trim() || 'Colaborador General'

    const errors: string[] = []
    if (cedula.length < 8) errors.push('Cédula inválida')
    if (!nombres) errors.push('Falta nombres')
    if (!apellidos) errors.push('Falta apellidos')

    const parsedStatus = normalizeStatus(get(idxEstado))
    const rawSalida = get(idxSalida)
    const parsedSalida = rawSalida
      ? normalizeDate(rawSalida, '')
      : parsedStatus === 'RETIRADO'
        ? today
        : undefined

    rows.push({
      cedula,
      nombres,
      apellidos,
      fechaNacimiento: normalizeDate(get(idxFechaNac), '1992-01-15'),
      sexo: normalizeSex(get(idxSexo)),
      telefono: String(get(idxTelefono) ?? '').trim() || '0990000000',
      email: String(get(idxEmail) ?? '').trim(),
      area,
      puestoTrabajo,
      ciuo: String(get(idxCiuo) ?? '').trim() || '9329',
      fechaIngresoEmpresa: normalizeDate(get(idxIngreso), today),
      fechaSalidaEmpresa: parsedSalida || undefined,
      tipoSangre: String(get(idxSangre) ?? '').trim() || 'O+',
      alergias: String(get(idxAlergias) ?? '').trim() || 'Ninguna conocida',
      estadoLaboral: parsedStatus,
      estadoInputRaw: String(get(idxEstado) ?? '').trim().toUpperCase() || 'I',
      valid: errors.length === 0,
      error: errors.join(' · ') || undefined,
    })
  }

  return rows
}

export async function parsePayrollFile(file: File): Promise<ParsedPayrollRow[]> {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.xlsx')) {
    const matrix = await readXlsxFile(file)
    return mapRawMatrixToRows(matrix)
  }

  const text = (await file.text()).replace(/^\uFEFF/, '')
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0)
  if (lines.length < 2) return []

  const first = lines[0]
  const delimiter =
    first.split(';').length > first.split(',').length
      ? ';'
      : first.split('\t').length > first.split(',').length
        ? '\t'
        : ','

  const matrix = lines.map(line => parseCsvLine(line, delimiter))
  return mapRawMatrixToRows(matrix)
}

export function downloadPayrollCsvTemplate(companySlug = 'empresa') {
  const header =
    'Cedula;Nombres;Apellidos;FechaNacimiento;Sexo;Telefono;Email;Area;Cargo;CIUO;FechaIngreso;FechaSalida;TipoSangre;Alergias;EstadoLaboral'
  // EstadoLaboral acepta iniciales: I = En Ingreso, A = Activo, R (o RV) = Reintegro (Vacaciones), RT (o S) = Retiro / Salida
  const sampleRows = [
    '0926789012;Andres Mauricio;Solorzano Mera;1991-06-12;M;0991122334;asolorza@empresa.ec;Produccion;Operador de Planta;8160;2026-12-01;;O+;Ninguna conocida;I',
    '0927456123;Veronica Paola;Cedeño Velez;1995-03-25;F;0987766554;vcedeno@empresa.ec;Control de Calidad;Analista de Calidad;3141;2025-03-10;;A+;Ninguna conocida;A',
    '0928234567;Bryan Alexander;Palacios Loor;1989-10-08;M;0994455667;bpalacios@empresa.ec;Logistica;Bodeguero Frio;9333;2024-07-15;;O+;Mariscos;R',
    '0919345678;Carlos Alberto;Zambrano Vera;1986-02-20;M;0993344556;czambrano@empresa.ec;Mantenimiento;Tecnico Mecanico;7233;2022-05-01;2026-11-15;O+;Ninguna conocida;RT',
  ]
  const csv = '\uFEFF' + [header, ...sampleRows].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `plantilla_nomina_${companySlug}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function getDemoBulkPayrollSample(companyId: string): ParsedPayrollRow[] {
  const isLogistica = companyId === 'emp-logistica'
  const isCosta = companyId === 'emp-costa'
  const isAgro = companyId === 'emp-agro'

  if (isLogistica) {
    return [
      {
        cedula: '0928451209',
        nombres: 'Diego Fernando',
        apellidos: 'Alvarado Torres',
        fechaNacimiento: '1987-04-18',
        sexo: 'M',
        telefono: '0992109481',
        email: 'dalvarado@logisticaandina.ec',
        area: 'Flota Nacional',
        puestoTrabajo: 'Conductor Trailer',
        ciuo: '8332',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'O+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
      {
        cedula: '0930112233',
        nombres: 'Jonathan Steven',
        apellidos: 'Reyes Macías',
        fechaNacimiento: '1994-09-05',
        sexo: 'M',
        telefono: '0984412390',
        email: 'jreyes@logisticaandina.ec',
        area: 'Patio de Contenedores',
        puestoTrabajo: 'Operador Montacargas',
        ciuo: '8344',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'A+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
      {
        cedula: '0924778899',
        nombres: 'Paola Katherine',
        apellidos: 'Navarrete Cruz',
        fechaNacimiento: '1992-01-22',
        sexo: 'F',
        telefono: '0997654321',
        email: 'pnavarrete@logisticaandina.ec',
        area: 'Despacho y Tráfico',
        puestoTrabajo: 'Asistente de Operaciones',
        ciuo: '4323',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'B+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
    ]
  }

  if (isCosta) {
    return [
      {
        cedula: '1316009988',
        nombres: 'Marco Vinicio',
        apellidos: 'Chávez Delgado',
        fechaNacimiento: '1985-11-11',
        sexo: 'M',
        telefono: '0995566778',
        email: 'mchavez@costaazul.ec',
        area: 'Obra Civil · Torre Pacífico',
        puestoTrabajo: 'Maestro Mayor',
        ciuo: '7111',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'O+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
      {
        cedula: '1317889900',
        nombres: 'Cristhian Omar',
        apellidos: 'Véliz Moreira',
        fechaNacimiento: '1993-07-04',
        sexo: 'M',
        telefono: '0982233445',
        email: 'cveliz@costaazul.ec',
        area: 'Estructuras Metálicas',
        puestoTrabajo: 'Soldador Industrial',
        ciuo: '7212',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'A+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
    ]
  }

  if (isAgro) {
    return [
      {
        cedula: '1319112244',
        nombres: 'Jairo Ernesto',
        apellidos: 'Párraga Vera',
        fechaNacimiento: '1990-08-19',
        sexo: 'M',
        telefono: '0993344556',
        email: 'jparraga@agroexportguayas.ec',
        area: 'Sanidad Vegetal',
        puestoTrabajo: 'Fumigador Agrícola',
        ciuo: '6111',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'O+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
      {
        cedula: '1319556677',
        nombres: 'Génesis Dayana',
        apellidos: 'Briones Saltos',
        fechaNacimiento: '1997-02-28',
        sexo: 'F',
        telefono: '0986677889',
        email: 'gbriones@agroexportguayas.ec',
        area: 'Empacadora',
        puestoTrabajo: 'Empacador Agrícola',
        ciuo: '9321',
        fechaIngresoEmpresa: '2026-12-01',
        tipoSangre: 'O+',
        alergias: 'Ninguna conocida',
        estadoLaboral: 'EN_INGRESO',
        valid: true,
      },
    ]
  }

  return [
    {
      cedula: '1316789012',
      nombres: 'Andrés Mauricio',
      apellidos: 'Solórzano Mera',
      fechaNacimiento: '1991-06-12',
      sexo: 'M',
      telefono: '0991122334',
      email: 'asolorza@pacificoalimentos.ec',
      area: 'Producción · Línea Atún',
      puestoTrabajo: 'Operador de Planta',
      ciuo: '8160',
      fechaIngresoEmpresa: '2026-12-01',
      tipoSangre: 'O+',
      alergias: 'Ninguna conocida',
      estadoLaboral: 'EN_INGRESO',
      valid: true,
    },
    {
      cedula: '1317456123',
      nombres: 'Verónica Paola',
      apellidos: 'Cedeño Vélez',
      fechaNacimiento: '1995-03-25',
      sexo: 'F',
      telefono: '0987766554',
      email: 'vcedeno@pacificoalimentos.ec',
      area: 'Control de Calidad',
      puestoTrabajo: 'Analista de Calidad',
      ciuo: '3141',
      fechaIngresoEmpresa: '2026-12-01',
      tipoSangre: 'A+',
      alergias: 'Ninguna conocida',
      estadoLaboral: 'EN_INGRESO',
      valid: true,
    },
    {
      cedula: '1318234567',
      nombres: 'Bryan Alexander',
      apellidos: 'Palacios Loor',
      fechaNacimiento: '1989-10-08',
      sexo: 'M',
      telefono: '0994455667',
      email: 'bpalacios@pacificoalimentos.ec',
      area: 'Cuartos Fríos y Logística',
      puestoTrabajo: 'Bodeguero Frío',
      ciuo: '9333',
      fechaIngresoEmpresa: '2026-12-01',
      tipoSangre: 'O+',
      alergias: 'Mariscos',
      estadoLaboral: 'EN_INGRESO',
      valid: true,
    },
  ]
}
