
const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");

// =============================
// Teacher Login - ULTIMATE DEBUG VERSION
// =============================
router.post("/login/teacher", (req, res) => {
  const { idcard_no, email, password } = req.body;
  
  console.log("\n========== 🔐 TEACHER LOGIN DEBUG ==========");
  console.log("1. Received from frontend:");
  console.log("   - ID Card:", JSON.stringify(idcard_no));
  console.log("   - Email:", JSON.stringify(email));
  console.log("   - Password length:", password ? password.length : 0);
  
  if (!idcard_no || !email || !password) {
    console.log("❌ Missing fields");
    return res.status(400).json({ error: "All fields required" });
  }

  // FIRST: Let's see ALL teachers in database
  db.query("SELECT id, name, idcard_no, email FROM teachers", (err, allTeachers) => {
    console.log("\n2. All teachers in database:");
    if (allTeachers) {
      allTeachers.forEach(t => {
        console.log(`   - ID: ${t.idcard_no}, Email: "${t.email}", Name: ${t.name}`);
      });
    }
    
    // SECOND: Find teacher by ID
    console.log(`\n3. Looking for teacher with ID: "${idcard_no}"`);
    db.query("SELECT * FROM teachers WHERE idcard_no = ?", [idcard_no], async (err, results) => {
      if (err) {
        console.error("❌ DB Error:", err);
        return res.status(500).json({ error: "Database error" });
      }
      
      console.log(`   - Found ${results.length} record(s)`);
      
      if (results.length === 0) {
        console.log("❌ ID not found");
        return res.status(404).json({ error: "Invalid ID number" });
      }

      const teacher = results[0];
      
      console.log("\n4. Database record for this ID:");
      console.log(`   - ID from DB: "${teacher.idcard_no}"`);
      console.log(`   - Email from DB: "${teacher.email}"`);
      console.log(`   - Name from DB: "${teacher.name}"`);
      console.log(`   - Has password: ${teacher.password ? "Yes" : "No"}`);
      
      console.log("\n5. Comparing emails:");
      console.log(`   - DB email:      "${teacher.email}"`);
      console.log(`   - Input email:   "${email}"`);
      console.log(`   - Length DB:     ${teacher.email ? teacher.email.length : 0}`);
      console.log(`   - Length Input:  ${email.length}`);
      console.log(`   - Are they equal? ${teacher.email === email ? "YES ✅" : "NO ❌"}`);
      console.log(`   - Strict compare: ${teacher.email === email}`);
      
      // Check for hidden characters
      if (teacher.email && email) {
        console.log(`   - DB email chars:    ${JSON.stringify(teacher.email)}`);
        console.log(`   - Input email chars: ${JSON.stringify(email)}`);
      }
      
      // STEP 6: Email check
      if (teacher.email !== email) {
        console.log("\n❌ LOGIN REJECTED: Email mismatch");
        return res.status(401).json({ 
          error: `Email does not match. Your registered email is: ${teacher.email}`,
          debug: {
            db_email: teacher.email,
            input_email: email,
            match: false
          }
        });
      }
      
      // STEP 7: Password check
      if (!teacher.password) {
        console.log("\n❌ LOGIN REJECTED: No password set");
        return res.status(401).json({ error: "Account not activated. Please sign up first." });
      }
      
      const isMatch = await bcrypt.compare(password, teacher.password);
      console.log(`\n6. Password match: ${isMatch ? "YES ✅" : "NO ❌"}`);
      
      if (!isMatch) {
        console.log("\n❌ LOGIN REJECTED: Wrong password");
        return res.status(401).json({ error: "Invalid password" });
      }

      // SUCCESS
      const token = jwt.sign(
        { id: teacher.id, email: teacher.email, name: teacher.name, role: "teacher" }, 
        process.env.JWT_SECRET, 
        { expiresIn: "8h" }
      );
      
      console.log("\n✅✅✅ LOGIN SUCCESSFUL ✅✅✅");
      console.log("=========================================\n");
      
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
    });
  });
});

// Student Login - Same debug version
router.post("/login/student", (req, res) => {
  const { idcard_no, email, password } = req.body;
  
  console.log("\n========== 🎓 STUDENT LOGIN DEBUG ==========");
  console.log("Input - ID Card:", JSON.stringify(idcard_no));
  console.log("Input - Email:", JSON.stringify(email));
  
  if (!idcard_no || !email || !password) {
    return res.status(400).json({ error: "All fields required" });
  }

  db.query("SELECT * FROM students WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(404).json({ error: "Invalid ID number" });

    const student = results[0];
    
    console.log("DB Email:", JSON.stringify(student.email));
    console.log("Input Email:", JSON.stringify(email));
    console.log("Match?", student.email === email);
    
    if (student.email !== email) {
      return res.status(401).json({ 
        error: `Email does not match. Your registered email is: ${student.email}` 
      });
    }
    
    if (!student.password) {
      return res.status(401).json({ error: "Account not activated. Please sign up first." });
    }
    
    const isMatch = await bcrypt.compare(password, student.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid password" });

    const token = jwt.sign(
      { id: student.id, email: student.email, name: student.name, role: "student" }, 
      process.env.JWT_SECRET, 
      { expiresIn: "8h" }
    );
    
    res.json({ message: "Login successful", token });
  });
});

// Signup routes (keep your existing ones)
router.post("/signup/teacher", (req, res) => {
  const { idcard_no, email, password } = req.body;
  if (!idcard_no || !email || !password) {
    return res.status(400).json({ error: "All fields required" });
  }

  db.query("SELECT * FROM teachers WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(404).json({ error: "ID Card not assigned by admin" });

    const teacher = results[0];
    if (teacher.password) return res.status(400).json({ error: "Already signed up. Please login." });

    const hashedPassword = await bcrypt.hash(password, 10);
    db.query("UPDATE teachers SET email=?, password=? WHERE idcard_no=?", [email, hashedPassword, idcard_no], (err2) => {
      if (err2) return res.status(500).json({ error: "Database error" });
      res.json({ message: "Signup successful. Please login." });
    });
  });
});

router.post("/signup/student", (req, res) => {
  const { idcard_no, email, password } = req.body;
  if (!idcard_no || !email || !password) {
    return res.status(400).json({ error: "All fields required" });
  }

  db.query("SELECT * FROM students WHERE idcard_no = ?", [idcard_no], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(404).json({ error: "ID Card not assigned by admin" });

    const student = results[0];
    if (student.password) return res.status(400).json({ error: "Already signed up. Please login." });

    const hashedPassword = await bcrypt.hash(password, 10);
    db.query("UPDATE students SET email=?, password=? WHERE idcard_no=?", [email, hashedPassword, idcard_no], (err2) => {
      if (err2) return res.status(500).json({ error: "Database error" });
      res.json({ message: "Signup successful. Please login." });
    });
  });
});

router.post("/admin/login", (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password required" });
  }

  db.query("SELECT * FROM admins WHERE email = ?", [email], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (results.length === 0) return res.status(401).json({ error: "Invalid credentials" });

    const admin = results[0];
    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { id: admin.id, email: admin.email, role: "admin" }, 
      process.env.JWT_SECRET, 
      { expiresIn: "8h" }
    );
    
    res.json({ message: "Login successful", token });
  });
});

module.exports = router;