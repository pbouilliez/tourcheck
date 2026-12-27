import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOptions, UsageError } from "./options.ts";

test("without flags, the documented defaults apply", () => {
  assert.deepEqual(parseOptions([]), {
    inputPath: null,
    baseUrl: "http://localhost:8080",
    concurrency: 5,
    timeoutMs: 2000,
  });
});

test("each flag replaces its default", () => {
  const args = ["--input", "tours.txt", "--base-url", "https://api.test", "--concurrency", "10", "--timeout", "3s"];
  assert.deepEqual(parseOptions(args), {
    inputPath: "tours.txt",
    baseUrl: "https://api.test",
    concurrency: 10,
    timeoutMs: 3000,
  });
});

test("an input of - means standard input", () => {
  assert.equal(parseOptions(["--input", "-"]).inputPath, null);
});

test("a timeout can be given in milliseconds", () => {
  assert.equal(parseOptions(["--timeout", "500ms"]).timeoutMs, 500);
});

test("a timeout longer than a Node timer can hold is capped", () => {
  assert.equal(parseOptions(["--timeout", "3000000s"]).timeoutMs, 2_147_483_647);
});

test("a trailing slash in the base URL is dropped and its path is kept", () => {
  assert.equal(parseOptions(["--base-url", "http://host:8080/api/"]).baseUrl, "http://host:8080/api");
});

const invalidCommandLines = [
  ["--nope"],
  ["extra"],
  ["--input"],
  ["--concurrency", "0"],
  ["--concurrency", "-1"],
  ["--concurrency", "abc"],
  ["--concurrency", "1.5"],
  ["--timeout", "2"],
  ["--timeout", "1.5s"],
  ["--timeout", "2m"],
  ["--timeout", "abc"],
  ["--base-url", "not a url"],
  ["--base-url", "ftp://host"],
];

for (const args of invalidCommandLines) {
  test(`"${args.join(" ")}" is a usage error`, () => {
    assert.throws(() => parseOptions(args), UsageError);
  });
}
