import { shouldMaskField } from "../fieldRules.js";
import { maskFreeText } from "../engine.js";
import { maskToken } from "../maskToken.js";
import type { ResolvedMaskingConfig } from "../types.js";

function escapeAttrValue(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}

function safeMatches(element: Element, selector: string): boolean {
  if (!selector) return false;
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

function matchesAnySelector(element: Element, selectors: string[]): boolean {
  return selectors.some((selector) => safeMatches(element, selector));
}

function getAssociatedLabelText(
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
): string | null {
  const closestLabel = element.closest("label");
  if (closestLabel?.textContent?.trim()) return closestLabel.textContent;

  if (element.id) {
    const label = element.ownerDocument.querySelector(
      `label[for="${escapeAttrValue(element.id)}"]`
    );
    if (label?.textContent?.trim()) return label.textContent;
  }

  return null;
}

function getAttributeText(element: Element): string {
  const parts: Array<string | null> = [
    element.getAttribute("id"),
    element.getAttribute("name"),
    element.getAttribute("aria-label"),
    element.getAttribute("placeholder")
  ];

  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    parts.push(getAssociatedLabelText(element));
  }

  return parts.filter((part): part is string => Boolean(part)).join(" ");
}

function getFieldValue(element: Element): string | undefined {
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    return element.value;
  }
  return element.textContent ?? undefined;
}

/** True if this DOM element's whole value/text should be masked, per the rule waterfall in fieldRules.ts. */
export function isElementMasked(element: Element, config: ResolvedMaskingConfig): boolean {
  const type = element instanceof HTMLInputElement ? element.type : undefined;
  return shouldMaskField(
    {
      type,
      autocomplete: element.getAttribute("autocomplete"),
      matchesMaskSelector: matchesAnySelector(element, config.maskSelectors),
      matchesAllowSelector: matchesAnySelector(element, config.allowSelectors),
      attributeText: getAttributeText(element),
      value: getFieldValue(element)
    },
    config
  );
}

/** rrweb `maskTextFn`: masks text nodes whose owning element is flagged, else scans for embedded shapes. */
export function buildMaskTextFn(config: ResolvedMaskingConfig) {
  return (text: string, element: HTMLElement | null): string => {
    if (element && isElementMasked(element, config)) {
      return maskToken(text.length);
    }
    return maskFreeText(text, config);
  };
}

/** rrweb `maskInputFn`: masks a form control's value if flagged, else scans for embedded shapes. */
export function buildMaskInputFn(config: ResolvedMaskingConfig) {
  return (text: string, element: HTMLElement): string => {
    if (isElementMasked(element, config)) {
      return maskToken(text.length);
    }
    return maskFreeText(text, config);
  };
}

/**
 * rrweb `blockSelector`: elements matching `maskSelectors` are also fully blocked from
 * DOM capture (not just text-masked), since a developer opting an element in via
 * maskSelectors is signaling "this element carries sensitive content."
 */
export function computeBlockSelector(config: ResolvedMaskingConfig): string | undefined {
  return config.maskSelectors.length > 0 ? config.maskSelectors.join(", ") : undefined;
}
