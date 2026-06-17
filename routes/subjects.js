const express = require("express");
const router = express.Router();
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

// ============================
// 🔹 Add Subject
// ============================
router.post("/add", authMiddleware, (req, res) => {
  const { name, department_id, semester_id } = req.body;

  if (!name || !department_id || !semester_id) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const sql = `
    INSERT INTO subjects (name, department_id, semester_id)
    VALUES (?, ?, ?)
  `;

  db.query(sql, [name, department_id, semester_id], (err, result) => {
    if (err) {
      console.error("❌ Error adding subject:", err);
      return res.status(500).json({ error: "Database error" });
    }
    res.json({ message: "Subject added successfully", id: result.insertId });
  });
});

// ============================
// 🔹 Fetch Subjects
// ============================
router.get("/", authMiddleware, (req, res) => {
  const { department_id, semester_id } = req.query;

  let sql = "SELECT * FROM subjects WHERE 1=1";
  const params = [];

  if (department_id) {
    sql += " AND department_id=?";
    params.push(department_id);
  }
  if (semester_id) {
    sql += " AND semester_id=?";
    params.push(semester_id);
  }

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ Error fetching subjects:", err);
      return res.status(500).json({ error: "Database error" });
    }
    res.json(results);
  });
});

module.exports = router;
