const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(express.static("public"));

const PORT=Number(process.env.PORT||3000);
const USERS_FILE = path.join(__dirname, "users.json");
const JOINS_FILE = path.join(__dirname, "joins.json");

function loadUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, "{}", "utf8");
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, "utf8") || "{}");
  } catch {
    return {};
  }
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
}

function makeKey(email) {
  return String(email).trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
}

app.get("/status", (req, res) => {
  res.json({ status: "success", message: "Server is working" });
});

app.post("/register", (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ status: "error", message: "সব ঘর পূরণ করুন" });
  }
  const key = makeKey(email);
  const users = loadUsers();
  if (users[key]) {
    return res.status(409).json({ status: "error", message: "এই ইমেইলে আগেই অ্যাকাউন্ট আছে" });
  }
  const user = {
    id: key,
    name: String(name).trim(),
    email: String(email).trim().toLowerCase(),
    password: String(password),
    balance: 0,
    createdAt: Date.now()
  };
  users[key] = user;
  saveUsers(users);
  return res.json({
    status: "success",
    user: { id: user.id, name: user.name, email: user.email, balance: user.balance }
  });
});

app.post("/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ status: "error", message: "ইমেইল ও পাসওয়ার্ড দিন" });
  }
  const key = makeKey(email);
  const users = loadUsers();
  const u = users[key];
  if (!u) {
    return res.status(404).json({ status: "error", message: "অ্যাকাউন্ট পাওয়া যায়নি" });
  }
  if (u.password !== String(password)) {
    return res.status(401).json({ status: "error", message: "পাসওয়ার্ড ভুল" });
  }
  return res.json({
    status: "success",
    user: { id: u.id, name: u.name, email: u.email, balance: u.balance || 0 }
  });
});

app.get("/tournaments", (req, res) => {
  res.json({ status: "success", data: readJson(TOURNAMENTS_FILE, {}) });
});

app.get("/my-joins", (req, res) => {
  let joins = [];
  if (fs.existsSync(JOINS_FILE)) {
    try { joins = JSON.parse(fs.readFileSync(JOINS_FILE, "utf8") || "[]"); } catch { joins = []; }
  }
  res.json({ status: "success", joins });
});

app.post("/join", (req, res) => {
  const { tournament, uid, ign } = req.body || {};
  if (!uid || !ign) {
    return res.status(400).json({ status: "error", message: "UID ও IGN দিন" });
  }
  let joins = [];
  if (fs.existsSync(JOINS_FILE)) {
    try {
      joins = JSON.parse(fs.readFileSync(JOINS_FILE, "utf8") || "[]");
    } catch {
      joins = [];
    }
  }
  const entry = {
    app: "/GHOST LEGEND",
    tournament: tournament || "t1",
    uid: String(uid).trim(),
    ign: String(ign).trim(),
    createdAt: Date.now()
  };
  joins.push(entry);
  fs.writeFileSync(JOINS_FILE, JSON.stringify(joins, null, 2), "utf8");
  return res.json({ status: "success", message: "জয়েন সফল হয়েছে", entry });
});


const SETTINGS_FILE = path.join(__dirname, "settings.json");
const TOURNAMENTS_FILE = path.join(__dirname, "tournaments.json");

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}
function isAdmin(req) {
  const cfg = readJson(SETTINGS_FILE, { adminPass: "admin123" });
  return req.headers["x-admin-key"] === (cfg.adminPass || "admin123");
}

app.get("/api/settings", (req, res) => {
  const cfg = readJson(SETTINGS_FILE, { appName: "/GHOST LEGEND", shortCode: "GL", bannerTitle: "/GHOST LEGEND GUIDE", guideText: "" });
  const { adminPass, ...safe } = cfg;
  res.json(safe);
});

app.post("/api/settings", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const cfg = readJson(SETTINGS_FILE, { adminPass: "admin123" });
  const next = { ...cfg, ...req.body, adminPass: cfg.adminPass };
  writeJson(SETTINGS_FILE, next);
  res.json({ status: "success", message: "সেটিংস সেভ হয়েছে" });
});

