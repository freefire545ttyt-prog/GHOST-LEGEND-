(function(){
  const TOKEN_KEY = "gl_auth_token";
  let authMode = "login", me = null; window.GL_USER = null;

  const style = document.createElement("style");
  style.textContent = `
    #gl-prof-root{padding:12px 12px 96px;display:none}
    .gl-card{background:#141720;border:1px solid #2b303d;border-radius:18px;padding:16px;margin-bottom:12px;color:#fff}
    .gl-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
    .gl-tabs button{padding:10px;border-radius:12px;border:1px solid #2d3546;background:#1b202c;color:#cbd5e1;font-weight:800}
    .gl-tabs button.active{background:#f07b22;color:#fff;border-color:#f07b22}
    #gl-prof-root input{width:100%;padding:12px;margin:6px 0;border-radius:12px;border:1px solid #2d3546;background:#0d1017;color:#fff}
    .gl-btn-main{width:100%;padding:12px;margin-top:8px;border:none;border-radius:12px;background:linear-gradient(135deg,#f07b22,#d65a12);color:#fff;font-weight:900}
    .gl-wal{background:linear-gradient(135deg,#f07b22,#d65a12);border-radius:20px;padding:18px;color:#fff;margin-bottom:12px}
    .gl-wal-big{font-size:32px;font-weight:900;margin:6px 0 12px}
    .gl-split{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
    .gl-box{background:rgba(255,255,255,.16);border-radius:14px;padding:10px}
    .gl-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .gl-actions button{padding:11px;border-radius:12px;border:none;font-weight:800}
    .gl-seg{display:grid;grid-template-columns:repeat(3,1fr);background:#1b202c;padding:4px;border-radius:14px;margin-top:10px}
    .gl-seg button{background:none;border:none;color:#9aa3b2;padding:8px;border-radius:10px;font-weight:800}
    .gl-seg button.active{background:#f07b22;color:#fff}
    body.light-theme{background:#f4f5f7!important;color:#111827!important}
    body.light-theme .gl-card{background:#fff;border-color:#e5e7eb;color:#111827}
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "gl-prof-root";
  root.innerHTML = `
    <div id="glAuthBox" class="gl-card">
      <h3 style="color:#f5b400;margin:0 0 10px">/GHOST LEGEND অ্যাকাউন্ট</h3>
      <div class="gl-tabs">
        <button id="glTabLogin" class="active">লগইন</button>
        <button id="glTabReg">নতুন অ্যাকাউন্ট</button>
      </div>
      <input id="glName" placeholder="নাম (রেজিস্টারে)" style="display:none">
      <input id="glPhone" placeholder="মোবাইল নম্বর বা ইমেইল">
      <input id="glPass" type="password" placeholder="পাসওয়ার্ড">
      <button id="glAuthSubmit" class="gl-btn-main">লগইন করুন</button>
      <button id="glGoogleBtn" type="button" style="width:100%;padding:11px;margin-top:10px;border-radius:12px;border:1px solid #374151;background:#fff;color:#111827;font-weight:800;cursor:pointer">G Continue with Google</button><div id="glAuthMsg" style="margin-top:8px;color:#fbbf24;font-size:13px"></div>
    </div>
    <div id="glUserBox" style="display:none">
      <div class="gl-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div><b id="glUName" style="font-size:20px">Ghost</b><div style="font-size:12px;opacity:.8">ID #<span id="glUId">000</span></div></div>
          <button id="glLogoutBtn" style="padding:8px 12px;border-radius:10px;border:none;background:#7f1d1d;color:#fff">লগআউট</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin-top:14px">
          <div><b id="glPlayed">0</b><div style="font-size:11px;opacity:.75">PLAYED</div></div>
          <div><b id="glKills">0</b><div style="font-size:11px;opacity:.75">KILLS</div></div>
          <div><b id="glWon">৳ 0</b><div style="font-size:11px;opacity:.75">WON</div></div>
        </div>
      </div>
      <div class="gl-wal">
        <div style="font-size:12px;font-weight:700">TOTAL BALANCE</div>
        <div id="glTotal" class="gl-wal-big">৳ 0</div>
        <div class="gl-split">
          <div class="gl-box"><small>Deposit</small><div id="glDep">৳ 0</div></div>
          <div class="gl-box"><small>Withdrawable</small><div id="glWd">৳ 0</div></div>
        </div>
        <div class="gl-actions">
          <button id="glAddBtn" style="background:#fff;color:#d65a12">+ Add Money</button>
          <button id="glWdBtn" style="background:rgba(0,0,0,.2);color:#fff;border:1px solid rgba(255,255,255,.4)">↑ Withdraw</button>
        </div>
      </div>
      <div class="gl-card">
        <b>Appearance</b>
        <div class="gl-seg">
          <button data-th="light">Light</button>
          <button data-th="dark">Dark</button>
          <button data-th="auto" class="active">Auto</button>
        </div>
        <div style="margin-top:12px;font-size:12px"><a href="/admin.html" style="color:#f5b400">Admin Panel (/admin.html)</a></div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const getToken = () => localStorage.getItem(TOKEN_KEY) || "";
  const setToken = t => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

  function setMode(m){
    authMode = m;
    document.getElementById("glTabLogin").classList.toggle("active", m==="login");
    document.getElementById("glTabReg").classList.toggle("active", m==="register");
    document.getElementById("glName").style.display = m==="register" ? "block" : "none";
    document.getElementById("glAuthSubmit").textContent = m==="register" ? "অ্যাকাউন্ট তৈরি করুন" : "লগইন করুন";
  }

  function render(){
    const a = document.getElementById("glAuthBox"), u = document.getElementById("glUserBox");
    if(!me){ a.style.display="block"; u.style.display="none"; return; }
    a.style.display="none"; u.style.display="block";
    document.getElementById("glUName").textContent = me.name;
    document.getElementById("glUId").textContent = me.id;
    document.getElementById("glPlayed").textContent = me.played || 0;
    document.getElementById("glKills").textContent = me.kills || 0;
    document.getElementById("glWon").textContent = "৳ " + (me.won || 0);
    const dep = Number(me.deposit||0), wd = Number(me.withdrawable||0);
    document.getElementById("glTotal").textContent = "৳ " + (dep+wd);
    document.getElementById("glDep").textContent = "৳ " + dep;
    document.getElementById("glWd").textContent = "৳ " + wd;
  }

  async function loadMe(){
    const t = getToken();
    if(!t){ me = null; window.GL_USER = null; render(); return; }
    const r = await fetch("/api/auth/me", { headers:{ Authorization:"Bearer "+t } }).catch(()=>null);
    if(!r || !r.ok){ setToken(""); me = null; window.GL_USER = null; render(); return; }
    me = (await r.json()).user; render();
  }

  document.getElementById("glTabLogin").onclick = () => setMode("login");
  document.getElementById("glTabReg").onclick = () => setMode("register");
  document.getElementById("glAuthSubmit").onclick = async () => {
    const body = {
      phone: document.getElementById("glPhone").value.trim(),
      password: document.getElementById("glPass").value,
      name: document.getElementById("glName").value.trim(),
      uid: ""
    };
    const r = await fetch(authMode==="register"?"/api/auth/register":"/api/auth/login", {
      method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body)
    });
    const j = await r.json().catch(()=>({}));
    if(!r.ok){ document.getElementById("glAuthMsg").textContent = (j.message || "ব্যর্থ") + " (" + r.status + ")"; return; }
    setToken(j.token); me = j.user; window.GL_USER = me; render();
  };
  document.getElementById("glLogoutBtn").onclick = async () => {
    const t = getToken();
    if(t) await fetch("/api/auth/logout",{method:"POST",headers:{Authorization:"Bearer "+t}}).catch(()=>{});
    setToken(""); me = null; window.GL_USER = null; render();
  };
  async function reqWallet(type){
    if(!me) return alert("আগে লগইন করুন");
    const amount = Number(prompt(type==="deposit"?"কত টাকা Add Money করবেন?":"কত টাকা Withdraw করবেন?","50")||0);
    if(!amount||amount<=0) return;
    const method = prompt("মেথড (bKash / Nagad / Rocket):","bKash")||"bKash";
    const trx = prompt(type==="deposit"?"TrxID লিখুন:":"আপনার নম্বর লিখুন:", type==="deposit"?"":me.phone)||"";
    const r = await fetch("/api/wallet/request",{
      method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+getToken()},
      body: JSON.stringify({type,amount,method,trx})
    });
    const j = await r.json().catch(()=>({}));
    alert(j.message||"সম্পন্ন");
    if(r.ok){ me = j.user; window.GL_USER = me; render(); }
  }
  document.getElementById("glAddBtn").onclick = () => reqWallet("deposit");
  document.getElementById("glWdBtn").onclick = () => reqWallet("withdraw");

  function applyTheme(mode){
    localStorage.setItem("gl_theme", mode);
    document.querySelectorAll(".gl-seg button").forEach(b=>b.classList.toggle("active", b.dataset.th===mode));
    const isLight = mode==="light" || (mode==="auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
    document.body.classList.toggle("light-theme", isLight);
  }
  document.querySelectorAll(".gl-seg button").forEach(b=>b.onclick=()=>applyTheme(b.dataset.th));
  applyTheme(localStorage.getItem("gl_theme") || "auto");

  function toggleRoot(show){
    root.style.display = show ? "block" : "none";
    document.querySelectorAll("[id^='tab-']").forEach(el=>{
      if(el.id !== "tab-profile") el.style.display = show ? "none" : "";
    });
    const oldProf = document.getElementById("tab-profile");
    if(oldProf) oldProf.style.display = "none";
    if(show) loadMe();
  }

  document.addEventListener("click", function(e){
    const btn = e.target.closest("button,a");
    if(!btn || btn.closest("#gl-prof-root")) return;
    const txt = (btn.textContent||"").trim();
    if(txt.includes("প্রোফাইল") || txt === "Profile") setTimeout(()=>toggleRoot(true), 50);
    else if(btn.closest("nav") || btn.closest(".bottom-nav") || btn.closest("footer")) setTimeout(()=>toggleRoot(false), 50);
  }, true);

  (function(){
    const gBtn = document.getElementById("glGoogleBtn");
    if (!gBtn) return;
    const clientId = window.GL_GOOGLE_CLIENT_ID || "";
    function initGis(){
      if (!window.google || !google.accounts || !google.accounts.id || !clientId) return;
      google.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp) => {
          const r = await fetch("/api/auth/google", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ credential: resp.credential })
          });
          const j = await r.json().catch(()=>({}));
          const msg = document.getElementById("glAuthMsg");
          if (!r.ok) { if (msg) msg.textContent = j.message || "Google লগইন ব্যর্থ"; return; }
          localStorage.setItem("gl_auth_token", j.token);
          location.reload();
        }
      });
    }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = initGis;
    document.head.appendChild(s);

    gBtn.addEventListener("click", () => {
      const msg = document.getElementById("glAuthMsg");
      if (!clientId) {
        if (msg) msg.textContent = "Google Client ID সেট করা নেই (লাইভ HTTPS ডোমেইন ও Client ID লাগবে)";
        return;
      }
      if (window.google && google.accounts && google.accounts.id) {
        google.accounts.id.prompt();
      }
    });
  })();
  
})();
