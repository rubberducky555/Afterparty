import { Amplify } from "aws-amplify";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import "./index.css";

// amplify_outputs.json is gitignored: download it per branch from the Amplify console (SPEC §3a).
// Loaded with a glob so the app still builds when the file is missing.
const outputs = import.meta.glob<{ default: Record<string, unknown> }>(
  "../amplify_outputs.json",
  { eager: true },
);
const config = outputs["../amplify_outputs.json"]?.default;
if (config) {
  Amplify.configure(config);
} else {
  console.warn("amplify_outputs.json not found: backend calls will fail.");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
