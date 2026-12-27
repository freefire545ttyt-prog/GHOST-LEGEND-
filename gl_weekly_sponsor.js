const fs=require("fs"),path=require("path"),crypto=require("crypto");
function loadJson(f,d){try{return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):d}catch(_){return d}}
function saveJson(f,v){const t=f+".tmp."+process.pid;fs.writeFileSync(t,JSON.stringify(v,null,2));fs.renameSync(t,f)}
function isAdmin(req){return(req.headers["x-admin-key"]||(req.body&&req.body.adminKey)||"")===(process.env.ADMIN_KEY||"admin123")}
function parseAmount(v){return Math.abs(Number(String(v||0).replace(/[^0-9.-]/g,""))||0)}
function safeUrl(u){const s=String(u||"").trim();if(!s)return"";return/^https?:\/\//i.test(s)?s:"https://"+s}

module.exports=function(app,baseDir=__dirname){
  const usersFile=path.join(baseDir,"users.json");
  const cfgFile=path.join(baseDir,"weekly_sponsor.json");
  const upDir=path.join(baseDir,"public","uploads","sponsors");

  function computeWeeklyTop(){
    const users=loadJson(usersFile,[]);
    const cutoff=Date.now()-(7*24*60*60*1000);
    const ranked=users.filter(u=>!u.banned).map(u=>{
      const txs=Array.isArray(u.tx)?u.tx:[];
      let earned=0;
      for(const t of txs){
        if(t.status!=="Approved")continue;
        const type=String(t.type||"").toLowerCase();
        const method=String(t.method||"").toLowerCase();
        const isPrize=type.includes("prize")||method==="prize"||type.includes("win");
        if(!isPrize)continue;
        const ts=Date.parse(t.date||"");
        if(!Number.isNaN(ts)&&ts<cutoff)continue;
        earned+=parseAmount(t.amount);
      }
      if(!earned&&Number(u.weeklyEarned||0)>0)earned=Number(u.weeklyEarned||0);
      return{id:u.id,name:u.name||"Ghost Player",uid:u.uid||"",earned};
    }).sort((a,b)=>b.earned-a.earned);
    return ranked[0]||{id:null,name:"",uid:"",earned:0};
  }

  app.get("/api/weekly-sponsor",(req,res)=>{
    const cfg=loadJson(cfgFile,{});
    const autoTop=computeWeeklyTop();
    const manualOverride=!!cfg.manualLock;
    const playerName=manualOverride?(cfg.playerName||autoTop.name):(autoTop.name||cfg.playerName||"");
    const playerUid=manualOverride?(cfg.playerUid||autoTop.uid):(autoTop.uid||cfg.playerUid||"");
    const weeklyEarned=manualOverride?Number(cfg.weeklyEarned||0):Math.max(Number(cfg.weeklyEarned||0),Number(autoTop.earned||0));
    res.json({
      status:"success",
      spotlight:{
        ...cfg,
        playerName,
        playerUid,
        weeklyEarned,
        sponsorUrl:safeUrl(cfg.sponsorUrl)
      },
      autoTop
    });
  });

  app.post("/api/admin/weekly-sponsor/photo",(req,res)=>{
    if(!isAdmin(req))return res.status(401).json({status:"error",message:"ভুল Admin Password"});
    const dataUrl=String((req.body&&req.body.image)||"");
    const m=dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if(!m)return res.status(400).json({status:"error",message:"PNG, JPG বা WEBP ছবি দিন"});
    const buf=Buffer.from(m[2],"base64");
    if(buf.length>2.5*1024*1024)return res.status(400).json({status:"error",message:"ছবি ২.৫ MB-এর কম হতে হবে"});
    fs.mkdirSync(upDir,{recursive:true});
    const ext=m[1].toLowerCase()==="jpeg"?"jpg":m[1].toLowerCase();
    const fname="champ_"+Date.now()+"_"+crypto.randomBytes(2).toString("hex")+"."+ext;
    fs.writeFileSync(path.join(upDir,fname),buf);
    const url="/uploads/sponsors/"+fname;
    const cfg=loadJson(cfgFile,{});
    cfg.photoUrl=url;
    cfg.updatedAt=new Date().toISOString();
    saveJson(cfgFile,cfg);
    res.json({status:"success",photoUrl:url});
  });

  app.post("/api/admin/weekly-sponsor",(req,res)=>{
    if(!isAdmin(req))return res.status(401).json({status:"error",message:"ভুল Admin Password"});
    const b=req.body||{};
    const cfg=loadJson(cfgFile,{});
    if(b.title!==undefined)cfg.title=String(b.title).slice(0,60);
    if(b.subtitle!==undefined)cfg.subtitle=String(b.subtitle).slice(0,100);
    if(b.playerName!==undefined)cfg.playerName=String(b.playerName).slice(0,50);
    if(b.playerUid!==undefined)cfg.playerUid=String(b.playerUid).slice(0,30);
    if(b.weeklyEarned!==undefined)cfg.weeklyEarned=Math.max(0,Number(b.weeklyEarned)||0);
    if(b.photoUrl!==undefined)cfg.photoUrl=String(b.photoUrl).slice(0,250);
    if(b.sponsorName!==undefined)cfg.sponsorName=String(b.sponsorName).slice(0,60);
    if(b.sponsorTag!==undefined)cfg.sponsorTag=String(b.sponsorTag).slice(0,24);
    if(b.sponsorUrl!==undefined)cfg.sponsorUrl=safeUrl(b.sponsorUrl);
    if(b.sponsorCta!==undefined)cfg.sponsorCta=String(b.sponsorCta).slice(0,30);
    if(b.manualLock!==undefined)cfg.manualLock=!!b.manualLock;
    cfg.updatedAt=new Date().toISOString();
    saveJson(cfgFile,cfg);
    res.json({status:"success",spotlight:cfg});
  });
};