app.post("/api/tournaments", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const { key, item } = req.body || {};
  if (!key || !item) return res.status(400).json({ status: "error", message: "Key ও তথ্য দিন" });
  const data = readJson(TOURNAMENTS_FILE, {});
  data[key] = item;
  writeJson(TOURNAMENTS_FILE, data);
  res.json({ status: "success", data });
});

app.delete("/api/tournaments/:key", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const data = readJson(TOURNAMENTS_FILE, {});
  delete data[req.params.key];
  writeJson(TOURNAMENTS_FILE, data);
  res.json({ status: "success", data });
});

app.get("/api/users", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const users = Object.values(loadUsers()).map(u => ({ id: u.id, name: u.name, email: u.email, balance: u.balance || 0 }));
  res.json({ status: "success", users });
});

app.post("/api/users/balance", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const { id, balance } = req.body || {};
  const users = loadUsers();
  if (!users[id]) return res.status(404).json({ status: "error", message: "ইউজার পাওয়া যায়নি" });
  users[id].balance = Number(balance) || 0;
  saveUsers(users);
  res.json({ status: "success", user: users[id] });
});


const ROOMS_FILE = path.join(__dirname, "matches.json");
app.get("/api/rooms", (req, res) => {
  res.json({ status: "success", rooms: readJson(ROOMS_FILE, {}) });
});
app.post("/api/rooms", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const { tournament, roomId, roomPass, time, winner } = req.body || {};
  if (!tournament) return res.status(400).json({ status: "error", message: "Tournament Key দিন" });
  const rooms = readJson(ROOMS_FILE, {});
  rooms[tournament] = { roomId: roomId || "", roomPass: roomPass || "", time: time || "", winner: winner || "Pending" };
  writeJson(ROOMS_FILE, rooms);
  res.json({ status: "success", message: "রুম ও রেজাল্ট সেভ হয়েছে", rooms });
});


app.post("/api/tournaments/raw", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const data = req.body && typeof req.body.data === "object" && !Array.isArray(req.body.data) ? req.body.data : null;
  if (!data) return res.status(400).json({ status: "error", message: "সঠিক JSON অবজেক্ট দিন" });
  writeJson(TOURNAMENTS_FILE, data);
  res.json({ status: "success", message: "সম্পূর্ণ টুর্নামেন্ট JSON সেভ হয়েছে", data });
});


/* GL_GOOGLE_START */
app.post("/api/auth/google", async (req, res) => {
  try {
    const { credential, email, name, sub } = req.body || {};
    let profile = null;

    if (credential && typeof fetch === "function") {
      const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
      if (r.ok) {
        const g = await r.json();
        if (g && g.email) {
          profile = { email: String(g.email).toLowerCase(), name: g.name || "Ghost Player", sub: g.sub || "" };
        }
      }
    }

    if (!profile && process.env.ALLOW_DEV_GOOGLE === "1" && email) {
      profile = { email: String(email).toLowerCase(), name: name || "Ghost Player", sub: sub || "" };
    }

    if (!profile || !profile.email) {
      return res.status(400).json({ status: "error", message: "Google টোকেন যাচাই করা যায়নি (HTTPS ও Client ID লাগবে)" });
    }

    const uFile = path.join(__dirname, "users.json");
    const users = fs.existsSync(uFile) ? JSON.parse(fs.readFileSync(uFile, "utf8") || "[]") : [];
    let user = users.find(u => String(u.phone || "").toLowerCase() === profile.email || (profile.sub && u.googleSub === profile.sub));

    if (!user) {
      user = {
        id: String(Math.floor(100000 + Math.random() * 900000)),
        name: profile.name,
        phone: profile.email,
        uid: "345560",
        provider: "google",
        googleSub: profile.sub,
        played: 0, kills: 0, won: 0, deposit: 0, withdrawable: 0, tx: []
      };
      users.push(user);
      fs.writeFileSync(uFile, JSON.stringify(users, null, 2), "utf8");
    }

    const cryptoMod = require("crypto");
    const token = cryptoMod.randomBytes(24).toString("hex");
    if (typeof GL_SESSIONS !== "undefined") GL_SESSIONS.set(token, user.id);

    const safeUser = typeof glSanitize === "function" ? glSanitize(user) : {
      id: user.id, name: user.name, phone: user.phone, uid: user.uid,
      played: user.played || 0, kills: user.kills || 0, won: user.won || 0,
      deposit: user.deposit || 0, withdrawable: user.withdrawable || 0, tx: user.tx || []
    };
    res.json({ status: "success", token, user: safeUser });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message || "Google login error" });
  }
});
/* GL_GOOGLE_END */


