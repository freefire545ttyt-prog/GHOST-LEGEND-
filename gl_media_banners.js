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

const defaultCards = [
  { key: "br_solo", label: "BR Solo", title: "বিআর সোলো", subtitle: "2 matches", image: "", link: "" },
  { key: "br_duo", label: "BR Duo", title: "বিআর ডুও", subtitle: "1 matches", image: "", link: "" },
  { key: "br_pro", label: "BR Esports Pro", title: "বিআর ই-স্পোর্টস প্রো লিগ", subtitle: "0 matches", image: "", link: "" },
  { key: "cs", label: "Clash Squad", title: "ক্ল্যাশ স্কোয়াড", subtitle: "1 matches", image: "", link: "" },
  { key: "lw", label: "Lone Wolf", title: "লোন উলফ", subtitle: "0 matches", image: "", link: "" }
];

const defaultBanners = {
  brandName: "/GHOST LEGEND",
  logoImage: "",
  heroTitle: "/GHOST LEGEND",
  heroSubtitle: "১. কীভাবে টাকা অ্যাড করবে? ২. কীভাবে জয়েন করবে? ৩. কীভাবে উইথড্র দিবে?",
  heroImage: "",
  heroLink: "",
  watchText: "WATCH NOW",
  watchUrl: "",
  noticeCount: 0,
  noticeText: "",
  cards: defaultCards,
  modes: {
    BR: { title: "Battle Royale", image: "" },
    CS: { title: "Clash Squad", image: "" },
    LW: { title: "Lone Wolf", image: "" }
  }
};

module.exports = function attachMediaBanners(app, baseDir = __dirname) {
  const bannersFile = path.join(baseDir, "banners.json");
  const sponsorFile = path.join(baseDir, "weekly_sponsor.json");
  const uploadsDir = path.join(baseDir, "public", "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });

  function getBanners() {
    const saved = readJson(bannersFile, null);
    const base = Object.assign({}, defaultBanners, saved || {});
    const savedCards = Array.isArray(saved && saved.cards) ? saved.cards : [];
    base.cards = defaultCards.map((def, i) => Object.assign({}, def, savedCards[i] || {}));
    return base;
  }

  app.post("/api/admin/upload-image", (req, res) => {
    const d = req.body || {};
    const raw = String(d.dataUrl || d.base64 || "");
    const match = raw.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) return res.status(400).json({ status: "error", message: "সঠিক ইমেজ ফাইল সিলেক্ট করুন" });
    const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
    const buf = Buffer.from(match[2], "base64");
    if (!buf.length || buf.length > 8 * 1024 * 1024) return res.status(400).json({ status: "error", message: "ইমেজ ৮ MB-এর মধ্যে হতে হবে" });
    const slot = String(d.slot || "card").replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || "card";
    const filename = `${slot}_${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, filename), buf);
    res.json({ status: "success", message: "গ্যালারি ছবি আপলোড হয়েছে", url: `/uploads/${filename}` });
  });

  app.get("/api/banners", (req, res) => res.json({ status: "success", banners: getBanners() }));
  app.get("/api/admin/banners", (req, res) => res.json({ status: "success", banners: getBanners() }));

  app.post("/api/admin/banners/save", (req, res) => {
    const d = req.body || {};
    const prev = getBanners();
    const incomingCards = Array.isArray(d.cards) ? d.cards : prev.cards;
    const next = {
      heroTitle: d.heroTitle !== undefined ? String(d.heroTitle).trim() : prev.heroTitle,
      heroSubtitle: d.heroSubtitle !== undefined ? String(d.heroSubtitle).trim() : prev.heroSubtitle,
      heroImage: d.heroImage !== undefined ? String(d.heroImage).trim() : prev.heroImage,
      heroLink: d.heroLink !== undefined ? String(d.heroLink).trim() : prev.heroLink,
      brandName: d.brandName !== undefined ? String(d.brandName).trim() : (prev.brandName || "/GHOST LEGEND"),
      logoImage: d.logoImage !== undefined ? String(d.logoImage).trim() : (prev.logoImage || ""),
      watchText: d.watchText !== undefined ? String(d.watchText).trim() : prev.watchText,
      watchUrl: d.watchUrl !== undefined ? String(d.watchUrl).trim() : prev.watchUrl,
      noticeCount: d.noticeCount !== undefined ? Number(d.noticeCount || 0) : prev.noticeCount,
      noticeText: d.noticeText !== undefined ? String(d.noticeText).trim() : prev.noticeText,
      cards: defaultCards.map((def, i) => Object.assign({}, def, prev.cards[i] || {}, incomingCards[i] || {})),
      modes: {
        BR: Object.assign({}, prev.modes.BR, d.modes?.BR || {}),
        CS: Object.assign({}, prev.modes.CS, d.modes?.CS || {}),
        LW: Object.assign({}, prev.modes.LW, d.modes?.LW || {})
      },
      updatedAt: new Date().toISOString()
    };
    writeJson(bannersFile, next);
    res.json({ status: "success", message: "সব ব্যানার ও কার্ড সেভ হয়েছে", banners: next });
  });

  app.get("/api/weekly-sponsor", (req, res) => res.json({ status: "success", sponsor: readJson(sponsorFile, {}) }));
  app.get("/api/admin/weekly-sponsor", (req, res) => res.json({ status: "success", sponsor: readJson(sponsorFile, {}) }));
  app.post("/api/admin/weekly-sponsor", (req, res) => {
    const d = req.body || {};
    const sponsor = {
      playerName: String(d.playerName || "").trim(),
      playerUid: String(d.playerUid || "").trim(),
      weeklyEarned: Number(d.weeklyEarned || 0),
      sponsorName: String(d.sponsorName || "").trim(),
      sponsorUrl: String(d.sponsorUrl || "").trim(),
      sponsorCta: String(d.sponsorCta || "Visit Platform").trim(),
      manualLock: Boolean(d.manualLock),
      updatedAt: new Date().toISOString()
    };
    writeJson(sponsorFile, sponsor);
    res.json({ status: "success", message: "স্পন্সর সেভ হয়েছে", sponsor });
  });
};
