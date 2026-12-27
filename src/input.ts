export type InputLine = { kind: "tour"; id: number } | { kind: "invalid"; raw: string };

export function parseInput(text: string): InputLine[] {
  return text
    .split("\n")
    // trim() also removes the \r of a CRLF line ending and a byte order mark.
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map(parseLine);
}

function parseLine(line: string): InputLine {
  const id = Number(line);
  const isValidId = /^\d{1,9}$/.test(line) && id > 0;
  return isValidId ? { kind: "tour", id } : { kind: "invalid", raw: line };
}
