import type { InputLine } from "./input.ts";
import type { FailedLine, InvalidLine, OkLine, OutputLine } from "./tour.ts";

export type Counts = { total: number; ok: number; failed: number };

/** Checks all tours at once, and writes each line as soon as it and every line before it are ready. */
export async function runTours(
  lines: InputLine[],
  check: (id: number) => Promise<OkLine | FailedLine>,
  write: (line: OutputLine) => void,
): Promise<Counts> {
  // Every check starts here. The request limit decides when its calls are really sent.
  const results = lines.map((line) => (line.kind === "tour" ? check(line.id) : invalidLine(line.raw)));

  const counts: Counts = { total: 0, ok: 0, failed: 0 };
  // Awaiting the results in input order is what keeps the output in input order.
  for (const result of results) {
    const line = await result;
    write(line);
    counts.total++;
    counts[line.status]++;
  }
  return counts;
}

function invalidLine(raw: string): InvalidLine {
  return { id: null, raw, status: "failed", error: "invalid_id" };
}
