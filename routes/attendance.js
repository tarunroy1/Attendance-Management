// routes/attendance.js
const express = require("express");
const router = express.Router();
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

// ============================
// 🔹 Mark Attendance (with teacher check)
// ============================
router.post("/mark", authMiddleware, (req, res) => {
  const { teacher_id, student_id, department_id, semester_id, academic_year, subject_id, date, status } = req.body;

  if (!teacher_id || !student_id || !department_id || !semester_id || !academic_year || !subject_id || !date || !status) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const checkSql = `
    SELECT * FROM teacher_assignments 
    WHERE teacher_id = ? AND subject_id = ? AND department_id = ? AND semester_id = ?
  `;

  db.query(checkSql, [teacher_id, subject_id, department_id, semester_id], (err, rows) => {
    if (err) {
      console.error("❌ Error checking assignment:", err);
      return res.status(500).json({ error: "Database error" });
    }

    if (rows.length === 0) {
      return res.status(403).json({ error: "Teacher not assigned to this subject" });
    }

    const sql = `
      INSERT INTO attendance
      (teacher_id, student_id, department_id, semester_id, academic_year, subject_id, date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    db.query(sql, [
      teacher_id,
      student_id,
      department_id,
      semester_id,
      academic_year,
      subject_id,
      date,
      status
    ], (err2, result) => {
      if (err2) {
        console.error("❌ Error inserting attendance:", err2);
        return res.status(500).json({ error: "Database error" });
      }
      res.json({ message: "Attendance marked successfully", id: result.insertId });
    });
  });
});

// ============================
// 🔹 Get all attendance records (with filters)
// ============================
router.get("/", authMiddleware, (req, res) => {
  const { department_id, semester_id, academic_year, subject_id, date, student_id } = req.query;

  let sql = `
    SELECT 
      a.id,
      a.teacher_id,
      a.student_id,
      a.department_id,
      a.semester_id,
      a.academic_year,
      a.subject_id,
      a.date,
      a.status,
      t.name AS teacher_name,
      s.name AS subject_name,
      d.name AS department_name,
      sem.name AS semester_name,
      st.name AS student_name
    FROM attendance a
    LEFT JOIN teachers t ON a.teacher_id = t.id
    LEFT JOIN subjects s ON a.subject_id = s.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN semesters sem ON a.semester_id = sem.id
    LEFT JOIN students st ON a.student_id = st.id
    WHERE 1=1
  `;

  const params = [];

  if (department_id) {
    sql += " AND a.department_id = ?";
    params.push(department_id);
  }
  if (semester_id) {
    sql += " AND a.semester_id = ?";
    params.push(semester_id);
  }
  if (academic_year) {
    sql += " AND a.academic_year = ?";
    params.push(academic_year);
  }
  if (subject_id) {
    sql += " AND a.subject_id = ?";
    params.push(subject_id);
  }
  if (date) {
    sql += " AND a.date = ?";
    params.push(date);
  }
  
  let studentIdParam = student_id || req.user?.id;
  if (studentIdParam) {
    sql += " AND a.student_id = ?";
    params.push(studentIdParam);
  }

  sql += " ORDER BY a.date DESC, a.id DESC";

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ Error fetching attendance:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    const formattedResults = results.map(row => ({
      id: row.id,
      teacher_id: row.teacher_id,
      student_id: row.student_id,
      department_id: row.department_id,
      semester_id: row.semester_id,
      academic_year: row.academic_year,
      subject_id: row.subject_id,
      subject_name: row.subject_name || 'Unknown Subject',
      date: row.date,
      status: row.status,
      teacher_name: row.teacher_name || 'Professor Assigned',
      department_name: row.department_name || 'N/A',
      semester_name: row.semester_name || 'N/A',
      student_name: row.student_name
    }));

    res.json(formattedResults);
  });
});

// ============================
// 🔹 Get student attendance (with proper teacher name)
// ============================
router.get("/student-attendance", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  
  console.log(`📋 Fetching attendance for student: ${student_id}`);

  const sql = `
    SELECT
      a.id,
      a.date,
      a.status,
      a.teacher_id,
      s.name AS subject_name,
      t.name AS teacher_name,
      d.name AS department_name,
      sem.name AS semester_name,
      a.academic_year
    FROM attendance a
    LEFT JOIN subjects s ON a.subject_id = s.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN semesters sem ON a.semester_id = sem.id
    LEFT JOIN teachers t ON a.teacher_id = t.id
    WHERE a.student_id = ?
    ORDER BY a.date DESC, a.id DESC
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching student attendance:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    console.log(`✅ Found ${results.length} attendance records`);

    const formatted = results.map(row => ({
      id: row.id,
      date: row.date,
      status: row.status,
      subject_name: row.subject_name || 'Unknown Subject',
      teacher_name: row.teacher_name || 'Professor Assigned',
      department_name: row.department_name || 'N/A',
      semester_name: row.semester_name || 'N/A',
      academic_year: row.academic_year,
      teacher_id: row.teacher_id
    }));
    
    console.log("Attendance Response:", formatted);
    res.json({ attendance: formatted });
  });
});

