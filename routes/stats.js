const express = require("express");
const router = express.Router();
const db = require("../config/db");

// Get overall statistics
router.get("/", async (req, res) => {
  try {
    const stats = {};

    // Total students
    const [students] = await db.query("SELECT COUNT(*) AS total FROM students");
    stats.totalStudents = students[0].total;

    // Total teachers
    const [teachers] = await db.query("SELECT COUNT(*) AS total FROM teachers");
    stats.totalTeachers = teachers[0].total;

    // Total subjects
    const [subjects] = await db.query("SELECT COUNT(*) AS total FROM subjects");
    stats.totalSubjects = subjects[0].total;

    // Average attendance (from attendance table)
    // Assumes `attendance` table has `student_id` and `status` (1=present, 0=absent)
    const [attendance] = await db.query(`
      SELECT AVG(status) AS avgAttendance FROM attendance
    `);
    // Multiply by 100 to get percentage
    stats.avgAttendance = attendance[0].avgAttendance
      ? parseFloat(attendance[0].avgAttendance * 100).toFixed(2)
      : 0;

    res.json(stats);
  } catch (err) {
    console.error("Error fetching stats:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;


