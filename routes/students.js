const express = require("express");
const router = express.Router();
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const bcrypt = require("bcryptjs");

// ---------------------------
// Change Password (FIXED WITH DEBUG)
// ---------------------------
router.post("/change-password", authMiddleware, async (req, res) => {
  try {
    const studentId = req.user.id;
    const { current_password, new_password } = req.body;

    console.log("=================================");
    console.log("🔑 Password change request");
    console.log("Student ID:", studentId);
    console.log("Current Password:", current_password);
    console.log("New Password:", new_password);
    console.log("=================================");

    if (!studentId) {
      return res.status(400).json({
        success: false,
        error: "Student ID required"
      });
    }

    if (!current_password || !new_password) {
      return res.status(400).json({
        success: false,
        error: "Current password and new password required"
      });
    }

    if (new_password.length < 6) {
      return res.status(400).json({
        success: false,
        error: "New password must be at least 6 characters"
      });
    }

    console.log("📌 Fetching current password...");

    const [results] = await db.query(
      "SELECT password FROM students WHERE id = ?",
      [studentId]
    );

    console.log("📌 Query Results:", results);

    if (results.length === 0) {
      return res.status(404).json({
        success: false,
        error: "Student not found"
      });
    }

    const storedPassword = results[0].password;

    console.log("📌 Stored Password:", storedPassword);

    const isMatch = await bcrypt.compare(
      current_password,
      storedPassword
    );

    console.log("📌 Password Match:", isMatch);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        error: "Current password incorrect"
      });
    }

    const hashedPassword = await bcrypt.hash(
      new_password,
      10
    );

    console.log("📌 Updating password...");

    const [updateResult] = await db.query(
      "UPDATE students SET password = ? WHERE id = ?",
      [hashedPassword, studentId]
    );

    console.log("✅ Update Result:", updateResult);

    return res.json({
      success: true,
      message: "Password updated successfully"
    });

  } catch (error) {

    console.error("❌ Change Password Error:", error);

    return res.status(500).json({
      success: false,
      error: "Server error"
    });

  }
});
// ---------------------------
// Get Student Profile
// ---------------------------
router.get("/profile", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  console.log('👤 Profile request for student ID:', student_id);

  if (!student_id) {
    console.error('❌ No student ID in request');
    return res.status(400).json({ error: "Student ID required" });
  }

  const sql = `
    SELECT 
      s.id,
      s.name,
      s.idcard_no,
      s.email,
      s.year,
      s.department_id,
      s.semester_id,
      d.name as department_name,
      sem.name as semester_name,
      s.created_at
    FROM students s
    LEFT JOIN departments d ON s.department_id = d.id
    LEFT JOIN semesters sem ON s.semester_id = sem.id
    WHERE s.id = ?`;

  db.query(sql, [student_id], (err, results) => {
    if (err) {
      console.error('Profile error:', err);
      return res.status(500).json({ error: "Database error" });
    }

    if (results.length === 0) {
      console.error('❌ Student not found with ID:', student_id);
      return res.status(404).json({ error: "Student not found" });
    }

    console.log('✅ Student profile loaded:', results[0]);
    res.json({ student: results[0] });
  });
});

