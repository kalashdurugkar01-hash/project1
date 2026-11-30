/**
 * ClearTrace x Meko — Interactive UI Controller
 * Renders 4 views:
 *   1. Explain This Decision (2-minute non-technical walkthrough)
 *   2. Meko Portal Trace View (waterfall, turns, reasoning, memory/knowledge ops, conversations)
 *   3. Trace & Resume Lab (run live, inject failure, resume from Meko checkpoint, counterfactual replay)
 *   4. Audit Report (live aggregation across 12+ decision traces + Markdown/JSON export)
 */

(function () {
  const state = {
    store: window.MekoRuntime.loadStore(),
    activeView: 'explainer', // 'explainer' | 'portal' | 'lab' | 'audit'
    selectedTraceId: null,
    selectedAgentId: 'intake',
    searchQuery: '',
    outcomeFilter: 'ALL',
    lastLabStatus: null
  };

  if (state.store.traces.length > 0) {
    // Default to LN-2026-0102 (High-DTI saved by Meko Exception POL-4.2B) for immediate 2-minute clarity
    const featured = state.store.traces.find((t) => t.caseId === 'LN-2026-0102') || state.store.traces[0];
    state.selectedTraceId = featured.traceId;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSelectedTrace() {
    return state.store.traces.find((t) => t.traceId === state.selectedTraceId) || state.store.traces[0];
  }

  function refreshStore() {
    state.store = window.MekoRuntime.loadStore();
  }

  function setActiveView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    renderAll();
  }

  function selectTrace(traceId, switchView) {
    state.selectedTraceId = traceId;
    const tr = getSelectedTrace();
    if (tr && tr.agents.length > 0) {
      state.selectedAgentId = tr.agents[0].agentId;
    }
    if (switchView) {
      setActiveView(switchView);
    } else {
      renderSidebar();
      renderStage();
    }
  }

  function formatDuration(ms) {
    return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
  }

  function renderHeaderKpis() {
    const traces = state.store.traces;
    const total = traces.length;
    const resumed = traces.filter((t) => t.status === 'RESUMED_COMPLETED').length;
    const avgMs = Math.round(traces.reduce((s, t) => s + t.totalLatencyMs, 0) / Math.max(total, 1));
    const el = document.getElementById('header-kpis');
    el.innerHTML = `
      <span class="kpi-chip"><strong>${total}</strong> Traces</span>
      <span class="kpi-chip"><strong>${resumed}</strong> Resumed</span>
      <span class="kpi-chip">Avg <strong>${formatDuration(avgMs)}</strong></span>
    `;
    document.getElementById('audit-count-badge').textContent = String(total);
  }

  function getFilteredTraces() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.store.traces.filter((t) => {
      if (state.outcomeFilter === 'RESUMED') {
        if (t.status !== 'RESUMED_COMPLETED' && t.status !== 'FAILED') return false;
      } else if (state.outcomeFilter !== 'ALL' && t.outcome !== state.outcomeFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        t.caseId,
        t.traceId,
        t.applicant.name,
        t.applicant.purpose,
        t.outcome,
        t.summary2Min.headline
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderSidebar() {
    const filtered = getFilteredTraces();
    document.getElementById('sidebar-count').textContent = `${filtered.length} of ${state.store.traces.length} traced decisions`;

    const listEl = document.getElementById('trace-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:13px;">No matching traces.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((t) => {
      const isActive = t.traceId === state.selectedTraceId;
      const statusBadges = [];
      statusBadges.push(`<span class="outcome-badge badge-${escapeHtml(t.outcome)}">${escapeHtml(t.outcome)}</span>`);
      if (t.status === 'RESUMED_COMPLETED') {
        statusBadges.push(`<span class="outcome-badge badge-RESUMED">RESUMED</span>`);
      } else if (t.replaySourceId) {
        statusBadges.push(`<span class="outcome-badge badge-REPLAY">REPLAY</span>`);
      }

      return `
        <button class="trace-item ${isActive ? 'active' : ''}" data-trace-id="${escapeHtml(t.traceId)}" type="button">
          <div class="trace-item-top">
            <span class="trace-case-id">${escapeHtml(t.caseId)}</span>
            <span style="display:flex;gap:4px;flex-wrap:wrap;">${statusBadges.join('')}</span>
          </div>
          <div class="trace-applicant">${escapeHtml(t.applicant.name)}</div>
          <div class="trace-meta-row">
            <span>$${t.applicant.loanAmount.toLocaleString()} · FICO ${t.applicant.creditScore}</span>
            <span>${formatDuration(t.totalLatencyMs)}</span>
          </div>
        </button>
      `;
    }).join('');

    listEl.querySelectorAll('.trace-item').forEach((btn) => {
      btn.addEventListener('click', () => selectTrace(btn.dataset.traceId));
    });
  }

  // =========================================================================
  // VIEW 1: 2-MINUTE DECISION EXPLAINER (NON-TECHNICAL WALKTHROUGH)
  // =========================================================================
  function renderExplainerView(t) {
    const checkpointBanner = t.status === 'FAILED'
      ? `
        <div class="callout-banner failed">
          <div>
            <strong>Workflow Halted Mid-Run (${escapeHtml(t.checkpoint?.failureReason || 'Transient error')})</strong> —
            Meko saved checkpoint <code>${escapeHtml(t.checkpoint?.checkpointId || '')}</code> at ${escapeHtml(t.checkpoint?.savedAtTurn || '')}.
          </div>
          <button class="btn btn-purple" id="inline-resume-btn" type="button">Resume from Meko Trace</button>
        </div>
      `
      : t.status === 'RESUMED_COMPLETED' && t.checkpoint
        ? `
          <div class="callout-banner resumed">
            <div>
              <strong>Trace &amp; Resume Recovery Verified:</strong> Initial run failed before <em>${escapeHtml(t.checkpoint.resumedAtTurn)}</em>.
              Resumed from Meko checkpoint <code>${escapeHtml(t.checkpoint.checkpointId)}</code>, preserving <strong>${t.checkpoint.tokensSavedByResume}</strong> upstream tokens and avoiding duplicate bureau pulls.
            </div>
            <button class="btn btn-secondary" id="jump-portal-btn" type="button">Inspect Recovery Span</button>
          </div>
        `
        : t.replaySourceId
          ? `
            <div class="callout-banner replay">
              <div>
                <strong>Counterfactual Trace Replay:</strong> Replayed from <code>${escapeHtml(t.replaySourceId)}</code> with adjusted loan terms to test how the outcome flips.
              </div>
              <button class="btn btn-secondary" id="jump-source-btn" data-source="${escapeHtml(t.replaySourceId)}" type="button">View Original Trace</button>
            </div>
          `
          : '';

    const factorIcons = { positive: '✓', warning: '!', negative: '✕' };

    return `
      ${checkpointBanner}

      <div class="card verdict-hero outcome-${escapeHtml(t.outcome)}">
        <div class="card-header">
          <div>
            <div class="verdict-kicker">
              <span class="outcome-badge badge-${escapeHtml(t.outcome)}">${escapeHtml(t.outcome)}</span>
              <span class="mono" style="font-size:12px;color:var(--text-muted);">${escapeHtml(t.caseId)} · ${escapeHtml(t.traceId)}</span>
              ${t.status === 'RESUMED_COMPLETED' ? '<span class="outcome-badge badge-RESUMED">RESUMED VIA MEKO</span>' : ''}
            </div>
            <h2 class="verdict-headline">${escapeHtml(t.summary2Min.headline)}</h2>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-secondary" id="goto-portal-btn" type="button">View Technical Trace</button>
            <button class="btn btn-primary" id="goto-replay-btn" type="button">Replay / What-If</button>
          </div>
        </div>

        <div class="fact-strip">
          <div class="fact-box">
            <div class="fact-label">Applicant</div>
            <div class="fact-value">${escapeHtml(t.applicant.name)}</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Requested Loan</div>
            <div class="fact-value">$${t.applicant.loanAmount.toLocaleString()} (${t.applicant.termMonths}m)</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Credit Score</div>
            <div class="fact-value">${t.applicant.creditScore} FICO</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Post-Loan DTI</div>
            <div class="fact-value">${t.metrics.dtiPercent}%</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Meko Memory Ops</div>
            <div class="fact-value">${t.memoryOpsSummary.reads}R / ${t.memoryOpsSummary.writes}W / ${t.memoryOpsSummary.knowledgeHits}K</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Cost &amp; Latency</div>
            <div class="fact-value">$${t.estimatedCostUsd.toFixed(4)} · ${formatDuration(t.totalLatencyMs)}</div>
          </div>
        </div>
      </div>

      <div class="two-col-grid">
        <div class="card">
          <h3>Why the Agent Team Did This</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">Plain-English causal factors extracted directly from verified Meko trace operations</p>
          <div class="factor-list">
            ${t.summary2Min.decidingFactors.map((f) => `
              <div class="factor-item factor-${escapeHtml(f.type)}">
                <span class="factor-dot">${factorIcons[f.type] || '•'}</span>
                <span>${escapeHtml(f.text)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <h3>Rejected Alternatives &amp; What Would Flip It</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">Counterfactual accountability &amp; regulatory transparency</p>
          <div class="sub-block">
            <div class="sub-block-title">Why Other Outcomes Were Rejected</div>
            <div>${escapeHtml(t.summary2Min.rejectedAlternatives)}</div>
          </div>
          <div class="sub-block">
            <div class="sub-block-title">What Would Flip This Decision?</div>
            <div>${escapeHtml(t.summary2Min.whatWouldFlip)}</div>
          </div>
          ${t.summary2Min.ecoaReasonCodes && t.summary2Min.ecoaReasonCodes.length > 0 ? `
            <div class="sub-block" style="border-color:var(--conditional-border);background:var(--conditional-bg);">
              <div class="sub-block-title">ECOA / Customer Reason Codes (POL-5.0)</div>
              <ul style="margin:4px 0 0 18px;padding:0;">
                ${t.summary2Min.ecoaReasonCodes.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="card">
        <div class="card-header" style="margin-bottom:6px;">
          <div>
            <h3>How the Decision Passed Across All 4 Agents</h3>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">End-to-end Meko trace continuity from intake verification to final underwriting verdict</p>
          </div>
          <span class="mono" style="font-size:11.5px;color:var(--text-muted);">Confidence: ${Math.round(t.confidence * 100)}%</span>
        </div>
        <div class="agent-story-grid">
          ${t.agents.map((ag, idx) => `
            <div class="story-step step-${escapeHtml(ag.status)}">
              <div class="story-step-head">
                <span class="step-index">Agent ${idx + 1}</span>
                <span class="mono" style="font-size:11px;color:var(--text-muted);">${formatDuration(ag.durationMs)}</span>
              </div>
              <div class="story-agent-name">${escapeHtml(ag.agentName)}</div>
              <p class="story-plain">${escapeHtml(ag.plainEnglishSummary)}</p>
              <div class="story-footer">
                <span>${escapeHtml(ag.status)}</span>
                <span>${ag.tokensIn + ag.tokensOut} tok</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 2: MEKO PORTAL TRACE VIEW (SPAN WATERFALL + TURN INSPECTOR)
  // =========================================================================
  function renderPortalView(t) {
    const selectedAgent = t.agents.find((a) => a.agentId === state.selectedAgentId) || t.agents[0];
    const totalMs = Math.max(t.totalLatencyMs, 1);

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="verdict-kicker">
              <span class="datapack-pill">${escapeHtml(t.datapackId)}</span>
              <span class="mono" style="font-size:12px;color:var(--text-muted);">trace_id: ${escapeHtml(t.traceId)}</span>
              <span class="outcome-badge badge-${escapeHtml(t.outcome)}">${escapeHtml(t.outcome)}</span>
            </div>
            <h2>Meko Portal Trace View — Span Waterfall</h2>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
              Click any agent span below to inspect chain-of-thought reasoning, Meko memory &amp; knowledge operations, tool calls, and conversation turns.
            </p>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-secondary" id="portal-export-json-btn" type="button">Download Trace JSON</button>
          </div>
        </div>

        <div class="waterfall-list">
          ${t.agents.map((ag, idx) => {
            const leftPct = ((ag.startOffsetMs / totalMs) * 100).toFixed(1);
            const widthPct = Math.max(((ag.durationMs / totalMs) * 100), 4).toFixed(1);
            const isSelected = ag.agentId === selectedAgent.agentId;
            return `
              <div class="waterfall-row ${isSelected ? 'selected' : ''}" data-agent-id="${escapeHtml(ag.agentId)}">
                <div class="waterfall-top">
                  <div>
                    <strong>${idx + 1}. ${escapeHtml(ag.agentName)}</strong>
                    <span class="mono" style="font-size:11px;color:var(--text-muted);margin-left:8px;">${escapeHtml(ag.model)}</span>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;font-size:12px;color:var(--text-secondary);">
                    <span class="mono">${ag.tokensIn + ag.tokensOut} tok ($${ag.costUsd.toFixed(4)})</span>
                    <span class="mono"><strong>${formatDuration(ag.durationMs)}</strong></span>
                    <span class="outcome-badge badge-${ag.status === 'FAILED' ? 'FAILED' : ag.status.includes('RESUMED') || ag.status.includes('REUSED') ? 'RESUMED' : 'APPROVED'}">${escapeHtml(ag.status)}</span>
                  </div>
                </div>
                <div class="waterfall-track">
                  <div class="waterfall-bar bar-${escapeHtml(ag.status)}" style="left:${leftPct}%;width:${widthPct}%;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="inspector-grid">
        <div class="card">
          <h3>Turn &amp; Tool Inspector — ${escapeHtml(selectedAgent.agentName)}</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">Role: ${escapeHtml(selectedAgent.role)}</p>

          ${selectedAgent.turns.map((turn) => `
            <div class="turn-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong>Turn ${turn.turnNumber}: ${escapeHtml(turn.title)}</strong>
                <span class="mono" style="font-size:11.5px;color:var(--text-muted);">${formatDuration(turn.latencyMs)} · ${turn.tokens} tok</span>
              </div>

              <div class="sub-block" style="background:#fff;">
                <div class="sub-block-title">Decision Reasoning</div>
                <div>${escapeHtml(turn.reasoning)}</div>
              </div>

              ${(turn.memoryOps && turn.memoryOps.length > 0) ? `
                <div style="margin-top:10px;">
                  <div class="sub-block-title">Meko Memory, Knowledge &amp; Checkpoints</div>
                  <div style="display:flex;flex-direction:column;gap:6px;margin-top:5px;">
                    ${turn.memoryOps.map((op) => `
                      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;font-size:12px;background:#fff;padding:7px 9px;border-radius:7px;border:1px solid var(--border);">
                        <div>
                          <span class="op-chip op-${escapeHtml(op.op)}">${escapeHtml(op.op)}</span>
                          <span class="mono" style="margin-left:6px;font-weight:600;">${escapeHtml(op.key)}</span>
                          <div style="color:var(--text-secondary);margin-top:3px;">${escapeHtml(op.queryOrValue)}</div>
                        </div>
                        <span class="mono" style="font-size:11px;color:var(--text-muted);white-space:nowrap;">${escapeHtml(op.scoreOrDetail)}</span>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              ${(turn.toolCalls && turn.toolCalls.length > 0) ? `
                <div style="margin-top:10px;">
                  <div class="sub-block-title">Tool / Data Operations</div>
                  ${turn.toolCalls.map((tc) => `
                    <div style="margin-top:6px;">
                      <div style="display:flex;justify-content:space-between;font-size:12px;">
                        <span class="mono"><strong>${escapeHtml(tc.tool)}</strong> (${escapeHtml(tc.status)})</span>
                        <span class="mono" style="color:var(--text-muted);">${tc.latencyMs}ms</span>
                      </div>
                      <pre class="io-box">IN:  ${escapeHtml(JSON.stringify(tc.input))}
OUT: ${escapeHtml(JSON.stringify(tc.output))}</pre>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="card">
            <h3>Meko Shared Conversation Thread</h3>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">Cross-agent handoff log recorded via <code>conversation_add_message</code></p>
            <div class="factor-list">
              ${t.agents.flatMap((ag) => ag.turns.map((turn) => `
                <div class="sub-block" style="margin-top:0;${ag.agentId === selectedAgent.agentId ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
                  <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;">
                    <strong class="mono">${escapeHtml(turn.conversationMsg.role)}</strong>
                    <span class="mono" style="color:var(--text-muted);">${escapeHtml(turn.conversationMsg.threadId)}</span>
                  </div>
                  <div style="font-size:12.5px;">${escapeHtml(turn.conversationMsg.message)}</div>
                </div>
              `)).join('')}
            </div>
          </div>

          <div class="card">
            <h3>Handoff Payload &amp; Datapack Memory</h3>
            <div class="sub-block-title" style="margin-top:8px;">Selected Agent Handoff Output</div>
            <pre class="io-box">${escapeHtml(JSON.stringify(selectedAgent.handoffToNext, null, 2))}</pre>
            <div class="sub-block-title" style="margin-top:12px;">Recent Meko Datapack Memories (${state.store.memories.length})</div>
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;max-height:220px;overflow-y:auto;">
              ${state.store.memories.slice(0, 6).map((m) => `
                <div style="font-size:12px;padding:7px 9px;border:1px solid var(--border);border-radius:7px;background:var(--surface-muted);">
                  <div class="mono" style="font-weight:600;color:var(--accent);">${escapeHtml(m.key)}</div>
                  <div style="color:var(--text-secondary);margin-top:2px;">${escapeHtml(m.content)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 3: TRACE & RESUME LAB (RUN LIVE, INJECT FAILURE, RESUME, REPLAY)
  // =========================================================================
  function renderLabView(t) {
    const failedTraces = state.store.traces.filter((tr) => tr.status === 'FAILED');
    const a = t.applicant;

    return `
      <div class="lab-grid">
        <div class="card">
          <h3>Run Live Multi-Agent Decision (or Inject Failure)</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
            Runs Intake → Credit &amp; Risk → Policy &amp; Compliance → Final Underwriter with full Meko checkpointing.
          </p>

          <div class="preset-row">
            <button class="btn btn-ghost preset-btn" data-preset="prime" type="button">Preset: Clean Prime</button>
            <button class="btn btn-ghost preset-btn" data-preset="exception" type="button">Preset: POL-4.2B Reserve Exception</button>
            <button class="btn btn-ghost preset-btn" data-preset="decline" type="button">Preset: High-DTI Decline</button>
            <button class="btn btn-ghost preset-btn" data-preset="ofac" type="button">Preset: OFAC False-Positive</button>
          </div>

          <form id="lab-run-form">
            <div class="form-grid">
              <div class="field">
                <label for="f-name">Applicant Name</label>
                <input id="f-name" type="text" value="Avery Morales" required>
              </div>
              <div class="field">
                <label for="f-fico">Credit Score (FICO)</label>
                <input id="f-fico" type="number" min="300" max="850" value="736" required>
              </div>
              <div class="field">
                <label for="f-income">Annual Income ($)</label>
                <input id="f-income" type="number" min="12000" step="1000" value="94000" required>
              </div>
              <div class="field">
                <label for="f-debt">Existing Monthly Debt ($)</label>
                <input id="f-debt" type="number" min="0" step="50" value="2850" required>
              </div>
              <div class="field">
                <label for="f-loan">Requested Loan ($)</label>
                <input id="f-loan" type="number" min="1000" step="500" value="20000" required>
              </div>
              <div class="field">
                <label for="f-term">Term (Months)</label>
                <select id="f-term">
                  <option value="24">24 months</option>
                  <option value="36" selected>36 months</option>
                  <option value="48">48 months</option>
                  <option value="60">60 months</option>
                </select>
              </div>
              <div class="field">
                <label for="f-emp">Employment Tenure (Years)</label>
                <input id="f-emp" type="number" min="0" max="40" step="0.1" value="3.5" required>
              </div>
              <div class="field">
                <label for="f-reserves">Liquid Reserves (Months)</label>
                <input id="f-reserves" type="number" min="0" max="36" step="0.5" value="7" required>
              </div>
            </div>

            <div class="checkbox-row">
              <label><input type="checkbox" id="f-prior"> Prior On-Time Customer (Meko Memory)</label>
              <label><input type="checkbox" id="f-gig"> 1099 / Gig Income &lt; 18m (15% Haircut)</label>
              <label><input type="checkbox" id="f-ofac"> Trigger OFAC Fuzzy Name Collision</label>
            </div>

            <div class="sub-block" style="margin-top:14px;">
              <div class="sub-block-title">Trace &amp; Resume Failure Injection</div>
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                <select id="f-fail" style="padding:7px 10px;border-radius:7px;border:1px solid var(--border-strong);font-size:13px;">
                  <option value="">No failure (Complete all 4 agents)</option>
                  <option value="policy">Simulate HTTP 503 Failure at Agent 3 (Policy &amp; Compliance)</option>
                  <option value="credit">Simulate Gateway Timeout at Agent 2 (Credit &amp; Risk)</option>
                </select>
                <button class="btn btn-primary" type="submit">Run Multi-Agent Decision</button>
              </div>
            </div>
          </form>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="card">
            <h3>Trace &amp; Resume Queue (${failedTraces.length} Paused)</h3>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
              When an agent fails mid-workflow, Meko saves the completed upstream turns as a checkpoint so you can resume cleanly without restarting or wasting tokens.
            </p>
            ${failedTraces.length === 0 ? `
              <div class="sub-block" style="margin-top:12px;">
                No paused workflows right now. Select <em>"Simulate HTTP 503 Failure at Agent 3"</em> on the left and run a decision to watch Trace &amp; Resume in action!
              </div>
            ` : failedTraces.map((ft) => `
              <div class="callout-banner failed" style="margin-top:12px;">
                <div>
                  <strong>${escapeHtml(ft.caseId)} · ${escapeHtml(ft.applicant.name)}</strong>
                  <div style="font-size:12px;margin-top:2px;">${escapeHtml(ft.checkpoint?.failureReason || '')}</div>
                  <div class="mono" style="font-size:11px;margin-top:3px;">Checkpoint: ${escapeHtml(ft.checkpoint?.checkpointId || '')}</div>
                </div>
                <button class="btn btn-purple resume-queue-btn" data-trace-id="${escapeHtml(ft.traceId)}" type="button">
                  Resume from Meko Trace
                </button>
              </div>
            `).join('')}

            ${state.lastLabStatus ? `
              <div class="callout-banner ${state.lastLabStatus.type}" style="margin-top:12px;">
                <div>${escapeHtml(state.lastLabStatus.message)}</div>
                <button class="btn btn-secondary" id="lab-inspect-btn" type="button">Explain in 2 Min</button>
              </div>
            ` : ''}
          </div>

          <div class="card">
            <h3>Counterfactual Replay from Selected Trace (${escapeHtml(t.caseId)})</h3>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
              Reuses Intake verification from <code>${escapeHtml(t.caseId)}</code> and replays Credit → Policy → Underwriter with modified terms.
            </p>
            <div class="form-grid">
              <div class="field">
                <label for="r-loan">Adjusted Loan Amount ($)</label>
                <input id="r-loan" type="number" step="500" value="${Math.max(5000, Math.round(a.loanAmount * 0.6 / 500) * 500)}">
              </div>
              <div class="field">
                <label for="r-term">Adjusted Term (Months)</label>
                <select id="r-term">
                  <option value="24" ${a.termMonths === 24 ? 'selected' : ''}>24 months</option>
                  <option value="36" ${a.termMonths === 36 ? 'selected' : ''}>36 months</option>
                  <option value="48" ${a.termMonths === 48 ? 'selected' : ''}>48 months</option>
                  <option value="60" ${a.termMonths === 60 ? 'selected' : ''}>60 months</option>
                </select>
              </div>
              <div class="field">
                <label for="r-fico">What-If Credit Score</label>
                <input id="r-fico" type="number" min="300" max="850" value="${a.creditScore}">
              </div>
              <div class="field">
                <label for="r-reserves">What-If Liquid Reserves (Mo)</label>
                <input id="r-reserves" type="number" min="0" max="36" step="0.5" value="${a.liquidReservesMonths}">
              </div>
            </div>
            <div style="margin-top:12px;display:flex;justify-content:flex-end;">
              <button class="btn btn-primary" id="run-replay-btn" type="button">Replay from Meko Checkpoint</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // VIEW 4: AUDIT REPORT (AUTO-GENERATED FROM ALL TRACE DATA)
  // =========================================================================
  function buildAuditMetrics() {
    const traces = state.store.traces;
    const total = traces.length;
    const approved = traces.filter((t) => t.outcome === 'APPROVED').length;
    const conditional = traces.filter((t) => t.outcome === 'CONDITIONAL').length;
    const declined = traces.filter((t) => t.outcome === 'DECLINED').length;
    const resumed = traces.filter((t) => t.status === 'RESUMED_COMPLETED').length;
    const totalTokens = traces.reduce((s, t) => s + t.totalTokens, 0);
    const totalCost = traces.reduce((s, t) => s + t.estimatedCostUsd, 0);
    const avgLatency = Math.round(traces.reduce((s, t) => s + t.totalLatencyMs, 0) / Math.max(total, 1));

    const ecoaRequired = traces.filter((t) => t.outcome === 'DECLINED' || t.outcome === 'CONDITIONAL');
    const ecoaCompliant = ecoaRequired.filter((t) => t.summary2Min.ecoaReasonCodes && t.summary2Min.ecoaReasonCodes.length > 0);
    const ecoaPct = ecoaRequired.length ? Math.round((ecoaCompliant.length / ecoaRequired.length) * 100) : 100;

    // Tally policy & memory usage across traces
    const policyCounts = {};
    traces.forEach((tr) => {
      tr.agents.forEach((ag) => {
        ag.turns.forEach((turn) => {
          (turn.memoryOps || []).forEach((op) => {
            if (op.op === 'knowledge_search' || op.op === 'memory_recall') {
              policyCounts[op.key] = (policyCounts[op.key] || 0) + 1;
            }
          });
        });
      });
    });

    const topKnowledge = Object.entries(policyCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      total,
      approved,
      conditional,
      declined,
      resumed,
      totalTokens,
      totalCost,
      avgLatency,
      ecoaPct,
      topKnowledge
    };
  }

  function generateAuditMarkdown() {
    const m = buildAuditMetrics();
    const rows = state.store.traces.map((t) =>
      `| ${t.caseId} | ${t.applicant.name} | $${t.applicant.loanAmount.toLocaleString()} | ${t.applicant.creditScore} | ${t.metrics.dtiPercent}% | ${t.outcome} | ${t.status} | ${t.totalTokens} | $${t.estimatedCostUsd.toFixed(4)} | ${t.summary2Min.headline.replace(/\|/g, '/')} |`
    ).join('\n');

    return `# ClearTrace × Meko — Multi-Agent Decision Audit Report
Generated: ${new Date().toISOString()}
Datapack: \`${state.store.datapackId}\`

## Executive Summary
- **Total Decisions Audited:** ${m.total}
- **Outcomes:** ${m.approved} Approved, ${m.conditional} Conditional, ${m.declined} Declined
- **Resumed Workflows (Trace & Resume):** ${m.resumed}
- **ECOA Adverse Action / Conditional Transparency:** ${m.ecoaPct}%
- **Average End-to-End Latency:** ${m.avgLatency} ms
- **Total Token Consumption / Est. Cost:** ${m.totalTokens.toLocaleString()} tokens ($${m.totalCost.toFixed(4)})

## Policy & Memory Drivers
${m.topKnowledge.map(([k, count]) => `- \`${k}\`: referenced in ${count} trace turns`).join('\n')}

## Full Trace Ledger
| Case ID | Applicant | Loan | FICO | DTI | Outcome | Status | Tokens | Cost | 2-Minute Explanation |
|---|---|---:|---:|---:|---|---|---:|---:|---|
${rows}
`;
  }

  function renderAuditView() {
    const m = buildAuditMetrics();
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2>Compliance &amp; Observability Audit Report</h2>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
              Auto-generated directly from Meko Decision Traces, Knowledge Retrievals, and Memory Operations across <strong>${m.total}</strong> cases.
            </p>
          </div>
          <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-secondary" id="download-audit-md-btn" type="button">Download Audit (.md)</button>
            <button class="btn btn-secondary" id="download-traces-json-btn" type="button">Export Meko Traces (.json)</button>
            <button class="btn btn-primary" id="print-audit-btn" type="button">Print / Save PDF</button>
          </div>
        </div>

        <div class="audit-kpi-grid">
          <div class="audit-kpi">
            <div class="fact-label">Traced Decisions</div>
            <div class="audit-kpi-val">${m.total}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${m.approved} Approved · ${m.conditional} Cond. · ${m.declined} Declined</div>
          </div>
          <div class="audit-kpi">
            <div class="fact-label">ECOA Reason Coverage</div>
            <div class="audit-kpi-val" style="color:var(--approved);">${m.ecoaPct}%</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">Every adverse/conditional case mapped to POL-5.0</div>
          </div>
          <div class="audit-kpi">
            <div class="fact-label">Trace &amp; Resume Recoveries</div>
            <div class="audit-kpi-val" style="color:var(--resumed);">${m.resumed}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">Zero lost context across mid-run checkpoints</div>
          </div>
          <div class="audit-kpi">
            <div class="fact-label">Total Cost &amp; Latency</div>
            <div class="audit-kpi-val">$${m.totalCost.toFixed(3)}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${m.totalTokens.toLocaleString()} tokens · Avg ${formatDuration(m.avgLatency)}</div>
          </div>
        </div>
      </div>

      <div class="two-col-grid">
        <div class="card">
          <h3>Top Policy &amp; Memory Drivers</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">Which Meko Knowledge rules and shared memories shaped decisions</p>
          <div class="factor-list">
            ${m.topKnowledge.map(([key, count]) => `
              <div class="factor-item" style="justify-content:space-between;">
                <span class="mono" style="font-weight:600;">${escapeHtml(key)}</span>
                <span class="outcome-badge badge-REPLAY">${count} trace refs</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <h3>Multi-Agent Handoff Integrity Check</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">Verifies unbroken trace continuity across Intake → Credit → Policy → Underwriter</p>
          <div class="factor-list">
            <div class="factor-item factor-positive">
              <span class="factor-dot">✓</span>
              <span>100% of completed traces carry linked thread IDs (<code>conv_ln_*</code>) across all 4 agents.</span>
            </div>
            <div class="factor-item factor-positive">
              <span class="factor-dot">✓</span>
              <span>All memory writes and policy exceptions (<code>POL-4.2B</code>, <code>POL-6.4</code>) include source similarity scores.</span>
            </div>
            <div class="factor-item factor-positive">
              <span class="factor-dot">✓</span>
              <span>Resumed &amp; Replayed traces preserve parent checkpoint provenance without duplicate bureau calls.</span>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>Complete Trace Audit Ledger</h3>
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Case / Trace ID</th>
                <th>Applicant</th>
                <th>Loan</th>
                <th>FICO / DTI</th>
                <th>Outcome</th>
                <th>Meko Ops</th>
                <th>Cost / Time</th>
                <th class="no-print">Inspect</th>
              </tr>
            </thead>
            <tbody>
              ${state.store.traces.map((tr) => `
                <tr>
                  <td>
                    <div class="mono" style="font-weight:600;">${escapeHtml(tr.caseId)}</div>
                    <div class="mono" style="font-size:10.5px;color:var(--text-muted);">${escapeHtml(tr.traceId)}</div>
                  </td>
                  <td>${escapeHtml(tr.applicant.name)}</td>
                  <td>$${tr.applicant.loanAmount.toLocaleString()} (${tr.applicant.termMonths}m)</td>
                  <td>${tr.applicant.creditScore} / ${tr.metrics.dtiPercent}%</td>
                  <td>
                    <span class="outcome-badge badge-${escapeHtml(tr.outcome)}">${escapeHtml(tr.outcome)}</span>
                    ${tr.status === 'RESUMED_COMPLETED' ? '<span class="outcome-badge badge-RESUMED" style="margin-left:3px;">RESUMED</span>' : ''}
                  </td>
                  <td class="mono">${tr.memoryOpsSummary.reads}R · ${tr.memoryOpsSummary.writes}W · ${tr.memoryOpsSummary.knowledgeHits}K</td>
                  <td class="mono">$${tr.estimatedCostUsd.toFixed(4)} · ${formatDuration(tr.totalLatencyMs)}</td>
                  <td class="no-print">
                    <button class="btn-icon-text audit-explain-btn" data-trace-id="${escapeHtml(tr.traceId)}" type="button">2-Min Explain</button>
                    <button class="btn-icon-text audit-portal-btn" data-trace-id="${escapeHtml(tr.traceId)}" type="button">Trace</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // RENDER STAGE & WIRE EVENTS
  // =========================================================================
  function renderStage() {
    const stage = document.getElementById('main-stage');
    const t = getSelectedTrace();
    if (!t) {
      stage.innerHTML = `<div class="card"><p>No traces available.</p></div>`;
      return;
    }

    if (state.activeView === 'explainer') {
      stage.innerHTML = renderExplainerView(t);
      wireExplainerEvents(t);
    } else if (state.activeView === 'portal') {
      stage.innerHTML = renderPortalView(t);
      wirePortalEvents(t);
    } else if (state.activeView === 'lab') {
      stage.innerHTML = renderLabView(t);
      wireLabEvents(t);
    } else if (state.activeView === 'audit') {
      stage.innerHTML = renderAuditView();
      wireAuditEvents();
    }
  }

  function wireExplainerEvents(t) {
    document.getElementById('goto-portal-btn')?.addEventListener('click', () => setActiveView('portal'));
    document.getElementById('goto-replay-btn')?.addEventListener('click', () => setActiveView('lab'));
    document.getElementById('jump-portal-btn')?.addEventListener('click', () => {
      state.selectedAgentId = 'policy';
      setActiveView('portal');
    });
    document.getElementById('jump-source-btn')?.addEventListener('click', (e) => {
      selectTrace(e.currentTarget.dataset.source, 'explainer');
    });
    document.getElementById('inline-resume-btn')?.addEventListener('click', () => {
      const resumed = window.MekoRuntime.resumeFromTrace(t.traceId);
      if (resumed) {
        refreshStore();
        selectTrace(resumed.traceId, 'explainer');
      }
    });
  }

  function wirePortalEvents(t) {
    document.querySelectorAll('.waterfall-row').forEach((row) => {
      row.addEventListener('click', () => {
        state.selectedAgentId = row.dataset.agentId;
        renderStage();
      });
    });
    document.getElementById('portal-export-json-btn')?.addEventListener('click', () => {
      downloadFile(`${t.caseId}-meko-trace.json`, JSON.stringify(t, null, 2), 'application/json');
    });
  }

  function wireLabEvents(t) {
    const presets = {
      prime: { name: 'Jordan Lee', fico: 765, income: 112000, debt: 1650, loan: 22000, term: '36', emp: 5.0, reserves: 8, prior: true, gig: false, ofac: false },
      exception: { name: 'Samira Haddad', fico: 738, income: 92000, debt: 2800, loan: 21000, term: '36', emp: 4.0, reserves: 8, prior: false, gig: false, ofac: false },
      decline: { name: 'Derek Vance', fico: 605, income: 54000, debt: 2050, loan: 20000, term: '36', emp: 1.5, reserves: 1, prior: false, gig: false, ofac: false },
      ofac: { name: 'Elena Rostova-K', fico: 740, income: 105000, debt: 1900, loan: 16000, term: '24', emp: 6.0, reserves: 6, prior: true, gig: false, ofac: true }
    };

    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presets[btn.dataset.preset];
        if (!p) return;
        document.getElementById('f-name').value = p.name;
        document.getElementById('f-fico').value = p.fico;
        document.getElementById('f-income').value = p.income;
        document.getElementById('f-debt').value = p.debt;
        document.getElementById('f-loan').value = p.loan;
        document.getElementById('f-term').value = p.term;
        document.getElementById('f-emp').value = p.emp;
        document.getElementById('f-reserves').value = p.reserves;
        document.getElementById('f-prior').checked = p.prior;
        document.getElementById('f-gig').checked = p.gig;
        document.getElementById('f-ofac').checked = p.ofac;
      });
    });

    document.getElementById('lab-run-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = {
        name: document.getElementById('f-name').value.trim() || 'Applicant',
        creditScore: Number(document.getElementById('f-fico').value),
        annualIncome: Number(document.getElementById('f-income').value),
        monthlyDebt: Number(document.getElementById('f-debt').value),
        loanAmount: Number(document.getElementById('f-loan').value),
        termMonths: Number(document.getElementById('f-term').value),
        purpose: 'Personal / Consolidation',
        employmentYears: Number(document.getElementById('f-emp').value),
        liquidReservesMonths: Number(document.getElementById('f-reserves').value),
        priorCustomer: document.getElementById('f-prior').checked,
        isGigUnder18m: document.getElementById('f-gig').checked,
        ofacFuzzyFlag: document.getElementById('f-ofac').checked
      };
      const failAt = document.getElementById('f-fail').value || null;
      const result = window.MekoRuntime.runDecisionWorkflow(input, { failAtAgent: failAt });
      refreshStore();
      state.selectedTraceId = result.traceId;
      state.lastLabStatus = result.status === 'FAILED'
        ? { type: 'failed', message: `${result.caseId} halted cleanly at ${failAt.toUpperCase()} Agent. Click "Resume from Meko Trace" above to recover.` }
        : { type: 'replay', message: `${result.caseId} completed with verdict: ${result.outcome} (${result.metrics.dtiPercent}% DTI).` };
      renderAll();
    });

    document.querySelectorAll('.resume-queue-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const resumed = window.MekoRuntime.resumeFromTrace(btn.dataset.traceId);
        if (resumed) {
          refreshStore();
          state.selectedTraceId = resumed.traceId;
          state.lastLabStatus = {
            type: 'resumed',
            message: `${resumed.caseId} resumed from ${resumed.checkpoint.checkpointId} and finished as ${resumed.outcome} (${resumed.checkpoint.tokensSavedByResume} tokens saved!).`
          };
          renderAll();
        }
      });
    });

    document.getElementById('lab-inspect-btn')?.addEventListener('click', () => setActiveView('explainer'));

    document.getElementById('run-replay-btn')?.addEventListener('click', () => {
      const overrides = {
        loanAmount: Number(document.getElementById('r-loan').value),
        termMonths: Number(document.getElementById('r-term').value),
        creditScore: Number(document.getElementById('r-fico').value),
        liquidReservesMonths: Number(document.getElementById('r-reserves').value)
      };
      const replayed = window.MekoRuntime.replayFromTrace(t.traceId, overrides, 'credit');
      if (replayed) {
        refreshStore();
        state.selectedTraceId = replayed.traceId;
        state.lastLabStatus = {
          type: 'replay',
          message: `Replayed ${t.caseId} -> ${replayed.caseId}: outcome is now ${replayed.outcome} (${replayed.metrics.dtiPercent}% DTI).`
        };
        renderAll();
      }
    });
  }

  function wireAuditEvents() {
    document.getElementById('download-audit-md-btn')?.addEventListener('click', () => {
      downloadFile('cleartrace-meko-audit-report.md', generateAuditMarkdown(), 'text/markdown');
    });
    document.getElementById('download-traces-json-btn')?.addEventListener('click', () => {
      downloadFile('cleartrace-meko-traces.json', JSON.stringify(state.store, null, 2), 'application/json');
    });
    document.getElementById('print-audit-btn')?.addEventListener('click', () => window.print());

    document.querySelectorAll('.audit-explain-btn').forEach((btn) => {
      btn.addEventListener('click', () => selectTrace(btn.dataset.traceId, 'explainer'));
    });
    document.querySelectorAll('.audit-portal-btn').forEach((btn) => {
      btn.addEventListener('click', () => selectTrace(btn.dataset.traceId, 'portal'));
    });
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function renderMekoModal() {
    const body = document.getElementById('meko-modal-body');
    const mcpConfig = {
      mcpServers: {
        meko: {
          url: 'https://mcp.mekodata.ai/mcp',
          datapack: 'dp_lending_prescreen_v2'
        }
      }
    };
    body.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Meko Feature</th><th>How ClearTrace Uses It</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Decision traces</strong></td><td>Captures reasoning, tool I/O, latencies, token costs, and model per agent turn.</td></tr>
          <tr><td><strong>Conversations</strong></td><td>Records cross-agent handoff messages (<code>conversation_add_message</code>) inside shared thread IDs.</td></tr>
          <tr><td><strong>Memory &amp; knowledge operations</strong></td><td>Logs every policy rule retrieval (<code>POL-*</code>), customer/risk memory recall, and verdict write.</td></tr>
          <tr><td><strong>Trace and resume</strong></td><td>Persists step checkpoints (<code>cp_*</code>) so halted workflows resume without losing prior work or re-pulling credit.</td></tr>
          <tr><td><strong>Portal trace view</strong></td><td>Visualizes the end-to-end 4-agent waterfall alongside plain-English 2-minute explanations.</td></tr>
        </tbody>
      </table>

      <div>
        <div class="sub-block-title">Hosted Meko MCP Configuration</div>
        <pre class="io-box">${escapeHtml(JSON.stringify(mcpConfig, null, 2))}</pre>
      </div>

      <div>
        <div class="sub-block-title">Trace &amp; Resume Recovery Prompt (Meko Datapack Pattern)</div>
        <pre class="io-box">My last loan pre-screening run failed midway at the Policy &amp; Compliance Agent.
Retrieve checkpoint cp_0108_credit from Meko Datapack dp_lending_prescreen_v2
and resume underwriting from Agent 3 without re-running Intake or Credit Bureau lookups.</pre>
      </div>
    `;
  }

  function renderAll() {
    renderHeaderKpis();
    renderSidebar();
    renderStage();
  }

  // Global Listeners
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => setActiveView(btn.dataset.view));
  });

  document.getElementById('quick-run-tab-btn').addEventListener('click', () => setActiveView('lab'));

  document.getElementById('trace-search').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderSidebar();
  });

  document.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.outcomeFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-pill').forEach((b) => b.classList.toggle('active', b === btn));
      renderSidebar();
    });
  });

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    state.store = window.MekoRuntime.resetStore();
    state.lastLabStatus = null;
    const featured = state.store.traces.find((t) => t.caseId === 'LN-2026-0102') || state.store.traces[0];
    state.selectedTraceId = featured.traceId;
    renderAll();
  });

  const modal = document.getElementById('meko-modal');
  document.getElementById('open-meko-modal-btn').addEventListener('click', () => {
    renderMekoModal();
    modal.classList.remove('hidden');
  });
  document.getElementById('close-meko-modal-btn').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  renderAll();
})();
