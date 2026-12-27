(function(){if(!location.pathname.includes("admin")||window.__GL_ADM_APP)return;window.__GL_ADM_APP=1;
const css=document.createElement("style");
css.textContent=`
body.gl-app-admin{padding-bottom:78px!important;background:#090d16!important;color:#f8fafc!important;font-family:system-ui,-apple-system,sans-serif}
#glAdmTop{position:sticky;top:0;z-index:90;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 14px;background:rgba(13,19,33,.94);backdrop-filter:blur(10px);border-bottom:1px solid #1e293b}
.gl-adm-wrap{max-width:960px;margin:12px auto;padding:0 12px}
.gl-adm-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.gl-adm-kpi{background:#111827;border:1px solid #1f2937;border-radius:14px;padding:12px}
.gl-adm-card{background:#111827;border:1px solid #243044;border-radius:16px;padding:14px;margin-bottom:12px}
.gl-adm-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #1e293b;flex-wrap:wrap}
.gl-adm-row:last-child{border-bottom:none}
.gl-adm-btn{padding:6px 11px;border-radius:10px;border:none;font-weight:800;font-size:12px;cursor:pointer;background:#fbbf24;color:#090d16}
.gl-adm-btn.ghost{background:#1e293b;color:#e2e8f0;border:1px solid #334155}
.gl-adm-inp{width:100%;box-sizing:border-box;padding:8px 10px;margin-top:6px;border-radius:10px;border:1px solid #334155;background:#0b0f19;color:#fff;font-size:13px}
#glAdmNav{position:fixed;left:0;right:0;bottom:0;z-index:95;display:grid;grid-template-columns:repeat(4,1fr);background:#0d1321;border-top:1px solid #1e293b;padding:6px 8px}
.gl-adm-tab{background:none;border:none;color:#94a3b8;font-size:11px;font-weight:800;padding:8px 4px;border-radius:10px;cursor:pointer}
.gl-adm-tab.active{background:rgba(251,191,36,.15);color:#fbbf24}
#glAdmSheet{position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:999;display:none;align-items:flex-end;justify-content:center}
.gl-sheet-box{width:100%;max-width:520px;background:#111827;border-top-left-radius:20px;border-top-right-radius:20px;border:1px solid #334155;padding:16px}
@media(max-width:640px){.gl-adm-kpis{grid-template-columns:1fr}}
`;
document.head.appendChild(css);
document.body.classList.add("gl-app-admin");

const top=document.createElement("header");top.id="glAdmTop";
top.innerHTML="<div><b style=color:#fbbf24;font-size:15px>GHOST LEGEND App Admin</b><div id=glAdmStatus style=font-size:11px;color:#94a3b8>Key দিন ও Unlock করুন</div></div><div style=display:flex;gap:6px><input id=glAdmKeyInput type=password placeholder=\"Admin Key\" style=width:120px;padding:7px 9px;border-radius:10px;border:1px solid #334155;background:#0b0f19;color:#fff;font-size:12px><button id=glAdmUnlock class=gl-adm-btn>Unlock</button></div>";
document.body.prepend(top);

const wrap=document.createElement("main");wrap.className="gl-adm-wrap";wrap.id="glAdmAppRoot";
wrap.innerHTML="<div class=gl-adm-kpis id=glAdmKpis></div><div id=glAdmView></div>";
document.body.appendChild(wrap);

const nav=document.createElement("nav");nav.id="glAdmNav";
nav.innerHTML="<button class=gl-adm-tab active data-tab=home>হোম</button><button class=gl-adm-tab data-tab=wallet>ওয়ালেট</button><button class=gl-adm-tab data-tab=users>প্লেয়ার</button><button class=gl-adm-tab data-tab=media>ব্যানার/স্পন্সর</button>";
document.body.appendChild(nav);

const sheet=document.createElement("div");sheet.id="glAdmSheet";
sheet.innerHTML="<div class=gl-sheet-box><div style=display:flex;justify-content:space-between;align-items:center><b id=glSheetTitle style=color:#fbbf24>Edit</b><button id=glSheetClose class=gl-adm-btn style=padding:4px 9px>×</button></div><div id=glSheetBody style=margin-top:8px></div></div>";
document.body.appendChild(sheet);

let tab="home", overview=null;
const keyOf=()=>localStorage.getItem("gl_admin_key")||"";
const hdr=()=>({"Content-Type":"application/json","x-admin-key":keyOf()});

function openSheet(title,fields,onSave){
  document.getElementById("glSheetTitle").textContent=title;
  const body=document.getElementById("glSheetBody");
  body.innerHTML=fields.map(f=>"<label style=display:block;font-size:11px;color:#94a3b8;margin-top:8px>"+f.label+"<input class=gl-adm-inp data-k=\""+f.k+"\" type=\""+(f.type||"text")+"\" value=\""+String(f.v??"").replace(/"/g,"&quot;")+"\"></label>").join("")+"<div style=display:flex;gap:8px;margin-top:12px><button id=glSheetSave class=gl-adm-btn style=flex:1>Save Changes</button></div><div id=glSheetMsg style=margin-top:8px;font-size:12px;color:#86efac></div>";
  sheet.style.display="flex";
  document.getElementById("glSheetSave").onclick=async()=>{
    const vals={};
    body.querySelectorAll("[data-k]").forEach(i=>vals[i.dataset.k]=i.value);
    const msg=await onSave(vals);
    document.getElementById("glSheetMsg").textContent=msg||"Saved!";
    await loadOverview();
    setTimeout(()=>{sheet.style.display="none";},450);
  };
}
document.getElementById("glSheetClose").onclick=()=>sheet.style.display="none";

async function loadOverview(){
  if(!keyOf())return;
  const r=await fetch("/api/admin/overview",{headers:hdr()});
  const d=await r.json().catch(()=>({}));
  if(d.status!=="success"){document.getElementById("glAdmStatus").textContent=d.message||"Locked";return;}
  overview=d;
  document.getElementById("glAdmStatus").textContent="Connected · App Mode";
  document.getElementById("glAdmKpis").innerHTML="<div class=gl-adm-kpi><div style=font-size:11px;color:#94a3b8>Players</div><b style=font-size:18px>"+d.stats.users+"</b></div><div class=gl-adm-kpi><div style=font-size:11px;color:#94a3b8>Deposits</div><b style=font-size:18px;color:#38bdf8>৳"+d.stats.totalDeposit+"</b></div><div class=gl-adm-kpi><div style=font-size:11px;color:#94a3b8>Winning Pool</div><b style=font-size:18px;color:#34d399>৳"+d.stats.totalWin+"</b></div>";
  renderTab();
}

function renderTab(){
  const v=document.getElementById("glAdmView");
  if(!overview){v.innerHTML="<div class=gl-adm-card>উপরে Admin Key দিয়ে Unlock করুন।</div>";return;}
  if(tab==="home"){
    const s=overview.settings||{};
    v.innerHTML="<div class=gl-adm-card><div class=gl-adm-row><div><b>App Settings</b><div style=font-size:12px;color:#94a3b8>"+(s.appName||"GHOST LEGEND")+" · Notice: "+(s.notice||"None")+"</div></div><button class=gl-adm-btn id=edApp>Edit</button></div><div class=gl-adm-row><div><b>Quick Shortcuts</b><div style=font-size:12px;color:#94a3b8>মেইন পেজ বা ব্যানার এডিট মোড</div></div><a class=gl-adm-btn href=\"/?adminEdit=1\" style=text-decoration:none>Open Live Edit</a></div></div>";
    document.getElementById("edApp").onclick=()=>openSheet("Edit App Settings",[
      {k:"appName",label:"App Name",v:s.appName||"GHOST LEGEND"},
      {k:"notice",label:"Notice Text",v:s.notice||""}
    ],async(vals)=>{
      const r=await fetch("/api/admin/settings-edit",{method:"POST",headers:hdr(),body:JSON.stringify(vals)});
      const j=await r.json();return j.message||"Updated";
    });
  }else if(tab==="wallet"){
    const p=overview.payments||{number:"01616815511",methods:{}};
    const names=["bKash","Nagad","Rocket","Upay"];
    v.innerHTML="<div class=gl-adm-card><div class=gl-adm-row><div><b>Master Wallet Number</b><div style=font-size:13px;color:#fbbf24>"+(p.number||"01616815511")+"</div></div><button class=gl-adm-btn id=edNum>Edit</button></div>"+
      names.map(n=>{const m=(p.methods&&p.methods[n])||{enabled:true,min:20,max:25000,note:"Send Money"};return"<div class=gl-adm-row><div><b>"+n+"</b> <span style=font-size:11px;color:"+(m.enabled?"#34d399":"#f87171")+">"+(m.enabled?"ON":"OFF")+"</span><div style=font-size:12px;color:#94a3b8>Min ৳"+m.min+" · Max ৳"+m.max+" · "+(m.note||"")+"</div></div><button class=gl-adm-btn data-m=\""+n+"\">Edit</button></div>";}).join("")+"</div>";
    document.getElementById("edNum").onclick=()=>openSheet("Edit Wallet Number",[{k:"number",label:"bKash/Nagad/Rocket/Upay Number",v:p.number||"01616815511"}],async(vals)=>{
      const r=await fetch("/api/admin/payments-config",{method:"POST",headers:hdr(),body:JSON.stringify({number:vals.number})});
      const j=await r.json();return j.message||"Number saved";
    });
    v.querySelectorAll("[data-m]").forEach(b=>b.onclick=()=>{
      const n=b.dataset.m;const m=(p.methods&&p.methods[n])||{enabled:true,min:20,max:25000,note:"Send Money"};
      openSheet("Edit "+n,[
        {k:"min",label:"Min Deposit",type:"number",v:m.min},
        {k:"max",label:"Max Deposit",type:"number",v:m.max},
        {k:"note",label:"Instruction Note",v:m.note||"Send Money"},
        {k:"enabled",label:"Enabled (true/false)",v:m.enabled!==false}
      ],async(vals)=>{
        const next={[n]:{min:+vals.min||20,max:+vals.max||25000,note:vals.note,enabled:String(vals.enabled)!=="false"}};
        const r=await fetch("/api/admin/payments-config",{method:"POST",headers:hdr(),body:JSON.stringify({methods:next})});
        const j=await r.json();return j.message||"Method updated";
      });
    });
  }else if(tab==="users"){
    v.innerHTML="<div class=gl-adm-card>"+(overview.users||[]).map(u=>"<div class=gl-adm-row><div><b>"+u.name+"</b> <span style=font-size:11px;color:#94a3b8>UID:"+u.uid+"</span><div style=font-size:12px;color:#94a3b8>Dep ৳"+u.deposit+" · Win ৳"+u.withdrawable+" · PrizeWon ৳"+u.totalWon+" · K:"+u.kills+" W:"+u.won+"</div></div><button class=gl-adm-btn data-u=\""+u.id+"\">Edit</button></div>").join("")+"</div>";
    v.querySelectorAll("[data-u]").forEach(b=>b.onclick=()=>{
      const u=(overview.users||[]).find(x=>String(x.id)===String(b.dataset.u));if(!u)return;
      openSheet("Edit "+u.name,[
        {k:"deposit",label:"Deposit Balance",type:"number",v:u.deposit},
        {k:"withdrawable",label:"Withdrawable Balance",type:"number",v:u.withdrawable},
        {k:"totalWon",label:"Leaderboard Total Won (৳)",type:"number",v:u.totalWon},
        {k:"kills",label:"Kills",type:"number",v:u.kills},
        {k:"won",label:"Booyahs/Won",type:"number",v:u.won}
      ],async(vals)=>{
        const r=await fetch("/api/admin/user-edit",{method:"POST",headers:hdr(),body:JSON.stringify({userId:u.id,deposit:+vals.deposit,withdrawable:+vals.withdrawable,totalWon:+vals.totalWon,kills:+vals.kills,won:+vals.won})});
        const j=await r.json();return j.message||"Player updated";
      });
    });
  }else{
    v.innerHTML="<div class=gl-adm-card><div class=gl-adm-row><div><b>Live Banner & Mode Editor</b><div style=font-size:12px;color:#94a3b8>কার্ডের পাশের ✎ Edit বাটন দিয়ে ছবি ও লিংক বদলান</div></div><a class=gl-adm-btn href=\"/?adminEdit=1\" style=text-decoration:none>Edit Banners</a></div><div class=gl-adm-row><div><b>Weekly Champion & Sponsor</b><div style=font-size:12px;color:#94a3b8>নিচের Sponsor Editor থেকে ছবি ও লিংক আপডেট করুন</div></div><button class=gl-adm-btn class=ghost onclick=window.scrollTo(0,document.body.scrollHeight)>Scroll</button></div></div>";
  }
}

document.getElementById("glAdmUnlock").onclick=()=>{
  const k=document.getElementById("glAdmKeyInput").value.trim();
  if(k)localStorage.setItem("gl_admin_key",k);
  loadOverview();
};
nav.querySelectorAll(".gl-adm-tab").forEach(b=>b.onclick=()=>{
  nav.querySelectorAll(".gl-adm-tab").forEach(x=>x.classList.remove("active"));
  b.classList.add("active");tab=b.dataset.tab;renderTab();
});
if(keyOf()){document.getElementById("glAdmKeyInput").value=keyOf();loadOverview();}
})();