// ---------------------------
// Get Student Dashboard Data
// ---------------------------
router.get("/dashboard", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  console.log('📊 Dashboard request for student ID:', student_id, 'Type:', typeof student_id);

  if (!student_id) {
    console.error('❌ No student ID in request');
    return res.status(400).json({ error: "Student ID required" });
  }

  // Get student info with department and semester names
  const studentSql = `
    SELECT s.id, s.name, s.idcard_no, s.email,
           s.department_id, s.semester_id, s.year,
           d.name AS department_name,
           sem.name AS semester_name
    FROM students s
    LEFT JOIN departments d ON s.department_id = d.id
    LEFT JOIN semesters sem ON s.semester_id = sem.id
    WHERE s.id = ?`;

  db.query(studentSql, [student_id], (err, studentResult) => {
    if (err) {
      console.error('Student query error:', err);
      return res.status(500).json({ error: "Database error" });
    }
    if (studentResult.length === 0) {
      console.error('❌ Student not found with ID:', student_id);
      return res.status(404).json({ error: "Student not found" });
    }

    const student = studentResult[0];
    console.log('✅ Student found:', student.name, 'ID:', student.id);

    // Get subjects assigned for this student's department & semester
    const subjectSql = `
      SELECT id, name
      FROM subjects
      WHERE department_id = ? AND semester_id = ?`;

    db.query(subjectSql, [student.department_id, student.semester_id], (err, subjects) => {
      if (err) {
        console.error('Subject query error:', err);
        return res.status(500).json({ error: "Database error" });
      }

      console.log('📚 Subjects found:', subjects.length);

      // Get attendance for each subject
      const attendanceSql = `
        SELECT 
          sub.id as subject_id, 
          sub.name as subject, 
          COUNT(a.id) as total_classes,
          SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present,
          SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) as absent,
          SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END) as late
        FROM subjects sub
        LEFT JOIN attendance a ON a.subject_id = sub.id AND a.student_id = ?
        WHERE sub.department_id = ? AND sub.semester_id = ?
        GROUP BY sub.id, sub.name`;

      db.query(attendanceSql, [student_id, student.department_id, student.semester_id], (err, attendanceResult) => {
        if (err) {
          console.error('Attendance query error:', err);
          return res.status(500).json({ error: "Database error" });
        }

        console.log('📊 Attendance results:', attendanceResult.length);

        // Merge subjects with attendance
        const subjectsWithAttendance = subjects.map(sub => {
          const att = attendanceResult.find(a => a.subject_id === sub.id);
          const total = att ? Number(att.total_classes) : 0;
          const present = att ? Number(att.present) : 0;
          
          return {
            id: sub.id,
            name: sub.name,
            total: total,
            present: present,
            absent: att ? Number(att.absent) : 0,
            late: att ? Number(att.late) : 0,
            percentage: total > 0 ? Math.round((present / total) * 100) : 0
          };
        });

        // Calculate overall stats
        const total = subjectsWithAttendance.reduce((sum, s) => sum + Number(s.total), 0);
        const present = subjectsWithAttendance.reduce((sum, s) => sum + Number(s.present), 0);
        const absent = subjectsWithAttendance.reduce((sum, s) => sum + Number(s.absent), 0);
        const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

        // Get recent attendance records
        const recentAttendanceSql = `
          SELECT 
            a.date,
            sub.name as subject_name,
            d.name as department_name,
            a.status,
            a.academic_year,
            t.name as teacher_name
          FROM attendance a
          JOIN subjects sub ON a.subject_id = sub.id
          LEFT JOIN departments d ON sub.department_id = d.id
          LEFT JOIN teachers t ON a.teacher_id = t.id
          WHERE a.student_id = ?
          ORDER BY a.date DESC
          LIMIT 20`;

        db.query(recentAttendanceSql, [student_id], (err, attendanceRecords) => {
          if (err) {
            console.error('Recent attendance error:', err);
            return res.status(500).json({ error: "Database error" });
          }

          console.log('📋 Recent attendance:', attendanceRecords.length);

          res.json({
            student: {
              id: student.id,
              name: student.name,
              idcard_no: student.idcard_no,
              email: student.email,
              department_id: student.department_id,
              semester_id: student.semester_id,
              department_name: student.department_name || 'N/A',
              semester_name: student.semester_name || 'N/A',
              year: student.year || '2024-25'
            },
            stats: {
              total: total,
              present: present,
              absent: absent,
              late: 0,
              percentage: percentage
            },
            subjects: subjectsWithAttendance,
            attendance: attendanceRecords || []
          });
        });
      });
    });
  });
});

// ---------------------------
// Get Attendance Statistics
// ---------------------------
router.get("/attendance-stats", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  console.log('📊 Attendance stats for student ID:', student_id);

  if (!student_id) {
    console.error('❌ No student ID in request');
    return res.status(400).json({ error: "Student ID required" });
  }

  const sql = `
    SELECT 
      COUNT(a.id) as total,
      SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present,
      SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absent,
      SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) as late
    FROM attendance a
    WHERE a.student_id = ?`;

  db.query(sql, [student_id], (err, result) => {
    if (err) {
      console.error('Attendance stats error:', err);
      return res.status(500).json({ error: "Database error" });
    }

    const stats = result[0] || { total: 0, present: 0, absent: 0, late: 0 };
    const total = parseInt(stats.total) || 0;
    const present = parseInt(stats.present) || 0;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    console.log('✅ Stats result:', { total, present, percentage });

    res.json({
      stats: {
        total: total,
        present: present,
        absent: parseInt(stats.absent) || 0,
        late: parseInt(stats.late) || 0,
        percentage: percentage
      }
    });
  });
});

