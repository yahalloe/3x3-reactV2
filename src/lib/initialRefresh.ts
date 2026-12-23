// A slow poster or a busy tab must never indefinitely delay published edits.
export function afterFirstLoad(refresh: () => void) {
  let idle: number | undefined;
  const deadline = window.setTimeout(run, 2000);
  function cancel() {
    window.removeEventListener("load", loaded);
    window.clearTimeout(deadline);
    if (idle !== undefined) window.cancelIdleCallback(idle);
  }
  function run() {
    cancel();
    refresh();
  }
  function loaded() {
    if (window.requestIdleCallback) idle = window.requestIdleCallback(run);
    else run();
  }
  if (document.readyState === "complete") loaded();
  else window.addEventListener("load", loaded, { once: true });
  return cancel;
}
