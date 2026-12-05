/**
 * One fixed production origin. The previous workers.dev host is a separate
 * test database and must never be shown as production, even when login works.
 *
 * The UI does not change any auth, API, database or session behaviour.
 */
export const ULC_PRODUCTION_ORIGIN =
  "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
export const ULC_TEST_HOST = "appbasis-ulc-linz.martin-irrgeher.workers.dev";
export const ULC_PRODUCTION_HOST = "appbasis-ulc-linz-production.martin-irrgeher.workers.dev";

export const ULC_ENVIRONMENT_HTML = `
<aside class="ulc-environment-indicator" id="ulc-environment-indicator" role="status" hidden>
  <strong id="ulc-environment-label"></strong>
  <span id="ulc-environment-message"></span>
  <a id="ulc-environment-canonical-link" href="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev/" hidden>Zur Produktiv-App</a>
</aside>
`;

export const ULC_ENVIRONMENT_CSS = `
.ulc-environment-indicator { display:flex; align-items:center; gap:9px; flex-wrap:wrap; padding:8px 14px; border-bottom:1px solid #cad7e7; font-size:.82rem; line-height:1.35; }
.ulc-environment-indicator[hidden], .ulc-environment-indicator a[hidden] { display:none !important; }
.ulc-environment-indicator[data-mode="production"] { background:#e9f5ec; color:#155f36; }
.ulc-environment-indicator[data-mode="test"] { background:#fff0d6; color:#754700; border-bottom-color:#dda641; }
.ulc-environment-indicator[data-mode="other"] { background:#fce8e7; color:#8d2922; }
.ulc-environment-indicator strong { letter-spacing:.03em; }
.ulc-environment-indicator a { font-weight:700; color:inherit; text-underline-offset:2px; }
@media (max-width:480px) { .ulc-environment-indicator { padding:7px 10px; font-size:.78rem; } }
`;

export const ULC_ENVIRONMENT_SCRIPT = `
function configureUlcEnvironmentIndicator() {
  const banner = document.querySelector("#ulc-environment-indicator");
  const label = document.querySelector("#ulc-environment-label");
  const message = document.querySelector("#ulc-environment-message");
  const link = document.querySelector("#ulc-environment-canonical-link");
  if (!banner || !label || !message || !link) return;
  const host = String(window.location.hostname || "").toLowerCase();
  if (host === "appbasis-ulc-linz-production.martin-irrgeher.workers.dev") {
    banner.dataset.mode = "production";
    label.textContent = "PRODUKTIV";
    message.textContent = "ULC Linz Echtbetrieb";
    link.hidden = true;
  } else if (host === "appbasis-ulc-linz.martin-irrgeher.workers.dev") {
    banner.dataset.mode = "test";
    label.textContent = "TESTVERSION";
    message.textContent = "Getrennte Testdatenbank – nicht der Echtbetrieb";
    link.hidden = false;
  } else {
    banner.dataset.mode = "other";
    label.textContent = "NICHT PRODUKTIV";
    message.textContent = "Dies ist nicht der freigegebene ULC-Linz-Echtbetrieb";
    link.hidden = false;
  }
  banner.hidden = false;
}
configureUlcEnvironmentIndicator();
`;
