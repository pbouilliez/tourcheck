import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import { checkTour } from "./api.ts";
import { parseInput } from "./input.ts";
import { createLimiter } from "./limiter.ts";
import { parseOptions, UsageError } from "./options.ts";
import { runTours } from "./run.ts";

async function main(args: string[]): Promise<void> {
  const { inputPath, baseUrl, concurrency, timeoutMs } = parseOptions(args);
  const lines = parseInput(await readInput(inputPath));

  const api = { baseUrl, timeoutMs, limit: createLimiter(concurrency) };
  const { total, ok, failed } = await runTours(
    lines,
    (id) => checkTour(id, api),
    (line) => console.log(JSON.stringify(line)),
  );

  // performance.now() counts from the start of the process.
  const seconds = (performance.now() / 1000).toFixed(1);
  console.error(`tourcheck: total=${total} ok=${ok} failed=${failed} duration=${seconds}s`);
  process.exitCode = failed > 0 ? 1 : 0;
}

async function readInput(inputPath: string | null): Promise<string> {
  try {
    return inputPath === null ? await text(process.stdin) : await readFile(inputPath, "utf8");
  } catch (error) {
    throw new UsageError(`cannot read the input: ${error instanceof Error ? error.message : error}`);
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  console.error(`tourcheck: ${error.message}`);
  // Setting the code instead of calling process.exit() lets pending output finish.
  process.exitCode = 2;
}
