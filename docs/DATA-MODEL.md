# Modelo de dados (Firestore + Storage)

Convenção: timestamps no Firestore como `serverTimestamp()` ou `Timestamp`; o código converte para `number` (ms) em `mapTrainingDoc` / leituras.

## Coleção `profiles/{uid}`

| Campo | Tipo | Notas |
|-------|------|--------|
| `email` | string | |
| `displayName` | string | |
| `role` | string | Valores esperados: `admin`, `coordenador`, `preparador`, `jogador`. Na leitura, `normalizeUserRole` corrige sinónimos (`atleta`, etc.). |
| `sectors` | array | Setores do atleta: `QB`, `DL`, `OL`, `WR`, `RB` |
| `createdAt`, `updatedAt` | timestamp | |

## Coleção `analyses/{id}`

| Campo | Tipo | Notas |
|-------|------|--------|
| `userId` | string | Atleta analisado |
| `category` | string | Uma de `ANALYSIS_CATEGORIES` em `models.ts` |
| `measureKind` | string | `time`, `weight`, `distance`, `reps`, `score`, `custom` |
| `valueNumber` | number | Opcional |
| `valueText`, `unit`, `protocol`, `notes` | string | Opcionais |
| `createdBy` | string | `uid` do preparador que registou |
| `createdByName` | string | Opcional — nome de quem registou (o atleta não lê o perfil da comissão) |
| `createdAt` | timestamp | |

**Leitura:** `listAnalysesForUser(userId)` — query só com `where('userId', '==', userId)`; ordenação `createdAt` descendente feita **em memória** após o `getDocs` (evita índice composto obrigatório).

**Escrita:** preparador cria; preparador ou admin corrige/exclui (`addAnalysis`, `updateAnalysis`, `deleteAnalysis`). `userId`, `createdBy` e `createdAt` não mudam.

## Coleção `trainings/{id}`

| Campo | Tipo | Notas |
|-------|------|--------|
| `userId` | string | Atleta |
| `title` | string | Nome do exercício / treino |
| `description` | string | Texto longo (inclui descrição composta da prescrição) |
| `linkedCategories` | array de strings | Categorias de análise ligadas ao foco |
| `scheduledAt` | number ou timestamp | Legado / fallback de calendário |
| `weekday`, `dateKey` | número / string | Redundância para filtros |
| `trainingWeekdays` | array de inteiros 0–6 | Dias em que o atleta deve treinar (0=domingo … 6=sábado) |
| `createdBy` | string | Preparador |
| `createdAt` | timestamp | |
| `presetId` | string | Opcional — id do preset do catálogo |
| `prescription` | map | Opcional — ver tipo `TrainingPrescription` em `models.ts` (modo, séries, reps, carga, dias sugeridos, descanso, RPE, equipamento, notas) |
| `exercises` | array de maps | Só em treinos montados pelo atleta: `{ name, sets, reps, load }` (strings) |

**Importante:** não gravar chaves com valor `undefined` dentro de `prescription` (o `addTraining` passa o payload por `omitUndefinedDeep`).

## Coleção `trainingCompletions/{trainingId_userId_dateKey}`

Uma execução por treino **por dia**. Leitura: `listCompletionsForUser` / `listCompletionsForTraining`; escrita: `saveCompletion`.

| Campo | Tipo | Notas |
|-------|------|--------|
| `trainingId`, `userId` | string | |
| `dateKey` | string | `yyyy-MM-dd` do dia da execução |
| `completed` | bool | |
| `completedAt` | timestamp ou null | Só muda quando o check muda |
| `mediaUrls` | array de strings | URLs do Storage |
| `athleteNotes` | string ou null | |
| `updatedAt` | timestamp | |

**Exercícios avulsos** têm id `avulso_userId_{aleatório}`, `trainingId: 'avulso'` e os campos `title` (o que fez) e `details` (quanto).

**Documentos antigos** têm id `trainingId_userId`, sem `dateKey`: o dia é deduzido de `completedAt` (ou `updatedAt`) em `resolveCompletionDateKey`.

## Coleção `dailyPoints/{userId_dateKey}`

Pontos do ranking, recalculados a partir de **todos** os treinos do dia (`dailyPointsFor`): 5 se algum foi concluído, 10 se algum concluído tem mídia; sem nenhum, o documento é apagado. As regras só aceitam escrita no dia corrente.

## Storage

- Caminho: `evidence/{userId}/{trainingId}/{timestamp}_{nomeSeguro}`
- Regras: escrita só pelo próprio `userId`; leitura pelo dono ou gestão.

## Índices (`firestore.indexes.json`)

- Índice composto opcional em `analyses` para queries futuras com `orderBy('createdAt')` no servidor.
- `trainings` com `where('userId')` sem `orderBy` no Firestore na listagem atual — ordenação por `createdAt` no cliente em `listTrainingsForUser`.
