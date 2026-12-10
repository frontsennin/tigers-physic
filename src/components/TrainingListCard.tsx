import { useNavigate } from 'react-router-dom'
import { modeLabelShort, weekdaysToShort } from '../data/workoutCatalog'
import {
  ANALYSIS_CATEGORIES,
  type Training,
  type TrainingCompletion,
} from '../types/models'
import { trainingWeekdaysOf } from '../utils/completions'
import { isImageUrl } from '../utils/media'
import { isSelfMade } from '../utils/ownTraining'
import { ExerciseList } from './ExerciseList'

export type TrainingListRow = {
  training: Training
  /** Execução de hoje, se houver. */
  today: TrainingCompletion | null
  /** Dias previstos na semana e quantos já foram feitos. */
  weekDone: number
  weekTotal: number
}

function truncate(s: string, max: number): string {
  const t = s.trim()
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`
}

function clean(v: unknown): string | null {
  const s = String(v ?? '').trim()
  return !s || ['-', '—', 'null', 'undefined'].includes(s.toLowerCase())
    ? null
    : s
}

export function TrainingListCard({
  row,
  isToday = false,
}: {
  row: TrainingListRow
  isToday?: boolean
}) {
  const navigate = useNavigate()
  const { training: t, today, weekDone, weekTotal } = row
  const rx = t.prescription
  const done = Boolean(today?.completed)

  const dayChips = weekdaysToShort(trainingWeekdaysOf(t)).split(', ')
  const focus = t.linkedCategories.map(
    (c) => ANALYSIS_CATEGORIES.find((x) => x.id === c)?.label ?? c,
  )
  const showLoad = rx && rx.mode !== 'time' && rx.mode !== 'skill'
  const stats = [
    { label: 'Séries', value: clean(rx?.sets) },
    { label: 'Reps / tempo', value: clean(rx?.repsOrDuration) },
    { label: 'Carga', value: showLoad ? clean(rx.loadNote) : null },
    { label: 'RPE', value: clean(rx?.rpeTarget) },
  ].filter((s) => s.value)

  const media = today?.mediaUrls ?? []
  const thumb = media.find(isImageUrl)
  const notes = today?.athleteNotes?.trim()

  return (
    <div
      className={
        isToday
          ? 'training-row training-row--rich training-row--today-highlight'
          : 'training-row training-row--rich'
      }
    >
      <div className="training-row-inner">
        <div className="training-card-head">
          <strong className="training-card-title">{t.title}</strong>
          {isToday && (
            <span className={done ? 'pill pill-done' : 'pill pill-pending'}>
              {done ? 'Feito' : 'A fazer'}
            </span>
          )}
        </div>

        <div className="training-card-chips">
          {dayChips.map((d) => (
            <span key={d} className="pill pill-day">
              {d.trim()}
            </span>
          ))}
          {isSelfMade(t) && <span className="pill pill-soft">Meu treino</span>}
          <span className="training-card-meta-hint">
            {weekDone} de {weekTotal} nesta semana
          </span>
        </div>

        {t.exercises ? (
          <ExerciseList exercises={t.exercises} />
        ) : rx ? (
          <>
            {stats.length > 0 && (
              <div className="training-card-stats" aria-label="Resumo do treino">
                {stats.map((s) => (
                  <div key={s.label} className="training-stat">
                    <div className="training-stat-label">{s.label}</div>
                    <div className="training-stat-value">{s.value}</div>
                  </div>
                ))}
              </div>
            )}
            <p className="training-card-mode">
              {modeLabelShort(rx.mode)}
              {rx.restBetweenSets && (
                <span className="training-card-meta-hint">
                  {' '}
                  · desc. {rx.restBetweenSets}
                </span>
              )}
              {rx.equipment && (
                <span className="training-card-meta-hint"> · {rx.equipment}</span>
              )}
            </p>
            {rx.objective && (
              <p className="training-card-objective">
                {truncate(rx.objective, 100)}
              </p>
            )}
          </>
        ) : (
          <p className="training-card-objective muted small">
            {truncate(
              t.description?.trim() || 'Abra para ver detalhes do treino.',
              130,
            )}
          </p>
        )}

        {media.length > 0 && (
          <div className={thumb ? 'training-media' : 'training-media training-media--badge'}>
            {thumb && (
              <img
                className="training-media-thumb"
                src={thumb}
                alt="Prévia da mídia anexada"
                loading="lazy"
                decoding="async"
              />
            )}
            <span className="pill pill-soft pill-tiny">Mídia anexada</span>
          </div>
        )}

        {notes && (
          <p className="training-athlete-notes" aria-label="Observações do atleta">
            {truncate(notes, 110)}
          </p>
        )}

        {focus.length > 0 && (
          <div className="training-card-chips training-card-chips--focus">
            {focus.map((label) => (
              <span key={label} className="pill pill-soft pill-tiny">
                {label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="training-card-footer">
        <button
          type="button"
          className="btn-primary training-card-cta"
          onClick={() => navigate(`/treinos/${t.id}`)}
          aria-label={`Acessar treino: ${t.title}`}
        >
          Acessar treino
        </button>
      </div>
    </div>
  )
}
