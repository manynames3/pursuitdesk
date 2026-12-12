import { pipelineStatus, clientAlignment } from "./pipeline.mjs?v=20261212-2";
import { privateSession } from "./session.mjs?v=20261212-2";

const privateConfig = window.PURSUITDESK_LOGIN;
let session;

const apiBaseUrl = window.CAPTUREOS_API_BASE_URL || "";
const mobileWorkspaceQuery = window.matchMedia("(max-width: 820px)");
const desktopOpportunityPageSize = 25;
const mobileOpportunityPageSize = 8;

const proposalSections = [
  {
    key: "technical_approach",
    label: "Technical Approach",
    description: "Draft a compliant technical response mapped to SOW/PWS needs.",
  },
  {
    key: "management_plan",
    label: "Management Plan",
    description: "Create governance, staffing, cadence, risk, and delivery narrative.",
  },
  {
    key: "past_performance",
    label: "Past Performance",
    description: "Align relevant project history to the evaluation criteria.",
  },
  {
    key: "quality_assurance",
    label: "Quality Assurance",
    description: "Build QA/QC, inspection, reporting, and corrective-action language.",
  },
];

let pipelineVersion = 0;
let analysisVersion = 0;
let workspaceVersion = 0;
let clientVersion = 0;
let appliedFilters = "";
let loadingPipeline = true;

const fallbackTeams = [
  {
    tenant_slug: "demo-growth",
    tenant_name: "Apex Analytica Federal Growth Team",
    company_name: "Apex Analytica Federal Growth Team",
    user_email: "capture.lead@example.com",
    contract_vehicles: ["GSA MAS IT", "OASIS+"],
    clearance_levels: ["Secret"],
    set_aside_eligibilities: ["Small Business"],
    target_naics_codes: ["541512", "541511", "541715"],
    target_psc_codes: ["DA01", "DA10", "AC12", "R425"],
  },
  {
    tenant_slug: "metal-fabrication-shop",
    tenant_name: "Keystone Metal Fabrication Shop",
    company_name: "Keystone Metal Fabrication Shop",
    user_email: "owner@keystonemetal.example",
    contract_vehicles: ["DIBBS", "SAM.gov Open Market", "GSA MAS Industrial Products"],
    clearance_levels: ["Facility access eligible"],
    set_aside_eligibilities: ["Small Business"],
    target_naics_codes: ["332312", "332313", "332322", "332710", "332999", "336413"],
    target_psc_codes: ["1560", "1730", "5340", "5450", "9520", "9530", "9540"],
  },
];

let currentOpportunityId = null;
let currentAnalysis = null;
let selectedProposalSection = "technical_approach";
let loadedOpportunities = [];
let totalOpportunities = 0;
let customerTeams = [...fallbackTeams];
let selectedTenantSlug = localStorage.getItem("captureosTenantSlug") || "demo-growth";
let consultantWorkspace = null;
let decisionSavePending = false;
let proposalOutputMode = "preview";
let proposalJobState = { status: "idle", title: "No proposal draft running.", detail: "Start a draft after selecting a pursuit and recording a Go decision." };
const backgroundProposalJobs = new Map();

const els = {
  apiStatus: document.querySelector("#api-status"),
  securityStatus: document.querySelector("#security-status"),
  filterPanel: document.querySelector(".filter-panel"),
  teamSelect: document.querySelector("#team-select"),
  refresh: document.querySelector("#refresh"),
  trackGo: document.querySelector("#track-go"),
  trackNoGo: document.querySelector("#track-no-go"),
  trackClear: document.querySelector("#track-clear"),
  decisionStatus: document.querySelector("#decision-status"),
  decisionSummary: document.querySelector("#decision-summary"),
  proposalWriterOpen: document.querySelector("#proposal-writer-open"),
  proposalWriterOverlay: document.querySelector("#proposal-writer-overlay"),
  proposalWriterBackdrop: document.querySelector("#proposal-writer-backdrop"),
  proposalWriterClose: document.querySelector("#proposal-writer-close"),
  proposalWriterOpportunity: document.querySelector("#proposal-writer-opportunity"),
  proposalSectionSelect: document.querySelector("#proposal-section-select"),
  proposalSectionCards: document.querySelector("#proposal-section-cards"),
  proposalGenerate: document.querySelector("#proposal-generate"),
  proposalCopy: document.querySelector("#proposal-copy"),
  proposalLoading: document.querySelector("#proposal-loading"),
  proposalLoadingStatus: document.querySelector("#proposal-loading-status"),
  proposalOutput: document.querySelector("#proposal-output"),
  proposalPreview: document.querySelector("#proposal-preview"),
  proposalViewPreview: document.querySelector("#proposal-view-preview"),
  proposalViewEdit: document.querySelector("#proposal-view-edit"),
  proposalError: document.querySelector("#proposal-error"),
  proposalNotifications: document.querySelector("#proposal-notifications"),
  proposalJobStatus: document.querySelector("#proposal-job-status"),
  proposalLibrary: document.querySelector("#proposal-library"),
  proposalHistory: document.querySelector("#proposal-history"),
  exportBrief: document.querySelector("#export-brief"),
  proposalDownloadDocx: document.querySelector("#proposal-download-docx"),
  proposalDownloadPdf: document.querySelector("#proposal-download-pdf"),
  exportClientReport: document.querySelector("#export-client-report"),
  operationsDrawer: document.querySelector("#operations-drawer"),
  demoFlowStart: document.querySelector("#demo-flow-start"),
  positioningHeadline: document.querySelector("#positioning-headline"),
  positioningPromise: document.querySelector("#positioning-promise"),
  demoFlow: document.querySelector("#demo-flow"),
  clientIntake: document.querySelector("#client-intake"),
  intakeCompany: document.querySelector("#intake-company"),
  intakeEmail: document.querySelector("#intake-email"),
  intakeUei: document.querySelector("#intake-uei"),
  intakeCage: document.querySelector("#intake-cage"),
  intakeNaics: document.querySelector("#intake-naics"),
  intakeSetAsides: document.querySelector("#intake-set-asides"),
  portfolioClientCount: document.querySelector("#portfolio-client-count"),
  portfolioPrimeReady: document.querySelector("#portfolio-prime-ready"),
  portfolioPipeline: document.querySelector("#portfolio-pipeline"),
  portfolioReadiness: document.querySelector("#portfolio-readiness"),
  workspaceReadiness: document.querySelector("#workspace-readiness"),
  advisorWorkflow: document.querySelector("#advisor-workflow"),
  clientCards: document.querySelector("#client-cards"),
  readinessScore: document.querySelector("#readiness-score"),
  readinessLabel: document.querySelector("#readiness-label"),
  readinessGaps: document.querySelector("#readiness-gaps"),
  recommendedOpps: document.querySelector("#recommended-opps"),
  consultantDeliverables: document.querySelector("#consultant-deliverables"),
  clientPortal: document.querySelector("#client-portal"),
  reminderForm: document.querySelector("#reminder-form"),
  reminderTitle: document.querySelector("#reminder-title"),
  reminderDue: document.querySelector("#reminder-due"),
  recompeteSignals: document.querySelector("#recompete-signals"),
  whiteLabelForm: document.querySelector("#white-label-form"),
  brandName: document.querySelector("#brand-name"),
  brandColor: document.querySelector("#brand-color"),
  brandEmail: document.querySelector("#brand-email"),
  brandSave: document.querySelector("#brand-save"),
  brandSaveStatus: document.querySelector("#brand-save-status"),
  brandPreviewName: document.querySelector("#brand-preview-name"),
  brandPreviewEmail: document.querySelector("#brand-preview-email"),
  brandPreviewColor: document.querySelector("#brand-preview-color"),
  trustPosture: document.querySelector("#trust-posture"),
  monitoringAlerts: document.querySelector("#monitoring-alerts"),
  opportunities: document.querySelector("#opportunities"),
  opportunityCount: document.querySelector("#opportunity-count"),
  opportunityRange: document.querySelector("#opportunity-range"),
  loadMore: document.querySelector("#load-more"),
  analysisTitle: document.querySelector("#analysis-title"),
  analysisSubhead: document.querySelector("#analysis-subhead"),
  pwin: document.querySelector("#pwin"),
  marketPwin: document.querySelector("#market-pwin"),
  pwinDelta: document.querySelector("#pwin-delta"),
  profileFit: document.querySelector("#profile-fit"),
  recommendedAction: document.querySelector("#recommended-action"),
  recommendedRationale: document.querySelector("#recommended-rationale"),
  decisionDrivers: document.querySelector("#decision-drivers"),
  summaryMatters: document.querySelector("#summary-matters"),
  summaryPursue: document.querySelector("#summary-pursue"),
  summaryRisks: document.querySelector("#summary-risks"),
  summaryEvidence: document.querySelector("#summary-evidence"),
  nextActionTitle: document.querySelector("#next-action-title"),
  nextActionDetail: document.querySelector("#next-action-detail"),
  nextActionButton: document.querySelector("#next-action-button"),
  captureTasks: document.querySelector("#capture-tasks"),
  opportunityDeliverables: document.querySelector("#opportunity-deliverables"),
  confidence: document.querySelector("#confidence"),
  matchCount: document.querySelector("#match-count"),
  matchedObligation: document.querySelector("#matched-obligation"),
  customerName: document.querySelector("#customer-name"),
  customerVehicles: document.querySelector("#customer-vehicles"),
  customerClearance: document.querySelector("#customer-clearance"),
  fitFactors: document.querySelector("#fit-factors"),
  workflow: document.querySelector("#workflow"),
  freshness: document.querySelector("#freshness"),
  pastPerformance: document.querySelector("#past-performance"),
  billing: document.querySelector("#billing"),
  compliance: document.querySelector("#compliance"),
  primes: document.querySelector("#primes"),
  subs: document.querySelector("#subs"),
  rates: document.querySelector("#rates"),
  evidence: document.querySelector("#evidence"),
  notes: document.querySelector("#notes"),
};

els.teamSelect.addEventListener("change", () => selectClient(els.teamSelect.value));

async function selectClient(slug) {
  clientVersion++;
  backgroundProposalJobs.clear();
  selectedTenantSlug = slug;
  els.teamSelect.value = slug;
  if (!privateConfig) localStorage.setItem("captureosTenantSlug", slug);
  els.proposalNotifications.replaceChildren();
  els.reminderForm.reset();
  document.querySelector("#reminder-feedback").textContent = "";
  setProposalJobStatus();
  setBrandSaveStatus("", "");
  consultantWorkspace = null;
  renderConsultantWorkspace({});
  els.exportClientReport.disabled = true;
  els.whiteLabelForm.inert = true;
  await Promise.all([loadConsultantWorkspace(), loadOpportunities(), loadProposalLibrary(true)]);
}

function applyOpportunityFilters() {
  if (els.refresh.disabled) return;
  const search = valueOf("#search");
  const min = valueOf("#min-value");
  const max = valueOf("#max-value");
  const errors = [
    [search && (search.length < 2 || search.length > 180), "#search", "Enter 2 to 180 characters."],
    [splitCodes(valueOf("#naics")).some(code => !/^\d{2,6}$/.test(code)), "#naics", "Enter NAICS codes with 2 to 6 digits."],
    [splitCodes(valueOf("#psc")).some(code => !/^[A-Z0-9]{1,4}$/.test(code)), "#psc", "Enter PSC codes with up to 4 letters or digits."],
    ...["#min-value", "#max-value"].map(id => [valueOf(id) && !/^\d+(\.\d+)?$/.test(valueOf(id)), id, "Enter a positive dollar amount or zero."]),
    [min && max && Number(min) > Number(max), "#max-value", "Maximum value must be at least the minimum."],
  ];
  const invalid = errors.find(([failed]) => failed);
  if (invalid) {
    const input = document.querySelector(invalid[1]);
    input.setCustomValidity(invalid[2]);
    input.reportValidity();
    input.setCustomValidity("");
    return;
  }
  loadOpportunities();
}

function clearOpportunityFilters() {
  document.querySelectorAll("#search, #naics, #psc, #min-value, #max-value").forEach((input) => {
    input.value = "";
  });
  loadOpportunities({ append: false });
}

els.refresh.addEventListener("click", applyOpportunityFilters);
document.querySelectorAll("#search, #naics, #psc, #min-value, #max-value").forEach((input) => {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      applyOpportunityFilters();
    }
  });
});
els.loadMore.addEventListener("click", () => loadOpportunities({ append: true }));
els.opportunities.addEventListener("click", (event) => {
  if (event.target.closest("[data-clear-filters]")) clearOpportunityFilters();
  if (event.target.closest("[data-retry-pipeline]")) loadOpportunities();
});
els.trackGo.addEventListener("click", () => updateWorkflow("go"));
els.trackNoGo.addEventListener("click", () => updateWorkflow("no_go"));
els.trackClear.addEventListener("click", () => updateWorkflow("undecided"));
els.proposalWriterOpen.addEventListener("click", openProposalWriter);
els.proposalWriterBackdrop.addEventListener("click", closeProposalWriter);
els.proposalWriterClose.addEventListener("click", closeProposalWriter);
els.proposalSectionSelect.addEventListener("change", () => selectProposalSection(els.proposalSectionSelect.value));
els.proposalSectionCards.addEventListener("click", (event) => {
  const card = event.target.closest("[data-proposal-section]");
  if (card) selectProposalSection(card.dataset.proposalSection);
});
els.proposalGenerate.addEventListener("click", generateProposalDraft);
els.proposalViewPreview.addEventListener("click", () => setProposalOutputMode("preview"));
els.proposalViewEdit.addEventListener("click", () => setProposalOutputMode("edit"));
els.proposalCopy.addEventListener("click", copyProposalDraft);
els.proposalDownloadDocx.addEventListener("click", downloadProposalDocx);
els.proposalDownloadPdf.addEventListener("click", downloadProposalPdf);
els.proposalOutput.addEventListener("input", syncProposalDraftActions);
els.nextActionButton.addEventListener("click", handleNextAction);
els.proposalNotifications.addEventListener("click", handleProposalNotificationAction);
els.proposalLibrary.addEventListener("click", handleProposalHistoryAction);
els.proposalHistory.addEventListener("click", handleProposalHistoryAction);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !els.proposalWriterOverlay.hidden) {
    closeProposalWriter();
  }
});
els.exportBrief.addEventListener("click", exportBrief);
els.exportClientReport.addEventListener("click", exportClientReport);
els.demoFlowStart.addEventListener("click", () => {
  if (els.operationsDrawer) els.operationsDrawer.open = true;
  els.intakeCompany.focus();
});
els.clientIntake.addEventListener("submit", submitClientIntake);
els.reminderForm.addEventListener("submit", submitReminder);
els.whiteLabelForm.addEventListener("submit", submitWhiteLabel);
els.brandName.addEventListener("input", updateBrandPreviewFromInputs);
els.brandColor.addEventListener("input", updateBrandPreviewFromInputs);
els.brandEmail.addEventListener("input", updateBrandPreviewFromInputs);
document.querySelector('a[href="#operations-drawer"]')?.addEventListener("click", () => {
  if (els.operationsDrawer) els.operationsDrawer.open = true;
});
document.querySelector('a[href="#proposal-library"]').addEventListener("click", () => {
  els.operationsDrawer.open = true;
});
if (["#operations-drawer", "#proposal-library"].includes(window.location.hash)) els.operationsDrawer.open = true;

