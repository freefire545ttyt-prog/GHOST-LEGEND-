const fs = require("fs");
const path = require("path");

const USERS_FILE = path.join(__dirname, "users.json");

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

function attachLocalAuth(app) {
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
}

module.exports = { attachLocalAuth };
