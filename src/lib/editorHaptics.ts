// Keep feedback inside the tap gesture. WebKit supplies its own tactile tick
// for switch activation. Other touch browsers may support a short vibration.
export function editorTick() {
  if (!navigator.maxTouchPoints || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const control = document.createElement("input");
    if ("switch" in control) {
      control.type = "checkbox";
      control.setAttribute("switch", "");
      control.tabIndex = -1;
      const label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:fixed;left:-100px;top:0;opacity:0;pointer-events:none";
      label.append(control);
      document.body.append(label);
      try { label.click(); } finally { label.remove(); }
    } else {
      navigator.vibrate?.(10);
    }
  } catch {
    // Feedback is optional and must never interrupt an edit.
  }
}
