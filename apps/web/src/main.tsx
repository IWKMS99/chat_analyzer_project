import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import App from "./App";
import "./styles.css";
import "./shared/controls.css";
import "./features/app/layout.css";
import "./features/local/overview.css";
import "./shared/dialogs.css";
import "./features/local/details.css";
import "./features/app/responsive.css";
import "./features/app/print.css";
import "./features/studio/studio.css";
import "./features/studio/editions.css";
import "./features/studio/narrow.css";
import "./features/studio/discussions/explorer.css";

const runtimeApiBaseUrl = (globalThis as { __CHAT_ANALYZER_API_BASE_URL__?: string })
  .__CHAT_ANALYZER_API_BASE_URL__;
if (!runtimeApiBaseUrl || runtimeApiBaseUrl === "__CHAT_ANALYZER_API_BASE_URL__") {
  (globalThis as { __CHAT_ANALYZER_API_BASE_URL__?: string }).__CHAT_ANALYZER_API_BASE_URL__ =
    import.meta.env.VITE_API_BASE_URL;
}

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
