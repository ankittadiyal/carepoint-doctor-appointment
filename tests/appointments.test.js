const path = require("path");

process.env.DB_PATH = path.join(__dirname, "../database/test.db");

const request = require("supertest");
const bcrypt = require("bcrypt");
const app = require("../server");
const db = require("../database/db");

let patientAgent;
let doctorId;

function getFutureMonday() {
  const date = new Date();

  date.setDate(date.getDate() + 1);

  while (date.getDay() !== 1) {
    date.setDate(date.getDate() + 1);
  }

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

describe("Appointment API Tests", () => {
  beforeEach(async () => {
    db.exec(`
      DELETE FROM appointments;
      DELETE FROM doctor_availability;
      DELETE FROM users;
    `);

    const passwordHash = await bcrypt.hash("Patient@123", 12);

    db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run("Test Patient", "patient@test.com", passwordHash, "patient");

    const doctorResult = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, specialization)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      "Dr. Test",
      "doctor@test.com",
      passwordHash,
      "doctor",
      "Cardiologist"
    );

    doctorId = doctorResult.lastInsertRowid;

    db.prepare(`
      INSERT INTO doctor_availability
      (doctor_id, weekday, start_time, end_time)
      VALUES (?, ?, ?, ?)
    `).run(doctorId, 1, "09:00", "17:00");

    patientAgent = request.agent(app);

    await patientAgent
      .post("/api/auth/login")
      .send({
        email: "patient@test.com",
        password: "Patient@123"
      })
      .expect(200);
  });

  test("should allow a patient to book an available slot", async () => {
    const response = await patientAgent
      .post("/api/appointments/book")
      .send({
        doctorId,
        date: getFutureMonday(),
        startTime: "09:00"
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.appointmentId).toBeDefined();
  });

  test("should prevent double booking of the same slot", async () => {
    const appointment = {
      doctorId,
      date: getFutureMonday(),
      startTime: "09:00"
    };

    await patientAgent
      .post("/api/appointments/book")
      .send(appointment)
      .expect(201);

    await patientAgent
      .post("/api/appointments/book")
      .send(appointment)
      .expect(409);
  });

  test("should not allow a patient to cancel another patient's appointment", async () => {
    const secondPatient = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run(
      "Other Patient",
      "other@test.com",
      "hashed-password",
      "patient"
    );

    const appointment = db.prepare(`
      INSERT INTO appointments
      (patient_id, doctor_id, appointment_date, start_time)
      VALUES (?, ?, ?, ?)
    `).run(
      secondPatient.lastInsertRowid,
      doctorId,
      getFutureMonday(),
      "09:00"
    );

    const response = await patientAgent
      .patch(`/api/appointments/${appointment.lastInsertRowid}/cancel`)
      .expect(404);

    expect(response.body.success).toBe(false);

    const savedAppointment = db.prepare(`
      SELECT status FROM appointments WHERE id = ?
    `).get(appointment.lastInsertRowid);

    expect(savedAppointment.status).toBe("booked");
  });


  test("should allow booking a slot again after cancellation", async () => {
    const appointment = {
      doctorId,
      date: getFutureMonday(),
      startTime: "10:00"
    };

    const firstBooking = await patientAgent
      .post("/api/appointments/book")
      .send(appointment)
      .expect(201);

    await patientAgent
      .patch(`/api/appointments/${firstBooking.body.appointmentId}/cancel`)
      .expect(200);

    const secondBooking = await patientAgent
      .post("/api/appointments/book")
      .send(appointment)
      .expect(201);

    expect(secondBooking.body.success).toBe(true);
  });


});

afterAll(() => {
  db.close();

  const fs = require("fs");

  if (fs.existsSync(process.env.DB_PATH)) {
    fs.unlinkSync(process.env.DB_PATH);
  }
});