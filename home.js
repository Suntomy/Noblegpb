/* Global Pilgrim Group — cover page behaviour */
(function () {
  "use strict";

  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  var markets = [
    { s: "BTC/USDT", p: 97412.55, c: 1.82 },
    { s: "ETH/USDT", p: 3418.20, c: -0.64 },
    { s: "PGC/USDT", p: 12.48, c: 4.31 },
    { s: "EUR/USD", p: 1.0872, c: 0.14 },
    { s: "XAU/USD", p: 2648.90, c: 0.52 },
    { s: "SPX500", p: 5842.10, c: 0.31 },
    { s: "AAPL", p: 246.18, c: -0.22 },
    { s: "NSENG", p: 98421.60, c: 0.87 },
    { s: "GBP/USD", p: 1.2714, c: -0.09 },
    { s: "BRENT", p: 78.42, c: 1.12 }
  ];

  var track = document.getElementById("tickerTrack");

  function render() {
    if (!track) return;
    var html = markets.concat(markets).map(function (m) {
      var up = m.c >= 0;
      var price = m.p >= 1000 ? m.p.toLocaleString("en-US", { maximumFractionDigits: 2 }) : m.p.toFixed(4);
      return '<div class="tick"><span class="muted">' + m.s + '</span><b>' + price + '</b>' +
        '<span class="' + (up ? "up" : "down") + '">' + (up ? "▲" : "▼") + " " + Math.abs(m.c).toFixed(2) + '%</span></div>';
    }).join("");
    track.innerHTML = html;
  }

  render();

  setInterval(function () {
    markets.forEach(function (m) {
      var drift = (Math.random() - 0.49) * (m.p * 0.0016);
      m.p = Math.max(0.0001, m.p + drift);
      m.c = Math.max(-9.9, Math.min(9.9, m.c + (Math.random() - 0.5) * 0.08));
    });
    render();
  }, 6000);

  /* Reveal-on-scroll for cards */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.style.opacity = "1";
          entry.target.style.transform = "none";
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll(".feature, .section-card").forEach(function (el) {
      el.style.opacity = "0";
      el.style.transform = "translateY(14px)";
      el.style.transition = "opacity .5s ease, transform .5s ease";
      io.observe(el);
    });
  }
})();
