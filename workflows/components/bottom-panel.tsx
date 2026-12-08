"use client"

import { Monitor, Sparkles, Terminal } from "lucide-react"
import { useState } from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SuggestPanel } from "@/workflows/components/suggest-panel"
import { useLatestRun } from "@/workflows/components/workflow-runs-provider"

// The bottom pane under the canvas. Two tabs: Browser (default) shows the
// Browserbase Live View in an iframe while a run is going, Console shows the
// run steps. A run that has not started yet shows an empty-state in both tabs
// rather than a broken iframe or a stray log.
export function BottomPanel() {
  type Tab = "browser" | "console" | "suggest"
  const [tab, setTab] = useState<Tab>("browser")
  const { steps, sessionUrl, isLive } = useLatestRun()

  return (
    <Tabs
      value={tab}
      onValueChange={(next) => setTab(next as Tab)}
      className="size-full gap-0"
    >
      <TabsList className="m-2 w-fit bg-background">
        <TabsTrigger value="browser" className="gap-1.5">
          <Monitor className="size-3.5" />
          Browser
        </TabsTrigger>
        <TabsTrigger value="console" className="gap-1.5">
          <Terminal className="size-3.5" />
          Console
        </TabsTrigger>
        <TabsTrigger value="suggest" className="gap-1.5">
          <Sparkles className="size-3.5" />
          Suggest
        </TabsTrigger>
      </TabsList>

      <TabsContent value="browser" className="min-h-0 flex-1 px-2 pb-2">
        {sessionUrl ? (
          // sandbox and allow attributes are what Browserbase documents for an
          // embedded Live View: the session needs allow-same-origin to bind to
          // its own cookies and allow-scripts to drive the page; clipboard
          // permissions are for copy and paste into the remote browser.
          <iframe
            src={sessionUrl}
            title="Browserbase Live View"
            sandbox="allow-same-origin allow-scripts"
            allow="clipboard-read; clipboard-write"
            className="size-full rounded-md border bg-background"
          />
        ) : (
          <EmptyState
            label={
              isLive
                ? "Waiting for the browser to open."
                : "Press Run. The live browser shows up here."
            }
          />
        )}
      </TabsContent>

      <TabsContent
        value="console"
        className="min-h-0 flex-1 overflow-auto px-3 pb-3"
      >
        {steps.length === 0 ? (
          <EmptyState label="No logs yet. Press Run to start a workflow." />
        ) : (
          <ul className="flex flex-col gap-1 py-1">
            {steps.map((step) => (
              <li
                className="rounded-md border border-border/50 bg-muted/30 p-2 text-xs"
                key={step.id}
              >
                <div className="flex items-center gap-2">
                  <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    {step.status}
                  </span>
                  <span className="font-mono break-all">{step.id}</span>
                </div>
                {step.output ? (
                  <p className="mt-1 whitespace-pre-wrap break-all text-muted-foreground">
                    {step.output}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="suggest" className="min-h-0 flex-1">
        <SuggestPanel />
      </TabsContent>
    </Tabs>
  )
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
      {label}
    </div>
  )
}
