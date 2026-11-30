# ClearTrace × Meko — Show Your Work

**Explainable Multi-Agent Loan Pre-Screening** built around Meko's context, memory, conversation, and Trace & Resume architecture. Anyone — regulator, auditor, customer, or judge — can answer *"why did the agent do that?"* in **under 2 minutes**.

## Judge 2-Minute Walkthrough
1. Open [index.html](index.html) in any browser.
2. **View 1 — Explain This Decision (2-Min Read):** Starts on `LN-2026-0102` (Priya Nair). Immediately see the one-sentence verdict, the 3 deciding factors (`45.5% DTI > 43%` saved by `742 FICO + 9 months reserves` under `POL-4.2B`), rejected alternatives, counterfactual (*what would flip it*), and the 4-agent handoff story.
3. **View 2 — Meko Portal Trace View:** Inspect the 4-agent span waterfall (`Intake → Credit & Risk → Policy & Compliance → Final Underwriter`), per-turn reasoning, `memory_recall` / `knowledge_search` / `memory_write` / `checkpoint_save` ops, tool I/O, token costs, and the shared Meko `conversation_add_message` thread.
4. **View 3 — Trace & Resume Lab:**
   - Select **"Simulate HTTP 503 Failure at Agent 3 (Policy & Compliance)"** and click **Run Multi-Agent Decision**.
   - Watch the workflow halt cleanly while Meko preserves `cp_*_credit`.
   - Click **Resume from Meko Trace** to pick up from Agent 3 without re-running Intake or Credit Bureau calls.
   - Or tweak loan terms in **Counterfactual Replay** to see how a Declined case (`LN-2026-0110`) flips to Approved (`LN-2026-0112`).
5. **View 4 — Audit Report:** Live portfolio audit across all 12+ decision traces with ECOA compliance coverage, top policy/memory drivers, handoff integrity verification, and one-click `.md` / `.json` / PDF export.

## Meko at the Core

| Meko Feature | How ClearTrace Uses It |
|---|---|
| **Decision traces** | Captures reasoning, tool I/O, latencies, token costs, and model per agent turn (`tr_meko_ln_*`). |
| **Conversations** | Logs cross-agent handoff messages (`conversation_add_message`) inside shared `conv_ln_*` threads. |
| **Memory & knowledge operations** | Records every `POL-*` knowledge lookup, precedent/KYC `memory_recall`, and verdict `memory_write`. |
| **Trace and resume** | Saves step checkpoints (`cp_*`) so mid-run failures resume cleanly without duplicate bureau pulls (`LN-2026-0108`). |
| **Portal trace view** | Interactive span waterfall and turn-by-turn inspector synced with the 2-Minute Explainer. |

## Connecting Live Agents to Hosted Meko MCP
Point any MCP-compatible agent client (Claude Code, Cursor, Codex, Antigravity) to Meko's hosted MCP server:

```json
{
  "mcpServers": {
    "meko": {
      "url": "https://mcp.mekodata.ai/mcp"
    }
  }
}
```

Use Datapack `dp_lending_prescreen_v2` and instruct agents to checkpoint after each stage and resume from the latest `cp_*` checkpoint on failure.