renderProposalSectionCards();
setProposalJobStatus(proposalJobState);
applyResponsiveWorkspaceDefaults();
initialize();

async function initialize() {
  els.teamSelect.disabled = true;
  els.refresh.disabled = true;
  els.operationsDrawer.inert = true;
  els.exportClientReport.disabled = true;
  els.loadMore.hidden = true;
  clearAnalysis("Loading opportunities...");
  try {
    if (privateConfig && !session) {
      els.teamSelect.replaceChildren();
      els.workspaceReadiness.textContent = "Checking protected workspace...";
      els.demoFlowStart.hidden = true;
      session = await privateSession(privateConfig, apiBaseUrl, els.workspaceReadiness);
      if (!session) {
        setApiStatus("Sign in required");
        clearAnalysis("Sign in to view your workspace");
        return;
      }
      const signOut = document.createElement("button");
      signOut.textContent = "End session";
      signOut.className = "secondary compact-button";
      signOut.onclick = () => location.reload();
      els.apiStatus.after(signOut);
      window.setTimeout(() => location.reload(), Math.min(2147483647, session.expires - Date.now()));
    }
    await loadCustomerTeams();
  } catch {
    setApiStatus("Unavailable");
    els.workspaceReadiness.innerHTML = '<span>Client profiles unavailable.</span><button type="button" class="secondary compact-button">Retry</button>';
    els.workspaceReadiness.querySelector("button").onclick = initialize;
    els.opportunities.innerHTML = '<div class="empty">Waiting for a client profile.</div>';
    clearAnalysis("Client profile unavailable");
    return;
  }
  els.teamSelect.disabled = false;
  els.refresh.disabled = false;
  els.operationsDrawer.inert = false;
  await selectClient(selectedTenantSlug);
}

async function loadCustomerTeams() {
  const data = await fetchJson(`${apiBaseUrl}/api/v1/customer-teams`);
  if (!data.items?.length) throw new Error("No client profiles available");
  customerTeams = privateConfig ? data.items : data.items.map(normalizeTeam);
  if (!customerTeams.some(team => team.tenant_slug === selectedTenantSlug)) {
    selectedTenantSlug = customerTeams[0].tenant_slug;
  }
  renderTeamSelect();
}

function renderTeamSelect() {
  els.teamSelect.innerHTML = customerTeams.map((team) => (
    `<option value="${escapeHtml(team.tenant_slug)}">${escapeHtml(team.tenant_name || team.company_name)}</option>`
  )).join("");
  els.teamSelect.value = selectedTenantSlug;
}

async function loadConsultantWorkspace() {
  const version = ++workspaceVersion;
  try {
    const workspace = await fetchJson(`${apiBaseUrl}/api/v1/consultant/workspace`);
    if (version !== workspaceVersion) return;
    if (workspace.active_client?.tenant_slug !== selectedTenantSlug) throw new Error("Wrong client");
    consultantWorkspace = workspace;
    renderConsultantWorkspace(workspace);
    els.exportClientReport.disabled = false;
    els.whiteLabelForm.inert = false;
  } catch {
    if (version !== workspaceVersion) return;
    els.workspaceReadiness.innerHTML = '<span>Client details unavailable.</span><button type="button" class="secondary compact-button">Retry</button>';
    els.workspaceReadiness.querySelector("button").onclick = loadConsultantWorkspace;
  }
}

async function loadOpportunities({ append = false } = {}) {
  const version = ++pipelineVersion;
  if (!append) {
    appliedFilters = buildOpportunityParams(0).toString();
    loadedOpportunities = [];
    totalOpportunities = 0;
    loadingPipeline = true;
    clearAnalysis("Loading opportunities...");
    els.opportunities.innerHTML = '<div class="empty" role="status">Finding opportunities...</div>';
    els.opportunityCount.textContent = "--";
    els.opportunityRange.textContent = "Loading pipeline...";
    els.loadMore.hidden = true;
  }
  const params = new URLSearchParams(appliedFilters);
  params.set("offset", String(loadedOpportunities.length));
  els.loadMore.disabled = true;
  let data;
  try {
    data = await fetchJson(`${apiBaseUrl}/api/v1/opportunities/active?${params}`);
    if (version !== pipelineVersion) return;
    setApiStatus("Connected");
  } catch {
    if (version !== pipelineVersion) return;
    setApiStatus("Unavailable");
    if (append) {
      els.loadMore.disabled = false;
      els.opportunityRange.textContent = "Couldn't load more. Try again.";
      return;
    }
    loadingPipeline = false;
    clearAnalysis("Pipeline unavailable");
    els.opportunityRange.textContent = "No results loaded";
    els.opportunities.innerHTML = '<div class="empty actionable-empty" role="alert">Could not load opportunities.<button class="secondary compact-button" data-retry-pipeline>Retry</button></div>';
    return;
  }
  loadingPipeline = false;
  const incoming = data.items || [];
  loadedOpportunities = append ? [...loadedOpportunities, ...incoming] : incoming;
  totalOpportunities = Number(data.pagination?.total ?? loadedOpportunities.length);
  renderOpportunities(loadedOpportunities, totalOpportunities);
  const first = append ? null : loadedOpportunities[0];
  if (first) {
    await loadAnalysis(first.opportunity_id || first.notice_id);
  } else if (!append) {
    clearAnalysis("No opportunity selected");
    els.analysisSubhead.textContent = "Adjust or clear the filters to review a pursuit.";
  } else {
    setActiveOpportunity(currentOpportunityId);
  }
}

function buildOpportunityParams(offset) {
  const params = new URLSearchParams({
    limit: String(opportunityPageSize()),
    offset: String(offset),
  });

  const search = valueOf("#search");
  const minValue = valueOf("#min-value");
  const maxValue = valueOf("#max-value");
  if (search) params.set("q", search);
  if (minValue) params.set("min_value", minValue);
  if (maxValue) params.set("max_value", maxValue);
  splitCodes(valueOf("#naics")).forEach((code) => params.append("naics_codes", code));
  splitCodes(valueOf("#psc")).forEach((code) => params.append("psc_codes", code));
  return params;
}

function clearAnalysis(message) {
  analysisVersion++;
  currentOpportunityId = null;
  currentAnalysis = null;
  decisionSavePending = false;
  closeProposalWriter();
  setProposalGenerating(false);
  setProposalDraft("");
  if (proposalJobState.status === "ready") setProposalJobStatus();
  setProposalError("");
  renderAnalysis({});
  els.analysisTitle.textContent = message;
  els.analysisSubhead.textContent = "";
  els.exportBrief.disabled = true;
  els.proposalHistory.replaceChildren();
  document.querySelector("#capture-panel").classList.add("is-empty");
  document.querySelector("#retry-analysis").hidden = true;
}

async function loadAnalysis(opportunityId, options = {}) {
  clearAnalysis(findLoadedOpportunity(opportunityId)?.title || "Loading opportunity...");
  const version = analysisVersion;
  els.analysisSubhead.textContent = "Checking evidence and saved decisions...";
  setActiveOpportunity(opportunityId);
  if (options.focusAnalysis) focusAnalysisPanel();
  const retry = document.querySelector("#retry-analysis");
  retry.onclick = () => loadAnalysis(opportunityId);
  const url = `${apiBaseUrl}/api/v1/capture-analysis/${encodeURIComponent(opportunityId)}`;
  let data;
  try {
    data = await fetchJson(url).catch(error => {
      if (version !== analysisVersion || ![502, 503, 504].includes(error.status)) throw error;
      return fetchJson(url);
    });
    if (version !== analysisVersion) return;
    if (![data.opportunity?.opportunity_id, data.opportunity?.notice_id].includes(opportunityId)) throw new Error("Wrong opportunity");
  } catch {
    if (version !== analysisVersion) return;
    setApiStatus("Limited");
    els.analysisSubhead.textContent = "Analysis unavailable. Retry to check evidence and saved decisions.";
    retry.hidden = false;
    return;
  }
  currentOpportunityId = opportunityId;
  currentAnalysis = data;
  document.querySelector("#capture-panel").classList.remove("is-empty");
  els.exportBrief.disabled = false;
  renderAnalysis(data);
  const limited = data.metadata?.analysis_mode === "structural_only_timeout";
  if (limited) {
    els.analysisSubhead.textContent += " · Historical search timed out. Estimate uses notice and profile only.";
    retry.hidden = false;
  }
  setApiStatus(limited ? "Limited" : "Connected");
  loadOpportunityProposalHistory(opportunityId);
}

function findLoadedOpportunity(opportunityId) {
  return loadedOpportunities.find((item) => (
    item.opportunity_id === opportunityId
    || item.notice_id === opportunityId
  ));
}

