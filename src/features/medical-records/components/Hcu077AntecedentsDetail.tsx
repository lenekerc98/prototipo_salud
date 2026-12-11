import { HCU077_ANT_FAMILIARES } from '@/features/medical-records/catalogs/hcu077Catalog'
import type {
  Collaborator,
  FemoEvaluation,
  Hcu077CalificacionIess,
  Hcu077Consumo,
  Hcu077ExamenPrevio,
} from '@/domain/types'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      className="rounded-lg border px-3 py-2 space-y-0.5"
      style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
    >
      <p
        className="text-[10px] font-bold uppercase tracking-wide"
        style={{ color: 'var(--muted-foreground)' }}
      >
        {title}
      </p>
      <div className="text-[11.5px] font-medium leading-snug">{children}</div>
    </div>
  )
}

function consumo(label: string, c?: Hcu077Consumo & { cual?: string }) {
  if (!c) return null
  let txt = 'No registrado'
  if (c.consume === 'SI') {
    txt = ['Sí', c.cual, c.tiempoMeses && `${c.tiempoMeses} meses`, c.cantidad]
      .filter(Boolean)
      .join(' · ')
  } else if (c.exConsumidor) {
    txt = `Ex consumidor${c.abstinenciaMeses ? ` · abstinencia ${c.abstinenciaMeses} meses` : ''}`
  } else if (c.consume === 'NO') {
    txt = 'No'
  }
  return (
    <p>
      <strong>{label}:</strong> {txt}
    </p>
  )
}

function examenPrevio(label: string, e?: Hcu077ExamenPrevio) {
  if (!e || !e.realizado) return null
  return (
    <p>
      <strong>{label}:</strong>{' '}
      {e.realizado === 'SI'
        ? `Sí${e.tiempoAnios ? ` · hace ${e.tiempoAnios} años` : ''}${e.resultado ? ` · ${e.resultado}` : ''}`
        : 'No'}
    </p>
  )
}

function calificacion(c?: Hcu077CalificacionIess, fallback?: string) {
  if (!c || (!c.descripcion && !c.calificado)) return <p>{fallback || 'Ninguno reportado.'}</p>
  return (
    <>
      <p>{c.descripcion || 'Sin descripción.'}</p>
      {c.calificado && (
        <p style={{ color: 'var(--muted-foreground)' }}>
          Calificado por IESS: {c.calificado === 'SI' ? `Sí${c.especificar ? ` · ${c.especificar}` : ''}` : 'No'}
          {c.fecha ? ` · ${c.fecha}` : ''}
        </p>
      )}
    </>
  )
}

