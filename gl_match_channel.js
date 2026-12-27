const fs = require("fs");
const path = require("path");

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8") || JSON.stringify(fallback));
  } catch (_) {
    return fallback;
  }
}

function writeJson(file, data) {
  const tmp = file + ".tmp." + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

module.exports = function attachMatchChannel(app, baseDir = __dirname) {
  const matchesFile = path.join(baseDir, "matches.json");
  const usersFile = path.join(baseDir, "users.json");
  const adminsFile = path.join(baseDir, "admins.json");

  app.get("/api/admin/matches", (req, res) => {
    res.json({ status: "success", matches: readJson(matchesFile, []) });
  });

  app.post("/api/admin/matches/create", (req, res) => {
    const d = req.body || {};
    const title = String(d.title || "").trim();
    if (!title) return res.status(400).json({ status: "error", message: "ম্যাচের নাম দিন" });
    const matches = readJson(matchesFile, []);
    const m = {
      id: "m_" + Date.now(),
      title,
      mode: ["BR", "CS", "LW"].includes(d.mode) ? d.mode : "BR",
      entryFee: Number(d.entryFee || 0),
      prizePool: Number(d.prizePool || 0),
      roomId: String(d.roomId || "").trim(),
      roomPass: String(d.roomPass || "").trim(),
      locked: false,
      joined: [],
      createdAt: new Date().toISOString()
    };
    matches.unshift(m);
    writeJson(matchesFile, matches);
    res.json({ status: "success", message: "ম্যাচ সেভ হয়েছে", match: m });
  });

  app.post("/api/admin/matches/control", (req, res) => {
    const d = req.body || {};
    const matches = readJson(matchesFile, []);
    const idx = matches.findIndex(x => String(x.id) === String(d.id));
    if (idx === -1) return res.status(404).json({ status: "error", message: "ম্যাচ পাওয়া যায়নি" });

    if (d.action === "delete") {
      matches.splice(idx, 1);
      writeJson(matchesFile, matches);
      return res.json({ status: "success", message: "ম্যাচ ডিলিট হয়েছে" });
    }

    const m = matches[idx];
    if (d.title !== undefined) m.title = String(d.title).trim() || m.title;
    if (d.mode !== undefined && ["BR", "CS", "LW"].includes(d.mode)) m.mode = d.mode;
    if (d.entryFee !== undefined) m.entryFee = Number(d.entryFee || 0);
    if (d.prizePool !== undefined) m.prizePool = Number(d.prizePool || 0);
    if (d.roomId !== undefined) m.roomId = String(d.roomId).trim();
    if (d.roomPass !== undefined) m.roomPass = String(d.roomPass).trim();
    if (d.locked !== undefined) m.locked = Boolean(d.locked);

    if (d.action === "refund") {
      const users = readJson(usersFile, []);
      const joined = Array.isArray(m.joined) ? m.joined : [];
      joined.forEach(uid => {
        const u = users.find(x => String(x.id) === String(uid));
        if (u) u.deposit = Number(u.deposit || 0) + Number(m.entryFee || 0);
      });
      m.joined = [];
      writeJson(usersFile, users);
      writeJson(matchesFile, matches);
      return res.json({ status: "success", message: `${joined.length} জনকে রিফান্ড করা হয়েছে` });
    }

    writeJson(matchesFile, matches);
    res.json({ status: "success", message: "ম্যাচ আপডেট ও সেভ হয়েছে", match: m });
  });

  app.post("/api/admin/channel-register", (req, res) => {
    const d = req.body || {};
    const username = String(d.username || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (username.length < 2) return res.status(400).json({ status: "error", message: "ইউজারনেম কমপক্ষে ২ অক্ষর হতে হবে" });
    const admins = readJson(adminsFile, []);
    let admin = admins.find(a => a && String(a.username || "").toLowerCase() === username);
    if (!admin) {
      admin = { id: "adm_" + Date.now(), username, role: d.role || "owner", passwordless: true, active: true, createdAt: new Date().toISOString() };
      admins.push(admin);
    } else {
      admin.active = true;
      admin.updatedAt = new Date().toISOString();
    }
    writeJson(adminsFile, admins);
    res.json({ status: "success", message: "অ্যাডমিন চ্যানেলে সেভ হয়েছে", user: { username: admin.username, role: admin.role } });
  });
};
