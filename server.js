const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const nodemailer = require("nodemailer");

const app = express();
app.use(express.json());
app.use(cors());

// ✅ Database config
const db = require("./config/db");

// ===== EMAIL CONFIGURATION =====
const otpStore = new Map();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAILUSER, // your gmail
    pass: process.env.EMAILPASS, // app password from Google
  },
});

// Generate 6-digit OTP
function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Send OTP via Email
async function sendOtpEmail(email, otp, userName) {
  try {
    const mailOptions = {
      from: process.env.EMAILUSER,
      to: email,
      subject: "Smart Attendance - Password Reset OTP",
      html: `
        <div style="font-family:Arial;max-width:600px;margin:0 auto;">
          <h2 style="color:#10b981;">Smart Attendance</h2>
          <h3>Password Reset Request</h3>
          <p>Your One-Time Password (OTP) for password reset is:</p>
          <div style="background:#f3f4f6;padding:15px;text-align:center;margin:20px 0;">
            <h1 style="color:#ef4444;letter-spacing:5px;margin:0;">${otp}</h1>
          </div>
          <p>This OTP is valid for 10 minutes.</p>
          <p>If you didn't request this, please ignore this email.</p>
          <hr>
          <p style="color:#6b7280;font-size:12px;">Smart Attendance System</p>
        </div>
      `,
    };
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Email sending error:", error);
    return false;
  }
}

// ============================
// 🔹 LOGIN ROUTES (MISSING IN YOUR CODE)
// ============================

// Admin Login
app.post("/api/admin/login", async (req, res) => {
  try {
    const { idcard_no, email, password } = req.body;
    
    if (!idcard_no || !email || !password) {
      return res.status(400).json({ error: "All fields required" });
    }

    const [results] = await db.query(
      "SELECT * FROM admins WHERE idcard_no = ? AND email = ?",
      [idcard_no, email]
    );
    
    if (results.length === 0) {
      return res.status(404).json({ error: "Admin not found" });
    }

    const admin = results[0];
    const isMatch = await bcrypt.compare(password, admin.password);
    
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: admin.id, name: admin.name, role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({ 
      message: "Admin login successful", 
      token, 
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        idcard_no: admin.idcard_no
      }
    });
  } catch (err) {
    console.error("Admin login error:", err);
    res.status(500).json({ error: "Server error: " + err.message });
  }
});

