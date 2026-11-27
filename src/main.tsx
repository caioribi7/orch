import React from "react";
import ReactDOM from "react-dom/client";
import "@/design/tokens.css";
import "@/core/i18n";
import App from "@/app/App";
import { startPersistence } from "@/state/persist";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";

// Só em desenvolvimento: acesso aos stores pelo console (benchmark, depuração).
if (import.meta.env.DEV) Object.assign(window, { __orch: { useApp, useCanvas } });

void startPersistence();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
