# Contributing

Thank you for looking. web-base is a single-maintainer project today, but issues and pull requests are welcome.

## Development setup

The full setup is in [docs/SETUP.md](./docs/SETUP.md). The short version:

```bash
git clone https://github.com/HarshaVardhanRobba/Web-base.git
cd Web-base
npm install
cp .env.example .env.local   # on Windows: Copy-Item .env.example .env.local
# fill in .env.local per docs/SETUP.md
npm run db:migrate
```

Two terminals to run the stack:

```bash
# terminal 1
npm run dev

# terminal 2
npx trigger.dev@latest dev
```

## Run the tests

```bash
npm test
```

15 tests pass in about a second. See [docs/TESTING.md](./docs/TESTING.md) for what each file covers.

## Code conventions

The non-obvious rules live in [AGENTS.md](./AGENTS.md). The ones you will hit first:

| Rule | Why |
| --- | --- |
| Do not write React Flow code from memory | The installed package is `@xyflow/react` (v12); much training data is v11. Check the installed types. |
| Do not use apostrophes in any text you write | It keeps JSX free of unescaped-entity lint errors and keeps strings safe through shell and SQL quoting. |
| Derive row types from Drizzle with `$inferSelect` | Hand-written literal row shapes drift from the schema silently. |
| Keep the Trigger.dev worker clean | Nothing a task reaches may import `server-only`, `next/*`, `@clerk/nextjs` or a client-only React package. `scripts/check-trigger.mjs` enforces this on every build. |
| Trigger tasks through a helper | App code calls `triggerRunWorkflow(...)`; it owns the id and the payload type, so they cannot drift. App code never imports a task module at runtime (only `import type`). |

## Adding a workflow node

Three edits, all under `workflows/nodes/`:

1. The executor file, such as `executors/open-url.ts`.
2. Register it in `node-executors.ts`; the `satisfies` contract makes a missing executor a compile error.
3. Add its manifest entry in `settings.ts`: `type`, `kind`, `label`, `icon`, `accent`, `fields`, `outputs`.

The run task and the canvas step node are registry-driven; neither needs touching to add a node. `npm test` fails if steps 2 and 3 disagree.

## Before you open a pull request

Please run the following locally. All three should pass.

```bash
npm run typecheck
npm run lint
npm test
```

And build, which also runs the worker bundle gate:

```bash
npm run build
```

## Reporting a bug

Open an issue on [the repository](https://github.com/HarshaVardhanRobba/Web-base/issues) with:

- What you did, in numbered steps.
- What you expected to happen.
- What actually happened, including any error text and the first line of a stack trace.
- The commit SHA (output of `git rev-parse HEAD`).
- Which service the error names, if any (Next, Trigger.dev, Browserbase, Clerk, Liveblocks, Neon).

If the bug involves a workflow run, a Trigger.dev run URL goes a long way; Trigger.dev run URLs look like `https://cloud.trigger.dev/.../runs/run_...`.

## Licensing

By contributing you agree your contribution is licensed under the [MIT License](./LICENSE).
