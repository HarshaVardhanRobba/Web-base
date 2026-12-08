[← Back to README](../README.md)

# Results

This page records numbers that have been measured on this codebase, and names every number that has not been measured yet. Nothing is invented; a missing number appears as a visible **coming soon** line.

## Measured today

| Metric | Value | Date | Setup | Method |
| --- | --- | --- | --- | --- |
| Vitest test count | 52 (47 pass, 5 fail on purpose) | 2026-12-07 | Node 20, Windows 11, `npm test` on the committed tree | `vitest run`; "Tests 47 passed, 5 failed" |
| Vitest total duration | 3.20 s | 2026-12-07 | same as above | `vitest run`; the "Duration" line in the summary |
| Vitest file count | 6 | 2026-12-07 | same as above | `vitest run`; "Test Files 6 passed (6)" |
| Playwright smoke specs | 4 | 2026-12-07 | `e2e/smoke/` | file count in `e2e/smoke` |
| Playwright gated specs | 1 | 2026-12-07 | `e2e/user-flow/` | file count in `e2e/user-flow` |

The six test files are listed in [docs/TESTING.md](./TESTING.md).

### Outcome breakdown

```mermaid
pie showData title Vitest outcome (52 tests, 3.20 s)
    "Pass" : 47
    "Fail (intentional, known finding)" : 5
```

### Tests per file

```mermaid
xychart-beta
    title "Vitest tests per file"
    x-axis ["interpolate", "verification", "graphvalidator", "data (PGlite)", "secrets", "parity"]
    y-axis "Tests" 0 --> 20
    bar [19, 11, 9, 7, 5, 1]
```

### Suite growth

Test count tripled from 15 to 52; wall time stayed inside four seconds.

```mermaid
xychart-beta
    title "Test count and duration over time"
    x-axis ["Before", "After"]
    y-axis "Count / seconds" 0 --> 60
    bar [15, 52]
    line [1, 3.2]
```

### Test layers

```mermaid
pie showData title Test layers across the project
    "Vitest unit and integration" : 52
    "Playwright smoke" : 4
    "Playwright gated (happy path)" : 1
```

## Not measured yet

Each row below needs a reproducible setup and a method before it can move up to the table above.

| Metric | Why it matters | What is missing |
| --- | --- | --- |
| End-to-end run duration by graph size | Shows how the executor scales when a graph gets wider or deeper. | A benchmark harness that triggers the task with graphs of known shapes. |
| Per-node success rate on a target site | Tells a user how often an Act instruction resolves on a real page. | A labelled instruction set and a scorer. |
| Browserbase minutes per run | Price per run is the main cost signal for a user. | A log of run metadata plus Browserbase session metadata. |
| Cold-start latency from Run press to first node running | Perceived responsiveness. | A client-side timer written into run metadata. |
| Realtime message rate per client | Capacity planning for many viewers of one run. | A browser probe. |

**Coming soon.** Charts of the four metrics above. Test-suite charts above are measured and rendered inline.

## Screenshots

Welcome page.

![Welcome page: Automate the web, one node at a time](img/welcome.png)

Workflow editor with the Flipkart HDMI-cable graph, bottom panel open on the Console tab, and the node toolbar on the right.

![Workflow editor](img/editor.png)

Suggest tab: analyzer findings on the current graph and the intent box that asks for a better one.

![Suggest tab](img/suggest.png)

Console tab: per-node outputs streamed from the running task.

![Console tab](img/console.png)

Browserbase Live View of a completed run (Flipkart search for HDMI cable).

![Live View](img/live-view.png)

## How to reproduce the measured numbers

```bash
git clone https://github.com/HarshaVardhanRobba/Web-base.git
cd Web-base
npm install
npm test
```

The Vitest suite does not touch the network or a browser; the PGlite data test spins an in-memory Postgres. Duration should land near three seconds on any modern machine.
