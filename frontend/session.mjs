// Authorization code + PKCE for a separately provisioned, JWT-only deployment.
const transactionKey = "pursuitdesk.login";
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const nonce = () => encode(crypto.getRandomValues(new Uint8Array(32)));

export async function privateSession(config, api, status) {
  const redirect = location.origin + location.pathname;
  const issuer = new URL(config.authorizationEndpoint);
  const token = new URL(config.tokenEndpoint);
  if (!config.clientId || issuer.protocol !== "https:" || token.origin !== issuer.origin ||
      location.protocol !== "https:" || new URL(api).protocol !== "https:") {
    throw new Error("Invalid private workspace configuration");
  }
  const health = await fetch(api + "/api/v1/health", { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!health.ok || (await health.json()).auth_required !== true) throw new Error("Protected API required");
  const params = new URLSearchParams(location.search);
  if (!params.has("code") && !params.has("error")) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Sign in";
    status.replaceChildren(button);
    button.onclick = async () => {
      const verifier = nonce();
      const state = nonce();
      const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
      sessionStorage.setItem(transactionKey, JSON.stringify({ verifier, state, created: Date.now() }));
      issuer.search = new URLSearchParams({
        client_id: config.clientId, response_type: "code", redirect_uri: redirect, scope: config.scope || "openid email",
        state, code_challenge: challenge, code_challenge_method: "S256",
      });
      location.assign(issuer.href);
    };
    return null;
  }
  history.replaceState(null, "", redirect);
  const pending = JSON.parse(sessionStorage.getItem(transactionKey) || "null");
  sessionStorage.removeItem(transactionKey);
  if (!pending?.state || pending.state !== params.get("state") || Date.now() - pending.created > 600000 ||
      !params.get("code") || params.has("error")) throw new Error("Invalid sign-in response");
  const response = await fetch(token, {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({
      grant_type: "authorization_code", code: params.get("code"), client_id: config.clientId,
      redirect_uri: redirect, code_verifier: pending.verifier,
    }),
  });
  if (!response.ok) throw new Error("Sign-in failed");
  const result = await response.json();
  if (!result.access_token || result.token_type?.toLowerCase() !== "bearer" || !(result.expires_in > 0)) {
    throw new Error("Invalid token response");
  }
  return { bearer: result.access_token, expires: Date.now() + result.expires_in * 1000 };
}
