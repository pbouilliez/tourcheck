// When both calls of a tour fail, the error that comes first here is reported.
const ERRORS_BY_PRECEDENCE = ["not_found", "timeout", "upstream_error", "network_error"] as const;

export type CallError = (typeof ERRORS_BY_PRECEDENCE)[number];
export type CallResult<T> = { ok: true; value: T } | { ok: false; error: CallError };

/** Field names match the API and the output, so no renaming is needed. */
export type Details = { id: number; name: string; duration_days: number; currency: string };
export type Departure = { date: string; seats_left: number; price: number };

export type OkLine = Details & {
  status: "ok";
  departures: number;
  next_departure: string | null;
  min_price: number | null;
  seats_left: number;
};
export type FailedLine = { id: number; status: "failed"; error: CallError };
export type InvalidLine = { id: null; raw: string; status: "failed"; error: "invalid_id" };
export type OutputLine = OkLine | FailedLine | InvalidLine;

export function mergeTour(
  id: number,
  details: CallResult<Details>,
  departures: CallResult<Departure[]>,
): OkLine | FailedLine {
  if (!details.ok && !departures.ok) return failedLine(id, firstByPrecedence(details.error, departures.error));
  if (!details.ok) return failedLine(id, details.error);
  if (!departures.ok) return failedLine(id, departures.error);
  return okLine(details.value, departures.value);
}

function failedLine(id: number, error: CallError): FailedLine {
  return { id, status: "failed", error };
}

function firstByPrecedence(a: CallError, b: CallError): CallError {
  return ERRORS_BY_PRECEDENCE.indexOf(a) <= ERRORS_BY_PRECEDENCE.indexOf(b) ? a : b;
}

function okLine(details: Details, departures: Departure[]): OkLine {
  // ISO dates sort correctly as text, so no Date parsing is needed.
  const datesEarliestFirst = departures.map((departure) => departure.date).sort();
  const prices = departures.map((departure) => departure.price);
  return {
    id: details.id,
    status: "ok",
    name: details.name,
    duration_days: details.duration_days,
    currency: details.currency,
    departures: departures.length,
    next_departure: datesEarliestFirst[0] ?? null,
    // Math.min() of an empty list is Infinity, not null.
    min_price: prices.length > 0 ? Math.min(...prices) : null,
    seats_left: departures.reduce((sum, departure) => sum + departure.seats_left, 0),
  };
}
