
// module.exports = router;
const express = require("express");
const router = express.Router();

// Mock data
const activities = [
  { type: "Student", message: "New student registered", created_at: new Date() },
  { type: "Teacher", message: "Teacher assigned to subject", created_at: new Date() }
];

router.get("/", (req, res) => {
  res.json(activities);
});

module.exports = router;
