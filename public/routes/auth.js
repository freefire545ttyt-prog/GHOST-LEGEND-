const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const USERS_FILE = path.join(__dirname, "..", "users.json");
const TOKEN_SECRET = process.env.JWT_SECRET || "change-this-jwt-secret";

function readUsers() {
  try {
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, originalHex] = stored.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  return derived.length === original.length && crypto.timingSafeEqual(derived, original);
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch (_) {
    return null;
  }
}

function sanitizeUser(user) {
  return { id: user.id, username: user.username, name: user.name, role: user.role || "user" };
}

router.post("/register", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
  const name = String(req.body?.name || username).trim();
  const password = String(req.body?.password || "");

  if (username.length < 3) return res.status(400).json({ error: "ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে" });
  if (password.length < 6) return res.status(400).json({ error: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে" });

  const users = readUsers();
  if (users.some((u) => u.username === username)) {
    return res.status(409).json({ error: "এই ইউজারনেম আগে থেকেই আছে" });
  }

  const newUser = {
    id: `usr_${Date.now()}`,
    username,
    name: name || username,
    role: "user",
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  writeUsers(users);

  return res.status(201).json({
    status: "success",
    token: signToken({ id: newUser.id, role: newUser.role }),
    user: sanitizeUser(newUser),
  });
});

router.post("/login", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  const users = readUsers();
  const user = users.find((u) => u.username === username);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "ভুল ইউজারনেম বা পাসওয়ার্ড" });
  }

  return res.json({
    status: "success",
    token: signToken({ id: user.id, role: user.role || "user" }),
    user: sanitizeUser(user),
  });
});

router.get("/me", (req, res) => {
  const authHeader = String(req.headers.authorization || "");
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: "লগইন প্রয়োজন" });

  const user = readUsers().find((u) => u.id === payload.id);
  if (!user) return res.status(401).json({ error: "সেশন পাওয়া যায়নি" });

  return res.json({ status: "success", user: sanitizeUser(user) });
});

module.exports = router;
