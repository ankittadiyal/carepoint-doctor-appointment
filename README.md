# CarePoint – Doctor Appointment Booking System

CarePoint is a full-stack web application that allows patients to find doctors, check available appointment slots, and manage their bookings. Doctors can manage their weekly availability and appointments.

## Features

### Patient
- Patient registration and login.
- Browse doctors and filter by specialization.
- View available 30-minute appointment slots.
- Book and cancel appointments.
- View appointment history.

### Doctor
- Secure doctor login.
- Set weekly working days and hours.
- View assigned appointments.
- Mark appointments as completed.

### Security and Business Rules
- Passwords hashed using bcrypt.
- Session-based authentication.
- Role-based access control.
- Patients can access only their own appointments.
- Doctors can access only their own schedules.
- Database-level unique index prevents double booking.
- Cancelled appointments remain in history and their slots become available again.
- Environment variables used for sensitive configuration.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | SQLite, better-sqlite3 |
| Authentication | express-session, bcrypt |
| Configuration | dotenv |
| Testing | Jest, Supertest |

## Project Setup

### 1. Clone the repository

```bash
git clone https://github.com/ankittadiyal/carepoint-doctor-appointment.git
cd carepoint-doctor-appointment
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root:

```env
PORT=5050
SESSION_SECRET=your_random_secret
NODE_ENV=development
```

Generate a secure session secret using:

```bash
openssl rand -hex 32
```

### 4. Initialize the database

```bash
node database/seed.js
```

The application creates its database tables automatically when the server starts. The seed script creates the demo patient and doctor accounts if they do not already exist.

### 5. Start the application

```bash
npm run dev
```

Open http://localhost:5050 in your browser.

## Demo Credentials

**Patient**
- Email: `patient@test.com`
- Password: `Patient@123`

**Doctor**
- Email: `doctor@test.com`
- Password: `Doctor@123`

Both demo accounts are created automatically by the seed script.

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register patient |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Get logged-in user |
| POST | `/api/auth/logout` | Logout |

### Doctors

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/doctors` | List doctors |
| PUT | `/api/doctors/availability` | Set doctor availability |
| GET | `/api/doctors/:doctorId/availability` | View availability |
| GET | `/api/doctors/:doctorId/slots?date=YYYY-MM-DD` | View available slots |

### Appointments

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/appointments/book` | Book appointment |
| GET | `/api/appointments/my` | View patient's appointments |
| PATCH | `/api/appointments/:id/cancel` | Cancel appointment |
| GET | `/api/appointments/doctor` | View doctor's appointments |
| PATCH | `/api/appointments/:id/complete` | Mark appointment completed |

## Database Design

### users
Stores patient and doctor account information, password hashes, roles, and doctor specializations.

### doctor_availability
Stores each doctor's weekly working days and working hours.

### appointments
Stores patient bookings, doctor assignments, appointment dates, times, and statuses.

A partial unique index on doctor ID, appointment date, and start time prevents multiple active appointments for the same slot. Cancelled appointments are excluded from this index.

## Automated Testing

Run tests using:

```bash
npm test
```

Current automated tests cover:

1. Successful appointment booking.
2. Prevention of double booking.
3. Prevention of unauthorized appointment cancellation.
4. Rebooking a slot after cancellation.

## AI Usage

AI tools were used as development assistance for understanding requirements, debugging, reviewing implementation approaches, and improving code quality.

The application logic, API flows, database structure, and tests were reviewed and tested locally.

## Future Improvements

- Email appointment confirmations.
- Password reset functionality.
- Improved doctor availability management with multiple shifts.
- Persistent database storage for production.
- Enhanced session management and production monitoring.

## Project Type

A monolithic full-stack application where the Express server serves the frontend and REST APIs, with SQLite used as the database.