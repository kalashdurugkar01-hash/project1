# Explain This Decision — Non-Technical 2-Minute Walkthrough

This walkthrough is built directly from the Meko decision traces in `data/traces.js`.

---

## Featured Decision: `LN-2026-0102` (Priya Nair — $22,000 Debt Consolidation)

### The 10-Second Answer
**Outcome: CONDITIONAL APPROVAL**  
The agent team granted Conditional Approval despite Priya's **45.5% debt-to-income ratio (DTI)** exceeding the standard 43.0% ceiling, because her **742 credit score** and **9 months of liquid cash reserves** qualified for Policy Exception **POL-4.2B**, backed by a historical Meko memory precedent showing a **0.8% default rate** for this profile.

### Step-by-Step Handoff Across 4 Agents
1. **Intake & Verification Agent (440 ms):** Verified Priya's $96,000 annual income ($8,000/month), 4 years at her employer, and $32,760 in liquid checking/savings (~9 months of reserves). Saved checkpoint `cp_0102_intake`.
2. **Credit & Risk Agent (560 ms):** Pulled a 742 FICO score and calculated that adding the new $690/month payment to her $2,950 existing debt equals **45.5% DTI**. Because 45.5% > 43.0%, it flagged the case for a compensating-factor check instead of auto-approving. Saved checkpoint `cp_0102_credit`.
3. **Policy & Compliance Agent (610 ms):** Retrieved rule **POL-4.2B** from Meko Knowledge (*allows up to 47% DTI when FICO >= 720 and liquid reserves >= 6 months*) and recalled Meko Team Memory `precedent:high_reserve_dti_override` (*0.8% default rate in Q3-2026*).
4. **Final Underwriter Agent (420 ms):** Chose **Conditional Approval** (9.4% APR, subject to uploading a 60-day reserve statement). Auto-approve was rejected because DTI > 43% requires documented reserve proof; Hard Decline was rejected because POL-4.2B explicitly covers this case.

### What Would Flip This Decision?
- **Upgrade to Instant Approval:** Paying down ~$200/month in existing debt to bring DTI to <= 43.0%.
- **Downgrade to Decline:** If liquid reserves turned out to be under 6 months on statement review.

---

## Trace & Resume Walkthrough: `LN-2026-0108` (Sofia Lindholm — $28,000 Home Renovation)

1. **Agents 1 & 2 succeeded** ($102k verified income, 718 FICO, 33.9% DTI) and saved Meko checkpoint `cp_0108_credit`.
2. **Agent 3 (Policy & Compliance) failed** on Run #1 due to an **HTTP 503 timeout** on `policy_rule_check`.
3. **Trace & Resume:** On Run #2, Agent 3 restored `cp_0108_credit` directly from Meko — **saving 1,840 tokens** and avoiding a duplicate credit bureau pull — cleared `POL-1.1`, `POL-2.3`, and `POL-3.1`, and Agent 4 issued **APPROVED** at 8.4% APR.
