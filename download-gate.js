(function () {
  var SETUP = "https://github.com/sujanchandray/tigeraudioi-site/releases/download/v1.1.0/TigerAUDIOi-Setup.exe";
  var ZIP = "https://github.com/sujanchandray/tigeraudioi-site/releases/download/v1.1.0/TigerAUDIOi-portable.zip";
  var cfg = window.TIGER_DOWNLOAD || {};
  var params = new URLSearchParams(location.search);
  var portable = params.get("asset") === "portable";
  var assetUrl = portable ? ZIP : SETUP;
  var assetName = portable ? "portable" : "setup";

  var title = document.getElementById("download-title");
  var lede = document.getElementById("download-lede");
  var step1 = document.getElementById("gate-step-1");
  var step2 = document.getElementById("gate-step-2");
  var ready = document.getElementById("gate-ready");
  var statusEl = document.getElementById("gate-status");
  var nameInput = document.getElementById("gate-name");
  var emailInput = document.getElementById("gate-email");
  var codeInput = document.getElementById("gate-code");
  var direct = document.getElementById("btn-direct");
  var other = document.getElementById("btn-other");
  var challenge = "";
  var turnstileToken = "";
  var widgetId = null;

  function setStatus(msg, ok) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.className = "cta-status" + (msg ? (ok ? " ok" : " err") : "");
  }

  function configured() {
    return Boolean(cfg.turnstileSiteKey && cfg.workerUrl);
  }

  function startDownload() {
    if (portable) {
      title.textContent = "Portable ZIP is starting…";
      lede.textContent = "TigerAUDIOi portable for Windows. If nothing happens, use the button below.";
      direct.textContent = "Download portable ZIP";
      direct.href = ZIP;
      other.textContent = "Installer instead";
      other.href = "download.html";
    } else {
      title.textContent = "Your download is starting…";
      lede.textContent = "TigerAUDIOi Setup for Windows. If nothing happens, use the button below.";
      direct.textContent = "Download Setup.exe";
      direct.href = SETUP;
      other.textContent = "Portable ZIP instead";
      other.href = "download.html?asset=portable";
    }
    step1.hidden = true;
    step1.style.display = "none";
    step2.hidden = true;
    step2.style.display = "none";
    ready.hidden = false;
    ready.style.display = "flex";
    var frame = document.getElementById("dl-frame");
    if (frame) frame.src = assetUrl;
  }

  function renderTurnstile() {
    var host = document.getElementById("gate-turnstile");
    if (!host || !configured()) return;
    function mount() {
      if (!window.turnstile) {
        setTimeout(mount, 200);
        return;
      }
      widgetId = window.turnstile.render(host, {
        sitekey: cfg.turnstileSiteKey,
        callback: function (token) { turnstileToken = token; },
        "expired-callback": function () { turnstileToken = ""; },
        "error-callback": function () { turnstileToken = ""; }
      });
    }
    mount();
  }

  if (sessionStorage.getItem("tigeraudioi-download-ok") === "1") {
    startDownload();
    return;
  }

  if (!configured()) {
    setStatus("Download verification is not configured yet. Please try again later.", false);
  } else {
    renderTurnstile();
  }

  step1.addEventListener("submit", async function (e) {
    e.preventDefault();
    var name = (nameInput.value || "").trim();
    var email = (emailInput.value || "").trim();
    if (!name || name.split(/\s+/).length < 2) {
      setStatus("Please enter your full name.", false);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus("Please enter a valid email address.", false);
      return;
    }
    if (!configured()) {
      setStatus("Download verification is not configured yet. Please try again later.", false);
      return;
    }
    if (!turnstileToken) {
      setStatus("Please complete the human verification check.", false);
      return;
    }
    setStatus("Sending verification code…", true);
    try {
      var res = await fetch(cfg.workerUrl.replace(/\/$/, "") + "/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name,
          email: email,
          asset: assetName,
          turnstileToken: turnstileToken
        })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.challenge) {
        throw new Error(data.error || "Could not send the verification code.");
      }
      challenge = data.challenge;
      step1.hidden = true;
      step1.style.display = "none";
      step2.hidden = false;
      step2.style.display = "flex";
      codeInput.focus();
      setStatus("Enter the 6-digit code sent to your email.", true);
    } catch (err) {
      setStatus(err.message || "Could not send the verification code.", false);
      if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
      turnstileToken = "";
    }
  });

  step2.addEventListener("submit", async function (e) {
    e.preventDefault();
    var code = (codeInput.value || "").trim();
    if (!/^\d{6}$/.test(code)) {
      setStatus("Enter the 6-digit code from your email.", false);
      return;
    }
    setStatus("Checking code…", true);
    try {
      var res = await fetch(cfg.workerUrl.replace(/\/$/, "") + "/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge: challenge, code: code })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "That code is not valid.");
      }
      sessionStorage.setItem("tigeraudioi-download-ok", "1");
      startDownload();
    } catch (err) {
      setStatus(err.message || "That code is not valid.", false);
    }
  });

  document.getElementById("gate-back").addEventListener("click", function () {
    step2.hidden = true;
    step2.style.display = "none";
    step1.hidden = false;
    step1.style.display = "flex";
    challenge = "";
    setStatus("", true);
  });
})();