/* GL_HARDEN_START */
function glWriteJsonAtomic(filePath, data) {
  const tmp = filePath + ".tmp." + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

// Auth-aware room reveal (Bearer token থাকলে ওই ইউজারের uid ব্যবহার, নইলে query uid)
app.get("/api/room-secure/:matchId", (req, res) => {
  const matchId = req.params.matchId;
  let uid = String(req.query.uid || "").trim();
  if (typeof glAuthUser === "function") {
    const auth = glAuthUser(req);
    if (auth && auth.user && auth.user.uid) uid = String(auth.user.uid).trim();
  }
  const joinsFile = path.join(__dirname, "joins.json");
  const joins = fs.existsSync(joinsFile) ? JSON.parse(fs.readFileSync(joinsFile, "utf8") || "[]") : [];
  const roomsFile = path.join(__dirname, "rooms.json");
  const rooms = fs.existsSync(roomsFile) ? JSON.parse(fs.readFileSync(roomsFile, "utf8") || "{}") : {};

  const joined = uid && joins.some(j => String(j.matchId) === String(matchId) && String(j.uid) === uid);
  if (!joined) {
    return res.status(403).json({ status: "locked", message: "আগে এই ম্যাচে জয়েন করুন, তারপর রুম আইডি ও পাসওয়ার্ড আনলক হবে।" });
  }
  const r = rooms[matchId];
  if (!r || (!r.roomId && !r.pass)) {
    return res.json({ status: "waiting", message: "ম্যাচ শুরুর ১০ মিনিট আগে রুম আইডি ও পাসওয়ার্ড দেওয়া হবে।" });
  }
  res.json({ status: "unlocked", roomId: r.roomId, pass: r.pass });
});

// Admin room setter (rooms.json আপডেট)
app.post("/api/admin/room", (req, res) => {
  const ok = typeof glIsAdmin === "function"
    ? glIsAdmin(req)
    : (req.headers["x-admin-key"] === (process.env.ADMIN_KEY || "admin123"));
  if (!ok) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
  const { matchId, roomId, pass } = req.body || {};
  if (!matchId) return res.status(400).json({ status: "error", message: "matchId দিন" });
  const roomsFile = path.join(__dirname, "rooms.json");
  const rooms = fs.existsSync(roomsFile) ? JSON.parse(fs.readFileSync(roomsFile, "utf8") || "{}") : {};
  rooms[String(matchId)] = { roomId: String(roomId || "").trim(), pass: String(pass || "").trim(), updatedAt: new Date().toISOString() };
  glWriteJsonAtomic(roomsFile, rooms);
  res.json({ status: "success", message: "রুম সেভ হয়েছে" });
});
/* GL_HARDEN_END */


/* GL_AUTH_START */
const glAuthCrypto = require("crypto");
const GL_USERS_FILE = path.join(__dirname, "users.json");
const GL_SESSIONS = new Map();

function glReadUsers() {
  try {
    if (!fs.existsSync(GL_USERS_FILE)) fs.writeFileSync(GL_USERS_FILE, "[]", "utf8");
    const d = JSON.parse(fs.readFileSync(GL_USERS_FILE, "utf8") || "[]");
    return Array.isArray(d) ? d : [];
  } catch (e) { return []; }
}
function glWriteUsers(list) {
  const tmp = GL_USERS_FILE + ".tmp." + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), "utf8");
  fs.renameSync(tmp, GL_USERS_FILE);
}
function glHash(pass) {
  return glAuthCrypto.createHash("sha256").update(String(pass || "")).digest("hex");
}
function glSanitize(u) {
  return {
    id: u.id,
    name: u.name || "Ghost Player",
    phone: u.phone || "",
    uid: u.uid || "",
    played: Number(u.played || 0),
    kills: Number(u.kills || 0),
    won: Number(u.won || 0),
    deposit: Number(u.deposit || 0),
    withdrawable: Number(u.withdrawable || 0),
    tx: Array.isArray(u.tx) ? u.tx.slice(0, 50) : []
  };
}
function glAuthUser(req) {
  const h = req.headers["authorization"] || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : (req.headers["x-auth-token"] || "");
  if (!token) return null;
  const userId = GL_SESSIONS.get(token);
  if (!userId) return null;
  const u = glReadUsers().find(x => String(x.id) === String(userId));
  return u ? { user: u, token } : null;
}

