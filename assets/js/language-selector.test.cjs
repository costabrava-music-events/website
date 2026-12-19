const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const selectorScript = readFileSync("assets/js/language-selector.js", "utf8");

function runChange(currentUrl, selectedRoute) {
  let changeHandler;
  const select = {
    value: selectedRoute,
    closest: (selector) => selector === "select[data-language-select]" ? select : null,
  };
  const location = {
    href: currentUrl,
    assign: (url) => { location.assigned = url; },
  };
  vm.runInNewContext(selectorScript, {
    URL,
    document: { addEventListener: (name, handler) => { if (name === "change") changeHandler = handler; } },
    window: { location },
  });
  changeHandler({ target: select });
  return location;
}

test("language selection navigates to the matching route and preserves tracking and hash", () => {
  const location = runChange(
    "https://costabravamusicevents.com/es/dj-bodas-costa-brava.html?utm_source=campaign&lang=es#contacto",
    "/ca/dj-bodas-costa-brava.html",
  );

  assert.equal(
    location.assigned,
    "https://costabravamusicevents.com/ca/dj-bodas-costa-brava.html?utm_source=campaign#contacto",
  );
});

test("language selector ignores destinations outside the current site", () => {
  const location = runChange("https://costabravamusicevents.com/", "https://example.com/");
  assert.equal(location.assigned, undefined);
});
