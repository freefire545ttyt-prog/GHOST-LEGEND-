const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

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

function normTrx(t) {
  return String(t || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
}

module.exports = function attachAutoWallet(app, baseDir = __dirname) {
  const usersFile = path.join(baseDir, "users.json");
  const trxFile = path.join(baseDir, "processed_trx.json");
  const reqFile = path.join(baseDir, "deposit_requests.json");
  const WEBHOOK_SECRET = process.env.GL_WEBHOOK_SECRET || "gl_secret_change_me";

  function creditUser(userId, amount, meta) {
    const users = readJson(usersFile, []);
    let u = users.find(x => String(x.id) === String(userId));
    if (!u) {
      u = { id: String(userId || "u_" + Date.now()), username: String(userId || "player"), deposit: 0, winning: 0 };
      users.push(u);
    }
    const amt = Number(amount || 0);
    u.deposit = Number(u.deposit || 0) + amt;
    u.transactions = Array.isArray(u.transactions) ? u.transactions : [];
    u.transactions.unshift({
      id: "tx_" + Date.now(),
      type: "deposit_auto",
      amount: amt,
      trxId: meta.trxId,
      method: meta.method,
      status: "credited",
      at: new Date().toISOString()
    });
    writeJson(usersFile, users);
    return u;
  }

  // ১. Gateway / Webhook Auto-Verify Endpoint
  app.post("/api/payments/webhook", (req, res) => {
    const sig = String(req.headers["x-gl-signature"] || "");
    const raw = JSON.stringify(req.body || {});
    const expected = crypto.createHmac("sha256", WEBHOOK_SECRET).update(raw).digest("hex");
    if (process.env.GL_WEBHOOK_SECRET && sig !== expected) {
      return res.status(401).json({ status: "error", message: "Invalid webhook signature" });
    }

    const d = req.body || {};
    const trxId = normTrx(d.trxId || d.transactionId);
    const amount = Number(d.amount || 0);
    const method = String(d.method || "bkash").toLowerCase();
    const userId = String(d.userId || "").trim();

    if (!trxId || amount <= 0 || !userId) {
      return res.status(400).json({ status: "error", message: "userId, amount, trxId প্রয়োজন" });
    }

    const processed = readJson(trxFile, {});
    if (processed[trxId]) {
      return res.json({ status: "duplicate", message: "এই TrxID আগেই ক্রেডিট হয়েছে", trxId });
    }

    const user = creditUser(userId, amount, { trxId, method });
    processed[trxId] = { userId, amount, method, status: "credited", at: new Date().toISOString() };
    writeJson(trxFile, processed);

    res.json({ status: "success", message: "অটো ব্যালেন্স অ্যাড হয়েছে", balance: user.deposit, trxId });
  });

  // ২. Player Add Money (Duplicate Check + Auto-Match if Webhook Log Exists, else Pending)
  app.post("/api/wallet/add-auto", (req, res) => {
    const d = req.body || {};
    const userId = String(d.userId || "guest").trim();
    const method = String(d.method || "bkash").toLowerCase();
    const amount = Number(d.amount || 0);
    const trxId = normTrx(d.trxId);

    if (trxId.length < 6 || amount <= 0) {
      return res.status(400).json({ status: "error", message: "সঠিক Amount ও TrxID দিন" });
    }

    const processed = readJson(trxFile, {});
    if (processed[trxId]) {
      return res.status(409).json({ status: "error", message: "এই TrxID ইতিমধ্যে ব্যবহৃত হয়েছে" });
    }

    const requests = readJson(reqFile, []);
    const existingPending = requests.find(r => r.trxId === trxId && r.status === "pending");
    if (existingPending) {
      return res.status(409).json({ status: "error", message: "এই TrxID ইতিমধ্যে পেন্ডিং আছে" });
    }

    // যদি আগে থেকেই verified webhook লগ থাকে তাহলে সাথে সাথে অটো অ্যাড
    if (processed[trxId] && processed[trxId].verified && Number(processed[trxId].amount) === amount) {
      const user = creditUser(userId, amount, { trxId, method });
      return res.json({ status: "success", mode: "auto", message: "TrxID যাচাই হয়ে ব্যালেন্স অ্যাড হয়েছে", balance: user.deposit });
    }

    const item = {
      id: "dep_" + Date.now(),
      userId,
      method,
      amount,
      trxId,
      status: "pending",
      createdAt: new Date().toISOString()
    };
    requests.unshift(item);
    writeJson(reqFile, requests);
    res.json({ status: "pending", message: "TrxID চেক কিউতে পাঠানো হয়েছে (অ্যাডমিন থেকে এক ক্লিকে Approve করুন)", request: item });
  });

  // ৩. Admin Pending Deposits List & Approve/Reject
  app.get("/api/admin/deposits", (req, res) => {
    res.json({ status: "success", requests: readJson(reqFile, []) });
  });

  app.post("/api/admin/deposits/review", (req, res) => {
    const d = req.body || {};
    const action = d.action === "approve" ? "approve" : "reject";
    const requests = readJson(reqFile, []);
    const item = requests.find(r => String(r.id) === String(d.id));
    if (!item) return res.status(404).json({ status: "error", message: "রিকোয়েস্ট পাওয়া যায়নি" });
    if (item.status !== "pending") return res.json({ status: "success", message: "আগেই প্রসেস হয়েছে", request: item });

    if (action === "approve") {
      const processed = readJson(trxFile, {});
      if (processed[item.trxId]) {
        item.status = "duplicate_rejected";
        writeJson(reqFile, requests);
        return res.status(409).json({ status: "error", message: "ডুপ্লিকেট TrxID" });
      }
      creditUser(item.userId, item.amount, { trxId: item.trxId, method: item.method });
      processed[item.trxId] = { userId: item.userId, amount: item.amount, method: item.method, status: "credited", verified: true, at: new Date().toISOString() };
      writeJson(trxFile, processed);
      item.status = "approved";
    } else {
      item.status = "rejected";
    }
    item.reviewedAt = new Date().toISOString();
    writeJson(reqFile, requests);
    res.json({ status: "success", message: action === "approve" ? "ব্যালেন্স অ্যাড হয়েছে" : "রিজেক্ট হয়েছে", request: item });
  });
};
