const express = require("express");
const db = require("../database/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// GET /api/doctors?specialization=...  (public)
// Returns all doctors, optionally filtered by specialization
router.get("/", (req, res) => {
  try {
    const specialization = req.query.specialization || "";

    const doctors = db.prepare(`
      SELECT id, name, specialization
      FROM users
      WHERE role = 'doctor'
      AND (? = '' OR LOWER(specialization) = LOWER(?))
      ORDER BY name ASC
    `).all(specialization, specialization);

    return res.json({ success: true, doctors });

  } catch (error) {
    console.error("Doctors list error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
});

// PUT /api/doctors/availability  (doctor only)
// Adds or updates working hours for one weekday (0 = Sunday)
router.put("/availability", requireRole("doctor"), (req, res) => {
  try {
    const { weekday, startTime, endTime } = req.body;

    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !startTime || !endTime) {
      return res.status(400).json({ success: false, message: "Invalid availability details" });
    }

    // Times must be on the hour or half hour, to match 30-minute slots
    const timePattern = /^([01]\d|2[0-3]):(00|30)$/;

    if (!timePattern.test(startTime) || !timePattern.test(endTime) || startTime >= endTime) {
      return res.status(400).json({
        success: false,
        message: "Use times like 09:00 or 09:30, with end time after start time"
      });
    }

    db.prepare(`
      INSERT INTO doctor_availability (doctor_id, weekday, start_time, end_time)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(doctor_id, weekday)
      DO UPDATE SET
        start_time = excluded.start_time,
        end_time = excluded.end_time
    `).run(req.session.user.id, weekday, startTime, endTime);

    return res.json({ success: true, message: "Availability saved successfully" });

  } catch (error) {
    console.error("Availability error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
});

// GET /api/doctors/availability/mine  (doctor only)
// Returns the logged-in doctor's saved schedule
router.get("/availability/mine", requireRole("doctor"), (req, res) => {
  try {
    const availability = db.prepare(`
      SELECT weekday, start_time, end_time
      FROM doctor_availability
      WHERE doctor_id = ?
      ORDER BY weekday
    `).all(req.session.user.id);

    return res.json({ success: true, availability });

  } catch (error) {
    console.error("My availability error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
});

// DELETE /api/doctors/availability/:weekday  (doctor only)
// Removes a working day; existing appointments are not changed
router.delete("/availability/:weekday", requireRole("doctor"), (req, res) => {
  try {
    db.prepare(`
      DELETE FROM doctor_availability
      WHERE doctor_id = ? AND weekday = ?
    `).run(req.session.user.id, Number(req.params.weekday));

    return res.json({ success: true, message: "Working day removed" });

  } catch (error) {
    console.error("Delete availability error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
});

// GET /api/doctors/:doctorId/availability  (public)
// Returns a doctor's details and weekly schedule
router.get("/:doctorId/availability", (req, res) => {
  try {
    const doctorId = Number(req.params.doctorId);

    if (!Number.isInteger(doctorId) || doctorId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid doctor ID" });
    }

    const doctor = db.prepare(`
      SELECT id, name, specialization
      FROM users
      WHERE id = ? AND role = 'doctor'
    `).get(doctorId);

    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const availability = db.prepare(`
      SELECT weekday, start_time, end_time
      FROM doctor_availability
      WHERE doctor_id = ?
      ORDER BY weekday
    `).all(doctorId);

    return res.json({ success: true, doctor, availability });

  } catch (error) {
    console.error("Get availability error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
});

// GET /api/doctors/:doctorId/slots?date=YYYY-MM-DD  (public)
// Returns 30-minute slots marked as available, booked or past
router.get("/:doctorId/slots", (req, res) => {
  try {
    const doctorId = Number(req.params.doctorId);
    const { date } = req.query;

    if (!Number.isInteger(doctorId) || doctorId <= 0 || !date) {
      return res.status(400).json({ success: false, message: "Doctor ID and date are required" });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ success: false, message: "Invalid date format. Use YYYY-MM-DD" });
    }

    const [year, month, day] = date.split("-").map(Number);
    const parsedDate = new Date(year, month - 1, day);

    // Reject impossible dates such as 30 February
    if (
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day
    ) {
      return res.status(400).json({ success: false, message: "Invalid calendar date" });
    }

    const doctor = db.prepare(`
      SELECT id, name
      FROM users
      WHERE id = ? AND role = 'doctor'
    `).get(doctorId);

    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const schedule = db.prepare(`
      SELECT start_time, end_time
      FROM doctor_availability
      WHERE doctor_id = ? AND weekday = ?
    `).get(doctorId, parsedDate.getDay());

    if (!schedule) {
      return res.json({ success: true, doctor, date, slots: [] });
    }

    // Cancelled appointments do not block a slot
    const bookedTimes = new Set(
      db.prepare(`
        SELECT start_time
        FROM appointments
        WHERE doctor_id = ?
        AND appointment_date = ?
        AND status != 'cancelled'
      `).all(doctorId, date).map(slot => slot.start_time)
    );

    const toMinutes = value => {
      const [h, m] = value.split(":").map(Number);
      return h * 60 + m;
    };

    const toTime = minutes =>
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("-");
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const slots = [];
    const end = toMinutes(schedule.end_time);

    // Generate 30-minute slots within working hours
    for (let time = toMinutes(schedule.start_time); time + 30 <= end; time += 30) {
      const startTime = toTime(time);
      const isPast = date < today || (date === today && time <= currentMinutes);

      slots.push({
        startTime,
        endTime: toTime(time + 30),
        status: isPast ? "past" : bookedTimes.has(startTime) ? "booked" : "available"
      });
    }

    return res.json({ success: true, doctor, date, slots });

  } catch (error) {
    console.error("Slots error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
});

module.exports = router;