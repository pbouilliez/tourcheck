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

I chose TypeScript on Node.js because the work is almost all waiting for HTTP, which suits Node's event loop: many requests at once without threads or locks. Argument parsing, `fetch` with cancellation and a test runner are built in, and Node runs TypeScript directly, without a build step. It's also a stack I know well and have used extensively in previous roles. There are no runtime dependencies. The dev dependencies `typescript` and `@types/node` only check types.

## Decisions

- **The limit counts requests, not tours** (`src/limiter.ts`), because each tour makes two. It is a semaphore with a queue, which is simple and fine for 10,000 lines. For millions, I would use a worker pool that reads the input as a stream.
- **Lines are written as they become ready, in input order** (`src/run.ts`), so progress is visible and a crash keeps the lines already written.
- **A failed call is a value, not an exception** (`src/tour.ts`), so the merge sees both errors.
- **The timeout starts when a request is sent, not while it waits for a slot** (`src/api.ts`), so a busy queue never causes a timeout. When it fires, the request is cancelled.
- **Duplicate IDs run independently**, so neighbouring ones may reach the API in either order.
- **Where the assignment is silent:** a 200 that breaks off or has the wrong shape is an `upstream_error`, because the server did answer. `--timeout 0s` is accepted, because no minimum is given. A usage error prints no summary, because nothing ran.

## Left out

Everything the assignment lists as out of scope, and a unit test for `main.ts`. Long timeouts are not fully respected: Node's `fetch` gives up by itself after 10 seconds without a connection or 5 minutes without data.

## How I used AI

Claude Code (with custom skills) wrote the plan, code and tests from the assignment, one pull request at a time. I approved the plan and its decisions, and reviewed each pull request before merging. I then ran another agent to assess the completion of the tasks, once on Claude and once on Codex.
