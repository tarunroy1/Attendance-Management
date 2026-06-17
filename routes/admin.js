const express = require("express");
const router = express.Router();
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ==================== ADMIN PROFILE ====================
router.get("/profile", authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name, email, idcard_no FROM admins WHERE id=?",
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Admin not found" });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== ADMIN MANAGEMENT ====================
router.get("/all-admins", authMiddleware, async (req, res) => {
  try {
    const [admins] = await db.query(
      "SELECT id, name, email, idcard_no FROM admins ORDER BY name"
    );
    res.json({ admins });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/add-admin", authMiddleware, async (req, res) => {
  try {
    const { name, email, idcard_no, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    await db.query(
      "INSERT INTO admins (name, email, idcard_no, password) VALUES(?,?,?,?)",
      [name, email, idcard_no, hashedPassword]
    );
    res.json({ success: true, message: "Admin added successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-admin/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM admins WHERE id=?", [id]);
    res.json({ success: true, message: "Admin deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== ADMIN LOGIN ====================
router.post("/login", async (req, res) => {
  try {
    const { idcard_no, email, password } = req.body;
    if (!idcard_no || !email || !password) {
      return res.status(400).json({ error: "All fields required" });
    }
    const sql = "SELECT * FROM admins WHERE idcard_no = ? AND email = ?";
    const [results] = await db.query(sql, [idcard_no, email]);
    if (results.length === 0)
      return res.status(404).json({ error: "Admin not found" });
    const admin = results[0];
    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch)
      return res.status(401).json({ error: "Invalid credentials" });
    const token = jwt.sign(
      { id: admin.id, name: admin.name, role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );
    res.json({ message: "Admin login successful", token, admin });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== DASHBOARD DATA ====================
router.get("/dashboard", authMiddleware, async (req, res) => {
  try {
    const queries = {
      departments: "SELECT id, name FROM departments ORDER BY name",
      semesters: "SELECT id, name, department_id FROM semesters ORDER BY name",
      subjects: `
        SELECT s.id, s.name AS name, s.department_id, s.semester_id, 
               d.name AS department_name, sem.name AS semester_name
        FROM subjects s
        INNER JOIN departments d ON s.department_id = d.id
        INNER JOIN semesters sem ON s.semester_id = sem.id
        ORDER BY s.name
      `,
      teachers: "SELECT id, name, idcard_no FROM teachers ORDER BY name",
      students:
        "SELECT id, name, idcard_no, department_id, semester_id, year FROM students ORDER BY name",
    };
    const results = {};
    for (let key of Object.keys(queries)) {
      const [rows] = await db.query(queries[key]);
      results[key] = rows;
    }
    res.json({ name: req.user.name, ...results });
  } catch (err) {
    console.error("Dashboard error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== STATISTICS ====================
router.get("/stats", authMiddleware, async (req, res) => {
  try {
    const [studentCount] = await db.query(
      "SELECT COUNT(*) as total FROM students"
    );
    const [teacherCount] = await db.query(
      "SELECT COUNT(*) as total FROM teachers"
    );
    const [subjectCount] = await db.query(
      "SELECT COUNT(*) as total FROM subjects"
    );
    let avgAttendance = 0;
    try {
      const [attendanceResult] = await db.query(`
        SELECT ROUND((SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) / COUNT(*)) * 100, 0) as avg_attendance
        FROM attendance WHERE date = CURDATE()
      `);
      avgAttendance = attendanceResult[0]?.avg_attendance || 0;
    } catch (attendanceError) {
      console.error("Error fetching attendance:", attendanceError.message);
      avgAttendance = 0;
    }
    res.json({
      totalStudents: studentCount[0].total,
      totalTeachers: teacherCount[0].total,
      totalSubjects: subjectCount[0].total,
      avgAttendance: avgAttendance,
    });
  } catch (err) {
    console.error("Stats error:", err);
    res.json({
      totalStudents: 0,
      totalTeachers: 0,
      totalSubjects: 0,
      avgAttendance: 0,
    });
  }
});

// ==================== DEPARTMENTS ====================
router.get("/departments", authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name FROM departments ORDER BY name"
    );
    res.json(rows);
  } catch (err) {
    console.error("Departments error:", err);
    res.status(500).json({ error: "DB error (departments)" });
  }
});

router.post("/add-department", authMiddleware, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name)
      return res.status(400).json({ error: "Department name required" });
    const [result] = await db.query("INSERT INTO departments (name) VALUES (?)", [
      name,
    ]);
    const departmentId = result.insertId;
    let semCount = 8;
    if (name.toLowerCase() === "hm") semCount = 6;
    if (name.toLowerCase().includes("mba")) semCount = 4;
    if (name.toLowerCase().includes("bba in travel")) semCount = 6;
    const semesterInserts = [];
    for (let i = 1; i <= semCount; i++) {
      semesterInserts.push([`Semester ${i}`, departmentId]);
    }
    if (semesterInserts.length > 0) {
      await db.query(
        "INSERT INTO semesters (name, department_id) VALUES ?",
        [semesterInserts]
      );
    }
    res.json({
      message: `Department '${name}' added with ${semCount} semesters`,
      id: departmentId,
    });
  } catch (err) {
    console.error("Add department error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-department/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM subjects WHERE department_id = ?", [id]);
    await db.query("DELETE FROM semesters WHERE department_id = ?", [id]);
    await db.query("UPDATE students SET department_id = NULL WHERE department_id = ?", [id]);
    await db.query("DELETE FROM departments WHERE id = ?", [id]);
    res.json({ success: true, message: "Department deleted successfully" });
  } catch (err) {
    console.error("Delete department error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== SEMESTERS ====================
router.get("/semesters/:departmentId", authMiddleware, async (req, res) => {
  try {
    const { departmentId } = req.params;
    const [results] = await db.query(
      "SELECT id, name FROM semesters WHERE department_id = ? ORDER BY name",
      [departmentId]
    );
    res.json(results);
  } catch (err) {
    console.error("Semesters error:", err);
    res.status(500).json({ error: "Database error" });
  }
});

router.get("/semesters", authMiddleware, async (req, res) => {
  try {
    const deptId = req.query.department_id;
    let sql = "SELECT id, name, department_id FROM semesters";
    const params = [];
    if (deptId) {
      sql += " WHERE department_id = ?";
      params.push(deptId);
    }
    sql += " ORDER BY name";
    const [results] = await db.query(sql, params);
    res.json(results);
  } catch (err) {
    console.error("Semesters fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== SUBJECTS ====================
router.post("/add-subject", authMiddleware, async (req, res) => {
  try {
    const { name, department_id, semester_id } = req.body;
    if (!name || !department_id || !semester_id) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const [[{ count }]] = await db.query(
      "SELECT COUNT(*) AS count FROM subjects WHERE semester_id = ?",
      [semester_id]
    );
    if (count >= 6) {
      return res
        .status(400)
        .json({ error: "Max 6 subjects allowed per semester" });
    }
    const [result] = await db.query(
      "INSERT INTO subjects (name, department_id, semester_id) VALUES (?, ?, ?)",
      [name, department_id, semester_id]
    );
    res.json({ message: "Subject added successfully", id: result.insertId });
  } catch (err) {
    console.error("Add subject error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/subjects", authMiddleware, async (req, res) => {
  try {
    const { department_id, semester_id } = req.query;
    let sql = `
      SELECT s.id, s.name, s.department_id, s.semester_id, 
             d.name as department_name, sem.name as semester_name
      FROM subjects s
      JOIN departments d ON s.department_id = d.id
      JOIN semesters sem ON s.semester_id = sem.id
      WHERE 1=1
    `;
    const params = [];
    if (department_id) {
      sql += " AND s.department_id = ?";
      params.push(department_id);
    }
    if (semester_id) {
      sql += " AND s.semester_id = ?";
      params.push(semester_id);
    }
    sql += " ORDER BY s.name";
    const [rows] = await db.query(sql, params);
    res.json({ subjects: rows });
  } catch (err) {
    console.error("Subjects fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-subject/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM teacher_assignments WHERE subject_id = ?", [id]);
    const [result] = await db.query("DELETE FROM subjects WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Subject not found" });
    }
    res.json({ message: "Subject deleted successfully" });
  } catch (err) {
    console.error("Delete subject error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-all-subjects", authMiddleware, async (req, res) => {
  try {
    await db.query("DELETE FROM teacher_assignments");
    const [result] = await db.query("DELETE FROM subjects");
    res.json({ message: `All ${result.affectedRows} subjects deleted successfully` });
  } catch (err) {
    console.error("Delete all subjects error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== STUDENTS ====================
router.get("/students", authMiddleware, async (req, res) => {
  try {
    const { dept, sem } = req.query;
    let sql = `
      SELECT s.*, d.name as department_name, sem.name as semester_name 
      FROM students s
      LEFT JOIN departments d ON s.department_id = d.id
      LEFT JOIN semesters sem ON s.semester_id = sem.id
    `;
    const params = [];
    if (dept && sem) {
      sql += " WHERE s.department_id = ? AND s.semester_id = ?";
      params.push(dept, sem);
    } else if (dept) {
      sql += " WHERE s.department_id = ?";
      params.push(dept);
    } else if (sem) {
      sql += " WHERE s.semester_id = ?";
      params.push(sem);
    }
    sql += " ORDER BY s.name";
    const [results] = await db.query(sql, params);
    res.json({ students: results });
  } catch (err) {
    console.error("Students fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/add-student", authMiddleware, async (req, res) => {
  try {
    const { name, idcard_no, department_id, semester_id, year } = req.body;
    if (!name || !idcard_no || !department_id || !semester_id || !year) {
      return res.status(400).json({ error: "All fields required" });
    }
    const [existing] = await db.query(
      "SELECT id FROM students WHERE idcard_no = ?",
      [idcard_no]
    );
    if (existing.length > 0) {
      return res
        .status(400)
        .json({ error: "Student with this ID card already exists" });
    }
    await db.query(
      "INSERT INTO students (name, idcard_no, department_id, semester_id, year) VALUES (?, ?, ?, ?, ?)",
      [name, idcard_no, department_id, semester_id, year]
    );
    res.json({ message: "Student added successfully" });
  } catch (err) {
    console.error("Add Student Error:", err);
    res.status(500).json({ error: "Error adding student" });
  }
});

router.delete("/delete-student/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    try {
      await db.query("DELETE FROM attendance WHERE student_id = ?", [id]);
    } catch (attendanceError) {
      console.log("No attendance records to delete");
    }
    const [result] = await db.query("DELETE FROM students WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Student not found" });
    }
    res.json({ message: "Student deleted successfully" });
  } catch (err) {
    console.error("Delete student error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// PROMOTE SINGLE STUDENT
router.post("/promote-student/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const [student] = await db.query(
      "SELECT semester_id, department_id, year FROM students WHERE id = ?",
      [id]
    );
    if (student.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }
    const currentSem = student[0].semester_id;
    const deptId = student[0].department_id;
    let currentYear = student[0].year || 1;
    
    const [semesters] = await db.query(
      "SELECT id, name FROM semesters WHERE department_id = ? ORDER BY id",
      [deptId]
    );
    const currentIndex = semesters.findIndex(s => s.id === currentSem);
    let nextSemesterId = null;
    let nextYear = currentYear;
    
    if (currentIndex !== -1 && currentIndex + 1 < semesters.length) {
      nextSemesterId = semesters[currentIndex + 1].id;
    } else {
      if (currentYear < 4) {
        nextYear = currentYear + 1;
        nextSemesterId = semesters[0]?.id;
      } else {
        return res.status(400).json({ error: "Student has completed all years. Please graduate instead." });
      }
    }
    
    if (nextSemesterId) {
      await db.query(
        "UPDATE students SET semester_id = ?, year = ? WHERE id = ?",
        [nextSemesterId, nextYear, id]
      );
      res.json({ message: `Student promoted successfully` });
    } else {
      res.status(400).json({ error: "Cannot determine next semester" });
    }
  } catch (err) {
    console.error("Promote student error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// GRADUATE SINGLE STUDENT
router.post("/graduate-student/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const [student] = await db.query("SELECT id FROM students WHERE id = ?", [id]);
    if (student.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }
    await db.query("DELETE FROM attendance WHERE student_id = ?", [id]);
    await db.query("DELETE FROM students WHERE id = ?", [id]);
    res.json({ message: "Student marked as graduated/passed out and removed from active list" });
  } catch (err) {
    console.error("Graduate student error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== BULK OPERATIONS ====================

router.post("/bulk-promote-semester", authMiddleware, async (req, res) => {
  try {
    const { department_id, semester_id } = req.body;
    
    if (!department_id || !semester_id) {
      return res.status(400).json({ error: "Department ID and Semester ID are required" });
    }
    
    const [students] = await db.query(
      "SELECT id, semester_id, year FROM students WHERE department_id = ? AND semester_id = ?",
      [department_id, semester_id]
    );
    
    if (students.length === 0) {
      return res.json({ message: "No students found in this semester to promote", promotedCount: 0 });
    }
    
    const [semesters] = await db.query(
      "SELECT id, name FROM semesters WHERE department_id = ? ORDER BY id",
      [department_id]
    );
    
    let promotedCount = 0;
    
    for (const student of students) {
      const currentIndex = semesters.findIndex(s => s.id === student.semester_id);
      let nextSemesterId = null;
      let nextYear = student.year || 1;
      
      if (currentIndex !== -1 && currentIndex + 1 < semesters.length) {
        nextSemesterId = semesters[currentIndex + 1].id;
      } else {
        if (nextYear < 4) {
          nextYear = nextYear + 1;
          nextSemesterId = semesters[0]?.id;
        }
      }
      
      if (nextSemesterId) {
        await db.query(
          "UPDATE students SET semester_id = ?, year = ? WHERE id = ?",
          [nextSemesterId, nextYear, student.id]
        );
        promotedCount++;
      }
    }
    
    res.json({
      message: `${promotedCount} students promoted successfully`,
      promotedCount
    });
  } catch (err) {
    console.error("Bulk promote error:", err);
    res.status(500).json({ error: "Server error during bulk promotion" });
  }
});

router.post("/bulk-graduate-semester", authMiddleware, async (req, res) => {
  try {
    const { department_id, semester_id } = req.body;
    
    if (!department_id || !semester_id) {
      return res.status(400).json({ error: "Department ID and Semester ID are required" });
    }
    
    const [students] = await db.query(
      "SELECT id FROM students WHERE department_id = ? AND semester_id = ?",
      [department_id, semester_id]
    );
    
    if (students.length === 0) {
      return res.json({ message: "No students found in this semester to graduate", graduatedCount: 0 });
    }
    
    const studentIds = students.map(s => s.id);
    let graduatedCount = 0;
    
    if (studentIds.length > 0) {
      const placeholders = studentIds.map(() => '?').join(',');
      await db.query(`DELETE FROM attendance WHERE student_id IN (${placeholders})`, studentIds);
      const [result] = await db.query(`DELETE FROM students WHERE id IN (${placeholders})`, studentIds);
      graduatedCount = result.affectedRows;
    }
    
    res.json({
      message: `${graduatedCount} students graduated/passed out successfully`,
      graduatedCount
    });
  } catch (err) {
    console.error("Bulk graduate error:", err);
    res.status(500).json({ error: "Server error during bulk graduation" });
  }
});

// ==================== TEACHERS ====================
router.post("/add-teacher", authMiddleware, async (req, res) => {
  try {
    const { name, idcard_no } = req.body;
    if (!name || !idcard_no)
      return res.status(400).json({ error: "Name and ID card are required" });
    const [existing] = await db.query(
      "SELECT id FROM teachers WHERE idcard_no = ?",
      [idcard_no]
    );
    if (existing.length > 0) {
      return res
        .status(400)
        .json({ error: "Teacher with this ID card already exists" });
    }
    const [result] = await db.query(
      "INSERT INTO teachers (name, idcard_no) VALUES (?, ?)",
      [name, idcard_no]
    );
    res.json({ message: "Teacher added successfully", id: result.insertId });
  } catch (err) {
    console.error("Add teacher error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-teacher/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM teacher_assignments WHERE teacher_id = ?", [id]);
    const [result] = await db.query("DELETE FROM teachers WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Teacher not found" });
    }
    res.json({ message: "Teacher deleted successfully" });
  } catch (err) {
    console.error("Delete teacher error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== TEACHER ASSIGNMENTS ====================
router.post("/assign-teacher", authMiddleware, async (req, res) => {
  try {
    const { teacher_id, department_id, semester_id, subject_id } = req.body;
    if (!teacher_id || !department_id || !semester_id || !subject_id) {
      return res.status(400).json({ error: "All fields required" });
    }
    const [existing] = await db.query(
      "SELECT id FROM teacher_assignments WHERE teacher_id = ? AND subject_id = ?",
      [teacher_id, subject_id]
    );
    if (existing.length > 0) {
      return res
        .status(400)
        .json({ error: "Teacher is already assigned to this subject" });
    }
    const [result] = await db.query(
      "INSERT INTO teacher_assignments (teacher_id, department_id, semester_id, subject_id) VALUES (?, ?, ?, ?)",
      [teacher_id, department_id, semester_id, subject_id]
    );
    res.json({ message: "Teacher assigned successfully", id: result.insertId });
  } catch (err) {
    console.error("Assign teacher error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/assigned-teachers", authMiddleware, async (req, res) => {
  try {
    const { deptId, semId } = req.query;
    let sql = `
      SELECT ta.id, t.name AS teacher_name, s.name AS subject_name,
             d.name AS department_name, sem.name AS semester_name
      FROM teacher_assignments ta
      JOIN teachers t ON ta.teacher_id = t.id
      JOIN subjects s ON ta.subject_id = s.id
      JOIN departments d ON ta.department_id = d.id
      JOIN semesters sem ON ta.semester_id = sem.id
      WHERE 1=1
    `;
    const params = [];
    if (deptId) {
      sql += " AND ta.department_id = ?";
      params.push(deptId);
    }
    if (semId) {
      sql += " AND ta.semester_id = ?";
      params.push(semId);
    }
    sql += " ORDER BY t.name";
    const [rows] = await db.query(sql, params);
    res.json({ assignedTeachers: rows });
  } catch (err) {
    console.error("Assigned teachers fetch error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-assignment/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query("DELETE FROM teacher_assignments WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Assignment not found" });
    }
    res.json({ message: "Assignment deleted successfully" });
  } catch (err) {
    console.error("Delete assignment error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/delete-all-assignments", authMiddleware, async (req, res) => {
  try {
    const [result] = await db.query("DELETE FROM teacher_assignments");
    res.json({ message: `All ${result.affectedRows} assignments deleted successfully` });
  } catch (err) {
    console.error("Delete all assignments error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== STUDENT FILTER HELPERS ====================
router.get("/student-departments", authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT DISTINCT d.id, d.name 
      FROM students s 
      JOIN departments d ON s.department_id = d.id
      ORDER BY d.name
    `);
    res.json({ departments: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/student-semesters/:deptId", authMiddleware, async (req, res) => {
  try {
    const { deptId } = req.params;
    const [rows] = await db.query(`
      SELECT DISTINCT sem.id, sem.name 
      FROM students s
      JOIN semesters sem ON s.semester_id = sem.id
      WHERE s.department_id = ?
      ORDER BY sem.name
    `, [deptId]);
    res.json({ semesters: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/student-years", authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT DISTINCT year FROM students ORDER BY year DESC"
    );
    const years = rows.map((r) => r.year).filter((year) => year !== null);
    res.json({ years });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== FILTER STUDENTS ====================
router.get("/filter-students", authMiddleware, async (req, res) => {
  try {
    const { deptId, semId, year } = req.query;
    let sql = `
      SELECT s.id, s.name, s.idcard_no, s.department_id, s.semester_id, s.year,
             d.name AS department_name, sem.name AS semester_name
      FROM students s
      JOIN departments d ON s.department_id = d.id
      JOIN semesters sem ON s.semester_id = sem.id
      WHERE 1=1
    `;
    const params = [];
    if (deptId && deptId !== "") {
      sql += " AND s.department_id = ?";
      params.push(deptId);
    }
    if (semId && semId !== "") {
      sql += " AND s.semester_id = ?";
      params.push(semId);
    }
    if (year && year !== "") {
      sql += " AND s.year = ?";
      params.push(year);
    }
    sql += " ORDER BY s.name";
    const [rows] = await db.query(sql, params);
    res.json({ students: rows });
  } catch (err) {
    console.error("Filter students error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ==================== GET ALL DATA FOR FILTERS ====================
router.get("/all-data", authMiddleware, async (req, res) => {
  try {
    const [departments] = await db.query(
      "SELECT id, name FROM departments ORDER BY name"
    );
    const [semesters] = await db.query(
      "SELECT id, name, department_id FROM semesters ORDER BY name"
    );
    const [teachers] = await db.query(
      "SELECT id, name, idcard_no FROM teachers ORDER BY name"
    );
    const [students] = await db.query(
      "SELECT id, name, idcard_no, department_id, semester_id, year FROM students ORDER BY name"
    );
    const [subjects] = await db.query(`
      SELECT s.id, s.name, s.department_id, s.semester_id, 
             d.name as department_name, sem.name as semester_name
      FROM subjects s
      JOIN departments d ON s.department_id = d.id
      JOIN semesters sem ON s.semester_id = sem.id
      ORDER BY s.name
    `);
    res.json({ departments, semesters, teachers, students, subjects });
  } catch (err) {
    console.error("All data error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;

