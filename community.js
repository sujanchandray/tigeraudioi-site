(function () {
  const FORMSPREE = "https://formspree.io/f/xqpkryrn";
  const SITE_URL = "https://sujanchandray.github.io/tigeraudioi-site/";
  const form = document.getElementById("cta-form");
  const step1 = document.getElementById("cta-step-1");
  const step2 = document.getElementById("cta-step-2");
  const statusEl = document.getElementById("cta-status");
  const nameInput = document.getElementById("cta-name");
  const emailInput = document.getElementById("cta-email");
  const messageInput = document.getElementById("cta-message");

  function setStatus(msg, ok) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.className = "cta-status" + (msg ? (ok ? " ok" : " err") : "");
  }

  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      const name = (nameInput && nameInput.value || "").trim();
      const email = (emailInput && emailInput.value || "").trim();
      if (!name || !email) {
        setStatus("Please enter your first name and email.", false);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setStatus("Please enter a valid email address.", false);
        return;
      }

      // First Continue: reveal message step
      if (step2 && step2.hidden) {
        step2.hidden = false;
        if (messageInput) messageInput.focus();
        setStatus("Add your suggestion, compliment, or review, then submit.", true);
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.textContent = "Submit to Community";
        return;
      }

      const message = (messageInput && messageInput.value || "").trim();
      if (!message) {
        setStatus("Please write a short message before submitting.", false);
        return;
      }

      setStatus("Sending…", true);
      try {
        const res = await fetch(FORMSPREE, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name,
            email: email,
            message: message,
            product: "TigerAUDIOi",
            _subject: "TigerAUDIOi community feedback"
          })
        });
        if (!res.ok) throw new Error("submit failed");
        form.reset();
        if (step2) step2.hidden = true;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.textContent = "Continue";
        setStatus("Thank you — your message was sent.", true);
      } catch (_) {
        setStatus("Could not send right now. Email sujanray@ymail.com instead.", false);
      }
    });
  }

  document.querySelectorAll("[data-share]").forEach(function (el) {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      const kind = el.getAttribute("data-share");
      const text = encodeURIComponent("TigerAUDIOi — record Windows system audio and optional live transcripts");
      const url = encodeURIComponent(SITE_URL);
      let href = SITE_URL;
      if (kind === "linkedin") {
        href = "https://www.linkedin.com/sharing/share-offsite/?url=" + url;
      } else if (kind === "facebook") {
        href = "https://www.facebook.com/sharer/sharer.php?u=" + url + "&quote=" + text;
      }
      window.open(href, "_blank", "noopener,noreferrer");
    });
  });
})();
