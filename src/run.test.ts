import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import type { InputLine } from "./input.ts";
import { runTours } from "./run.ts";
import type { FailedLine, OkLine, OutputLine } from "./tour.ts";

const tour = (id: number): InputLine => ({ kind: "tour", id });
const failedLine = (id: number): FailedLine => ({ id, status: "failed", error: "timeout" });
const okLine = (id: number): OkLine => ({
  id,
  status: "ok",
  name: "Test tour",
  duration_days: 3,
  currency: "EUR",
  departures: 0,
  next_departure: null,
  min_price: null,
  seats_left: 0,
});

test("lines are written in input order when responses complete in reverse order", async () => {
  const finish = new Map<number, () => void>();
  const check = (id: number) => new Promise<OkLine>((resolve) => finish.set(id, () => resolve(okLine(id))));
  const writtenIds: (number | null)[] = [];
  const run = runTours([tour(1), tour(2), tour(3)], check, (line) => writtenIds.push(line.id));

  finish.get(3)?.();
  finish.get(2)?.();
  await nextTurn();
  assert.deepEqual(writtenIds, [], "nothing can be written before tour 1 is ready");

  finish.get(1)?.();
  await run;
  assert.deepEqual(writtenIds, [1, 2, 3]);
});

test("a line is written as soon as it is ready, without waiting for later tours", async () => {
  const check = (id: number) => (id === 1 ? Promise.resolve(okLine(1)) : new Promise<OkLine>(() => {}));
  const writtenIds: (number | null)[] = [];
  void runTours([tour(1), tour(2)], check, (line) => writtenIds.push(line.id));
  await nextTurn();
  assert.deepEqual(writtenIds, [1]);
});

test("an invalid line keeps its place, makes no call, and failures do not stop the run", async () => {
  const checkedIds: number[] = [];
  const check = async (id: number) => {
    checkedIds.push(id);
    return id === 1 ? failedLine(1) : okLine(id);
  };
  const written: OutputLine[] = [];
  const counts = await runTours([tour(1), { kind: "invalid", raw: "abc" }, tour(2)], check, (line) => written.push(line));
  assert.deepEqual(written, [failedLine(1), { id: null, raw: "abc", status: "failed", error: "invalid_id" }, okLine(2)]);
  assert.deepEqual(checkedIds, [1, 2]);
  assert.deepEqual(counts, { total: 3, ok: 1, failed: 2 });
});

test("without input lines nothing is written and all counts are zero", async () => {
  const written: OutputLine[] = [];
  const counts = await runTours([], async (id) => okLine(id), (line) => written.push(line));
  assert.deepEqual(written, []);
  assert.deepEqual(counts, { total: 0, ok: 0, failed: 0 });
});