async function updateWorkflow(goNoGo) {
  if (!currentOpportunityId) return;
  const isGo = goNoGo === "go";
  const isNoGo = goNoGo === "no_go";
  const baseline = currentAnalysis?.competitive_baseline;
  const payload = {
    go_no_go: goNoGo,
    displayed_pwin: isGo && baseline?.p_win_display_mode === "p_win_range" ? baseline.estimated_p_win : undefined,
    status: isGo ? "qualifying" : isNoGo ? "no_bid" : "tracking",
    priority: isGo ? "high" : isNoGo ? "low" : "medium",
    stage: isGo ? "Gate 2: Teaming" : isNoGo ? "Closed: No-bid" : "Qualification",
    decision_rationale: isGo
      ? "Advisor marked this opportunity as Go."
      : isNoGo
        ? "Advisor marked this opportunity as No-go."
        : "Advisor cleared the Go/No-go decision.",
  };
  const version = analysisVersion;
  if (decisionSavePending) return;
  setDecisionSavePending(true);
  els.decisionSummary.textContent = "Saving decision...";
  try {
    const result = await fetchJson(`${apiBaseUrl}/api/v1/opportunities/${encodeURIComponent(currentOpportunityId)}/track`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (version !== analysisVersion) return;
    if (result.workflow?.go_no_go !== goNoGo) throw new Error("Unconfirmed decision");
    applyWorkflowState(result.workflow);
    setDecisionSavePending(false);
  } catch {
    if (version !== analysisVersion) return;
    setDecisionSavePending(false);
    els.decisionSummary.className = "decision-summary is-no-go";
    els.decisionSummary.textContent = "Save not confirmed. Check the decision and retry.";
  }
}

async function exportBrief() {
  if (!currentOpportunityId) return;
  const filename = `${safeFilename(`capture-brief-${currentOpportunityId}`)}.pdf`;
  const analysis = currentAnalysis;
  const fallback = () => downloadBlob(createPdfBlob(renderLocalBrief(analysis)), filename);
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/capture-analysis/${encodeURIComponent(currentOpportunityId)}/brief.md`, {
      headers: requestHeaders({ accept: "text/markdown" }),
      signal: AbortSignal.timeout(32000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    downloadBlob(createPdfBlob(await response.text()), filename);
  } catch (error) {
    fallback();
  }
}

async function exportClientReport() {
  const workspace = consultantWorkspace;
  if (!workspace) return;
  const filename = `${safeFilename(`pursuitdesk-client-report-${selectedTenantSlug}`)}.pdf`;
  const fallback = () => downloadBlob(createPdfBlob(renderLocalClientReport(workspace)), filename);
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/consultant/client-report.md`, {
      headers: requestHeaders({ accept: "text/markdown" }),
      signal: AbortSignal.timeout(32000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    downloadBlob(createPdfBlob(await response.text()), filename);
  } catch (error) {
    fallback();
  }
}

function renderProposalSectionCards() {
  els.proposalSectionCards.innerHTML = proposalSections.map((section) => `
    <button class="proposal-section-card" type="button" data-proposal-section="${escapeHtml(section.key)}">
      <strong>${escapeHtml(section.label)}</strong>
      <span>${escapeHtml(section.description)}</span>
    </button>
  `).join("");
  selectProposalSection(selectedProposalSection);
}

function selectProposalSection(sectionKey) {
  if (!proposalSections.some((section) => section.key === sectionKey)) return;
  selectedProposalSection = sectionKey;
  els.proposalSectionSelect.value = sectionKey;
  els.proposalSectionCards.querySelectorAll("[data-proposal-section]").forEach((card) => {
    card.classList.toggle("active", card.dataset.proposalSection === sectionKey);
  });
}

function openProposalWriter() {
  if (!currentOpportunityId) return;
  syncProposalWriterContext();
  els.proposalWriterOverlay.hidden = false;
  document.querySelector("main").inert = true;
  document.querySelector(".topbar").inert = true;
  document.body.classList.add("proposal-drawer-open");
  const review = Boolean(els.proposalOutput.value);
  const body = document.querySelector(".proposal-drawer-body");
  if (review) {
    document.querySelector(".proposal-output-panel").scrollIntoView({ block: "start" });
  } else {
    body.scrollTop = 0;
  }
  (review ? els.proposalViewPreview : els.proposalSectionSelect).focus({ preventScroll: true });
}

function closeProposalWriter() {
  if (els.proposalWriterOverlay.hidden) return;
  els.proposalWriterOverlay.hidden = true;
  document.querySelector("main").inert = false;
  document.querySelector(".topbar").inert = false;
  document.body.classList.remove("proposal-drawer-open");
  els.proposalWriterOpen.focus({ preventScroll: true });
}

function syncProposalWriterContext() {
  const opportunity = currentAnalysis?.opportunity || findLoadedOpportunity(currentOpportunityId) || {};
  els.proposalWriterOpportunity.textContent = opportunity.title
    ? `${opportunity.title} · ${opportunity.funding_agency_name || "Agency pending"}`
    : "Select an opportunity to draft against.";
}

async function generateProposalDraft() {
  if (!currentOpportunityId) return;

  const client = clientVersion;
  const version = analysisVersion;
  const payload = buildProposalWriterPayload();
  setProposalGenerating(true, "Submitting proposal drafting job...");
  setProposalError("");

  try {
    const response = await fetchJson(`${apiBaseUrl}/api/v1/proposal-writer`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (client !== clientVersion) return;
    if (version !== analysisVersion) {
      if (response.job_id) trackBackgroundProposalJob(response.job_id, payload);
      return;
    }
    if (response.job_id) {
      setProposalGenerating(false);
      closeProposalWriter();
      setProposalJobStatus({
        status: "queued",
        title: "Proposal draft queued",
        detail: "You can keep working. PursuitDesk will notify you when the draft is ready.",
      });
      showProposalNotification({
        type: "info",
        title: "Proposal draft started",
        message: "Keep working in PursuitDesk. A notification will appear here when the draft is ready.",
        jobId: response.job_id,
        action: "proposals",
        actionLabel: "View history",
      });
      trackBackgroundProposalJob(response.job_id, payload);
      refreshProposalHistories().catch(() => {});
      return;
    } else {
      if (!response.draft) throw new Error("Missing draft");
      setProposalDraft(response.draft);
      if (response.generation_mode?.includes("template")) setProposalError("Template draft. Verify every claim before export.");
      setProposalJobStatus({
        status: "ready",
        title: "Proposal draft ready",
        detail: "Review the generated draft before exporting it for the client.",
      });
      setProposalGenerating(false);
      await refreshProposalHistories();
    }
  } catch (error) {
    if (version !== analysisVersion) return;
    setProposalDraft(renderLocalProposalDraft(payload));
    setProposalError("Only a local template is available. It is not saved in proposal history.");
    setProposalJobStatus({
      status: "ready",
      title: "Local structured draft ready",
      detail: "Live generation did not complete. Validate this fallback draft carefully before client delivery.",
    });
    setProposalGenerating(false);
  }
}

async function refreshProposalHistories() {
  await Promise.all([
    loadProposalLibrary(),
    currentOpportunityId ? loadOpportunityProposalHistory(currentOpportunityId) : Promise.resolve(),
  ]);
}

async function pollProposalWriterJob(jobId, { updateDrawer = true, onStatus = null } = {}) {
  const version = clientVersion;
  const startedAt = Date.now();
  const timeoutMs = 330000;
  let lastStatus = "queued";

  while (Date.now() - startedAt < timeoutMs) {
    await wait(lastStatus === "queued" ? 1200 : 2500);
    if (version !== clientVersion) throw new Error("Client changed");
    const job = await fetchJson(`${apiBaseUrl}/api/v1/proposal-writer/jobs/${encodeURIComponent(jobId)}`);
    if (version !== clientVersion) throw new Error("Client changed");
    lastStatus = job.status || lastStatus;
    if (onStatus) onStatus(lastStatus, job);
    if (lastStatus === "succeeded") {
      return job;
    }
    if (lastStatus === "failed") {
      throw new Error(job.error || "Proposal Writer job failed");
    }
    if (updateDrawer) {
      setProposalGenerating(true, lastStatus === "running"
        ? "Drafting and quality-checking the proposal..."
        : "Queued for compliant proposal drafting...");
    }
  }
  throw new Error("Proposal Writer job timed out");
}

function trackBackgroundProposalJob(jobId, payload) {
  if (!jobId || backgroundProposalJobs.has(jobId)) return;
  const version = clientVersion;
  backgroundProposalJobs.set(jobId, { payload, startedAt: Date.now() });
  pollProposalWriterJob(jobId, {
    updateDrawer: false,
    onStatus: (status) => {
      setProposalJobStatus({
        status,
        title: status === "running" ? "Proposal draft in progress" : "Proposal draft queued",
        detail: status === "running"
          ? "Bedrock is drafting and quality-checking the selected section."
          : "The job is waiting to start. You can continue reviewing other pursuits.",
      });
    },
  })
    .then((job) => {
      if (version !== clientVersion) return;
      backgroundProposalJobs.delete(jobId);
      refreshProposalHistories();
      setProposalJobStatus({
        status: "ready",
        title: job.generation_mode?.includes("template") ? "Template ready for review" : "Proposal draft ready",
        detail: job.opportunity_title || payload.opportunity_title || "Open the draft from proposal history to review and export.",
      });
      showProposalNotification({
        type: "success",
        title: job.generation_mode?.includes("template") ? "Template ready for review" : "Proposal draft ready",
        message: job.opportunity_title || payload.opportunity_title || "Your draft is ready to review and export.",
        jobId,
        action: "open",
        actionLabel: "Open draft",
      });
    })
    .catch((error) => {
      if (version !== clientVersion) return;
      backgroundProposalJobs.delete(jobId);
      refreshProposalHistories();
      setProposalJobStatus({
        status: "failed",
        title: "Proposal draft needs attention",
        detail: error.message || "The drafting job did not complete. Try again or use the local structured fallback.",
      });
      showProposalNotification({
        type: "error",
        title: "Proposal draft needs attention",
        message: error.message || "The drafting job did not complete. Check proposal history or try again.",
        jobId,
        action: "proposals",
        actionLabel: "View history",
      });
    });
}

async function loadProposalLibrary(resume = false) {
  const version = clientVersion;
  renderProposalJobs(els.proposalLibrary, [], { loading: true, emptyMessage: "Loading proposal library..." });
  try {
    const data = await fetchProposalJobs({ limit: 10 });
    if (version !== clientVersion) return;
    if (resume) {
      for (const job of data.items || []) {
        if (["queued", "running"].includes(job.status)) trackBackgroundProposalJob(job.job_id, job);
      }
    }
    renderProposalJobs(els.proposalLibrary, data.items || [], {
      emptyMessage: "Completed proposal drafts for this client will appear here.",
      showOpportunity: true,
    });
  } catch (error) {
    if (version !== clientVersion) return;
    renderProposalJobs(els.proposalLibrary, [], {
      emptyMessage: "Proposal library is unavailable right now.",
    });
  }
}

async function loadOpportunityProposalHistory(opportunityId) {
  const version = analysisVersion;
  if (!opportunityId) {
    renderProposalJobs(els.proposalHistory, [], { emptyMessage: "Select an opportunity to see proposal history." });
    return;
  }
  renderProposalJobs(els.proposalHistory, [], { loading: true, emptyMessage: "Loading proposal history..." });
  try {
    const data = await fetchProposalJobs({ opportunityId, limit: 8 });
    if (version !== analysisVersion) return;
    renderProposalJobs(els.proposalHistory, data.items || [], {
      emptyMessage: "No proposal drafts have been generated for this opportunity yet.",
    });
  } catch (error) {
    if (version !== analysisVersion) return;
    renderProposalJobs(els.proposalHistory, [], {
      emptyMessage: "Proposal history is unavailable right now.",
    });
  }
}

async function fetchProposalJobs({ opportunityId = "", limit = 10 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (opportunityId) params.set("opportunity_id", opportunityId);
  return fetchJson(`${apiBaseUrl}/api/v1/proposal-writer/jobs?${params.toString()}`);
}

async function fetchProposalJob(jobId) {
  return fetchJson(`${apiBaseUrl}/api/v1/proposal-writer/jobs/${encodeURIComponent(jobId)}`);
}

function renderProposalJobs(element, jobs, options = {}) {
  if (!element) return;
  const message = options.emptyMessage || "No proposal drafts available.";
  if (options.loading) {
    element.innerHTML = `<div class="empty">${escapeHtml(message)}</div>`;
    return;
  }
  element.innerHTML = jobs.length
    ? jobs.map((job) => {
        const ready = job.status === "succeeded" && job.has_draft;
        const section = job.target_section || "Proposal draft";
        const opportunityTitle = job.opportunity_title || job.opportunity_id || "Opportunity pending";
        return `
          <article class="proposal-job">
            <div class="proposal-job-main">
              <div class="proposal-job-header">
                <strong>${escapeHtml(section)}</strong>
                <span class="badge ${escapeHtml(proposalJobStatusClass(job.status))}">${escapeHtml(titleCase(job.status || "queued"))}</span>
              </div>
              <div class="proposal-job-meta">
                ${options.showOpportunity ? `<span>${escapeHtml(opportunityTitle)}</span>` : ""}
                <span>${escapeHtml(formatProposalJobDate(job))}</span>
                <span>${escapeHtml(formatGenerationMode(job.generation_mode))}</span>
              </div>
              ${job.error ? `<div class="row-note">${escapeHtml(job.error)}</div>` : ""}
            </div>
            <div class="proposal-job-actions">
              <button class="secondary compact-button" type="button" data-proposal-action="open" data-job-id="${escapeHtml(job.job_id)}" ${ready ? "" : "disabled"}>Open</button>
              <button class="secondary compact-button" type="button" data-proposal-action="pdf" data-job-id="${escapeHtml(job.job_id)}" ${ready ? "" : "disabled"}>PDF</button>
              <button class="secondary compact-button" type="button" data-proposal-action="docx" data-job-id="${escapeHtml(job.job_id)}" ${ready ? "" : "disabled"}>DOCX</button>
            </div>
          </article>
        `;
      }).join("")
    : `<div class="empty">${escapeHtml(message)}</div>`;
}

function setProposalJobStatus(state = {}) {
  proposalJobState = {
    status: state.status || "idle",
    title: state.title || "No proposal draft running.",
    detail: state.detail || "Start a draft after selecting a pursuit and recording a Go decision.",
  };
  if (els.proposalJobStatus) {
    els.proposalJobStatus.className = `proposal-job-status is-${escapeHtml(proposalJobStatusClass(proposalJobState.status))}`;
    els.proposalJobStatus.innerHTML = `
      <strong>${escapeHtml(proposalJobState.title)}</strong>
      <span>${escapeHtml(proposalJobState.detail)}</span>
    `;
  }
  renderAdvisorWorkflow();
}

async function handleProposalHistoryAction(event) {
  const version = analysisVersion;
  const button = event.target.closest("[data-proposal-action]");
  if (!button) return;
  const jobId = button.dataset.jobId;
  const action = button.dataset.proposalAction;
  if (!jobId || !action) return;

  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "Loading...";
  try {
    const job = await fetchProposalJob(jobId);
    if (version !== analysisVersion) return;
    if (!job.draft) throw new Error("Proposal draft is not available.");
    if (action === "pdf") {
      downloadBlob(createPdfBlob(normalizeProposalMarkdown(job.draft)), `${proposalJobFilename(job)}.pdf`);
      return;
    }
    if (action === "docx") {
      downloadBlob(createDocxBlob(normalizeProposalMarkdown(job.draft)), `${proposalJobFilename(job)}.docx`);
      return;
    }
    await openProposalJob(job);
  } catch (error) {
    if (version !== analysisVersion) return;
    showProposalNotification({ type: "error", title: "Draft unavailable", message: "Try opening the draft again." });
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function showProposalNotification({ type = "info", title, message, jobId = "", action = "", actionLabel = "" }) {
  if (!els.proposalNotifications) return;
  els.proposalNotifications.innerHTML = `
    <section class="proposal-notification ${escapeHtml(type)}" role="status">
      <div>
        <strong>${escapeHtml(title || "Proposal update")}</strong>
        <p>${escapeHtml(message || "")}</p>
      </div>
      <div class="proposal-notification-actions">
        ${action ? `<button class="secondary compact-button" type="button" data-proposal-notification-action="${escapeHtml(action)}" data-job-id="${escapeHtml(jobId)}">${escapeHtml(actionLabel || "Open")}</button>` : ""}
        <button class="icon-button" type="button" aria-label="Dismiss notification" data-proposal-notification-action="dismiss">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>
    </section>
  `;
}

async function handleProposalNotificationAction(event) {
  const version = clientVersion;
  const button = event.target.closest("[data-proposal-notification-action]");
  if (!button) return;
  const action = button.dataset.proposalNotificationAction;
  if (action === "dismiss") {
    els.proposalNotifications.innerHTML = "";
    return;
  }
  if (action === "proposals") {
    els.operationsDrawer.open = true;
    window.location.hash = "#proposal-library";
    els.proposalNotifications.innerHTML = "";
    return;
  }
  if (action === "open" && button.dataset.jobId) {
    button.disabled = true;
    button.textContent = "Opening...";
    try {
      const job = await fetchProposalJob(button.dataset.jobId);
      if (version !== clientVersion) return;
      if (!job.draft) throw new Error("Proposal draft is not available.");
      await openProposalJob(job);
      els.proposalNotifications.innerHTML = "";
    } catch (error) {
      if (version !== clientVersion) return;
      button.disabled = false;
      button.textContent = "Open draft";
      showProposalNotification({
        type: "error",
        title: "Draft is not available yet",
        message: "The job is still finishing or could not be loaded. Check proposal history in a moment.",
        jobId: button.dataset.jobId,
        action: "proposals",
        actionLabel: "View history",
      });
    }
  }
}

async function openProposalJob(job) {
  if (job.opportunity_id && job.opportunity_id !== currentOpportunityId) {
    const version = clientVersion;
    await loadAnalysis(job.opportunity_id);
    if (version !== clientVersion) return;
    if (currentOpportunityId !== job.opportunity_id) throw new Error("Could not open the associated opportunity.");
  }
  const sectionKey = sectionKeyFromLabel(job.target_section);
  if (sectionKey) selectProposalSection(sectionKey);
  syncProposalWriterContext();
  setProposalDraft(job.draft || "");
  setProposalError(job.generation_mode?.includes("template") ? "Template draft. Verify every claim before export." : "");
  openProposalWriter();
}

function proposalJobFilename(job) {
  const section = sectionKeyFromLabel(job.target_section).replace(/_/g, "-");
  return safeFilename(`proposal-${section}-${job.opportunity_id || job.job_id || "draft"}`);
}

function sectionKeyFromLabel(label) {
  const normalized = String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const section = proposalSections.find((item) => item.key === normalized || item.label.toLowerCase() === String(label || "").toLowerCase());
  return section?.key || normalized || "proposal";
}

function formatProposalJobDate(job) {
  const value = job.completed_at || job.updated_at || job.created_at;
  return value ? `Generated ${formatDate(value)}` : "Date pending";
}

function formatGenerationMode(mode) {
  if (mode?.includes("template")) return "Template draft";
  if (!mode) return "Draft";
  if (String(mode).includes("haiku")) return "Haiku draft";
  if (String(mode).includes("sonnet")) return "Sonnet draft";
  if (String(mode).includes("nova")) return "Nova draft";
  return "Draft";
}

function isQualityCheckedDraft(mode) {
  return String(mode || "").includes("quality_checked") || String(mode || "").includes("quality_escalated");
}

function proposalJobStatusClass(status) {
  if (status === "succeeded" || status === "ready") return "ready";
  if (status === "failed") return "failed";
  return "info";
}

function buildProposalWriterPayload() {
  const analysis = currentAnalysis;
  const opportunity = analysis.opportunity || findLoadedOpportunity(currentOpportunityId) || {};
  const team = selectedTeam();
  const targetSection = proposalSections.find((section) => section.key === selectedProposalSection) || proposalSections[0];

  return {
    opportunity_id: currentOpportunityId,
    opportunity_title: opportunity.title || "Selected opportunity",
    target_section: targetSection.label,
    rfp_requirements: {
      opportunity,
      section_l: analysis.document_requirements?.section_l || "Section L extraction pending; validate solicitation instructions before client delivery.",
      section_m: analysis.document_requirements?.section_m || "Section M extraction pending; validate evaluation factors before client delivery.",
      sow_text: analysis.document_requirements?.sow_text || opportunity.sow_text || "",
      attachments: analysis.document_requirements?.attachments || analysis.document_requirements?.source_documents || opportunity.resource_links || [],
      recommended_action: analysis.recommended_action || {},
      capture_tasks: analysis.capture_tasks || [],
      deliverables: analysis.deliverables || [],
      evidence: (analysis.evidence?.items || []).slice(0, 12),
      data_freshness: analysis.data_freshness || [],
    },
    company_past_performance: {
      customer_profile: analysis.customer_profile || team,
      past_performance: analysis.past_performance || [],
      fit_factors: analysis.customer_score?.factors || [],
    },
  };
}

function setProposalGenerating(isGenerating, statusText = "Architecting Compliant Narrative...") {
  els.proposalGenerate.disabled = isGenerating;
  els.proposalSectionSelect.disabled = isGenerating;
  els.proposalSectionCards.querySelectorAll("[data-proposal-section]").forEach((card) => {
    card.disabled = isGenerating;
  });
  els.proposalCopy.disabled = isGenerating || !els.proposalOutput.value.trim();
  els.proposalDownloadDocx.disabled = isGenerating || !els.proposalOutput.value.trim();
  els.proposalDownloadPdf.disabled = isGenerating || !els.proposalOutput.value.trim();
  els.proposalLoading.hidden = !isGenerating;
  els.proposalLoadingStatus.textContent = statusText;
  els.proposalGenerate.innerHTML = isGenerating
    ? `<span class="proposal-spinner" aria-hidden="true"></span>Generating...`
    : `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z" /></svg>Generate Draft`;
  syncProposalDraftActions();
}

function setProposalDraft(text) {
  els.proposalOutput.value = text || "";
  proposalOutputMode = text ? "preview" : "edit";
  syncProposalDraftActions();
}

function setProposalOutputMode(mode) {
  proposalOutputMode = mode === "edit" ? "edit" : "preview";
  syncProposalDraftActions();
}

function syncProposalDraftActions() {
  const hasDraft = Boolean(els.proposalOutput.value.trim());
  const isGenerating = !els.proposalLoading.hidden;
  renderProposalPreview(els.proposalOutput.value);
  els.proposalCopy.disabled = isGenerating || !hasDraft;
  els.proposalDownloadDocx.disabled = isGenerating || !hasDraft;
  els.proposalDownloadPdf.disabled = isGenerating || !hasDraft;
  els.proposalViewPreview.disabled = isGenerating || !hasDraft;
  els.proposalViewEdit.disabled = isGenerating;
  els.proposalViewPreview.classList.toggle("is-active", proposalOutputMode === "preview");
  els.proposalViewEdit.classList.toggle("is-active", proposalOutputMode === "edit");
  els.proposalPreview.hidden = isGenerating || proposalOutputMode !== "preview";
  els.proposalOutput.hidden = isGenerating || proposalOutputMode !== "edit";
}

function renderProposalPreview(markdown) {
  const blocks = proposalMarkdownBlocks(markdown).filter((block) => block.type !== "blank");
  if (!blocks.length) {
    els.proposalPreview.innerHTML = `<div class="proposal-preview-empty">Generate a draft to review polished output here.</div>`;
    return;
  }
  const html = [];
  let listOpen = false;
  const closeList = () => {
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
  };
  blocks.forEach((block) => {
    if (block.type === "bullet") {
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push(`<li>${escapeHtml(block.text)}</li>`);
      return;
    }
    closeList();
    if (block.type === "heading") {
      const level = Math.min(Math.max(Number(block.level) || 2, 1), 3);
      html.push(`<h${level}>${escapeHtml(block.text)}</h${level}>`);
      return;
    }
    html.push(`<p>${escapeHtml(block.text)}</p>`);
  });
  closeList();
  els.proposalPreview.innerHTML = html.join("");
}

function setProposalError(message) {
  els.proposalError.textContent = message;
  els.proposalError.hidden = !message;
}

async function copyProposalDraft() {
  if (!els.proposalOutput.value.trim()) return;
  await navigator.clipboard.writeText(normalizeProposalMarkdown(els.proposalOutput.value));
  els.proposalCopy.textContent = "Copied";
  window.setTimeout(() => {
    els.proposalCopy.textContent = "Copy";
  }, 1600);
}

function downloadProposalDocx() {
  if (!els.proposalOutput.value.trim()) return;
  downloadBlob(
    createDocxBlob(normalizeProposalMarkdown(els.proposalOutput.value)),
    `${proposalExportFilename()}.docx`
  );
}

function downloadProposalPdf() {
  if (!els.proposalOutput.value.trim()) return;
  downloadBlob(
    createPdfBlob(normalizeProposalMarkdown(els.proposalOutput.value)),
    `${proposalExportFilename()}.pdf`
  );
}

function proposalExportFilename() {
  const section = selectedProposalSection.replace(/_/g, "-");
  return safeFilename(`proposal-${section}-${currentOpportunityId || "draft"}`);
}

function renderLocalProposalDraft(payload) {
  const opportunity = payload.rfp_requirements.opportunity || {};
  const profile = payload.company_past_performance.customer_profile || {};
  const evidence = payload.rfp_requirements.evidence || [];
  const pastPerformance = payload.company_past_performance.past_performance || [];
  const documentLines = localProposalDocumentContextLines(payload.rfp_requirements);
  const citationLines = localProposalCitationMapLines(payload.rfp_requirements, evidence, pastPerformance);
  return [
    `# ${payload.target_section}: ${payload.opportunity_title}`,
    "",
    "## Decision Support Notice",
    "Decision support only. Validate solicitation instructions, evaluation factors, pricing, representations, and compliance requirements before client delivery.",
    "",
    "## Source Context And Citations",
    `- Notice: ${opportunity.notice_id || payload.opportunity_id}`,
    `- Agency: ${opportunity.funding_agency_name || "--"}`,
    `- NAICS/PSC: ${opportunity.naics_code || "--"} / ${opportunity.psc_code || "--"}`,
    `- Source: ${opportunity.ui_link || "Source link pending"}`,
    `- Citation format: [Source: SAM.gov ${opportunity.notice_id || payload.opportunity_id}] and [Source: client past performance contract number]`,
    ...citationLines,
    "",
    "## Active Document Context",
    ...documentLines,
    "",
    `## Draft ${payload.target_section}`,
    proposalSectionNarrative(payload.target_section, profile, evidence, pastPerformance),
    "",
    "## Evidence To Weave In",
    ...(evidence.length ? evidence.slice(0, 6).map(localProposalEvidenceLine) : ["- Source-backed evidence pending; validate solicitation documents before finalizing."]),
    "",
    "## Past Performance Anchors",
    ...(pastPerformance.length ? pastPerformance.slice(0, 4).map(localProposalPastPerformanceLine) : ["- Import client past performance before sending a client-ready proposal section."]),
    "",
    "## Compliance Checks Before Use",
    "- Confirm Section L instructions and page/format limits.",
    "- Confirm Section M evaluation factors and relative importance.",
    "- Confirm all claims are supported by client evidence, source records, and citation notes.",
    "- Confirm pricing, eligibility, and representations outside this drafting assistant.",
    "",
  ].join("\n");
}

function localProposalDocumentContextLines(requirements) {
  const opportunity = requirements.opportunity || {};
  const sow = compactProposalText(requirements.sow_text || opportunity.sow_text || opportunity.description || "", 900);
  const attachments = localProposalAttachments(requirements).slice(0, 6);
  return [
    `- Section L: ${requirements.section_l || "Extraction pending; validate instructions before client delivery."}`,
    `- Section M: ${requirements.section_m || "Extraction pending; validate evaluation factors before client delivery."}`,
    `- SOW/PWS excerpt: ${sow || "SOW/PWS source text pending; validate attachments before client delivery."}`,
    attachments.length
      ? `- Attachments/source documents: ${attachments.map((item) => `${item.title}${item.url ? ` (${item.url})` : ""}`).join("; ")}`
      : "- Attachments/source documents: Pending extraction from SAM.gov resource links.",
  ];
}

function localProposalCitationMapLines(requirements, evidence, pastPerformance) {
  const opportunity = requirements.opportunity || {};
  const notice = opportunity.notice_id || requirements.opportunity_id || "notice pending";
  const lines = [`- [Source: SAM.gov ${notice}] Primary opportunity notice, agency, NAICS/PSC, deadline, and source links.`];
  localProposalAttachments(requirements).slice(0, 4).forEach((item) => {
    lines.push(`- [Source: source document] ${item.title}${item.url ? ` (${item.url})` : ""}.`);
  });
  evidence.slice(0, 4).forEach((item) => lines.push(localProposalEvidenceLine(item)));
  pastPerformance.slice(0, 3).forEach((item) => lines.push(localProposalPastPerformanceLine(item)));
  return lines;
}

function localProposalAttachments(requirements) {
  const opportunity = requirements.opportunity || {};
  const values = [
    ...(Array.isArray(requirements.attachments) ? requirements.attachments : []),
    ...(Array.isArray(requirements.source_documents) ? requirements.source_documents : []),
    ...(Array.isArray(opportunity.resource_links) ? opportunity.resource_links : []),
  ];
  const seen = new Set();
  return values.map(localProposalAttachmentItem).filter((item) => {
    if (!item.title) return false;
    const key = item.url || item.title;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function localProposalAttachmentItem(value) {
  if (typeof value === "string") {
    return value.startsWith("http") ? { title: "SAM.gov source document", url: value } : { title: compactProposalText(value, 180) };
  }
  if (!value || typeof value !== "object") return {};
  return {
    title: compactProposalText(value.title || value.name || value.fileName || value.filename || value.type || "Source document", 180),
    url: value.url || value.href || value.link || value.download_url || "",
  };
}

function compactProposalText(value, maxLength) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function localProposalEvidenceLine(item) {
  const record = item.source_record_id ? ` ${item.source_record_id}` : "";
  const url = item.source_url ? ` (${item.source_url})` : "";
  return `- [Source: ${item.source_system || "Source"}${record}] ${item.source_title || item.explanation || "Evidence record"}${url}`;
}

function localProposalPastPerformanceLine(item) {
  const source = item.contract_number || item.past_performance_id || "record pending";
  const title = item.title || item.contract_number || "Past performance record";
  return `- [Source: client past performance ${source}] ${title}: ${item.agency_name || "Agency pending"} / ${item.naics_code || "--"}/${item.psc_code || "--"} / role ${item.role || "role pending"} / ${money(item.obligated_amount)}`;
}

function proposalSectionNarrative(targetSection, profile, evidence, pastPerformance) {
  const companyName = profile.company_name || profile.tenant_name || "the client";
  const proofPoint = pastPerformance[0]?.title || "relevant federal delivery history";
  const sourceSignal = evidence[0]?.explanation || "the current solicitation and source-backed capture evidence";
  const narratives = {
    "Technical Approach": `${companyName} will deliver a disciplined technical approach that maps each work requirement to accountable execution steps, measurable deliverables, and documented acceptance criteria. The team will validate requirements at kickoff, maintain a traceable compliance matrix, and use recurring reviews to keep performance aligned with ${sourceSignal}. This approach should be refined against the final SOW/PWS and every solicitation amendment before submission.`,
    "Management Plan": `${companyName} will manage performance through a named program lead, clear escalation paths, recurring status reviews, and risk tracking tied to schedule, quality, staffing, and customer acceptance. The management approach should reference ${proofPoint} where it supports staffing, transition, communication, or delivery credibility for this opportunity.`,
    "Past Performance": `${companyName} should present past performance that is recent, relevant, and outcome-oriented. Lead with ${proofPoint}, then connect scope, agency environment, contract role, value, and measurable results to the evaluation factors. Avoid unsupported claims and identify any relevance gaps the evaluator may question.`,
    "Quality Assurance": `${companyName} will use a quality assurance process built around requirement traceability, peer review, inspection checkpoints, corrective action tracking, and customer-visible reporting. The final response should tie each QA control to the solicitation's acceptance criteria and the operational risks surfaced by the capture analysis.`,
  };
  return narratives[targetSection] || narratives["Technical Approach"];
}

async function submitClientIntake(event) {
  event.preventDefault();
  const payload = {
    company_name: els.intakeCompany.value.trim(),
    primary_contact_email: els.intakeEmail.value.trim(),
    canonical_uei: els.intakeUei.value.trim().toUpperCase() || null,
    cage_code: els.intakeCage.value.trim().toUpperCase() || null,
    target_naics_codes: splitCodes(els.intakeNaics.value),
    set_aside_eligibilities: splitCodes(els.intakeSetAsides.value),
    socioeconomic_tags: splitCodes(els.intakeSetAsides.value),
    target_psc_codes: [],
    contract_vehicles: ["SAM.gov Open Market"],
    consultant_notes: "Created from client intake.",
  };
  if (!payload.company_name || !payload.primary_contact_email) return;
  const button = els.clientIntake.querySelector("button");
  const feedback = document.querySelector("#intake-feedback");
  feedback.textContent = "";
  button.disabled = true;
  const version = clientVersion;
  try {
    const result = await fetchJson(`${apiBaseUrl}/api/v1/consultant/clients/intake`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!result.client?.tenant_slug) throw new Error("Client not confirmed");
    await loadCustomerTeams();
    if (version !== clientVersion) return;
    els.clientIntake.reset();
    feedback.textContent = "Client added.";
    await selectClient(result.client.tenant_slug);
  } catch (error) {
    feedback.textContent = error.status === 409
      ? "A client with that name already exists. Select the existing profile or choose a different name."
      : "Client creation could not be confirmed. Check the profile list before trying again.";
  } finally {
    button.disabled = false;
  }
}

async function submitReminder(event) {
  event.preventDefault();
  const title = els.reminderTitle.value.trim();
  const due = els.reminderDue.value;
  if (!title || !due) return;
  const button = els.reminderForm.querySelector("button");
  const feedback = document.querySelector("#reminder-feedback");
  const version = clientVersion;
  button.disabled = true;
  feedback.textContent = "";
  try {
    await fetchJson(`${apiBaseUrl}/api/v1/consultant/reminders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        due_at: `${due}T17:00:00Z`,
        reminder_type: "client_follow_up",
        client_visible: true,
      }),
    });
    if (version !== clientVersion) return;
    els.reminderForm.reset();
    feedback.textContent = "Reminder saved.";
    await loadConsultantWorkspace();
  } catch {
    if (version === clientVersion) feedback.textContent = "Save not confirmed. Check reminders and try again.";
  } finally {
    button.disabled = false;
  }
}

async function submitWhiteLabel(event) {
  event.preventDefault();
  const primaryColor = els.brandColor.value.trim() || "#0f766e";
  if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(primaryColor)) {
    setBrandSaveStatus("Use a valid hex color like #0f766e.", "error");
    return;
  }
  const payload = {
    organization_name: els.brandName.value.trim() || "GovCon Advisory Practice",
    primary_color: primaryColor,
    support_email: els.brandEmail.value.trim() || selectedTeam().user_email,
    report_footer: "Prepared by your GovCon advisor. Decision support only; not legal or procurement advice.",
  };
  const version = clientVersion;
  setBrandSaving(true);
  setBrandSaveStatus("Saving brand...", "");
  try {
    const result = await fetchJson(`${apiBaseUrl}/api/v1/consultant/settings/white-label`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (version !== clientVersion) return;
    consultantWorkspace.white_label = result.settings;
    renderConsultantWorkspace(consultantWorkspace);
    setBrandSaveStatus("Brand saved for client reports.", "success");
  } catch (error) {
    if (version !== clientVersion) return;
    setBrandSaveStatus("Brand could not be saved. Check the fields and try again.", "error");
  } finally {
    setBrandSaving(false);
  }
}

function setBrandSaving(isSaving) {
  els.brandSave.disabled = isSaving;
  els.brandSave.textContent = isSaving ? "Saving..." : "Save brand";
}

function setBrandSaveStatus(message, state) {
  els.brandSaveStatus.textContent = message;
  els.brandSaveStatus.classList.toggle("is-success", state === "success");
  els.brandSaveStatus.classList.toggle("is-error", state === "error");
}

function updateBrandPreviewFromInputs() {
  renderBrandPreview({
    organization_name: els.brandName.value.trim(),
    primary_color: els.brandColor.value.trim(),
    support_email: els.brandEmail.value.trim(),
  });
}

function renderBrandPreview(whiteLabel = {}) {
  els.brandPreviewName.textContent = whiteLabel.organization_name || "GovCon Advisory Practice";
  els.brandPreviewEmail.textContent = whiteLabel.support_email || selectedTeam().user_email || "advisor@example.com";
  els.brandPreviewColor.textContent = whiteLabel.primary_color || "#0f766e";
}

function renderOpportunities(items, total = items.length) {
  els.opportunityCount.textContent = numberFormat(total);
  els.opportunityRange.textContent = `Showing ${numberFormat(items.length)} of ${numberFormat(total)}`;
  els.loadMore.hidden = items.length >= total || total === 0;
  els.loadMore.disabled = items.length >= total || total === 0;
  els.opportunities.innerHTML = items.length
    ? items.map((item) => opportunityButton(item)).join("")
    : renderOpportunityEmptyState();

  els.opportunities.querySelectorAll(".opp").forEach((button) => {
    button.addEventListener("click", () => loadAnalysis(button.dataset.id, { focusAnalysis: true }));
  });
  renderAdvisorWorkflow();
}

function renderOpportunityEmptyState() {
  const filters = activeOpportunityFilters();
  return `
    <div class="empty actionable-empty">
      <strong>No matching opportunities</strong>
      <p>${filters.length ? `Current filters: ${escapeHtml(filters.join(" / "))}.` : "The current client profile has no visible matches in this view."}</p>
      <button class="secondary compact-button" type="button" data-clear-filters>Clear filters</button>
    </div>
  `;
}

function activeOpportunityFilters() {
  return [
    ["Search", document.querySelector("#search")?.value],
    ["NAICS", document.querySelector("#naics")?.value],
    ["PSC", document.querySelector("#psc")?.value],
    ["Min", document.querySelector("#min-value")?.value],
    ["Max", document.querySelector("#max-value")?.value],
  ]
    .map(([label, value]) => [label, String(value || "").trim()])
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`);
}

function renderConsultantWorkspace(workspace) {
  renderPipelineStatus(workspace);
  const portfolio = workspace.portfolio || {};
  const active = workspace.active_client || {};
  const readiness = active.readiness || {};
  const portal = active.client_portal || {};
  const clients = workspace.clients || [];
  const positioning = workspace.positioning || {};
  const whiteLabel = workspace.white_label || {};
  const disclaimer = workspace.legal_disclaimer || {};

  els.positioningHeadline.textContent = positioning.headline || "GovCon consulting delivery platform for small-business advisors";
  els.positioningPromise.textContent = positioning.promise || "Add a client, get readiness, get top pursuits, export a client report.";
  renderDemoFlow(workspace.delivery_flow || workspace.demo_flow || []);
  els.brandName.value = whiteLabel.organization_name || "";
  els.brandColor.value = whiteLabel.primary_color || "#0f766e";
  els.brandEmail.value = whiteLabel.support_email || "";
  renderBrandPreview(whiteLabel);

  els.portfolioClientCount.textContent = numberFormat(portfolio.client_count);
  els.portfolioPrimeReady.textContent = numberFormat(portfolio.prime_ready_clients);
  els.portfolioPipeline.textContent = numberFormat(portfolio.tracked_pipeline_items);
  els.portfolioReadiness.textContent = percent(portfolio.average_readiness_score);

  els.clientCards.innerHTML = clients.length
    ? clients.map((client) => {
        const clientReadiness = client.readiness || {};
        const activeClass = client.tenant_slug === selectedTenantSlug ? " active-client" : "";
        return `
          <button class="client-row${activeClass}" type="button" data-tenant="${escapeHtml(client.tenant_slug)}">
            <strong>${escapeHtml(client.company_name || client.tenant_name)}</strong>
            <span>${escapeHtml(clientReadiness.label || "Readiness pending")} · ${percent(clientReadiness.score)}</span>
          </button>
        `;
      }).join("")
    : `<div class="empty">No client profiles available.</div>`;
  els.clientCards.querySelectorAll(".client-row").forEach((button) => {
    button.addEventListener("click", () => selectClient(button.dataset.tenant));
  });

  els.readinessScore.textContent = percent(readiness.score);
  els.readinessLabel.textContent = readiness.label || "Client readiness pending";
  els.readinessGaps.innerHTML = (readiness.gaps || []).length
    ? readiness.gaps.map((gap) => `
        <div class="row compact">
          <div class="row-title">
            <strong>${escapeHtml(gap.label)}</strong>
            <span class="badge">gap</span>
          </div>
          <div class="row-meta">${escapeHtml(gap.evidence || "")}</div>
        </div>
      `).join("")
    : `<div class="row compact"><strong>Ready for active pursuit management.</strong><div class="row-meta">No major readiness gaps found.</div></div>`;

  els.recommendedOpps.innerHTML = (active.recommended_opportunities || []).length
    ? active.recommended_opportunities.slice(0, 5).map((opp) => {
        const action = opp.recommended_action || {};
        return `
          <div class="row compact">
            <div class="row-title">
              <strong>${escapeHtml(opp.title)}</strong>
              <span class="badge ${escapeHtml(action.action || "watch")}">${escapeHtml(action.action || "watch")}</span>
            </div>
            <div class="row-meta">
              <span>${escapeHtml(opp.funding_agency_name || "--")}</span>
              <span>${escapeHtml(opp.naics_code || "--")}/${escapeHtml(opp.psc_code || "--")}</span>
              <span>${percent(opp.dashboard_relevance_score)} fit</span>
            </div>
            <div class="row-note">${escapeHtml(action.rationale || "")}</div>
          </div>
        `;
      }).join("")
    : `<div class="empty">No recommended pursuits matched this client profile yet.</div>`;

  renderSimpleRows(els.consultantDeliverables, workspace.deliverables || [], (item) => `
    <div class="row-title">
      <strong>${escapeHtml(item.name)}</strong>
      <span class="badge">${escapeHtml(item.status)}</span>
    </div>
    <div class="row-meta">${escapeHtml(item.description || "")}</div>
  `);

  const requests = portal.open_requests || [];
  const reminders = active.reminders || [];
  els.clientPortal.innerHTML = `
    <div class="row compact">
      <div class="row-title">
        <strong>${escapeHtml(portal.client_name || active.company_name || "--")}</strong>
        <span class="badge">${escapeHtml(portal.status || "pending")}</span>
      </div>
      <div class="row-meta">${escapeHtml((portal.visible_widgets || []).join(", ") || "Client portal widgets pending")}</div>
    </div>
    ${requests.length ? requests.map((request) => `<div class="row compact">${escapeHtml(request)}</div>`).join("") : `<div class="empty">No open client requests.</div>`}
    ${reminders.length ? reminders.slice(0, 4).map((reminder) => `
      <div class="row compact">
        <div class="row-title">
          <strong>${escapeHtml(reminder.title)}</strong>
          <span class="badge">${formatDate(reminder.due_at)}</span>
        </div>
        <div class="row-meta">${escapeHtml(reminder.reminder_type || "reminder")}</div>
      </div>
    `).join("") : ""}
  `;

  renderSimpleRows(els.recompeteSignals, active.recompete_signals || [], (item) => `
    <div class="row-title">
      <strong>${escapeHtml(item.title || item.award_number || "Award signal")}</strong>
      <span class="badge ${escapeHtml(item.signal_type || "watch")}">${escapeHtml(item.signal_type || "signal")}</span>
    </div>
    <div class="row-meta">
      <span>${escapeHtml(item.incumbent_name || "Incumbent pending")}</span>
      <span>${escapeHtml(item.funding_agency_name || "--")}</span>
      <span>PoP end ${formatDate(item.period_of_performance_end)}</span>
      <span>${money(item.award_value)}</span>
    </div>
  `);

  const trust = workspace.trust_posture || {};
  const importedSourceCount = trust.import_backed_source_count ?? trust.mock_source_count ?? 0;
  renderWorkspaceReadiness(trust);
  renderAdvisorWorkflow();
  els.trustPosture.innerHTML = `
    <div class="row compact">
      <div class="row-title">
        <strong>${escapeHtml(formatWorkspaceAccess(trust.auth_mode))}</strong>
        <span class="badge">${escapeHtml(formatBillingStatus(trust.billing_status))}</span>
      </div>
      <div class="row-meta">
        <span>${numberFormat(trust.live_source_count)} live sources</span>
        <span>${numberFormat(importedSourceCount)} imported datasets</span>
      </div>
      <div class="row-note">${escapeHtml(trust.disclaimer || "")}</div>
      ${(disclaimer.limits || []).length ? `<div class="row-meta">${disclaimer.limits.slice(0, 2).map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>` : ""}
    </div>
  `;
  renderMonitoringAlerts(workspace.ingest_alerts || {});
}

function renderPipelineStatus(workspace) {
  const status = pipelineStatus(workspace?.data_freshness);
  const indicator = document.querySelector("#pipeline-freshness");
  indicator.textContent = status.text;
  indicator.classList.toggle("warning", status.warning);
}

window.setInterval(() => renderPipelineStatus(consultantWorkspace), 60000);

function renderWorkspaceReadiness(trust = {}) {
  const authenticated = trust.auth_mode === "jwt";
  els.demoFlowStart.hidden = authenticated;
  els.clientIntake.hidden = authenticated;
  els.workspaceReadiness.innerHTML = authenticated
    ? '<span class="badge ready">Authenticated</span>'
    : '<span class="badge info">Public demo</span><span>Shared workspace. Use fictional client data only.</span>';
}

function renderAdvisorWorkflow() {
  if (!els.advisorWorkflow) return;
  const decision = currentAnalysis?.workflow?.go_no_go || "undecided";
  const hasOpportunity = Boolean(currentOpportunityId);
  const hasDecision = decision === "go" || decision === "no_go";
  const proposalActive = proposalJobState.status === "running" || proposalJobState.status === "queued";
  const proposalReady = proposalJobState.status === "ready";
  const steps = [
    {
      label: "Client",
      detail: consultantWorkspace?.active_client?.readiness ? `${percent(consultantWorkspace.active_client.readiness.score)} ready` : "Checking readiness",
      state: "done",
    },
    {
      label: "Pipeline",
      detail: loadingPipeline ? "Searching..." : hasOpportunity ? "Pursuit selected" : totalOpportunities ? "Select a pursuit" : "No results loaded",
      state: hasOpportunity ? "done" : "active",
    },
    {
      label: "Decision",
      detail: hasDecision ? decisionLabel(decision) : "Go/no-go pending",
      state: hasDecision ? "done" : hasOpportunity ? "active" : "locked",
    },
    {
      label: "Proposal",
      detail: proposalReady ? "Draft ready" : proposalActive ? "Drafting in background" : decision === "no_go" ? "Pursuit closed" : hasOpportunity ? "Writer available" : "Select a pursuit",
      state: proposalReady ? "done" : proposalActive || decision === "go" ? "active" : "locked",
    },
  ];

  els.advisorWorkflow.innerHTML = steps.map((step) => `
    <div class="workflow-step-chip is-${escapeHtml(step.state)}">
      <span>${escapeHtml(step.label)}</span>
      <strong>${escapeHtml(step.detail)}</strong>
    </div>
  `).join("");
}

function renderDemoFlow(steps) {
  els.demoFlow.innerHTML = steps.length
    ? steps.map((step, index) => `
        <div class="flow-step">
          <span class="badge ${escapeHtml(step.status || "open")}">${escapeHtml(step.status || "open")}</span>
          <strong>${index + 1}. ${escapeHtml(step.step)}</strong>
          <small>${escapeHtml(step.description || "")}</small>
        </div>
      `).join("")
    : "";
}

function renderMonitoringAlerts(alerts) {
  const items = alerts.items || [];
  const liveItems = items.filter((item) => item.severity !== "info");
  els.monitoringAlerts.innerHTML = `
    <div class="row compact">
      <div class="row-title">
        <strong>${escapeHtml(alerts.summary || "Ingest health pending")}</strong>
        <span class="badge ${escapeHtml(alerts.status || "unknown")}">${escapeHtml(alerts.status || "unknown")}</span>
      </div>
      <div class="row-meta">
        <span>${numberFormat(alerts.live_alert_count || 0)} live alerts</span>
        <span>Source watermarks active</span>
      </div>
    </div>
    ${
      liveItems.length
        ? liveItems.slice(0, 4).map((item) => `
            <div class="row compact">
              <div class="row-title">
                <strong>${escapeHtml(item.source_system)} · ${escapeHtml(item.dataset_name)}</strong>
                <span class="badge ${escapeHtml(item.severity || "warning")}">${escapeHtml(item.freshness_state || item.sync_status || "alert")}</span>
              </div>
              <div class="row-meta">
                <span>${escapeHtml(item.sync_status || "--")}</span>
                <span>${numberFormat(item.record_count || 0)} rows</span>
              </div>
            </div>
          `).join("")
        : `<div class="row compact"><strong>No live ingest failures detected.</strong><div class="row-meta">SAM.gov, USAspending, FSRS, and GSA CALC+ freshness are monitored through source watermarks.</div></div>`
    }
  `;
}

function opportunityButton(item) {
  const decision = opportunityDecision(item);
  const relevance = percent(item.dashboard_relevance_score);
  const action = item.recommended_action || {};
  const actionName = action.action || "watch";
  const stateClasses = [
    `action-${actionName}`,
    decision !== "undecided" ? `decision-${decisionClass(decision)}` : "",
  ].filter(Boolean).join(" ");
  const actionBadge = `<span class="badge ${escapeHtml(actionName)}">${escapeHtml(titleCase(actionName))}</span>`;
  const decisionBadge = decision !== "undecided"
    ? `<span class="badge decision-badge ${escapeHtml(decisionClass(decision))}">${escapeHtml(decisionLabel(decision))}</span>`
    : "";
  return `
    <button class="opp ${escapeHtml(stateClasses)}" type="button" data-id="${escapeHtml(item.opportunity_id || item.notice_id)}">
      <span class="opp-title-line">
        <strong>${escapeHtml(item.title)}</strong>
        <span class="opp-badges">${actionBadge}${decisionBadge}</span>
      </span>
      <span class="opp-meta">
        <span>${escapeHtml(item.funding_agency_name || "Agency pending")}</span>
        <span>${currencyRange(item.estimated_value_min, item.estimated_value_max)}</span>
      </span>
      <span class="opp-signal-row">
        <span>${item.response_deadline ? "Due " + formatDate(item.response_deadline) : "Deadline unlisted"}</span>
        <span>${escapeHtml(item.naics_code || "--")}/${escapeHtml(item.psc_code || "--")}</span>
        <span>${relevance} fit</span>
      </span>
    </button>
  `;
}

function renderAnalysis(data) {
  const baseline = data.competitive_baseline || {};
  const opportunity = data.opportunity || {};
  const customer = data.customer_profile || {};
  const customerScore = data.customer_score || {};
  const market = data.market_baseline || {};
  const workflow = data.workflow || {};

  els.analysisTitle.textContent = opportunity.title || "Capture analysis";
  els.analysisSubhead.textContent = [
    opportunity.funding_agency_name,
    `${opportunity.naics_code || "--"}/${opportunity.psc_code || "--"}`,
    opportunity.solicitation_number,
  ]
    .filter(Boolean)
    .join(" · ");
  els.proposalWriterOpen.disabled = !currentOpportunityId;
  syncProposalWriterContext();
  els.pwin.textContent = pwinDisplay(baseline);
  const fit = baseline.p_win_display_mode === "capture_fit";
  document.querySelector(".pwin-card .help-label").textContent = fit ? "Capture fit" : "P-win range";
  if (fit) els.pwin.textContent = els.pwin.textContent.replace(/ fit$/, "");
  els.marketPwin.textContent = pwinDisplay(market);
  els.pwinDelta.textContent = signedPercent(customerScore.delta_vs_market);
  els.profileFit.textContent = percent(customerScore.profile_fit_score);
  els.confidence.textContent = baseline.confidence || "--";
  els.matchCount.textContent = baseline.historical_match_count ?? "--";
  els.matchedObligation.textContent = money(baseline.total_matched_obligation);
  renderOpportunitySummary(data);
  renderRecommendedAction(data.recommended_action || {});
  renderDecisionDrivers(data);
  renderDecisionState(workflow);
  renderMiniList(els.captureTasks, data.capture_tasks || [], (item) => `${item.task} · ${item.owner || "Owner pending"}`);
  renderMiniList(els.opportunityDeliverables, data.deliverables || [], (item) => `${item.name} · ${item.status}`);

  els.customerName.textContent = customer.company_name || "--";
  els.customerVehicles.textContent = shortList(customer.contract_vehicles);
  els.customerClearance.textContent = shortList([...(customer.clearance_levels || []), ...(customer.set_aside_eligibilities || [])]);

  renderSecurity(data.security_context || {});
  renderNextAction(data);
  renderAdvisorWorkflow();
  renderFitFactors(customerScore.factors || []);
  renderWorkflow(workflow);
  renderFreshness(data.data_freshness || []);
  renderPastPerformance(data.past_performance || []);
  renderBilling(data.billing || {});
  renderCompliance(data.compliance_controls || []);
  renderPrimes(data.competing_primes || []);
  renderSubs(data.target_teaming_subs || []);
  renderRates(data.calc_plus_benchmarks || []);
  renderEvidence(data.evidence || {});
  renderNotes(data.notes || []);
}

function renderNextAction(data = {}) {
  const action = data.recommended_action || {};
  const workflow = data.workflow || {};
  const decision = workflow.go_no_go || "undecided";
  const evidenceCount = totalEvidenceCount(data.evidence);
  let next = {
    title: "Pick a pipeline item",
    detail: "Select a live opportunity to review fit, evidence, risks, and proposal readiness.",
    label: "Review pipeline",
    action: "pipeline",
  };

  if (currentOpportunityId) {
    if (decision !== "no_go" && data.competitive_baseline?.p_win_display_mode === "capture_fit") {
      next = {
        title: "Review the agency’s requested response",
        detail: "This is an early notice. Check for questions, a capability statement request or a future solicitation.",
        label: "Review notice",
        action: "evidence",
      };
    } else if (decision === "go") {
      next = {
        title: "Draft the first proposal section",
        detail: "A Go decision is recorded. Open Proposal Writer after validating the evidence and client capacity.",
        label: "Open writer",
        action: "proposal",
      };
    } else if (decision === "no_go") {
      next = {
        title: "Move to the next pursuit",
        detail: "No-go is recorded. Keep the rationale for lessons learned and review the next ranked opportunity.",
        label: "Review pipeline",
        action: "pipeline",
      };
    } else if (action.action === "pursue" || action.action === "team") {
      next = {
        title: "Validate evidence, then record Go/No-go",
        detail: `${titleCase(action.action)} is recommended. Confirm source documents, partner path, and deadline risk before marking a decision.`,
        label: "Review decision",
        action: "decision",
      };
    } else if (action.action === "skip") {
      next = {
        title: "Confirm whether this is a no-bid",
        detail: "The current fit does not justify proposal effort unless the advisor has outside evidence.",
        label: "Review risks",
        action: "evidence",
      };
    } else {
      next = {
        title: "Watch or qualify with more evidence",
        detail: evidenceCount
          ? "Evidence exists, but confidence is limited. Review sources before committing proposal time."
          : "Source coverage is thin. Wait for documents or choose a better-supported opportunity.",
        label: "Review evidence",
        action: "evidence",
      };
    }
  }

  els.nextActionTitle.textContent = next.title;
  els.nextActionDetail.textContent = next.detail;
  els.nextActionButton.textContent = next.label;
  els.nextActionButton.dataset.nextAction = next.action;
}

function handleNextAction() {
  const action = els.nextActionButton.dataset.nextAction || "pipeline";
  if (action === "proposal" && currentOpportunityId) {
    openProposalWriter();
    return;
  }
  if (action === "decision") {
    els.trackGo.focus();
    document.querySelector("#capture-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (action === "evidence") {
    document.querySelector(".task-evidence-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  document.querySelector("#opportunity-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderOpportunitySummary(data) {
  const opportunity = data.opportunity || {};
  const action = data.recommended_action || {};
  const baseline = data.competitive_baseline || {};
  const evidence = data.evidence || {};
  const risks = (action.risks || []).filter(Boolean);
  const value = currencyRange(opportunity.estimated_value_min, opportunity.estimated_value_max);
  const deadline = formatDate(opportunity.response_deadline);

  els.summaryMatters.textContent = [
    opportunity.opportunity_type || opportunity.base_type,
    value !== "--" ? value : "",
    deadline !== "--" ? `due ${deadline}` : "",
  ].filter(Boolean).join(" · ") || "Notice type, value and deadline pending.";
  els.summaryPursue.textContent = clientAlignment(opportunity, data.customer_profile);
  if (!opportunity.response_deadline) risks.push("Confirm the response deadline on SAM.gov.");
  if (value === "--") risks.push("Contract value is undisclosed. Verify the budget before committing.");
  els.summaryRisks.textContent = risks.length
    ? risks.slice(0, 2).join(" ")
    : baseline.confidence === "low"
      ? "Low-confidence estimate; validate source documents before proposal effort."
      : "Check eligibility, amendments and delivery capacity before committing.";
  els.summaryEvidence.textContent = [
    evidenceCoverage(evidence),
    baseline.historical_match_count ? `${numberFormat(baseline.historical_match_count)} historical matches` : "",
    baseline.total_matched_obligation ? `${money(baseline.total_matched_obligation)} matched obligation` : "",
  ].filter(Boolean).join(" · ") || "Source coverage pending.";
}

function renderRecommendedAction(action) {
  els.recommendedAction.textContent = action.action ? titleCase(action.action) : "--";
  els.recommendedRationale.textContent = action.rationale || "Bid/no-bid guidance pending.";
  els.recommendedAction.className = "";
  if (action.action) {
    els.recommendedAction.classList.add(`action-${action.action}`);
  }
}

function renderDecisionDrivers(data) {
  const factors = (data.customer_score?.factors || [])
    .filter((factor) => factor.label || factor.evidence)
    .slice(0, 3);
  const coverage = evidenceCoverage(data.evidence);
  const items = factors.length
    ? factors.map((factor) => `
        <li>
          <strong>${escapeHtml(factor.label || "Decision factor")}</strong>
          <span>${escapeHtml(factor.evidence || "Evidence pending")}</span>
        </li>
      `).join("")
    : `<li><strong>Source coverage</strong><span>${escapeHtml(coverage || "Select an opportunity to review source coverage.")}</span></li>`;
  els.decisionDrivers.innerHTML = `
    <div class="decision-drivers-title">Why this recommendation</div>
    <ul>${items}</ul>
  `;
}

function applyWorkflowState(workflow) {
  if (!currentAnalysis) return;
  currentAnalysis.workflow = workflow;
  renderWorkflow(workflow);
  renderDecisionState(workflow);
  renderNextAction(currentAnalysis);
  renderAdvisorWorkflow();
  updateLoadedOpportunityDecision(workflow);
}

function renderDecisionState(workflow = {}) {
  const decision = workflow.go_no_go || "undecided";
  const label = decisionLabel(decision);
  const isDecided = decision !== "undecided";
  const statusText = decisionSavePending
    ? isDecided ? `Saving ${label} decision...` : "Clearing decision..."
    : isDecided
      ? `Advisor decision: ${label}`
      : "Advisor decision pending";

  els.decisionStatus.textContent = statusText;
  els.decisionStatus.className = `decision-status is-${decisionClass(decision)}`;
  els.decisionSummary.textContent = isDecided
    ? `${label} decision is recorded for this opportunity. ${workflow.decision_rationale || ""}`.trim()
    : "No advisor decision has been recorded for this opportunity.";
  els.decisionSummary.className = `decision-summary is-${decisionClass(decision)}`;

  els.trackGo.classList.toggle("is-active", decision === "go");
  els.trackNoGo.classList.toggle("is-active", decision === "no_go");
  els.trackGo.setAttribute("aria-pressed", String(decision === "go"));
  els.trackNoGo.setAttribute("aria-pressed", String(decision === "no_go"));
  els.trackGo.disabled = decisionSavePending || !currentOpportunityId;
  els.trackNoGo.disabled = decisionSavePending || !currentOpportunityId;
  els.trackClear.hidden = !isDecided;
  els.trackClear.disabled = decisionSavePending || !currentOpportunityId;
}

function setDecisionSavePending(isPending) {
  decisionSavePending = isPending;
  renderDecisionState(currentAnalysis?.workflow || {});
  renderAdvisorWorkflow();
}

function updateLoadedOpportunityDecision(workflow) {
  loadedOpportunities = loadedOpportunities.map((item) => {
    const itemId = item.opportunity_id || item.notice_id;
    if (itemId !== currentOpportunityId && item.notice_id !== currentOpportunityId) return item;
    return {
      ...item,
      go_no_go: workflow.go_no_go,
      workflow_status: workflow.status,
      workflow_stage: workflow.stage,
      workflow_priority: workflow.priority,
    };
  });
  renderOpportunities(loadedOpportunities, totalOpportunities);
  setActiveOpportunity(currentOpportunityId);
}

function renderMiniList(element, items, template) {
  if (items.length) {
    element.innerHTML = items.slice(0, 4).map((item) => `<span>${escapeHtml(template(item))}</span>`).join("");
    return;
  }
  const message = element === els.captureTasks
    ? "Select an opportunity to generate a task plan."
    : element === els.opportunityDeliverables
      ? "Deliverables appear after opportunity qualification."
      : "Pending";
  element.innerHTML = `<span class="mini-empty">${escapeHtml(message)}</span>`;
}

function renderSecurity(context) {
  const parts = [context.tenant_name, titleCase(context.role || ""), formatWorkspaceAccess(context.auth_mode)].filter(Boolean);
  els.securityStatus.textContent = parts.length ? parts.join(" · ") : "Tenant context pending";
}

function renderFitFactors(items) {
  els.fitFactors.innerHTML = items.length
    ? items.map((factor) => `
        <div class="row factor">
          <div class="row-title">
            <strong>${escapeHtml(factor.label)}</strong>
            <span class="score">${percent(factor.score)}</span>
          </div>
          <meter min="0" max="100" value="${clampPercent(factor.score)}">${percent(factor.score)}</meter>
          <div class="row-meta">${escapeHtml(factor.evidence || "")}</div>
        </div>
      `).join("")
    : `<div class="empty">No customer profile factors available.</div>`;
}

function renderWorkflow(workflow) {
  const decision = workflow.go_no_go || "undecided";
  els.workflow.innerHTML = `
    <div class="row">
      <div class="row-title">
        <strong>${escapeHtml(decision === "undecided" ? titleCase(workflow.status || "untracked") : decisionLabel(decision))}</strong>
        <span class="badge ${escapeHtml(decisionClass(decision))}">${escapeHtml(decisionLabel(decision))}</span>
      </div>
      <div class="row-meta">
        <span>${escapeHtml(titleCase(workflow.status || "untracked"))}</span>
        <span>${escapeHtml(workflow.stage || "Qualification")}</span>
        <span>${escapeHtml(workflow.priority || "medium")} priority</span>
        <span>${escapeHtml(workflow.owner_name || "Unassigned")}</span>
      </div>
      <div class="row-note">${escapeHtml(workflow.decision_rationale || workflow.notes || "")}</div>
    </div>
  `;
}

function renderFreshness(rows) {
  els.freshness.innerHTML = rows.length
    ? rows.slice(0, 5).map((row) => `
        <div class="row compact">
          <div class="row-title">
            <strong>${escapeHtml(row.source_system)}</strong>
            <span class="badge ${escapeHtml(row.freshness_state || "unknown")}">${escapeHtml(row.freshness_state || row.sync_status || "unknown")}</span>
          </div>
          <div class="row-meta">
            <span>${escapeHtml(row.dataset_name)}</span>
            <span>${escapeHtml(formatSourceMode(row.source_mode))}</span>
            <span>${Number(row.record_count || 0).toLocaleString()} rows</span>
          </div>
        </div>
      `).join("")
    : `<div class="empty">No source freshness records available.</div>`;
}

function renderPastPerformance(rows) {
  els.pastPerformance.innerHTML = rows.length
    ? rows.slice(0, 4).map((row) => `
        <div class="row compact">
          <div class="row-title">
            <strong>${escapeHtml(row.title)}</strong>
            <span class="badge">${escapeHtml(row.role || "history")}</span>
          </div>
          <div class="row-meta">
            <span>${escapeHtml(row.agency_name || "--")}</span>
            <span>${escapeHtml(row.naics_code || "--")}/${escapeHtml(row.psc_code || "--")}</span>
            <span>${money(row.obligated_amount)}</span>
          </div>
        </div>
      `).join("")
    : `<div class="empty">No customer past performance imported.</div>`;
}

function renderBilling(billing) {
  els.billing.innerHTML = `
    <div class="row compact">
      <div class="row-title">
        <strong>${escapeHtml(titleCase(billing.subscription_status || "not configured"))}</strong>
        <span class="badge">${escapeHtml(billing.billing_provider || "billing")}</span>
      </div>
      <div class="row-meta">
        <span>${escapeHtml(billing.price_id || "Price pending")}</span>
        <span>Period end ${formatDate(billing.current_period_ends_at)}</span>
      </div>
    </div>
  `;
}

function renderCompliance(rows) {
  els.compliance.innerHTML = rows.length
    ? rows.slice(0, 4).map((row) => `
        <div class="row compact">
          <div class="row-title">
            <strong>${escapeHtml(row.control_name)}</strong>
            <span class="badge ${escapeHtml(row.implementation_status)}">${escapeHtml(row.implementation_status)}</span>
          </div>
          <div class="row-meta">
            <span>${escapeHtml(row.control_family)}</span>
            <span>${escapeHtml(row.control_key)}</span>
          </div>
        </div>
      `).join("")
    : `<div class="empty">No compliance controls recorded.</div>`;
}

function renderPrimes(items) {
  els.primes.innerHTML = renderRows(items, (prime) => `
    <div class="row-title">
      <strong>${escapeHtml(prime.legal_name)}</strong>
      <span class="score">${percent(prime.avg_match_score)}</span>
    </div>
    <div class="row-meta">
      <span>${prime.similar_wins || 0} similar wins</span>
      <span>${money(prime.matched_obligation)}</span>
      <span>${escapeHtml(prime.canonical_uei || "UEI pending")}</span>
    </div>
    ${renderAwardChips(prime.representative_awards || [])}
  `);
}

function renderSubs(items) {
  els.subs.innerHTML = renderRows(items, (sub) => `
    <div class="row-title">
      <strong>${escapeHtml(sub.legal_name)}</strong>
      <span class="score">${sub.total_engagements || 0}x</span>
    </div>
    <div class="row-meta">
      <span>${sub.associated_prime_count || 0} prime links</span>
      <span>${money(sub.total_subaward_value)}</span>
      <span>${escapeHtml(sub.canonical_uei || "UEI pending")}</span>
    </div>
  `);
}

function renderAwardChips(awards) {
  return awards.length
    ? `<div class="chips">${awards.slice(0, 2).map((award) => `<span>${escapeHtml(award.piid || award.award_number)} · ${money(award.award_value)}</span>`).join("")}</div>`
    : "";
}

function renderRows(items, template) {
  return items.length
    ? items.slice(0, 5).map((item) => `<div class="row">${template(item)}</div>`).join("")
    : `<div class="empty">No historical match data available.</div>`;
}

function renderSimpleRows(element, items, template) {
  element.innerHTML = items.length
    ? items.slice(0, 6).map((item) => `<div class="row compact">${template(item)}</div>`).join("")
    : `<div class="empty">No records available.</div>`;
}

function renderRates(rows) {
  els.rates.innerHTML = rows.length
    ? `<table>
        <thead>
          <tr>
            <th>Labor category</th>
            <th>Education</th>
            <th>Years</th>
            <th>Site</th>
            <th>Ceiling</th>
            <th>75th percentile</th>
            <th>Match</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((rate) => `
            <tr>
              <td>${escapeHtml(rate.labor_category)}</td>
              <td>${escapeHtml(rate.education_level || "--")}</td>
              <td>${rate.min_years_experience ?? "--"}</td>
              <td>${escapeHtml(rate.site || "--")}</td>
              <td>${money(rate.ceiling_hourly_rate)}/hr</td>
              <td>${money(rate.percentile_75_hourly_rate)}/hr</td>
              <td>${percent(rate.benchmark_match_score)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>`
    : `<div class="empty">No CALC+ labor benchmarks found.</div>`;
}

function renderEvidence(evidence) {
  const items = evidence.items || [];
  els.evidence.innerHTML = items.length
    ? items.slice(0, 14).map((item) => `
        <article class="evidence-card">
          <div class="row-title">
            <strong>${escapeHtml(item.source_title)}</strong>
            <span class="badge">${escapeHtml(item.evidence_type)}</span>
          </div>
          <div class="row-meta">
            <span>${escapeHtml(item.source_system)}</span>
            <span>${escapeHtml(item.source_record_id || "record")}</span>
            <span>${formatDate(item.source_record_date)}</span>
            <span>${money(item.source_amount)}</span>
            <span>${escapeHtml(item.naics_code || "--")}/${escapeHtml(item.psc_code || "--")}</span>
          </div>
          <p>${escapeHtml(item.explanation || "")}</p>
          ${/^https?:\/\//i.test(item.source_url) ? `<a href="${escapeHtml(item.source_url)}" target="_blank" rel="noreferrer">Open source</a>` : ""}
        </article>
      `).join("")
    : `<div class="empty">No source-backed evidence records available.</div>`;
}

function renderNotes(notes) {
  els.notes.innerHTML = notes.length
    ? notes.map((note) => `
        <div class="row">
          <div class="row-title">
            <strong>${escapeHtml(note.author_name || "Capture team")}</strong>
            <span class="badge">${escapeHtml(note.note_type || "note")}</span>
          </div>
          <div class="row-note">${escapeHtml(note.body)}</div>
          <div class="row-meta">${formatDate(note.created_at)}</div>
        </div>
      `).join("")
    : `<div class="empty">No capture notes recorded.</div>`;
}

function setActiveOpportunity(opportunityId) {
  els.opportunities.querySelectorAll(".opp").forEach((button) => {
    button.classList.toggle("active", button.dataset.id === opportunityId);
  });
}

function opportunityPageSize() {
  return mobileWorkspaceQuery.matches ? mobileOpportunityPageSize : desktopOpportunityPageSize;
}

function applyResponsiveWorkspaceDefaults() {
  if (els.filterPanel) {
    els.filterPanel.open = true;
  }
}

function focusAnalysisPanel() {
  if (!window.matchMedia("(max-width: 1180px)").matches) return;
  const panel = document.querySelector("#capture-panel");
  if (!panel) return;
  panel.scrollIntoView({ block: "start" });
}

function setApiStatus(text) {
  els.apiStatus.textContent = text;
  els.apiStatus.classList.toggle("live", text === "Connected");
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(32000),
    ...options,
    headers: requestHeaders({ accept: "application/json", ...(options.headers || {}) }),
  });
  if (!response.ok) {
    throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
  }
  return response.json();
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function requestHeaders(headers = {}) {
  if (privateConfig) {
    if (!session || session.expires <= Date.now()) throw new Error("Sign in required");
    return { ...headers, Authorization: "Bearer " + session.bearer };
  }
  const team = selectedTeam();
  return {
    "x-captureos-tenant": selectedTenantSlug,
    "x-captureos-user": team.user_email || "capture.lead@example.com",
    ...headers,
  };
}

function selectedTeam() {
  return customerTeams.find((team) => team.tenant_slug === selectedTenantSlug) || customerTeams[0] || fallbackTeams[0];
}

function normalizeTeam(team) {
  const fallback = fallbackTeams.find((item) => item.tenant_slug === team.tenant_slug) || {};
  return {
    ...fallback,
    ...team,
    company_name: team.company_name || team.tenant_name || fallback.company_name,
    tenant_name: team.tenant_name || team.company_name || fallback.tenant_name,
  };
}

function splitCodes(value) {
  return value.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean);
}

function valueOf(selector) {
  return document.querySelector(selector).value.trim();
}

function currencyRange(min, max) {
  if (min && max) return `${money(min)} - ${money(max)}`;
  return money(max || min);
}

function numberFormat(value) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

function money(value) {
  if (value == null || value === "") return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(Number(value)) >= 1000000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(Number(value)) >= 1000000 ? 1 : 0,
  }).format(Number(value));
}

function percent(value) {
  if (value == null || Number.isNaN(Number(value))) return "--";
  return `${Math.round(Number(value) * 100)}%`;
}

function pwinDisplay(baseline = {}) {
  const range = baseline.p_win_range || {};
  const label = range.label || (range.low != null && range.high != null ? `${percent(range.low)}-${percent(range.high)}` : "");
  const center = baseline.estimated_p_win ?? baseline.p_win;
  if (baseline.p_win_display_mode === "capture_fit") {
    return label ? `${label} fit` : "Capture fit";
  }
  return label || percent(center);
}

function signedPercent(value) {
  if (value == null || Number.isNaN(Number(value))) return "--";
  const sign = Number(value) > 0 ? "+" : "";
  return `${sign}${Math.round(Number(value) * 100)} pts`;
}

function clampPercent(value) {
  if (value == null || Number.isNaN(Number(value))) return 0;
  return Math.max(0, Math.min(100, Math.round(Number(value) * 100)));
}

function formatDate(value) {
  if (!value) return "--";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function shortList(values) {
  const list = (values || []).filter(Boolean);
  return list.length ? list.slice(0, 3).join(", ") : "--";
}

function evidenceCoverage(evidence) {
  const total = totalEvidenceCount(evidence);
  return total ? `${total} source records` : "source records pending";
}

function totalEvidenceCount(evidence) {
  const coverage = evidence?.coverage || {};
  return Object.values(coverage).reduce((sum, count) => sum + Number(count || 0), 0);
}

function titleCase(value) {
  return String(value).replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatWorkspaceAccess(authMode) {
  if (!authMode) return "Workspace access pending";
  if (String(authMode).includes("jwt")) return "Authenticated workspace";
  return "Advisor workspace";
}

function formatBillingStatus(status) {
  if (!status) return "Billing pending";
  if (status === "implementation_ready") return "Billing ready";
  return titleCase(status);
}

function formatSourceMode(mode) {
  if (mode === "daily_extract") return "Daily public file";
  if (mode === "live_api") return "Live API";
  if (mode === "customer_import") return "Client import";
  if (mode === "mock_seed") return "Imported baseline";
  return titleCase(mode || "Source sync");
}

function opportunityDecision(item) {
  return item.go_no_go || item.workflow?.go_no_go || "undecided";
}

function decisionLabel(value) {
  if (value === "go") return "Go";
  if (value === "no_go") return "No-go";
  return "Undecided";
}

function decisionClass(value) {
  if (value === "go") return "go";
  if (value === "no_go") return "no-go";
  return "undecided";
}

function renderLocalBrief(data) {
  const opportunity = data.opportunity || {};
  const baseline = data.competitive_baseline || {};
  return [
    `# Capture Brief (local summary): ${opportunity.title || "Opportunity"}`,
    "",
    `- Notice: ${opportunity.notice_id || "--"}`,
    `- Agency: ${opportunity.funding_agency_name || "--"}`,
    `- P-win range: ${pwinDisplay(baseline)}`,
    "",
    "## Competing primes",
    ...(data.competing_primes || []).slice(0, 3).map((prime) => `- ${prime.legal_name}`),
    "",
  ].join("\n");
}

function renderLocalClientReport(workspace) {
  const client = workspace.active_client || {};
  const readiness = client.readiness || {};
  const profile = client.profile || {};
  const disclaimer = workspace.legal_disclaimer || {};
  const brand = workspace.white_label || {};
  const lines = [
    `# PursuitDesk Client Report (local summary): ${client.company_name || client.tenant_name || "Client"}`,
    "",
    `Prepared by: ${brand.organization_name || "GovCon Advisory Practice"}`,
    brand.support_email ? `Contact: ${brand.support_email}` : "",
    "",
    "## Decision Support Notice",
    disclaimer.summary || "Decision support only. Validate source records, eligibility, pricing, and proposal compliance before advising a client.",
    "",
    "## Readiness",
    `- Score: ${percent(readiness.score)}`,
    `- Status: ${readiness.label || "--"}`,
    `- Target NAICS: ${shortList(profile.target_naics_codes)}`,
    `- Target PSC: ${shortList(profile.target_psc_codes)}`,
    "",
    "## Gaps",
    ...(readiness.gaps || []).map((gap) => `- ${gap.label}: ${gap.evidence}`),
    "",
    "## Recommended opportunities",
    ...(client.recommended_opportunities || []).slice(0, 5).map(reportOpportunityLine),
    "",
    "## Source Drilldowns",
    ...(workspace.data_freshness || []).map((row) => `- ${row.source_system} / ${row.dataset_name}: ${formatSourceMode(row.source_mode)} / ${row.freshness_state || row.sync_status} / ${row.record_count || 0} rows${row.source_url ? ` - ${row.source_url}` : ""}`),
    "",
  ];
  return lines.join("\n");
}

function reportOpportunityLine(opp) {
  const action = opp.recommended_action || {};
  const sourceUrl = opp.ui_link || opp.description_url;
  const fitContext = [
    opp.funding_agency_name || "Agency pending",
    `${opp.naics_code || "--"}/${opp.psc_code || "--"}`,
    `${percent(opp.dashboard_relevance_score)} profile fit`,
    action.p_win_display_mode === "capture_fit" ? pwinDisplay(action) : `${pwinDisplay(action)} advisory P-win`,
  ].join("; ");
  const source = sourceUrl ? ` Source: ${sourceUrl}` : " Source: source link pending";
  return `- ${opp.title || "Opportunity"}: ${titleCase(action.action || "watch")} | ${fitContext}. Rationale: ${action.rationale || "Review source details and client capacity."}${source}`;
}

function createDocxBlob(markdown) {
  const files = {
    "[Content_Types].xml": [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
      '</Types>',
    ].join(""),
    "_rels/.rels": [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
      '</Relationships>',
    ].join(""),
    "word/document.xml": renderDocxDocument(markdown),
  };
  return new Blob([createZip(files)], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

function renderDocxDocument(markdown) {
  const paragraphs = proposalMarkdownBlocks(normalizeProposalMarkdown(markdown)).map((block) => {
    if (block.type === "blank") return "<w:p/>";
    if (block.type === "heading") {
      const size = block.level === 1 ? 32 : block.level === 2 ? 28 : 24;
      return docxParagraph(block.text, { bold: true, size, spacingBefore: 160, spacingAfter: 80 });
    }
    if (block.type === "bullet") {
      return docxParagraph(`• ${block.text}`, { size: 22, indentLeft: 360, indentHanging: 180 });
    }
    return docxParagraph(block.text, { size: 22, spacingAfter: 80 });
  }).join("");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
    '<w:body>',
    paragraphs,
    '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>',
    '</w:body>',
    '</w:document>',
  ].join("");
}

function docxParagraph(text, options = {}) {
  const runProps = [
    options.bold ? "<w:b/>" : "",
    `<w:sz w:val="${Number(options.size || 22)}"/>`,
  ].join("");
  const paragraphProps = [
    options.spacingBefore || options.spacingAfter
      ? `<w:spacing w:before="${Number(options.spacingBefore || 0)}" w:after="${Number(options.spacingAfter || 0)}"/>`
      : "",
    options.indentLeft
      ? `<w:ind w:left="${Number(options.indentLeft)}" w:hanging="${Number(options.indentHanging || 0)}"/>`
      : "",
  ].join("");
  return `<w:p>${paragraphProps ? `<w:pPr>${paragraphProps}</w:pPr>` : ""}<w:r><w:rPr>${runProps}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function createPdfBlob(markdown) {
  return new Blob([renderPdf(markdown)], { type: "application/pdf" });
}

function renderPdf(markdown) {
  const pages = paginatePdf(markdown);
  const objects = [null, "", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  const pageIds = [];

  pages.forEach((page) => {
    const content = page.map((line) => (
      `BT /${line.bold ? "F2" : "F1"} ${line.size} Tf ${line.x} ${line.y} Td (${escapePdfText(line.text)}) Tj ET`
    )).join("\n");
    const pageId = objects.length;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return pdf;
}

function paginatePdf(markdown) {
  const pages = [[]];
  const margin = 54;
  const maxWidth = 504;
  let y = 742;

  const nextPage = () => {
    pages.push([]);
    y = 742;
  };
  const addLine = (text, style) => {
    if (y < margin + style.size) nextPage();
    pages[pages.length - 1].push({ text, x: style.x, y, size: style.size, bold: style.bold });
    y -= Math.ceil(style.size * 1.38);
  };

  proposalMarkdownBlocks(normalizeProposalMarkdown(markdown)).forEach((block) => {
    if (block.type === "blank") {
      y -= 8;
      if (y < margin) nextPage();
      return;
    }
    const style = pdfBlockStyle(block);
    if (block.type === "heading") y -= 6;
    const prefix = block.type === "bullet" ? "- " : "";
    wrapPdfText(`${prefix}${block.text}`, Math.floor(maxWidth / (style.size * 0.52))).forEach((line) => addLine(line, style));
    if (block.type === "heading") y -= 4;
  });

  return pages.length && pages[0].length ? pages : [[{ text: "Proposal draft", x: margin, y: 742, size: 12, bold: true }]];
}

function pdfBlockStyle(block) {
  if (block.type === "heading") {
    if (block.level === 1) return { x: 54, size: 18, bold: true };
    if (block.level === 2) return { x: 54, size: 15, bold: true };
    return { x: 54, size: 13, bold: true };
  }
  if (block.type === "bullet") return { x: 70, size: 10, bold: false };
  return { x: 54, size: 10, bold: false };
}

function proposalMarkdownBlocks(markdown) {
  return normalizeProposalMarkdown(markdown).split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { type: "blank", text: "" };
    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) return { type: "heading", level: heading[1].length, text: cleanMarkdownText(heading[2]) };
    const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
    if (bullet) return { type: "bullet", text: cleanMarkdownText(bullet[1]) };
    return { type: "paragraph", text: cleanMarkdownText(trimmed.replace(/^>\s?/, "")) };
  });
}

function normalizeProposalMarkdown(markdown) {
  const lines = String(markdown || "").split(/\r?\n/);
  const normalized = [];
  let index = 0;

  while (index < lines.length) {
    if (!isMarkdownTableLine(lines[index])) {
      normalized.push(lines[index]);
      index += 1;
      continue;
    }

    const tableLines = [];
    while (index < lines.length && isMarkdownTableLine(lines[index])) {
      tableLines.push(lines[index]);
      index += 1;
    }
    normalized.push(...markdownTableToBullets(tableLines));
  }

  return normalized.join("\n");
}

function isMarkdownTableLine(line) {
  const trimmed = String(line || "").trim();
  return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.split("|").length >= 4;
}

function splitMarkdownTableRow(line) {
  return String(line || "")
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cleanMarkdownText(cell.replace(/\\\|/g, "|")));
}

function isMarkdownSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(String(cell || "").trim()));
}

function markdownTableToBullets(tableLines) {
  const rows = tableLines
    .map(splitMarkdownTableRow)
    .filter((cells) => cells.some(Boolean) && !isMarkdownSeparatorRow(cells));
  if (!rows.length) return [];

  const header = rows.length > 1 ? rows[0] : [];
  const bodyRows = rows.length > 1 ? rows.slice(1) : rows;
  const bullets = [];
  bodyRows.forEach((cells) => {
    const values = cells
      .map((cell, cellIndex) => {
        const label = header[cellIndex] && header[cellIndex].toLowerCase() !== cell.toLowerCase()
          ? `${header[cellIndex]}: `
          : "";
        return cell ? `${label}${cell}` : "";
      })
      .filter(Boolean);
    if (values.length) bullets.push(`- ${values.join("; ")}`);
  });
  return bullets.length ? bullets : [""];
}

function cleanMarkdownText(text) {
  return String(text || "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapPdfText(text, maxChars) {
  const words = sanitizePdfText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = "";
      }
      for (let index = 0; index < word.length; index += maxChars) {
        lines.push(word.slice(index, index + maxChars));
      }
      return;
    }
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function createZip(files) {
  const encoder = new TextEncoder();
  const entries = Object.entries(files).map(([name, content]) => {
    const nameBytes = encoder.encode(name);
    const dataBytes = encoder.encode(content);
    return { nameBytes, dataBytes, crc: crc32(dataBytes) };
  });
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  entries.forEach((entry) => {
    const localHeader = concatBytes(
      u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(entry.crc), u32(entry.dataBytes.length), u32(entry.dataBytes.length),
      u16(entry.nameBytes.length), u16(0), entry.nameBytes
    );
    localChunks.push(localHeader, entry.dataBytes);
    centralChunks.push(concatBytes(
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(entry.crc), u32(entry.dataBytes.length), u32(entry.dataBytes.length),
      u16(entry.nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), entry.nameBytes
    ));
    offset += localHeader.length + entry.dataBytes.length;
  });

  const central = concatBytes(...centralChunks);
  const end = concatBytes(
    u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length),
    u32(central.length), u32(offset), u16(0)
  );
  return concatBytes(...localChunks, central, end);
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ byte) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const CRC32_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function u16(value) {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff]);
}

function u32(value) {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
}

function concatBytes(...chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  chunks.forEach((chunk) => {
    output.set(chunk, offset);
    offset += chunk.length;
  });
  return output;
}

function sanitizePdfText(text) {
  return String(text || "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/•/g, "-")
    .replace(/[^\x20-\x7e]/g, " ");
}

function escapePdfText(text) {
  return sanitizePdfText(text).replace(/[\\()]/g, "\\$&");
}

function escapeXml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
    return escapes[char];
  });
}

function safeFilename(value) {
  return String(value || "proposal-draft").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "proposal-draft";
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  downloadBlob(blob, filename);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return escapes[char];
  });
}
