import { readFileSync } from "node:fs";
import { evaluate } from "./lessons.mjs";

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  console.log(JSON.stringify(evaluate(input), null, 2));
} catch (error) {
  // JSON parser errors may include input text.
  console.error(error instanceof SyntaxError ? "Invalid JSON on stdin" : error.message);
  process.exitCode = 1;
}