// Student Login
app.post("/api/login/student", async (req, res) => {
  try {
    const { idcard_no, email, password } = req.body;

    if ((!idcard_no && !email) || !password) {
      return res.status(400).json({ error: "ID card/email and password required" });
    }

    let sql = "SELECT * FROM students WHERE ";
    let params = [];
    
    if (idcard_no) {
      sql += "idcard_no = ?";
      params.push(idcard_no);
    } else {
      sql += "email = ?";
      params.push(email);
    }

    const [results] = await db.query(sql, params);
    
    if (results.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    const student = results[0];
    
    if (!student.password) {
      return res.status(400).json({ error: "Account not set up. Please sign up first." });
    }

    const isMatch = await bcrypt.compare(password, student.password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { 
        id: student.id, 
        name: student.name, 
        email: student.email, 
        idcard_no: student.idcard_no,
        role: "student" 
      },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({ 
      message: "Login successful", 
      token, 
      student: {
        id: student.id,
        name: student.name,
        email: student.email,
        idcard_no: student.idcard_no,
        department_id: student.department_id,
        semester_id: student.semester_id,
        year: student.year
      }
    });
  } catch (err) {
    console.error("Student login error:", err);
    res.status(500).json({ error: "Server error: " + err.message });
  }
});

// Teacher Login
// app.post("/api/login/teacher", async (req, res) => {
//   try {
//     const { idcard_no, email, password } = req.body;

//     if ((!idcard_no && !email) || !password) {
//       return res.status(400).json({ error: "ID card/email and password required" });
//     }

//     let sql = "SELECT * FROM teachers WHERE ";
//     let params = [];
    
//     if (idcard_no) {
//       sql += "idcard_no = ?";
//       params.push(idcard_no);
//     } else {
//       sql += "email = ?";
//       params.push(email);
//     }

//     const [results] = await db.query(sql, params);
    
//     if (results.length === 0) {
//       return res.status(404).json({ error: "Teacher not found" });
//     }

//     const teacher = results[0];
    
//     if (!teacher.password) {
//       return res.status(400).json({ error: "Account not set up. Please sign up first." });
//     }

//     const isMatch = await bcrypt.compare(password, teacher.password);
//     if (!isMatch) {
//       return res.status(401).json({ error: "Invalid credentials" });
//     }

//     const token = jwt.sign(
//       { 
//         id: teacher.id, 
//         name: teacher.name, 
//         email: teacher.email, 
//         idcard_no: teacher.idcard_no,
//         role: "teacher" 
//       },
//       process.env.JWT_SECRET,
//       { expiresIn: "24h" }
//     );

//     res.json({ 
//       message: "Login successful", 
//       token, 
//       teacher: {
//         id: teacher.id,
//         name: teacher.name,
//         email: teacher.email,
//         idcard_no: teacher.idcard_no
//       }
//     });
//   } catch (err) {
//     console.error("Teacher login error:", err);
//     res.status(500).json({ error: "Server error: " + err.message });
//   }
// });
app.post("/api/login/teacher", async (req, res) => {
try {
const { idcard_no, email, password } = req.body;


if (!idcard_no || !email || !password) {
  return res.status(400).json({
    error: "ID Card, Email and Password are required"
  });
}

// Find teacher by ID Card
const [results] = await db.query(
  "SELECT * FROM teachers WHERE idcard_no = ?",
  [idcard_no]
);

if (results.length === 0) {
  return res.status(404).json({
    error: "Teacher ID not found"
  });
}

const teacher = results[0];

// Email verification
if (
  teacher.email.trim().toLowerCase() !==
  email.trim().toLowerCase()
) {
  return res.status(401).json({
    error: "Email does not match"
  });
}

// Check account setup
if (!teacher.password) {
  return res.status(400).json({
    error: "Account not set up. Please sign up first."
  });
}

// Password verification
const isMatch = await bcrypt.compare(
  password,
  teacher.password
);

if (!isMatch) {
  return res.status(401).json({
    error: "Invalid password"
  });
}

// Generate JWT Token
const token = jwt.sign(
  {
    id: teacher.id,
    name: teacher.name,
    email: teacher.email,
    idcard_no: teacher.idcard_no,
    role: "teacher"
  },
  process.env.JWT_SECRET,
  { expiresIn: "24h" }
);

res.json({
  message: "Login successful",
  token,
  teacher: {
    id: teacher.id,
    name: teacher.name,
    email: teacher.email,
    idcard_no: teacher.idcard_no
  }
});


} catch (err) {
console.error("Teacher login error:", err);
res.status(500).json({
error: "Server error: " + err.message
});
}
});


// ============================
// 🔹 SIGNUP ROUTES (MISSING IN YOUR CODE)
// ============================

app.post("/api/signup/student", async (req, res) => {
  try {
    const { idcard_no, email, password } = req.body;

    if (!idcard_no || !email || !password) {
      return res.status(400).json({ error: "All fields required" });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const [studentExists] = await db.query(
      "SELECT id, email FROM students WHERE idcard_no = ?", 
      [idcard_no]
    );

    if (studentExists.length === 0) {
      return res.status(400).json({ error: "Student ID not found." });
    }

    const [emailExists] = await db.query(
      "SELECT id FROM students WHERE email = ? AND idcard_no != ?", 
      [email, idcard_no]
    );

    if (emailExists.length > 0) {
      return res.status(400).json({ error: "Email already registered." });
    }

    const student = studentExists[0];
    if (student.email && student.password) {
      return res.status(400).json({ error: "Account already exists. Please login." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    
    await db.query(
      "UPDATE students SET email = ?, password = ? WHERE idcard_no = ?",
      [email, hashedPassword, idcard_no]
    );

    res.json({ message: "Student account created successfully!" });
  } catch (err) {
    console.error("Student signup error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/signup/teacher", async (req, res) => {
  try {
    const { idcard_no, email, password } = req.body;

    if (!idcard_no || !email || !password) {
      return res.status(400).json({ error: "All fields required" });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const [teacherExists] = await db.query(
      "SELECT id, email FROM teachers WHERE idcard_no = ?", 
      [idcard_no]
    );

    if (teacherExists.length === 0) {
      return res.status(400).json({ error: "Teacher ID not found." });
    }

    const [emailExists] = await db.query(
      "SELECT id FROM teachers WHERE email = ? AND idcard_no != ?", 
      [email, idcard_no]
    );

    if (emailExists.length > 0) {
      return res.status(400).json({ error: "Email already registered." });
    }

    const teacher = teacherExists[0];
    if (teacher.email && teacher.password) {
      return res.status(400).json({ error: "Account already exists. Please login." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    
    await db.query(
      "UPDATE teachers SET email = ?, password = ? WHERE idcard_no = ?",
      [email, hashedPassword, idcard_no]
    );

    res.json({ message: "Teacher account created successfully!" });
  } catch (err) {
    console.error("Teacher signup error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

//
// ==========================
// 1️⃣ Request OTP
// ==========================
app.post("/api/request-password-reset", async (req, res) => {
  try {
    const { role, idcard_no, email } = req.body;
    console.log(`🔐 Password reset request for: ${role} (${idcard_no}, ${email})`);

    if (!role || !idcard_no || !email) {
      return res.status(400).json({ error: "Role, ID card, and email are required." });
    }

    let user = null;
    let tableName = role === "student" ? "students" : "teachers";

    const [results] = await db.query(
      `SELECT id, name, email, idcard_no FROM ${tableName} WHERE idcard_no = ? AND email = ?`,
      [idcard_no, email]
    );

    if (results.length === 0) {
      return res.status(404).json({ error: "No matching account found for this role and ID." });
    }

    user = results[0];
    const otp = generateOtp();
    const otpKey = `${role}-${idcard_no}-${email}`;

    otpStore.set(otpKey, {
      otp,
      expiresAt: Date.now() + 10 * 60 * 1000,
      role,
      idcard_no,
      userId: user.id,
      email,
    });

    console.log(`🎯 OTP generated for ${role} (${idcard_no}): ${otp}`);

    const sent = await sendOtpEmail(email, otp, user.name || "User");
    if (!sent) return res.status(500).json({ error: "Failed to send OTP email." });

    res.json({ success: true, message: "OTP sent to your email successfully!" });
  } catch (error) {
    console.error("❌ Request OTP error:", error);
    res.status(500).json({ error: "Server error while generating OTP." });
  }
});

//
// ==========================
// 2️⃣ Verify OTP
// ==========================
app.post("/api/verify-otp", (req, res) => {
  try {
    const { role, idcard_no, email, otp } = req.body;

    if (!role || !idcard_no || !email || !otp) {
      return res.status(400).json({ error: "All fields are required for OTP verification." });
    }

    const otpKey = `${role}-${idcard_no}-${email}`;
    const entry = otpStore.get(otpKey);

    if (!entry) return res.status(400).json({ error: "OTP expired or not found." });
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(otpKey);
      return res.status(400).json({ error: "OTP has expired." });
    }
    if (entry.otp !== otp) return res.status(400).json({ error: "Invalid OTP." });

    console.log(`✅ OTP verified for ${email} (${role})`);
    res.json({ success: true, message: "OTP verified successfully!" });
  } catch (error) {
    console.error("❌ OTP verification error:", error);
    res.status(500).json({ error: "Server error during OTP verification." });
  }
});

//
// ==========================
// 3️⃣ Reset Password
// ==========================
app.post("/api/reset-password", async (req, res) => {
  try {
    const { role, idcard_no, email, new_password } = req.body;

    if (!role || !idcard_no || !email || !new_password) {
      return res.status(400).json({ error: "All fields are required." });
    }

    const otpKey = `${role}-${idcard_no}-${email}`;
    const otpData = otpStore.get(otpKey);

    if (!otpData) {
      return res.status(400).json({ error: "Session expired. Please request OTP again." });
    }

    if (new_password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters long." });
    }

    const hashedPassword = await bcrypt.hash(new_password, 12);
    const tableName = role === "student" ? "students" : "teachers";

    const [result] = await db.query(
      `UPDATE ${tableName} SET password = ? WHERE idcard_no = ? AND email = ?`,
      [hashedPassword, idcard_no, email]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "User not found or password update failed." });
    }

    otpStore.delete(otpKey);

    console.log(`✅ Password updated successfully for ${email} (${role})`);
    res.json({ success: true, message: "Password reset successful! You can now log in." });
  } catch (error) {
    console.error("❌ Reset password error:", error);
    res.status(500).json({ error: "Server error during password reset." });
  }
});

//
// ============================
// 🔹 Auth Middleware
// ============================
function authMiddleware(req, res, next) {
  const token = req.headers["authorization"]?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "No token provided." });

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: "Invalid token." });
    req.user = decoded;
    next();
  });
}

//
// ============================
// 🔹 Check User Existence
// ============================
app.post("/api/check-student", async (req, res) => {
  try {
    const { idcard_no } = req.body;
    if (!idcard_no) return res.status(400).json({ error: "Student ID required" });

    const [results] = await db.query(
      "SELECT id, email FROM students WHERE idcard_no = ?",
      [idcard_no]
    );
    if (results.length === 0)
      return res.json({ exists: false, message: "Student ID not found." });

    const student = results[0];
    const hasAccount = !!(student.email && student.password);
    res.json({
      exists: true,
      hasAccount,
      message: hasAccount ? "Account exists" : "Please sign up first",
    });
  } catch (err) {
    console.error("Check student error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/check-teacher", async (req, res) => {
  try {
    const { idcard_no } = req.body;
    if (!idcard_no) return res.status(400).json({ error: "Teacher ID required" });

    const [results] = await db.query(
      "SELECT id, email FROM teachers WHERE idcard_no = ?",
      [idcard_no]
    );
    if (results.length === 0)
      return res.json({ exists: false, message: "Teacher ID not found." });

    const teacher = results[0];
    const hasAccount = !!(teacher.email && teacher.password);
    res.json({
      exists: true,
      hasAccount,
      message: hasAccount ? "Account exists" : "Please sign up first",
    });
  } catch (err) {
    console.error("Check teacher error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ============================
// 🔹 Student Routes--------------
// ============================
// Student Profile - COMPLETE FIX
app.get("/api/student/profile", authMiddleware, async (req, res) => {
  try {
    const studentId = req.user.id;
    
    const [results] = await db.query(
      `SELECT s.id, s.name, s.email, s.idcard_no, s.department_id, s.semester_id, s.year,
              d.name as department_name,
              sem.name as semester_name
       FROM students s
       LEFT JOIN departments d ON s.department_id = d.id
       LEFT JOIN semesters sem ON s.semester_id = sem.id
       WHERE s.id = ?`,
      [studentId]
    );
    
    if (results.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }
    
    console.log('✅ Student profile loaded:', results[0]);
    res.json({ student: results[0] });
  } catch (err) {
    console.error("Student profile error:", err);
    res.status(500).json({ error: "Server error" });
  }
});
// Student Attendance Stats - FIXED
app.get("/api/student/attendance-stats", authMiddleware, async (req, res) => {
  try {
    const studentId = req.user.id;
    
    const [stats] = await db.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
        ROUND((SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) / COUNT(*)) * 100, 2) as percentage
      FROM attendance 
      WHERE student_id = ?
    `, [studentId]);
    
    console.log('✅ Attendance stats loaded:', stats[0]);
    res.json({ stats: stats[0] });
  } catch (err) {
    console.error("Attendance stats error:", err);
    res.status(500).json({ error: "Server error" });
  }
});
// Student Attendance History - COMPLETE FIX
app.get("/api/student/attendance", authMiddleware, async (req, res) => {
  try {
    const studentId = req.user.id;
    const limit = parseInt(req.query.limit) || 10;
    const offset = parseInt(req.query.offset) || 0;
    
    const [attendance] = await db.query(`
      SELECT a.*, 
            subj.name as subject_name, 
             d.name as department_name,
             sem.name as semester_name
      FROM attendance a
      LEFT JOIN subjects subj ON a.subject_id = subj.id
      LEFT JOIN departments d ON a.department_id = d.id
      LEFT JOIN semesters sem ON a.semester_id = sem.id
      WHERE a.student_id = ?
      ORDER BY a.date DESC
      LIMIT ? OFFSET ?
    `, [studentId, limit, offset]);
    
    console.log('✅ Attendance history loaded:', attendance.length, 'records');
    res.json({ attendance });
  } catch (err) {
    console.error("Attendance history error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Student Subject Performance - REAL DATA---------------------!!
app.get("/api/student/subject-performance", authMiddleware, async (req, res) => {
  try {
    const studentId = req.user.id;
    
    // Get student's department and semester
    const [studentInfo] = await db.query(
      "SELECT department_id, semester_id FROM students WHERE id = ?",
      [studentId]
    );
    
    if (studentInfo.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }
    
    const { department_id, semester_id } = studentInfo[0];
    
    // Get subjects assigned to this student's department and semester
    const [subjects] = await db.query(`
      SELECT 
        s.id,
        s.name,
        COUNT(a.id) as total_classes,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present_classes,
        CASE 
          WHEN COUNT(a.id) = 0 THEN 0
          ELSE ROUND((SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) / COUNT(a.id)) * 100, 2)
        END as percentage
      FROM subjects s
      LEFT JOIN attendance a ON s.id = a.subject_id AND a.student_id = ?
      WHERE s.department_id = ? AND s.semester_id = ?
      GROUP BY s.id, s.name
      ORDER BY s.name
    `, [studentId, department_id, semester_id]);
    
    console.log(`✅ Subject performance loaded for student ${studentId}:`, subjects.length, 'subjects');
    res.json({ subjects });
  } catch (err) {
    console.error("Subject performance error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Student Subject Details--
app.get("/api/student/subject-details/:subjectId", authMiddleware, async (req, res) => {
  try {
    const studentId = req.user.id;
    const subjectId = req.params.subjectId;

   const [records] = await db.query(`
  SELECT
    a.date,
    a.status,
    COALESCE(t.name,'N/A') AS teacher_name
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
`, [studentId, subjectId]);

    const present = records.filter(r => r.status === "present").length;
    const absent = records.filter(r => r.status === "absent").length;
    const late = records.filter(r => r.status === "late").length;

    res.json({
      total: records.length,
      present,
      absent,
      late,
      records
    });

  } catch (err) {
    console.error("Subject details error:", err);
    res.status(500).json({ error: "Server error" });
  }
});
//------------------------------
//
// ============================
// 🔹 Import Other Routes
// ============================
const adminRoutes = require("./routes/admin");
const teacherRoutes = require("./routes/teacher");
const studentRoutes = require("./routes/students");
const attendanceRoutes = require("./routes/attendance");
const authRoutes = require("./routes/auth");
const subjectRoutes = require("./routes/subjects");
const statsRoutes = require("./routes/stats");
const activityRoutes = require("./routes/activities");
const alertRoutes = require("./routes/alerts");

app.use("/api/admin", adminRoutes);
app.use("/api/teacher", teacherRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/recent-activities", activityRoutes);
app.use("/api/system-alerts", alertRoutes);

//
// ============================
// 🔹 Health Check
// ============================
app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    message: "College Attendance System Running",
    timestamp: new Date().toISOString(),
  });
});

//
// ============================
// 🔹 Error Handling
// ============================
app.use((error, req, res, next) => {
  console.error("Unhandled error:", error);
  res.status(500).json({ error: "Internal server error" });
});

//
// ============================
// 🔹 Server Start
// ============================
const PORT = process.env.PORT || 5000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 College Smart Attendance System running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🔐 Login Routes: ADDED (Admin, Student, Teacher)`);
  console.log(`📧 Password Reset: READY (Role-based OTP secure)`);
  console.log(`🎓 Supports Students & Teachers`);
});
