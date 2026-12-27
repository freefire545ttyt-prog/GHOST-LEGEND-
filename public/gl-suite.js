(function () {
  if (window.__GL_SUITE_LOADED) return;
  window.__GL_SUITE_LOADED = true;

  const style = document.createElement("style");
  style.textContent = `
    #glMaintBanner{display:none;background:#7f1d1d;color:#fecaca;padding:8px 12px;font-size:13px;text-align:center;font-weight:700;position:sticky;top:0;z-index:9999}
    #glSuiteBar{max-width:960px;margin:12px auto;padding:12px;background:#121622;border:1px solid #262e42;border-radius:14px;color:#e2e8f0;font-size:13px}
    .gl-pay-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}
    .gl-pay-btn{padding:8px 6px;border-radius:8px;border:1px solid #334155;background:#0b0f19;color:#fff;font-weight:700;cursor:pointer}
    .gl-pay-btn.active{border-color:#f5b400;background:#29210c;color:#fde68a}
    .gl-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
    .gl-inp{flex:1;min-width:120px;padding:8px 10px;border-radius:8px;border:1px solid #334155;background:#0b0f19;color:#fff}
    .gl-act{padding:8px 12px;border-radius:8px;border:none;background:#f5b400;color:#0b0f19;font-weight:800;cursor:pointer}
  `;
  document.head.appendChild(style);

  const banner = document.createElement("div");
  banner.id = "glMaintBanner";
  document.body.prepend(banner);

  const box = document.createElement("section");
  box.id = "glSuiteBar";
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <b style="color:#f5b400">GHOST LEGEND Wallet & Hub</b>
      <span id="glNoticeCount" style="background:#1e293b;padding:3px 8px;border-radius:999px;font-size:12px">Notices: 0</span>
    </div>
    <div class="gl-pay-grid" id="glPayGrid"></div>
    <div id="glPayInfo" style="color:#94a3b8;font-size:12px"></div>
    <div class="gl-row">
      <input id="glPromoInput" class="gl-inp" placeholder="Promo Code (e.g. WELCOME10)" />
      <button type="button" class="gl-act" id="glPromoBtn">Apply</button>
      <input id="glRefInput" class="gl-inp" placeholder="Referral Code (e.g. GL1)" />
      <button type="button" class="gl-act" id="glRefBtn">Claim Ref</button>
    </div>
    <div id="glSuiteMsg" style="margin-top:6px;color:#86efac"></div>
    <div id="glLeaderBox" style="margin-top:8px"></div>
  `;
  document.body.appendChild(box);

  let selectedMethod = "bkash";
  const token = () => localStorage.getItem("gl_token") || localStorage.getItem("token") || "";

  async function initSuite() {
    try {
      const m = await (await fetch("/api/settings/maintenance")).json();
      if (m.maintenance) {
        banner.style.display = "block";
        banner.textContent = "মেইনটেন্যান্স মোড চালু: " + (m.message || "কিছুক্ষণ পর চেষ্টা করুন।");
      }
    } catch (_) {}

    try {
      const pm = await (await fetch("/api/wallet/methods")).json();
      const methods = pm.depositMethods || [];
      const grid = document.getElementById("glPayGrid");
      const info = document.getElementById("glPayInfo");
      const renderInfo = (item) => {
        if (!item) return;
        info.innerHTML = `Send Money (${item.name}): <b style="color:#fff">${item.number || "01616815511"}</b> <button type="button" id="glCopyNum" style="margin-left:6px;padding:2px 7px;border-radius:6px;border:none;background:#334155;color:#fff;cursor:pointer">Copy</button> · Limit: ${item.min}-${item.max}৳`;
        const cp = document.getElementById("glCopyNum");
        if (cp) cp.onclick = () => navigator.clipboard && navigator.clipboard.writeText(item.number || "01616815511");
      };
      grid.innerHTML = methods.map((item, i) => `<button type="button" class="gl-pay-btn ${i === 0 ? "active" : ""}" data-id="${item.id}">${item.name}</button>`).join("");
      if (methods[0]) { selectedMethod = methods[0].id; renderInfo(methods[0]); }
      grid.querySelectorAll(".gl-pay-btn").forEach((btn) => {
        btn.onclick = () => {
          grid.querySelectorAll(".gl-pay-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          selectedMethod = btn.dataset.id;
          const found = methods.find((x) => x.id === selectedMethod);
          renderInfo(found);
        };
      });
      window.GL_SELECTED_PAY_METHOD = () => selectedMethod;
    } catch (_) {}

    try {
      const n = await (await fetch("/api/notifications")).json();
      const list = n.notices || [];
      document.getElementById("glNoticeCount").textContent = "Notices: " + list.length;
    } catch (_) {}

    try {
      const lb = await (await fetch("/api/leaderboard")).json();
      const top = (lb.leaderboard || []).slice(0, 5);
      if (top.length) {
        document.getElementById("glLeaderBox").innerHTML =
          "<b style='color:#fde68a'>Top Players:</b> " +
          top.map((u, idx) => `#${idx + 1} ${u.name} (${u.won}W / ${u.kills}K)`).join(" · ");
      }
    } catch (_) {}
  }

  document.getElementById("glPromoBtn").onclick = async () => {
    const code = document.getElementById("glPromoInput").value.trim();
    const r = await fetch("/api/promo/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() },
      body: JSON.stringify({ code })
    });
    const j = await r.json().catch(() => ({}));
    document.getElementById("glSuiteMsg").textContent = j.message || "Done";
  };

  document.getElementById("glRefBtn").onclick = async () => {
    const code = document.getElementById("glRefInput").value.trim();
    const r = await fetch("/api/referral/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() },
      body: JSON.stringify({ code })
    });
    const j = await r.json().catch(() => ({}));
    document.getElementById("glSuiteMsg").textContent = j.message || "Done";
  };

  initSuite();
})();
