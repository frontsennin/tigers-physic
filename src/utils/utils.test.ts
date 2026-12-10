import { describe, expect, it } from 'vitest'
import type { PerformanceAnalysis, Training, TrainingCompletion } from '../types/models'
import { buildAnalysisSeries, niceTicks } from './analysisSeries'
import {
  dailyPointsFor,
  findCompletion,
  isScheduledOn,
  resolveCompletionDateKey,
  weekAdherence,
} from './completions'
import { startOfWeekMonday, weekDays } from './dates'
import { friendlyError } from './errors'
import { hasInvalidDecimal, parseDecimal } from './numbers'
import { cleanExercises, exerciseSummary, isFreeExercise, isSelfMade, parseExercises } from './ownTraining'
import { EMPTY_TRAINING_FORM, fieldsFromTraining, valuesFromFields } from './trainingForm'

const at = (y: number, m: number, d: number, h = 12) =>
  new Date(y, m - 1, d, h).getTime()

function completion(p: Partial<TrainingCompletion>): TrainingCompletion {
  return {
    id: 'c',
    trainingId: 't',
    userId: 'u',
    dateKey: '2026-12-09',
    completed: true,
    completedAt: null,
    mediaUrls: [],
    athleteNotes: null,
    updatedAt: 0,
    ...p,
  }
}

function training(p: Partial<Training>): Training {
  return {
    id: 't',
    userId: 'u',
    title: 'Agachamento',
    description: '',
    scheduledAt: 0,
    weekday: 1,
    dateKey: '2026-12-01',
    linkedCategories: [],
    trainingWeekdays: [1, 3, 5],
    createdBy: 'coach',
    createdAt: at(2026, 11, 1),
    ...p,
  }
}

describe('números', () => {
  it('aceita vírgula e ponto', () => {
    expect(parseDecimal('4,85')).toBe(4.85)
    expect(parseDecimal(' 4.85 ')).toBe(4.85)
    expect(parseDecimal('-2')).toBe(-2)
  })
  it('recusa o que não é número', () => {
    for (const v of ['', 'abc', '4,8,5', '1e5', '84 kg']) {
      expect(parseDecimal(v)).toBeNull()
    }
    expect(hasInvalidDecimal(['', '4,8'])).toBe(false)
    expect(hasInvalidDecimal(['84 kg'])).toBe(true)
  })
})

