import { useEffect } from "react";
import { useDemo } from "@/contexts/DemoContext";
import { toast } from "sonner";

/**
 * Intercepts clicks on buttons/inputs/selects inside the demo and blocks mutations.
 * Renders nothing — purely behavioral.
 */
export function DemoReadOnlyOverlay() {
  const { isDemo } = useDemo();

  useEffect(() => {
    if (!isDemo) return;

    let lastToast = 0;

    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target) return;

      // Allow navigation links and tabs
      const link = target.closest("a, [role='tab'], [data-demo-allow]");
      if (link) return;

      // Allow scroll, expand/collapse, dropdown triggers for viewing
      const viewOnly = target.closest("[data-radix-collection-item], [role='tablist'], [data-state]");
      if (viewOnly && !target.closest("button[type='submit'], button[data-demo-block]")) return;

      // Block buttons (except nav)
      const button = target.closest("button, [role='button']");
      if (button) {
        // Allow sidebar collapse, drawer open, dropdown view triggers
        const isNav = button.closest("nav, [aria-label*='menu'], [aria-label*='navigation'], [aria-label*='sidebar']");
        const isDropdownTrigger = button.hasAttribute("data-state") || button.closest("[data-radix-popper-content-wrapper]");
        const isTabButton = button.getAttribute("role") === "tab";
        
        if (isNav || isTabButton) return;
        
        // Allow dropdown menu triggers for viewing data
        if (isDropdownTrigger) return;

        e.preventDefault();
        e.stopPropagation();
        const now = Date.now();
        if (now - lastToast > 2000) {
          lastToast = now;
          toast("Sign up to use this feature →", {
            action: {
              label: "Start Free Trial",
              onClick: () => window.open("https://suavecarssaas.lovable.app", "_blank"),
            },
          });
        }
        return;
      }

      // Block form inputs
      const input = target.closest("input, textarea, select, [contenteditable]");
      if (input) {
        e.preventDefault();
        (input as HTMLElement).blur();
      }
    };

    // Disable all form inputs via CSS
    const style = document.createElement("style");
    style.id = "demo-readonly-styles";
    style.textContent = `
      .demo-readonly input:not([type="search"]),
      .demo-readonly textarea,
      .demo-readonly select,
      .demo-readonly [contenteditable] {
        pointer-events: none !important;
        opacity: 0.6 !important;
      }
      .demo-readonly button[type="submit"],
      .demo-readonly button:has(.lucide-plus),
      .demo-readonly button:has(.lucide-trash),
      .demo-readonly button:has(.lucide-save),
      .demo-readonly button:has(.lucide-send),
      .demo-readonly button:has(.lucide-pencil) {
        opacity: 0.5 !important;
        cursor: not-allowed !important;
      }
    `;
    document.head.appendChild(style);
    document.body.classList.add("demo-readonly");

    document.addEventListener("click", handler, true);

    return () => {
      document.removeEventListener("click", handler, true);
      document.body.classList.remove("demo-readonly");
      style.remove();
    };
  }, [isDemo]);

  return null;
}
