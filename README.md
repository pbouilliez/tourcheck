# tourcheck

Reads tour IDs, fetches the details and availability of each tour, and writes one JSON line per tour in input order.

```
node src/main.ts --input tours.txt --concurrency 10          # Node 22.18 or newer, nothing to install
docker build -t tourcheck .
docker run --rm -i tourcheck --base-url <url> --concurrency 10 < tours.txt
npm ci && npm test && npm run typecheck                      # for development
```

## Why TypeScript on Node

The work is almost all waiting for HTTP, which suits Node's event loop: many requests at once without threads or locks. Argument parsing, `fetch` with cancellation and a test runner are built in. Node runs the TypeScript source directly, so there is no build step.

There are no runtime dependencies. The two dev dependencies, `typescript` and `@types/node`, are there because Node removes types without checking them.

## Decisions

- **The limit counts requests, not tours** (`src/limiter.ts`). All tours start at once and their calls queue, first in, first out.
- **Lines are written as they become ready, in input order** (`src/run.ts`). Results are awaited in input order, so a finished tour waits for the ones before it. Progress is visible and no reorder buffer is needed.
- **A failed call is a value, not an exception** (`src/tour.ts`). Both calls always finish, and the merge sees both errors before it picks one.
- **The timeout starts when a slot is free and covers the whole body** (`src/api.ts`). When it fires, `fetch` closes the connection.

Where the assignment is silent:

- A 200 that breaks off, or has JSON of the wrong shape, is an `upstream_error`. `network_error` is only for no response at all.
- `--timeout 0s` is accepted, because no minimum is given. Timeouts are capped at about 24.8 days, the longest a Node timer can wait.
- A usage error prints a message but no summary, because no run took place.

## Left out

Everything the assignment lists as out of scope, such as retries, caching and deduplication. Also:

- The whole input is read before the first request, which is fine for 10,000 lines.
- If the same ID is on neighbouring lines, both can be in flight at once, so the order in which they reach the API is not guaranteed.
- `main.ts` has no automated test in this repository. It was checked from the outside, against the mock and the expected output.

## How I used AI

Claude Code wrote the plan, code and tests from the assignment, one pull request at a time. I approved the plan and its decisions, and reviewed each pull request.