describe('semana', () => {
  it('começa na segunda, inclusive no domingo', () => {
    expect(startOfWeekMonday(new Date(2026, 11, 13, 10)).getDate()).toBe(7)
    expect(startOfWeekMonday(new Date(2026, 11, 7, 0)).getDate()).toBe(7)
  })
  it('lista seg→dom', () => {
    const days = weekDays(new Date(2026, 11, 10))
    expect(days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(days[0].dateKey).toBe('2026-12-07')
    expect(days[6].dateKey).toBe('2026-12-13')
  })
})

describe('execuções por dia', () => {
  it('documento antigo usa a data do check', () => {
    expect(
      resolveCompletionDateKey({ completedAt: at(2026, 12, 7), updatedAt: at(2026, 12, 9) }),
    ).toBe('2026-12-07')
    expect(
      resolveCompletionDateKey({ dateKey: '2026-12-01', completedAt: at(2026, 12, 7), updatedAt: 0 }),
    ).toBe('2026-12-01')
  })

  it('feito na segunda não aparece feito na quarta', () => {
    const list = [completion({ dateKey: '2026-12-07' })]
    expect(findCompletion(list, 't', '2026-12-07')?.completed).toBe(true)
    expect(findCompletion(list, 't', '2026-12-09')).toBeNull()
  })

  it('não conta dias antes de o treino existir', () => {
    const t = training({ createdAt: at(2026, 12, 9) })
    expect(isScheduledOn(t, { dateKey: '2026-12-07', weekday: 1 })).toBe(false)
    expect(isScheduledOn(t, { dateKey: '2026-12-09', weekday: 3 })).toBe(true)
  })
})

describe('pontos do dia', () => {
  it('anotar em treino pendente não apaga os pontos de outro feito', () => {
    const list = [
      completion({ trainingId: 'a' }),
      completion({ trainingId: 'b', completed: false, athleteNotes: 'dor' }),
    ]
    expect(dailyPointsFor(list, '2026-12-09')).toBe(5)
  })
  it('mídia só vale em treino concluído', () => {
    expect(dailyPointsFor([completion({ mediaUrls: ['x'] })], '2026-12-09')).toBe(10)
    expect(
      dailyPointsFor([completion({ completed: false, mediaUrls: ['x'] })], '2026-12-09'),
    ).toBe(0)
  })
  it('não soma outro dia', () => {
    expect(dailyPointsFor([completion({})], '2026-12-10')).toBe(0)
  })
})

describe('aderência', () => {
  const wednesday = new Date(2026, 11, 9, 10)
  it('hoje só entra depois de feito', () => {
    const monday = completion({ dateKey: '2026-12-07' })
    expect(weekAdherence([training({})], [monday], wednesday)).toEqual({ done: 1, due: 1 })
    expect(
      weekAdherence([training({})], [monday, completion({})], wednesday),
    ).toEqual({ done: 2, due: 2 })
  })
  it('dia perdido conta como previsto', () => {
    expect(weekAdherence([training({})], [], wednesday)).toEqual({ done: 0, due: 1 })
  })
})

describe('evolução', () => {
  const analysis = (p: Partial<PerformanceAnalysis>): PerformanceAnalysis => ({
    id: String(Math.random()),
    userId: 'u',
    category: 'velocidade',
    measureKind: 'time',
    unit: 's',
    protocol: '40 jardas',
    createdBy: 'coach',
    createdAt: 1,
    ...p,
  })
  it('não mistura protocolos e ordena por data', () => {
    const s = buildAnalysisSeries([
      analysis({ valueNumber: 4.8, createdAt: 2 }),
      analysis({ valueNumber: 5, createdAt: 1, protocol: ' 40 Jardas ' }),
      analysis({ valueNumber: 1.7, protocol: '10 m' }),
    ])
    expect(s).toHaveLength(1)
    expect(s[0].points.map((p) => p.value)).toEqual([5, 4.8])
    expect(s[0].lowerIsBetter).toBe(true)
  })
  it('ignora NaN de registros antigos', () => {
    expect(
      buildAnalysisSeries([analysis({ valueNumber: NaN }), analysis({ valueNumber: 5 })]),
    ).toEqual([])
  })
  it('escala contém os extremos, mesmo com valores iguais', () => {
    for (const [a, b] of [[4.62, 5.1], [80, 80], [0, 0], [-3, 12]]) {
      const t = niceTicks(a, b)
      expect(t[0]).toBeLessThanOrEqual(a)
      expect(t[t.length - 1]).toBeGreaterThanOrEqual(b)
      expect(t.length).toBeGreaterThan(1)
    }
  })
})

describe('formulário de treino', () => {
  it('editar e salvar sem mudar preserva a prescrição', () => {
    const values = valuesFromFields({
      ...EMPTY_TRAINING_FORM,
      name: 'Sprint 20 m',
      objective: 'aceleração',
      rest: '90 s',
      weekdays: [5, 1],
    })
    const again = valuesFromFields(fieldsFromTraining(training({ ...values })))
    expect(again).toEqual(values)
    expect(values.trainingWeekdays).toEqual([1, 5])
  })
})

describe('erros', () => {
  it('traduz códigos e nunca mostra texto técnico', () => {
    expect(friendlyError({ code: 'auth/wrong-password' }, 'x')).toBe('E-mail ou senha incorretos.')
    expect(friendlyError(new Error('Firebase: boom'), 'Falhou.')).toBe('Falhou.')
  })
})

describe('treino do atleta', () => {
  it('distingue treino próprio de prescrito', () => {
    expect(isSelfMade(training({ createdBy: 'u' }))).toBe(true)
    expect(isSelfMade(training({}))).toBe(false)
  })
  it('descarta linhas vazias e resume o exercício', () => {
    const list = cleanExercises([
      { name: ' Supino ', sets: '4', reps: '10', load: '40 kg' },
      { name: '  ', sets: '4', reps: '', load: '' },
    ])
    expect(list).toHaveLength(1)
    expect(exerciseSummary(list[0])).toBe('4 × 10 · 40 kg')
    expect(exerciseSummary({ name: 'Prancha', sets: '', reps: '30 s', load: '' })).toBe('30 s')
  })
  it('tolera dados malformados', () => {
    expect(parseExercises('x')).toBeUndefined()
    expect(parseExercises([null, {}, { name: 'Corrida' }])).toEqual([
      { name: 'Corrida', sets: '', reps: '', load: '' },
    ])
  })
  it('exercício avulso vale pontos no dia em que foi feito', () => {
    const free = completion({ trainingId: 'avulso', title: 'Corrida' })
    expect(isFreeExercise(free)).toBe(true)
    expect(dailyPointsFor([free], '2026-12-09')).toBe(5)
    expect(dailyPointsFor([{ ...free, mediaUrls: ['x'] }], '2026-12-09')).toBe(10)
    expect(dailyPointsFor([free], '2026-12-10')).toBe(0)
  })
})
