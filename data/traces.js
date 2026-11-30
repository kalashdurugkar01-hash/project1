/**
 * ClearTrace x Meko — Knowledge Base, Initial Shared Memory & 12+ Multi-Agent Decision Traces
 * Domain: Explainable Multi-Agent Loan Pre-Screening
 * Agents: Intake & Verification -> Credit & Risk -> Policy & Compliance -> Final Underwriter
 */

window.MEKO_KNOWLEDGE_BASE = [
  {
    id: 'POL-1.1',
    title: 'Minimum Credit Score & Tier Thresholds',
    category: 'Credit Policy',
    summary: 'Prime auto-approval requires FICO >= 700. Near-prime manual/conditional review applies for 640-699. Below 620 is hard-declined unless secured.',
    rule: { primeMin: 700, conditionalMin: 640, hardFloor: 620 }
  },
  {
    id: 'POL-2.3',
    title: 'Debt-to-Income (DTI) Ceiling',
    category: 'Affordability',
    summary: 'Standard maximum back-end DTI (including proposed loan payment) is 43.0%. Hard statutory ceiling is 50.0% across all unsecured products.',
    rule: { standardMaxDti: 43, hardMaxDti: 50 }
  },
  {
    id: 'POL-3.1',
    title: 'Employment & Income Stability',
    category: 'Verification',
    summary: 'Verified income with >= 24 months continuous employment receives full weight. Under 12 months requires 6+ months liquid reserves or co-signer.',
    rule: { preferredYears: 2, minYearsWithoutReserves: 1 }
  },
  {
    id: 'POL-4.2B',
    title: 'High-Reserve Compensating Factor Exception',
    category: 'Policy Exception',
    summary: 'Applicants with FICO >= 720 and liquid reserves >= 6x monthly obligations may exceed 43% DTI up to 47% DTI with Conditional or Approved status.',
    rule: { minFico: 720, minReserveMonths: 6, maxExtendedDti: 47 }
  },
  {
    id: 'POL-5.0',
    title: 'Fair Lending & Adverse Action Transparency (ECOA)',
    category: 'Compliance',
    summary: 'Every Conditional or Declined decision must record specific, non-protected-class ECOA reason codes traceable to verified data operations.',
    rule: { requiresReasonCodes: true }
  },
  {
    id: 'POL-6.4',
    title: 'Sanctions & Identity Fuzzy-Match Resolution',
    category: 'AML / KYC',
    summary: 'Potential OFAC/KYC name collisions require date-of-birth and tax-ID secondary verification or prior cleared Meko memory precedent before proceeding.',
    rule: { requireSecondaryCheck: true }
  }
];

window.MEKO_INITIAL_MEMORIES = [
  {
    id: 'mem_001',
    key: 'precedent:high_reserve_dti_override',
    scope: 'Underwriting Team Memory',
    content: 'Audit precedent Q3-2026: Applicants with DTI 43-47% who hold >= 6 months verified liquid reserves and FICO >= 720 have a 0.8% default rate; POL-4.2B exception is preferred over blanket decline.',
    confidence: 0.96,
    updatedAt: '2026-11-12T09:15:00Z'
  },
  {
    id: 'mem_002',
    key: 'kyc:cleared_false_positive_elena_rostova',
    scope: 'Compliance Memory',
    content: 'Applicant Elena Rostova (DOB 1988-04-19, SSN-4: 8821) previously cleared OFAC fuzzy name collision against watchlist entry #OF-9921 in Q1-2026.',
    confidence: 0.99,
    updatedAt: '2026-11-18T14:22:00Z'
  },
  {
    id: 'mem_003',
    key: 'risk:gig_income_haircut_guideline',
    scope: 'Credit Risk Memory',
    content: 'When self-employed or 1099 income tenure is < 18 months, apply 15% volatility haircut before calculating DTI unless 12 months bank statements confirm stability.',
    confidence: 0.91,
    updatedAt: '2026-11-20T11:04:00Z'
  },
  {
    id: 'mem_004',
    key: 'customer:repeat_borrower_marcus_chen',
    scope: 'Customer Relationship Memory',
    content: 'Marcus Chen completed a 36-month auto loan in Oct 2025 with 36/36 on-time payments and zero NSF events.',
    confidence: 0.98,
    updatedAt: '2026-11-21T16:40:00Z'
  }
];

/**
 * Helper to build structured Meko trace records cleanly without duplicating boilerplate.
 */
function buildPrecomputedTrace(spec) {
  let offset = 0;
  let totalTokens = 0;
  let totalCost = 0;
  let reads = 0;
  let writes = 0;
  let knowledgeHits = 0;
  let checkpoints = 0;

  const agents = spec.agents.map((ag) => {
    const startOffsetMs = offset;
    offset += ag.durationMs;
    const tokens = ag.tokensIn + ag.tokensOut;
    totalTokens += tokens;
    const costUsd = Number(((ag.tokensIn * 0.0000015) + (ag.tokensOut * 0.000006)).toFixed(4));
    totalCost += costUsd;

    ag.turns.forEach((t) => {
      (t.memoryOps || []).forEach((op) => {
        if (op.op === 'memory_recall') reads += 1;
        if (op.op === 'memory_write') writes += 1;
        if (op.op === 'knowledge_search') knowledgeHits += 1;
        if (op.op === 'checkpoint_save') checkpoints += 1;
      });
    });

    return {
      ...ag,
      startOffsetMs,
      costUsd
    };
  });

  return {
    traceId: spec.traceId,
    caseId: spec.caseId,
    datapackId: 'dp_lending_prescreen_v2',
    timestamp: spec.timestamp,
    applicant: spec.applicant,
    metrics: spec.metrics,
    outcome: spec.outcome,
    status: spec.status || 'COMPLETED',
    confidence: spec.confidence,
    totalLatencyMs: offset,
    totalTokens,
    estimatedCostUsd: Number(totalCost.toFixed(4)),
    memoryOpsSummary: { reads, writes, knowledgeHits, checkpoints },
    checkpoint: spec.checkpoint || null,
    replaySourceId: spec.replaySourceId || null,
    summary2Min: spec.summary2Min,
    agents
  };
}

function makeStandardAgents(cfg) {
  return [
    {
      agentId: 'intake',
      agentName: 'Intake & Verification Agent',
      role: 'Document extraction, KYC screen & memory check',
      model: 'gemini-3.5-flash',
      durationMs: cfg.intake.durationMs,
      tokensIn: cfg.intake.tokensIn,
      tokensOut: cfg.intake.tokensOut,
      status: cfg.intake.status || 'SUCCESS',
      plainEnglishSummary: cfg.intake.plain,
      handoffToNext: cfg.intake.handoff,
      turns: cfg.intake.turns
    },
    {
      agentId: 'credit',
      agentName: 'Credit & Risk Agent',
      role: 'Bureau pull, DTI math & risk tiering',
      model: 'gemini-3.5-flash',
      durationMs: cfg.credit.durationMs,
      tokensIn: cfg.credit.tokensIn,
      tokensOut: cfg.credit.tokensOut,
      status: cfg.credit.status || 'SUCCESS',
      plainEnglishSummary: cfg.credit.plain,
      handoffToNext: cfg.credit.handoff,
      turns: cfg.credit.turns
    },
    {
      agentId: 'policy',
      agentName: 'Policy & Compliance Agent',
      role: 'Policy retrieval, exception check & ECOA guardrails',
      model: 'gemini-4-hydrogen',
      durationMs: cfg.policy.durationMs,
      tokensIn: cfg.policy.tokensIn,
      tokensOut: cfg.policy.tokensOut,
      status: cfg.policy.status || 'SUCCESS',
      plainEnglishSummary: cfg.policy.plain,
      handoffToNext: cfg.policy.handoff,
      turns: cfg.policy.turns
    },
    {
      agentId: 'underwriter',
      agentName: 'Final Underwriter Agent',
      role: 'Cross-agent synthesis, counterfactual check & verdict',
      model: 'gemini-4-hydrogen',
      durationMs: cfg.underwriter.durationMs,
      tokensIn: cfg.underwriter.tokensIn,
      tokensOut: cfg.underwriter.tokensOut,
      status: cfg.underwriter.status || 'SUCCESS',
      plainEnglishSummary: cfg.underwriter.plain,
      handoffToNext: cfg.underwriter.handoff,
      turns: cfg.underwriter.turns
    }
  ];
}

