const fs=require("fs"),path=require("path"),crypto=require("crypto");
function loadJson(f,d){try{return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):d}catch(_){return d}}
function saveJson(f,v){const t=f+".tmp."+process.pid;fs.writeFileSync(t,JSON.stringify(v,null,2));fs.renameSync(t,f)}
function isAdmin(req){return(req.headers["x-admin-key"]||(req.body&&req.body.adminKey)||"")===(process.env.ADMIN_KEY||"admin123")}
function safeUrl(u){const s=String(u||"").trim();if(!s)return"";if(s.startsWith("/"))return s;return/^https?:\/\//i.test(s)?s:"https://"+s}

module.exports=function(app,baseDir=__dirname){
  const file=path.join(baseDir,"banners.json");
  const upDir=path.join(baseDir,"public","uploads","banners");

  app.get("/api/banners",(req,res)=>{
    res.json({status:"success",banners:loadJson(file,{hero:{},modes:{}})});
  });

  app.post("/api/admin/banners/upload",(req,res)=>{
    if(!isAdmin(req))return res.status(401).json({status:"error",message:"ভুল Admin Password"});
    const dataUrl=String((req.body&&req.body.image)||"");
    const m=dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if(!m)return res.status(400).json({status:"error",message:"PNG, JPG বা WEBP ছবি দিন"});
    const buf=Buffer.from(m[2],"base64");
    if(buf.length>3*1024*1024)return res.status(400).json({status:"error",message:"ছবি ৩ MB-এর কম হতে হবে"});
    fs.mkdirSync(upDir,{recursive:true});
    const ext=m[1].toLowerCase()==="jpeg"?"jpg":m[1].toLowerCase();
    const fname="bn_"+Date.now()+"_"+crypto.randomBytes(2).toString("hex")+"."+ext;
    fs.writeFileSync(path.join(upDir,fname),buf);
    res.json({status:"success",imageUrl:"/uploads/banners/"+fname});
  });

  app.post("/api/admin/banners",(req,res)=>{
    if(!isAdmin(req))return res.status(401).json({status:"error",message:"ভুল Admin Password"});
    const b=req.body||{};
    const cur=loadJson(file,{hero:{},modes:{}});
    if(b.hero&&typeof b.hero==="object"){
      cur.hero={
        ...cur.hero,
        ...b.hero,
        imageUrl:safeUrl(b.hero.imageUrl!==undefined?b.hero.imageUrl:cur.hero.imageUrl),
        ctaUrl:safeUrl(b.hero.ctaUrl!==undefined?b.hero.ctaUrl:cur.hero.ctaUrl)
      };
    }
    if(b.modes&&typeof b.modes==="object"){
      cur.modes=cur.modes||{};
      for(const k of Object.keys(b.modes)){
        const prev=cur.modes[k]||{};
        const next=b.modes[k]||{};
        cur.modes[k]={
          ...prev,
          ...next,
          imageUrl:safeUrl(next.imageUrl!==undefined?next.imageUrl:prev.imageUrl),
          url:safeUrl(next.url!==undefined?next.url:prev.url)
        };
      }
    }
    saveJson(file,cur);
    res.json({status:"success",banners:cur});
  });
};