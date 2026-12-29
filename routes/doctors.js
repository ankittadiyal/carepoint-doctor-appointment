
const express = require("express");
const db = require("../database/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

router.get("/", (req, res) => {
  try {
    const specialization = req.query.specialization || "";

    const doctors = db.prepare(`
      SELECT id, name, specialization
      FROM users
      WHERE role = 'doctor'
      AND (
        ? = ''
        OR LOWER(specialization) = LOWER(?)
      )
      ORDER BY name ASC
    `).all(specialization, specialization);

    return res.json({
      success: true,
      doctors
    });

  } catch (error) {
    console.error("Doctors list error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});

// Set or update doctor's working hours
router.put("/availability", requireRole("doctor"), (req, res) => {
  try {
    const { weekday, startTime, endTime } = req.body;

    if (
      !Number.isInteger(weekday) ||
      weekday < 0 ||
      weekday > 6 ||
      !startTime ||
      !endTime
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid availability details"
      });
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
      !timePattern.test(startTime) ||
      !timePattern.test(endTime) ||
      startTime >= endTime
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid working hours"
      });
    }

    db.prepare(`
      INSERT INTO doctor_availability
      (doctor_id, weekday, start_time, end_time)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(doctor_id, weekday)
      DO UPDATE SET
        start_time = excluded.start_time,
        end_time = excluded.end_time
    `).run(
      req.session.user.id,
      weekday,
      startTime,
      endTime
    );

    return res.json({
      success: true,
      message: "Availability saved successfully"
    });

  } catch (error) {
    console.error("Availability error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});


router.get("/:doctorId/availability", (req, res) => {
  try {
    const doctorId = Number(req.params.doctorId);

    if (!Number.isInteger(doctorId) || doctorId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID"
      });
    }

    const doctor = db.prepare(`
      SELECT id, name, specialization
      FROM users
      WHERE id = ? AND role = 'doctor'
    `).get(doctorId);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found"
      });
    }

    const availability = db.prepare(`
      SELECT weekday, start_time, end_time
      FROM doctor_availability
      WHERE doctor_id = ?
      ORDER BY weekday
    `).all(doctorId);

    return res.json({
      success: true,
      doctor,
      availability
    });

  } catch (error) {
    console.error("Get availability error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});


router.get("/:doctorId/slots", (req, res) => {
  try {
    const doctorId = Number(req.params.doctorId);
    const { date } = req.query;

    if (!Number.isInteger(doctorId) || doctorId <= 0 || !date) {
      return res.status(400).json({
        success: false,
        message: "Doctor ID and date are required"
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format. Use YYYY-MM-DD"
      });
    }

    const [year, month, day] = date.split("-").map(Number);

    const parsedDate = new Date(year, month - 1, day);

    if (
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid calendar date"
      });
    }

    const doctor = db.prepare(`
      SELECT id, name
      FROM users
      WHERE id = ? AND role = 'doctor'
    `).get(doctorId);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found"
      });
    }

    const weekday = parsedDate.getDay();

    const schedule = db.prepare(`
      SELECT start_time, end_time
      FROM doctor_availability
      WHERE doctor_id = ? AND weekday = ?
    `).get(doctorId, weekday);

    if (!schedule) {
      return res.json({
        success: true,
        doctor,
        date,
        slots: []
      });
    }

    const bookedSlots = db.prepare(`
      SELECT start_time
      FROM appointments
      WHERE doctor_id = ?
      AND appointment_date = ?
      AND status != 'cancelled'
    `).all(doctorId, date);

    const bookedTimes = new Set(
      bookedSlots.map(slot => slot.start_time)
    );

    const slots = [];

    const [startHour, startMinute] = schedule.start_time
      .split(":").map(Number);

    const [endHour, endMinute] = schedule.end_time
      .split(":").map(Number);

    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;

    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("-");

    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    for (let time = start; time + 30 <= end; time += 30) {
      const hour = String(Math.floor(time / 60)).padStart(2, "0");
      const minute = String(time % 60).padStart(2, "0");
      const startTime = `${hour}:${minute}`;

      const isPast =
        date < today ||
        (date === today && time <= currentMinutes);

      slots.push({
        startTime,
        endTime: `${String(Math.floor((time + 30) / 60)).padStart(2, "0")}:${String((time + 30) % 60).padStart(2, "0")}`,
        status: isPast
          ? "past"
          : bookedTimes.has(startTime)
            ? "booked"
            : "available"
      });
    }

    return res.json({
      success: true,
      doctor,
      date,
      slots
    });

  } catch (error) {
    console.error("Slots error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});

module.exports = router;
