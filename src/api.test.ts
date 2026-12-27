import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { checkTour } from "./api.ts";
import { createLimiter } from "./limiter.ts";

const DETAILS = { id: 7, name: "Test tour", duration_days: 3, currency: "EUR" };
const AVAILABILITY = { tour_id: 7, departures: [{ date: "2027-03-14", seats_left: 6, price: 99.5 }] };
const OK_LINE = {
  id: 7,
  status: "ok",
  name: "Test tour",
  duration_days: 3,
  currency: "EUR",
  departures: 1,
  next_departure: "2027-03-14",
  min_price: 99.5,
  seats_left: 6,
};

type Handler = (response: http.ServerResponse) => unknown;

const sendJson =
  (body: unknown, status = 200): Handler =>
  (response) =>
    response.writeHead(status).end(JSON.stringify(body));

/** Starts a real server whose two tour endpoints behave as given, and records the requested paths. */
async function startApi(t: TestContext, details: Handler, availability: Handler = sendJson(AVAILABILITY)) {
  const requestedPaths: string[] = [];
  const server = http.createServer((request, response) => {
    const path = request.url ?? "";
    requestedPaths.push(path);
    if (path === "/tours/7") details(response);
    else if (path === "/tours/7/availability") availability(response);
    else sendJson({}, 418)(response);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}`, requestedPaths, server };
}

const check = (baseUrl: string, { timeoutMs = 1000, concurrency = 2 } = {}) =>
  checkTour(7, { baseUrl, timeoutMs, limit: createLimiter(concurrency) });

const failedWith = (error: string) => ({ id: 7, status: "failed", error });

test("a tour is ok when both calls succeed, and each call is made once", async (t) => {
  const { baseUrl, requestedPaths } = await startApi(t, sendJson(DETAILS));
  assert.deepEqual(await check(baseUrl), OK_LINE);
  assert.deepEqual(requestedPaths.sort(), ["/tours/7", "/tours/7/availability"]);
});

const failures: [string, Handler, string][] = [
  ["a 404", sendJson({ error: "tour_not_found" }, 404), "not_found"],
  ["a 500", sendJson({ error: "internal" }, 500), "upstream_error"],
  ["a 201 with a valid body", sendJson(DETAILS, 201), "upstream_error"],
  ["a redirect", (response) => response.writeHead(302, { location: "/elsewhere" }).end(), "upstream_error"],
  ["a 200 that is not JSON", (response) => response.end("<html>"), "upstream_error"],
  ["a 200 with an empty body", (response) => response.end(), "upstream_error"],
  ["a 200 with JSON null", sendJson(null), "upstream_error"],
  ["a 200 with a field missing", sendJson({ id: 7, name: "Test tour" }), "upstream_error"],
  [
    "a 200 cut off halfway",
    (response) => {
      response.write('{"id":7,');
      setTimeout(() => response.destroy(), 20);
    },
    "upstream_error",
  ],
  ["a connection closed without a response", (response) => response.destroy(), "network_error"],
];

for (const [description, handler, error] of failures) {
  test(`${description} is reported as ${error}, without a retry or a redirect`, async (t) => {
    const { baseUrl, requestedPaths } = await startApi(t, handler);
    assert.deepEqual(await check(baseUrl), failedWith(error));
    assert.deepEqual(requestedPaths.sort(), ["/tours/7", "/tours/7/availability"]);
  });
}

for (const departures of [null, [{ date: "2027-03-14" }]]) {
  test(`departures of ${JSON.stringify(departures)} are reported as upstream_error`, async (t) => {
    const { baseUrl } = await startApi(t, sendJson(DETAILS), sendJson({ tour_id: 7, departures }));
    assert.deepEqual(await check(baseUrl), failedWith("upstream_error"));
  });
}

test("a refused connection is reported as network_error", async (t) => {
  const { baseUrl, server } = await startApi(t, sendJson(DETAILS));
  server.close();
  await once(server, "close");
  assert.deepEqual(await check(baseUrl), failedWith("network_error"));
});

const stalls: [string, Handler][] = [
  ["never answers", () => {}],
  ["stalls in the middle of a 200", (response) => response.write("{")],
  ["stalls in the middle of a 500", (response) => response.writeHead(500).write("{")],
];

for (const [description, stall] of stalls) {
  test(`a server that ${description} is reported as timeout, and the request is cancelled`, async (t) => {
    let closed: Promise<unknown> | undefined;
    const { baseUrl } = await startApi(t, (response) => {
      closed = once(response, "close");
      stall(response);
    });
    assert.deepEqual(await check(baseUrl, { timeoutMs: 100 }), failedWith("timeout"));
    const outcome = await Promise.race([closed?.then(() => "closed"), sleep(500, "still open")]);
    assert.equal(outcome, "closed");
  });
}

test("the two calls run in parallel, and the second finishes although the first has failed", async (t) => {
  let availabilityWasRunning = false;
  let isAvailabilityFinished = false;
  let isAvailabilityStarted = false;
  const { baseUrl } = await startApi(
    t,
    async (response) => {
      await sleep(30);
      availabilityWasRunning = isAvailabilityStarted && !isAvailabilityFinished;
      sendJson({}, 500)(response);
    },
    async (response) => {
      isAvailabilityStarted = true;
      await sleep(100);
      response.on("finish", () => (isAvailabilityFinished = true));
      sendJson(AVAILABILITY)(response);
    },
  );
  assert.deepEqual(await check(baseUrl), failedWith("upstream_error"));
  assert.equal(availabilityWasRunning, true);
  assert.equal(isAvailabilityFinished, true);
});

test("waiting for a free slot does not count towards the timeout", async (t) => {
  const slowly =
    (body: unknown): Handler =>
    async (response) => {
      await sleep(200);
      sendJson(body)(response);
    };
  const { baseUrl } = await startApi(t, slowly(DETAILS), slowly(AVAILABILITY));
  assert.deepEqual(await check(baseUrl, { timeoutMs: 320, concurrency: 1 }), OK_LINE);
});
