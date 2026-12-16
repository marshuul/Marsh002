import { useEffect } from "react";

// Writes --real-vh to :root so layouts can use calc(var(--real-vh) * 100)
// instead of 100vh, which on iOS Safari is the *full* height including the
// browser bar — causing content to be hidden underneath it.
export function useVisualViewport() {
  useEffect(() => {
    const update = () => {
      const vh = (window.visualViewport?.height ?? window.innerHeight) * 0.01;
      document.documentElement.style.setProperty("--real-vh", `${vh}px`);
    };

    update();
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);

    return () => {
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
}
