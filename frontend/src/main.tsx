/// <reference types="vite/client" />
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/global.css";
import { applyTheme } from "./styles/theme";

applyTheme();

const root = createRoot(document.getElementById("root")!);

if (import.meta.env.DEV && new URLSearchParams(location.search).has("gallery")) {
  // Dev-only character gallery; the dynamic import is dropped from production builds.
  import("./dev/Gallery").then(({ Gallery }) =>
    root.render(
      <StrictMode>
        <Gallery />
      </StrictMode>,
    ),
  );
} else if (import.meta.env.DEV && new URLSearchParams(location.search).has("target")) {
  // Dev-only visual-target pages (/?target=<name>); tree-shaken from production like the gallery.
  import("./dev/targets/TargetHost").then(({ TargetHost }) =>
    root.render(
      <StrictMode>
        <TargetHost />
      </StrictMode>,
    ),
  );
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
