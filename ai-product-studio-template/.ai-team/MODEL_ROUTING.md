# Model Routing

Models are interchangeable resources. Assign models based on current evaluated capability, cost, latency, context needs, tool access, and data policy. A provider name is never a role definition.

| Capability Class | Primary Model | Fallback Model | Tool Needs | Use Threshold | Cost Tier | Restrictions | Last Evaluated |
|---|---|---|---|---|---|---|---|
| DEEP REASONING | UNSET | UNSET | repository, reports | consequential ambiguity | high | verify conclusions | NEVER |
| WEB RESEARCH | UNSET | UNSET | web, citation capture | external evidence needed | medium | preserve sources and dates | NEVER |
| CODING | UNSET | UNSET | isolated worktree, tests | approved implementation | medium | path lease required | NEVER |
| DESIGN | UNSET | UNSET | visual and product context | interface work | medium | follow product language | NEVER |
| ARCHITECTURE | UNSET | UNSET | repository, dependency docs | material system change | high | owner escalation for major decision | NEVER |
| LARGE REPOSITORY ANALYSIS | UNSET | UNSET | repository search | broad audit | high | read-only by default | NEVER |
| SCIENTIFIC REVIEW | UNSET | UNSET | papers, data, methods | scientific claim | high | specialist evidence required | NEVER |
| TESTING | UNSET | UNSET | test environment | implementation candidate | medium | independent from builder | NEVER |
| FAST CHEAP TASKS | UNSET | UNSET | limited | low-risk formatting or extraction | low | no consequential decisions | NEVER |
| MULTIMODAL | UNSET | UNSET | images, maps, documents | visual evidence needed | medium | record input provenance | NEVER |

Use a higher-cost model only when task consequence, ambiguity, specialist reasoning, context size, or verification value justifies it. Route sensitive data only to approved systems.
