# Funcionalidades

## Dashboard (`/`)

- Saudação e tiles para **Treinos**, **Minhas análises** (se não for preparador), **Atletas** (gestão), **Perfil**.

## Treinos — atleta (`/treinos`)

- Lista treinos do utilizador logado com prescrição resumida, estado de **hoje** e progresso da semana (ex.: 1 de 3).
- Secções **Treino do dia** (hoje ∈ `trainingWeekdays`) e **Próximos treinos**, pela próxima ocorrência.
- Cards de “hoje” com estilo destacado (CSS `training-schedule-section--today`, `training-row--today-highlight`).

## Treino do próprio atleta

- **Montar meu treino** (`/treinos?novo=treino`): nome, dias e lista de exercícios. Grava em `trainings` com `createdBy == userId`; o atleta edita e exclui no detalhe e pode dar o check em qualquer dia.
- **Registrar exercício** (`/treinos?novo=exercicio`): exercício avulso com data e foto opcional. Grava em `trainingCompletions` com `trainingId: 'avulso'`.
- Os dois valem pontos no ranking (no próprio dia), mas não entram na aderência, que mede só o prescrito. A comissão vê ambos.

## Treinos — comissão (`/treinos`)

- Aba **Atletas**: semana de cada atleta, com aderência (feitos ÷ previstos até agora).
- Aba **Catálogo** (preparador): modelos de treino.

## Treino — detalhe (`/treinos/:id`)

- Acesso: dono do treino (`userId`) ou gestão.
- Hero com título, dias, foco (categorias).
- Prescrição estruturada, descrição em texto, check **Marcar como realizado** segundo `canMarkTrainingFromPlan` (`src/utils/dates.ts`): com `trainingWeekdays`, só nos dias prescritos; senão regra por `scheduledAt`.
- O check vale para o dia; execuções anteriores ficam no **Histórico**.
- Upload de fotos/vídeo para Storage e URLs em `trainingCompletions`.

## Análises — próprio utilizador (`/analises`)

- Lista `listAnalysesForUser(auth.uid)` com nome de quem registou (`createdByName`).
- **Gráfico de evolução** quando há 2+ medições com mesma categoria, tipo, unidade e protocolo (`utils/analysisSeries.ts`).
- Não mostrar link na bottom nav para **preparador** (usa ficha do atleta).

## Atletas (`/atletas`, `/atletas/:uid`)

- Lista de perfis (`listProfiles`).
- Detalhe: metadados (gestão), **análises** (gráfico, lista e, para preparador, criar/editar/excluir), **treinos prescritos** (lista e, para preparador, criar/editar/excluir com catálogo de exercícios, dias da semana, prescrição, vínculo a categorias).

## Catálogo de exercícios

- `src/data/workoutCatalog/` — presets, `ExerciseSearchSelect`, `composeTrainingDescriptionForSave` para texto persistido em `description`.

## Perfil (`/perfil`)

- Dados do utilizador e setores (evolução conforme regras de negócio).
