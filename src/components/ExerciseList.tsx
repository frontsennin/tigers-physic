import type { TrainingExercise } from '../types/models'
import { exerciseSummary } from '../utils/ownTraining'

export function ExerciseList({ exercises }: { exercises: TrainingExercise[] }) {
  return (
    <ol className="exercise-list">
      {exercises.map((e, i) => (
        <li key={`${i}-${e.name}`}>
          <span>{e.name}</span>
          <span className="muted">{exerciseSummary(e)}</span>
        </li>
      ))}
    </ol>
  )
}
