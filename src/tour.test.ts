import assert from "node:assert/strict";
import { test } from "node:test";
import { type CallError, type CallResult, type Departure, type Details, mergeTour } from "./tour.ts";

const peru: Details = { id: 1042, name: "Highlights of Peru", duration_days: 9, currency: "EUR" };

function succeeded<T>(value: T): CallResult<T> {
  return { ok: true, value };
}

function failed(error: CallError): CallResult<never> {
  return { ok: false, error };
}

test("two successful calls are merged into one ok line, whatever the order of the departures", () => {
  const departures: Departure[] = [
    { date: "2027-07-18", seats_left: 3, price: 2150 },
    { date: "2027-03-14", seats_left: 6, price: 1990.5 },
    { date: "2027-05-02", seats_left: 5, price: 1890.5 },
  ];
  assert.deepEqual(mergeTour(1042, succeeded(peru), succeeded(departures)), {
    id: 1042,
    status: "ok",
    name: "Highlights of Peru",
    duration_days: 9,
    currency: "EUR",
    departures: 3,
    next_departure: "2027-03-14",
    min_price: 1890.5,
    seats_left: 14,
  });
});

test("a tour without departures is ok, with no next departure and no price", () => {
  assert.deepEqual(mergeTour(1042, succeeded(peru), succeeded([])), {
    id: 1042,
    status: "ok",
    name: "Highlights of Peru",
    duration_days: 9,
    currency: "EUR",
    departures: 0,
    next_departure: null,
    min_price: null,
    seats_left: 0,
  });
});

test("a tour with very many departures does not crash the run", () => {
  const departures = Array.from({ length: 200_000 }, (_, index) => ({ date: "2027-03-14", seats_left: 1, price: 300_000 - index }));
  const line = mergeTour(1042, succeeded(peru), succeeded(departures));
  assert.equal(line.status === "ok" && line.min_price, 100_001);
});

test("the tour fails when only the details call fails", () => {
  assert.deepEqual(mergeTour(1042, failed("timeout"), succeeded([])), { id: 1042, status: "failed", error: "timeout" });
});

test("the tour fails when only the availability call fails", () => {
  assert.deepEqual(mergeTour(1042, succeeded(peru), failed("network_error")), {
    id: 1042,
    status: "failed",
    error: "network_error",
  });
});

// The order of the error table in the assignment.
const errorsByPrecedence: CallError[] = ["not_found", "timeout", "upstream_error", "network_error"];

errorsByPrecedence.forEach((first, index) => {
  for (const second of errorsByPrecedence.slice(index)) {
    test(`${first} is reported when the calls fail with ${first} and ${second}, in either order`, () => {
      const expected = { id: 1042, status: "failed", error: first };
      assert.deepEqual(mergeTour(1042, failed(first), failed(second)), expected);
      assert.deepEqual(mergeTour(1042, failed(second), failed(first)), expected);
    });
  }
});
