import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createLimiter } from "./limiter.ts";

test("the limit is reached but never exceeded", async () => {
  const limit = createLimiter(2);
  let running = 0;
  let peak = 0;
  const task = async () => {
    running++;
    peak = Math.max(peak, running);
    await sleep(5);
    running--;
  };
  await Promise.all(Array.from({ length: 6 }, () => limit(task)));
  assert.equal(peak, 2);
});

test("waiting tasks start in the order they were submitted", async () => {
  const limit = createLimiter(2);
  const started: number[] = [];
  const submit = (id: number) =>
    limit(async () => {
      started.push(id);
      await sleep(id % 2 === 0 ? 1 : 8);
    });
  await Promise.all([1, 2, 3, 4, 5, 6].map(submit));
  assert.deepEqual(started, [1, 2, 3, 4, 5, 6]);
});

test("a failing task passes its error on and frees its slot", async () => {
  const limit = createLimiter(1);
  const failing = limit(async () => {
    throw new Error("broken task");
  });
  const next = limit(async () => "done");
  await assert.rejects(failing, /broken task/);
  assert.equal(await next, "done");
});
