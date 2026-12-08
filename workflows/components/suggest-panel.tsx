"use client"

import { useLiveblocksFlow } from "@liveblocks/react-flow"
import type { Edge, EdgeChange, NodeChange } from "@xyflow/react"
import {
  AlertTriangle,
  Info,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react"
import { useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { suggestFlowAction } from "@/workflows/actions"
import { suggestGraph, type Suggestion } from "@/workflows/lib/graph-suggest"
import type { ProposedGraph } from "@/workflows/lib/suggest-flow"
import { nodeRegistry, type StepNodeType } from "@/workflows/nodes/settings"

// The Suggest tab. Top half shows static analyzer findings on the current
// graph, bottom half takes an intent sentence and asks the LLM for a full
// replacement graph which the user previews and applies.
export function SuggestPanel() {
  const { nodes, edges, onNodesChange, onEdgesChange } = useLiveblocksFlow<
    StepNodeType,
    Edge
  >({ suspense: true })

  const findings = useMemo(
    () => suggestGraph({ nodes, edges }),
    [nodes, edges],
  )

  const [intent, setIntent] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proposal, setProposal] = useState<ProposedGraph | null>(null)

  async function onAsk() {
    if (!intent.trim()) return
    setLoading(true)
    setError(null)
    setProposal(null)
    try {
      const result = await suggestFlowAction({
        intent,
        graph: { nodes, edges },
      })
      if (result.ok) setProposal(result.proposal)
      else setError(result.error)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  function onApply() {
    if (!proposal) return
    // Replace the whole graph in one shot: remove every existing node (which
    // takes its attached edges with it through React Flow), then add the
    // proposed ones in a column so a user can immediately see the shape.
    const removes: NodeChange<StepNodeType>[] = nodes.map((n) => ({
      type: "remove",
      id: n.id,
    }))
    if (removes.length) onNodesChange(removes)
    const edgeRemoves: EdgeChange<Edge>[] = edges.map((e) => ({
      type: "remove",
      id: e.id,
    }))
    if (edgeRemoves.length) onEdgesChange(edgeRemoves)

    const adds: NodeChange<StepNodeType>[] = proposal.nodes.map((pn, i) => {
      const def = nodeRegistry[pn.type]
      const node: StepNodeType = {
        id: pn.id,
        type: "step",
        position: { x: 0, y: i * 140 },
        data: {
          type: pn.type,
          kind: def.kind,
          title: def.label,
          values: pn.values ?? {},
        },
      }
      return { type: "add", item: node }
    })
    onNodesChange(adds)

    const edgeAdds: EdgeChange<Edge>[] = proposal.edges.map((e, i) => ({
      type: "add",
      item: {
        id: `e_${i}_${e.source}_${e.target}`,
        source: e.source,
        target: e.target,
        type: "shiny",
      } as Edge,
    }))
    onEdgesChange(edgeAdds)

    setProposal(null)
    setIntent("")
  }

  return (
    <div className="flex size-full flex-col gap-3 overflow-auto px-3 pb-3">
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Findings
        </h3>
        {findings.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Flow looks clean. Nothing to flag.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {findings.map((f) => (
              <FindingItem key={f.id} finding={f} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2 border-t pt-3">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Ask for a flow
        </h3>
        <textarea
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
          placeholder="What do you want to automate? Example: Search Flipkart for running shoes and get the first result title and price."
          rows={3}
          className="w-full resize-none rounded-md border bg-background p-2 text-xs"
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={onAsk}
            disabled={loading || !intent.trim()}
            className="gap-1.5"
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            Suggest a flow
          </Button>
          {error ? (
            <span className="text-xs text-destructive">{error}</span>
          ) : null}
        </div>

        {proposal ? (
          <div className="mt-2 rounded-md border bg-muted/30 p-2">
            <p className="text-xs italic text-muted-foreground">
              {proposal.rationale}
            </p>
            <ol className="mt-2 flex flex-col gap-1 text-xs">
              {proposal.nodes.map((n, i) => {
                const def = nodeRegistry[n.type]
                return (
                  <li
                    key={n.id}
                    className="rounded border border-border/50 bg-background p-1.5"
                  >
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {i + 1}. {def.label}
                    </div>
                    {Object.entries(n.values ?? {}).map(([k, v]) => (
                      <div
                        key={k}
                        className="truncate font-mono text-[10px] text-muted-foreground"
                      >
                        {k}: {v}
                      </div>
                    ))}
                  </li>
                )
              })}
            </ol>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={onApply}>
                Apply to canvas
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setProposal(null)}
              >
                Discard
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}

function FindingItem({ finding }: { finding: Suggestion }) {
  const Icon =
    finding.severity === "error"
      ? XCircle
      : finding.severity === "warn"
        ? AlertTriangle
        : Info
  const color =
    finding.severity === "error"
      ? "text-destructive"
      : finding.severity === "warn"
        ? "text-amber-500"
        : "text-muted-foreground"
  return (
    <li className="flex gap-2 rounded-md border border-border/50 bg-muted/30 p-2 text-xs">
      <Icon className={`mt-0.5 size-3.5 shrink-0 ${color}`} />
      <div className="flex flex-col">
        <span className="font-medium">{finding.title}</span>
        <span className="text-muted-foreground">{finding.detail}</span>
      </div>
    </li>
  )
}
