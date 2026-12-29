
const express = require("express");
const db = require("../database/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// Book an appointment
router.post("/book", requireRole("patient"), (req, res) => {
  try {
    const { doctorId, date, startTime } = req.body;
    const patientId = req.session.user.id;

    if (!doctorId || !date || !startTime) {
      return res.status(400).json({
        success: false,
        message: "Doctor, date and time are required"
      });
    }

    const doctor = db.prepare(`
      SELECT id
      FROM users
      WHERE id = ? AND role = 'doctor'
    `).get(doctorId);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found"
      });
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date or time format"
      });
    }

    const [year, month, day] = date.split("-").map(Number);
    const selectedDate = new Date(year, month - 1, day);

    if (
      selectedDate.getFullYear() !== year ||
      selectedDate.getMonth() !== month - 1 ||
      selectedDate.getDate() !== day
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid calendar date"
      });
    }

    const today = new Date();

    const todayString = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0")
    ].join("-");

    const currentMinutes =
      today.getHours() * 60 + today.getMinutes();

    const [hour, minute] = startTime.split(":").map(Number);
    const slotMinutes = hour * 60 + minute;

    if (
      date < todayString ||
      (date === todayString && slotMinutes <= currentMinutes)
    ) {
      return res.status(400).json({
        success: false,
        message: "Cannot book an appointment in the past"
      });
    }

    const weekday = selectedDate.getDay();

    const schedule = db.prepare(`
      SELECT start_time, end_time
      FROM doctor_availability
      WHERE doctor_id = ? AND weekday = ?
    `).get(doctorId, weekday);

    if (!schedule) {
      return res.status(400).json({
        success: false,
        message: "Doctor is not available on this day"
      });
    }

    const [startHour, startMinute] =
      schedule.start_time.split(":").map(Number);

    const [endHour, endMinute] =
      schedule.end_time.split(":").map(Number);

    const workingStart = startHour * 60 + startMinute;
    const workingEnd = endHour * 60 + endMinute;

    if (
      slotMinutes < workingStart ||
      slotMinutes + 30 > workingEnd ||
      slotMinutes % 30 !== 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Selected slot is outside working hours"
      });
    }

    const result = db.prepare(`
      INSERT INTO appointments
      (patient_id, doctor_id, appointment_date, start_time)
      VALUES (?, ?, ?, ?)
    `).run(patientId, doctorId, date, startTime);

    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      appointmentId: result.lastInsertRowid
    });

  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        success: false,
        message: "This slot is already booked"
      });
    }

    console.error("Booking error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});


router.get("/my", requireRole("patient"), (req, res) => {
  try {
    const appointments = db.prepare(`
      SELECT
        a.id,
        a.appointment_date,
        a.start_time,
        a.status,
        u.name AS doctor_name,
        u.specialization
      FROM appointments a
      JOIN users u ON a.doctor_id = u.id
      WHERE a.patient_id = ?
      ORDER BY a.appointment_date DESC, a.start_time DESC
    `).all(req.session.user.id);

    return res.json({
      success: true,
      appointments
    });

  } catch (error) {
    console.error("Patient appointments error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});

router.patch("/:id/cancel", requireRole("patient"), (req, res) => {
  try {
    const appointmentId = req.params.id;

    const result = db.prepare(`
      UPDATE appointments
      SET status = 'cancelled'
      WHERE id = ?
      AND patient_id = ?
      AND status = 'booked'
    `).run(appointmentId, req.session.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found"
      });
    }

    return res.json({
      success: true,
      message: "Appointment cancelled successfully"
    });

  } catch (error) {
    console.error("Cancel appointment error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});

router.get("/doctor", requireRole("doctor"), (req, res) => {
  try {
    const appointments = db.prepare(`
      SELECT
        a.id,
        a.appointment_date,
        a.start_time,
        a.status,
        u.name AS patient_name,
        u.email AS patient_email
      FROM appointments a
      JOIN users u ON a.patient_id = u.id
      WHERE a.doctor_id = ?
      ORDER BY a.appointment_date ASC, a.start_time ASC
    `).all(req.session.user.id);

    return res.json({
      success: true,
      appointments
    });

  } catch (error) {
    console.error("Doctor appointments error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});

router.patch("/:id/complete", requireRole("doctor"), (req, res) => {
  try {
    const appointmentId = req.params.id;

    const result = db.prepare(`
      UPDATE appointments
      SET status = 'completed'
      WHERE id = ?
      AND doctor_id = ?
      AND status = 'booked'
    `).run(appointmentId, req.session.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found"
      });
    }

    return res.json({
      success: true,
      message: "Appointment marked as completed"
    });

  } catch (error) {
    console.error("Complete appointment error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong"
    });
  }
});

module.exports = router;
