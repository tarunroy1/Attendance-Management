
// module.exports = router;
const express = require("express");
const router = express.Router();

// Mock alerts
const alerts = [
  { title: "Low Attendance", message: "Some classes below 60%" },
  { title: "System Update", message: "Scheduled maintenance this weekend" }
];

router.get("/", (req, res) => {
  res.json(alerts);
});

module.exports = router;
