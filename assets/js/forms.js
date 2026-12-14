
/* Costa Brava Music Events — public contact form delivery */
(() => {
  const isFormspreeForm = (form) => {
    try {
      const url = new URL(form.getAttribute("action") || "", window.location.href);
      return url.hostname === "formspree.io" && url.pathname.startsWith("/f/");
    } catch (_error) {
      return false;
    }
  };

  const setFormStatus = (form, message) => {
    const status = form.querySelector("[data-form-status]");
    if (status) status.textContent = message;
  };

  const formMessage = (form, name, fallback) => form.dataset[`form${name}`] || fallback;

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !isFormspreeForm(form)) return;
    if (typeof window.fetch !== "function") return;
    event.preventDefault();

    if (form.dataset.formspreeSubmitting === "true") return;
    form.dataset.formspreeSubmitting = "true";

    const submitButton = form.querySelector("button[type='submit'], input[type='submit']");
    if (submitButton) submitButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    setFormStatus(form, formMessage(form, "Sending", "Enviando..."));

    const action = form.getAttribute("action") || "";
    const formData = new FormData(form);
    window.fetch(action, {
      method: (form.getAttribute("method") || "POST").toUpperCase(),
      body: formData,
      headers: { Accept: "application/json" },
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Formspree request failed: ${response.status}`);
        setFormStatus(form, formMessage(form, "Success", "Gracias. Hemos recibido tu mensaje."));
        form.dispatchEvent(new CustomEvent("cbme:lead", {
          bubbles: true,
          detail: { formData },
        }));
        form.reset();
      })
      .catch(() => {
        setFormStatus(form, formMessage(form, "Error", "No se ha podido enviar el mensaje. Inténtalo de nuevo."));
      })
      .finally(() => {
        delete form.dataset.formspreeSubmitting;
        if (submitButton) submitButton.disabled = false;
        form.removeAttribute("aria-busy");
      });
  });
})();
