// routes/passwordRoutes.js

const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const nodemailer = require("nodemailer");
const { Student, Teacher } = require("./models");

// 🔐 Temporary in-memory OTP store (better: Redis or DB in production)
const otpStore = new Map();

// 📧 Configure Gmail transporter
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "your-email@gmail.com", // 👉 Replace with your Gmail
    pass: "your-app-password", // 👉 Use Gmail App Password (not your real Gmail password)
  },
});

// 🔢 Generate 6-digit OTP
function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// 📤 Send OTP Email
async function sendOtpEmail(email, otp) {
  try {
    const mailOptions = {
      from: "Smart Attendance <your-email@gmail.com>",
      to: email,
      subject: "Smart Attendance - Password Reset OTP",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
          <h2 style="color:#10b981;">Smart Attendance System</h2>
          <p>Your One-Time Password (OTP) for resetting your password is:</p>
          <div style="background:#f3f4f6;padding:15px;text-align:center;margin:20px 0;">
            <h1 style="color:#ef4444;letter-spacing:5px;margin:0;">${otp}</h1>
          </div>
          <p>This OTP is valid for <strong>10 minutes</strong>.</p>
          <p>If you didn’t request this, please ignore this email.</p>
          <hr/>
          <small style="color:#6b7280;">© Smart Attendance System</small>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    return true;
  } catch (err) {
    console.error("❌ Email sending error:", err);
    return false;
  }
}

/* ==========================================================
   1️⃣ REQUEST PASSWORD RESET (Generate + Send OTP)
   ========================================================== */
router.post("/api/request-password-reset", async (req, res) => {
  try {
    const { role, idcard_no, email } = req.body;

    if (!role || !idcard_no || !email) {
      return res.status(400).json({ error: "All fields are required" });
    }

    // Check if user exists
    let user = null;
    if (role === "student") {
      user = await Student.findOne({ where: { idcard_no, email } });
    } else if (role === "teacher") {
      user = await Teacher.findOne({ where: { idcard_no, email } });
    } else {
      return res.status(400).json({ error: "Invalid role" });
    }

    if (!user) {
      return res.status(404).json({ error: "No account found with provided details" });
    }

    // Generate OTP and unique key
    const otp = generateOtp();
    const otpKey = `${role}-${idcard_no}-${email}`;

    otpStore.set(otpKey, {
      otp,
      role,
      idcard_no,
      email,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    });

    console.log(`🎯 OTP generated for ${role} (${idcard_no}, ${email}): ${otp}`);

    // Send Email
    const sent = await sendOtpEmail(email, otp);
    if (!sent) return res.status(500).json({ error: "Failed to send OTP email" });

    return res.json({ success: true, message: "OTP sent successfully!" });
  } catch (err) {
    console.error("Request reset error:", err);
    return res.status(500).json({ error: "Server error during OTP request" });
  }
});

/* ==========================================================
   2️⃣ VERIFY OTP
   ========================================================== */
router.post("/api/verify-otp", async (req, res) => {
  try {
    const { email, otp, role, idcard_no } = req.body;

    if (!email || !otp || !role || !idcard_no) {
      return res.status(400).json({
        error: "Email, role, ID card number, and OTP are required",
      });
    }

    const otpKey = `${role}-${idcard_no}-${email}`;
    const entry = otpStore.get(otpKey);

    if (!entry) {
      return res.status(400).json({ error: "OTP expired or not found" });
    }

    if (Date.now() > entry.expiresAt) {
      otpStore.delete(otpKey);
      return res.status(400).json({ error: "OTP has expired" });
    }

    if (entry.otp !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    return res.json({ success: true, message: "OTP verified successfully!" });
  } catch (err) {
    console.error("OTP verification error:", err);
    return res.status(500).json({ error: "Server error during OTP verification" });
  }
});

/* ==========================================================
   3️⃣ RESET PASSWORD
   ========================================================== */
router.post("/api/reset-password", async (req, res) => {
  try {
    const { email, new_password, role, idcard_no } = req.body;

    if (!email || !new_password || !role || !idcard_no) {
      return res.status(400).json({
        error: "Email, role, ID card number, and new password are required",
      });
    }

    if (new_password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const otpKey = `${role}-${idcard_no}-${email}`;
    const entry = otpStore.get(otpKey);

    if (!entry) {
      return res
        .status(400)
        .json({ error: "Session expired or invalid. Request OTP again." });
    }

    // Find user based on role
    let user = null;
    if (role === "student") {
      user = await Student.findOne({ where: { idcard_no, email } });
    } else if (role === "teacher") {
      user = await Teacher.findOne({ where: { idcard_no, email } });
    }

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(new_password, 10);
    user.password = hashedPassword;
    await user.save();

    otpStore.delete(otpKey);

    return res.json({
      success: true,
      message: "Password reset successfully!",
    });
  } catch (err) {
    console.error("Password reset error:", err);
    return res.status(500).json({ error: "Server error during password reset" });
  }
});

module.exports = router;




