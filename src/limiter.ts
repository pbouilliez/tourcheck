export type Limit = <T>(task: () => Promise<T>) => Promise<T>;

/** Runs at most `maxRunning` tasks at once. The others wait and start in the order they were submitted. */
export function createLimiter(maxRunning: number): Limit {
  let running = 0;
  const waiting: (() => void)[] = [];

  return async (task) => {
    if (running < maxRunning) {
      running++;
    } else {
      await new Promise<void>((startNow) => waiting.push(startNow));
    }
    try {
      return await task();
    } finally {
      const startNext = waiting.shift();
      // The slot goes straight to the next task, so `running` only drops when nobody waits.
      if (startNext) startNext();
      else running--;
    }
  };
}
