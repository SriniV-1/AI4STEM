# Cost per accepted lesson

This offline tool summarizes an existing, authorized export. It never calls a model,
reads the app database or grades lesson text. The Gemini planner and critic in
`src/services/geminiService.ts` do not supply these measurements on their own.

Run from the project root with Node 20 or later. No package installation is needed.

```sh
npm run test:lessons
npm run --silent eval:lessons < /private/path/counters.json
```

Keep the input outside the repository. Only use approved, de-identified counters.
Omit names, lesson text, prompts, model weights, credentials and logs. The report
retains system, hardware, task set and rubric labels. Use public aliases and review
small subgroup counts before sharing. Obtain separate approval for publication.

## Prepare one JSON object

See [fixture()](lessons.test.mjs) for a complete synthetic input shape.
All fields are required. Identifiers are 1–64 letters, digits, dots, underscores
or hyphens. Use one source type per comparison.

| Scope | Fields and meaning |
| --- | --- |
| Root | `source` is `synthetic` or `recorded`. Supply a versioned `taskSet`, a positive `maxAttempts` per lesson including the first attempt, `tasks` and at least two `runs`. |
| Each task | Unique `id` and preassigned `difficulty` of `standard` or `hard`. Include at least one hard task. |
| Each run | Unique `system` version, `hardware` configuration (use `provider-undisclosed` when appropriate), maximum `batchSize`, versioned `rubric`, inclusive numeric `threshold` from 0 to 100 and `lessons`. |
| Each lesson | One manifest `id` and a nonempty chronological `attempts` array. Include every task exactly once per run even if all attempts failed. Stop at first acceptance. |
| Each attempt | `batch` identifies a dispatch within the run. `score` is the reviewed 0–100 grade or JSON `null` for an execution failure. Supply nonnegative integer `inputTokens`, `outputTokens`, `elapsedMs` and `costMicros` (millionths of one USD). |

Freeze task inputs, difficulty, rubric, threshold and retry policy before collection.
Have reviewers score completed work without seeing system labels. A missing review
is incomplete data. The tool checks ID coverage and shared scoring parameters.
It cannot verify which prompts reviewers saw or whether exports are complete.

Include planning, generation, criticism and revisions in each attempt's totals.
Use a consistent cost boundary across runs. Allocate shared batch charges once
across participating attempts and reconcile the sum to billed usage. Document
the rate date, hardware configuration and allocation rule with the approved export.
Exclude human grading time from latency. Measure each interval through completion
or failure, including queue time and retry waits once.

## Read the report

Each run has `overall` and `hard` aggregates. The hard subset overlaps the total.
Acceptance rate is accepted lessons divided by all assigned lessons. The report
retains both counts. Cost per accepted lesson divides **all** attempt spending,
including rejected work and execution failures, by accepted lessons. It is
`null` with zero acceptances. Retries count attempts beyond the first per lesson.

Latency uses nearest-rank p50 and p95 in milliseconds over all lessons, summing
attempt intervals through acceptance or final failure. Batch counts are distinct
dispatches touching that subset. Interpret tails alongside the reported lesson count.