// ============================
// 🔹 Get student attendance (alias for compatibility)
// ============================
router.get("/student/attendance", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  
  console.log(`📋 Fetching attendance for student: ${student_id}`);

  const sql = `
    SELECT
      a.id,
      a.date,
      a.status,
      a.teacher_id,
      s.name AS subject_name,
      t.name AS teacher_name,
      d.name AS department_name,
      sem.name AS semester_name,
      a.academic_year
    FROM attendance a
    LEFT JOIN subjects s ON a.subject_id = s.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN semesters sem ON a.semester_id = sem.id
    LEFT JOIN teachers t ON a.teacher_id = t.id
    WHERE a.student_id = ?
    ORDER BY a.date DESC, a.id DESC
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching student attendance:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    const formatted = results.map(row => ({
      id: row.id,
      date: row.date,
      status: row.status,
      subject_name: row.subject_name || 'Unknown Subject',
      teacher_name: row.teacher_name || 'Professor Assigned',
      department_name: row.department_name || 'N/A',
      semester_name: row.semester_name || 'N/A',
      academic_year: row.academic_year,
      teacher_id: row.teacher_id
    }));

    res.json({ attendance: formatted });
  });
});

// ============================
// 🔹 Get attendance stats for a student
// ============================
router.get("/attendance-stats", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  
  console.log(`📊 Fetching stats for student: ${student_id}`);

  const sql = `
    SELECT 
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
      SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late
    FROM attendance
    WHERE student_id = ?
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching stats:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    const stats = results[0] || { total: 0, present: 0, absent: 0, late: 0 };
    const percentage = stats.total > 0 
      ? Math.round((stats.present / stats.total) * 100) 
      : 0;

    console.log(`✅ Stats: ${stats.total} total, ${stats.present} present, ${percentage}%`);

    res.json({
      stats: {
        total: stats.total,
        present: stats.present,
        absent: stats.absent,
        late: stats.late || 0,
        percentage: percentage
      }
    });
  });
});

// ============================
// 🔹 Get subject-wise performance
// ============================
router.get("/subject-performance", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  
  console.log(`📚 Fetching subject performance for student: ${student_id}`);

  const sql = `
    SELECT
      s.id AS subject_id,
      s.name AS name,
      t.name AS teacher_name,
      COUNT(a.id) AS total_classes,
      SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present_classes,
      SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_classes,
      SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_classes
    FROM subjects s
    LEFT JOIN attendance a ON a.subject_id = s.id AND a.student_id = ?
    LEFT JOIN teacher_assignments ta ON ta.subject_id = s.id AND ta.department_id = s.department_id AND ta.semester_id = s.semester_id
    LEFT JOIN teachers t ON t.id = ta.teacher_id
    GROUP BY s.id, s.name, t.name
    ORDER BY s.name
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching subject performance:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    console.log(`✅ Found ${results.length} subjects with performance data`);

    const subjects = results.map(row => {
      const total = row.total_classes || 0;
      const present = row.present_classes || 0;
      const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
      
      return {
        id: row.subject_id,
        name: row.name,
        teacher_name: row.teacher_name || 'Professor Assigned',
        total_classes: total,
        present_classes: present,
        absent_classes: row.absent_classes || 0,
        late_classes: row.late_classes || 0,
        percentage: percentage
      };
    });

    res.json({ subjects });
  });
});

// ============================
// 🔹 Get student profile with department/semester
// ============================
router.get("/student-profile", authMiddleware, (req, res) => {
  const student_id = req.user.id;

  const sql = `
    SELECT 
      s.id,
      s.name,
      s.email,
      s.idcard_no,
      s.department_id,
      s.semester_id,
      s.year,
      d.name AS department_name,
      sem.name AS semester_name
    FROM students s
    LEFT JOIN departments d ON s.department_id = d.id
    LEFT JOIN semesters sem ON s.semester_id = sem.id
    WHERE s.id = ?
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching student profile:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    res.json({ student: results[0] });
  });
});

