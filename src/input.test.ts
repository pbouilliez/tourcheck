import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInput } from "./input.ts";

test("lines are trimmed, whether they end with LF or CRLF", () => {
  assert.deepEqual(parseInput("1042\r\n  1043\t\r\n1044"), [
    { kind: "tour", id: 1042 },
    { kind: "tour", id: 1043 },
    { kind: "tour", id: 1044 },
  ]);
});

test("empty lines and comments are skipped", () => {
  assert.deepEqual(parseInput("\n   \r\n# comment\n  # indented comment\n1042\n"), [{ kind: "tour", id: 1042 }]);
});

test("empty input has no lines", () => {
  assert.deepEqual(parseInput(""), []);
});

test("leading zeros are allowed", () => {
  assert.deepEqual(parseInput("007"), [{ kind: "tour", id: 7 }]);
});

test("the longest valid ID has nine digits", () => {
  assert.deepEqual(parseInput("999999999"), [{ kind: "tour", id: 999_999_999 }]);
});

test("duplicate IDs are kept, in order", () => {
  assert.deepEqual(parseInput("2\n1\n2"), [
    { kind: "tour", id: 2 },
    { kind: "tour", id: 1 },
    { kind: "tour", id: 2 },
  ]);
});

for (const raw of ["0", "000", "1234567890", "-5", "+5", "12 34", "1e3", "1.0", "abc", "1042 # note"]) {
  test(`"${raw}" is invalid and keeps its trimmed text`, () => {
    assert.deepEqual(parseInput(`  ${raw}\t\r\n`), [{ kind: "invalid", raw }]);
  });
}

test("a byte order mark at the start of the file does not spoil the first ID", () => {
  assert.deepEqual(parseInput("\uFEFF1042"), [{ kind: "tour", id: 1042 }]);
});
