const express = require("express");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.put("/", requireAuth, (req, res) => {
  const { displayName } = req.body || {};
  res.json({
    updated: true,
    user: { ...req.user, displayName: displayName ?? req.user.displayName },
  });
});

module.exports = router;
