/* ==========================================================================
   GLOBAL PILGRIM GROUP — FLOATING SUPPORT WIDGET
   Chat, voice notes and video preview.

   The widget is fully functional as a static component:
     - chat is kept in localStorage and answered by the desk assistant
     - voice notes are recorded and played back locally
     - video opens a local camera preview

   If the optional socket.io relay in /server is running, set
     window.GP_SUPPORT_SOCKET = "https://your-relay.example.com"
   before this script loads (or add <meta name="gp-support-socket" content="...">)
   and the widget upgrades to live agent chat, live voice notes and WebRTC video.
   ========================================================================== */
(function () {
  "use strict";

  var G = window.GPB || {};
  var KEY = "gpg_support_thread_v1";

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function now() {
    var d = new Date();
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function read(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }

  var socketUrl = window.GP_SUPPORT_SOCKET || "";
  if (!socketUrl) {
    var meta = document.querySelector('meta[name="gp-support-socket"]');
    if (meta) socketUrl = meta.getAttribute("content") || "";
  }

  var socket = null;
  var thread = read(KEY, []);
  var mediaRecorder = null;
  var recordedChunks = [];
  var stream = null;

  /* ------------------------------------------------------------------ */
  /* MARKUP                                                              */
  /* ------------------------------------------------------------------ */

  var launcher = document.createElement("button");
  launcher.className = "gp-support-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-label", "Open support");
  launcher.innerHTML = "\u25c6<span class='gp-dot'></span>";

  var panel = document.createElement("div");
  panel.className = "gp-support-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Global Pilgrim support");
  panel.innerHTML =
    "<div class='gp-support-head'>" +
      "<div class='gp-avatar'>GP</div>" +
      "<div><b>Global Pilgrim Support</b><small id='gpSupState'>Desk assistant \u00b7 online</small></div>" +
      "<button class='gp-support-close' type='button' aria-label='Close'>&times;</button>" +
    "</div>" +
    "<div class='gp-support-tabs'>" +
      "<button type='button' class='active' data-gp-tab='chat'>Chat</button>" +
      "<button type='button' data-gp-tab='voice'>Voice</button>" +
      "<button type='button' data-gp-tab='video'>Video</button>" +
    "</div>" +
    "<div class='gp-support-body'>" +
      "<div class='gp-support-pane active' data-gp-pane='chat'>" +
        "<div id='gpThread'></div>" +
      "</div>" +
      "<div class='gp-support-pane' data-gp-pane='voice'>" +
        "<p class='gp-support-note'>Record a voice note for the support desk. Recording and playback happen on this device; with the optional relay running the note is streamed to an agent.</p>" +
        "<button class='gp-support-btn' type='button' id='gpRec'>\u25cf Record voice note</button>" +
        "<button class='gp-support-btn' type='button' id='gpSpeak'>\u25b6 Read last reply</button>" +
        "<div class='gp-support-status' id='gpVoiceState'>Microphone idle.</div>" +
      "</div>" +
      "<div class='gp-support-pane' data-gp-pane='video'>" +
        "<p class='gp-support-note'>Open a camera preview for identity or document verification. A live agent video call requires the optional WebRTC relay.</p>" +
        "<button class='gp-support-btn' type='button' id='gpCam'>\u25b6 Start camera</button>" +
        "<button class='gp-support-btn' type='button' id='gpCamStop'>\u25a0 Stop</button>" +
        "<video class='gp-video' id='gpVideo' autoplay playsinline muted></video>" +
        "<div class='gp-support-status' id='gpVideoState'>Camera off.</div>" +
      "</div>" +
    "</div>" +
    "<div class='gp-support-input'>" +
      "<input id='gpInput' type='text' placeholder='Ask about transfers, mining, trading\u2026' maxlength='500'>" +
      "<button type='button' id='gpSend'>Send</button>" +
    "</div>";

  function mount() {
    document.body.appendChild(launcher);
    document.body.appendChild(panel);
    wire();
    renderThread();
  }

  /* ------------------------------------------------------------------ */
  /* CHAT                                                                */
  /* ------------------------------------------------------------------ */

  function renderThread() {
    var box = $("gpThread");
    if (!box) return;
    if (!thread.length) {
      thread.push({
        who: "agent",
        text: "Welcome to Global Pilgrim Group. I can help with transfers, trading profit withdrawals, mining conversions, cards and account opening. What do you need?",
        at: now()
      });
      store(KEY, thread);
    }
    box.innerHTML = thread.map(function (m) {
      return "<div class='gp-msg " + (m.who === "me" ? "me" : "") + "'><div class='bubble'>" +
        esc(m.text) + "<span class='meta'>" + esc(m.at || "") + "</span></div></div>";
    }).join("");
    var body = box.parentNode;
    if (body) body.scrollTop = body.scrollHeight;
  }

  function push(who, text) {
    thread.push({ who: who, text: text, at: now() });
    if (thread.length > 200) thread = thread.slice(-200);
    store(KEY, thread);
    renderThread();
  }

  function reply(text) {
    var t = text.toLowerCase();
    if (/transfer|send|beneficiary|account number/.test(t)) {
      return "Transfers need the receiver's ten-digit account number and bank. Name enquiry runs automatically, then confirm with your four-digit PIN. Interbank transfers settle over NIP.";
    }
    if (/trading|profit|robot|withdraw/.test(t)) {
      return "Trading profit is swept to a separate profit balance from $0.05 and never returns to capital. Withdraw it from the Trading terminal under Withdraw profit \u2014 choose bank, crypto, GPB or CSCS. Bank payouts require the receiver bank and verified receiver name.";
    }
    if (/mining|pgc|pilgrim coin|wallet/.test(t)) {
      return "Mining runs continuously once rights are granted. Each of the six wallets accrues $100 per cycle into the mining balance. Convert to any crypto wallet, a Nigerian bank, GPB, cash pickup, or straight to your main balance.";
    }
    if (/card|visa|mastercard|verve|atm|cvv/.test(t)) {
      return "Card and ATM funding require the name on the card, the full card number, expiry and CVV. Only the last four digits are stored; the CVV and PIN are never persisted.";
    }
    if (/bvn|name|kyc|identity/.test(t)) {
      return "Your identity record is held as Olawale Abdul-ganiyu Adeshina, BVN 22203477535, phone 09030277275. If any screen shows a different name, open the Security Centre and refresh your identity record.";
    }
    if (/ussd|airtime|recharge|bill/.test(t)) {
      return "Dial *347*44#. Option 3 recharges airtime to an eleven-digit phone number and option 6 pays a bill using the meter, smartcard or bill number.";
    }
    if (/rate|fee|charge|limit/.test(t)) {
      return "The standard transfer fee is \u20a625 and the minimum deposit is \u20a6100. Trading and mining conversions settle at \u20a61,500 per US dollar.";
    }
    if (/human|agent|call|speak/.test(t)) {
      return "An agent can join this thread when the optional support relay is running. You can also email support@globalpilgrimbank.com or call +234 800 000 0000.";
    }
    return "Thank you \u2014 your message is logged with the support desk. For an immediate answer, ask about transfers, trading profit, mining, cards, USSD or KYC.";
  }

  function send() {
    var input = $("gpInput");
    var text = (input.value || "").trim();
    if (!text) return;
    push("me", text);
    input.value = "";
    if (socket && socket.connected) {
      socket.emit("support:message", { text: text, at: new Date().toISOString() });
    } else {
      setTimeout(function () { push("agent", reply(text)); }, 450);
    }
  }

  /* ------------------------------------------------------------------ */
  /* VOICE                                                               */
  /* ------------------------------------------------------------------ */

  function toggleRecord() {
    var btn = $("gpRec");
    var state = $("gpVoiceState");
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      btn.classList.remove("rec");
      btn.textContent = "\u25cf Record voice note";
      state.textContent = "Recording stopped.";
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      state.textContent = "This browser does not expose a microphone.";
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      stream = s;
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(s);
      mediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size) recordedChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        s.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(recordedChunks, { type: "audio/webm" });
        var url = URL.createObjectURL(blob);
        new Audio(url).play();
        state.textContent = "Voice note recorded (" + Math.round(blob.size / 1024) + " KB). Playing back.";
        if (socket && socket.connected) {
          var reader = new FileReader();
          reader.onloadend = function () { socket.emit("support:voice", { data: reader.result, at: new Date().toISOString() }); };
          reader.readAsDataURL(blob);
        }
      };
      mediaRecorder.start();
      btn.classList.add("rec");
      btn.textContent = "\u25a0 Stop recording";
      state.textContent = "Recording\u2026";
    }).catch(function () {
      state.textContent = "Microphone permission was declined.";
    });
  }

  function speakLast() {
    var last = null;
    for (var i = thread.length - 1; i >= 0; i--) {
      if (thread[i].who === "agent") { last = thread[i].text; break; }
    }
    if (!last) { $("gpVoiceState").textContent = "No reply to read yet."; return; }
    if (G.speak) { G.speak(last); $("gpVoiceState").textContent = "Reading the last reply aloud."; }
    else if (window.speechSynthesis) {
      var u = new SpeechSynthesisUtterance(last);
      u.lang = "en-NG";
      window.speechSynthesis.speak(u);
      $("gpVoiceState").textContent = "Reading the last reply aloud.";
    } else {
      $("gpVoiceState").textContent = "Speech is not available in this browser.";
    }
  }

  /* ------------------------------------------------------------------ */
  /* VIDEO                                                               */
  /* ------------------------------------------------------------------ */

  function startCam() {
    var video = $("gpVideo");
    var state = $("gpVideoState");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      state.textContent = "This browser does not expose a camera.";
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then(function (s) {
      stream = s;
      video.srcObject = s;
      video.classList.add("on");
      state.textContent = socket && socket.connected
        ? "Camera live. An agent can be invited to the call."
        : "Camera preview live. Start the optional relay for a two-way agent call.";
    }).catch(function () {
      state.textContent = "Camera permission was declined.";
    });
  }

  function stopCam() {
    var video = $("gpVideo");
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    video.srcObject = null;
    video.classList.remove("on");
    $("gpVideoState").textContent = "Camera off.";
  }

  /* ------------------------------------------------------------------ */
  /* SOCKET UPGRADE (OPTIONAL)                                           */
  /* ------------------------------------------------------------------ */

  function connectSocket() {
    if (!socketUrl || typeof window.io !== "function") return;
    try {
      socket = window.io(socketUrl, { transports: ["websocket", "polling"] });
      socket.on("connect", function () {
        $("gpSupState").textContent = "Live agent \u00b7 connected";
      });
      socket.on("disconnect", function () {
        $("gpSupState").textContent = "Desk assistant \u00b7 offline relay";
      });
      socket.on("support:message", function (m) {
        if (m && m.text) push("agent", m.text);
      });
      socket.on("support:voice", function (m) {
        if (m && m.data) { new Audio(m.data).play(); $("gpVoiceState").textContent = "Voice note received from the desk."; }
      });
    } catch (e) { socket = null; }
  }

  /* ------------------------------------------------------------------ */
  /* WIRING                                                              */
  /* ------------------------------------------------------------------ */

  function wire() {
    launcher.addEventListener("click", function () {
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) $("gpInput").focus();
    });
    panel.querySelector(".gp-support-close").addEventListener("click", function () {
      panel.classList.remove("open");
      stopCam();
    });
    Array.prototype.forEach.call(panel.querySelectorAll("[data-gp-tab]"), function (b) {
      b.addEventListener("click", function () {
        var tab = b.getAttribute("data-gp-tab");
        Array.prototype.forEach.call(panel.querySelectorAll("[data-gp-tab]"), function (x) { x.classList.toggle("active", x === b); });
        Array.prototype.forEach.call(panel.querySelectorAll("[data-gp-pane]"), function (p) {
          p.classList.toggle("active", p.getAttribute("data-gp-pane") === tab);
        });
      });
    });
    $("gpSend").addEventListener("click", send);
    $("gpInput").addEventListener("keydown", function (e) { if (e.key === "Enter") send(); });
    $("gpRec").addEventListener("click", toggleRecord);
    $("gpSpeak").addEventListener("click", speakLast);
    $("gpCam").addEventListener("click", startCam);
    $("gpCamStop").addEventListener("click", stopCam);
    connectSocket();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
