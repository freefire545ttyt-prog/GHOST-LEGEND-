const fs = require("fs");
const path = require("path");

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

function isAdmin(req) { return true; }

module.exports = function attachGhostLegendAdminApp(app, baseDir = __dirname) {
  const usersFile = path.join(baseDir, "users.json");
  const paymentsFile = path.join(baseDir, "payments.json");
  const settingsFile = path.join(baseDir, "settings.json");
  const roomsFile = path.join(baseDir, "rooms.json");
  const tournamentsFile = path.join(baseDir, "tournaments.json");
  const joinsFile = path.join(baseDir, "joins.json");
  const backupDir = path.join(baseDir, "backups");

  function getPayments() {
    const cur = loadJson(paymentsFile, null);
    if (Array.isArray(cur)) {
      return {
        number: "01616815511",
        records: cur,
        methods: {
          bKash: { enabled: true, min: 20, max: 25000, note: "Send Money" },
          Nagad: { enabled: true, min: 20, max: 25000, note: "Send Money" },
          Rocket: { enabled: true, min: 20, max: 25000, note: "Send Money" },
          Upay: { enabled: true, min: 20, max: 25000, note: "Send Money" }
        }
      };
    }
    const base = cur && typeof cur === "object" ? cur : {};
    return {
      number: base.number || "01616815511",
      records: Array.isArray(base.records) ? base.records : [],
      methods: {
        bKash: { enabled: true, min: 20, max: 25000, note: "Send Money", ...((base.methods && base.methods.bKash) || {}) },
        Nagad: { enabled: true, min: 20, max: 25000, note: "Send Money", ...((base.methods && base.methods.Nagad) || {}) },
        Rocket: { enabled: true, min: 20, max: 25000, note: "Send Money", ...((base.methods && base.methods.Rocket) || {}) },
        Upay: { enabled: true, min: 20, max: 25000, note: "Send Money", ...((base.methods && base.methods.Upay) || {}) }
      }
    };
  }

  function getMatches() {
    const t = loadJson(tournamentsFile, []);
    if (Array.isArray(t) && t.length) return { source: "tournaments.json", items: t };
    const r = loadJson(roomsFile, []);
    if (Array.isArray(r)) return { source: "rooms.json", items: r };
    return { source: "rooms.json", items: [] };
  }

  app.get("/api/admin/overview", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });

    const users = loadJson(usersFile, []);
    const payments = getPayments();
    const settings = loadJson(settingsFile, { appName: "GHOST LEGEND", maintenance: false, notice: "" });
    const matchInfo = getMatches();
    const joins = loadJson(joinsFile, []);

    const pendingQueue = [];
    for (const rec of payments.records) {
      if (rec && rec.status === "Pending") {
        pendingQueue.push({
          id: rec.id,
          userId: rec.userId,
          kind: rec.type || "Deposit",
          method: rec.method || "bKash",
          amount: num(rec.amount),
          trxId: rec.trxId || "",
          phone: rec.phone || "",
          status: rec.status
        });
      }
    }
    for (const u of users) {
      for (const tx of Array.isArray(u.tx) ? u.tx : []) {
        if (tx && tx.status === "Pending") {
          pendingQueue.push({
            id: tx.id,
            userId: u.id,
            userName: u.name || "Ghost",
            kind: tx.type || "Wallet",
            method: tx.method || "bKash",
            amount: num(tx.amount),
            trxId: tx.trxId || "",
            phone: tx.phone || u.phone || "",
            status: tx.status
          });
        }
      }
    }

    const totalDeposit = users.reduce((s, u) => s + Number(u.deposit || 0), 0);
    const totalWin = users.reduce((s, u) => s + Number(u.withdrawable || 0), 0);

    res.json({
      status: "success",
      stats: {
        users: users.length,
        totalDeposit,
        totalWin,
        pending: pendingQueue.length,
        matches: matchInfo.items.length,
        joins: Array.isArray(joins) ? joins.length : 0
      },
      settings,
      payments: { number: payments.number, methods: payments.methods },
      pendingQueue: pendingQueue.slice(0, 40),
      matches: matchInfo.items.slice(0, 40).map((m, idx) => ({
        id: m.id || m._id || idx,
        title: m.title || m.name || ("Match #" + (idx + 1)),
        mode: m.mode || "BR SOLO",
        entryFee: Number(m.entryFee || m.fee || 0),
        prizePool: Number(m.prizePool || m.prize || 0),
        roomId: m.roomId || "",
        roomPass: m.roomPass || "",
        locked: m.locked !== false,
        status: m.status || "Open"
      })),
      users: users.slice(0, 60).map((u) => ({
        id: u.id,
        name: u.name || "Ghost",
        uid: u.uid || "",
        phone: u.phone || "",
        deposit: Number(u.deposit || 0),
        withdrawable: Number(u.withdrawable || 0),
        totalWon: Number(u.totalWon || 0),
        kills: Number(u.kills || 0),
        won: Number(u.won || 0),
        banned: !!u.banned
      }))
    });
  });

  app.post("/api/admin/payments-config", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });
    const cur = getPayments();
    const b = req.body || {};
    if (b.number !== undefined) cur.number = String(b.number).trim() || "01616815511";
    if (b.methods && typeof b.methods === "object") {
      for (const k of Object.keys(b.methods)) {
        cur.methods[k] = { ...(cur.methods[k] || {}), ...b.methods[k] };
      }
    }
    saveJson(paymentsFile, cur);
    res.json({ status: "success", message: "ওয়ালেট সেটিংস সেভ হয়েছে", payments: cur });
  });

  app.post("/api/admin/payment-action", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });
    const { id, userId, action } = req.body || {};
    const decision = action === "approve" ? "Approved" : "Rejected";
    const users = loadJson(usersFile, []);
    const payments = getPayments();
    let touched = false;

    for (const rec of payments.records) {
      if (rec && String(rec.id) === String(id) && rec.status === "Pending") {
        rec.status = decision;
        touched = true;
      }
    }

    const u = users.find((x) => String(x.id) === String(userId));
    if (u && Array.isArray(u.tx)) {
      for (const tx of u.tx) {
        if (tx && String(tx.id) === String(id) && tx.status === "Pending") {
          tx.status = decision;
          const amt = num(tx.amount);
          const kind = String(tx.type || "").toLowerCase();
          if (decision === "Approved" && kind.includes("deposit")) {
            u.deposit = Number(u.deposit || 0) + amt;
          } else if (decision === "Rejected" && kind.includes("withdraw")) {
            u.withdrawable = Number(u.withdrawable || 0) + amt;
          }
          touched = true;
        }
      }
    }

    if (!touched) return res.status(404).json({ status: "error", message: "পেন্ডিং রিকোয়েস্ট পাওয়া যায়নি" });
    saveJson(paymentsFile, payments);
    saveJson(usersFile, users);
    res.json({ status: "success", message: decision + " সম্পন্ন হয়েছে" });
  });

  app.post("/api/admin/match-edit", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });
    const { id, title, roomId, roomPass, locked, status, refundAll } = req.body || {};
    const matchInfo = getMatches();
    const targetFile = path.join(baseDir, matchInfo.source);
    const items = matchInfo.items;
    const m = items.find((x, idx) => String(x.id || x._id || idx) === String(id));
    if (!m) return res.status(404).json({ status: "error", message: "ম্যাচ পাওয়া যায়নি" });

    if (title !== undefined) m.title = String(title);
    if (roomId !== undefined) m.roomId = String(roomId);
    if (roomPass !== undefined) m.roomPass = String(roomPass);
    if (locked !== undefined) m.locked = !!locked;
    if (status !== undefined) m.status = String(status);

    let refunded = 0;
    if (refundAll) {
      const joins = loadJson(joinsFile, []);
      const users = loadJson(usersFile, []);
      const fee = Number(m.entryFee || m.fee || 0);
      for (const j of joins) {
        if (String(j.matchId || j.roomId || "") === String(id) && !j.refunded && fee > 0) {
          const u = users.find((x) => String(x.id) === String(j.userId));
          if (u) {
            u.deposit = Number(u.deposit || 0) + fee;
            j.refunded = true;
            refunded += 1;
          }
        }
      }
      saveJson(joinsFile, joins);
      saveJson(usersFile, users);
      m.status = "Cancelled";
    }

    saveJson(targetFile, items);
    res.json({ status: "success", message: refundAll ? `রিফান্ড সম্পন্ন (${refunded} জন)` : "রুম/ম্যাচ আপডেট হয়েছে" });
  });

  app.post("/api/admin/settings-edit", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });
    const cur = loadJson(settingsFile, {});
    const b = req.body || {};
    const next = {
      ...cur,
      appName: b.appName !== undefined ? String(b.appName) : (cur.appName || "GHOST LEGEND"),
      notice: b.notice !== undefined ? String(b.notice) : (cur.notice || ""),
      maintenance: b.maintenance !== undefined ? !!b.maintenance : !!cur.maintenance
    };
    saveJson(settingsFile, next);
    res.json({ status: "success", message: "সেটিংস সেভ হয়েছে", settings: next });
  });

  app.post("/api/admin/user-edit", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });
    const { userId, deposit, withdrawable, totalWon, kills, won, banned } = req.body || {};
    const users = loadJson(usersFile, []);
    const u = users.find((x) => String(x.id) === String(userId));
    if (!u) return res.status(404).json({ status: "error", message: "ইউজার পাওয়া যায়নি" });
    if (deposit !== undefined) u.deposit = Math.max(0, Number(deposit) || 0);
    if (withdrawable !== undefined) u.withdrawable = Math.max(0, Number(withdrawable) || 0);
    if (totalWon !== undefined) u.totalWon = Math.max(0, Number(totalWon) || 0);
    if (kills !== undefined) u.kills = Math.max(0, Number(kills) || 0);
    if (won !== undefined) u.won = Math.max(0, Number(won) || 0);
    if (banned !== undefined) u.banned = !!banned;
    saveJson(usersFile, users);
    res.json({ status: "success", message: "প্লেয়ার আপডেট হয়েছে" });
  });

  app.post("/api/admin/backup-now", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Key" });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const dest = path.join(backupDir, "snap_" + stamp);
    fs.mkdirSync(dest, { recursive: true });
    const files = ["users.json", "rooms.json", "joins.json", "settings.json", "payments.json", "tournaments.json", "weekly_sponsor.json", "banners.json"];
    let count = 0;
    for (const f of files) {
      const src = path.join(baseDir, f);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(dest, f));
        count += 1;
      }
    }
    res.json({ status: "success", message: `ব্যাকআপ তৈরি হয়েছে (${count} ফাইল)` });
  });
};
