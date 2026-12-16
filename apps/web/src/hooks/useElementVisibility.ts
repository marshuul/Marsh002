import { type RefObject, useEffect, useState } from "react";
import { observeElementVisibility } from "../lib/elementVisibility";

/** False until actual viewport intersection, and while the browser tab is hidden. */
export function useElementVisibility<T extends Element>(
  ref: RefObject<T | null>,
  enabled = true,
): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) {
      setVisible(false);
      return;
    }
    return observeElementVisibility(element, setVisible);
  }, [ref, enabled]);
  return enabled && visible;
}
