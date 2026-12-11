import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, FileDown, Pill, Printer, Scissors, X } from 'lucide-react'
import { BRAND_NAME, CERO_CLINIC_INFO } from '@/domain/catalogs'
import type { Collaborator, Company, ExternalConsultationRecord, PrescriptionMedication } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/signatures/DoctorSignatureBox'
import {
  generateAndSignPadesPdf,
  type SignedDocumentPayload,
} from '@/shared/lib/p12PdfSigner'
import { numberToSpanishWords } from '@/shared/lib/numberToWords'
import { formatEcuadorIsoTimestamp } from '@/app/providers/AppContext'

interface Props {
  consultation: ExternalConsultationRecord
  collaborator: Collaborator
  company: Company
  onClose: () => void
}

/** Edad en años y meses a la fecha de la receta (AM 1124). */
function ageYearsMonths(birthIso: string, atIso: string): string {
  const b = new Date(`${birthIso}T12:00:00`)
  const a = new Date(`${atIso}T12:00:00`)
  if (Number.isNaN(b.getTime()) || Number.isNaN(a.getTime())) return '—'
  let months = (a.getFullYear() - b.getFullYear()) * 12 + (a.getMonth() - b.getMonth())
  if (a.getDate() < b.getDate()) months -= 1
  const y = Math.floor(months / 12)
  const m = months % 12
  return `${y} años ${m} ${m === 1 ? 'mes' : 'meses'}`
}

/** dd/mm/aaaa */
function ddmmyyyy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return d && m && y ? `${d}/${m}/${y}` : iso
}

/** Línea de la receta (parte para la farmacia): DCI, concentración, forma farmacéutica y cantidad. */
function rxLine(m: PrescriptionMedication): string {
  return [m.medicamento, m.concentracion, m.formaFarmaceutica].filter(Boolean).join(' · ')
}

function cantidadTexto(m: PrescriptionMedication): string {
  return m.cantidad ? `${m.cantidad} (${numberToSpanishWords(m.cantidad)})` : '—'
}

function pautaTexto(m: PrescriptionMedication): string {
  return `${m.dosis} · vía ${m.via.toLowerCase()} · ${m.frecuencia.toLowerCase()} · durante ${m.duracion}`
}

