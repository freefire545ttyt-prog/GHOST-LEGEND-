const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

function loadJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8") || JSON.stringify(fallback));
  } catch (_) {
    return fallback;
  }
}

function saveJson(file, data) {
  const tmp = file + ".tmp." + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

function loadEnv(baseDir) {
  const envFile = path.join(baseDir, ".env");
  if (!fs.existsSync(envFile)) return;
  fs.readFileSync(envFile, "utf8").split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  });
}

function isAdmin(req) {
  const key = req.headers["x-admin-key"] || (req.body && req.body.adminKey) || "";
  return key === (process.env.ADMIN_KEY || "admin123");
}

function getAuthUser(req, baseDir) {
  const h = req.headers["authorization"] || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : (req.headers["x-auth-token"] || "");
  if (!token) return null;
  const sessions = loadJson(path.join(baseDir, "sessions.json"), {});
  const rec = sessions[token];
  if (!rec) return null;
  const users = loadJson(path.join(baseDir, "users.json"), []);
  const user = users.find((u) => String(u.id) === String(rec.userId));
  return user ? { user, users, token } : null;
}

function rotateLog(logFile, maxBytes = 1024 * 1024) {
  try {
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > maxBytes) {
      fs.renameSync(logFile, logFile + ".old");
    }
  } catch (_) {}
}

