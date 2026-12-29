
const bcrypt = require("bcrypt");
const db = require("./db");

async function createDemoUser(name, email, password, role, specialization = null) {
  const existingUser = db.prepare(
    "SELECT id FROM users WHERE email = ?"
  ).get(email);

  if (existingUser) {
    console.log(`${role} account already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  db.prepare(`
    INSERT INTO users (name, email, password_hash, role, specialization)
    VALUES (?, ?, ?, ?, ?)
  `).run(name, email, passwordHash, role, specialization);

  console.log(`${role} account created: ${email}`);
}

async function seedDatabase() {
  await createDemoUser(
    "Test Patient",
    "patient@test.com",
    "Patient@123",
    "patient"
  );

  await createDemoUser(
    "Dr. Rahul Sharma",
    "doctor@test.com",
    "Doctor@123",
    "doctor",
    "Cardiologist"
  );
}

seedDatabase()
  .catch(console.error)
  .finally(() => db.close());
