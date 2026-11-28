"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Thin bar above the tab bar while a page or form is loading. */
function Bar() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const obs = useRef<MutationObserver | null>(null);

  const stop = () => {
    setOn(false);
    if (timer.current) clearTimeout(timer.current);
    obs.current?.disconnect();
  };

  // A new page finished loading.
  useEffect(stop, [path, search]);

  useEffect(() => {
    const start = (watchDom: boolean) => {
      setOn(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(stop, 20000); // never spin forever
      obs.current?.disconnect();
      if (watchDom) {
        // Forms that just refresh the page: stop when the page content updates.
        const main = document.querySelector("main");
        if (main) {
          const t0 = Date.now();
          obs.current = new MutationObserver(() => { if (Date.now() - t0 > 150) stop(); });
          obs.current.observe(main, { childList: true, subtree: true, characterData: true });
        }
      }
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start(false);
    };
    const onSubmit = () => start(true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("submit", onSubmit, true); };
  }, []);

  return <div className={`loadbar ${on ? "on" : ""}`} role="progressbar" aria-hidden={!on} aria-label="Loading" />;
}

export default function LoadingBar() {
  return <Suspense fallback={null}><Bar /></Suspense>;
}
