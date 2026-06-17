const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

// ============================
// 🔹 Student Signup
// ============================
exports.studentSignup = async (req, res) => {
  const { idcard_no, email, password } = req.body;
  if (!idcard_no || !email || !password)
    return res.status(400).json({ error: "All fields are required" });

  db.query("SELECT * FROM students WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(400).json({ error: "Invalid ID card number" });

    const student = results[0];
    if (student.email) return res.status(400).json({ error: "ID already used. Please login." });

    const hashedPassword = await bcrypt.hash(password, 10);
    db.query(
      "UPDATE students SET email = ?, password = ? WHERE idcard_no = ?",
      [email, hashedPassword, idcard_no],
      (err2) => {
        if (err2) return res.status(500).json({ error: "Database error" });
        res.json({ message: "Signup successful! Please login." });
      }
    );
  });
};

// ============================
// 🔹 Student Login
// ============================
exports.studentLogin = async (req, res) => {
  const { idcard_no, email, password } = req.body;
  db.query("SELECT * FROM students WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(404).json({ error: "Invalid ID. Please contact admin." });

    const student = results[0];
    if (!student.email || !student.password) return res.status(400).json({ error: "No account found. Please signup first." });

    const isMatch = await bcrypt.compare(password, student.password);
    if (!isMatch || student.email !== email) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign({ id: student.id, role: "student" }, process.env.JWT_SECRET, { expiresIn: "1h" });

    res.json({
      message: "Login successful",
      token,
      student: {
        id: student.id,
        name: student.name,
        department_id: student.department_id,
        semester_id: student.semester_id
      },
    });
  });
};

// ============================
// 🔹 Teacher Signup
// ============================
exports.teacherSignup = async (req, res) => {
  const { idcard_no, email, password } = req.body;
  if (!idcard_no || !email || !password)
    return res.status(400).json({ error: "All fields are required" });

  db.query("SELECT * FROM teachers WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(400).json({ error: "Invalid ID card number" });

    const teacher = results[0];
    if (teacher.email) return res.status(400).json({ error: "ID already used. Please login." });

    const hashedPassword = await bcrypt.hash(password, 10);
    db.query(
      "UPDATE teachers SET email = ?, password = ? WHERE idcard_no = ?",
      [email, hashedPassword, idcard_no],
      (err2) => {
        if (err2) return res.status(500).json({ error: "Database error" });
        res.json({ message: "Signup successful! Please login." });
      }
    );
  });
};

// ============================
// 🔹 Teacher Login
// ============================
exports.teacherLogin = async (req, res) => {
  const { idcard_no, email, password } = req.body;
  db.query("SELECT * FROM teachers WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(404).json({ error: "Invalid ID. Please contact admin." });

    const teacher = results[0];
    if (!teacher.email || !teacher.password) return res.status(400).json({ error: "No account found. Please signup first." });

    const isMatch = await bcrypt.compare(password, teacher.password);
    if (!isMatch || teacher.email !== email) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign({ id: teacher.id, role: "teacher" }, process.env.JWT_SECRET, { expiresIn: "1h" });

    res.json({
      message: "Login successful",
      token,
      teacher: {
        id: teacher.id,
        name: teacher.name,
        department_id: teacher.department_id
      },
    });
  });
};

// ============================
// 🔹 Admin Login
// ============================
exports.adminLogin = async (req, res) => {
  const { email, password } = req.body;
  db.query("SELECT * FROM admins WHERE email = ?", [email], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(404).json({ error: "Admin not found" });

    const admin = results[0];
    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign({ id: admin.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "1h" });
    res.json({ message: "Login successful", token, admin });
  });
};
