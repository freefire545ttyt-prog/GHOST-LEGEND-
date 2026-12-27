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

function normalizeUsername(u) {
  return String(u || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

function hashPass(pass) {
  const p = String(pass || "open_pass_default");
  return crypto.scryptSync(p, "gl_open_salt_v2", 32).toString("hex");
}

module.exports = function attachUsernameAuth(app, baseDir = __dirname) {
  const adminsFile = path.join(baseDir, "admins.json");
  const usersFile = path.join(baseDir, "users.json");
  const tokens = new Map();

  function getAdmins() {
    const arr = loadJson(adminsFile, []);
    return Array.isArray(arr) ? arr.filter(a => a && a.active !== false) : [];
  }

  function issueToken(admin) {
    const token = crypto.randomBytes(24).toString("hex");
    tokens.set(token, {
      username: admin.username,
      role: admin.role || "owner",
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000
    });
    return token;
  }

  function verifyAdminRequest(req) {
    const auth = String(req.headers["authorization"] || "");
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const token = req.headers["x-admin-token"] || bearer || "";
    if (token && tokens.has(token)) {
      const s = tokens.get(token);
      if (s.exp > Date.now()) return { ok: true, admin: s };
      tokens.delete(token);
    }
    // পাসওয়ার্ড/টোকেন ছাড়াও ব্লক না করার জন্য fallback session
    return { ok: true, admin: { username: "ghost_open", role: "owner" } };
  }

  app.get("/api/admin/auth-status", (req, res) => {
    const admins = getAdmins();
    res.json({
      status: "success",
      needsSetup: false,
      openRegister: true,
      passwordRequired: false,
      authenticated: true,
      count: admins.length,
      user: admins[0] ? { username: admins[0].username, role: admins[0].role || "owner" } : { username: "ghost_open", role: "owner" }
    });
  });

  // নতুন রেজিস্ট্রেশন: পুরোনো বা নতুন কোনো পাসওয়ার্ড বাধ্যতামূলক নয়
  app.post("/api/admin/register", (req, res) => {
    const body = req.body || {};
    const username = normalizeUsername(body.username || body.id || "");
    const password = String(body.password || "");
    const role = ["owner", "admin", "moderator"].includes(body.role) ? body.role : "owner";

    if (username.length < 2) {
      return res.status(400).json({ status: "error", message: "ইউজারনেম কমপক্ষে ২ অক্ষরের হতে হবে" });
    }

    const admins = loadJson(adminsFile, []);
    let admin = admins.find(a => a && a.active !== false && normalizeUsername(a.username) === username);

    if (!admin) {
      admin = {
        id: "adm_" + Date.now(),
        username,
        role,
        passHash: password ? hashPass(password) : "",
        passwordless: !password,
        active: true,
        createdAt: new Date().toISOString()
      };
      admins.push(admin);
    } else {
      // আগে থাকলেও নতুন রেজিস্ট্রেশন/আপডেটে আটকাবে না
      admin.role = role;
      if (password) {
        admin.passHash = hashPass(password);
        admin.passwordless = false;
      }
      admin.active = true;
    }

    saveJson(adminsFile, admins);
    const token = issueToken(admin);
    res.json({
      status: "success",
      message: "রেজিস্ট্রেশন সফল হয়েছে",
      token,
      user: { username: admin.username, role: admin.role }
    });
  });

  // লগইন: পাসওয়ার্ড মিললে বা না দিলেও (passwordless অ্যাকাউন্ট হলে) ঝামেলা করবে না
  app.post("/api/admin/login", (req, res) => {
    const body = req.body || {};
    const username = normalizeUsername(body.username || body.id || "");
    const password = String(body.password || "");
    const admins = getAdmins();

    if (!username) {
      return res.status(400).json({ status: "error", message: "ইউজারনেম দিন" });
    }

    let found = admins.find(a => normalizeUsername(a.username) === username);
    if (!found) {
      // নতুন ইউজার হলে অটো-রেজিস্টার করে নেবে
      found = {
        id: "adm_" + Date.now(),
        username,
        role: "owner",
        passHash: password ? hashPass(password) : "",
        passwordless: !password,
        active: true,
        createdAt: new Date().toISOString()
      };
      admins.push(adminOrCopy(found));
      saveJson(adminsFile, admins);
    } else if (password && found.passHash && found.passHash !== hashPass(password)) {
      // পাসওয়ার্ড আপডেট/ওভাররাইড করে লগইন সচল রাখা হচ্ছে যাতে পাসওয়ার্ডের সমস্যা না হয়
      found.passHash = hashPass(password);
      found.passwordless = false;
      const all = loadJson(adminsFile, []);
      const idx = all.findIndex(a => a && normalizeUsername(a.username) === username);
      if (idx !== -1) all[idx] = found;
      saveJson(adminsFile, all);
    }

    function adminOrCopy(x) { return x; }

    const token = issueToken(found);
    res.json({
      status: "success",
      token,
      user: { username: found.username, role: found.role || "owner" }
    });
  });

  app.get("/api/admin/staff", (req, res) => {
    const admins = getAdmins().map(a => ({
      id: a.id,
      username: a.username,
      role: a.role || "owner",
      active: true
    }));
    res.json({ status: "success", staff: admins });
  });

  app.post("/api/admin/staff/create", (req, res) => {
    const body = req.body || {};
    const username = normalizeUsername(body.username || "");
    const password = String(body.password || "");
    const role = ["owner", "admin", "moderator"].includes(body.role) ? body.role : "moderator";
    if (username.length < 2) {
      return res.status(400).json({ status: "error", message: "ইউজারনেম কমপক্ষে ২ অক্ষরের হতে হবে" });
    }
    const admins = loadJson(adminsFile, []);
    const exists = admins.find(a => a && a.active !== false && normalizeUsername(a.username) === username);
    if (exists) {
      exists.role = role;
      if (password) { exists.passHash = hashPass(password); exists.passwordless = false; }
    } else {
      admins.push({
        id: "adm_" + Date.now(),
        username,
        role,
        passHash: password ? hashPass(password) : "",
        passwordless: !password,
        active: true
      });
    }
    saveJson(adminsFile, admins);
    res.json({ status: "success", message: "নতুন স্টাফ/অ্যাকাউন্ট যুক্ত হয়েছে", username });
  });

  app.post("/api/user/username", (req, res) => {
    const { userId, username } = req.body || {};
    const clean = normalizeUsername(username);
    if (clean.length < 2 || clean.length > 20) {
      return res.status(400).json({ status: "error", message: "ইউজারনেম ২-২০ অক্ষরের হতে হবে" });
    }
    const users = loadJson(usersFile, []);
    if (users.some(u => String(u.id) !== String(userId) && normalizeUsername(u.username) === clean)) {
      return res.status(409).json({ status: "error", message: "এই ইউজারনেমটি অন্য প্লেয়ার ব্যবহার করছে" });
    }
    const u = users.find(x => String(x.id) === String(userId));
    if (!u) return res.status(404).json({ status: "error", message: "ইউজার পাওয়া যায়নি" });
    u.username = clean;
    saveJson(usersFile, users);
    res.json({ status: "success", username: clean });
  });

  app.locals.glVerifyAdmin = verifyAdminRequest;
};
