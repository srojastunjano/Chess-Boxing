import { useEffect } from "react";
import { uScale } from "./helpers";

/** Keeps the CSS var --u (ui.md section 2) on the document root in step with the window width. */
export function useUiUnit(): void {
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => root.style.setProperty("--u", String(uScale(window.innerWidth)));
    apply();
    window.addEventListener("resize", apply);
    return () => {
      window.removeEventListener("resize", apply);
      root.style.removeProperty("--u");
    };
  }, []);
}
