import { parseArgs } from "node:util";

export type Options = {
  /** null means standard input. */
  inputPath: string | null;
  baseUrl: string;
  concurrency: number;
  timeoutMs: number;
};

/** The command line is wrong, so the tool stops before doing any work. */
export class UsageError extends Error {}

// Node fires a timer with a longer delay after 1 ms instead of waiting.
const LONGEST_TIMER_MS = 2_147_483_647;

export function parseOptions(args: string[]): Options {
  const flags = parseFlags(args);
  return {
    inputPath: flags.input === "-" ? null : flags.input,
    baseUrl: parseBaseUrl(flags["base-url"]),
    concurrency: parseConcurrency(flags.concurrency),
    timeoutMs: parseTimeoutMs(flags.timeout),
  };
}

function parseFlags(args: string[]) {
  try {
    const { values } = parseArgs({
      args,
      options: {
        input: { type: "string", default: "-" },
        "base-url": { type: "string", default: "http://localhost:8080" },
        concurrency: { type: "string", default: "5" },
        timeout: { type: "string", default: "2s" },
      },
    });
    return values;
  } catch (error) {
    // parseArgs only throws for unknown flags, missing values and extra arguments.
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

function parseBaseUrl(text: string): string {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (url?.protocol !== "http:" && url?.protocol !== "https:") {
    throw new UsageError(`--base-url must be an http or https URL, got "${text}"`);
  }
  // Paths such as /tours/1 are appended later, so a trailing slash would be doubled.
  return text.replace(/\/+$/, "");
}

function parseConcurrency(text: string): number {
  const concurrency = Number(text);
  if (!/^\d+$/.test(text) || concurrency < 1) {
    throw new UsageError(`--concurrency must be a whole number of at least 1, got "${text}"`);
  }
  return concurrency;
}

function parseTimeoutMs(text: string): number {
  const match = /^(\d+)(ms|s)$/.exec(text);
  if (!match) throw new UsageError(`--timeout must look like 500ms or 2s, got "${text}"`);
  const [, amount, unit] = match;
  const timeoutMs = Number(amount) * (unit === "s" ? 1000 : 1);
  return Math.min(timeoutMs, LONGEST_TIMER_MS);
}