export function PrescriptionModal({ consultation, collaborator, company, onClose }: Props) {
  const [signingTop, setSigningTop] = useState(false)
  const rxFolio = consultation.prescriptionFolio || `RX-${consultation.folio}`
  const meds = consultation.medications ?? []
  const fueraCnmb = meds.some(m => m.fueraCnmb)
  const edad = ageYearsMonths(collaborator.fechaNacimiento, consultation.date)
  const sexo = collaborator.sexo === 'M' ? 'Masculino' : 'Femenino'
  const cie = consultation.diagnosticos.map(d => `${d.code} (${d.type === 'DEFINITIVO' ? 'DEF' : 'PRE'})`).join(', ') || '—'
  const fecha = ddmmyyyy(consultation.date)

  const extraLines: { label: string; value: string }[] = [
    { label: 'Fecha · N.° de receta', value: `${fecha} · ${rxFolio}` },
    { label: 'Edad · Sexo · CIE-10', value: `${edad} · ${sexo} · ${cie}` },
    { label: 'Alergias conocidas', value: collaborator.alergias || 'Ninguna conocida' },
    ...(meds.length > 0
      ? meds.slice(0, 6).map((m, i) => ({
          label: `Rp ${i + 1}. ${rxLine(m)}${m.fueraCnmb ? ' [FUERA DEL CNMB]' : ''}`,
          value: `Cantidad: ${cantidadTexto(m)} · Indicacion: ${pautaTexto(m)}${m.indicaciones ? ` · ${m.indicaciones}` : ''}`,
        }))
      : [{ label: 'Prescripcion / Indicaciones', value: consultation.tratamientoReceta }]),
    ...(consultation.signosAlarma ? [{ label: 'Signos de alarma', value: consultation.signosAlarma }] : []),
  ]

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'RECETA_MEDICA',
    documentTitle: 'RECETA MEDICA (AM 1124 MSP)',
    documentSubtitle: `${BRAND_NAME} · ${consultation.especialidad} · Firma Electronica .p12 FirmaEC`,
    hideAptitudeSection: true,
    extraLines,
    folio: rxFolio,
    verificationCode: rxFolio,
    companyName: company.razonSocial,
    companyRuc: company.ruc,
    companyCiiu: company.ciiu,
    sucursal: company.sucursalVeris,
    evaluationTypeLabel: `RECETA (${consultation.especialidad})`,
    collaboratorFullName: `${collaborator.nombres} ${collaborator.apellidos}`,
    collaboratorCedula: collaborator.cedula,
    collaboratorSex: sexo,
    puestoTrabajo: collaborator.puestoTrabajo,
    area: collaborator.area,
    aptitudLabel: 'RECETA MEDICA FIRMADA ELECTRONICAMENTE',
    detalleLimitaciones: '',
    recomendaciones:
      consultation.signosAlarma ||
      'Cumplir esquema terapeutico completo. Acudir a control o emergencias ante signos de alarma.',
    eppList: [],
    medicoNombre: consultation.medicoNombre,
    medicoEspecialidad: consultation.especialidad,
    medicoMsp: consultation.medicoMsp,
  }

  async function handleDownloadSignedPdf() {
    const cfg = loadSignatureConfig()
    if (!cfg.p12Creds) {
      window.dispatchEvent(new CustomEvent('salud123-open-p12-modal'))
      return
    }
    setSigningTop(true)
    try {
      const pdfBytes = await generateAndSignPadesPdf(
        {
          ...signedPdfPayload,
          signedAtIso: formatEcuadorIsoTimestamp(new Date()),
        },
        cfg.p12Creds,
      )
      const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${rxFolio}-receta-firmada.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Error al firmar la receta en PDF.')
    } finally {
      setSigningTop(false)
    }
  }

  const patientCells = (
    <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-x-3 gap-y-1.5 text-[10.5px]">
      <Cell label="Nombres y apellidos" value={`${collaborator.nombres} ${collaborator.apellidos}`} className="col-span-2" />
      <Cell label="N.° historia clínica" value={collaborator.cedula} mono />
      <Cell label="Cédula" value={collaborator.cedula} mono />
      <Cell label="Edad" value={edad} />
      <Cell label="Sexo" value={sexo} />
      <Cell label="CIE-10" value={cie} mono className="col-span-2" />
    </div>
  )

  return createPortal(
    <div className="print-document-overlay fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
      <div className="print-document-sheet w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <Pill className="w-4 h-4 text-[#273E97]" />
            <span className="text-xs font-bold text-slate-800">Receta médica · {rxFolio}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              style={{ background: '#273E97' }}
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Firmando receta…' : 'Descargar receta firmada (.p12)'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#273E97] border border-[#273E97]/30 bg-white hover:bg-sky-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-7 print:p-2 space-y-3 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible text-xs">
          {/* ═══ RECETA (parte para la farmacia) · formato ambulatorio celeste ═══ */}
          <div className="print-keep-colors rounded-xl border-2 border-sky-300 bg-sky-50 p-4 space-y-3">
            <div className="flex items-start justify-between gap-4 border-b border-sky-300 pb-2.5">
              <div>
                <p className="text-[9.5px] font-bold uppercase tracking-widest text-sky-800">
                  República del Ecuador · {BRAND_NAME} · {CERO_CLINIC_INFO.city}
                </p>
                <h1 className="font-display text-lg font-extrabold text-[#273E97] leading-tight">RECETA MÉDICA</h1>
                <p className="text-[10.5px] text-slate-600">
                  {consultation.especialidad} · {company.razonSocial}
                </p>
              </div>
              <div className="text-right shrink-0 space-y-0.5">
                <p className="text-[9px] uppercase font-bold text-slate-500">N.° de receta</p>
                <p className="mono text-sm font-extrabold text-[#273E97]">{rxFolio}</p>
                <p className="text-[9px] uppercase font-bold text-slate-500">Fecha (dd/mm/aaaa)</p>
                <p className="mono text-xs font-bold">{fecha}</p>
              </div>
            </div>

            {patientCells}

            <div className="space-y-1.5">
              <p className="font-display text-xl font-black text-[#273E97] leading-none">Rp.</p>
              {meds.length > 0 ? (
                <table className="w-full border-collapse text-[11px] bg-white">
                  <thead>
                    <tr className="print-keep-colors bg-sky-100 text-[9.5px] uppercase text-slate-700">
                      <th className="border border-sky-200 px-2 py-1 text-left w-6">#</th>
                      <th className="border border-sky-200 px-2 py-1 text-left">
                        Medicamento (nombre genérico) · concentración · forma farmacéutica
                      </th>
                      <th className="border border-sky-200 px-2 py-1 text-left w-44">Cantidad (números y letras)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meds.map((m, idx) => (
                      <tr key={idx}>
                        <td className="border border-sky-200 px-2 py-1.5 mono font-bold text-[#273E97]">{idx + 1}</td>
                        <td className="border border-sky-200 px-2 py-1.5">
                          <span className="font-bold uppercase">{m.medicamento}</span> {m.concentracion}
                          {m.formaFarmaceutica ? ` · ${m.formaFarmaceutica}` : ''}
                          {m.fueraCnmb && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded border border-[#E06F1C] text-[9px] font-extrabold uppercase text-[#E06F1C]">
                              Medicamento fuera del CNMB
                            </span>
                          )}
                        </td>
                        <td className="border border-sky-200 px-2 py-1.5 font-semibold">{cantidadTexto(m)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-3 rounded-lg bg-white border border-sky-200 whitespace-pre-line">
                  {consultation.tratamientoReceta}
                </div>
              )}
            </div>

            {fueraCnmb && (
              <p className="text-[10px] font-semibold text-[#b4550f]">
                Contiene medicamento(s) fuera del Cuadro Nacional de Medicamentos Básicos: requiere justificación
                técnica del prescriptor.
              </p>
            )}

            <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 items-start">
              <DoctorSignatureBox
                medicoNombre={consultation.medicoNombre}
                medicoEspecialidad={consultation.especialidad}
                medicoMsp={consultation.medicoMsp}
                documentFolio={rxFolio}
                issueDate={consultation.date}
                signedAt={formatEcuadorIsoTimestamp(new Date())}
                collaboratorName={`${collaborator.nombres} ${collaborator.apellidos}`}
                collaboratorCedula={collaborator.cedula}
                companyName={company.razonSocial}
                aptitudLabel="RECETA MEDICA ELECTRONICA"
                signedPdfPayload={signedPdfPayload}
              />
              <div className="text-[10px] text-slate-600 space-y-1">
                <p>
                  <strong className="text-slate-800">Firma y sello del prescriptor:</strong> {consultation.medicoNombre} ·
                  Reg. MSP <span className="mono">{consultation.medicoMsp}</span>
                </p>
                <p>Alergias conocidas: <strong className="text-amber-700">{collaborator.alergias || 'Ninguna conocida'}</strong></p>
                <p>Ref. consulta HCU-002: <span className="mono font-bold">{consultation.folio}</span></p>
              </div>
            </div>
          </div>

          {/* Línea de corte del desprendible */}
          <div className="flex items-center gap-2 text-[9.5px] uppercase font-bold text-slate-400">
            <Scissors className="w-3.5 h-3.5" />
            <span className="flex-1 border-t-2 border-dashed border-slate-300" />
            Desprendible para el paciente
            <span className="flex-1 border-t-2 border-dashed border-slate-300" />
          </div>

          {/* ═══ INDICACIONES (desprendible para el paciente) ═══ */}
          <div className="print-keep-colors rounded-xl border-2 border-sky-300 bg-sky-50/60 p-4 space-y-3">
            <div className="flex items-start justify-between gap-4 border-b border-sky-300 pb-2">
              <h2 className="font-display text-base font-extrabold text-[#273E97]">INDICACIONES</h2>
              <p className="mono text-[10.5px] font-bold text-slate-700">
                {rxFolio} · {fecha}
              </p>
            </div>
            <p className="text-[11px]">
              <span className="text-[9.5px] uppercase font-bold text-slate-500">Paciente: </span>
              <strong>
                {collaborator.nombres} {collaborator.apellidos}
              </strong>{' '}
              · HC <span className="mono">{collaborator.cedula}</span>
            </p>
            {meds.length > 0 && (
              <ol className="space-y-1.5 text-[11px]">
                {meds.map((m, idx) => (
                  <li key={idx} className="rounded-lg bg-white border border-sky-200 px-3 py-2">
                    <p className="font-bold">
                      {idx + 1}. {m.medicamento} {m.concentracion}
                      {m.formaFarmaceutica ? ` (${m.formaFarmaceutica.toLowerCase()})` : ''}
                    </p>
                    <p className="text-slate-700">
                      {pautaTexto(m)}
                      {m.indicaciones ? `. ${m.indicaciones}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {consultation.tratamientoReceta && meds.length > 0 && (
              <p className="text-[11px]">
                <strong>Indicaciones generales:</strong> {consultation.tratamientoReceta}
              </p>
            )}
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 flex items-start gap-2 text-[10.5px] text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <strong>Signos de alarma:</strong>{' '}
                {consultation.signosAlarma ||
                  'Si presenta fiebre persistente, dificultad respiratoria, reacción alérgica o empeoramiento de los síntomas, acudir inmediatamente a emergencias.'}
              </div>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3 pt-1 text-[10px] text-slate-600">
              <p>No se automedique ni suspenda el tratamiento sin indicación médica.</p>
              <div className="text-center min-w-[200px]">
                <div className="border-t border-slate-500 pt-0.5 font-bold text-slate-800">{consultation.medicoNombre}</div>
                <div>Firma del prescriptor · Reg. MSP {consultation.medicoMsp}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Cell({ label, value, mono, className = '' }: { label: string; value: string; mono?: boolean; className?: string }) {
  return (
    <div className={className}>
      <span className="text-[9px] uppercase font-bold text-slate-500 block">{label}</span>
      <span className={`font-bold text-slate-900 ${mono ? 'mono' : ''}`}>{value}</span>
    </div>
  )
}
