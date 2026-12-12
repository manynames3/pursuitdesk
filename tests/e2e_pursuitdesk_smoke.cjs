const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const targetUrl = process.env.PURSUITDESK_E2E_URL || "http://127.0.0.1:4173/index.html?qa=e2e";

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const messages = [];
  page.on("pageerror", error => messages.push(error.message));
  // Keep the CI workflow independent of demo uptime and never write to the shared workspace.
  const teams = ["demo-growth", "second"].map(tenant_slug => ({ tenant_slug, company_name: tenant_slug }));
  const items = ["alpha", "beta"].map(opportunity_id => ({ opportunity_id, title: "Pursuit " + opportunity_id }));
  let failSave = true;
  let failAnalysis = false;
  let draft;
  let holdFirst;
  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const tenant = request.headers()["x-captureos-tenant"];
    const send = (json, status = 200) => route.fulfill({ json, status });
    if (url.pathname.endsWith("/customer-teams")) return send({ items: teams });
    if (url.pathname.endsWith("/consultant/workspace")) return send({
      active_client: { tenant_slug: tenant },
      data_freshness: [{ source_system: "SAM.gov", dataset_name: "Opportunities", source_mode: "live_api",
        sync_status: "ready", freshness_state: "stale", last_successful_sync_at: "2026-01-01T00:00:00Z" }],
    });
    if (url.pathname.endsWith("/proposal-writer")) {
      const payload = request.postDataJSON();
      draft = {
        job_id: "test", status: "succeeded", has_draft: true, generation_mode: "deterministic_template",
        opportunity_id: payload.opportunity_id, opportunity_title: payload.opportunity_title,
        target_section: payload.target_section, draft: "## Technical Approach\nFixture text.",
      };
      return send({ job_id: draft.job_id }, 202);
    }
    if (url.pathname.endsWith("/jobs/test")) return send(draft);
    if (url.pathname.endsWith("/jobs")) {
      const id = url.searchParams.get("opportunity_id");
      return send({ items: draft && tenant === "demo-growth" && (!id || id === draft.opportunity_id) ? [draft] : [] });
    }
    if (url.pathname.endsWith("/active")) return send({ items: url.searchParams.has("q") ? [] : items });
    if (url.pathname.endsWith("/track")) {
      if (failSave) return route.abort();
      return send({ workflow: request.postDataJSON() });
    }
    if (url.pathname.includes("/capture-analysis/")) {
      const opportunity = items.find(item => url.pathname.endsWith("/" + item.opportunity_id));
      if (failAnalysis) return route.abort();
      if (holdFirst && opportunity === items[0]) await holdFirst;
      return send({
        opportunity,
        customer_profile: { company_name: tenant },
        competitive_baseline: { p_win_range: { label: "22-29%" }, confidence: "low" },
      });
    }
    messages.push("Unexpected request " + url.pathname);
    return route.abort();
  });
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) {
      messages.push(`${message.type()}: ${message.text()}`);
    }
  });

  await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForSelector("#advisor-workflow .workflow-step-chip", { timeout: 30000 });
  await page.waitForSelector("#pwin:visible");

  assert.match(await page.title(), /PursuitDesk/);
  await page.waitForSelector('#pipeline-freshness.warning:text("stale")');
  assert.equal(await page.locator(".filter-panel").evaluate((element) => element.open), true);
  assert.match(await page.locator("#advisor-workflow").innerText(), /CLIENT/);
  assert.match(await page.locator("#proposal-job-status").innerText(), /proposal draft/i);

  await page.locator("#search").fill("zzzzzz-no-match-qa");
  await page.locator("#search").press("Enter");
  await page.waitForSelector("[data-clear-filters]", { timeout: 30000 });
  assert.match(await page.locator("#opportunities").innerText(), /No matching opportunities/);
  assert.equal(await page.locator("#track-go").isVisible(), false);
  assert.equal(await page.locator("#pwin").isVisible(), false);

  await page.locator("[data-clear-filters]").click();
  await page.waitForSelector(".opp", { timeout: 30000 });
  await page.waitForSelector("#pwin:visible");
  const go = page.locator("#track-go");
  await go.click();
  await page.waitForSelector("#decision-summary:text('Save not confirmed')");
  assert.equal(await go.getAttribute("aria-pressed"), "false");
  failSave = false;
  await go.click();
  await page.waitForSelector('#track-go[aria-pressed="true"]');
  assert.equal(await page.locator(".opp.active .decision-badge").innerText().then(t => t.toLowerCase()), "go");

  failAnalysis = true;
  await page.locator(".opp").last().click();
  await page.waitForSelector("#retry-analysis:visible");
  assert.equal(await go.isVisible(), false);
  failAnalysis = false;
  await page.locator("#retry-analysis").click();
  await page.waitForSelector("#pwin:visible");

  let release;
  holdFirst = new Promise(resolve => { release = resolve; });
  const pending = page.waitForRequest("**/capture-analysis/alpha");
  await page.locator(".opp").first().click();
  await pending;
  await page.locator(".opp").last().click();
  await page.waitForSelector("#pwin:visible");
  const finished = page.waitForEvent("requestfinished", req => req.url().endsWith("/capture-analysis/alpha"));
  release();
  await finished;
  await page.waitForLoadState("networkidle");
  assert.equal(await page.locator("#analysis-title").textContent(), "Pursuit beta");
  await page.click("#proposal-writer-open");
  await page.click("#proposal-generate");
  await page.waitForSelector("#proposal-writer-overlay", { state: "hidden" });
  await page.locator(".opp").first().click();
  await page.waitForSelector("#analysis-title:text('Pursuit alpha')");
  await page.click('[data-proposal-notification-action="open"]');
  await page.locator("#proposal-preview").getByText("Fixture text.").waitFor({ timeout: 5000 });
  assert.match(await page.locator("#proposal-error").innerText(), /Template/);
  assert.match(await page.locator("#proposal-writer-opportunity").innerText(), /Pursuit beta/);
  await page.setViewportSize({ width: 320, height: 680 });
  assert.ok(await page.locator(".proposal-drawer-body").evaluate(el => el.scrollWidth <= el.clientWidth));
  for (const [type, signature] of [["pdf", "%PDF"], ["docx", "PK"]]) {
    const download = page.waitForEvent("download");
    await page.click("#proposal-download-" + type);
    const file = await download;
    assert.ok(file.suggestedFilename().endsWith("beta." + type));
    const content = await require("node:fs/promises").readFile(await file.path());
    assert.equal(content.subarray(0, signature.length).toString(), signature);
  }
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.selectOption("#team-select", "second");
  await page.waitForSelector("#customer-name:text('second')", { state: "attached" });
  assert.equal(await page.locator("#team-select").inputValue(), "second");
  assert.equal(await go.getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator("#proposal-library .proposal-job").count(), 0);

  for (const width of [320, 390, 820, 821, 961, 1180, 1181, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    const fits = await page.locator("#pwin").evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth &&
        text.left >= box.left + 10 && text.right <= box.right - 10 &&
        text.top >= box.top + 10 && text.bottom <= box.bottom - 10;
    });
    assert.ok(fits, "Overflow at " + width);
  }

  assert.match(await page.locator("#next-action-title").innerText(), /Validate evidence|Draft|Watch|Confirm|Move/i);
  assert.deepEqual(messages.filter(m => !m.includes("net::ERR_FAILED")), []);
  const privatePage = await browser.newPage();
  await privatePage.addInitScript(() => {
    window.PURSUITDESK_LOGIN = {
      clientId: "test", authorizationEndpoint: "https://issuer.invalid/login",
      tokenEndpoint: "https://issuer.invalid/token",
    };
  });
  const root = "https://private.invalid/";
  const requests = [];
  await privatePage.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "https://private.invalid") {
      return route.fulfill({ path: "frontend/" + (url.pathname.slice(1) || "index.html") });
    }
    if (url.pathname === "/api/v1/health") return route.fulfill({ json: { auth_required: true } });
    if (url.pathname === "/token") {
      requests.push("token");
      return route.fulfill({ json: { access_token: "fixture", expires_in: 600, token_type: "Bearer" } });
    }
    if (url.pathname === "/api/v1/customer-teams") {
      requests.push([request.headers().authorization, request.headers()["x-captureos-tenant"]]);
      return route.fulfill({ json: { items: [] } });
    }
    return route.abort();
  });
  await privatePage.goto(root);
  await privatePage.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  await privatePage.goto(root + "?code=invalid&state=bad");
  await privatePage.waitForSelector("#api-status:text('Unavailable')");
  assert.deepEqual(requests, []);
  await privatePage.evaluate(() => sessionStorage.setItem("pursuitdesk.login",
    JSON.stringify({ verifier: "fixture", state: "ok", created: Date.now() })));
  await privatePage.goto(root + "?code=valid&state=ok");
  await privatePage.waitForSelector("#api-status:text('Unavailable')");
  assert.deepEqual(requests, ["token", ["Bearer fixture", undefined]]);
  assert.equal(await privatePage.evaluate(() => sessionStorage.length), 0);
  await browser.close();
})().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