window.INITIAL_DECISION_TRACES = [
  // 1. Clean Prime Approval with Loyalty Memory
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0101',
    caseId: 'LN-2026-0101',
    timestamp: '2026-11-29T09:12:14Z',
    applicant: {
      name: 'Marcus Chen',
      creditScore: 768,
      annualIncome: 118000,
      monthlyDebt: 1850,
      loanAmount: 25000,
      termMonths: 36,
      purpose: 'Home Improvement',
      employmentYears: 5.5,
      liquidReservesMonths: 8,
      priorCustomer: true
    },
    metrics: { dtiPercent: 26.8, proposedMonthlyPayment: 784, riskTier: 'PRIME_A' },
    outcome: 'APPROVED',
    confidence: 0.97,
    summary2Min: {
      headline: 'Approved $25,000 immediately because Marcus has a 768 credit score, low 26.8% debt-to-income ratio, and a verified on-time loan history in Meko memory.',
      decidingFactors: [
        { type: 'positive', text: '768 FICO exceeds Prime threshold (>= 700) by 68 points' },
        { type: 'positive', text: 'Post-loan DTI of 26.8% sits well under the 43.0% policy ceiling' },
        { type: 'positive', text: 'Meko memory confirmed 36/36 on-time payments on prior 2025 loan' }
      ],
      rejectedAlternatives: 'Conditional review was rejected because no policy exceptions or income haircuts were needed; Decline was ruled out across all affordability checks.',
      whatWouldFlip: 'Only a major drop in credit score below 640 or adding > $1,600/month in new debt would alter approval.',
      ecoaReasonCodes: []
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 410, tokensIn: 620, tokensOut: 210,
        plain: 'Verified Marcus Chen’s identity, confirmed 5.5 years of W-2 employment, and recalled his prior 36-month on-time payment record from Meko Memory.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 9833, loyaltyFlag: 'VERIFIED_36_ON_TIME' },
        turns: [
          {
            turnId: 't1', turnNumber: 1, title: 'Verify Income & Recall Customer History', latencyMs: 410, tokens: 830,
            reasoning: 'Applicant flagged prior relationship. Recalled Meko customer memory before running full document verification to confirm standing.',
            conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0101', message: 'KYC cleared for Marcus Chen. Verified $9,833/mo W-2 income and recalled clean 2025 loan payoff.' },
            memoryOps: [
              { op: 'memory_recall', key: 'customer:repeat_borrower_marcus_chen', queryOrValue: 'Matched 36/36 on-time payment history (Oct 2025)', scoreOrDetail: 'similarity 0.98' },
              { op: 'checkpoint_save', key: 'cp_0101_intake', queryOrValue: 'Persisted verified KYC & income payload', scoreOrDetail: 'step 1/4' }
            ],
            toolCalls: [
              { tool: 'income_verify_plaid', input: { applicant: 'Marcus Chen', employers: 1 }, output: { verifiedAnnual: 118000, tenureYears: 5.5, status: 'VERIFIED' }, latencyMs: 195, status: 'OK' }
            ]
          }
        ]
      },
      credit: {
        durationMs: 530, tokensIn: 780, tokensOut: 290,
        plain: 'Pulled a 768 FICO score and calculated a post-loan Debt-to-Income ratio of 26.8% ($1,850 existing + $784 new payment on $9,833 monthly income).',
        handoff: { fico: 768, dtiPercent: 26.8, proposedPayment: 784, riskTier: 'PRIME_A' },
        turns: [
          {
            turnId: 't2', turnNumber: 1, title: 'Bureau Pull & DTI Calculation', latencyMs: 530, tokens: 1070,
            reasoning: 'Using verified income $9,833/mo and $25k over 36m at ~7.9% APR ($784/mo), total debt becomes $2,634/mo = 26.8% DTI.',
            conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0101', message: 'FICO 768, DTI 26.8%. Risk tier assigned: PRIME_A.' },
            memoryOps: [
              { op: 'checkpoint_save', key: 'cp_0101_credit', queryOrValue: 'Saved bureau score & DTI calculation', scoreOrDetail: 'step 2/4' }
            ],
            toolCalls: [
              { tool: 'credit_bureau_lookup', input: { ssnLast4: '4412' }, output: { fico: 768, delinquencies: 0, utilization: 0.14 }, latencyMs: 280, status: 'OK' },
              { tool: 'dti_calculator', input: { monthlyIncome: 9833, existingDebt: 1850, newPayment: 784 }, output: { dtiPercent: 26.8 }, latencyMs: 42, status: 'OK' }
            ]
          }
        ]
      },
      policy: {
        durationMs: 460, tokensIn: 910, tokensOut: 260,
        plain: 'Checked Meko Knowledge policies POL-1.1 (Credit >= 700) and POL-2.3 (DTI <= 43%). Every threshold passed with zero exceptions required.',
        handoff: { policyPass: true, exceptionsUsed: [], ecoaCodes: [] },
        turns: [
          {
            turnId: 't3', turnNumber: 1, title: 'Policy Rule Validation', latencyMs: 460, tokens: 1170,
            reasoning: 'FICO 768 >= 700 (POL-1.1) and DTI 26.8% <= 43% (POL-2.3). Employment 5.5y >= 2y (POL-3.1). Fully compliant.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0101', message: 'All lending rules passed (POL-1.1, POL-2.3, POL-3.1). No exceptions required.' },
            memoryOps: [
              { op: 'knowledge_search', key: 'POL-1.1, POL-2.3, POL-3.1', queryOrValue: 'Prime credit >= 700, DTI <= 43%, employment >= 2y', scoreOrDetail: '3 rules matched' },
              { op: 'checkpoint_save', key: 'cp_0101_policy', queryOrValue: 'Compliance clearance recorded', scoreOrDetail: 'step 3/4' }
            ],
            toolCalls: [
              { tool: 'policy_rule_check', input: { fico: 768, dti: 26.8, years: 5.5 }, output: { compliant: true, flags: [] }, latencyMs: 68, status: 'OK' }
            ]
          }
        ]
      },
      underwriter: {
        durationMs: 390, tokensIn: 840, tokensOut: 240,
        plain: 'Confirmed unanimous agreement across all three upstream agents and issued an Approved decision with Prime Tier A pricing.',
        handoff: { decision: 'APPROVED', aprOffered: 7.9, reasonSummary: 'Prime credit and low DTI' },
        turns: [
          {
            turnId: 't4', turnNumber: 1, title: 'Synthesize & Persist Decision Memory', latencyMs: 390, tokens: 1080,
            reasoning: 'All upstream checks passed cleanly with high confidence (0.97). Wrote decision summary to Meko Datapack.',
            conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0101', message: 'Final Decision: APPROVED ($25,000, 36m, 7.9% APR).' },
            memoryOps: [
              { op: 'memory_write', key: 'decision:ln_0101', queryOrValue: 'Approved Marcus Chen ($25k) — PRIME_A, 26.8% DTI', scoreOrDetail: 'persisted' }
            ],
            toolCalls: []
          }
        ]
      }
    })
  }),

  // 2. High-DTI Saved by High-Reserve Policy Exception (Meko Memory Precedent!)
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0102',
    caseId: 'LN-2026-0102',
    timestamp: '2026-11-29T09:41:02Z',
    applicant: {
      name: 'Priya Nair',
      creditScore: 742,
      annualIncome: 96000,
      monthlyDebt: 2950,
      loanAmount: 22000,
      termMonths: 36,
      purpose: 'Debt Consolidation',
      employmentYears: 4.0,
      liquidReservesMonths: 9,
      priorCustomer: false
    },
    metrics: { dtiPercent: 45.5, proposedMonthlyPayment: 690, riskTier: 'PRIME_EXCEPTION' },
    outcome: 'CONDITIONAL',
    confidence: 0.89,
    summary2Min: {
      headline: 'Granted Conditional Approval despite a 45.5% DTI because Priya holds a 742 FICO and 9 months of liquid reserves, matching Meko Policy Exception POL-4.2B.',
      decidingFactors: [
        { type: 'warning', text: 'Post-loan DTI of 45.5% exceeds the standard 43.0% ceiling by 2.5%' },
        { type: 'positive', text: '742 FICO (>= 720) + 9 months cash reserves (>= 6 months) satisfy POL-4.2B' },
        { type: 'positive', text: 'Meko Team Memory precedent showed 0.8% default rate for this exact profile' }
      ],
      rejectedAlternatives: 'Auto-Approve was rejected because DTI > 43% requires reserve verification; Hard Decline was rejected because POL-4.2B permits up to 47% DTI with >= 6 months reserves.',
      whatWouldFlip: 'Paying down $200/month in existing revolving debt (DTI <= 43%) upgrades this to instant Prime Approval.',
      ecoaReasonCodes: ['COND-RES-VERIFY: Conditional on 60-day liquid reserve bank statement upload']
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 440, tokensIn: 650, tokensOut: 230,
        plain: 'Verified Priya Nair’s $96,000 salary and flagged $32,760 in liquid checking/savings (~9 months of total debt obligations).',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 8000, liquidReservesMonths: 9 },
        turns: [
          {
            turnId: 't1', turnNumber: 1, title: 'Verify Income & Liquid Reserves', latencyMs: 440, tokens: 880,
            reasoning: 'Standard income check plus balance check revealed 9 months of liquid reserves.',
            conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0102', message: 'Priya Nair verified: $8,000/mo income, 4y tenure, 9 months liquid reserves.' },
            memoryOps: [
              { op: 'checkpoint_save', key: 'cp_0102_intake', queryOrValue: 'Verified income & 9-month reserve balance', scoreOrDetail: 'step 1/4' }
            ],
            toolCalls: [
              { tool: 'income_verify_plaid', input: { applicant: 'Priya Nair' }, output: { verifiedAnnual: 96000, liquidBalance: 32760, status: 'VERIFIED' }, latencyMs: 220, status: 'OK' }
            ]
          }
        ]
      },
      credit: {
        durationMs: 560, tokensIn: 820, tokensOut: 310,
        plain: 'Pulled 742 FICO and computed 45.5% DTI—above the standard 43% cap, so Credit flagged the case for compensating-factor policy lookup.',
        handoff: { fico: 742, dtiPercent: 45.5, proposedPayment: 690, riskTier: 'BORDERLINE_DTI' },
        turns: [
          {
            turnId: 't2', turnNumber: 1, title: 'Calculate DTI & Flag Standard Cap Breach', latencyMs: 560, tokens: 1130,
            reasoning: '($2,950 + $690) / $8,000 = 45.5% DTI. Exceeds 43.0% standard limit but remains under 50.0% hard cap.',
            conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0102', message: 'FICO 742 is strong, but DTI 45.5% breaches 43% standard threshold. Requesting policy exception check.' },
            memoryOps: [
              { op: 'checkpoint_save', key: 'cp_0102_credit', queryOrValue: 'Flagged 45.5% DTI for POL-4.2B check', scoreOrDetail: 'step 2/4' }
            ],
            toolCalls: [
              { tool: 'credit_bureau_lookup', input: { ssnLast4: '1904' }, output: { fico: 742, delinquencies: 0, utilization: 0.31 }, latencyMs: 290, status: 'OK' },
              { tool: 'dti_calculator', input: { monthlyIncome: 8000, existingDebt: 2950, newPayment: 690 }, output: { dtiPercent: 45.5 }, latencyMs: 38, status: 'OK' }
            ]
          }
        ]
      },
      policy: {
        durationMs: 610, tokensIn: 1050, tokensOut: 340,
        plain: 'Retrieved POL-4.2B from Knowledge and recalled Q3 underwriting precedent from Meko Memory, confirming that 742 FICO + 9m reserves qualifies for an exception up to 47% DTI.',
        handoff: { policyPass: true, exceptionsUsed: ['POL-4.2B'], ecoaCodes: ['COND-RES-VERIFY'] },
        turns: [
          {
            turnId: 't3', turnNumber: 1, title: 'Exception Retrieval & Precedent Recall', latencyMs: 610, tokens: 1390,
            reasoning: 'Standard POL-2.3 fails (45.5% > 43%), so searched Meko Knowledge for compensating-factor exceptions and recalled Q3 audit memory.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0102', message: 'POL-4.2B applies: FICO 742 >= 720, reserves 9m >= 6m, DTI 45.5% <= 47%. Recommend Conditional Approval.' },
            memoryOps: [
              { op: 'knowledge_search', key: 'POL-4.2B', queryOrValue: 'High-reserve compensating factor allows DTI up to 47%', scoreOrDetail: 'score 0.95' },
              { op: 'memory_recall', key: 'precedent:high_reserve_dti_override', queryOrValue: 'Q3-2026 precedent: 0.8% default rate for 43-47% DTI w/ >=6m reserves', scoreOrDetail: 'similarity 0.94' },
              { op: 'checkpoint_save', key: 'cp_0102_policy', queryOrValue: 'Applied POL-4.2B exception', scoreOrDetail: 'step 3/4' }
            ],
            toolCalls: [
              { tool: 'policy_rule_check', input: { fico: 742, dti: 45.5, reserveMonths: 9 }, output: { standardPass: false, exceptionPass: true, rule: 'POL-4.2B' }, latencyMs: 85, status: 'OK' }
            ]
          }
        ]
      },
      underwriter: {
        durationMs: 420, tokensIn: 890, tokensOut: 270,
        plain: 'Issued Conditional Approval pending a 60-day reserve statement upload, preserving audit traceability to POL-4.2B and Q3 precedent.',
        handoff: { decision: 'CONDITIONAL', condition: 'Upload 60-day reserve statement', aprOffered: 9.4 },
        turns: [
          {
            turnId: 't4', turnNumber: 1, title: 'Issue Conditional Verdict & Log Precedent', latencyMs: 420, tokens: 1160,
            reasoning: 'Auto-decline would wrongly reject a low-default borrower; full approval violates POL-2.3 without documented reserve proof. Conditional is optimal.',
            conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0102', message: 'Final Decision: CONDITIONAL APPROVAL under POL-4.2B.' },
            memoryOps: [
              { op: 'memory_write', key: 'decision:ln_0102', queryOrValue: 'Conditional approval for Priya Nair under POL-4.2B (45.5% DTI, 9m reserves)', scoreOrDetail: 'persisted' }
            ],
            toolCalls: []
          }
        ]
      }
    })
  }),

  // 3. Hard Decline: Low FICO & High DTI (ECOA Reason Codes)
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0103',
    caseId: 'LN-2026-0103',
    timestamp: '2026-11-29T10:05:44Z',
    applicant: {
      name: 'Devon Brooks',
      creditScore: 594,
      annualIncome: 52000,
      monthlyDebt: 1920,
      loanAmount: 18000,
      termMonths: 36,
      purpose: 'Vehicle Repair & Bills',
      employmentYears: 1.4,
      liquidReservesMonths: 0.5,
      priorCustomer: false
    },
    metrics: { dtiPercent: 58.6, proposedMonthlyPayment: 620, riskTier: 'SUBPRIME_HIGH' },
    outcome: 'DECLINED',
    confidence: 0.99,
    summary2Min: {
      headline: 'Declined $18,000 request because both the 594 credit score (below 620 floor) and 58.6% DTI (above 50% statutory cap) breached hard lending limits.',
      decidingFactors: [
        { type: 'negative', text: '594 FICO falls 26 points below the 620 hard floor (POL-1.1)' },
        { type: 'negative', text: '58.6% post-loan DTI exceeds the 50.0% statutory maximum (POL-2.3)' },
        { type: 'negative', text: 'Only 0.5 months liquid reserves — ineligible for compensating exceptions' }
      ],
      rejectedAlternatives: 'Conditional review was rejected because neither POL-1.1 nor POL-2.3 allows overrides below FICO 620 or above 50% DTI.',
      whatWouldFlip: 'Raising FICO >= 640 and reducing requested loan amount to $6,500 (bringing DTI under 48%) would qualify for manual review.',
      ecoaReasonCodes: [
        'ECOA-01: Credit score below minimum unsecured threshold (594 < 620)',
        'ECOA-04: Excessive obligations relative to verified income (58.6% DTI)'
      ]
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 380, tokensIn: 590, tokensOut: 190,
        plain: 'Verified Devon Brooks’ $52,000 income ($4,333/mo) and 1.4 years at current employer, with 0.5 months in liquid savings.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 4333, liquidReservesMonths: 0.5 },
        turns: [
          {
            turnId: 't1', turnNumber: 1, title: 'Income & Reserve Verification', latencyMs: 380, tokens: 780,
            reasoning: 'Verified $4,333/mo gross income; reserves low at $960.',
            conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0103', message: 'Verified income $4,333/mo, tenure 1.4y, liquid reserves 0.5m.' },
            memoryOps: [{ op: 'checkpoint_save', key: 'cp_0103_intake', queryOrValue: 'Income & KYC verified', scoreOrDetail: 'step 1/4' }],
            toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Devon Brooks' }, output: { verifiedAnnual: 52000, liquidBalance: 960, status: 'VERIFIED' }, latencyMs: 180, status: 'OK' }]
          }
        ]
      },
      credit: {
        durationMs: 510, tokensIn: 760, tokensOut: 270,
        plain: 'Credit bureau returned 594 FICO with 2 recent 60-day delinquencies; DTI calculator showed 58.6% post-loan burden.',
        handoff: { fico: 594, dtiPercent: 58.6, proposedPayment: 620, riskTier: 'SUBPRIME_HIGH' },
        turns: [
          {
            turnId: 't2', turnNumber: 1, title: 'Credit Score & Affordability Stress Check', latencyMs: 510, tokens: 1030,
            reasoning: '594 FICO + 58.6% DTI creates severe repayment risk.',
            conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0103', message: 'FICO 594, DTI 58.6%. Both metrics in SUBPRIME_HIGH band.' },
            memoryOps: [{ op: 'checkpoint_save', key: 'cp_0103_credit', queryOrValue: 'Subprime risk metrics stored', scoreOrDetail: 'step 2/4' }],
            toolCalls: [
              { tool: 'credit_bureau_lookup', input: { ssnLast4: '7730' }, output: { fico: 594, delinquencies: 2, utilization: 0.84 }, latencyMs: 260, status: 'OK' },
              { tool: 'dti_calculator', input: { monthlyIncome: 4333, existingDebt: 1920, newPayment: 620 }, output: { dtiPercent: 58.6 }, latencyMs: 35, status: 'OK' }
            ]
          }
        ]
      },
      policy: {
        durationMs: 430, tokensIn: 880, tokensOut: 290,
        plain: 'Matched hard disqualifications under POL-1.1 and POL-2.3, and generated two mandatory ECOA adverse action codes under POL-5.0.',
        handoff: { policyPass: false, hardStops: ['POL-1.1', 'POL-2.3'], ecoaCodes: ['ECOA-01', 'ECOA-04'] },
        turns: [
          {
            turnId: 't3', turnNumber: 1, title: 'Hard-Stop Check & ECOA Reason Mapping', latencyMs: 430, tokens: 1170,
            reasoning: 'Both FICO < 620 and DTI > 50% are non-waivable stops. Mapped verified data points to ECOA-01 and ECOA-04 per POL-5.0.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0103', message: 'Hard policy stops triggered (POL-1.1, POL-2.3). Prepared ECOA-01 & ECOA-04.' },
            memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-2.3, POL-5.0', queryOrValue: 'Hard floors & ECOA adverse action requirements', scoreOrDetail: '3 rules matched' }],
            toolCalls: [{ tool: 'policy_rule_check', input: { fico: 594, dti: 58.6 }, output: { compliant: false, hardStops: ['POL-1.1', 'POL-2.3'] }, latencyMs: 60, status: 'OK' }]
          }
        ]
      },
      underwriter: {
        durationMs: 350, tokensIn: 790, tokensOut: 230,
        plain: 'Issued formal Decline notice with plain-English ECOA disclosures explaining the exact score and DTI thresholds.',
        handoff: { decision: 'DECLINED', ecoaCodes: ['ECOA-01', 'ECOA-04'] },
        turns: [
          {
            turnId: 't4', turnNumber: 1, title: 'Finalize Decline & Adverse Action Notice', latencyMs: 350, tokens: 1020,
            reasoning: 'Unanimous decline; ensured notice cites only verifiable financial facts.',
            conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0103', message: 'Final Decision: DECLINED with ECOA-01 and ECOA-04.' },
            memoryOps: [{ op: 'memory_write', key: 'decision:ln_0103', queryOrValue: 'Declined Devon Brooks (FICO 594, DTI 58.6%)', scoreOrDetail: 'persisted' }],
            toolCalls: []
          }
        ]
      }
    })
  }),

  // 4. OFAC Fuzzy Name Collision Cleared by Meko Compliance Memory!
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0104',
    caseId: 'LN-2026-0104',
    timestamp: '2026-11-29T10:38:19Z',
    applicant: {
      name: 'Elena Rostova',
      creditScore: 731,
      annualIncome: 108000,
      monthlyDebt: 2100,
      loanAmount: 15000,
      termMonths: 24,
      purpose: 'Medical / Family Expense',
      employmentYears: 6.2,
      liquidReservesMonths: 5,
      priorCustomer: true
    },
    metrics: { dtiPercent: 30.8, proposedMonthlyPayment: 672, riskTier: 'PRIME_A' },
    outcome: 'APPROVED',
    confidence: 0.95,
    summary2Min: {
      headline: 'Approved $15,000 after Intake resolved an automated sanctions false-positive using Meko Compliance Memory from Elena’s cleared Q1-2026 check.',
      decidingFactors: [
        { type: 'positive', text: 'OFAC fuzzy match (#OF-9921) cleared via Meko Memory + DOB/SSN-4 match (POL-6.4)' },
        { type: 'positive', text: '731 FICO and 30.8% DTI comfortably qualify for Prime Tier A' },
        { type: 'positive', text: '6.2 years continuous employment verified via payroll' }
      ],
      rejectedAlternatives: 'Compliance Hold was avoided because Meko preserved the prior Q1-2026 false-positive resolution.',
      whatWouldFlip: 'If secondary DOB/SSN-4 verification had mismatched Meko memory, the case would pause for manual AML review.',
      ecoaReasonCodes: []
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 590, tokensIn: 740, tokensOut: 280,
        plain: 'Triggered an initial OFAC fuzzy name alert, then queried Meko Compliance Memory and verified DOB/SSN-4 to clear the false positive automatically.',
        handoff: { kycStatus: 'CLEARED_FALSE_POSITIVE', verifiedMonthlyIncome: 9000, ofacRef: '#OF-9921-CLEARED' },
        turns: [
          {
            turnId: 't1', turnNumber: 1, title: 'OFAC Screen & Meko Memory Resolution', latencyMs: 590, tokens: 1020,
            reasoning: 'ofac_sanctions_screen returned fuzzy name match #OF-9921. Checked POL-6.4 and recalled Meko compliance memory confirming Elena Rostova (DOB 1988-04-19) was previously cleared.',
            conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0104', message: 'Cleared OFAC fuzzy collision #OF-9921 via Meko prior resolution + secondary DOB check.' },
            memoryOps: [
              { op: 'knowledge_search', key: 'POL-6.4', queryOrValue: 'Fuzzy KYC match resolution via DOB/SSN-4 or prior cleared memory', scoreOrDetail: 'score 0.96' },
              { op: 'memory_recall', key: 'kyc:cleared_false_positive_elena_rostova', queryOrValue: 'Cleared #OF-9921 in Q1-2026 (DOB 1988-04-19, SSN-4 8821)', scoreOrDetail: 'similarity 0.99' },
              { op: 'checkpoint_save', key: 'cp_0104_intake', queryOrValue: 'KYC false positive cleared & saved', scoreOrDetail: 'step 1/4' }
            ],
            toolCalls: [
              { tool: 'ofac_sanctions_screen', input: { name: 'Elena Rostova', dob: '1988-04-19' }, output: { fuzzyHit: '#OF-9921', dobMatch: false, status: 'NEEDS_CLEARANCE' }, latencyMs: 210, status: 'WARN' },
              { tool: 'income_verify_plaid', input: { applicant: 'Elena Rostova' }, output: { verifiedAnnual: 108000, tenureYears: 6.2, status: 'VERIFIED' }, latencyMs: 175, status: 'OK' }
            ]
          }
        ]
      },
      credit: {
        durationMs: 490, tokensIn: 750, tokensOut: 250,
        plain: 'Pulled 731 FICO and calculated a healthy 30.8% post-loan DTI.',
        handoff: { fico: 731, dtiPercent: 30.8, proposedPayment: 672, riskTier: 'PRIME_A' },
        turns: [
          {
            turnId: 't2', turnNumber: 1, title: 'Bureau & DTI Check', latencyMs: 490, tokens: 1000,
            reasoning: 'FICO 731 and 30.8% DTI fall squarely in Prime A.',
            conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0104', message: 'FICO 731, DTI 30.8%, PRIME_A.' },
            memoryOps: [{ op: 'checkpoint_save', key: 'cp_0104_credit', queryOrValue: 'Credit tier PRIME_A checkpointed', scoreOrDetail: 'step 2/4' }],
            toolCalls: [
              { tool: 'credit_bureau_lookup', input: { ssnLast4: '8821' }, output: { fico: 731, delinquencies: 0 }, latencyMs: 250, status: 'OK' },
              { tool: 'dti_calculator', input: { monthlyIncome: 9000, existingDebt: 2100, newPayment: 672 }, output: { dtiPercent: 30.8 }, latencyMs: 30, status: 'OK' }
            ]
          }
        ]
      },
      policy: {
        durationMs: 440, tokensIn: 870, tokensOut: 240,
        plain: 'Verified both POL-6.4 AML clearance documentation and standard Prime lending rules.',
        handoff: { policyPass: true, exceptionsUsed: [], ecoaCodes: [] },
        turns: [
          {
            turnId: 't3', turnNumber: 1, title: 'AML Audit & Policy Verification', latencyMs: 440, tokens: 1110,
            reasoning: 'Confirmed Intake followed POL-6.4 correctly; credit & DTI pass POL-1.1 & POL-2.3.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0104', message: 'AML clearance audit passed (POL-6.4) + credit/DTI compliant.' },
            memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-2.3', queryOrValue: 'Standard prime criteria verified', scoreOrDetail: '2 rules matched' }],
            toolCalls: [{ tool: 'policy_rule_check', input: { fico: 731, dti: 30.8, kycCleared: true }, output: { compliant: true }, latencyMs: 55, status: 'OK' }]
          }
        ]
      },
      underwriter: {
        durationMs: 360, tokensIn: 800, tokensOut: 220,
        plain: 'Approved $15,000 at 8.2% APR and recorded the cleared KYC audit link in Meko.',
        handoff: { decision: 'APPROVED', aprOffered: 8.2 },
        turns: [
          {
            turnId: 't4', turnNumber: 1, title: 'Approve & Log AML Clearance Trace', latencyMs: 360, tokens: 1020,
            reasoning: 'Clean Prime metrics and documented AML false-positive clearance.',
            conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0104', message: 'Final Decision: APPROVED ($15,000, 24m, 8.2% APR).' },
            memoryOps: [{ op: 'memory_write', key: 'decision:ln_0104', queryOrValue: 'Approved Elena Rostova ($15k); linked OFAC clearance #OF-9921', scoreOrDetail: 'persisted' }],
            toolCalls: []
          }
        ]
      }
    })
  }),

  // 5. Gig / Self-Employed Haircut Triggers Conditional Review
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0105',
    caseId: 'LN-2026-0105',
    timestamp: '2026-11-29T11:14:09Z',
    applicant: {
      name: 'Jordan Alvarez',
      creditScore: 688,
      annualIncome: 84000,
      monthlyDebt: 1750,
      loanAmount: 16000,
      termMonths: 36,
      purpose: 'Studio Equipment',
      employmentYears: 1.1,
      liquidReservesMonths: 3,
      priorCustomer: false
    },
    metrics: { dtiPercent: 39.1, proposedMonthlyPayment: 530, riskTier: 'NEAR_PRIME_B' },
    outcome: 'CONDITIONAL',
    confidence: 0.86,
    summary2Min: {
      headline: 'Placed on Conditional Review because Jordan’s 1.1-year self-employed income received a 15% volatility haircut (per Meko Memory) and 688 FICO sits in the Near-Prime band.',
      decidingFactors: [
        { type: 'warning', text: 'Meko risk memory applied a 15% haircut to 1099 income (< 18m tenure): $7,000 -> $5,950/mo' },
        { type: 'warning', text: '688 FICO falls in Near-Prime manual/conditional band (640-699 per POL-1.1)' },
        { type: 'positive', text: 'Even after the income haircut, adjusted DTI of 38.3% stays under 43%' }
      ],
      rejectedAlternatives: 'Auto-Approve was rejected due to < 700 FICO and < 18m self-employment tenure; Decline was rejected because adjusted DTI remains healthy.',
      whatWouldFlip: 'Providing 12 consecutive monthly bank statements confirming steady deposits waives the 15% haircut and clears the condition.',
      ecoaReasonCodes: ['COND-1099-DOCS: Provide 12-month business bank statements verifying 1099 stability']
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 470, tokensIn: 670, tokensOut: 250,
        plain: 'Detected 1099 self-employment of 1.1 years and recalled Meko’s 15% gig-income haircut guideline before passing adjusted income downstream.',
        handoff: { kycStatus: 'CLEARED', statedMonthlyIncome: 7000, adjustedMonthlyIncome: 5950, haircutApplied: 0.15 },
        turns: [
          {
            turnId: 't1', turnNumber: 1, title: '1099 Income Check & Haircut Memory', latencyMs: 470, tokens: 920,
            reasoning: '1099 tenure is 13.2 months (< 18m). Recalled risk:gig_income_haircut_guideline and applied 15% reduction.',
            conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0105', message: '1099 income ($7,000/mo) adjusted by -15% to $5,950/mo due to 1.1y tenure.' },
            memoryOps: [
              { op: 'memory_recall', key: 'risk:gig_income_haircut_guideline', queryOrValue: 'Apply 15% haircut for 1099 tenure < 18m unless 12m bank statements exist', scoreOrDetail: 'similarity 0.93' }
            ],
            toolCalls: [
              { tool: 'income_verify_plaid', input: { applicant: 'Jordan Alvarez', type: '1099' }, output: { statedAnnual: 84000, tenureMonths: 13, statementsMonths: 4 }, latencyMs: 210, status: 'OK' }
            ]
          }
        ]
      },
      credit: {
        durationMs: 520, tokensIn: 790, tokensOut: 280,
        plain: 'Pulled 688 FICO (Near-Prime B) and confirmed adjusted DTI is 38.3% ($2,280 / $5,950).',
        handoff: { fico: 688, adjustedDti: 38.3, proposedPayment: 530, riskTier: 'NEAR_PRIME_B' },
        turns: [
          {
            turnId: 't2', turnNumber: 1, title: 'Near-Prime Credit & Adjusted DTI', latencyMs: 520, tokens: 1070,
            reasoning: 'Using conservative $5,950/mo income, DTI is 38.3% — safely under 43%.',
            conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0105', message: 'FICO 688 (NEAR_PRIME_B), adjusted DTI 38.3%.' },
            memoryOps: [{ op: 'checkpoint_save', key: 'cp_0105_credit', queryOrValue: 'Saved Near-Prime B risk profile', scoreOrDetail: 'step 2/4' }],
            toolCalls: [
              { tool: 'credit_bureau_lookup', input: { ssnLast4: '3319' }, output: { fico: 688, delinquencies: 0, utilization: 0.42 }, latencyMs: 265, status: 'OK' },
              { tool: 'dti_calculator', input: { monthlyIncome: 5950, existingDebt: 1750, newPayment: 530 }, output: { dtiPercent: 38.3 }, latencyMs: 32, status: 'OK' }
            ]
          }
        ]
      },
      policy: {
        durationMs: 480, tokensIn: 900, tokensOut: 275,
        plain: 'Matched POL-1.1 (640-699 requires conditional verification) and POL-3.1 (employment < 24m requires reserve or statement proof).',
        handoff: { policyPass: true, conditional: true, ecoaCodes: ['COND-1099-DOCS'] },
        turns: [
          {
            turnId: 't3', turnNumber: 1, title: 'Near-Prime & Tenure Policy Check', latencyMs: 480, tokens: 1175,
            reasoning: '688 FICO + 1.1y tenure requires conditional bank statement proof under POL-1.1 and POL-3.1.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0105', message: 'Requires COND-1099-DOCS under POL-1.1 & POL-3.1.' },
            memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-3.1', queryOrValue: 'Near-prime 640-699 & tenure < 24m verification', scoreOrDetail: '2 rules matched' }],
            toolCalls: [{ tool: 'policy_rule_check', input: { fico: 688, dti: 38.3, tenureYears: 1.1 }, output: { compliant: true, requiresDocs: true }, latencyMs: 62, status: 'OK' }]
          }
        ]
      },
      underwriter: {
        durationMs: 370, tokensIn: 810, tokensOut: 235,
        plain: 'Issued Conditional Approval at 11.4% APR pending 12-month bank statement upload.',
        handoff: { decision: 'CONDITIONAL', aprOffered: 11.4 },
        turns: [
          {
            turnId: 't4', turnNumber: 1, title: 'Conditional Approval & Notice', latencyMs: 370, tokens: 1045,
            reasoning: 'Fair middle ground: borrower affordability passes even under conservative 15% haircut.',
            conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0105', message: 'Final Decision: CONDITIONAL ($16,000, 11.4% APR pending 12m statements).' },
            memoryOps: [{ op: 'memory_write', key: 'decision:ln_0105', queryOrValue: 'Conditional approval for Jordan Alvarez (688 FICO, 15% 1099 haircut)', scoreOrDetail: 'persisted' }],
            toolCalls: []
          }
        ]
      }
    })
  }),

  // 6. Clean Prime Approval — Small Personal Loan
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0106',
    caseId: 'LN-2026-0106',
    timestamp: '2026-11-29T12:03:51Z',
    applicant: {
      name: 'Hannah Lindqvist',
      creditScore: 792,
      annualIncome: 134000,
      monthlyDebt: 1400,
      loanAmount: 12000,
      termMonths: 24,
      purpose: 'Solar Battery Upgrade',
      employmentYears: 7.0,
      liquidReservesMonths: 11,
      priorCustomer: false
    },
    metrics: { dtiPercent: 17.3, proposedMonthlyPayment: 535, riskTier: 'SUPER_PRIME' },
    outcome: 'APPROVED',
    confidence: 0.99,
    summary2Min: {
      headline: 'Approved $12,000 at our lowest Super-Prime rate because Hannah’s 792 FICO, 17.3% DTI, and 11-month reserves exceed every benchmark.',
      decidingFactors: [
        { type: 'positive', text: '792 FICO ranks in top Super-Prime tier (>= 760)' },
        { type: 'positive', text: '17.3% post-loan DTI is less than half the 43.0% policy cap' },
        { type: 'positive', text: '7 years employment + 11 months liquid reserves' }
      ],
      rejectedAlternatives: 'No conditional flags or policy exceptions needed.',
      whatWouldFlip: 'Virtually no realistic minor change would block approval.',
      ecoaReasonCodes: []
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 360, tokensIn: 560, tokensOut: 185,
        plain: 'Verified $134,000 W-2 income, 7-year tenure, and 11 months of cash reserves.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 11167, liquidReservesMonths: 11 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Payroll & KYC Verification', latencyMs: 360, tokens: 745,
          reasoning: 'Straightforward W-2 verification; no alerts.',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0106', message: 'Hannah Lindqvist verified: $11,167/mo, 7y tenure, 11m reserves.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0106_intake', queryOrValue: 'KYC & W-2 verified', scoreOrDetail: 'step 1/4' }],
          toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Hannah Lindqvist' }, output: { verifiedAnnual: 134000, tenureYears: 7.0, status: 'VERIFIED' }, latencyMs: 165, status: 'OK' }]
        }]
      },
      credit: {
        durationMs: 450, tokensIn: 710, tokensOut: 230,
        plain: 'Pulled 792 FICO with 6% card utilization and computed 17.3% DTI.',
        handoff: { fico: 792, dtiPercent: 17.3, proposedPayment: 535, riskTier: 'SUPER_PRIME' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Bureau & DTI Math', latencyMs: 450, tokens: 940,
          reasoning: '($1,400 + $535) / $11,167 = 17.3% DTI. Zero delinquencies.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0106', message: 'FICO 792, DTI 17.3% (SUPER_PRIME).' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0106_credit', queryOrValue: 'Super-Prime risk tier recorded', scoreOrDetail: 'step 2/4' }],
          toolCalls: [
            { tool: 'credit_bureau_lookup', input: { ssnLast4: '9012' }, output: { fico: 792, delinquencies: 0, utilization: 0.06 }, latencyMs: 240, status: 'OK' },
            { tool: 'dti_calculator', input: { monthlyIncome: 11167, existingDebt: 1400, newPayment: 535 }, output: { dtiPercent: 17.3 }, latencyMs: 28, status: 'OK' }
          ]
        }]
      },
      policy: {
        durationMs: 390, tokensIn: 820, tokensOut: 210,
        plain: 'Passed POL-1.1, POL-2.3, and POL-3.1 with widest safety margin.',
        handoff: { policyPass: true, exceptionsUsed: [] },
        turns: [{
          turnId: 't3', turnNumber: 1, title: 'Standard Policy Pass', latencyMs: 390, tokens: 1030,
          reasoning: 'All thresholds cleared with huge headroom.',
          conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0106', message: 'All policies passed cleanly.' },
          memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-2.3', queryOrValue: 'Prime credit & DTI limits', scoreOrDetail: '2 rules matched' }],
          toolCalls: [{ tool: 'policy_rule_check', input: { fico: 792, dti: 17.3 }, output: { compliant: true }, latencyMs: 48, status: 'OK' }]
        }]
      },
      underwriter: {
        durationMs: 320, tokensIn: 760, tokensOut: 200,
        plain: 'Approved $12,000 at 6.8% APR.',
        handoff: { decision: 'APPROVED', aprOffered: 6.8 },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Super-Prime Approval', latencyMs: 320, tokens: 960,
          reasoning: 'Unanimous fast-track approval.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0106', message: 'Final Decision: APPROVED ($12,000, 24m, 6.8% APR).' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0106', queryOrValue: 'Approved Hannah Lindqvist ($12k, SUPER_PRIME)', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  }),

  // 7. Declined — Borderline FICO (635) + High DTI (49.2%) + Low Reserves
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0107',
    caseId: 'LN-2026-0107',
    timestamp: '2026-11-29T13:22:18Z',
    applicant: {
      name: 'Carlos Mendez',
      creditScore: 635,
      annualIncome: 63000,
      monthlyDebt: 1890,
      loanAmount: 21000,
      termMonths: 36,
      purpose: 'Debt Consolidation',
      employmentYears: 2.3,
      liquidReservesMonths: 1,
      priorCustomer: false
    },
    metrics: { dtiPercent: 49.2, proposedMonthlyPayment: 695, riskTier: 'SUBPRIME_BORDER' },
    outcome: 'DECLINED',
    confidence: 0.94,
    summary2Min: {
      headline: 'Declined $21,000 because Carlos’s 635 FICO fell 5 points short of the 640 conditional minimum while post-loan DTI reached 49.2% with only 1 month of reserves.',
      decidingFactors: [
        { type: 'negative', text: '635 FICO sits below 640 Near-Prime conditional threshold (POL-1.1)' },
        { type: 'negative', text: '49.2% DTI breaches 43.0% standard limit with insufficient reserves for POL-4.2B' },
        { type: 'positive', text: '2.3 years employment tenure passed stability check (POL-3.1)' }
      ],
      rejectedAlternatives: 'POL-4.2B exception was checked and rejected because it requires FICO >= 720 and >= 6 months reserves (Carlos has 635 and 1 month).',
      whatWouldFlip: 'Lowering loan request to $10,000 (DTI ~41%) after raising FICO by 5+ points to 640 would move this to Conditional Review.',
      ecoaReasonCodes: [
        'ECOA-01: Credit score below 640 Near-Prime eligibility threshold',
        'ECOA-04: Post-loan DTI (49.2%) exceeds 43.0% standard limit without compensating reserves'
      ]
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 400, tokensIn: 600, tokensOut: 205,
        plain: 'Verified $63,000 income ($5,250/mo), 2.3 years employment, and 1 month liquid reserves.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 5250, liquidReservesMonths: 1 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Income & Reserve Verification', latencyMs: 400, tokens: 805,
          reasoning: 'Steady employment (2.3y), low cash cushion (1m).',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0107', message: 'Carlos Mendez verified: $5,250/mo, 2.3y tenure, 1m reserves.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0107_intake', queryOrValue: 'Intake verified', scoreOrDetail: 'step 1/4' }],
          toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Carlos Mendez' }, output: { verifiedAnnual: 63000, tenureYears: 2.3, status: 'VERIFIED' }, latencyMs: 190, status: 'OK' }]
        }]
      },
      credit: {
        durationMs: 510, tokensIn: 770, tokensOut: 265,
        plain: 'Pulled 635 FICO and calculated 49.2% post-loan DTI.',
        handoff: { fico: 635, dtiPercent: 49.2, proposedPayment: 695, riskTier: 'SUBPRIME_BORDER' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Bureau Pull & DTI Calculation', latencyMs: 510, tokens: 1035,
          reasoning: '635 FICO is 5 points below 640; DTI 49.2% is near the 50% statutory cap.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0107', message: 'FICO 635, DTI 49.2%.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0107_credit', queryOrValue: 'Saved credit & DTI state', scoreOrDetail: 'step 2/4' }],
          toolCalls: [
            { tool: 'credit_bureau_lookup', input: { ssnLast4: '5510' }, output: { fico: 635, delinquencies: 1, utilization: 0.67 }, latencyMs: 260, status: 'OK' },
            { tool: 'dti_calculator', input: { monthlyIncome: 5250, existingDebt: 1890, newPayment: 695 }, output: { dtiPercent: 49.2 }, latencyMs: 30, status: 'OK' }
          ]
        }]
      },
      policy: {
        durationMs: 490, tokensIn: 940, tokensOut: 295,
        plain: 'Evaluated POL-4.2B exception and confirmed ineligibility (requires FICO >= 720 & 6m reserves), triggering Decline under POL-1.1 and POL-2.3.',
        handoff: { policyPass: false, exceptionChecked: 'POL-4.2B (INELIGIBLE)', ecoaCodes: ['ECOA-01', 'ECOA-04'] },
        turns: [{
          turnId: 't3', turnNumber: 1, title: 'Check Exception Eligibility & Map ECOA', latencyMs: 490, tokens: 1235,
          reasoning: 'Checked POL-4.2B to be fair: fails both FICO >= 720 and reserves >= 6m. Generated ECOA-01 & ECOA-04.',
          conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0107', message: 'Ineligible for POL-4.2B; fails POL-1.1 (635 < 640) and POL-2.3 (49.2% > 43%).' },
          memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-2.3, POL-4.2B', queryOrValue: 'Checked Near-Prime threshold and reserve exception', scoreOrDetail: '3 rules matched' }],
          toolCalls: [{ tool: 'policy_rule_check', input: { fico: 635, dti: 49.2, reserveMonths: 1 }, output: { compliant: false, exceptionEligible: false }, latencyMs: 66, status: 'OK' }]
        }]
      },
      underwriter: {
        durationMs: 360, tokensIn: 810, tokensOut: 225,
        plain: 'Issued Decline with clear ECOA reasons and concrete counter-offer guidance ($10,000 max once FICO >= 640).',
        handoff: { decision: 'DECLINED', ecoaCodes: ['ECOA-01', 'ECOA-04'] },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Decline & Counterfactual Guidance', latencyMs: 360, tokens: 1035,
          reasoning: 'Two independent thresholds failed; exception ineligible.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0107', message: 'Final Decision: DECLINED (ECOA-01, ECOA-04).' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0107', queryOrValue: 'Declined Carlos Mendez (FICO 635, DTI 49.2%)', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  }),

  // 8. TRACE & RESUME SHOWCASE: Failed on Turn 3 (Policy Token/Timeout), Resumed from Meko Checkpoint!
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0108',
    caseId: 'LN-2026-0108',
    timestamp: '2026-11-29T14:18:05Z',
    status: 'RESUMED_COMPLETED',
    applicant: {
      name: 'Sofia Lindholm',
      creditScore: 718,
      annualIncome: 102000,
      monthlyDebt: 2200,
      loanAmount: 28000,
      termMonths: 48,
      purpose: 'Home Renovation',
      employmentYears: 3.8,
      liquidReservesMonths: 6,
      priorCustomer: false
    },
    metrics: { dtiPercent: 33.9, proposedMonthlyPayment: 685, riskTier: 'PRIME_A' },
    outcome: 'APPROVED',
    confidence: 0.94,
    checkpoint: {
      checkpointId: 'cp_0108_credit',
      savedAtTurn: 'Agent 2 (Credit & Risk)',
      resumedAtTurn: 'Agent 3 (Policy & Compliance)',
      failureReason: 'Transient 503 / context timeout during Policy & Compliance turn #1 on initial run',
      tokensSavedByResume: 1840
    },
    summary2Min: {
      headline: 'Approved $28,000 after cleanly resuming from a mid-run Policy Agent outage — Meko Checkpoint cp_0108_credit preserved Intake & Credit work without re-running them.',
      decidingFactors: [
        { type: 'positive', text: '718 FICO (>= 700) and 33.9% DTI pass Prime lending rules cleanly' },
        { type: 'warning', text: 'Run #1 failed at Agent 3 (Policy timeout); Run #2 resumed from Meko checkpoint cp_0108_credit' },
        { type: 'positive', text: 'Trace & Resume saved 1,840 tokens and avoided duplicate credit bureau pulls' }
      ],
      rejectedAlternatives: 'Starting over from Turn 1 was rejected because Meko already checkpointed verified KYC, income, and bureau FICO 718.',
      whatWouldFlip: 'No underwriting change; had checkpoint recovery been skipped, a duplicate hard credit pull would have occurred.',
      ecoaReasonCodes: []
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 390, tokensIn: 610, tokensOut: 205, status: 'REUSED_FROM_CHECKPOINT',
        plain: 'Completed in Run #1 and restored intact from Meko checkpoint cp_0108_credit without re-calling Plaid or KYC tools.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 8500, liquidReservesMonths: 6 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Verify Income & Save Checkpoint [Run #1]', latencyMs: 390, tokens: 815,
          reasoning: 'Verified $102k W-2 income and 6m reserves; checkpointed to Meko.',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0108', message: 'Sofia Lindqvist verified: $8,500/mo, 3.8y tenure, 6m reserves.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0108_intake', queryOrValue: 'Persisted Intake payload', scoreOrDetail: 'step 1/4' }],
          toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Sofia Lindholm' }, output: { verifiedAnnual: 102000, tenureYears: 3.8, status: 'VERIFIED' }, latencyMs: 185, status: 'OK' }]
        }]
      },
      credit: {
        durationMs: 500, tokensIn: 760, tokensOut: 265, status: 'REUSED_FROM_CHECKPOINT',
        plain: 'Completed in Run #1 (718 FICO, 33.9% DTI) and restored directly from Meko checkpoint so no second credit bureau pull was triggered.',
        handoff: { fico: 718, dtiPercent: 33.9, proposedPayment: 685, riskTier: 'PRIME_A' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Bureau Pull & Checkpoint Before Handoff [Run #1]', latencyMs: 500, tokens: 1025,
          reasoning: 'Pulled 718 FICO, computed 33.9% DTI, and saved checkpoint cp_0108_credit prior to handing off to Policy Agent.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0108', message: 'FICO 718, DTI 33.9% (PRIME_A). Checkpointed as cp_0108_credit.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0108_credit', queryOrValue: 'Saved verified bureau + DTI handoff state', scoreOrDetail: 'step 2/4 (RESUMED HERE)' }],
          toolCalls: [
            { tool: 'credit_bureau_lookup', input: { ssnLast4: '6190' }, output: { fico: 718, delinquencies: 0 }, latencyMs: 255, status: 'OK' },
            { tool: 'dti_calculator', input: { monthlyIncome: 8500, existingDebt: 2200, newPayment: 685 }, output: { dtiPercent: 33.9 }, latencyMs: 29, status: 'OK' }
          ]
        }]
      },
      policy: {
        durationMs: 680, tokensIn: 980, tokensOut: 310, status: 'RESUMED_OK',
        plain: 'Initial attempt failed with a 503 timeout; on Resume, Policy Agent loaded cp_0108_credit from Meko and cleared POL-1.1, POL-2.3, and POL-3.1.',
        handoff: { policyPass: true, resumedFrom: 'cp_0108_credit' },
        turns: [
          {
            turnId: 't3_fail', turnNumber: 1, title: 'Attempt #1: Policy Service Timeout [FAILED]', latencyMs: 260, tokens: 420,
            reasoning: 'Started policy retrieval from cp_0108_credit; upstream policy rule endpoint returned 503 Service Unavailable. Halted cleanly without corrupting Datapack.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0108', message: 'ERROR 503 on policy_rule_check. State preserved at cp_0108_credit for Trace & Resume.' },
            memoryOps: [{ op: 'memory_recall', key: 'cp_0108_credit', queryOrValue: 'Loaded Intake & Credit state from Meko checkpoint', scoreOrDetail: 'restored' }],
            toolCalls: [{ tool: 'policy_rule_check', input: { fico: 718, dti: 33.9 }, output: { error: 'HTTP 503 Policy Engine Timeout' }, latencyMs: 240, status: 'ERROR' }]
          },
          {
            turnId: 't3_resume', turnNumber: 2, title: 'Attempt #2: Resumed from Checkpoint [RECOVERED]', latencyMs: 420, tokens: 870,
            reasoning: 'Resumed workflow from Meko trace cp_0108_credit. Policy endpoint healthy; POL-1.1, POL-2.3, and POL-3.1 all pass.',
            conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0108', message: 'RESUMED from cp_0108_credit: Policy checks passed (POL-1.1, POL-2.3, POL-3.1).' },
            memoryOps: [
              { op: 'memory_recall', key: 'cp_0108_credit', queryOrValue: 'Restored 1,840 tokens of upstream context', scoreOrDetail: '0 re-pulls' },
              { op: 'knowledge_search', key: 'POL-1.1, POL-2.3, POL-3.1', queryOrValue: 'Prime threshold >=700, DTI <=43%, tenure >=2y', scoreOrDetail: '3 rules matched' },
              { op: 'checkpoint_save', key: 'cp_0108_policy', queryOrValue: 'Recovery checkpoint saved', scoreOrDetail: 'step 3/4' }
            ],
            toolCalls: [{ tool: 'policy_rule_check', input: { fico: 718, dti: 33.9, tenureYears: 3.8 }, output: { compliant: true }, latencyMs: 58, status: 'OK' }]
          }
        ]
      },
      underwriter: {
        durationMs: 380, tokensIn: 820, tokensOut: 230,
        plain: 'Synthesized the resumed trace and issued Approved ($28,000 at 8.4% APR), annotating the audit trail with the clean checkpoint recovery.',
        handoff: { decision: 'APPROVED', aprOffered: 8.4, recoveredViaMeko: true },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Final Approval & Recovery Audit Note', latencyMs: 380, tokens: 1050,
          reasoning: 'All 4 stages verified end-to-end across checkpoint boundary cp_0108_credit.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0108', message: 'Final Decision: APPROVED ($28,000, 48m, 8.4% APR). Trace resumed cleanly.' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0108', queryOrValue: 'Approved Sofia Lindholm ($28k) after Trace & Resume at cp_0108_credit', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  }),

  // 9. Short Employment Tenure (< 1y) Offset by 8 Months Reserves
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0109',
    caseId: 'LN-2026-0109',
    timestamp: '2026-11-29T15:02:47Z',
    applicant: {
      name: 'Liam O’Connor',
      creditScore: 712,
      annualIncome: 88000,
      monthlyDebt: 1650,
      loanAmount: 14000,
      termMonths: 36,
      purpose: 'Relocation',
      employmentYears: 0.7,
      liquidReservesMonths: 8,
      priorCustomer: false
    },
    metrics: { dtiPercent: 28.4, proposedMonthlyPayment: 438, riskTier: 'PRIME_B' },
    outcome: 'APPROVED',
    confidence: 0.91,
    summary2Min: {
      headline: 'Approved $14,000 despite Liam having only 8 months at his new job because POL-3.1 explicitly allows < 1 year tenure when backed by >= 6 months of liquid reserves (Liam has 8).',
      decidingFactors: [
        { type: 'warning', text: 'Employment tenure of 0.7 years is under the 1-year baseline in POL-3.1' },
        { type: 'positive', text: '8 months liquid reserves exceeds the 6-month POL-3.1 compensating requirement' },
        { type: 'positive', text: '712 FICO and 28.4% DTI meet Prime Tier standards' }
      ],
      rejectedAlternatives: 'Conditional hold for co-signer was unnecessary because POL-3.1’s 6-month liquid reserve clause was satisfied.',
      whatWouldFlip: 'If reserves were under 6 months, POL-3.1 would require a co-signer or Conditional hold.',
      ecoaReasonCodes: []
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 420, tokensIn: 615, tokensOut: 215,
        plain: 'Flagged 0.7 years tenure at current employer alongside verified 8 months of liquid savings.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 7333, employmentYears: 0.7, liquidReservesMonths: 8 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Verify New-Job Tenure & Cash Reserves', latencyMs: 420, tokens: 830,
          reasoning: 'Tenure < 1y flagged for POL-3.1 check; reserves strong at 8m.',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0109', message: 'Verified $7,333/mo income, 0.7y tenure (flagged), 8m reserves.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0109_intake', queryOrValue: 'Flagged short tenure + 8m reserves', scoreOrDetail: 'step 1/4' }],
          toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Liam OConnor' }, output: { verifiedAnnual: 88000, tenureYears: 0.7, liquidMonths: 8 }, latencyMs: 195, status: 'OK' }]
        }]
      },
      credit: {
        durationMs: 480, tokensIn: 740, tokensOut: 245,
        plain: 'Pulled 712 FICO and calculated a low 28.4% DTI.',
        handoff: { fico: 712, dtiPercent: 28.4, proposedPayment: 438, riskTier: 'PRIME_B' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Credit & Affordability Check', latencyMs: 480, tokens: 985,
          reasoning: '712 FICO + 28.4% DTI indicates low debt load.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0109', message: 'FICO 712, DTI 28.4%.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0109_credit', queryOrValue: 'Credit metrics saved', scoreOrDetail: 'step 2/4' }],
          toolCalls: [
            { tool: 'credit_bureau_lookup', input: { ssnLast4: '2048' }, output: { fico: 712, delinquencies: 0 }, latencyMs: 245, status: 'OK' },
            { tool: 'dti_calculator', input: { monthlyIncome: 7333, existingDebt: 1650, newPayment: 438 }, output: { dtiPercent: 28.4 }, latencyMs: 31, status: 'OK' }
          ]
        }]
      },
      policy: {
        durationMs: 460, tokensIn: 880, tokensOut: 260,
        plain: 'Retrieved POL-3.1 and confirmed that 8 months of liquid reserves (>= 6m required) satisfies the short-tenure provision.',
        handoff: { policyPass: true, clauseApplied: 'POL-3.1-RESERVE-OFFSET' },
        turns: [{
          turnId: 't3', turnNumber: 1, title: 'Verify POL-3.1 Reserve Clause', latencyMs: 460, tokens: 1140,
          reasoning: 'POL-3.1 permits <12m tenure when >=6m liquid reserves are verified.',
          conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0109', message: 'POL-3.1 satisfied via 8m reserves (>= 6m).' },
          memoryOps: [{ op: 'knowledge_search', key: 'POL-3.1', queryOrValue: 'Under 12m employment requires 6+ months liquid reserves', scoreOrDetail: 'score 0.97' }],
          toolCalls: [{ tool: 'policy_rule_check', input: { fico: 712, dti: 28.4, tenureYears: 0.7, reserveMonths: 8 }, output: { compliant: true }, latencyMs: 56, status: 'OK' }]
        }]
      },
      underwriter: {
        durationMs: 340, tokensIn: 770, tokensOut: 215,
        plain: 'Approved $14,000 at 8.6% APR with documented POL-3.1 reserve verification.',
        handoff: { decision: 'APPROVED', aprOffered: 8.6 },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Issue Approval', latencyMs: 340, tokens: 985,
          reasoning: 'Strong credit and 8m reserve cushion fully mitigate 0.7y tenure.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0109', message: 'Final Decision: APPROVED ($14,000, 36m, 8.6% APR).' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0109', queryOrValue: 'Approved Liam OConnor ($14k) using POL-3.1 8m reserve offset', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  }),

  // 10. Declined — High FICO (728) Blocked by Statutory 50%+ DTI (Over-leveraged)
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0110',
    caseId: 'LN-2026-0110',
    timestamp: '2026-11-29T16:11:30Z',
    applicant: {
      name: 'Nadia Patel',
      creditScore: 728,
      annualIncome: 74000,
      monthlyDebt: 2450,
      loanAmount: 35000,
      termMonths: 36,
      purpose: 'Business Bridge',
      employmentYears: 4.5,
      liquidReservesMonths: 2,
      priorCustomer: false
    },
    metrics: { dtiPercent: 57.6, proposedMonthlyPayment: 1105, riskTier: 'DTI_STATUTORY_CAP' },
    outcome: 'DECLINED',
    confidence: 0.98,
    summary2Min: {
      headline: 'Declined $35,000 despite a good 728 credit score because adding $1,105/month pushed DTI to 57.6%, exceeding the non-waivable 50.0% cap.',
      decidingFactors: [
        { type: 'positive', text: '728 FICO passed credit quality check (POL-1.1)' },
        { type: 'negative', text: '57.6% post-loan DTI breaks the 50.0% hard statutory ceiling (POL-2.3)' },
        { type: 'negative', text: 'Only 2 months reserves — cannot qualify for POL-4.2B (and > 47% DTI regardless)' }
      ],
      rejectedAlternatives: 'Policy exception POL-4.2B only extends DTI up to 47.0% and requires 6+ months reserves; neither applies at 57.6% DTI.',
      whatWouldFlip: 'Reducing the loan amount from $35,000 to $12,000 (or extending term to 60 months for a smaller loan) to keep DTI <= 43% would flip this to Approved.',
      ecoaReasonCodes: ['ECOA-04: Debt-to-income ratio (57.6%) exceeds 50.0% maximum capacity']
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 395, tokensIn: 595, tokensOut: 200,
        plain: 'Verified $74,000 income ($6,167/mo) and 4.5 years employment.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 6167, liquidReservesMonths: 2 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Income Verification', latencyMs: 395, tokens: 795,
          reasoning: 'Income verified cleanly.',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0110', message: 'Nadia Patel verified: $6,167/mo, 4.5y tenure, 2m reserves.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0110_intake', queryOrValue: 'Income verified', scoreOrDetail: 'step 1/4' }],
          toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Nadia Patel' }, output: { verifiedAnnual: 74000, tenureYears: 4.5 }, latencyMs: 185, status: 'OK' }]
        }]
      },
      credit: {
        durationMs: 505, tokensIn: 765, tokensOut: 260,
        plain: 'Pulled strong 728 FICO, but $35k over 36m adds $1,105/mo and spikes DTI to 57.6%.',
        handoff: { fico: 728, dtiPercent: 57.6, proposedPayment: 1105, riskTier: 'DTI_STATUTORY_CAP' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Bureau & DTI Stress Test', latencyMs: 505, tokens: 1025,
          reasoning: '($2,450 + $1,105) / $6,167 = 57.6% DTI. Exceeds 50% hard limit.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0110', message: 'FICO 728 good, but DTI 57.6% breaches 50% hard cap.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0110_credit', queryOrValue: 'Flagged 57.6% DTI breach', scoreOrDetail: 'step 2/4' }],
          toolCalls: [
            { tool: 'credit_bureau_lookup', input: { ssnLast4: '8124' }, output: { fico: 728, delinquencies: 0 }, latencyMs: 250, status: 'OK' },
            { tool: 'dti_calculator', input: { monthlyIncome: 6167, existingDebt: 2450, newPayment: 1105 }, output: { dtiPercent: 57.6 }, latencyMs: 30, status: 'OK' }
          ]
        }]
      },
      policy: {
        durationMs: 440, tokensIn: 890, tokensOut: 270,
        plain: 'Confirmed 57.6% DTI cannot be waived under POL-2.3 or POL-4.2B (max 47%), issuing ECOA-04.',
        handoff: { policyPass: false, hardStops: ['POL-2.3'], ecoaCodes: ['ECOA-04'] },
        turns: [{
          turnId: 't3', turnNumber: 1, title: 'Statutory DTI Cap Enforcement', latencyMs: 440, tokens: 1160,
          reasoning: 'Good FICO does not override 50% statutory affordability ceiling.',
          conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0110', message: 'Hard stop POL-2.3 triggered (57.6% > 50%). ECOA-04 assigned.' },
          memoryOps: [{ op: 'knowledge_search', key: 'POL-2.3, POL-4.2B', queryOrValue: 'Hard statutory ceiling 50% vs 47% exception cap', scoreOrDetail: '2 rules matched' }],
          toolCalls: [{ tool: 'policy_rule_check', input: { fico: 728, dti: 57.6 }, output: { compliant: false, hardStops: ['POL-2.3'] }, latencyMs: 55, status: 'OK' }]
        }]
      },
      underwriter: {
        durationMs: 355, tokensIn: 795, tokensOut: 220,
        plain: 'Issued Decline citing excessive DTI relative to verified income, with right-sized $12,000 counter-guidance.',
        handoff: { decision: 'DECLINED', ecoaCodes: ['ECOA-04'] },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Decline & Right-Sizing Guidance', latencyMs: 355, tokens: 1015,
          reasoning: 'Clear single-factor decline on affordability.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0110', message: 'Final Decision: DECLINED (ECOA-04: 57.6% DTI).' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0110', queryOrValue: 'Declined Nadia Patel (728 FICO, 57.6% DTI > 50% cap)', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  }),

  // 11. Conditional Near-Prime (662 FICO) + Moderate DTI (37.5%)
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0111',
    caseId: 'LN-2026-0111',
    timestamp: '2026-11-29T17:04:12Z',
    applicant: {
      name: 'Taylor Nguyen',
      creditScore: 662,
      annualIncome: 78000,
      monthlyDebt: 1980,
      loanAmount: 14500,
      termMonths: 36,
      purpose: 'Auto Repair & Medical',
      employmentYears: 3.2,
      liquidReservesMonths: 3,
      priorCustomer: false
    },
    metrics: { dtiPercent: 37.5, proposedMonthlyPayment: 458, riskTier: 'NEAR_PRIME_B' },
    outcome: 'CONDITIONAL',
    confidence: 0.88,
    summary2Min: {
      headline: 'Granted Conditional Approval because Taylor’s 37.5% DTI and 3.2-year tenure pass affordability rules, while a 662 FICO places the file in the Near-Prime verification band.',
      decidingFactors: [
        { type: 'warning', text: '662 FICO falls inside 640-699 Near-Prime conditional tier (POL-1.1)' },
        { type: 'positive', text: '37.5% post-loan DTI comfortably clears the 43.0% ceiling (POL-2.3)' },
        { type: 'positive', text: '3.2 years continuous employment verified (POL-3.1)' }
      ],
      rejectedAlternatives: 'Decline was rejected because DTI and employment are solid; Auto-Approve was rejected because FICO < 700 requires paystub verification.',
      whatWouldFlip: 'Uploading two recent paystubs clears the condition immediately; raising FICO >= 700 would enable instant auto-approval.',
      ecoaReasonCodes: ['COND-PAYSTUB: Verify 2 most recent consecutive paystubs under Near-Prime POL-1.1']
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 390, tokensIn: 590, tokensOut: 195,
        plain: 'Verified $78,000 income ($6,500/mo) and 3.2 years employment.',
        handoff: { kycStatus: 'CLEARED', verifiedMonthlyIncome: 6500, liquidReservesMonths: 3 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Income & KYC Check', latencyMs: 390, tokens: 785,
          reasoning: 'Standard W-2 check passed.',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0111', message: 'Taylor Nguyen verified: $6,500/mo, 3.2y tenure.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0111_intake', queryOrValue: 'KYC verified', scoreOrDetail: 'step 1/4' }],
          toolCalls: [{ tool: 'income_verify_plaid', input: { applicant: 'Taylor Nguyen' }, output: { verifiedAnnual: 78000, tenureYears: 3.2 }, latencyMs: 180, status: 'OK' }]
        }]
      },
      credit: {
        durationMs: 495, tokensIn: 745, tokensOut: 245,
        plain: 'Pulled 662 FICO (Near-Prime B) and calculated 37.5% DTI.',
        handoff: { fico: 662, dtiPercent: 37.5, proposedPayment: 458, riskTier: 'NEAR_PRIME_B' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Bureau & DTI Calculation', latencyMs: 495, tokens: 990,
          reasoning: '662 FICO sits squarely in Near-Prime (640-699); DTI 37.5% is healthy.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0111', message: 'FICO 662 (NEAR_PRIME_B), DTI 37.5%.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0111_credit', queryOrValue: 'Saved Near-Prime B profile', scoreOrDetail: 'step 2/4' }],
          toolCalls: [
            { tool: 'credit_bureau_lookup', input: { ssnLast4: '1189' }, output: { fico: 662, delinquencies: 0, utilization: 0.48 }, latencyMs: 250, status: 'OK' },
            { tool: 'dti_calculator', input: { monthlyIncome: 6500, existingDebt: 1980, newPayment: 458 }, output: { dtiPercent: 37.5 }, latencyMs: 29, status: 'OK' }
          ]
        }]
      },
      policy: {
        durationMs: 435, tokensIn: 860, tokensOut: 240,
        plain: 'Applied Near-Prime verification rule from POL-1.1 while confirming POL-2.3 and POL-3.1 pass.',
        handoff: { policyPass: true, conditional: true, ecoaCodes: ['COND-PAYSTUB'] },
        turns: [{
          turnId: 't3', turnNumber: 1, title: 'Near-Prime Policy Verification', latencyMs: 435, tokens: 1100,
          reasoning: 'Near-Prime tier requires 2 recent paystubs before funding.',
          conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0111', message: 'Conditional pass under POL-1.1 (Near-Prime paystub check).' },
          memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-2.3', queryOrValue: '640-699 Near-Prime manual/conditional verification', scoreOrDetail: '2 rules matched' }],
          toolCalls: [{ tool: 'policy_rule_check', input: { fico: 662, dti: 37.5 }, output: { compliant: true, conditional: true }, latencyMs: 52, status: 'OK' }]
        }]
      },
      underwriter: {
        durationMs: 350, tokensIn: 780, tokensOut: 215,
        plain: 'Issued Conditional Approval at 11.9% APR pending 2 paystubs.',
        handoff: { decision: 'CONDITIONAL', aprOffered: 11.9 },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Conditional Verdict', latencyMs: 350, tokens: 995,
          reasoning: 'Affordability is sound; FICO tier sets rate and document condition.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0111', message: 'Final Decision: CONDITIONAL ($14,500, 11.9% APR).' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0111', queryOrValue: 'Conditional approval for Taylor Nguyen (662 FICO, 37.5% DTI)', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  }),

  // 12. Counterfactual Replay of LN-2026-0110 (Nadia Patel Right-Sized Loan to $12k -> APPROVED!)
  buildPrecomputedTrace({
    traceId: 'tr_meko_ln_0112',
    caseId: 'LN-2026-0112',
    timestamp: '2026-11-29T17:45:00Z',
    replaySourceId: 'tr_meko_ln_0110',
    applicant: {
      name: 'Nadia Patel (Replayed Right-Sized)',
      creditScore: 728,
      annualIncome: 74000,
      monthlyDebt: 2450,
      loanAmount: 12000,
      termMonths: 60,
      purpose: 'Business Bridge',
      employmentYears: 4.5,
      liquidReservesMonths: 2,
      priorCustomer: false
    },
    metrics: { dtiPercent: 42.9, proposedMonthlyPayment: 198, riskTier: 'PRIME_A' },
    outcome: 'APPROVED',
    confidence: 0.93,
    summary2Min: {
      headline: 'Approved $12,000 (60m) on Counterfactual Replay from LN-2026-0110 — reducing the loan from $35k to $12k lowered DTI from 57.6% to 42.9%, just under the 43.0% cap.',
      decidingFactors: [
        { type: 'positive', text: 'Replayed from LN-2026-0110 Intake checkpoint with adjusted $12,000 / 60m request' },
        { type: 'positive', text: 'Post-loan DTI dropped from 57.6% to 42.9% (below 43.0% POL-2.3 ceiling)' },
        { type: 'positive', text: '728 FICO and 4.5 years employment already satisfied Prime criteria' }
      ],
      rejectedAlternatives: 'No conditional hold required because DTI 42.9% <= 43.0% and FICO 728 >= 700.',
      whatWouldFlip: 'Increasing loan amount by even $300 pushes DTI over 43.0% and triggers a decline (only 2m reserves).',
      ecoaReasonCodes: []
    },
    agents: makeStandardAgents({
      intake: {
        durationMs: 120, tokensIn: 240, tokensOut: 95, status: 'REUSED_FROM_CHECKPOINT',
        plain: 'Reused verified KYC & $74,000 income directly from LN-2026-0110 Meko checkpoint without re-verifying.',
        handoff: { kycStatus: 'REUSED_CP_0110', verifiedMonthlyIncome: 6167, liquidReservesMonths: 2 },
        turns: [{
          turnId: 't1', turnNumber: 1, title: 'Reuse Verified KYC Checkpoint [Replay]', latencyMs: 120, tokens: 335,
          reasoning: 'Replaying Nadia Patel with modified loan terms ($12k / 60m); Intake facts unchanged from cp_0110_intake.',
          conversationMsg: { role: 'intake_agent', threadId: 'conv_ln_0112', message: 'Restored verified KYC & $6,167/mo income from cp_0110_intake.' },
          memoryOps: [{ op: 'memory_recall', key: 'cp_0110_intake', queryOrValue: 'Reused verified Nadia Patel KYC & income', scoreOrDetail: 'replay hit' }],
          toolCalls: []
        }]
      },
      credit: {
        durationMs: 310, tokensIn: 620, tokensOut: 210,
        plain: 'Reused 728 FICO and recalculated DTI with $198/mo payment -> 42.9% DTI (down from 57.6%).',
        handoff: { fico: 728, dtiPercent: 42.9, proposedPayment: 198, riskTier: 'PRIME_A' },
        turns: [{
          turnId: 't2', turnNumber: 1, title: 'Recalculate DTI for $12k / 60m', latencyMs: 310, tokens: 830,
          reasoning: '($2,450 + $198) / $6,167 = 42.9% DTI — passes 43.0% standard cap.',
          conversationMsg: { role: 'credit_agent', threadId: 'conv_ln_0112', message: 'DTI reduced from 57.6% to 42.9% with right-sized $12k/60m offer.' },
          memoryOps: [{ op: 'checkpoint_save', key: 'cp_0112_credit', queryOrValue: 'Updated DTI 42.9% saved', scoreOrDetail: 'step 2/4' }],
          toolCalls: [{ tool: 'dti_calculator', input: { monthlyIncome: 6167, existingDebt: 2450, newPayment: 198 }, output: { dtiPercent: 42.9 }, latencyMs: 28, status: 'OK' }]
        }]
      },
      policy: {
        durationMs: 410, tokensIn: 830, tokensOut: 230,
        plain: 'Confirmed 42.9% DTI now satisfies POL-2.3 (<= 43.0%) alongside 728 FICO (POL-1.1).',
        handoff: { policyPass: true, exceptionsUsed: [] },
        turns: [{
          turnId: 't3', turnNumber: 1, title: 'Re-Evaluate Policies on Replay', latencyMs: 410, tokens: 1060,
          reasoning: 'Previous POL-2.3 hard stop cleared by right-sizing loan payment.',
          conversationMsg: { role: 'policy_agent', threadId: 'conv_ln_0112', message: 'POL-2.3 now passes (42.9% <= 43.0%).' },
          memoryOps: [{ op: 'knowledge_search', key: 'POL-1.1, POL-2.3', queryOrValue: 'Verified compliance at 42.9% DTI', scoreOrDetail: '2 rules matched' }],
          toolCalls: [{ tool: 'policy_rule_check', input: { fico: 728, dti: 42.9 }, output: { compliant: true }, latencyMs: 49, status: 'OK' }]
        }]
      },
      underwriter: {
        durationMs: 340, tokensIn: 790, tokensOut: 220,
        plain: 'Flipped outcome from DECLINED (LN-2026-0110) to APPROVED ($12,000, 60m, 8.9% APR) via trace replay.',
        handoff: { decision: 'APPROVED', aprOffered: 8.9, flippedFrom: 'LN-2026-0110' },
        turns: [{
          turnId: 't4', turnNumber: 1, title: 'Approve Replayed Counter-Offer', latencyMs: 340, tokens: 1010,
          reasoning: 'Trace replay demonstrates exact causal sensitivity of DTI threshold.',
          conversationMsg: { role: 'underwriter_agent', threadId: 'conv_ln_0112', message: 'Final Decision: APPROVED ($12,000, 60m, 8.9% APR) via trace replay.' },
          memoryOps: [{ op: 'memory_write', key: 'decision:ln_0112', queryOrValue: 'Replayed LN-2026-0110 at $12k/60m -> Approved (42.9% DTI)', scoreOrDetail: 'persisted' }],
          toolCalls: []
        }]
      }
    })
  })
];
