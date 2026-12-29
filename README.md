# tourcheck

Reads tour IDs, calls two endpoints per tour, and writes one JSON line per tour in input order.

```
node src/main.ts --input tours.txt --concurrency 10      # Node 26 or newer
docker build -t tourcheck .
docker run --rm -i tourcheck --base-url <url> --concurrency 10 < tours.txt
npm ci && npm test && npm run typecheck                  # for development
```

```mermaid
flowchart LR
  input[Input lines] --> parse[Parse]
  parse -->|valid ID| limiter[Each call waits<br>for a free slot]
  limiter --> details[GET details]
  limiter --> availability[GET availability]
  details --> merge[Merge]
  availability --> merge
  merge --> order[Put in<br>input order]
  parse -->|invalid line| order
  order --> output[JSON lines,<br>then summary]
```

## Why TypeScript on Node

I chose TypeScript on Node.js because it balances development speed and maintainability. The work is almost all waiting for HTTP, which suits Node's event loop: many requests at once without threads or locks. Argument parsing, `fetch` with cancellation and a test runner are built in, and Node runs TypeScript directly, without a build step. Static typing catches errors early and makes the code easier to understand. There are no runtime dependencies. The dev dependencies `typescript` and `@types/node` check the types, which Node does not.

It's also a stack I know well and have used extensively in previous roles, so I could focus on the challenge rather than on learning new tools.

## Decisions

- **The limit counts requests, not tours** (`src/limiter.ts`). Calls queue first in, first out.
- **Lines are written as they become ready, in input order** (`src/run.ts`), to show progress.
- **A failed call is a value, not an exception** (`src/tour.ts`), so the merge sees both errors.
- **The timeout covers the whole response but not the wait for a slot** (`src/api.ts`), and cancels the request. Whatever its value, Node's `fetch` gives up after 10 seconds without a connection or 5 minutes without data.
- **Duplicate IDs run independently.** On neighbouring lines, requests may reach the API in either order. Preventing that would mean running them one by one.
- **Where the assignment is silent:** a 200 that breaks off or has the wrong shape is an `upstream_error`. `--timeout 0s` is accepted. A usage error prints no summary.

## Left out

Everything the assignment lists as out of scope, such as retries and caching. `main.ts` has no unit test. It was checked against the mock and the expected output.

## How I used AI

Claude Code wrote the plan, code and tests from the assignment, one pull request at a time. I approved the plan and its decisions, and reviewed each pull request.
