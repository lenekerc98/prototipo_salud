import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, FileDown, Pill, Printer, ShieldCheck, X } from 'lucide-react'
import { BRAND_NAME, calculateAge } from '@/domain/catalogs'
import type { Collaborator, Company, ExternalConsultationRecord } from '@/domain/types'
import {
  DoctorSignatureBox,
  loadSignatureConfig,
} from '@/features/signatures/DoctorSignatureBox'
import {
  generateAndSignPadesPdf,
  type SignedDocumentPayload,
} from '@/shared/lib/p12PdfSigner'
import { formatEcuadorIsoTimestamp } from '@/app/providers/AppContext'

interface Props {
  consultation: ExternalConsultationRecord
  collaborator: Collaborator
  company: Company
  onClose: () => void
}

export function PrescriptionModal({ consultation, collaborator, company, onClose }: Props) {
  const [signingTop, setSigningTop] = useState(false)
  const rxFolio = consultation.prescriptionFolio || `RX-${consultation.folio}`
  const meds = consultation.medications ?? []

  const extraLines: { label: string; value: string }[] = [
    {
      label: 'Alergias Conocidas',
      value: collaborator.alergias || 'Ninguna conocida',
    },
    ...(meds.length > 0
      ? meds.slice(0, 6).map((m, i) => ({
          label: `Rp ${i + 1}. ${m.medicamento} ${m.concentracion}`.trim(),
          value: `Dosis: ${m.dosis} · Via: ${m.via} · ${m.frecuencia} por ${m.duracion}${m.indicaciones ? ` (${m.indicaciones})` : ''}`,
        }))
      : [
          {
            label: 'Prescripcion / Indicaciones',
            value: consultation.tratamientoReceta,
          },
        ]),
    ...(consultation.signosAlarma
      ? [{ label: 'Signos de Alarma', value: consultation.signosAlarma }]
      : []),
  ]

  const signedPdfPayload: Omit<SignedDocumentPayload, 'signedAtIso'> = {
    documentType: 'RECETA_MEDICA',
    documentTitle: 'RECETA MEDICA OFICIAL (PRESCRIPCION)',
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
    collaboratorSex: collaborator.sexo === 'M' ? 'Masculino' : 'Femenino',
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

  return createPortal(
    <div className="print-document-overlay fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
      <div className="print-document-sheet w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden bg-white text-slate-900 border-slate-200 my-auto">
        {/* Top Bar (Hidden on print) */}
        <div
          data-print-hide
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <Pill className="w-4 h-4 text-[#00529b]" />
            <span className="text-xs font-bold text-slate-800">
              Receta Médica Electrónica · {rxFolio}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingTop}
              onClick={() => void handleDownloadSignedPdf()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {signingTop ? 'Firmando Receta...' : 'Descargar Receta Firmada (.p12 FirmaEC)'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#00529b] border border-[#00529b]/30 bg-white hover:bg-sky-50 flex items-center gap-1.5 cursor-pointer"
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

        {/* Printable Official Prescription Sheet */}
        <div className="p-6 sm:p-8 print:p-3 space-y-4 print:space-y-2.5 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible text-xs">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#00529b] pb-3 print:pb-2">
            <div className="flex items-center gap-3">
              <div
                className="print-keep-colors w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, #00529b 0%, #00a3a6 100%)' }}
              >
                <Pill className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#00a3a6]">
                  REPÚBLICA DEL ECUADOR · SERVICIO MÉDICO OCUPACIONAL
                </p>
                <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#00529b] leading-tight">
                  RECETA MÉDICA OFICIAL (Rp.)
                </h1>
                <p className="text-[11px] text-slate-600">
                  {BRAND_NAME} · {consultation.especialidad} · {company.sucursalVeris}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="mono text-xs font-extrabold text-[#00529b]">{rxFolio}</p>
              <p className="mono text-[10px] font-semibold text-slate-600">
                HC N.° {collaborator.cedula}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Fecha: {consultation.date}</p>
            </div>
          </div>

          {/* Patient Strip */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2 text-[11px]">
            <div>
              <span className="text-[9.5px] uppercase font-bold text-slate-500 block">
                Paciente
              </span>
              <span className="font-bold text-slate-900">
                {collaborator.nombres} {collaborator.apellidos}
              </span>
            </div>
            <div>
              <span className="text-[9.5px] uppercase font-bold text-slate-500 block">
                N.° HC / Cédula · Edad
              </span>
              <span className="mono font-bold text-slate-800">
                {collaborator.cedula} · {calculateAge(collaborator.fechaNacimiento)} años
              </span>
            </div>
            <div>
              <span className="text-[9.5px] uppercase font-bold text-slate-500 block">
                Alergias Conocidas
              </span>
              <span className="font-bold text-amber-700">
                {collaborator.alergias || 'Ninguna conocida'}
              </span>
            </div>
          </div>

          {/* Medications Table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="print-keep-colors bg-[#00529b] text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider">
              Rp. Prescripción Farmacológica e Indicaciones
            </div>

            {meds.length > 0 ? (
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[10px] uppercase text-slate-600">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Medicamento / Concentración</th>
                    <th className="py-2 px-3">Dosis y Vía</th>
                    <th className="py-2 px-3">Frecuencia / Duración</th>
                    <th className="py-2 px-3">Indicaciones</th>
                  </tr>
                </thead>
                <tbody>
                  {meds.map((m, idx) => (
                    <tr key={idx} className="border-b last:border-b-0 border-slate-200">
                      <td className="py-2.5 px-3 mono font-bold text-[#00529b]">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-900">{m.medicamento}</p>
                        {m.concentracion && (
                          <p className="text-[10px] text-slate-500">{m.concentracion}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold">{m.dosis}</span> · {m.via}
                      </td>
                      <td className="py-2.5 px-3">
                        {m.frecuencia} por <strong>{m.duracion}</strong>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{m.indicaciones || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-line">
                {consultation.tratamientoReceta}
              </div>
            )}

            {meds.length > 0 && consultation.tratamientoReceta && (
              <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50 text-[11px]">
                <strong className="text-slate-700">Indicaciones Generales:</strong>{' '}
                {consultation.tratamientoReceta}
              </div>
            )}
          </div>

          {/* Warning Signs */}
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex items-start gap-2 text-[11px] text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Signos de Alarma:</strong>{' '}
              {consultation.signosAlarma ||
                'Si presenta fiebre persistente, dificultad respiratoria, reacción alérgica o empeoramiento de los síntomas, acudir inmediatamente a emergencias.'}
            </div>
          </div>

          {/* Electronic Doctor Signature (.p12 FirmaEC) */}
          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 pt-2">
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
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between text-[10.5px] text-slate-600">
              <div className="space-y-1">
                <p className="font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#00529b]" />
                  Validez Electrónica (FirmaEC)
                </p>
                <p>
                  Receta médica emitida y firmada electrónicamente por el profesional de salud
                  responsable. Ref. Consulta HCU-002: <span className="mono font-bold">{consultation.folio}</span>.
                </p>
              </div>
              <p className="text-[10px] text-slate-500 pt-2 border-t border-slate-200">
                No automedicarse ni suspender el tratamiento sin indicación médica.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
