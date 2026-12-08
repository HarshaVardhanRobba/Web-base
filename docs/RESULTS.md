[← Back to README](../README.md)

# Results

This page records numbers that have been measured on this codebase, and names every number that has not been measured yet. Nothing is invented; a missing number appears as a visible **coming soon** line.

## Measured today

| Metric | Value | Date | Setup | Method |
| --- | --- | --- | --- | --- |
| Vitest test count | 15 | 2026-12-07 | Node 20, Windows 11, `npm test` on the committed tree | `vitest run`; "Tests 15 passed (15)" |
| Vitest total duration | 1.00 s | 2026-12-07 | same as above | `vitest run`; the "Duration" line in the summary |
| Vitest file count | 3 | 2026-12-07 | same as above | `vitest run`; "Test Files 3 passed (3)" |

The three test files are listed in [docs/TESTING.md](./TESTING.md).

## Not measured yet

Each row below needs a reproducible setup and a method before it can move up to the table above.

| Metric | Why it matters | What is missing |
| --- | --- | --- |
| End-to-end run duration by graph size | Shows how the executor scales when a graph gets wider or deeper. | A benchmark harness that triggers the task with graphs of known shapes. |
| Per-node success rate on a target site | Tells a user how often an Act instruction resolves on a real page. | A labelled instruction set and a scorer. |
| Browserbase minutes per run | Price per run is the main cost signal for a user. | A log of run metadata plus Browserbase session metadata. |
| Cold-start latency from Run press to first node running | Perceived responsiveness. | A client-side timer written into run metadata. |
| Realtime message rate per client | Capacity planning for many viewers of one run. | A browser probe. |

**Coming soon.** Charts of the four metrics above.

<!-- TODO: once charts exist, drop them in docs/img/ and link here:
![Run duration by graph size](img/chart-duration.png)
![Per-node success rate](img/chart-success.png)
![Browserbase minutes per run](img/chart-cost.png)
![Cold-start latency](img/chart-latency.png)
-->

## Screenshots

**Coming soon.** Screenshots of the editor, a run in progress and the welcome page.

<!-- TODO: add docs/img/editor.png, docs/img/run.png, docs/img/welcome.png
![Workflow editor](img/editor.png)
![Run in progress](img/run.png)
![Welcome page](img/welcome.png)
-->

## How to reproduce the measured numbers

```bash
git clone https://github.com/HarshaVardhanRobba/Web-base.git
cd Web-base
npm install
npm test
```

The test suite does not touch the network, the database or a browser; the duration should be close to one second on any modern machine.
