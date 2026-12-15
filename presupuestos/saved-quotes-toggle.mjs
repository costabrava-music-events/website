export function bindSavedQuotesToggle(button, content, label, icon) {
  button.addEventListener("click", (event) => {
    const isExpanded = event.currentTarget.getAttribute("aria-expanded") === "true";
    const nextExpanded = !isExpanded;

    button.setAttribute("aria-expanded", String(nextExpanded));
    label.textContent = nextExpanded ? "Minimizar" : "Mostrar";
    icon.textContent = nextExpanded ? "▾" : "▸";
    content.hidden = !nextExpanded;
  });
}
