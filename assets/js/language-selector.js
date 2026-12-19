(() => {
  document.addEventListener("change", (event) => {
    const select = event.target?.closest?.("select[data-language-select]");
    if (!select?.value) return;

    try {
      const current = new URL(window.location.href);
      const target = new URL(select.value, current.href);
      if (target.origin !== current.origin) return;

      current.searchParams.forEach((value, key) => {
        if (key !== "lang" && !target.searchParams.has(key)) {
          target.searchParams.append(key, value);
        }
      });
      if (!target.hash) target.hash = current.hash;
      if (target.href !== current.href) window.location.assign(target.href);
    } catch {
      window.location.href = select.value;
    }
  });
})();
