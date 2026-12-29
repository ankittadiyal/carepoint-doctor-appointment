
function renderDoctorDashboard() {
  dashboardContent.innerHTML = `
    <h2>Doctor Dashboard</h2>
    <p>Welcome, Doctor!</p>

    <section class="dashboard-card">
      <h3>Set Availability</h3>

      <form id="availability-form">
        <label for="weekday">Working Day</label>
        <select id="weekday" required>
          <option value="1">Monday</option>
          <option value="2">Tuesday</option>
          <option value="3">Wednesday</option>
          <option value="4">Thursday</option>
          <option value="5">Friday</option>
          <option value="6">Saturday</option>
          <option value="0">Sunday</option>
        </select>

        <label for="start-time">Start Time</label>
        <input type="time" id="start-time" required>

        <label for="end-time">End Time</label>
        <input type="time" id="end-time" required>

        <button type="submit">Save Availability</button>
        <p id="availability-message"></p>
      </form>
    </section>

    <section class="dashboard-card">
      <h3>My Appointments</h3>
      <div id="doctor-appointments">Loading appointments...</div>
    </section>
  `;

  document
    .getElementById("availability-form")
    .addEventListener("submit", saveAvailability);

  loadDoctorAppointments();
}

async function saveAvailability(event) {
  event.preventDefault();

  const weekday = Number(document.getElementById("weekday").value);
  const startTime = document.getElementById("start-time").value;
  const endTime = document.getElementById("end-time").value;
  const message = document.getElementById("availability-message");

  try {
    const response = await fetch("/api/doctors/availability", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ weekday, startTime, endTime })
    });

    const data = await response.json();

    message.textContent = data.message ||
      (response.ok ? "Availability saved!" : "Unable to save availability.");

  } catch (error) {
    message.textContent = "Unable to connect to server.";
  }
}

async function loadDoctorAppointments() {
  const container = document.getElementById("doctor-appointments");

  try {
    const response = await fetch("/api/appointments/doctor", {
      credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
      container.textContent = data.message || "Unable to load appointments.";
      return;
    }

    const appointments = data.appointments || [];

    if (appointments.length === 0) {
      container.textContent = "No appointments yet.";
      return;
    }

    container.innerHTML = "";

    appointments.forEach(appointment => {
      const card = document.createElement("div");
      card.className = "appointment-card";

      const details = document.createElement("p");
      details.textContent =
        `${appointment.patient_name} | ${appointment.appointment_date} | ${appointment.start_time} | ${appointment.status}`;

      card.appendChild(details);

      if (appointment.status === "booked") {
        const button = document.createElement("button");
        button.textContent = "Mark Completed";

        button.addEventListener("click", async () => {
          await completeAppointment(appointment.id);
        });

        card.appendChild(button);
      }

      container.appendChild(card);
    });

  } catch (error) {
    container.textContent = "Unable to connect to server.";
  }
}

async function completeAppointment(id) {
  try {
    const response = await fetch(`/api/appointments/${id}/complete`, {
      method: "PATCH",
      credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Unable to complete appointment.");
      return;
    }

    loadDoctorAppointments();

  } catch (error) {
    alert("Unable to connect to server.");
  }
}
