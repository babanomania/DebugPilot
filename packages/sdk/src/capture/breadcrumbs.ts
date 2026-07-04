import type { Breadcrumb } from "@debugpilot/shared";

function escapeAttrValue(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}

/**
 * Best-effort accessible name extraction (simplified subset of the W3C
 * accname algorithm): aria-label -> aria-labelledby -> associated <label> ->
 * placeholder -> title -> visible text -> tag name.
 */
export function getAccessibleName(element: Element): string {
  const ariaLabel = element.getAttribute("aria-label");
  if (ariaLabel?.trim()) return ariaLabel.trim();

  const labelledBy = element.getAttribute("aria-labelledby");
  if (labelledBy) {
    const doc = element.ownerDocument;
    const label = labelledBy
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent?.trim())
      .filter((text): text is string => Boolean(text))
      .join(" ");
    if (label) return label;
  }

  const isFormControl =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement;

  if (isFormControl) {
    if (element.id) {
      const label = element.ownerDocument.querySelector(
        `label[for="${escapeAttrValue(element.id)}"]`
      );
      if (label?.textContent?.trim()) return label.textContent.trim();
    }
    const closestLabel = element.closest("label");
    if (closestLabel?.textContent?.trim()) return closestLabel.textContent.trim();
    if ("placeholder" in element && element.placeholder?.trim()) return element.placeholder.trim();
  }

  const title = element.getAttribute("title");
  if (title?.trim()) return title.trim();

  const text = element.textContent?.replace(/\s+/g, " ").trim();
  if (text) return text.length > 80 ? `${text.slice(0, 80)}…` : text;

  return element.tagName.toLowerCase();
}

export interface BreadcrumbCaptureOptions {
  onBreadcrumb: (breadcrumb: Breadcrumb) => void;
}

let installed = false;

/** Auto breadcrumbs: clicks, form submits, route changes (history patch + popstate). Idempotent. */
export function patchBreadcrumbs(options: BreadcrumbCaptureOptions): () => void {
  if (installed) return () => {};
  installed = true;

  const emit = (label: string, kind: Breadcrumb["kind"]) => {
    options.onBreadcrumb({
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      label,
      kind
    });
  };

  const clickHandler = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    emit(`Clicked "${getAccessibleName(target)}"`, "click");
  };

  const submitHandler = (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLFormElement)) return;
    const name = target.getAttribute("name") ?? target.id;
    emit(`Submitted form${name ? ` "${name}"` : ""}`, "form_submit");
  };

  document.addEventListener("click", clickHandler, true);
  document.addEventListener("submit", submitHandler, true);

  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);
  const emitRouteChange = () => emit(`Navigated to ${window.location.pathname}`, "route_change");

  history.pushState = function patchedPushState(...args: Parameters<History["pushState"]>) {
    const result = originalPushState(...args);
    emitRouteChange();
    return result;
  };
  history.replaceState = function patchedReplaceState(...args: Parameters<History["replaceState"]>) {
    const result = originalReplaceState(...args);
    emitRouteChange();
    return result;
  };
  window.addEventListener("popstate", emitRouteChange);

  return function unpatchBreadcrumbs() {
    document.removeEventListener("click", clickHandler, true);
    document.removeEventListener("submit", submitHandler, true);
    history.pushState = originalPushState;
    history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", emitRouteChange);
    installed = false;
  };
}
