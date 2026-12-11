import type { ExamAlertLevel, VitalSigns } from '@/domain/types'

export interface ExamEvaluationResult {
  alertLevel: ExamAlertLevel
  interpretation: 'PENDIENTE' | 'NORMAL' | 'ALTERADO'
  alertTitle: string
  alertMessage: string
  suggestedCie10: string[]
  requiresAlert: boolean
}

export const ALERT_LEVEL_META: Record<
  ExamAlertLevel,
  {
    label: string
    short: string
    badgeClass: string
    accentColor: string
    borderColor: string
    softBg: string
  }
> = {
  PENDIENTE: {
    label: 'Pendiente',
    short: 'Pendiente',
    badgeClass: 'badge-neutro',
    accentColor: '#64748b',
    borderColor: 'var(--border)',
    softBg: 'transparent',
  },
  BAJO: {
    label: 'BAJO · Alerta',
    short: 'BAJO',
    badgeClass: 'badge-bajo',
    accentColor: '#1d4ed8',
    borderColor: '#3b82f6',
    softBg: 'rgba(59, 130, 246, 0.08)',
  },
  NORMAL: {
    label: 'NORMAL',
    short: 'NORMAL',
    badgeClass: 'badge-apto',
    accentColor: '#15803d',
    borderColor: '#22c55e',
    softBg: 'rgba(34, 197, 94, 0.06)',
  },
  MEDIO: {
    label: 'MEDIO · Límite',
    short: 'MEDIO',
    badgeClass: 'badge-medio',
    accentColor: '#b45309',
    borderColor: '#f59e0b',
    softBg: 'rgba(245, 158, 11, 0.10)',
  },
  ALTO: {
    label: 'ALTO · Alerta Crítica',
    short: 'ALTO',
    badgeClass: 'badge-alto',
    accentColor: '#b91c1c',
    borderColor: '#ef4444',
    softBg: 'rgba(239, 68, 68, 0.10)',
  },
}

function norm(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function extractNumberAfter(text: string, pattern: RegExp): number | null {
  const m = text.match(pattern)
  if (!m) return null
  const num = parseFloat(m[1].replace(',', '.'))
  return Number.isFinite(num) ? num : null
}

function extractFirstNumber(text: string): number | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)/)
  if (!m) return null
  const num = parseFloat(m[1].replace(',', '.'))
  return Number.isFinite(num) ? num : null
}

function extractAllNumbers(text: string): number[] {
  const matches = text.match(/\d+(?:[.,]\d+)?/g)
  if (!matches) return []
  return matches
    .map(n => parseFloat(n.replace(',', '.')))
    .filter(n => Number.isFinite(n))
}

