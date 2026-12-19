import { useEffect } from "react";

const SETTLE_MS = 4000;

/** Keeps a linked chapter in place while the chapters above it load and grow,
 * until the page settles or the reader scrolls. `ready` turns true once the
 * chapters are on the page. */
export function useChapterLinks(ready: boolean) {
  useEffect(() => {
    let release = () => {};

    function hold() {
      release();
      const id = decodeURIComponent(location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (!target) return;
      const align = () => target.scrollIntoView({ behavior: "instant" });
      const watch = new ResizeObserver(align);
      watch.observe(document.body);
      const timer = setTimeout(() => release(), SETTLE_MS);
      const inputs = ["wheel", "touchstart", "pointerdown", "keydown"];
      release = () => {
        watch.disconnect();
        clearTimeout(timer);
        inputs.forEach((e) => removeEventListener(e, release));
      };
      inputs.forEach((e) => addEventListener(e, release, { passive: true }));
    }

    // A second click on the same link changes no hash, so listen for clicks.
    function clicked(e: MouseEvent) {
      const link = (e.target as Element).closest?.('a[href*="#"]') as HTMLAnchorElement | null;
      if (link?.pathname === location.pathname) setTimeout(hold);
    }

    hold();
    addEventListener("hashchange", hold);
    document.addEventListener("click", clicked);
    return () => {
      release();
      removeEventListener("hashchange", hold);
      document.removeEventListener("click", clicked);
    };
  }, [ready]);
}