/** Vista de solo lectura de los antecedentes registrados (secciones A, C, D, E y G del HCU-077). */
export function Hcu077AntecedentsDetail({
  femo,
  collaborator,
}: {
  femo: FemoEvaluation
  collaborator: Collaborator
}) {
  const h = femo.hcu077
  const go = h?.ginecoObstetricos
  const rm = h?.reproductivosMasculinos
  const familiares = (h?.antecedentesFamiliaresTipos ?? [])
    .map(id => HCU077_ANT_FAMILIARES.find(f => f.id === id)?.label)
    .filter(Boolean)

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
      <Card title="C. Clínicos y quirúrgicos">
        {h?.antecedentesClinicosLista && h.antecedentesClinicosLista.length > 0 ? (
          <ul className="list-disc pl-4">
            {h.antecedentesClinicosLista.map((a, i) => (
              <li key={i}>
                {a.descripcion}
                {a.anio && ` (${a.anio})`}
                {a.observacion && <span style={{ color: 'var(--muted-foreground)' }}> — {a.observacion}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p>{femo.antecedentesClinicos || 'Sin registro.'}</p>
        )}
        {h?.antecedentesQuirurgicosLista && h.antecedentesQuirurgicosLista.length > 0 ? (
          <ul className="list-disc pl-4" style={{ color: 'var(--muted-foreground)' }}>
            {h.antecedentesQuirurgicosLista.map((a, i) => (
              <li key={i}>
                Qx: {a.descripcion}
                {a.anio && ` (${a.anio})`}
                {a.observacion && ` — ${a.observacion}`}
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ color: 'var(--muted-foreground)' }}>
            Qx: {femo.antecedentesQuirurgicos || 'Sin registro.'}
          </p>
        )}
        <p style={{ color: 'var(--muted-foreground)' }}>Alergias: {collaborator.alergias || 'Ninguna'}</p>
      </Card>

      {go && (
        <Card title="C. Gineco-obstétricos">
          <p>
            Menarquía {go.menarquia || '—'} · Ciclos {go.ciclos || '—'} · FUM {go.fum || '—'}
          </p>
          <p>
            G{go.gestas || 0} P{go.partos || 0} C{go.cesareas || 0} A{go.abortos || 0} · Hijos vivos{' '}
            {go.hijosVivos || 0}
          </p>
          {go.planificacion && (
            <p>
              Planificación: {go.planificacion === 'SI' ? go.planificacionTipo || 'Sí' : 'No'}
            </p>
          )}
          {examenPrevio('Papanicolaou', go.papanicolaou)}
          {examenPrevio('Colposcopía', go.colposcopia)}
          {examenPrevio('Eco mamario', go.ecoMamario)}
          {examenPrevio('Mamografía', go.mamografia)}
        </Card>
      )}

      {rm && (
        <Card title="C. Reproductivos masculinos">
          {examenPrevio('Antígeno prostático', rm.antigenoProstatico)}
          {examenPrevio('Eco prostático', rm.ecoProstatico)}
          <p>
            Planificación: {rm.planificacion === 'SI' ? rm.planificacionTipo || 'Sí' : rm.planificacion === 'NO' ? 'No' : '—'}
            {' · '}Hijos vivos {rm.hijosVivos || 0}
          </p>
        </Card>
      )}

      <Card title="C. Hábitos tóxicos">
        {h ? (
          <>
            {consumo('Tabaco', h.consumos.tabaco)}
            {consumo('Alcohol', h.consumos.alcohol)}
            {consumo('Otras drogas', h.consumos.otrasDrogas)}
          </>
        ) : (
          <p>
            Tabaco: {femo.habitosToxicos.tabaco} · Alcohol: {femo.habitosToxicos.alcohol} · Otras:{' '}
            {femo.habitosToxicos.otrasDrogas}
          </p>
        )}
      </Card>

      <Card title="C. Estilo de vida">
        <p>
          <strong>Actividad física:</strong> {femo.actividadFisica || 'Sin registro.'}
        </p>
        <p>
          <strong>Medicación habitual:</strong> {femo.medicacionHabitual || 'Ninguna.'}
        </p>
      </Card>

      <Card title="D. Empleos anteriores">
        {h && h.empleosAnteriores.length > 0 ? (
          h.empleosAnteriores.map((e, i) => (
            <p key={i}>
              <strong>{e.empresa || 'Empresa'}</strong> · {e.puesto} · {e.tiempoMeses || '?'} meses
              {e.riesgos.length > 0 ? ` · Riesgos: ${e.riesgos.join(', ')}` : ''}
            </p>
          ))
        ) : (
          <p>{femo.empleosAnteriores || 'Sin empleos anteriores registrados.'}</p>
        )}
      </Card>

      <Card title="D. Accidentes de trabajo">
        {calificacion(h?.accidenteTrabajo, femo.accidentesLaboralesPrevios)}
      </Card>

      <Card title="D. Enfermedades profesionales">
        {calificacion(h?.enfermedadProfesional, femo.enfermedadesProfesionalesPrevias)}
      </Card>

      <Card title="E. Antecedentes familiares">
        {familiares.length > 0 && <p className="font-bold">{familiares.join(' · ')}</p>}
        <p>{femo.antecedentesFamiliares || 'Sin registro.'}</p>
      </Card>

      {h && (h.actividadesExtraLaborales || h.discapacidad.tiene || h.lateralidad) && (
        <Card title="A / G. Datos adicionales">
          {h.lateralidad && <p>Lateralidad: {h.lateralidad}</p>}
          {h.discapacidad.tiene && (
            <p>
              Discapacidad:{' '}
              {h.discapacidad.tiene === 'SI'
                ? `${h.discapacidad.tipo || 'Sí'}${h.discapacidad.porcentaje ? ` (${h.discapacidad.porcentaje}%)` : ''}`
                : 'No'}
            </p>
          )}
          {h.actividadesExtraLaborales && <p>Extra laborales: {h.actividadesExtraLaborales}</p>}
        </Card>
      )}
    </div>
  )
}
