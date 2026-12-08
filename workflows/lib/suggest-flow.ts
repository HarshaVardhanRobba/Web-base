import type { WorkflowGraph } from "@/lib/db/schema"
import { nodeRegistry, type NodeType } from "@/workflows/nodes/settings"

// The LLM only sees node kinds that exist in this registry, keyed by its type.
// Field names come from the registry too so the model cannot invent one.
function describeRegistry(): string {
  return Object.values(nodeRegistry)
    .map((def) => {
      const fields = def.fields.length
        ? def.fields.map((f) => `${f.key} (${f.label})`).join(", ")
        : "none"
      return `- ${def.type} (${def.kind}): fields: ${fields}`
    })
    .join("\n")
}

// Minimal shape the LLM is asked to produce. Positions are not asked for; the
// client lays out the graph in a straight column when it applies the diff.
export type ProposedNode = {
  id: string
  type: NodeType
  values: Record<string, string>
}

export type ProposedGraph = {
  nodes: ProposedNode[]
  edges: { source: string; target: string }[]
  rationale: string
}

const SYSTEM = `You are a workflow planner. You convert a plain-English automation intent into a graph of browser automation nodes.

RULES:
- Output JSON only, no prose outside the fenced block.
- Every node.type MUST be one of the registry kinds listed below.
- Every values key MUST be a field key from that kind's field list.
- Start the graph with exactly one node of type "start".
- A browser action node (act, extract, observe, screenshot) must follow at least one "open-url" node in the chain.
- Keep each Act instruction to a single verb. Split multi-step tasks into separate Act nodes.
- End the chain on an Extract or Screenshot node so the run returns a payload.
- Reference an upstream node's output with the placeholder syntax {{ nodeId.fieldName }}.

REGISTRY:
`

export function buildPrompt(intent: string, current: WorkflowGraph): string {
  return `${SYSTEM}${describeRegistry()}

CURRENT GRAPH (for context, may be empty or wrong):
${JSON.stringify({ nodes: current.nodes.map((n) => ({ id: n.id, type: n.data.type, values: n.data.values })), edges: current.edges.map((e) => ({ source: e.source, target: e.target })) }, null, 2)}

USER INTENT:
${intent}

Return JSON:
{
  "nodes": [{ "id": "...", "type": "...", "values": { ... } }, ...],
  "edges": [{ "source": "...", "target": "..." }, ...],
  "rationale": "one sentence explaining the chosen shape"
}`
}

// Validate against the registry so a hallucinated type or field name is caught
// before it ever reaches the canvas. Throws on first violation with a message
// that names what went wrong.
export function validateProposal(proposal: ProposedGraph): void {
  const kinds = new Set(Object.keys(nodeRegistry))
  const nodeIds = new Set<string>()
  for (const node of proposal.nodes) {
    if (!node.id) throw new Error("node is missing id")
    if (nodeIds.has(node.id)) throw new Error(`duplicate node id: ${node.id}`)
    nodeIds.add(node.id)
    if (!kinds.has(node.type)) {
      throw new Error(`unknown node type: ${node.type}`)
    }
    const def = nodeRegistry[node.type]
    const allowed = new Set(def.fields.map((f) => f.key))
    for (const key of Object.keys(node.values ?? {})) {
      if (!allowed.has(key)) {
        throw new Error(`node ${node.id} (${node.type}): unknown field ${key}`)
      }
    }
  }
  for (const edge of proposal.edges) {
    if (!nodeIds.has(edge.source)) {
      throw new Error(`edge references missing source: ${edge.source}`)
    }
    if (!nodeIds.has(edge.target)) {
      throw new Error(`edge references missing target: ${edge.target}`)
    }
  }
  const starts = proposal.nodes.filter((n) => n.type === "start").length
  if (starts !== 1) {
    throw new Error(`proposal has ${starts} Start nodes, needs exactly 1`)
  }
}

// Pull the first JSON object out of the model response. OpenAI sometimes wraps
// the JSON in a fenced block even when told not to, so strip the fence first.
export function parseProposal(raw: string): ProposedGraph {
  const stripped = raw
    .replace(/^```(?:json)?/m, "")
    .replace(/```\s*$/m, "")
    .trim()
  const parsed = JSON.parse(stripped)
  if (!parsed || typeof parsed !== "object") {
    throw new Error("model response is not an object")
  }
  if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
    throw new Error("model response is missing nodes or edges")
  }
  return parsed as ProposedGraph
}
