import { type FormEvent, useCallback, useEffect, useState } from 'react'
import {
  addAnalysis,
  deleteAnalysis,
  listAnalysesForUser,
  updateAnalysis,
  type AnalysisInput,
} from '../services/db'
import {
  ANALYSIS_CATEGORIES,
  MEASURE_KIND_OPTIONS,
  type AnalysisCategory,
  type MeasureKind,
  type PerformanceAnalysis,
} from '../types/models'
import {
  analysisCategoryLabel,
  formatAnalysisMeasure,
} from '../utils/analysisDisplay'
import { friendlyError } from '../utils/errors'
import { parseDecimal } from '../utils/numbers'
import { ConfirmButton } from './ConfirmButton'
import { EvolutionChart } from './EvolutionChart'
import { Select } from './Select'

export function AthleteAnalyses({
  uid,
  coach,
}: {
  uid: string
  /** Preenchido só quando quem vê é preparador. */
  coach: { uid: string; name: string } | null
}) {
  const [list, setList] = useState<PerformanceAnalysis[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** 'new' ou o id da análise em edição. */
  const [editing, setEditing] = useState<string | null>(null)

  const load = useCallback(
    () =>
      listAnalysesForUser(uid)
        .then(setList)
        .catch((e) => setErr(friendlyError(e, 'Erro ao carregar análises.'))),
    [uid],
  )

  useEffect(() => {
    void load()
  }, [load])

  async function remove(id: string) {
    setErr(null)
    setBusy(true)
    try {
      await deleteAnalysis(id)
      await load()
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível excluir a análise.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="stack-lg">
      <div className="card stack">
        <div className="btn-row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Análises</h3>
          {coach && editing == null && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setEditing('new')}
            >
              Criar nova
            </button>
          )}
        </div>
        <p className="muted small">
          Histórico de medições e protocolos do atleta.
        </p>
      </div>

      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      {coach && editing === 'new' && (
        <AnalysisForm
          title="Nova análise"
          submitLabel="Registrar análise"
          onCancel={() => setEditing(null)}
          onSubmit={async (input) => {
            await addAnalysis({
              ...input,
              userId: uid,
              createdBy: coach.uid,
              createdByName: coach.name || undefined,
            })
            setEditing(null)
            await load()
          }}
        />
      )}

      {list && <EvolutionChart rows={list} />}

      {list == null ? (
        !err && <p className="muted">Carregando análises…</p>
      ) : list.length === 0 ? (
        <p className="muted small">Nenhuma análise registrada ainda.</p>
      ) : (
        <ul className="analysis-list">
          {list.map((a) =>
            editing === a.id ? (
              <li key={a.id}>
                <AnalysisForm
                  title="Editar análise"
                  submitLabel="Salvar alterações"
                  initial={a}
                  onCancel={() => setEditing(null)}
                  onSubmit={async (input) => {
                    await updateAnalysis(a.id, input)
                    setEditing(null)
                    await load()
                  }}
                />
              </li>
            ) : (
              <li key={a.id} className="analysis-item">
                <div className="analysis-head">
                  <strong>{analysisCategoryLabel(a.category)}</strong>
                  <span className="muted small">
                    {new Date(a.createdAt).toLocaleString('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div className="mono small">{formatAnalysisMeasure(a)}</div>
                {a.protocol && (
                  <p className="muted small">Protocolo: {a.protocol}</p>
                )}
                {a.notes && <p className="small">{a.notes}</p>}
                {coach && (
                  <div className="btn-row item-actions">
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy}
                      onClick={() => setEditing(a.id)}
                    >
                      Editar
                    </button>
                    <ConfirmButton
                      label="Excluir"
                      confirmLabel="Excluir análise?"
                      disabled={busy}
                      onConfirm={() => void remove(a.id)}
                    />
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}

function AnalysisForm({
  title,
  submitLabel,
  initial,
  onSubmit,
  onCancel,
}: {
  title: string
  submitLabel: string
  initial?: PerformanceAnalysis
  onSubmit: (input: AnalysisInput) => Promise<void>
  onCancel: () => void
}) {
  const [category, setCategory] = useState<AnalysisCategory>(
    initial?.category ?? 'velocidade',
  )
  const [measureKind, setMeasureKind] = useState<MeasureKind>(
    initial?.measureKind ?? 'time',
  )
  const [valueNumber, setValueNumber] = useState(
    initial?.valueNumber != null
      ? String(initial.valueNumber).replace('.', ',')
      : '',
  )
  const [valueText, setValueText] = useState(initial?.valueText ?? '')
  const [unit, setUnit] = useState(initial?.unit ?? '')
  const [protocol, setProtocol] = useState(initial?.protocol ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  function changeCategory(next: AnalysisCategory) {
    setCategory(next)
    const meta = ANALYSIS_CATEGORIES.find((c) => c.id === next)
    if (meta) setMeasureKind(meta.suggestedMeasure)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const number = valueNumber.trim() ? parseDecimal(valueNumber) : null
    if (valueNumber.trim() && number == null) {
      setErr('Valor numérico inválido. Use apenas números, ex.: 4,85.')
      return
    }
    if (number == null && !valueText.trim()) {
      setErr('Informe um valor numérico ou em texto.')
      return
    }
    setErr(null)
    setBusy(true)
    try {
      await onSubmit({
        category,
        measureKind,
        valueNumber: number ?? undefined,
        valueText: valueText.trim() || undefined,
        unit: unit.trim() || undefined,
        protocol: protocol.trim() || undefined,
        notes: notes.trim() || undefined,
      })
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível salvar a análise.'))
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="btn-row" style={{ justifyContent: 'space-between' }}>
        <h4 style={{ margin: 0 }}>{title}</h4>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>
      <div className="field">
        <span>Categoria</span>
        <Select
          ariaLabel="Categoria"
          value={category}
          onChange={changeCategory}
          options={ANALYSIS_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
          disabled={busy}
        />
      </div>
      <p className="muted small">
        {ANALYSIS_CATEGORIES.find((x) => x.id === category)?.hint}
      </p>
      <div className="field">
        <span>Tipo de medida</span>
        <Select
          ariaLabel="Tipo de medida"
          value={measureKind}
          onChange={setMeasureKind}
          options={MEASURE_KIND_OPTIONS}
          disabled={busy}
        />
      </div>
      <div className="two-col">
        <label className="field">
          <span>Valor numérico</span>
          <input
            inputMode="decimal"
            value={valueNumber}
            onChange={(e) => setValueNumber(e.target.value)}
            placeholder="Ex.: 4,85"
          />
        </label>
        <label className="field">
          <span>Unidade</span>
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="s, kg, m…"
          />
        </label>
      </div>
      <label className="field">
        <span>Valor em texto (opcional)</span>
        <input value={valueText} onChange={(e) => setValueText(e.target.value)} />
      </label>
      <label className="field">
        <span>Protocolo / teste aplicado</span>
        <input
          value={protocol}
          onChange={(e) => setProtocol(e.target.value)}
          placeholder="Ex.: 40 jardas"
        />
      </label>
      <p className="muted small">
        Repita a unidade e o protocolo nas próximas medições para acompanhar a
        evolução no gráfico.
      </p>
      <label className="field">
        <span>Observações</span>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}
      <button className="btn-primary" type="submit" disabled={busy}>
        {busy ? 'Salvando…' : submitLabel}
      </button>
    </form>
  )
}
