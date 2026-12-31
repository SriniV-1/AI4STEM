// Aggregate de-identified counters only. No dependency on the app or model SDK.
function check(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, names) {
  check(value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k)),
    "Expected only these fields: " + names.join(", "));
}

function label(value) {
  check(typeof value === "string" && /^[a-zA-Z0-9_.-]{1,64}$/.test(value),
    "Use short public identifiers");
}

function counter(value, min = 0) {
  check(Number.isSafeInteger(value) && value >= min, "Invalid count, duration or cost");
  return value;
}

function grade(value) {
  check(Number.isFinite(value) && value >= 0 && value <= 100, "Expected a score from 0 to 100");
}

function summarize(lessons, threshold) {
  const attempts = lessons.flatMap(lesson => lesson.attempts);
  const sum = key => counter(attempts.reduce((total, row) => total + row[key], 0));
  const accepted = attempts.filter(a => a.score !== null && a.score >= threshold).length;
  const failedAttempts = attempts.filter(a => a.score === null).length;
  const cost = sum("costMicros");
  const latency = lessons.map(lesson =>
    counter(lesson.attempts.reduce((total, a) => total + a.elapsedMs, 0))
  ).sort((a, b) => a - b);
  const percentile = p => latency[Math.ceil(p * lessons.length) - 1];

  return {
    lessons: lessons.length, accepted, acceptanceRate: accepted / lessons.length,
    attempts: attempts.length, retries: attempts.length - lessons.length,
    failedAttempts, rejectedAttempts: attempts.length - failedAttempts - accepted,
    batches: new Set(attempts.map(a => a.batch)).size,
    inputTokens: sum("inputTokens"), outputTokens: sum("outputTokens"),
    costUsd: cost / 1e6, costPerAcceptedUsd: accepted ? cost / (1e6 * accepted) : null,
    p50Ms: percentile(0.5), p95Ms: percentile(0.95),
  };
}

export function evaluate(data) {
  fields(data, ["source", "taskSet", "maxAttempts", "tasks", "runs"]);
  const { source, taskSet, maxAttempts, tasks, runs } = data;
  check(["synthetic", "recorded"].includes(source), "Specify synthetic or recorded");
  label(taskSet);
  counter(maxAttempts, 1);
  check(Array.isArray(tasks) && Array.isArray(runs) && runs.length >= 2,
    "Provide tasks and at least two systems");
  const difficulty = new Map();
  for (const task of tasks) {
    fields(task, ["id", "difficulty"]);
    label(task.id);
    check(!difficulty.has(task.id), "Duplicate manifest task");
    check(["standard", "hard"].includes(task.difficulty), "Unknown difficulty");
    difficulty.set(task.id, task.difficulty);
  }
  check(tasks.some(t => t.difficulty === "hard"), "Include hard tasks");

  const systems = new Set();
  const reports = runs.map(run => {
    fields(run, ["system", "hardware", "batchSize", "rubric", "threshold", "lessons"]);
    const { system, hardware, batchSize, rubric, threshold, lessons } = run;
    [system, hardware, rubric].forEach(label);
    counter(batchSize, 1);
    grade(threshold);
    check(!systems.has(system), "Duplicate system");
    systems.add(system);
    check(rubric === runs[0].rubric && threshold === runs[0].threshold,
      "Rubric and threshold must match");
    const remaining = new Set(difficulty.keys());
    const batches = new Map();
    check(Array.isArray(lessons), "Expected a lesson list");
    for (const lesson of lessons) {
      fields(lesson, ["id", "attempts"]);
      check(remaining.delete(lesson.id), "Unknown or duplicate task");
      const { attempts } = lesson;
      check(Array.isArray(attempts) && attempts.length > 0 && attempts.length <= maxAttempts,
        "Missing attempts or exceeded retry budget");
      for (const [i, row] of attempts.entries()) {
        fields(row, ["batch", "score", "elapsedMs", "inputTokens", "outputTokens", "costMicros"]);
        label(row.batch);
        const size = (batches.get(row.batch) ?? 0) + 1;
        check(size <= batchSize, "Batch exceeds configured size");
        batches.set(row.batch, size);
        counter(row.elapsedMs);
        counter(row.inputTokens);
        counter(row.outputTokens);
        counter(row.costMicros);
        if (row.score !== null) {
          grade(row.score);
          check(row.score < threshold || i === attempts.length - 1, "Retry after acceptance");
        }
      }
    }
    check(!remaining.size, "Missing tasks");
    return {
      system, hardware, batchSize,
      overall: summarize(lessons, threshold),
      hard: summarize(lessons.filter(l => difficulty.get(l.id) === "hard"), threshold),
    };
  });
  return {
    source, taskSet, maxAttempts, rubric: runs[0].rubric,
    threshold: runs[0].threshold, runs: reports,
  };
}
