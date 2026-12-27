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

function isAdmin(req) {
  const key = req.headers["x-admin-key"] || (req.body && req.body.adminKey) || "";
  return key === (process.env.ADMIN_KEY || "admin123");
}

function appendAudit(baseDir, entry) {
  const auditFile = path.join(baseDir, "audit.log");
  const line = JSON.stringify({ time: new Date().toISOString(), ...entry }) + "\n";
  fs.appendFileSync(auditFile, line, "utf8");
}

module.exports = function attachGhostLegendOps(app, baseDir = __dirname) {
  const usersFile = path.join(baseDir, "users.json");
  const joinsFile = path.join(baseDir, "joins.json");
  const tournamentsFile = path.join(baseDir, "tournaments.json");
  const backupDir = path.join(baseDir, "backups");

  // One-click JSON snapshot backup
  app.post("/api/admin/backup", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const targetDir = path.join(backupDir, "snap_" + stamp);
    fs.mkdirSync(targetDir, { recursive: true });

    const files = [
      "users.json", "rooms.json", "joins.json", "settings.json",
      "payments.json", "referrals.json", "sessions.json",
      "tournaments.json", "promos.json", "notices.json"
    ];
    const saved = [];
    for (const f of files) {
      const src = path.join(baseDir, f);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(targetDir, f));
        saved.push(f);
      }
    }
    appendAudit(baseDir, { action: "backup", count: saved.length, folder: path.basename(targetDir) });
    res.json({ status: "success", backup: path.basename(targetDir), files: saved });
  });

  // Cancel match & auto-refund joined players
  app.post("/api/admin/match-cancel-refund", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const { matchId, reason } = req.body || {};
    if (!matchId) return res.status(400).json({ status: "error", message: "matchId প্রয়োজন" });

    const tournaments = loadJson(tournamentsFile, []);
    const match = tournaments.find((t) => String(t.id) === String(matchId));
    if (match && match.status === "Refunded") {
      return res.status(409).json({ status: "error", message: "এই ম্যাচের রিফান্ড আগেই দেওয়া হয়েছে" });
    }

    const fee = Number((match && (match.entryFee || match.fee)) || 0);
    const joins = loadJson(joinsFile, []);
    const users = loadJson(usersFile, []);
    const affected = joins.filter((j) => String(j.matchId) === String(matchId));
    let refundedCount = 0;

    for (const j of affected) {
      const u = users.find((x) => (j.userId && String(x.id) === String(j.userId)) || (j.uid && String(x.uid) === String(j.uid)));
      if (u && fee > 0) {
        u.deposit = Number(u.deposit || 0) + fee;
        u.tx = u.tx || [];
        u.tx.unshift({
          type: "Match Refund",
          amount: "+" + fee + " ৳",
          method: "AutoRefund",
          trx: "M#" + matchId,
          status: "Approved",
          date: new Date().toLocaleString()
        });
        refundedCount++;
      }
    }

    if (match) match.status = "Refunded";
    saveJson(usersFile, users);
    saveJson(tournamentsFile, tournaments);
    appendAudit(baseDir, { action: "match-cancel-refund", matchId, refundedCount, fee, reason: reason || "" });
    res.json({ status: "success", refundedCount, fee });
  });

  // Publish match results & distribute prize to withdrawable wallet
  app.post("/api/admin/match-result", (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ status: "error", message: "ভুল Admin Password" });
    const { matchId, perKill = 0, results = [] } = req.body || {};
    if (!Array.isArray(results) || !results.length) {
      return res.status(400).json({ status: "error", message: "results অ্যারে দিন" });
    }

    const users = loadJson(usersFile, []);
    const updated = [];

    for (const item of results) {
      const u = users.find((x) => (item.userId && String(x.id) === String(item.userId)) || (item.uid && String(x.uid) === String(item.uid)));
      if (!u) continue;
      const kills = Math.max(0, Number(item.kills || 0));
      const prize = Math.max(0, Number(item.prize || 0)) + kills * Math.max(0, Number(perKill || 0));
      const isWinner = Number(item.rank || 0) === 1;

      u.played = Number(u.played || 0) + 1;
      u.kills = Number(u.kills || 0) + kills;
      if (isWinner) u.won = Number(u.won || 0) + 1;

      if (prize > 0) {
        u.withdrawable = Number(u.withdrawable || 0) + prize;
        u.tx = u.tx || [];
        u.tx.unshift({
          type: "Match Prize (" + (matchId || "GL") + ")",
          amount: "+" + prize + " ৳",
          method: "Prize",
          trx: "R#" + (matchId || Date.now()),
          status: "Approved",
          date: new Date().toLocaleString()
        });
      }
      updated.push({ userId: u.id, uid: u.uid || "", kills, prize, won: isWinner });
    }

    saveJson(usersFile, users);
    appendAudit(baseDir, { action: "match-result", matchId, count: updated.length });
    res.json({ status: "success", updated });
  });
};
