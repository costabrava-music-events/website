import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bindSavedQuotesToggle } from "./saved-quotes-toggle.mjs";

test("the editor connects the accessible toggle to the saved-quotes content", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("./app.js", import.meta.url), "utf8");

  assert.match(html, /id="toggleSavedQuotes"[^>]*aria-expanded="false"[^>]*aria-controls="savedQuotesContent"/);
  assert.match(html, /id="savedQuotesToggleLabel">Mostrar</);
  assert.match(html, /id="savedQuotesContent"[^>]*hidden[^>]*>[\s\S]*id="quotesSummary"[\s\S]*id="quoteSearch"[\s\S]*id="quotesList"/);
  assert.match(app, /bindSavedQuotesToggle\s*\(\s*\$\("#toggleSavedQuotes"\),\s*\$\("#savedQuotesContent"\),\s*\$\("#savedQuotesToggleLabel"\),\s*\$\("\.saved-quotes-toggle-icon"\)/);
});

class TestButton {
  constructor() {
    this.attributes = new Map([["aria-expanded", "true"]]);
  }

  addEventListener(type, handler) {
    assert.equal(type, "click");
    this.clickHandler = handler;
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  click() {
    this.clickHandler({ currentTarget: this });
  }
}

test("folding and reopening saved quotes preserves the current editor state", () => {
  const button = new TestButton();
  const content = { hidden: false };
  const label = { textContent: "Minimizar" };
  const icon = { textContent: "▾" };
  const editorState = {
    selectedQuoteId: "quote-123",
    clientName: "Client in progress",
    notes: "Unsaved change",
  };
  const expectedEditorState = { ...editorState };

  bindSavedQuotesToggle(button, content, label, icon);
  button.click();

  assert.equal(content.hidden, true);
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(label.textContent, "Mostrar");
  assert.equal(icon.textContent, "▸");
  assert.deepEqual(editorState, expectedEditorState);

  button.click();

  assert.equal(content.hidden, false);
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.equal(label.textContent, "Minimizar");
  assert.equal(icon.textContent, "▾");
  assert.deepEqual(editorState, expectedEditorState);
});
