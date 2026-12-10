import { useState } from 'react'
import type { TrainingCompletion } from '../types/models'
import { formatDateKey } from '../utils/dates'
import { ConfirmButton } from './ConfirmButton'
import { MediaGrid } from './MediaGrid'

const PREVIEW = 5

/** Exercícios avulsos, do mais recente ao mais antigo. */
export function FreeExerciseList({
  items,
  busy,
  onDelete,
}: {
  items: TrainingCompletion[]
  busy?: boolean
  /** Só o próprio atleta pode excluir. */
  onDelete?: (item: TrainingCompletion) => void
}) {
  const [all, setAll] = useState(false)
  const visible = all ? items : items.slice(0, PREVIEW)

  return (
    <div className="card stack">
      <ul className="history-list">
        {visible.map((c) => (
          <li key={c.id} className="history-item stack">
            <div className="history-head">
              <strong>{c.title || 'Exercício avulso'}</strong>
              <span className="muted small">{formatDateKey(c.dateKey)}</span>
            </div>
            {c.details && <p className="small">{c.details}</p>}
            {c.athleteNotes && <p className="muted small">{c.athleteNotes}</p>}
            <MediaGrid urls={c.mediaUrls} />
            {onDelete && (
              <div className="btn-row">
                <ConfirmButton
                  label="Excluir"
                  confirmLabel="Excluir registro?"
                  disabled={busy}
                  onConfirm={() => onDelete(c)}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {items.length > PREVIEW && (
        <button type="button" className="btn-ghost" onClick={() => setAll(!all)}>
          {all ? 'Mostrar menos' : `Ver todos (${items.length})`}
        </button>
      )}
    </div>
  )
}
