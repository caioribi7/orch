import React from "react";
import ReactDOM from "react-dom/client";
import "@/design/tokens.css";
import "@/core/i18n";
import App from "@/app/App";
import { startPersistence } from "@/state/persist";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import * as sessions from "@/terminals/sessions";
import { toggleLift } from "@/terminals/LiftOverlay";
import { openTerminalSettings } from "@/terminals/TerminalSettings";
import { startLinkJanitor } from "@/canvas/cables/links";
import { startBridgeListener } from "@/bridge/listen";

// Só em desenvolvimento: acesso aos stores pelo console (benchmark, depuração).
if (import.meta.env.DEV) Object.assign(window, { __orch: { useApp, useCanvas, toggleLift, openTerminalSettings, ...sessions } });

void startPersistence();
sessions.startTerminalJanitor();
void startBridgeListener();
startLinkJanitor();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
