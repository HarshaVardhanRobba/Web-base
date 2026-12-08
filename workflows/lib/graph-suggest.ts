import type { WorkflowGraph } from "@/lib/db/schema"
import { nodeRegistry, type NodeType } from "@/workflows/nodes/settings"

// One piece of advice the suggest panel shows. severity drives the icon; nodeId
// anchors to a specific node when the finding is local to it, undefined when the
// finding is about the graph shape itself.
export type Suggestion = {
  id: string
  severity: "error" | "warn" | "info"
  nodeId?: string
  title: string
  detail: string
}

// Pure analyzer. Reads a graph, returns an ordered list of findings. The 7-point
// checklist from the chat lives here, one check per block. No LLM, no network,
// so this runs on every graph edit without cost.
export function suggestGraph(graph: WorkflowGraph): Suggestion[] {
  const out: Suggestion[] = []
  const { nodes, edges } = graph
  const byId = new Map(nodes.map((n) => [n.id, n]))

  // Reachability from the single trigger. A node that no edge reaches never runs.
  const incoming = new Map<string, string[]>()
  const outgoing = new Map<string, string[]>()
  for (const e of edges) {
    outgoing.set(e.source, [...(outgoing.get(e.source) ?? []), e.target])
    incoming.set(e.target, [...(incoming.get(e.target) ?? []), e.source])
  }

  const triggers = nodes.filter((n) => n.data.kind === "trigger")

  // 1. Trigger present. graphvalidator covers this too, but the suggest panel
  // repeats it so a user who ignores the Run toast still sees the reason.
  if (triggers.length === 0) {
    out.push({
      id: "no-trigger",
      severity: "error",
      title: "No Start node",
      detail: "Add a Start trigger so the workflow has somewhere to begin.",
    })
  } else if (triggers.length > 1) {
    out.push({
      id: "many-triggers",
      severity: "error",
      title: "More than one Start",
      detail: "A workflow runs from one Start trigger. Remove the extras.",
    })
  }

  // 2. First browser node must open a URL. Act, Extract, Observe and Screenshot
  // all run against the current page, so the one before them has to put a page
  // on the screen or they fire on about:blank.
  const browserKinds = new Set<NodeType>([
    "act",
    "extract",
    "observe",
    "screenshot",
  ])
  const trigger = triggers[0]
  if (trigger) {
    const walked = new Set<string>()
    const stack = [trigger.id]
    let sawOpenUrl = false
    while (stack.length) {
      const id = stack.pop()!
      if (walked.has(id)) continue
      walked.add(id)
      const node = byId.get(id)
      if (node) {
        if (node.data.type === "open-url") sawOpenUrl = true
        else if (browserKinds.has(node.data.type as NodeType) && !sawOpenUrl) {
          out.push({
            id: `blank-page:${node.id}`,
            severity: "error",
            nodeId: node.id,
            title: `${nodeRegistry[node.data.type as NodeType].label} runs on a blank page`,
            detail:
              "Put an Open URL node before this one. Act, Extract, Observe and Screenshot all need a page already loaded.",
          })
          break
        }
      }
      for (const next of outgoing.get(id) ?? []) stack.push(next)
    }
  }

  // 3. Act instruction length and shape. A multi-step instruction ("fill the
  // form and submit and wait") loses steps against Stagehand, so flag any Act
  // that chains verbs with "and" or a comma.
  for (const node of nodes) {
    if (node.data.type !== "act") continue
    const text = (node.data.values.instruction ?? "").trim()
    if (!text) {
      out.push({
        id: `act-empty:${node.id}`,
        severity: "error",
        nodeId: node.id,
        title: "Act has no instruction",
        detail: "Add a short instruction like 'click the search button'.",
      })
      continue
    }
    if (/\b(then|and then|after that)\b/i.test(text) || text.split(/,| and /i).length > 2) {
      out.push({
        id: `act-multi:${node.id}`,
        severity: "warn",
        nodeId: node.id,
        title: "Act instruction packs several steps",
        detail:
          "Split it into one Act per verb. One Stagehand instruction runs one action; chained verbs lose the later steps.",
      })
    }
  }

  // 4. Extract needs an instruction naming the target.
  for (const node of nodes) {
    if (node.data.type !== "extract") continue
    const text = (node.data.values.instruction ?? "").trim()
    if (!text) {
      out.push({
        id: `extract-empty:${node.id}`,
        severity: "error",
        nodeId: node.id,
        title: "Extract has no instruction",
        detail: "Say what to pull out, for example 'title and price of the first result'.",
      })
    }
  }

  // 5. Dead Observe. Observe returns a selector; if no downstream node reads
  // observe_x.matches it is a wasted LLM call. Rough check: any later node
  // whose field value mentions the observe id.
  for (const node of nodes) {
    if (node.data.type !== "observe") continue
    const used = nodes.some((other) =>
      Object.values(other.data.values ?? {}).some((v) =>
        typeof v === "string" && v.includes(node.id),
      ),
    )
    if (!used) {
      out.push({
        id: `observe-unused:${node.id}`,
        severity: "warn",
        nodeId: node.id,
        title: "Observe output is not used",
        detail:
          "Nothing downstream references this node. If you only need to click, use Act directly and remove Observe.",
      })
    }
  }

  // 6. Disconnected node. A node with no edges runs never.
  for (const node of nodes) {
    if (node.data.kind === "trigger") continue
    const hasIn = (incoming.get(node.id) ?? []).length > 0
    const hasOut = (outgoing.get(node.id) ?? []).length > 0
    if (!hasIn && !hasOut) {
      out.push({
        id: `orphan:${node.id}`,
        severity: "warn",
        nodeId: node.id,
        title: `${node.data.title} is disconnected`,
        detail: "Connect this node into the chain or delete it.",
      })
    }
  }

  // 7. Ends on something useful. The last node of the chain should produce
  // output the user can read: Extract, Screenshot, or a Log-like step. A chain
  // ending on Observe or Act alone leaves the user with no payload.
  if (trigger) {
    const leaves = nodes.filter(
      (n) => (outgoing.get(n.id) ?? []).length === 0 && n.data.kind !== "trigger",
    )
    for (const leaf of leaves) {
      const producesPayload =
        leaf.data.type === "extract" || leaf.data.type === "screenshot"
      if (!producesPayload && leaf.data.type !== "agent") {
        out.push({
          id: `leaf-noop:${leaf.id}`,
          severity: "info",
          nodeId: leaf.id,
          title: "Workflow ends without a result",
          detail:
            "The last node is not Extract or Screenshot. Add one so the run returns something the user can read.",
        })
      }
    }
  }

  return out
}
