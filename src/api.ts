import type { Limit } from "./limiter.ts";
import { mergeTour } from "./tour.ts";
import type { CallError, CallResult, Departure, Details, FailedLine, OkLine } from "./tour.ts";

export type Api = { baseUrl: string; timeoutMs: number; limit: Limit };

export async function checkTour(id: number, api: Api): Promise<OkLine | FailedLine> {
  const url = `${api.baseUrl}/tours/${id}`;
  // The limit wraps each call and not the tour, because it counts HTTP requests.
  // A failed call is a returned value, so Promise.all always waits for both.
  const [details, departures] = await Promise.all([
    api.limit(() => call(url, api.timeoutMs, parseDetails)),
    api.limit(() => call(`${url}/availability`, api.timeoutMs, parseDepartures)),
  ]);
  return mergeTour(id, details, departures);
}

async function call<T>(url: string, timeoutMs: number, parse: (body: unknown) => T | null): Promise<CallResult<T>> {
  // The clock starts here, once a slot is free. When it runs out, fetch closes the connection.
  const signal = AbortSignal.timeout(timeoutMs);

  let response: Response;
  try {
    // A redirect is a status that is not 200, so it must not be followed.
    response = await fetch(url, { signal, redirect: "manual" });
  } catch (error) {
    return failed(isTimeout(error) ? "timeout" : "network_error");
  }

  let text: string;
  try {
    // Read the body whatever the status, because the timeout covers the whole response.
    text = await response.text();
  } catch (error) {
    if (isTimeout(error)) return failed("timeout");
    // The connection broke after the status arrived. What is left is not valid JSON.
    text = "";
  }

  if (response.status === 404) return failed("not_found");
  if (response.status !== 200) return failed("upstream_error");
  const value = parse(parseJson(text));
  return value === null ? failed("upstream_error") : { ok: true, value };
}

function failed(error: CallError): CallResult<never> {
  return { ok: false, error };
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

/** Returns null for invalid JSON, which the parsers below reject like any other wrong body. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseDetails(body: unknown): Details | null {
  if (!isRecord(body)) return null;
  const { id, name, duration_days, currency } = body;
  if (typeof id !== "number" || typeof name !== "string") return null;
  if (typeof duration_days !== "number" || typeof currency !== "string") return null;
  return { id, name, duration_days, currency };
}

function parseDepartures(body: unknown): Departure[] | null {
  if (!isRecord(body) || !Array.isArray(body.departures)) return null;
  return body.departures.every(isDeparture) ? body.departures : null;
}

function isDeparture(value: unknown): value is Departure {
  if (!isRecord(value)) return false;
  return typeof value.date === "string" && typeof value.seats_left === "number" && typeof value.price === "number";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
