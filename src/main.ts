import "./styles/tokens.css";
import "./styles/themes/medium-grey.css";
import "./styles/themes/steel.css";
import "./styles/themes/jade.css";
import "./styles/themes/light-green.css";
import "./styles/themes/light-grey.css";
import "./styles/themes/dark-grey.css";
import "./styles/themes/navy.css";
import "./styles/themes/slate.css";
import "./styles/themes/graphite.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/welcome.css";
import "./styles/rail.css";
import "./styles/panels.css";
import "./styles/inspector.css";
import "./styles/reference.css";
import "./styles/dialogs.css";
import "./styles/dialogSurfaces.css";
import "./styles/dialogPrimitives.css";
import "./styles/dialogActions.css";
import "./styles/dialogControls.css";
import "./styles/dialogChoices.css";
import "./styles/dialogCards.css";
import "./styles/dialogStatus.css";
import "./styles/dialogNavigation.css";
import "./styles/dialogPatterns.css";
import "./styles/dialogDetails.css";
import "./styles/dialogWorkspacePatterns.css";
import "./styles/dialogWorkspaceGallery.css";
import "./styles/fields.css";
import "./styles/spaces.css";
import "./styles/schedules.css";
import "./styles/scheduleBuilder.css";
import "./styles/takeoffSettings.css";
import "./styles/takeoffDialog.css";
import "./styles/takeoff-workspace.css";
import "./styles/takeoff-workspace-views.css";
import "./styles/takeoff-workspace-definitions.css";
import "./styles/takeoff-workspace-cards.css";
import "./styles/takeoff-workspace-order.css";
import "./styles/takeoff-workspace-order-inspector.css";
import "./styles/takeoff-workspace-inspector.css";
import "./styles/takeoffTemplates.css";
import "./styles/settings.css";
import "./styles/projectImport.css";
import "./styles/pageModel.css";
import "./styles/layerTree.css";
import "./styles/openPages.css";
import "./styles/listDrag.css";
import "./styles/markups.css";
import "./styles/help.css";
import "./styles/popovers.css";
import "./styles/helpTip.css";
import "./styles/toolChest.css";
import "./styles/toolChestDialogs.css";
import "./styles/toolChestMedia.css";
import "./styles/toolChestImages.css";
import "./styles/toolChestFieldSets.css";
import "./styles/toolChestSvg.css";
import "./styles/toolChestRawSvg.css";
import "./styles/toolChestSelections.css";
import "./styles/toolChestManager.css";
import "./styles/toolChestManagerTree.css";
import "./styles/toolChestManagerHero.css";
import "./styles/toolChestManagerGallery.css";
import "./styles/toolChestManagerCards.css";
import "./styles/toolChestManagerTable.css";
import "./styles/toolChestManagerInspector.css";
import "./styles/toolChestManagerBulk.css";
import "./styles/toolChestManagerStates.css";
import "./styles/toolChestManagerPanels.css";
import "./styles/toolChestManagerPackage.css";
import "./styles/toolChestManagerForms.css";
import "./styles/toolChestManagerHelp.css";
import "./styles/toolChestManagerStorage.css";
import "./styles/dialogL3.css";
import "./styles/dialogL3Pieces.css";
import "./styles/dialogL3Schematics.css";
import "./styles/dialogL3Files.css";
import "./styles/dialogL3Compat.css";
import "./styles/dialogL4.css";
import "./styles/dialogL4Pieces.css";
import "./styles/themes/chrome.css";
import "./styles/status.css";
import "./styles/perfMonitor.css";
import "./styles/responsive.css";
import "./styles/takeoff-workspace-responsive.css";
import "./styles/spaceLinkFlow.css";
import "./styles/spaceLinkFlowRows.css";
import "./styles/pageExcerpt.css";
import { App } from "./app/App";
import { installDiagnosticsLogging, logEvent } from "./features/diagnostics";
import { perfMark, perfSpan } from "./features/perfMonitor";
import { installRawSvgRasterNotices } from "./features/rawSvgRaster";
import { applyStoredLanguage, setLanguagePreference, t } from "./i18n";
import { sourceStatus } from "./source/sourceStatus";
import { setSnapshotPerfSpan } from "./state/snapshot";
import { store } from "./state/store";
import { applyTheme, currentThemePreference, watchSystemTheme } from "./theme/theme";
import { openTakeoffWorkspace } from "./features/takeoffWorkspace";

const root = document.getElementById("app");

if (!root) {
  throw new Error(t("main.missingRoot"));
}

let appStarted = false;

function formatStartupError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}\n\n${error.stack ?? ""}`.trim();
  }
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error, null, 2);
  } catch {
    return String(error);
  }
}

function showStartupError(error: unknown): void {
  if (!root) return;
  console.error(t("main.startFailed"), error);
  logEvent("error", `startup failed: ${formatStartupError(error)}`);

  const fallback = document.createElement("div");
  fallback.className = "boot-fallback";

  const card = document.createElement("div");
  card.className = "boot-card";

  const brand = document.createElement("div");
  brand.className = "boot-brand";
  brand.innerHTML = "Grid<span>Scalr</span>";

  const status = document.createElement("p");
  status.className = "boot-status";
  status.textContent = t("main.interfaceFailed");

  const hint = document.createElement("p");
  hint.className = "boot-hint";
  hint.textContent = t("main.restartHint");

  const detail = document.createElement("pre");
  detail.className = "boot-error";
  detail.style.userSelect = "text";
  detail.textContent = `${formatStartupError(error)}\n\nWebView: ${navigator.userAgent}`;

  card.append(brand, status, hint, detail);
  fallback.append(card);
  root.replaceChildren(fallback);
}

window.addEventListener("error", (event) => {
  if (!appStarted) showStartupError(event.error ?? event.message);
});

window.addEventListener("unhandledrejection", (event) => {
  if (!appStarted) showStartupError(event.reason);
});

// The WebView's native context menu contains Reload/Refresh, which would
// discard the open project. Text fields keep the native menu so cut, copy and
// paste still work; every other area uses the app's own context menus.
document.addEventListener(
  "contextmenu",
  (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) {
      return;
    }
    event.preventDefault();
  },
  { capture: true },
);

function localizeBootFallback(): void {
  const status = document.querySelector<HTMLElement>("[data-boot-status]");
  const hint = document.querySelector<HTMLElement>(".boot-hint");
  if (status) status.textContent = t("boot.starting");
  if (hint) hint.textContent = t("boot.hint");
}

installDiagnosticsLogging();
installRawSvgRasterNotices();
store.setPerfMark(perfMark);
setSnapshotPerfSpan(perfSpan);

try {
  await applyStoredLanguage();
  applyTheme(currentThemePreference());
  watchSystemTheme();
  localizeBootFallback();
  const app = new App(root);
  sourceStatus.start();
  appStarted = true;
  if (import.meta.env.DEV) {
    (
      window as Window & {
        __gridscalr?: {
          store: typeof store;
          app: App;
          canvas: ReturnType<App["getCanvasTestApi"]>;
          setLanguage: typeof setLanguagePreference;
          openTakeoffWorkspace: typeof openTakeoffWorkspace;
        };
      }
    ).__gridscalr = {
      store,
      app,
      canvas: app.getCanvasTestApi(),
      setLanguage: setLanguagePreference,
      openTakeoffWorkspace,
    };
  }

  if (import.meta.hot) {
    import.meta.hot.dispose(() => app.dispose());
  }
} catch (error) {
  showStartupError(error);
}
