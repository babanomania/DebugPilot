import { afterEach, describe, expect, it } from "vitest";
import { buildMaskInputFn, buildMaskTextFn, computeBlockSelector, isElementMasked } from "./index.js";
import { resolveMaskingConfig } from "../types.js";

function mount(html: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  return container;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("isElementMasked", () => {
  it("masks a password input unconditionally", () => {
    const container = mount('<input type="password" value="hunter2" />');
    const el = container.querySelector("input")!;
    expect(isElementMasked(el, resolveMaskingConfig())).toBe(true);
  });

  it("masks a cc-number autocomplete field unconditionally", () => {
    const container = mount('<input autocomplete="cc-number" value="4111111111111111" />');
    const el = container.querySelector("input")!;
    expect(isElementMasked(el, resolveMaskingConfig())).toBe(true);
  });

  it("masks via associated <label> heuristic in smart mode", () => {
    const container = mount('<label for="cvv">CVV</label><input id="cvv" value="123" />');
    const el = container.querySelector("input")!;
    expect(isElementMasked(el, resolveMaskingConfig())).toBe(true);
  });

  it("masks via value shape (card number) even without a matching label", () => {
    const container = mount('<input id="promo" value="4111111111111111" />');
    const el = container.querySelector("input")!;
    expect(isElementMasked(el, resolveMaskingConfig())).toBe(true);
  });

  it("does not mask an unrelated plain text field (negative case)", () => {
    const container = mount('<label for="make">Vehicle make</label><input id="make" value="Toyota" />');
    const el = container.querySelector("input")!;
    expect(isElementMasked(el, resolveMaskingConfig())).toBe(false);
  });

  it("allowSelectors overrides the smart-mode attribute heuristic for a non-unconditional field", () => {
    const container = mount('<input id="cvv" data-dp-allow value="123" />');
    const el = container.querySelector("input")!;
    const config = resolveMaskingConfig({ allowSelectors: ["[data-dp-allow]"] });
    // id="cvv" alone would otherwise trip the attribute heuristic; the explicit
    // allow-list wins since this isn't password/payment (which can never be overridden).
    expect(isElementMasked(el, config)).toBe(false);
  });

  it("allowSelectors overrides an explicit maskSelectors match", () => {
    const container = mount('<div class="secret" data-dp-allow>Toyota</div>');
    const el = container.querySelector("div")!;
    const config = resolveMaskingConfig({
      maskSelectors: [".secret"],
      allowSelectors: ["[data-dp-allow]"]
    });
    expect(isElementMasked(el, config)).toBe(false);
  });
});

describe("buildMaskTextFn / buildMaskInputFn", () => {
  it("masks a flagged element's full text", () => {
    const container = mount('<input type="password" value="hunter2" />');
    const el = container.querySelector("input")!;
    const maskInputFn = buildMaskInputFn(resolveMaskingConfig());
    expect(maskInputFn("hunter2", el)).toBe("●●●●●●●●");
  });

  it("scans an unflagged text node for embedded shapes", () => {
    const container = mount("<span>card 4111111111111111 on file</span>");
    const el = container.querySelector("span")!;
    const maskTextFn = buildMaskTextFn(resolveMaskingConfig());
    const result = maskTextFn("card 4111111111111111 on file", el);
    expect(result).not.toContain("4111111111111111");
    expect(result).toContain("card ");
  });

  it("leaves unrelated text untouched (negative case)", () => {
    const container = mount("<span>Standard coverage</span>");
    const el = container.querySelector("span")!;
    const maskTextFn = buildMaskTextFn(resolveMaskingConfig());
    expect(maskTextFn("Standard coverage", el)).toBe("Standard coverage");
  });
});

describe("computeBlockSelector", () => {
  it("joins configured maskSelectors", () => {
    expect(computeBlockSelector(resolveMaskingConfig({ maskSelectors: ["[data-dp-mask]", ".secret"] }))).toBe(
      "[data-dp-mask], .secret"
    );
  });

  it("returns undefined when no maskSelectors are configured", () => {
    expect(computeBlockSelector(resolveMaskingConfig())).toBeUndefined();
  });
});
