(function(){if(window.__GL_BN_INLINE)return;window.__GL_BN_INLINE=1;
const css=document.createElement("style");
css.textContent=`
.gl-bn-host{position:relative!important}
.gl-bn-edit-btn{position:absolute;top:8px;right:8px;z-index:50;padding:4px 9px;border-radius:999px;border:1px solid rgba(251,191,36,.55);background:rgba(11,15,25,.85);color:#fbbf24;font-size:11px;font-weight:800;cursor:pointer;backdrop-filter:blur(6px)}
.gl-bn-edit-btn:hover{background:#fbbf24;color:#090d16}
#glBnModalBackdrop{position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:99999;display:none;align-items:center;justify-content:center;padding:14px}
#glBnModal{width:100%;max-width:380px;background:#111827;border:1px solid #334155;border-radius:16px;padding:14px;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 20px 45px rgba(0,0,0,.5)}
.gl-bn-inp{width:100%;box-sizing:border-box;padding:8px 10px;margin-top:6px;border-radius:10px;border:1px solid #334155;background:#0b0f19;color:#fff;font-size:13px}
.gl-bn-row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.gl-bn-btn{flex:1;padding:8px 10px;border-radius:10px;border:none;font-weight:800;font-size:12px;cursor:pointer}
`;
document.head.appendChild(css);

const modalWrap=document.createElement("div");
modalWrap.id="glBnModalBackdrop";
modalWrap.innerHTML=`
  <div id="glBnModal">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <b id="glBnTitle" style="color:#fbbf24;font-size:14px">Edit Banner</b>
      <button type="button" id="glBnClose" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer">×</button>
    </div>
    <input id="glBnKey" type="password" class="gl-bn-inp" placeholder="Admin Key">
    <input id="glBnUrl" class="gl-bn-inp" placeholder="Image URL or /uploads/banners/...">
    <input id="glBnLabel" class="gl-bn-inp" placeholder="Title / Label (optional)">
    <input id="glBnLink" class="gl-bn-inp" placeholder="Link URL (optional)">
    <div class="gl-bn-row">
      <input id="glBnFile" type="file" accept="image/png,image/jpeg,image/webp" style="flex:1;min-width:160px;font-size:11px;color:#cbd5e1">
      <button type="button" id="glBnUpload" class="gl-bn-btn" style="background:#38bdf8;color:#082f49;flex:0 0 auto">Upload</button>
    </div>
    <div class="gl-bn-row">
      <button type="button" id="glBnSave" class="gl-bn-btn" style="background:#fbbf24;color:#090d16">Save</button>
      <button type="button" id="glBnClear" class="gl-bn-btn" style="background:#1e293b;color:#e2e8f0">Reset</button>
    </div>
    <div id="glBnStatus" style="margin-top:8px;font-size:12px;color:#86efac"></div>
  </div>`;
document.body.appendChild(modalWrap);

let currentKey="hero", currentEl=null, currentData={hero:{},modes:{}};
const params=new URLSearchParams(location.search);
if(params.get("adminEdit")==="1"||location.pathname.includes("admin")){sessionStorage.setItem("gl_admin_ui","1");}
if(params.get("lockAdmin")==="1"){sessionStorage.removeItem("gl_admin_ui");localStorage.removeItem("gl_admin_key");}
const isAdminUi=()=>sessionStorage.getItem("gl_admin_ui")==="1"||location.pathname.includes("admin");
const savedKey=()=>localStorage.getItem("gl_admin_key")||"";

function setBg(el,url){
  if(!el||!url)return;
  const img=el.querySelector("img");
  if(img){img.src=url;img.style.objectFit="cover";}
  else{el.style.backgroundImage="linear-gradient(rgba(9,12,20,.32),rgba(9,12,20,.72)),url("+url+")";el.style.backgroundSize="cover";el.style.backgroundPosition="center";}
}

function findTargets(){
  const out=[];
  const heroEl=document.querySelector("[data-banner=hero],.hero-banner,.video-banner")||Array.from(document.querySelectorAll("div,section")).find(el=>el.textContent&&el.textContent.includes("WATCH NOW")&&el.offsetHeight>100&&el.offsetHeight<330&&el.offsetWidth>220);
  if(heroEl)out.push(["hero","Top Hero Banner",heroEl]);
  const defs=[
    ["br_solo","BR Solo",["বিআর সোলো","br solo"]],
    ["br_duo","BR Duo",["বিআর ডুও","br duo"]],
    ["br_pro","BR Esports Pro",["বিআর ই-স্পোর্টস","pro league"]],
    ["cs","Clash Squad",["ক্ল্যাশ স্কোয়াড","clash squad"]],
    ["lw","Lone Wolf",["লোন উলফ","lone wolf"]]
  ];
  const cards=Array.from(document.querySelectorAll("a,button,div")).filter(el=>el.offsetHeight>115&&el.offsetHeight<350&&el.offsetWidth>110&&el.children.length>=1&&!el.closest("#glBnModalBackdrop"));
  for(const[k,label,terms]of defs){
    const el=cards.find(c=>{const t=(c.innerText||"").toLowerCase();return terms.some(x=>t.includes(x.toLowerCase()));});
    if(el)out.push([k,label,el]);
  }
  return out;
}

function openModal(key,label,el){
  if(!isAdminUi())return;
  currentKey=key; currentEl=el;
  const cfg=key==="hero"?(currentData.hero||{}):((currentData.modes||{})[key]||{});
  document.getElementById("glBnTitle").textContent="✎ "+label;
  document.getElementById("glBnKey").value=savedKey();
  document.getElementById("glBnUrl").value=cfg.imageUrl||"";
  document.getElementById("glBnLabel").value=cfg.label||cfg.title||"";
  document.getElementById("glBnLink").value=cfg.url||cfg.ctaUrl||"";
  document.getElementById("glBnStatus").textContent="";
  modalWrap.style.display="flex";
}

function attachButtons(){
  const targets=findTargets();
  const showEdit=isAdminUi();
  for(const[key,label,el]of targets){
    const cfg=key==="hero"?(currentData.hero||{}):((currentData.modes||{})[key]||{});
    if(cfg.imageUrl)setBg(el,cfg.imageUrl);
    if(!showEdit){el.querySelectorAll(".gl-bn-edit-btn").forEach(b=>b.remove());continue;}
    el.classList.add("gl-bn-host");
    if(el.querySelector(".gl-bn-edit-btn"))continue;
    const btn=document.createElement("button");
    btn.type="button";
    btn.className="gl-bn-edit-btn";
    btn.textContent="✎ Edit";
    btn.onclick=(e)=>{e.preventDefault();e.stopPropagation();openModal(key,label,el);};
    el.appendChild(btn);
  }
}

document.getElementById("glBnClose").onclick=()=>modalWrap.style.display="none";
modalWrap.onclick=(e)=>{if(e.target===modalWrap)modalWrap.style.display="none";};

const hdr=()=>{
  const k=document.getElementById("glBnKey").value.trim();
  if(k)localStorage.setItem("gl_admin_key",k);
  return{"Content-Type":"application/json","x-admin-key":k};
};

document.getElementById("glBnUpload").onclick=async()=>{
  const f=document.getElementById("glBnFile").files[0];
  if(!f)return alert("আগে একটা ছবি সিলেক্ট করুন");
  const r=new FileReader();
  r.onload=async()=>{
    const res=await fetch("/api/admin/banners/upload",{method:"POST",headers:hdr(),body:JSON.stringify({image:r.result})});
    const j=await res.json().catch(()=>({}));
    if(j.imageUrl){document.getElementById("glBnUrl").value=j.imageUrl;document.getElementById("glBnStatus").textContent="ছবি আপলোড হয়েছে";}
    else document.getElementById("glBnStatus").textContent=j.message||"আপলোড ব্যর্থ";
  };
  r.readAsDataURL(f);
};

async function saveBanner(reset){
  const imageUrl=reset?"":document.getElementById("glBnUrl").value.trim();
  const label=reset?"":document.getElementById("glBnLabel").value.trim();
  const url=reset?"":document.getElementById("glBnLink").value.trim();
  const payload=currentKey==="hero"
    ?{hero:{imageUrl,title:label||undefined,ctaUrl:url||undefined}}
    :{modes:{[currentKey]:{imageUrl,label:label||undefined,url:url||undefined}}};
  const res=await fetch("/api/admin/banners",{method:"POST",headers:hdr(),body:JSON.stringify(payload)});
  const j=await res.json().catch(()=>({}));
  if(j.status==="success"){
    currentData=j.banners||currentData;
    if(currentEl&&imageUrl)setBg(currentEl,imageUrl);
    document.getElementById("glBnStatus").textContent="সেভ হয়েছে!";
    setTimeout(()=>{modalWrap.style.display="none";location.reload();},500);
  }else{
    document.getElementById("glBnStatus").textContent=j.message||"ভুল Admin Key / সেভ হয়নি";
  }
}

document.getElementById("glBnSave").onclick=()=>saveBanner(false);
document.getElementById("glBnClear").onclick=()=>saveBanner(true);

fetch("/api/banners").then(r=>r.json()).then(d=>{currentData=(d&&d.banners)||{};attachButtons();}).catch(attachButtons);
setTimeout(attachButtons,1200);
})();