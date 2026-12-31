import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate } from "./lessons.mjs";

// Arithmetic fixtures only. No lesson text, provider measurements or model calls.
function fixture() {
  const attempt = (batch, score) => ({
    batch, score, elapsedMs: 100, inputTokens: 10, outputTokens: 3, costMicros: 2500,
  });
  const run = system => ({
    system, hardware: "cpu", batchSize: 2, rubric: "r1", threshold: 80,
    lessons: [
      { id: "a", attempts: [attempt("b1", 80)] },
      { id: "b", attempts: [attempt("b1", null), attempt("b2", 79)] },
    ],
  });
  const second = run("second");
  second.lessons.reverse()[0].attempts[1].score = 81;
  return {
    source: "synthetic", taskSet: "set1", maxAttempts: 2,
    tasks: [{ id: "a", difficulty: "standard" }, { id: "b", difficulty: "hard" }],
    runs: [run("first"), second],
  };
}

test("counts all attempts and costs, but only one acceptance per matched lesson", () => {
  const report = evaluate(fixture());
  const [first, second] = report.runs;
  assert.equal(report.source, "synthetic");
  assert.deepEqual(first.overall, {
    lessons: 2, accepted: 1, acceptanceRate: 0.5,
    attempts: 3, retries: 1, failedAttempts: 1, rejectedAttempts: 1,
    batches: 2, inputTokens: 30, outputTokens: 9,
    costUsd: 0.0075, costPerAcceptedUsd: 0.0075,
    p50Ms: 100, p95Ms: 200,
  });
  assert.equal(second.overall.costPerAcceptedUsd, 0.00375);
  assert.equal(second.hard.acceptanceRate, 1);
  assert.equal(first.hard.lessons, 1);
  assert.equal(first.hard.costUsd, 0.005);
  assert.equal(first.hard.costPerAcceptedUsd, null);
  assert.equal(first.hard.p50Ms, 200);
});

test("rejects mismatched or ambiguous comparisons", () => {
  for (const change of [
    f => f.runs.pop(),
    f => f.runs[1].system = "first",
    f => f.runs[1].threshold = 79,
    f => f.runs[1].rubric = "r2",
    f => f.runs[1].lessons.pop(),
    f => f.runs[1].lessons[0].id = "a",
    f => f.runs[1].lessons[0].id = "unknown",
    f => f.tasks[1].id = "a",
    f => f.tasks[1].difficulty = "standard",
    f => f.maxAttempts = 1,
    f => f.runs[0].batchSize = 1,
    f => f.runs[0].lessons[1].attempts[0].score = 80,
    f => f.runs[0].lessons[0].attempts = [],
  ]) {
    const data = fixture();
    change(data);
    assert.throws(() => evaluate(data), String(change));
  }
});

test("rejects malformed counters, ungraded outputs and extra fields without echoing data", () => {
  for (const patch of [
    { costMicros: -1 }, { elapsedMs: Infinity }, { inputTokens: 0.5 },
    { outputTokens: null }, { score: undefined }, { score: 101 }, { text: "SENSITIVE" },
  ]) {
    const data = fixture();
    Object.assign(data.runs[0].lessons[0].attempts[0], patch);
    assert.throws(() => evaluate(data), error => !error.message.includes("SENSITIVE"));
  }
});

test("CLI emits only aggregates, with no partial report or input text on failure", () => {
  const command = input => spawnSync(process.execPath,
    [fileURLToPath(new URL("./report.mjs", import.meta.url))], { input, encoding: "utf8" });
  const data = fixture();
  const result = command(JSON.stringify(data));
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), evaluate(data));
  assert.ok(!result.stdout.includes('"lessons": ['));
  for (const input of ['{"SENSITIVE": invalid}', JSON.stringify({ ...data, SENSITIVE: true })]) {
    const failure = command(input);
    assert.equal(failure.status, 1);
    assert.equal(failure.stdout, "");
    assert.ok(!failure.stderr.includes("SENSITIVE"));
  }
});

test("a failed attempt never passes even with a zero threshold", () => {
  const data = fixture();
  for (const run of data.runs) {
    run.threshold = 0;
    run.lessons.find(l => l.id === "b").attempts.pop();
  }
  const { hard } = evaluate(data).runs[0];
  assert.equal(hard.accepted, 0);
  assert.equal(hard.costPerAcceptedUsd, null);
});
