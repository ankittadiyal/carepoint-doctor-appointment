
const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../database/db");

const router = express.Router();

// Patient signup
// POST /api/auth/signup  (public)
// Registers a new patient. Doctor accounts cannot be created here.
router.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are required"
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = db.prepare(
      "SELECT id FROM users WHERE email = ?"
    ).get(normalizedEmail);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, 'patient')
    `).run(name.trim(), normalizedEmail, passwordHash);

    return res.status(201).json({
      success: true,
      message: "Patient registered successfully",
      userId: result.lastInsertRowid
    });

  } catch (error) {
    console.error("Signup error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});


// POST /api/auth/login  (public)
// Checks email and password, then creates a session (patient or doctor).
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = db.prepare(
      "SELECT * FROM users WHERE email = ?"
    ).get(normalizedEmail);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

  req.session.save((error) => {
    if (error) {
      console.error("Session save error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to create session"
      });
    }

    return res.json({
      success: true,
      message: "Login successful",
      user: req.session.user
    });
  });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});


const { requireAuth } = require("../middleware/auth");


// GET /api/auth/me  (logged-in users)
// Returns the current user, used by the frontend to check the session.
router.get("/me", requireAuth, (req, res) => {
  res.json({
    success: true,
    user: req.session.user
  });
});


// POST /api/auth/logout  (logged-in users)
// Destroys the session and clears the session cookie.
router.post("/logout", requireAuth, (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        success: false,
        message: "Logout failed"
      });
    }

    res.clearCookie("connect.sid");

    return res.json({
      success: true,
      message: "Logout successful"
    });
  });
});

module.exports = router;
