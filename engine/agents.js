/**
 * ClearTrace x Meko — Multi-Agent Decision Engine & Trace/Resume Runtime
 * Simulates real multi-agent execution, Meko Datapack operations, failure injection,
 * checkpointing, Trace & Resume recovery, and counterfactual Replay from Turn N.
 */

window.MekoRuntime = (function () {
  const STORAGE_KEY = 'cleartrace_meko_datapack_v1';

  function computeMonthlyPayment(principal, annualRatePct, termMonths) {
    const r = (annualRatePct / 100) / 12;
    if (r === 0) return Math.round(principal / termMonths);
    const pmt = (principal * r) / (1 - Math.pow(1 + r, -termMonths));
    return Math.round(pmt);
  }

  function estimateApr(fico) {
    if (fico >= 760) return 6.9;
    if (fico >= 720) return 8.2;
    if (fico >= 700) return 8.9;
    if (fico >= 660) return 11.4;
    if (fico >= 640) return 13.2;
    return 15.9;
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.traces) && parsed.traces.length >= 12) {
          return parsed;
        }
      }
    } catch (_) {
      // Fall back to defaults
    }
    return {
      datapackId: 'dp_lending_prescreen_v2',
      traces: [...window.INITIAL_DECISION_TRACES],
      memories: [...window.MEKO_INITIAL_MEMORIES],
      checkpoints: {}
    };
  }

  function saveStore(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (_) {
      // Ignore storage quota errors in restricted contexts
    }
  }

  function resetStore() {
    const fresh = {
      datapackId: 'dp_lending_prescreen_v2',
      traces: [...window.INITIAL_DECISION_TRACES],
      memories: [...window.MEKO_INITIAL_MEMORIES],
      checkpoints: {}
    };
    saveStore(fresh);
    return fresh;
  }

  /**
   * Executes the 4-agent loan pre-screening pipeline, optionally halting at a failure step
   * and saving a Meko Checkpoint so the caller can later invoke resumeFromCheckpoint().
   */
  function runDecisionWorkflow(input, options = {}) {
    const store = loadStore();
    const failAtAgent = options.failAtAgent || null; // 'credit' | 'policy' | null
    const existingTrace = options.existingTrace || null;
    const resumeFromAgent = options.resumeFromAgent || null;
    const replayFromAgent = options.replayFromAgent || null;
    const replaySourceId = options.replaySourceId || (existingTrace ? existingTrace.replaySourceId : null);

    const nextNum = 101 + store.traces.length;
    const caseId = existingTrace ? existingTrace.caseId : `LN-2026-0${nextNum}`;
    const traceId = existingTrace ? existingTrace.traceId : `tr_meko_ln_0${nextNum}`;
    const threadId = `conv_${caseId.toLowerCase().replace(/-/g, '_')}`;

    const apr = estimateApr(input.creditScore);
    const monthlyIncome = Math.round(input.annualIncome / 12);
    const effectiveIncome = input.isGigUnder18m ? Math.round(monthlyIncome * 0.85) : monthlyIncome;
    const proposedPayment = computeMonthlyPayment(input.loanAmount, apr, input.termMonths);
    const dtiPercent = Number((((input.monthlyDebt + proposedPayment) / Math.max(effectiveIncome, 1)) * 100).toFixed(1));

    const stageOrder = ['intake', 'credit', 'policy', 'underwriter'];
    const startIdx = resumeFromAgent
      ? stageOrder.indexOf(resumeFromAgent)
      : replayFromAgent
        ? stageOrder.indexOf(replayFromAgent)
        : 0;

    const reusedAgents = {};
    if (existingTrace && startIdx > 0) {
      for (let i = 0; i < startIdx; i++) {
        const prev = existingTrace.agents[i];
        reusedAgents[prev.agentId] = {
          ...prev,
          status: 'REUSED_FROM_CHECKPOINT'
        };
      }
    }

    const agents = [];
    let haltedFailure = null;
    let tokensSavedByResume = 0;

    // Helper for cost
    const calcCost = (tIn, tOut) => Number(((tIn * 0.0000015) + (tOut * 0.000006)).toFixed(4));

    // --- AGENT 1: INTAKE ---
    if (reusedAgents.intake) {
      agents.push(reusedAgents.intake);
      tokensSavedByResume += reusedAgents.intake.tokensIn + reusedAgents.intake.tokensOut;
    } else {
      const memOps = [];
      const tools = [
        {
          tool: 'income_verify_plaid',
          input: { applicant: input.name, type: input.isGigUnder18m ? '1099' : 'W2' },
          output: { verifiedAnnual: input.annualIncome, tenureYears: input.employmentYears, liquidMonths: input.liquidReservesMonths, status: 'VERIFIED' },
          latencyMs: 185,
          status: 'OK'
        }
      ];
      if (input.priorCustomer) {
        memOps.push({
          op: 'memory_recall',
          key: 'customer:repeat_borrower_history',
          queryOrValue: 'Recalled prior relationship standing from Meko Datapack',
          scoreOrDetail: 'similarity 0.96'
        });
      }
      if (input.isGigUnder18m) {
        memOps.push({
          op: 'memory_recall',
          key: 'risk:gig_income_haircut_guideline',
          queryOrValue: `Applied 15% volatility haircut to 1099 income ($${monthlyIncome}/mo -> $${effectiveIncome}/mo)`,
          scoreOrDetail: 'similarity 0.93'
        });
      }
      if (input.ofacFuzzyFlag) {
        memOps.push({
          op: 'knowledge_search',
          key: 'POL-6.4',
          queryOrValue: 'Resolved OFAC fuzzy name alert via DOB/SSN-4 & Meko compliance memory',
          scoreOrDetail: 'score 0.96'
        });
        tools.unshift({
          tool: 'ofac_sanctions_screen',
          input: { name: input.name },
          output: { fuzzyHit: '#OF-4410', clearedViaMemory: true, status: 'CLEARED' },
          latencyMs: 195,
          status: 'WARN'
        });
      }
      memOps.push({
        op: 'checkpoint_save',
        key: `cp_${caseId.toLowerCase()}_intake`,
        queryOrValue: `Persisted KYC & verified income ($${effectiveIncome}/mo)`,
        scoreOrDetail: 'step 1/4'
      });

      const tIn = 620;
      const tOut = 215;
      agents.push({
        agentId: 'intake',
        agentName: 'Intake & Verification Agent',
        role: 'Document extraction, KYC screen & memory check',
        model: 'gemini-3.5-flash',
        durationMs: input.ofacFuzzyFlag ? 540 : 400,
        tokensIn: tIn,
        tokensOut: tOut,
        costUsd: calcCost(tIn, tOut),
        status: 'SUCCESS',
        plainEnglishSummary: `Verified ${input.name}'s $${input.annualIncome.toLocaleString()} income${input.isGigUnder18m ? ' (applying a 15% 1099 haircut)' : ''}, ${input.employmentYears}y tenure, and ${input.liquidReservesMonths} months of cash reserves.${input.ofacFuzzyFlag ? ' Cleared an OFAC fuzzy match via Meko memory.' : ''}`,
        handoffToNext: {
          kycStatus: input.ofacFuzzyFlag ? 'CLEARED_FALSE_POSITIVE' : 'CLEARED',
          verifiedMonthlyIncome: effectiveIncome,
          liquidReservesMonths: input.liquidReservesMonths
        },
        turns: [{
          turnId: 't1',
          turnNumber: 1,
          title: 'Verify Income, KYC & Save Checkpoint',
          latencyMs: input.ofacFuzzyFlag ? 540 : 400,
          tokens: tIn + tOut,
          reasoning: `Verified identity and income sources. ${input.isGigUnder18m ? 'Applied 15% gig-income haircut per Meko risk memory.' : 'Standard W-2 verification complete.'} Checkpointed state to Meko before Credit handoff.`,
          conversationMsg: {
            role: 'intake_agent',
            threadId,
            message: `${input.name} verified: $${effectiveIncome.toLocaleString()}/mo effective income, ${input.employmentYears}y tenure, ${input.liquidReservesMonths}m reserves.`
          },
          memoryOps: memOps,
          toolCalls: tools
        }]
      });
    }

    // --- AGENT 2: CREDIT & RISK ---
    if (reusedAgents.credit) {
      agents.push(reusedAgents.credit);
      tokensSavedByResume += reusedAgents.credit.tokensIn + reusedAgents.credit.tokensOut;
    } else if (!haltedFailure) {
      if (failAtAgent === 'credit') {
        const tIn = 420;
        const tOut = 110;
        haltedFailure = {
          checkpointId: `cp_${caseId.toLowerCase()}_intake`,
          savedAtTurn: 'Agent 1 (Intake & Verification)',
          resumedAtTurn: null,
          failureReason: 'Credit Bureau Gateway HTTP 504 Timeout during Agent 2 turn #1',
          tokensSavedByResume: 0
        };
        agents.push({
          agentId: 'credit',
          agentName: 'Credit & Risk Agent',
          role: 'Bureau pull, DTI math & risk tiering',
          model: 'gemini-3.5-flash',
          durationMs: 310,
          tokensIn: tIn,
          tokensOut: tOut,
          costUsd: calcCost(tIn, tOut),
          status: 'FAILED',
          plainEnglishSummary: 'Halted when the external Credit Bureau API timed out (HTTP 504). Meko preserved Agent 1’s verified income checkpoint so you can resume cleanly without restarting.',
          handoffToNext: { error: 'HALTED_AT_BUREAU_PULL', checkpointId: haltedFailure.checkpointId },
          turns: [{
            turnId: 't2_fail',
            turnNumber: 1,
            title: 'Bureau Pull Timeout [HALTED — CHECKPOINT SAVED]',
            latencyMs: 310,
            tokens: tIn + tOut,
            reasoning: 'Loaded Intake checkpoint. Credit bureau lookup timed out after 300ms. Halting execution cleanly so Trace & Resume can retry from cp_intake.',
            conversationMsg: {
              role: 'credit_agent',
              threadId,
              message: `ERROR 504: credit_bureau_lookup timed out. Safe state preserved at ${haltedFailure.checkpointId}.`
            },
            memoryOps: [{
              op: 'memory_recall',
              key: haltedFailure.checkpointId,
              queryOrValue: 'Intake state intact in Meko Datapack',
              scoreOrDetail: 'ready to resume'
            }],
            toolCalls: [{
              tool: 'credit_bureau_lookup',
              input: { applicant: input.name },
              output: { error: 'HTTP 504 Gateway Timeout' },
              latencyMs: 300,
              status: 'ERROR'
            }]
          }]
        });
      } else {
        const riskTier = input.creditScore >= 760
          ? 'SUPER_PRIME'
          : input.creditScore >= 700
            ? (dtiPercent > 43 ? 'BORDERLINE_DTI' : 'PRIME_A')
            : input.creditScore >= 640
              ? 'NEAR_PRIME_B'
              : 'SUBPRIME_HIGH';
        const tIn = 760;
        const tOut = 265;
        const cpKey = `cp_${caseId.toLowerCase()}_credit`;
        agents.push({
          agentId: 'credit',
          agentName: 'Credit & Risk Agent',
          role: 'Bureau pull, DTI math & risk tiering',
          model: 'gemini-3.5-flash',
          durationMs: 510,
          tokensIn: tIn,
          tokensOut: tOut,
          costUsd: calcCost(tIn, tOut),
          status: resumeFromAgent === 'credit' ? 'RESUMED_OK' : 'SUCCESS',
          plainEnglishSummary: `Pulled a ${input.creditScore} FICO score and calculated a post-loan DTI of ${dtiPercent}% ($${input.monthlyDebt.toLocaleString()} existing + $${proposedPayment} new payment on $${effectiveIncome.toLocaleString()}/mo income). Assigned risk tier ${riskTier}.`,
          handoffToNext: { fico: input.creditScore, dtiPercent, proposedPayment, riskTier },
          turns: [{
            turnId: 't2',
            turnNumber: 1,
            title: resumeFromAgent === 'credit' ? 'Resumed Bureau Pull & DTI Math [RECOVERED]' : 'Bureau Pull & DTI Calculation',
            latencyMs: 510,
            tokens: tIn + tOut,
            reasoning: `Post-loan debt is $${input.monthlyDebt + proposedPayment}/mo against $${effectiveIncome}/mo = ${dtiPercent}% DTI. FICO ${input.creditScore} places applicant in ${riskTier}.`,
            conversationMsg: {
              role: 'credit_agent',
              threadId,
              message: `${resumeFromAgent === 'credit' ? 'RESUMED: ' : ''}FICO ${input.creditScore}, DTI ${dtiPercent}% (${riskTier}).`
            },
            memoryOps: [
              ...(resumeFromAgent === 'credit' ? [{
                op: 'memory_recall',
                key: `cp_${caseId.toLowerCase()}_intake`,
                queryOrValue: 'Restored Intake payload without re-calling Plaid/KYC',
                scoreOrDetail: '0 re-pulls'
              }] : []),
              {
                op: 'checkpoint_save',
                key: cpKey,
                queryOrValue: `Saved FICO ${input.creditScore} & ${dtiPercent}% DTI`,
                scoreOrDetail: 'step 2/4'
              }
            ],
            toolCalls: [
              { tool: 'credit_bureau_lookup', input: { applicant: input.name }, output: { fico: input.creditScore, delinquencies: input.creditScore < 640 ? 1 : 0 }, latencyMs: 255, status: 'OK' },
              { tool: 'dti_calculator', input: { monthlyIncome: effectiveIncome, existingDebt: input.monthlyDebt, newPayment: proposedPayment }, output: { dtiPercent }, latencyMs: 32, status: 'OK' }
            ]
          }]
        });
      }
    }

    // --- AGENT 3: POLICY & COMPLIANCE ---
    let policyResult = null;
    if (reusedAgents.policy) {
      agents.push(reusedAgents.policy);
      tokensSavedByResume += reusedAgents.policy.tokensIn + reusedAgents.policy.tokensOut;
      policyResult = reusedAgents.policy.handoffToNext;
    } else if (!haltedFailure) {
      if (failAtAgent === 'policy') {
        const tIn = 450;
        const tOut = 120;
        haltedFailure = {
          checkpointId: `cp_${caseId.toLowerCase()}_credit`,
          savedAtTurn: 'Agent 2 (Credit & Risk)',
          resumedAtTurn: null,
          failureReason: 'Policy Rule Engine HTTP 503 / Context Limit during Agent 3 turn #1',
          tokensSavedByResume: 0
        };
        agents.push({
          agentId: 'policy',
          agentName: 'Policy & Compliance Agent',
          role: 'Policy retrieval, exception check & ECOA guardrails',
          model: 'gemini-4-hydrogen',
          durationMs: 280,
          tokensIn: tIn,
          tokensOut: tOut,
          costUsd: calcCost(tIn, tOut),
          status: 'FAILED',
          plainEnglishSummary: 'Halted due to a simulated Policy Engine 503 error. Meko already saved Agent 1 (Intake) and Agent 2 (Credit) at checkpoint cp_credit so you can resume right from Agent 3.',
          handoffToNext: { error: 'HALTED_AT_POLICY_CHECK', checkpointId: haltedFailure.checkpointId },
          turns: [{
            turnId: 't3_fail',
            turnNumber: 1,
            title: 'Policy Engine Error 503 [HALTED — CHECKPOINT SAVED]',
            latencyMs: 280,
            tokens: tIn + tOut,
            reasoning: 'Loaded cp_credit from Meko. Policy rule engine returned 503 Service Unavailable. Halted cleanly without losing credit bureau work.',
            conversationMsg: {
              role: 'policy_agent',
              threadId,
              message: `ERROR 503 on policy_rule_check. Credit checkpoint preserved at ${haltedFailure.checkpointId}.`
            },
            memoryOps: [{
              op: 'memory_recall',
              key: haltedFailure.checkpointId,
              queryOrValue: 'Intake & Credit checkpoints preserved for Trace & Resume',
              scoreOrDetail: 'ready to resume'
            }],
            toolCalls: [{
              tool: 'policy_rule_check',
              input: { fico: input.creditScore, dti: dtiPercent },
              output: { error: 'HTTP 503 Policy Engine Unavailable' },
              latencyMs: 245,
              status: 'ERROR'
            }]
          }]
        });
      } else {
        // Evaluate lending rules consistently
        const hardStops = [];
        const ecoaCodes = [];
        const exceptionsUsed = [];
        let outcome = 'APPROVED';

        if (input.creditScore < 620) {
          hardStops.push('POL-1.1');
          ecoaCodes.push(`ECOA-01: Credit score (${input.creditScore}) below 620 minimum floor`);
        } else if (input.creditScore < 640 && (dtiPercent > 43 || input.liquidReservesMonths < 3)) {
          hardStops.push('POL-1.1');
          ecoaCodes.push(`ECOA-01: Credit score (${input.creditScore}) below 640 Near-Prime eligibility threshold`);
        }

        if (dtiPercent > 50) {
          hardStops.push('POL-2.3');
          ecoaCodes.push(`ECOA-04: Post-loan DTI (${dtiPercent}%) exceeds 50.0% statutory maximum`);
        } else if (dtiPercent > 43) {
          if (input.creditScore >= 720 && input.liquidReservesMonths >= 6 && dtiPercent <= 47) {
            exceptionsUsed.push('POL-4.2B');
            ecoaCodes.push('COND-RES-VERIFY: Conditional on 60-day liquid reserve statement under POL-4.2B');
            outcome = 'CONDITIONAL';
          } else {
            hardStops.push('POL-2.3');
            ecoaCodes.push(`ECOA-04: Post-loan DTI (${dtiPercent}%) exceeds 43.0% standard limit without POL-4.2B compensating reserves`);
          }
        }

        if (hardStops.length > 0) {
          outcome = 'DECLINED';
        } else if (outcome === 'APPROVED') {
          if (input.creditScore < 700) {
            outcome = 'CONDITIONAL';
            ecoaCodes.push('COND-PAYSTUB: Verify 2 recent paystubs under Near-Prime tier (POL-1.1)');
          } else if (input.employmentYears < 1 && input.liquidReservesMonths < 6) {
            outcome = 'CONDITIONAL';
            ecoaCodes.push('COND-TENURE: Employment < 12m with < 6m reserves requires co-signer or 6m statement (POL-3.1)');
          } else if (input.isGigUnder18m) {
            outcome = 'CONDITIONAL';
            ecoaCodes.push('COND-1099-DOCS: Provide 12-month bank statements confirming 1099 stability');
          }
        }

        const tIn = 940;
        const tOut = 290;
        const memOps = [
          {
            op: 'knowledge_search',
            key: exceptionsUsed.length ? 'POL-1.1, POL-2.3, POL-4.2B' : 'POL-1.1, POL-2.3, POL-3.1',
            queryOrValue: 'Checked FICO tiers, DTI limits, tenure & reserve compensating rules',
            scoreOrDetail: 'rules matched'
          }
        ];
        if (exceptionsUsed.includes('POL-4.2B')) {
          memOps.push({
            op: 'memory_recall',
            key: 'precedent:high_reserve_dti_override',
            queryOrValue: 'Q3 precedent: 0.8% default rate when FICO >= 720 & reserves >= 6m',
            scoreOrDetail: 'similarity 0.94'
          });
        }
        if (resumeFromAgent === 'policy') {
          memOps.unshift({
            op: 'memory_recall',
            key: `cp_${caseId.toLowerCase()}_credit`,
            queryOrValue: 'Restored Intake & Credit checkpoints (saved duplicate bureau pull)',
            scoreOrDetail: '0 re-pulls'
          });
        }
        memOps.push({
          op: 'checkpoint_save',
          key: `cp_${caseId.toLowerCase()}_policy`,
          queryOrValue: `Policy verdict: ${outcome}`,
          scoreOrDetail: 'step 3/4'
        });

        policyResult = {
          policyPass: hardStops.length === 0,
          outcomeSuggestion: outcome,
          hardStops,
          exceptionsUsed,
          ecoaCodes
        };

        agents.push({
          agentId: 'policy',
          agentName: 'Policy & Compliance Agent',
          role: 'Policy retrieval, exception check & ECOA guardrails',
          model: 'gemini-4-hydrogen',
          durationMs: 490,
          tokensIn: tIn,
          tokensOut: tOut,
          costUsd: calcCost(tIn, tOut),
          status: resumeFromAgent === 'policy' ? 'RESUMED_OK' : 'SUCCESS',
          plainEnglishSummary: hardStops.length > 0
            ? `Matched hard policy stops (${hardStops.join(', ')}) and generated ECOA adverse action codes under POL-5.0.`
            : exceptionsUsed.length > 0
              ? `Standard DTI (43%) was exceeded at ${dtiPercent}%, but Policy Exception POL-4.2B and Meko Team Memory qualified the borrower for Conditional Approval.`
              : `Validated POL-1.1, POL-2.3, and POL-3.1; recommended ${outcome} with full compliance coverage.`,
          handoffToNext: policyResult,
          turns: [{
            turnId: 't3',
            turnNumber: 1,
            title: resumeFromAgent === 'policy' ? 'Resumed Policy & Exception Check [RECOVERED]' : 'Policy Retrieval & ECOA Compliance',
            latencyMs: 490,
            tokens: tIn + tOut,
            reasoning: hardStops.length > 0
              ? `Triggered ${hardStops.join(', ')}. Mapped verified facts to ECOA reason codes.`
              : `No hard stops. ${exceptionsUsed.length ? 'Applied POL-4.2B exception.' : 'Standard compliance satisfied.'}`,
            conversationMsg: {
              role: 'policy_agent',
              threadId,
              message: `${resumeFromAgent === 'policy' ? 'RESUMED: ' : ''}Policy recommendation = ${outcome}${exceptionsUsed.length ? ' (via POL-4.2B)' : ''}.`
            },
            memoryOps: memOps,
            toolCalls: [{
              tool: 'policy_rule_check',
              input: { fico: input.creditScore, dti: dtiPercent, reserveMonths: input.liquidReservesMonths, tenureYears: input.employmentYears },
              output: { compliant: hardStops.length === 0, hardStops, exceptionsUsed },
              latencyMs: 65,
              status: 'OK'
            }]
          }]
        });
      }
    }

    // --- AGENT 4: FINAL UNDERWRITER ---
    let finalOutcome = 'FAILED';
    let confidence = 0.0;
    let summary2Min = null;

    if (!haltedFailure && policyResult) {
      finalOutcome = policyResult.outcomeSuggestion;
      confidence = finalOutcome === 'APPROVED' ? 0.96 : finalOutcome === 'DECLINED' ? 0.97 : 0.88;
      const tIn = 820;
      const tOut = 240;

      const decisionKey = `decision:${caseId.toLowerCase().replace(/-/g, '_')}`;
      const decisionNote = `${finalOutcome} ${input.name} ($${input.loanAmount.toLocaleString()}, FICO ${input.creditScore}, DTI ${dtiPercent}%)`;

      // Persist new memory inside Meko store
      store.memories.unshift({
        id: `mem_${Date.now().toString().slice(-4)}`,
        key: decisionKey,
        scope: 'Underwriting Decision Memory',
        content: decisionNote,
        confidence,
        updatedAt: new Date().toISOString()
      });

      agents.push({
        agentId: 'underwriter',
        agentName: 'Final Underwriter Agent',
        role: 'Cross-agent synthesis, counterfactual check & verdict',
        model: 'gemini-4-hydrogen',
        durationMs: 370,
        tokensIn: tIn,
        tokensOut: tOut,
        costUsd: calcCost(tIn, tOut),
        status: 'SUCCESS',
        plainEnglishSummary: `Synthesized all upstream handoffs and issued a final ${finalOutcome} verdict${finalOutcome !== 'DECLINED' ? ` at ${apr}% estimated APR` : ' with mandatory ECOA reason codes'}. Persisted the decision to Meko Memory.`,
        handoffToNext: { decision: finalOutcome, aprOffered: finalOutcome !== 'DECLINED' ? apr : null },
        turns: [{
          turnId: 't4',
          turnNumber: 1,
          title: 'Final Verdict synthesis & Memory Write',
          latencyMs: 370,
          tokens: tIn + tOut,
          reasoning: `All upstream turns verified${resumeFromAgent ? ` after resuming from ${existingTrace.checkpoint.checkpointId}` : ''}. Decision ${finalOutcome} aligns with policy and risk metrics.`,
          conversationMsg: {
            role: 'underwriter_agent',
            threadId,
            message: `Final Decision: ${finalOutcome} for $${input.loanAmount.toLocaleString()} (${input.termMonths}m).`
          },
          memoryOps: [{
            op: 'memory_write',
            key: decisionKey,
            queryOrValue: decisionNote,
            scoreOrDetail: 'persisted'
          }],
          toolCalls: []
        }]
      });

      // Build human-readable 2-minute summary
      const factors = [];
      if (input.creditScore >= 700) {
        factors.push({ type: 'positive', text: `${input.creditScore} FICO meets Prime threshold (>= 700)` });
      } else if (input.creditScore >= 640) {
        factors.push({ type: 'warning', text: `${input.creditScore} FICO falls in Near-Prime conditional band (640-699)` });
      } else {
        factors.push({ type: 'negative', text: `${input.creditScore} FICO is below eligibility floor` });
      }

      if (dtiPercent <= 43) {
        factors.push({ type: 'positive', text: `${dtiPercent}% post-loan DTI stays under the 43.0% standard cap` });
      } else if (policyResult.exceptionsUsed.includes('POL-4.2B')) {
        factors.push({ type: 'warning', text: `${dtiPercent}% DTI exceeds 43%, but ${input.liquidReservesMonths}m reserves + ${input.creditScore} FICO triggered POL-4.2B` });
      } else {
        factors.push({ type: 'negative', text: `${dtiPercent}% post-loan DTI exceeds allowable debt ceiling` });
      }

      if (resumeFromAgent) {
        factors.push({ type: 'positive', text: `Resumed cleanly from Meko checkpoint (${tokensSavedByResume} upstream tokens preserved)` });
      } else if (replayFromAgent) {
        factors.push({ type: 'positive', text: `Counterfactual replay from ${replayFromAgent} reused ${tokensSavedByResume} upstream tokens` });
      } else {
        factors.push({
          type: input.liquidReservesMonths >= 6 ? 'positive' : 'warning',
          text: `${input.liquidReservesMonths} months liquid reserves and ${input.employmentYears}y employment tenure`
        });
      }

      const headlineMap = {
        APPROVED: `Approved $${input.loanAmount.toLocaleString()} because ${input.name}'s ${input.creditScore} FICO and ${dtiPercent}% DTI satisfy Prime lending rules${resumeFromAgent ? ' after recovering cleanly from a mid-run checkpoint' : ''}.`,
        CONDITIONAL: `Issued Conditional Approval for $${input.loanAmount.toLocaleString()} (${input.creditScore} FICO, ${dtiPercent}% DTI)${policyResult.exceptionsUsed.length ? ' using Policy Exception POL-4.2B' : ''} pending supporting verification documents.`,
        DECLINED: `Declined $${input.loanAmount.toLocaleString()} because ${policyResult.ecoaCodes.join('; ')}.`
      };

      const whatWouldFlip = finalOutcome === 'APPROVED'
        ? 'An increase in monthly obligations pushing DTI above 43.0% (without 6+ months reserves) or FICO dropping below 700 would shift this to Conditional or Declined.'
        : finalOutcome === 'CONDITIONAL'
          ? 'Supplying the requested verification document clears the condition; raising FICO >= 700 and keeping DTI <= 43% removes all conditions.'
          : 'Lowering the requested loan amount or extending the term to bring DTI below 43% (alongside FICO >= 640) would flip this decision.';

      summary2Min = {
        headline: headlineMap[finalOutcome],
        decidingFactors: factors,
        rejectedAlternatives: finalOutcome === 'APPROVED'
          ? 'Conditional hold and Decline were rejected because all policy thresholds passed without hard stops.'
          : finalOutcome === 'CONDITIONAL'
            ? 'Auto-Approve was rejected due to near-prime/exception rules; Decline was rejected because affordability remains viable.'
            : 'Approval and Conditional Review were blocked by non-waivable policy thresholds.',
        whatWouldFlip,
        ecoaReasonCodes: policyResult.ecoaCodes
      };
    } else if (haltedFailure) {
      summary2Min = {
        headline: `Workflow paused at ${failAtAgent.toUpperCase()} Agent due to a simulated service error — Meko saved checkpoint ${haltedFailure.checkpointId} so you can resume without losing prior agent work.`,
        decidingFactors: [
          { type: 'warning', text: haltedFailure.failureReason },
          { type: 'positive', text: `Safe state persisted at ${haltedFailure.checkpointId}` }
        ],
        rejectedAlternatives: 'Abandoning the run was avoided because Meko Datapack holds verified upstream turns.',
        whatWouldFlip: 'Click "Resume from Meko Trace" to recover from the saved checkpoint.',
        ecoaReasonCodes: []
      };
    }

    let offset = 0;
    let totalTokens = 0;
    let totalCost = 0;
    let reads = 0;
    let writes = 0;
    let knowledgeHits = 0;
    let checkpoints = 0;

    const finalizedAgents = agents.map((ag) => {
      const startOffsetMs = offset;
      offset += ag.durationMs;
      totalTokens += ag.tokensIn + ag.tokensOut;
      totalCost += ag.costUsd;
      (ag.turns || []).forEach((t) => {
        (t.memoryOps || []).forEach((op) => {
          if (op.op === 'memory_recall') reads += 1;
          if (op.op === 'memory_write') writes += 1;
          if (op.op === 'knowledge_search') knowledgeHits += 1;
          if (op.op === 'checkpoint_save') checkpoints += 1;
        });
      });
      return { ...ag, startOffsetMs };
    });

    const finalCheckpoint = haltedFailure
      ? haltedFailure
      : resumeFromAgent && existingTrace && existingTrace.checkpoint
        ? {
            ...existingTrace.checkpoint,
            resumedAtTurn: `Agent ${stageOrder.indexOf(resumeFromAgent) + 1} (${resumeFromAgent})`,
            tokensSavedByResume
          }
        : null;

    const traceRecord = {
      traceId,
      caseId,
      datapackId: store.datapackId,
      timestamp: new Date().toISOString(),
      applicant: { ...input },
      metrics: { dtiPercent, proposedMonthlyPayment: proposedPayment, riskTier: agents[1]?.handoffToNext?.riskTier || 'HALTED' },
      outcome: finalOutcome,
      status: haltedFailure ? 'FAILED' : resumeFromAgent ? 'RESUMED_COMPLETED' : 'COMPLETED',
      confidence,
      totalLatencyMs: offset,
      totalTokens,
      estimatedCostUsd: Number(totalCost.toFixed(4)),
      memoryOpsSummary: { reads, writes, knowledgeHits, checkpoints },
      checkpoint: finalCheckpoint,
      replaySourceId,
      summary2Min,
      agents: finalizedAgents
    };

    if (existingTrace && resumeFromAgent) {
      const idx = store.traces.findIndex((t) => t.traceId === existingTrace.traceId);
      if (idx >= 0) store.traces[idx] = traceRecord;
      else store.traces.unshift(traceRecord);
    } else {
      store.traces.unshift(traceRecord);
    }
    saveStore(store);
    return traceRecord;
  }

  function resumeFromTrace(traceId) {
    const store = loadStore();
    const trace = store.traces.find((t) => t.traceId === traceId);
    if (!trace || trace.status !== 'FAILED') return null;
    const failedAgent = trace.agents.find((a) => a.status === 'FAILED');
    const resumeAgentId = failedAgent ? failedAgent.agentId : 'policy';
    return runDecisionWorkflow(trace.applicant, {
      existingTrace: trace,
      resumeFromAgent: resumeAgentId
    });
  }

  function replayFromTrace(traceId, overrides = {}, fromAgentId = 'credit') {
    const store = loadStore();
    const source = store.traces.find((t) => t.traceId === traceId);
    if (!source) return null;
    const nextApplicant = {
      ...source.applicant,
      ...overrides,
      name: overrides.name || `${source.applicant.name} (Replayed)`
    };
    return runDecisionWorkflow(nextApplicant, {
      existingTrace: { ...source, traceId: null, caseId: null, replaySourceId: source.traceId },
      replayFromAgent: fromAgentId,
      replaySourceId: source.traceId
    });
  }

  return {
    loadStore,
    saveStore,
    resetStore,
    runDecisionWorkflow,
    resumeFromTrace,
    replayFromTrace
  };
})();
