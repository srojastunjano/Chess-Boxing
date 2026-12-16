import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";

interface TargetModule {
  default: ComponentType;
  title: string;
}

// Lazy glob: add a visual target by adding pages/<Name>.tsx; the page name is the lowercased file name.
const PAGES = import.meta.glob<TargetModule>("./pages/*.tsx");
const nameOf = (path: string): string => path.replace(/^.*\/(.*)\.tsx$/, "$1").toLowerCase();
const LOADERS = Object.fromEntries(Object.entries(PAGES).map(([path, load]) => [nameOf(path), load]));
const NAMES = Object.keys(LOADERS).sort();

/** Fixed design canvas (e.g. the 1600x800 arena) scaled down to fit the available width. */
export function DesignCanvas({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={ref} style={{ width: "100%", height: height * scale }}>
      <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
    </div>
  );
}

/** Dev-only host at /?target=<name>: renders pages/<Name>.tsx, or an index of all targets. */
export function TargetHost() {
  const name = new URLSearchParams(location.search).get("target")?.toLowerCase() ?? "";
  const known = name in LOADERS;
  const [page, setPage] = useState<{ Page: ComponentType; title: string } | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});

  useEffect(() => {
    if (known) {
      LOADERS[name]().then((m) => setPage({ Page: m.default, title: m.title }));
    } else {
      Promise.all(NAMES.map((n) => LOADERS[n]().then((m) => [n, m.title] as const))).then((entries) =>
        setTitles(Object.fromEntries(entries)),
      );
    }
  }, [name, known]);

  if (known) {
    return (
      <div className="target-host">
        <header className="target-header">
          <a href="?target">&larr; Targets</a>
          <h1>{page?.title ?? name}</h1>
        </header>
        {page && <page.Page />}
      </div>
    );
  }

  return (
    <div className="target-host">
      <header className="target-header">
        <h1>Visual targets</h1>
      </header>
      <ul className="target-index">
        {NAMES.map((n) => (
          <li key={n}>
            <a href={`?target=${n}`}>{n}</a> {titles[n] ?? ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