export function evaluateExamResult(examCode: string, rawValue: string): ExamEvaluationResult {
  const clean = rawValue.trim()
  if (!clean) {
    return {
      alertLevel: 'PENDIENTE',
      interpretation: 'PENDIENTE',
      alertTitle: 'Sin resultado',
      alertMessage: 'Ingresa el resultado manual o escanea una foto del examen.',
      suggestedCie10: [],
      requiresAlert: false,
    }
  }

  const text = norm(clean)

  switch (examCode) {
    // ── Biometría Hemática (Hb 12.0 - 17.5 g/dL, Leu 4.5 - 10.5, Plaq 150 - 450)
    case 'LAB-001': {
      const hb =
        extractNumberAfter(text, /(?:hb|hemoglobina)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/) ??
        (() => {
          const n = extractFirstNumber(text)
          return n !== null && n >= 4 && n <= 25 ? n : null
        })()
      const leu = extractNumberAfter(text, /(?:leu|leucocitos|gb)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/)
      const plaq = extractNumberAfter(text, /(?:plaq|plaquetas)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/)

      if (hb !== null && hb < 10.5) {
        return {
          alertLevel: 'BAJO',
          interpretation: 'ALTERADO',
          alertTitle: `Hemoglobina muy baja (${hb} g/dL)`,
          alertMessage:
            'Alerta clínica: probable anemia moderada/severa (ref. 12.0–17.0 g/dL). Requiere valoración médica.',
          suggestedCie10: ['D50.9'],
          requiresAlert: true,
        }
      }
      if (hb !== null && hb < 12.0) {
        return {
          alertLevel: 'BAJO',
          interpretation: 'ALTERADO',
          alertTitle: `Hemoglobina baja (${hb} g/dL)`,
          alertMessage:
            'Por debajo del rango de referencia (12.0–17.0 g/dL). Evaluar anemia ferropénica.',
          suggestedCie10: ['D50.9'],
          requiresAlert: true,
        }
      }
      if (hb !== null && hb > 17.5) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: `Hemoglobina elevada (${hb} g/dL)`,
          alertMessage: 'Supera el límite superior (17.5 g/dL). Descartar poliglobulia o deshidratación.',
          suggestedCie10: [],
          requiresAlert: true,
        }
      }
      if ((leu !== null && (leu > 11 || leu < 4.0)) || (plaq !== null && plaq < 150)) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: 'Serie blanca o plaquetas fuera de rango',
          alertMessage: 'Se detectan valores limítrofes en leucocitos o plaquetas. Revisar frotis.',
          suggestedCie10: [],
          requiresAlert: true,
        }
      }
      if (hb !== null || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Biometría dentro de norma',
          alertMessage: 'Parámetros hematológicos dentro de los valores de referencia.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Glucosa Basal (70 - 99 normal | <70 bajo | 100 - 125 medio | >=126 alto)
    case 'LAB-002': {
      const glu =
        extractNumberAfter(text, /(?:glu|glucosa)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/) ??
        extractFirstNumber(text)
      if (glu !== null) {
        if (glu < 70) {
          return {
            alertLevel: 'BAJO',
            interpretation: 'ALTERADO',
            alertTitle: `Glucosa baja (${glu} mg/dL)`,
            alertMessage: 'Alerta de hipoglucemia (< 70 mg/dL). Verificar ayuno prolongado o medicación.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        if (glu <= 99) {
          return {
            alertLevel: 'NORMAL',
            interpretation: 'NORMAL',
            alertTitle: `Glucosa normal (${glu} mg/dL)`,
            alertMessage: 'Dentro del rango normal en ayunas (70–99 mg/dL).',
            suggestedCie10: [],
            requiresAlert: false,
          }
        }
        if (glu <= 125) {
          return {
            alertLevel: 'MEDIO',
            interpretation: 'ALTERADO',
            alertTitle: `Glucosa en nivel medio / límite (${glu} mg/dL)`,
            alertMessage:
              'Glucemia basal alterada (100–125 mg/dL, riesgo prediabético). Solicitar HbA1c y control nutricional.',
            suggestedCie10: ['R73.0'],
            requiresAlert: true,
          }
        }
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: `Glucosa ALTA (${glu} mg/dL)`,
          alertMessage:
            'Alerta crítica: supera el umbral ≥ 126 mg/dL (rango hiperglucémico/diabético). Derivar a control médico inmediato.',
          suggestedCie10: ['E11.9', 'R73.0'],
          requiresAlert: true,
        }
      }
      break
    }

    // ── Perfil Lipídico (Col <200 | 200-239 medio | >=240 alto; Trig <150 | 150-199 medio | >=200 alto)
    case 'LAB-003': {
      const col =
        extractNumberAfter(text, /(?:col(?:esterol)?(?:\s*total)?)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/) ??
        extractFirstNumber(text)
      const trig = extractNumberAfter(text, /(?:trig(?:liceridos)?)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/)
      const ldl = extractNumberAfter(text, /ldl\s*[:=]?\s*(\d+(?:[.,]\d+)?)/)

      const isHigh =
        (col !== null && col >= 240) ||
        (trig !== null && trig >= 200) ||
        (ldl !== null && ldl >= 160)
      const isMedium =
        (col !== null && col >= 200) ||
        (trig !== null && trig >= 150) ||
        (ldl !== null && ldl >= 130)

      if (isHigh) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: 'Perfil lipídico ALTO (Dislipidemia)',
          alertMessage:
            'Colesterol ≥ 240 mg/dL, Triglicéridos ≥ 200 mg/dL o LDL ≥ 160 mg/dL. Riesgo cardiovascular elevado.',
          suggestedCie10: ['E78.5'],
          requiresAlert: true,
        }
      }
      if (isMedium) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: 'Perfil lipídico en nivel MEDIO / limítrofe',
          alertMessage:
            'Colesterol (200–239) o Triglicéridos (150–199) en rango limítrofe alto. Control nutricional y reevaluación.',
          suggestedCie10: ['E78.5'],
          requiresAlert: true,
        }
      }
      if (col !== null || trig !== null || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Perfil lipídico normal',
          alertMessage: 'Colesterol y triglicéridos dentro de metas deseables.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Perfil Hepático TGO / TGP (<=40 normal | 41-80 medio | >80 alto)
    case 'LAB-004': {
      const nums = extractAllNumbers(text)
      if (nums.length > 0) {
        const maxVal = Math.max(...nums)
        if (maxVal > 80) {
          return {
            alertLevel: 'ALTO',
            interpretation: 'ALTERADO',
            alertTitle: `Transaminasas ALTAS (${maxVal} U/L)`,
            alertMessage: 'Elevación > 2x el límite superior (> 80 U/L). Evaluar hepatotoxicidad laboral o metabólica.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        if (maxVal > 40) {
          return {
            alertLevel: 'MEDIO',
            interpretation: 'ALTERADO',
            alertTitle: `Transaminasas en nivel MEDIO (${maxVal} U/L)`,
            alertMessage: 'Elevación leve por encima de 40 U/L. Sugiere vigilancia hepática.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Perfil hepático normal',
          alertMessage: 'TGO y TGP dentro de rango de referencia (≤ 40 U/L).',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Creatinina y Urea (Creat 0.6-1.3 | 1.31-1.8 medio | >1.8 alto)
    case 'LAB-005': {
      const creat =
        extractNumberAfter(text, /(?:creat(?:inina)?)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/) ??
        extractFirstNumber(text)
      if (creat !== null && creat < 15) {
        if (creat > 1.8) {
          return {
            alertLevel: 'ALTO',
            interpretation: 'ALTERADO',
            alertTitle: `Creatinina ALTA (${creat} mg/dL)`,
            alertMessage: 'Posible deterioro de función renal (> 1.8 mg/dL). Requiere evaluación nefrológica.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        if (creat > 1.3) {
          return {
            alertLevel: 'MEDIO',
            interpretation: 'ALTERADO',
            alertTitle: `Creatinina limítrofe (${creat} mg/dL)`,
            alertMessage: 'Ligeramente sobre 1.3 mg/dL. Verificar hidratación y control renal.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        if (creat < 0.5) {
          return {
            alertLevel: 'BAJO',
            interpretation: 'ALTERADO',
            alertTitle: `Creatinina baja (${creat} mg/dL)`,
            alertMessage: 'Valor por debajo del rango habitual (0.6–1.3 mg/dL).',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Función renal normal',
          alertMessage: 'Creatinina dentro de rango (0.6–1.3 mg/dL).',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── EMO Orina
    case 'LAB-006': {
      const hasAlert =
        (text.includes('positivo') ||
          text.includes('nitritos +') ||
          text.includes('leucocitos ++') ||
          text.includes('bacterias abundantes') ||
          text.includes('hematuria') ||
          text.includes('alterado')) &&
        !text.includes('negativos')
      if (hasAlert) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: 'EMO con hallazgos patológicos',
          alertMessage: 'Se reportan signos compatibles con infección urinaria o sedimento alterado.',
          suggestedCie10: [],
          requiresAlert: true,
        }
      }
      if (text.includes('negativ') || text.includes('normal') || text.includes('claro')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'EMO sin alteraciones',
          alertMessage: 'Examen elemental y microscópico de orina normal.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Coproparasitario (Manipuladores de Alimentos)
    case 'LAB-007': {
      const isNegative =
        text.includes('negativo') ||
        text.includes('no se observan') ||
        text.includes('sin parasitos') ||
        text.includes('ausente')
      const isPositive =
        !isNegative &&
        (text.includes('positivo') ||
          text.includes('quiste') ||
          text.includes('trofozoito') ||
          text.includes('giardia') ||
          text.includes('ameba') ||
          text.includes('entamoeba') ||
          text.includes('ascaris') ||
          text.includes('huevo'))
      if (isPositive) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: 'Coproparasitario POSITIVO · Alerta Sanitaria',
          alertMessage:
            'Presencia de parásitos/quistes. Restringir manipulación directa de alimentos hasta completar tratamiento.',
          suggestedCie10: ['A09.0'],
          requiresAlert: true,
        }
      }
      if (isNegative || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Coproparasitario negativo',
          alertMessage: 'Sin evidencia de parásitos ni quistes.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Colinesterasa Eritrocitaria (5300 - 12900 U/L)
    case 'TOX-001': {
      const normalized = text.replace(/(\d)\.(\d{3})/g, '$1$2')
      const val = extractFirstNumber(normalized)
      if (val !== null) {
        if (val < 4500) {
          return {
            alertLevel: 'BAJO',
            interpretation: 'ALTERADO',
            alertTitle: `Colinesterasa MUY BAJA (${val} U/L) · Alerta Toxicológica`,
            alertMessage:
              'Inhibición significativa (< 4500 U/L). Retirar temporalmente de exposición a agroquímicos organofosforados.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        if (val < 5300) {
          return {
            alertLevel: 'MEDIO',
            interpretation: 'ALTERADO',
            alertTitle: `Colinesterasa en nivel limítrofe (${val} U/L)`,
            alertMessage: 'Por debajo de 5300 U/L. Reforzar EPP respiratorio y repetir control en 30 días.',
            suggestedCie10: [],
            requiresAlert: true,
          }
        }
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: `Colinesterasa normal (${val} U/L)`,
          alertMessage: 'Dentro de rango seguro (5300–12900 U/L).',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Panel Toxicológico 5 Drogas
    case 'TOX-002': {
      const isNeg = text.includes('negativo') && !text.includes('positivo')
      if (text.includes('positivo') || text.includes('reactivo')) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: 'Panel Toxicológico POSITIVO · Alerta Crítica',
          alertMessage:
            'Resultado positivo en tamizaje toxicológico. Aplicar protocolo de confirmación y restricción de tareas críticas.',
          suggestedCie10: [],
          requiresAlert: true,
        }
      }
      if (isNeg || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Panel toxicológico negativo',
          alertMessage: 'Negativo en los 5 parámetros evaluados.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Audiometría Tonal (<=25 dB normal | 26-40 dB medio | >40 dB alto)
    case 'AUD-001': {
      const dbMatches = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*db/g)].map(m =>
        parseFloat(m[1].replace(',', '.')),
      )
      const val = dbMatches.length > 0 ? Math.max(...dbMatches) : extractFirstNumber(text)
      if (val !== null && val <= 120) {
        if (val > 40) {
          return {
            alertLevel: 'ALTO',
            interpretation: 'ALTERADO',
            alertTitle: `Umbral auditivo ALTO (${val} dB)`,
            alertMessage:
              'Hipoacusia moderada/severa (> 40 dB). Evaluar restricción a áreas de alto ruido y estudio otorrinolaringológico.',
            suggestedCie10: ['H90.3', 'H83.3'],
            requiresAlert: true,
          }
        }
        if (val > 25) {
          return {
            alertLevel: 'MEDIO',
            interpretation: 'ALTERADO',
            alertTitle: `Escotoma / Umbral MEDIO (${val} dB)`,
            alertMessage:
              'Caída auditiva leve (26–40 dB). Activar vigilancia auditiva semestral y doble protección auditiva.',
            suggestedCie10: ['H83.3'],
            requiresAlert: true,
          }
        }
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: `Audición normal (${val} dB)`,
          alertMessage: 'Umbral bilateral dentro de norma ocupacional (≤ 25 dB).',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Espirometría Forzada (FVC/FEV1 >= 80% normal | 65-79% medio | <65% bajo)
    case 'RES-001': {
      const pctMatches = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map(m =>
        parseFloat(m[1].replace(',', '.')),
      )
      const val = pctMatches.length > 0 ? Math.min(...pctMatches) : extractFirstNumber(text)
      if (val !== null && val <= 140) {
        if (val < 65) {
          return {
            alertLevel: 'BAJO',
            interpretation: 'ALTERADO',
            alertTitle: `Capacidad pulmonar BAJA (${val}%)`,
            alertMessage:
              'Compromiso ventilatorio moderado/severo (< 65% predicho). Valorar neumología y exposición a polvos/gases.',
            suggestedCie10: ['J45.9'],
            requiresAlert: true,
          }
        }
        if (val < 80) {
          return {
            alertLevel: 'MEDIO',
            interpretation: 'ALTERADO',
            alertTitle: `Capacidad pulmonar limítrofe (${val}%)`,
            alertMessage: 'Patrón restrictivo u obstructivo leve (65–79%). Reforzar protección respiratoria.',
            suggestedCie10: ['J45.9'],
            requiresAlert: true,
          }
        }
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: `Espirometría normal (${val}%)`,
          alertMessage: 'Volúmenes respiratorios dentro de parámetros predichos (≥ 80%).',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Optometría (20/20 - 20/25 normal | 20/30-20/50 medio | >=20/60 alto)
    case 'OFT-001': {
      const avMatches = [...text.matchAll(/20\s*\/\s*(\d+)/g)].map(m => parseInt(m[1], 10))
      const worst = avMatches.length > 0 ? Math.max(...avMatches) : null
      const colorIssue = text.includes('dalton') || text.includes('discromat')
      if (colorIssue || (worst !== null && worst >= 60)) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: worst ? `Agudeza visual comprometida (20/${worst})` : 'Alteración cromática visual',
          alertMessage:
            'Déficit visual significativo. Requiere corrección óptica obligatoria antes de operar maquinaria o conducir.',
          suggestedCie10: ['H52.1', 'H52.2'],
          requiresAlert: true,
        }
      }
      if (worst !== null && worst > 25) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: `Disminución visual leve/moderada (20/${worst})`,
          alertMessage:
            'Agudeza visual reducida sin corrección. Indicar uso permanente de lentes en el puesto.',
          suggestedCie10: ['H52.1'],
          requiresAlert: true,
        }
      }
      if (worst !== null || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Agudeza visual normal',
          alertMessage: 'Visión lejana/cercana y test cromático dentro de norma.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── EKG
    case 'CAR-001': {
      if (
        text.includes('isquemia') ||
        text.includes('infarto') ||
        text.includes('arritmia') ||
        text.includes('fibrilacion') ||
        text.includes('bloqueo')
      ) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: 'EKG con hallazgo cardiovascular relevante',
          alertMessage: 'Se reportan alteraciones eléctricas. Interconsulta a cardiología antes de emitir aptitud.',
          suggestedCie10: ['I10'],
          requiresAlert: true,
        }
      }
      if (text.includes('taquicardia') || text.includes('bradicardia')) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: 'Frecuencia cardíaca fuera de rango en EKG',
          alertMessage: 'Correlacionar con clínica y signos vitales.',
          suggestedCie10: [],
          requiresAlert: true,
        }
      }
      if (text.includes('sinusal') || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'EKG ritmo sinusal normal',
          alertMessage: 'Sin signos de isquemia ni trastornos de conducción.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Radiografías (Tórax / Columna)
    case 'IMG-001':
    case 'IMG-002': {
      if (
        text.includes('hernia') ||
        text.includes('fractura') ||
        text.includes('nodulo') ||
        text.includes('derrame') ||
        text.includes('severa')
      ) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: 'Hallazgo radiológico de alto impacto',
          alertMessage: 'Requiere valoración especializada y definición de restricciones físicas.',
          suggestedCie10: examCode === 'IMG-002' ? ['M54.5'] : [],
          requiresAlert: true,
        }
      }
      if (
        text.includes('rectificacion') ||
        text.includes('leve') ||
        text.includes('escoliosis') ||
        text.includes('degenerativ') ||
        text.includes('alterado')
      ) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: 'Hallazgo radiológico leve/moderado',
          alertMessage: 'Evaluar ergonomía del puesto y restricción de manejo manual de cargas.',
          suggestedCie10: examCode === 'IMG-002' ? ['M54.5'] : [],
          requiresAlert: true,
        }
      }
      if (text.includes('normal') || text.includes('libre') || text.includes('conservada')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Estudio radiológico normal',
          alertMessage: 'Sin hallazgos patológicos agudos.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }

    // ── Psicosensométrico
    case 'PSI-001': {
      if (text.includes('no aprobado') || text.includes('reprobado') || text.includes('deficiente')) {
        return {
          alertLevel: 'ALTO',
          interpretation: 'ALTERADO',
          alertTitle: 'Evaluación Psicosensométrica NO APROBADA',
          alertMessage: 'No cumple criterio seguro para trabajo en alturas o conducción.',
          suggestedCie10: ['F43.0'],
          requiresAlert: true,
        }
      }
      if (text.includes('observacion') || text.includes('limite')) {
        return {
          alertLevel: 'MEDIO',
          interpretation: 'ALTERADO',
          alertTitle: 'Psicosensométrico en observación',
          alertMessage: 'Reevaluar reflejos y coordinación en seguimiento.',
          suggestedCie10: [],
          requiresAlert: true,
        }
      }
      if (text.includes('aprobado') || text.includes('normal')) {
        return {
          alertLevel: 'NORMAL',
          interpretation: 'NORMAL',
          alertTitle: 'Psicosensométrico aprobado',
          alertMessage: 'Coordinación y tiempos de reacción dentro de norma.',
          suggestedCie10: [],
          requiresAlert: false,
        }
      }
      break
    }
  }

  // Fallback genérico por palabras clave
  if (
    text.includes('alto') ||
    text.includes('critico') ||
    text.includes('severo') ||
    text.includes('positivo')
  ) {
    return {
      alertLevel: 'ALTO',
      interpretation: 'ALTERADO',
      alertTitle: 'Hallazgo reportado como ALTO / Positivo',
      alertMessage: 'Requiere revisión prioritaria por médico ocupacional.',
      suggestedCie10: [],
      requiresAlert: true,
    }
  }
  if (text.includes('bajo') || text.includes('disminuid')) {
    return {
      alertLevel: 'BAJO',
      interpretation: 'ALTERADO',
      alertTitle: 'Hallazgo reportado como BAJO',
      alertMessage: 'Valor por debajo del rango esperado; verificar clínicamente.',
      suggestedCie10: [],
      requiresAlert: true,
    }
  }
  if (text.includes('medio') || text.includes('limite') || text.includes('leve') || text.includes('alterado')) {
    return {
      alertLevel: 'MEDIO',
      interpretation: 'ALTERADO',
      alertTitle: 'Hallazgo en rango MEDIO / limítrofe',
      alertMessage: 'Se sugiere seguimiento preventivo en ficha FEMO.',
      suggestedCie10: [],
      requiresAlert: true,
    }
  }

  return {
    alertLevel: 'NORMAL',
    interpretation: 'NORMAL',
    alertTitle: 'Resultado registrado',
    alertMessage: 'Sin alertas automáticas detectadas; el médico puede ajustar la interpretación.',
    suggestedCie10: [],
    requiresAlert: false,
  }
}

export interface VitalAlert {
  field: string
  level: 'BAJO' | 'MEDIO' | 'ALTO'
  message: string
}

export function evaluateVitalSignsAlerts(vitals: VitalSigns): VitalAlert[] {
  const alerts: VitalAlert[] = []

  // Presión Arterial
  const bp = vitals.presionArterial.match(/(\d{2,3})\s*\/\s*(\d{2,3})/)
  if (bp) {
    const sys = parseInt(bp[1], 10)
    const dia = parseInt(bp[2], 10)
    if (sys >= 140 || dia >= 90) {
      alerts.push({
        field: 'Presión Arterial',
        level: 'ALTO',
        message: `TA ${sys}/${dia} mmHg en rango hipertensivo (≥ 140/90). Posible CIE-10 I10.`,
      })
    } else if (sys >= 130 || dia >= 85) {
      alerts.push({
        field: 'Presión Arterial',
        level: 'MEDIO',
        message: `TA ${sys}/${dia} mmHg en rango limítrofe elevado.`,
      })
    } else if (sys < 90 || dia < 60) {
      alerts.push({
        field: 'Presión Arterial',
        level: 'BAJO',
        message: `TA ${sys}/${dia} mmHg baja (hipotensión).`,
      })
    }
  }

  // IMC
  if (vitals.imc >= 30) {
    alerts.push({
      field: 'IMC',
      level: 'ALTO',
      message: `IMC ${vitals.imc} kg/m² indica obesidad (≥ 30). Sugerido CIE-10 E66.0.`,
    })
  } else if (vitals.imc >= 25) {
    alerts.push({
      field: 'IMC',
      level: 'MEDIO',
      message: `IMC ${vitals.imc} kg/m² en rango de sobrepeso (25.0–29.9).`,
    })
  } else if (vitals.imc > 0 && vitals.imc < 18.5) {
    alerts.push({
      field: 'IMC',
      level: 'BAJO',
      message: `IMC ${vitals.imc} kg/m² indica bajo peso (< 18.5).`,
    })
  }

  // SatO2
  if (vitals.saturacionO2 > 0 && vitals.saturacionO2 < 92) {
    alerts.push({
      field: 'Saturación O2',
      level: 'ALTO',
      message: `SatO2 ${vitals.saturacionO2}% peligrosamente baja (< 92%).`,
    })
  } else if (vitals.saturacionO2 > 0 && vitals.saturacionO2 < 95) {
    alerts.push({
      field: 'Saturación O2',
      level: 'BAJO',
      message: `SatO2 ${vitals.saturacionO2}% ligeramente disminuida (< 95%).`,
    })
  }

  return alerts
}
