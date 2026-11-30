# ClearTrace × Meko — Baseline Audit Report (12 Decision Traces)

- **Datapack:** `dp_lending_prescreen_v2`
- **Pipeline:** Intake & Verification → Credit & Risk → Policy & Compliance → Final Underwriter
- **Total Pre-Loaded Traces:** 12 (`LN-2026-0101` through `LN-2026-0112`)

## Summary Findings
- **Decisions:** 6 Approved (`LN-0101`, `LN-0104`, `LN-0106`, `LN-0108`, `LN-0109`, `LN-0112`), 3 Conditional (`LN-0102`, `LN-0105`, `LN-0111`), 3 Declined (`LN-0103`, `LN-0107`, `LN-0110`).
- **ECOA Transparency (`POL-5.0`):** 100% of Conditional and Declined decisions carry explicit, non-protected-class reason codes mapped directly to verified tool outputs.
- **Trace & Resume Recovery:** `LN-2026-0108` successfully recovered from an Agent 3 HTTP 503 outage using checkpoint `cp_0108_credit`, preserving 1,840 tokens and preventing a duplicate hard credit inquiry.
- **Counterfactual Replay:** `LN-2026-0112` replayed `LN-2026-0110` from the Intake checkpoint with a right-sized $12,000 / 60-month offer, demonstrating how reducing DTI from 57.6% to 42.9% flips the outcome from Declined to Approved.

> Note: Open **View 4 (Audit Report)** inside [index.html](../index.html) to generate and export an updated live Markdown/JSON/PDF report after running or resuming new cases in the Trace & Resume Lab.
