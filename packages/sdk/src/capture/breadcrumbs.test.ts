import { afterEach, describe, expect, it } from "vitest";
import { getAccessibleName } from "./breadcrumbs.js";

function mount(html: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  return container;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("getAccessibleName", () => {
  it("prefers aria-label over everything else", () => {
    const container = mount('<button aria-label="Close dialog">X</button>');
    const el = container.querySelector("button")!;
    expect(getAccessibleName(el)).toBe("Close dialog");
  });

  it("resolves aria-labelledby to the referenced element's text", () => {
    const container = mount(
      '<span id="lbl">Vehicle make</span><input aria-labelledby="lbl" />'
    );
    const el = container.querySelector("input")!;
    expect(getAccessibleName(el)).toBe("Vehicle make");
  });

  it("finds a <label for> associated with a form control by id", () => {
    const container = mount(
      '<label for="email">Email</label><input id="email" type="email" />'
    );
    const el = container.querySelector("input")!;
    expect(getAccessibleName(el)).toBe("Email");
  });

  it("finds a wrapping <label> when there is no id/for pairing", () => {
    const container = mount("<label>Full name<input type='text' /></label>");
    const el = container.querySelector("input")!;
    expect(getAccessibleName(el)).toBe("Full name");
  });

  it("falls back to placeholder for unlabeled form controls", () => {
    const container = mount('<input placeholder="Search…" />');
    const el = container.querySelector("input")!;
    expect(getAccessibleName(el)).toBe("Search…");
  });

  it("falls back to title when present", () => {
    const container = mount('<span title="Info tooltip"></span>');
    const el = container.querySelector("span")!;
    expect(getAccessibleName(el)).toBe("Info tooltip");
  });

  it("falls back to visible text content", () => {
    const container = mount("<button>Continue</button>");
    const el = container.querySelector("button")!;
    expect(getAccessibleName(el)).toBe("Continue");
  });

  it("truncates long text content to 80 chars with an ellipsis", () => {
    const longText = "a".repeat(200);
    const container = mount(`<button>${longText}</button>`);
    const el = container.querySelector("button")!;
    const name = getAccessibleName(el);
    expect(name.endsWith("…")).toBe(true);
    expect(name.length).toBe(81);
  });

  it("falls back to the lowercased tag name when nothing else is available", () => {
    const container = mount("<div></div>");
    const el = container.querySelector("div")!;
    expect(getAccessibleName(el)).toBe("div");
  });
});