// ============================
// 🔹 Get subject details with attendance
// ============================
router.get("/subject-details/:id", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  const subject_id = req.params.id;

  const sql = `
    SELECT
      a.date,
      a.status,
      t.name AS teacher_name
    FROM attendance a
    LEFT JOIN teachers t ON a.teacher_id = t.id
    WHERE a.student_id = ?
    AND a.subject_id = ?
    ORDER BY a.date DESC
  `;

  db.query(sql, [student_id, subject_id], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: "Database error" });
    }

    const present = results.filter(r => r.status === "present").length;
    const absent = results.filter(r => r.status === "absent").length;
    const late = results.filter(r => r.status === "late").length;

    res.json({
      total: results.length,
      present,
      absent,
      late,
      records: results
    });
  });
});

// ============================
// 🔹 Student profile alias
// ============================
router.get("/student/profile", authMiddleware, (req, res) => {
  const student_id = req.user.id;

  const sql = `
    SELECT 
      s.id,
      s.name,
      s.email,
      s.idcard_no,
      s.department_id,
      s.semester_id,
      s.year,
      d.name AS department_name,
      sem.name AS semester_name
    FROM students s
    LEFT JOIN departments d ON s.department_id = d.id
    LEFT JOIN semesters sem ON s.semester_id = sem.id
    WHERE s.id = ?
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching student profile:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    res.json({ student: results[0] });
  });
});

// ============================
// 🔹 Student attendance stats alias
// ============================
router.get("/student/attendance-stats", authMiddleware, (req, res) => {
  const student_id = req.user.id;

  const sql = `
    SELECT 
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
      SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late
    FROM attendance
    WHERE student_id = ?
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching stats:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    const stats = results[0] || { total: 0, present: 0, absent: 0, late: 0 };
    const percentage = stats.total > 0 
      ? Math.round((stats.present / stats.total) * 100) 
      : 0;

    res.json({
      stats: {
        total: stats.total,
        present: stats.present,
        absent: stats.absent,
        late: stats.late || 0,
        percentage: percentage
      }
    });
  });
});

// ============================
// 🔹 Subject performance alias
// ============================
router.get("/student/subject-performance", authMiddleware, (req, res) => {
  const student_id = req.user.id;

  const sql = `
    SELECT
      s.id AS subject_id,
      s.name AS name,
      t.name AS teacher_name,
      COUNT(a.id) AS total_classes,
      SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present_classes,
      SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_classes,
      SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_classes
    FROM subjects s
    LEFT JOIN attendance a ON a.subject_id = s.id AND a.student_id = ?
    LEFT JOIN teacher_assignments ta ON ta.subject_id = s.id AND ta.department_id = s.department_id AND ta.semester_id = s.semester_id
    LEFT JOIN teachers t ON t.id = ta.teacher_id
    GROUP BY s.id, s.name, t.name
    ORDER BY s.name
  `;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching subject performance:", err);
      return res.status(500).json({ error: "Database error: " + err.message });
    }

    const subjects = results.map(row => {
      const total = row.total_classes || 0;
      const present = row.present_classes || 0;
      const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
      
      return {
        id: row.subject_id,
        name: row.name,
        teacher_name: row.teacher_name || 'Professor Assigned',
        total_classes: total,
        present_classes: present,
        absent_classes: row.absent_classes || 0,
        late_classes: row.late_classes || 0,
        percentage: percentage
      };
    });

    res.json({ subjects });
  });
});

module.exports = router;