app.post("/api/auth/register", (req, res) => {
  const { name, phone, uid, password } = req.body || {};
  const cleanPhone = String(phone || "").trim().toLowerCase();
  const cleanPass = String(password || "");
  if (!cleanPhone || cleanPass.length < 4) {
    return res.status(400).json({ status: "error", message: "ইমেইল/ফোন ও কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড দিন" });
  }
  const users = glReadUsers();
  if (users.some(u => String(u.phone || "").trim().toLowerCase() === cleanPhone)) {
    return res.status(409).json({ status: "error", message: "এই নম্বর/ইমেইল দিয়ে অ্যাকাউন্ট আছে, লগইন করুন" });
  }
  const user = {
    id: String(Math.floor(100000 + Math.random() * 900000)),
    name: String(name || "Ghost Player").trim() || "Ghost Player",
    phone: cleanPhone,
    uid: String(uid || "").trim(),
    passHash: glHash(cleanPass),
    played: 0, kills: 0, won: 0, deposit: 0, withdrawable: 0, tx: []
  };
  users.push(user);
  glWriteUsers(users);
  const token = glAuthCrypto.randomBytes(24).toString("hex");
  GL_SESSIONS.set(token, user.id);
  res.json({ status: "success", token, user: glSanitize(user) });
});

app.post("/api/auth/login", (req, res) => {
  const { phone, password } = req.body || {};
  const cleanPhone = String(phone || "").trim().toLowerCase();
  const user = glReadUsers().find(u => String(u.phone || "").trim().toLowerCase() === cleanPhone && u.passHash === glHash(password));
  if (!user) return res.status(401).json({ status: "error", message: "ফোন/ইমেইল বা পাসওয়ার্ড ভুল" });
  const token = glAuthCrypto.randomBytes(24).toString("hex");
  GL_SESSIONS.set(token, user.id);
  res.json({ status: "success", token, user: glSanitize(user) });
});

app.get("/api/auth/me", (req, res) => {
  const auth = glAuthUser(req);
  if (!auth) return res.status(401).json({ status: "error", message: "লগইন প্রয়োজন" });
  res.json({ status: "success", user: glSanitize(auth.user) });
});

app.post("/api/auth/logout", (req, res) => {
  const auth = glAuthUser(req);
  if (auth) GL_SESSIONS.delete(auth.token);
  res.json({ status: "success" });
});

app.post("/api/profile/update", (req, res) => {
  const auth = glAuthUser(req);
  if (!auth) return res.status(401).json({ status: "error", message: "লগইন প্রয়োজন" });
  const users = glReadUsers();
  const i = users.findIndex(u => String(u.id) === String(auth.user.id));
  if (i === -1) return res.status(404).json({ status: "error", message: "ইউজার নেই" });
  if (req.body.name) users[i].name = String(req.body.name).trim();
  if (typeof req.body.uid === "string") users[i].uid = req.body.uid.trim();
  glWriteUsers(users);
  res.json({ status: "success", user: glSanitize(users[i]) });
});