module.exports = function attachGhostLegendAddon(app, baseDir = __dirname) {
  require("./gl_admin_app")(app, baseDir);
  require("./gl_ops")(app, baseDir);
  loadEnv(baseDir);

  const usersFile = path.join(baseDir, "users.json");
  const roomsFile = path.join(baseDir, "rooms.json");
  const joinsFile = path.join(baseDir, "joins.json");
  const settingsFile = path.join(baseDir, "settings.json");
  const tournamentsFile = path.join(baseDir, "tournaments.json");
  const promosFile = path.join(baseDir, "promos.json");
  const noticesFile = path.join(baseDir, "notices.json");
  const paymentsFile = path.join(baseDir, "payments.json");
  const referralsFile = path.join(baseDir, "referrals.json");
  const sessionsFile = path.join(baseDir, "sessions.json");
  const uploadsDir = path.join(baseDir, "public", "uploads");
  const logFile = path.join(baseDir, "server.log");

  // Simple rate limiter for auth & wallet spam
  const hits = new Map();
  app.use((req, res, next) => {
    rotateLog(logFile);
    if (!req.path.startsWith("/api/")) return next();
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "ip";
    const key = ip + ":" + (req.path.includes("login") || req.path.includes("wallet") ? "strict" : "gen");
    const now = Date.now();
    const win = 60 * 1000;
    const limit = key.endsWith(":strict") ? 25 : 180;
    const arr = (hits.get(key) || []).filter((t) => now - t < win);
    arr.push(now);
    hits.set(key, arr);
    if (arr.length > limit) {
      return res.status(429).json({ status: "error", message: "অতিরিক্ত রিকোয়েস্ট, কিছুক্ষণ পর চেষ্টা করুন" });
    }
    next();
  });

  // Payment methods config
  app.get("/api/wallet/methods", (req, res) => {
    const cfg = loadJson(paymentsFile, { depositMethods: [], withdrawMethods: [] });
    res.json({ status: "success", ...cfg });
  });

  app.post("/api/admin/wallet-methods", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const body = req.body || {};
    const cfg = loadJson(paymentsFile, { depositMethods: [], withdrawMethods: [] });
    if (Array.isArray(body.depositMethods)) cfg.depositMethods = body.depositMethods;
    if (Array.isArray(body.withdrawMethods)) cfg.withdrawMethods = body.withdrawMethods;
    saveJson(paymentsFile, cfg);
    res.json({ status: "success", ...cfg });
  });

  // Method, limit & TrxID format validation + duplicate TrxID guard
  app.use("/api/wallet/request", (req, res, next) => {
    if (req.method !== "POST") return next();
    const cfg = loadJson(paymentsFile, { depositMethods: [], withdrawMethods: [] });
    const type = (req.body && req.body.type) === "withdraw" ? "withdraw" : "deposit";
    const method = String((req.body && req.body.method) || "").trim().toLowerCase();
    const amount = Number((req.body && req.body.amount) || 0);
    const trx = String((req.body && req.body.trx) || "").trim();

    const list = type === "withdraw" ? cfg.withdrawMethods : cfg.depositMethods;
    const found = (list || []).find((m) => m.enabled !== false && (m.id === method || String(m.name).toLowerCase() === method));
    if (list && list.length && !found) {
      return res.status(400).json({ status: "error", message: "bKash, Nagad, Rocket বা Upay সিলেক্ট করুন" });
    }
    if (found && (amount < Number(found.min || 0) || amount > Number(found.max || 999999))) {
      return res.status(400).json({ status: "error", message: found.name + " লিমিট " + found.min + "-" + found.max + " ৳" });
    }

    if (type === "deposit") {
      if (!/^[A-Za-z0-9_-]{6,24}$/.test(trx)) {
        return res.status(400).json({ status: "error", message: "সঠিক TrxID দিন (কমপক্ষে ৬ অক্ষর)" });
      }
      const users = loadJson(usersFile, []);
      const dup = users.some((u) =>
        (u.tx || []).some((t) => String(t.trx || "").trim().toLowerCase() === trx.toLowerCase() && t.status !== "Rejected")
      );
      if (dup) {
        return res.status(409).json({ status: "error", message: "এই TrxID দিয়ে আগেই রিকোয়েস্ট জমা হয়েছে" });
      }
    }
    next();
  });

  // Referral claim (after first approved deposit or match join)
  app.post("/api/referral/claim", (req, res) => {
    const auth = getAuthUser(req, baseDir);
    if (!auth) return res.status(401).json({ status: "error", message: "লগইন প্রয়োজন" });
    const code = String((req.body && req.body.code) || "").trim().toUpperCase();
    if (!code) return res.status(400).json({ status: "error", message: "রেফার কোড দিন" });

    const refs = loadJson(referralsFile, {});
    if (refs[auth.user.id]) {
      return res.status(409).json({ status: "error", message: "রেফার বোনাস আগেই নেওয়া হয়েছে" });
    }
    const referrer = auth.users.find((u) => String(u.id) !== String(auth.user.id) && String(u.refCode || ("GL" + u.id)).toUpperCase() === code);
    if (!referrer) return res.status(404).json({ status: "error", message: "সঠিক রেফার কোড পাওয়া যায়নি" });

    const bonus = Number(process.env.REF_BONUS || 10);
    auth.user.deposit = Number(auth.user.deposit || 0) + bonus;
    referrer.deposit = Number(referrer.deposit || 0) + bonus;
    const now = new Date().toLocaleString();
    auth.user.tx = auth.user.tx || [];
    referrer.tx = referrer.tx || [];
    auth.user.tx.unshift({ type: "Referral Bonus", amount: "+" + bonus + " ৳", method: "Ref", trx: code, status: "Approved", date: now });
    referrer.tx.unshift({ type: "Referral Reward", amount: "+" + bonus + " ৳", method: "Ref", trx: "U#" + auth.user.id, status: "Approved", date: now });

    refs[auth.user.id] = { referrerId: referrer.id, bonus, date: now };
    saveJson(referralsFile, refs);
    saveJson(usersFile, auth.users);
    res.json({ status: "success", message: bonus + " ৳ রেফার বোনাস যুক্ত হয়েছে", deposit: auth.user.deposit });
  });

  // Session check & logout
  app.get("/api/session/check", (req, res) => {
    const auth = getAuthUser(req, baseDir);
    if (!auth) return res.status(401).json({ status: "error", message: "Session expired" });
    if (auth.user.banned) return res.status(403).json({ status: "error", message: "অ্যাকাউন্ট ব্যান করা হয়েছে" });
    const { password, ...safe } = auth.user;
    res.json({ status: "success", user: { ...safe, refCode: auth.user.refCode || ("GL" + auth.user.id) } });
  });

  app.post("/api/session/logout", (req, res) => {
    const auth = getAuthUser(req, baseDir);
    if (auth) {
      const s = loadJson(sessionsFile, {});
      delete s[auth.token];
      saveJson(sessionsFile, s);
    }
    res.json({ status: "success" });
  });

  // Leaderboard
  app.get("/api/leaderboard", (req, res) => {
    const users = loadJson(usersFile, []);
    const top = users
      .filter((u) => !u.banned)
      .map((u) => ({
        id: u.id,
        name: u.name || "Ghost",
        kills: Number(u.kills || 0),
        won: Number(u.won || 0),
        played: Number(u.played || 0)
      }))
      .sort((a, b) => b.won - a.won || b.kills - a.kills)
      .slice(0, 20);
    res.json({ status: "success", leaderboard: top });
  });

  // Notifications
  app.get("/api/notifications", (req, res) => {
    res.json({ status: "success", notices: loadJson(noticesFile, []).slice(0, 30) });
  });

  // Promo apply
  app.post("/api/promo/apply", (req, res) => {
    const auth = getAuthUser(req, baseDir);
    if (!auth) return res.status(401).json({ status: "error", message: "লগইন প্রয়োজন" });
    const code = String((req.body && req.body.code) || "").trim().toUpperCase();
    const promos = loadJson(promosFile, {});
    const bonus = Number(promos[code] || 0);
    if (!bonus) return res.status(404).json({ status: "error", message: "ভুল বা মেয়াদোত্তীর্ণ প্রোমো কোড" });
    auth.user.usedPromos = auth.user.usedPromos || [];
    if (auth.user.usedPromos.includes(code)) {
      return res.status(409).json({ status: "error", message: "এই কোড আগেই ব্যবহার করেছেন" });
    }
    auth.user.usedPromos.push(code);
    auth.user.deposit = Number(auth.user.deposit || 0) + bonus;
    auth.user.tx = auth.user.tx || [];
    auth.user.tx.unshift({
      type: "Promo Bonus (" + code + ")",
      amount: "+" + bonus + " ৳",
      method: "Promo",
      trx: code,
      status: "Approved",
      date: new Date().toLocaleString()
    });
    saveJson(usersFile, auth.users);
    res.json({ status: "success", message: bonus + " ৳ বোনাস যুক্ত হয়েছে", deposit: auth.user.deposit });
  });

  // Proof upload
  app.post("/api/proof/upload", (req, res) => {
    const auth = getAuthUser(req, baseDir);
    if (!auth) return res.status(401).json({ status: "error", message: "লগইন প্রয়োজন" });
    const dataUrl = String((req.body && req.body.image) || "");
    const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!m) return res.status(400).json({ status: "error", message: "সঠিক ছবি দিন" });
    fs.mkdirSync(uploadsDir, { recursive: true });
    const ext = m[1].toLowerCase() === "jpeg" ? "jpg" : m[1].toLowerCase();
    const fname = "proof_" + auth.user.id + "_" + Date.now() + "_" + crypto.randomBytes(2).toString("hex") + "." + ext;
    fs.writeFileSync(path.join(uploadsDir, fname), Buffer.from(m[2], "base64"));
    res.json({ status: "success", url: "/uploads/" + fname });
  });

  // Locked room check + my matches sync
  app.get("/api/my-matches", (req, res) => {
    const joins = loadJson(joinsFile, []);
    const rooms = loadJson(roomsFile, {});
    const uid = String(req.query.uid || "").trim();
    const mine = joins
      .filter((j) => !uid || String(j.uid) === uid)
      .map((j) => {
        const r = rooms[j.matchId];
        const unlocked = !!(r && (r.roomId || r.pass));
        return { ...j, unlocked, roomId: unlocked ? r.roomId : null, pass: unlocked ? r.pass : null };
      });
    res.json({ status: "success", matches: mine });
  });

  app.get("/api/room-secure/:matchId", (req, res) => {
    const matchId = req.params.matchId;
    let uid = String(req.query.uid || "").trim();
    const auth = getAuthUser(req, baseDir);
    if (auth && auth.user && auth.user.uid) uid = String(auth.user.uid).trim();
    const joins = loadJson(joinsFile, []);
    const rooms = loadJson(roomsFile, {});
    const joined = uid && joins.some((j) => String(j.matchId) === String(matchId) && String(j.uid) === uid);
    if (!joined) {
      return res.status(403).json({ status: "locked", message: "আগে এই ম্যাচে জয়েন করুন।" });
    }
    const r = rooms[matchId];
    if (!r || (!r.roomId && !r.pass)) {
      return res.json({ status: "waiting", message: "ম্যাচ শুরুর ১০ মিনিট আগে রুম আইডি ও পাসওয়ার্ড দেওয়া হবে।" });
    }
    res.json({ status: "unlocked", roomId: r.roomId, pass: r.pass });
  });

  // Maintenance
  app.get("/api/settings/maintenance", (req, res) => {
    const settings = loadJson(settingsFile, {});
    res.json({ status: "success", maintenance: !!settings.maintenance, message: settings.maintenanceMsg || "আপডেট চলছে।" });
  });

  app.post("/api/admin/maintenance", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const settings = loadJson(settingsFile, {});
    settings.maintenance = !!(req.body && req.body.maintenance);
    if (req.body && req.body.message) settings.maintenanceMsg = String(req.body.message);
    saveJson(settingsFile, settings);
    res.json({ status: "success", maintenance: settings.maintenance });
  });

  // Admin wallet queue & actions
  app.get("/api/admin/wallet-requests", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const users = loadJson(usersFile, []);
    const pending = [];
    users.forEach((u) => {
      (u.tx || []).forEach((t, txIndex) => {
        if (t.status === "Pending") {
          pending.push({
            userId: u.id, name: u.name, phone: u.phone,
            txIndex, type: t.type, amount: t.amount,
            method: t.method, trx: t.trx, date: t.date
          });
        }
      });
    });
    res.json({ status: "success", pending });
  });

  app.post("/api/admin/wallet-action", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const { userId, txIndex, action } = req.body || {};
    const users = loadJson(usersFile, []);
    const u = users.find((x) => String(x.id) === String(userId));
    if (!u || !u.tx || !u.tx[txIndex]) return res.status(404).json({ status: "error", message: "রিকোয়েস্ট নেই" });
    const tx = u.tx[txIndex];
    const amt = Math.abs(Number(String(tx.amount).replace(/[^0-9.-]/g, "")) || 0);
    if (tx.status !== "Pending") return res.status(400).json({ status: "error", message: "আগেই প্রসেস হয়েছে" });
    if (action === "approve") {
      tx.status = "Approved";
      if (String(tx.type).includes("Deposit")) u.deposit = Number(u.deposit || 0) + amt;
    } else {
      tx.status = "Rejected";
      if (String(tx.type).includes("Withdraw")) u.withdrawable = Number(u.withdrawable || 0) + amt;
    }
    saveJson(usersFile, users);
    res.json({ status: "success", message: tx.status + " সম্পন্ন" });
  });

  // Admin users, ban, balance adjust, match clone, notice
  app.get("/api/admin/users", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const users = loadJson(usersFile, []).map((u) => ({
      id: u.id, name: u.name, phone: u.phone, uid: u.uid || "",
      deposit: Number(u.deposit || 0), withdrawable: Number(u.withdrawable || 0),
      banned: !!u.banned
    }));
    res.json({ status: "success", users });
  });

  app.post("/api/admin/user-action", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const { userId, action, amount, wallet } = req.body || {};
    const users = loadJson(usersFile, []);
    const u = users.find((x) => String(x.id) === String(userId));
    if (!u) return res.status(404).json({ status: "error", message: "ইউজার নেই" });
    if (action === "ban") u.banned = true;
    if (action === "unban") u.banned = false;
    if (action === "adjust") {
      const val = Number(amount || 0);
      const field = wallet === "withdrawable" ? "withdrawable" : "deposit";
      u[field] = Math.max(0, Number(u[field] || 0) + val);
      u.tx = u.tx || [];
      u.tx.unshift({
        type: "Admin Adjust (" + field + ")",
        amount: (val >= 0 ? "+" : "") + val + " ৳",
        method: "Admin",
        trx: "-",
        status: "Approved",
        date: new Date().toLocaleString()
      });
    }
    saveJson(usersFile, users);
    res.json({ status: "success", message: "আপডেট সম্পন্ন" });
  });

  app.post("/api/admin/match-clone", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const list = loadJson(tournamentsFile, []);
    const src = list.find((t) => String(t.id) === String(req.body && req.body.matchId)) || list[0];
    if (!src) return res.status(404).json({ status: "error", message: "ক্লোন করার মতো ম্যাচ নেই" });
    const copy = { ...src, id: String(Date.now()), title: (src.title || "Match") + " (Copy)", joined: 0 };
    list.unshift(copy);
    saveJson(tournamentsFile, list);
    res.json({ status: "success", match: copy });
  });

  app.post("/api/admin/notice", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const text = String((req.body && req.body.text) || "").trim();
    if (!text) return res.status(400).json({ status: "error", message: "নোটিস লিখুন" });
    const notices = loadJson(noticesFile, []);
    notices.unshift({ id: Date.now(), text, date: new Date().toLocaleString() });
    saveJson(noticesFile, notices.slice(0, 50));
    res.json({ status: "success" });
  });
};