// ---------------------------
// Get Subject Performance
// ---------------------------
router.get("/subject-performance", authMiddleware, (req, res) => {
  console.log("=================================");
  console.log("JWT USER:", req.user);
  console.log("=================================");

  const student_id = req.user.id;

  console.log("STUDENT ID =", student_id);

  if (!student_id) {
    console.error("❌ req.user.id is missing");
    return res.status(400).json({ error: "Student ID required" });
  }

  // First get student's department and semester
  const studentSql = `SELECT department_id, semester_id FROM students WHERE id = ?`;
  
  db.query(studentSql, [student_id], (err, studentResult) => {
    if (err) {
      console.error('Student query error:', err);
      return res.status(500).json({ error: "Database error" });
    }
    
    if (studentResult.length === 0) {
      console.error('❌ Student not found for subject performance with ID:', student_id);
      return res.status(404).json({ error: "Student not found" });
    }
    
    const { department_id, semester_id } = studentResult[0];
    console.log('✅ Student found - Dept:', department_id, 'Sem:', semester_id);
    
    const sql = `
      SELECT
        sub.id,
        sub.name,
        COUNT(a.id) as total_classes,
        SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) as absent,
        SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END) as late,
        t.name as teacher_name
      FROM subjects sub
      LEFT JOIN attendance a ON a.subject_id = sub.id AND a.student_id = ?
      LEFT JOIN teacher_assignments ta ON ta.subject_id = sub.id 
        AND ta.department_id = sub.department_id 
        AND ta.semester_id = sub.semester_id
      LEFT JOIN teachers t ON ta.teacher_id = t.id
      WHERE sub.department_id = ? AND sub.semester_id = ?
      GROUP BY sub.id, sub.name, t.name
      ORDER BY sub.name`;

    db.query(sql, [student_id, department_id, semester_id], (err, results) => {
      if (err) {
        console.error('Subject performance error:', err);
        return res.status(500).json({ error: "Database error: " + err.message });
      }

      console.log('✅ Subject performance results:', results.length);

      const subjects = results.map(sub => ({
        id: sub.id,
        name: sub.name,
        total: parseInt(sub.total_classes) || 0,
        present: parseInt(sub.present) || 0,
        absent: parseInt(sub.absent) || 0,
        late: parseInt(sub.late) || 0,
        teacher_name: sub.teacher_name || 'Not Assigned',
        percentage: parseInt(sub.total_classes) > 0
          ? Math.round((parseInt(sub.present) / parseInt(sub.total_classes)) * 100)
          : 0
      }));

      res.json({ subjects });
    });
  });
});

// ---------------------------
// Get Attendance History
// ---------------------------
router.get("/attendance", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  const limit = parseInt(req.query.limit) || 10;
  const offset = parseInt(req.query.offset) || 0;
  
  console.log('📋 Attendance history for student ID:', student_id);

  if (!student_id) {
    console.error('❌ No student ID in request');
    return res.status(400).json({ error: "Student ID required" });
  }

  const sql = `
    SELECT 
      a.id,
      a.date,
      sub.name as subject_name,
      d.name as department_name,
      a.status,
      a.academic_year,
      t.name as teacher_name
    FROM attendance a
    JOIN subjects sub ON a.subject_id = sub.id
    LEFT JOIN departments d ON sub.department_id = d.id
    LEFT JOIN teachers t ON a.teacher_id = t.id
    WHERE a.student_id = ?
    ORDER BY a.date DESC, a.id DESC
    LIMIT ? OFFSET ?`;

  db.query(sql, [student_id, limit, offset], (err, results) => {
    if (err) {
      console.error('Attendance history error:', err);
      return res.status(500).json({ error: "Database error" });
    }

    console.log('✅ Attendance history found:', results.length);
    res.json({ 
      attendance: results || [],
      count: results ? results.length : 0
    });
  });
});

// ---------------------------
// Get Subject Details
// ---------------------------
router.get("/subject-details/:id", authMiddleware, (req, res) => {
  const student_id = req.user.id;
  const subject_id = req.params.id;
  
  console.log('📖 Subject details for student:', student_id, 'subject:', subject_id);

  if (!student_id) {
    console.error('❌ No student ID in request');
    return res.status(400).json({ error: "Student ID required" });
  }

  const sql = `
    SELECT
      a.date,
      a.status,
      t.name AS teacher_name
    FROM attendance a
    LEFT JOIN teacher_assignments ta
      ON ta.subject_id = a.subject_id
      AND ta.department_id = a.department_id
      AND ta.semester_id = a.semester_id
    LEFT JOIN teachers t
      ON t.id = ta.teacher_id
    WHERE a.student_id = ?
    AND a.subject_id = ?
    ORDER BY a.date DESC
    LIMIT 50`;

  db.query(sql, [student_id, subject_id], (err, results) => {
    if (err) {
      console.error('Subject details error:', err);
      return res.status(500).json({ error: "Database error" });
    }

    const total = results.length;
    const present = results.filter(r => r.status === 'present').length;
    const absent = results.filter(r => r.status === 'absent').length;
    const late = results.filter(r => r.status === 'late').length;

    console.log('✅ Subject details:', { total, present, absent, late });

    res.json({
      total: total,
      present: present,
      absent: absent,
      late: late,
      records: results || []
    });
  });
});

module.exports = router;