app.post("/api/wallet/request", (req, res) => {
  const auth = glAuthUser(req);
  if (!auth) return res.status(401).json({ status: "error", message: "লগইন প্রয়োজন" });
  const type = req.body.type === "withdraw" ? "withdraw" : "deposit";
  const amount = Number(req.body.amount || 0);
  const method = String(req.body.method || "bKash").trim();
  const trx = String(req.body.trx || "").trim();
  if (!amount || amount <= 0) return res.status(400).json({ status: "error", message: "সঠিক পরিমাণ দিন" });
  const users = glReadUsers();
  const u = users.find(x => String(x.id) === String(auth.user.id));
  if (!u) return res.status(404).json({ status: "error", message: "ইউজার নেই" });
  if (type === "withdraw" && Number(u.withdrawable || 0) < amount) {
    return res.status(400).json({ status: "error", message: "Withdrawable ব্যালেন্স কম আছে" });
  }
  if (type === "withdraw") u.withdrawable = Number(u.withdrawable || 0) - amount;
  u.tx = Array.isArray(u.tx) ? u.tx : [];
  u.tx.unshift({
    type: type === "deposit" ? "Deposit Request" : "Withdraw Request",
    amount: (type === "deposit" ? "+" : "-") + amount + " ৳",
    method, trx, status: "Pending", date: new Date().toLocaleString()
  });
  glWriteUsers(users);
  res.json({ status: "success", message: "রিকোয়েস্ট জমা হয়েছে (Pending)", user: glSanitize(u) });
});
/* GL_AUTH_END */
const authRoutes = require("./routes/auth");
app.use("/api/auth", authRoutes);



require("./gl_admin_app")(app, __dirname);

app.post("/api/admin/register", (req, res) => {
  const fs = require("fs"), path = require("path"), crypto = require("crypto");
  const file = path.join(__dirname, "admins.json");
  const raw = String((req.body && (req.body.username || req.body.id)) || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  if (raw.length < 2) return res.status(400).json({ status: "error", message: "ইউজারনেম কমপক্ষে ২ অক্ষর হতে হবে" });
  let list = [];
  try { list = JSON.parse(fs.readFileSync(file, "utf8") || "[]"); } catch (_) { list = []; }
  if (!Array.isArray(list)) list = [];
  const pass = String((req.body && req.body.password) || "");
  const role = ["owner", "admin", "moderator"].includes(req.body && req.body.role) ? req.body.role : "owner";
  const rec = { id: "adm_" + Date.now(), username: raw, role, passwordless: !pass, active: true, createdAt: new Date().toISOString() };
  const idx = list.findIndex(x => x && String(x.username || "").toLowerCase() === raw);
  if (idx >= 0) list[idx] = Object.assign({}, list[idx], rec); else list.push(rec);
  fs.writeFileSync(file, JSON.stringify(list, null, 2), "utf8");
  const token = crypto.randomBytes(24).toString("hex");
  return res.json({ status: "success", message: "রেজিস্ট্রেশন সফল হয়েছে", token, user: { username: raw, role } });
});

require("./gl_auth_users")(app, __dirname);
require("./gl_match_channel")(app, __dirname);
require("./gl_media_banners")(app, __dirname);
require("./gl_auto_wallet")(app, __dirname);

const ADMIN_USER=process.env.ADMIN_USER||"admin";
const ADMIN_PASS=process.env.ADMIN_PASS||"";
app.use(["/admin.html","/api/admin"],(req,res,next)=>{if(!ADMIN_PASS)return next();const h=String(req.headers.authorization||"");if(h.startsWith("Basic ")){const[u,p]=Buffer.from(h.slice(6),"base64").toString("utf8").split(":");if(u===ADMIN_USER&&p===ADMIN_PASS)return next();}res.set("WWW-Authenticate","Basic realm=\"GHOST LEGEND Admin\"");return res.status(401).send("Admin authentication required");});
app.listen(PORT, "0.0.0.0", () => {
  console.log("Server running on port " + PORT);
});const { requireAuth, requireAdmin } = require("./middleware/auth");
const profileRoutes = require("./routes/profile");

app.use("/api/profile", profileRoutes);
app.use("/api/admin", requireAdmin);
app.use("/api/withdrawals", requireAdmin);
