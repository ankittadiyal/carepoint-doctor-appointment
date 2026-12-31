const dashboardContent = document.getElementById("dashboard-content");

let doctors = [];

// Renders the patient dashboard: doctor filter, booking and appointments
async function renderPatientDashboard() {
  dashboardContent.innerHTML = `
    <h2>Find a Doctor</h2>
    <p class="dashboard-description">
      Choose a doctor and book your appointment.
    </p>

    <div class="filter-section">
      <label for="specialization-filter">Specialization</label>
      <select id="specialization-filter">
        <option value="">All Specializations</option>
      </select>
    </div>

    <div id="doctors-list">Loading doctors...</div>

    <section id="booking-section" class="dashboard-card hidden">
      <h3 id="selected-doctor"></h3>

      <label for="appointment-date">Select Date</label>
      <input type="date" id="appointment-date">

      <h3>Available Slots</h3>
      <div id="slots-list">Select a date to view slots.</div>
    </section>

    <section class="dashboard-card">
      <h3>My Appointments</h3>
      <div id="patient-appointments">Loading appointments...</div>
    </section>
  `;

  document.getElementById("specialization-filter")
    .addEventListener("change", event => {
      loadDoctors(event.target.value);
    });

  document.getElementById("appointment-date")
    .addEventListener("change", loadSlots);

  await loadDoctors();
  await loadPatientAppointments();
}

// GET /api/doctors?specialization=...
// Loads doctors, optionally filtered by specialization
async function loadDoctors(specialization = "") {
  const container = document.getElementById("doctors-list");

  try {
    const url = specialization
      ? `/api/doctors?specialization=${encodeURIComponent(specialization)}`
      : "/api/doctors";

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok) {
      container.textContent = "Unable to load doctors.";
      return;
    }

    doctors = data.doctors || [];

    // Build the dropdown only from the unfiltered list
    if (!specialization) {
      const filter = document.getElementById("specialization-filter");

      const specializations = [
        ...new Set(doctors.map(d => d.specialization).filter(Boolean))
      ];

      filter.innerHTML = '<option value="">All Specializations</option>';

      specializations.forEach(item => {
        const option = document.createElement("option");
        option.value = item;
        option.textContent = item;
        filter.appendChild(option);
      });
    }

    container.innerHTML = "";

    if (!doctors.length) {
      container.textContent = "No doctors found.";
      return;
    }

    doctors.forEach(doctor => {
      const card = document.createElement("div");
      card.className = "doctor-card";

      const name = document.createElement("h3");
      name.textContent = doctor.name;

      const specializationText = document.createElement("p");
      specializationText.textContent =
        doctor.specialization || "General Physician";

      const button = document.createElement("button");
      button.textContent = "View Available Slots";

      button.addEventListener("click", () => {
        const section = document.getElementById("booking-section");
        section.classList.remove("hidden");
        section.dataset.doctorId = doctor.id;

        document.getElementById("selected-doctor").textContent =
          `Book with ${doctor.name}`;
        document.getElementById("appointment-date").value = "";
        document.getElementById("slots-list").textContent =
          "Select a date to view slots.";
      });

      card.append(name, specializationText, button);
      container.appendChild(card);
    });

  } catch (error) {
    container.textContent = "Unable to connect to server.";
  }
}

// GET /api/doctors/:id/slots?date=YYYY-MM-DD
// Shows 30-minute slots; booked and past ones are disabled
async function loadSlots() {
  const section = document.getElementById("booking-section");
  const doctorId = section.dataset.doctorId;
  const date = document.getElementById("appointment-date").value;
  const container = document.getElementById("slots-list");

  if (!date || !doctorId) return;

  container.textContent = "Loading slots...";

  try {
    const response = await fetch(
      `/api/doctors/${doctorId}/slots?date=${date}`
    );

    const data = await response.json();

    if (!response.ok) {
      container.textContent = data.message || "Unable to load slots.";
      return;
    }

    container.innerHTML = "";

    const slots = data.slots || [];

    if (!slots.length) {
      container.textContent = "No slots available for this date.";
      return;
    }

    slots.forEach(slot => {
      const button = document.createElement("button");
      button.className = "slot-button";
      button.textContent = slot.startTime;

      if (slot.status !== "available") {
        button.disabled = true;
        button.textContent += slot.status === "booked"
          ? " (Booked)"
          : " (Past)";
      } else {
        button.addEventListener("click", () => {
          bookAppointment(doctorId, date, slot.startTime);
        });
      }

      container.appendChild(button);
    });

  } catch (error) {
    container.textContent = "Unable to connect to server.";
  }
}

// POST /api/appointments/book
// Books the selected slot, then refreshes slots and appointments
async function bookAppointment(doctorId, date, startTime) {
  try {
    const response = await fetch("/api/appointments/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ doctorId, date, startTime })
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Unable to book appointment.");
      await loadSlots();
      return;
    }

    alert("Appointment booked successfully!");

    await loadSlots();
    await loadPatientAppointments();

  } catch (error) {
    alert("Unable to connect to server.");
  }
}

// GET /api/appointments/my
// Shows the patient's appointments as Upcoming and Past
async function loadPatientAppointments() {
  const container = document.getElementById("patient-appointments");

  try {
    const response = await fetch("/api/appointments/my", {
      credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
      container.textContent = data.message || "Unable to load appointments.";
      return;
    }

    const appointments = data.appointments || [];
    container.innerHTML = "";

    // Upcoming = still booked and the time has not passed
    const isUpcoming = a =>
      a.status === "booked" &&
      new Date(`${a.appointment_date}T${a.start_time}`) > new Date();

    const groups = [
      ["Upcoming", appointments.filter(isUpcoming).reverse()],
      ["Past & Cancelled", appointments.filter(a => !isUpcoming(a))]
    ];

    groups.forEach(([title, list]) => {
      const heading = document.createElement("h4");
      heading.textContent = title;
      container.appendChild(heading);

      if (!list.length) {
        container.append("No appointments.");
      }

      list.forEach(appointment => {
        const card = document.createElement("div");
        card.className = "appointment-card";

        const details = document.createElement("p");
        details.textContent =
          `${appointment.doctor_name} | ${appointment.appointment_date} | ${appointment.start_time} | ${appointment.status}`;
        card.appendChild(details);

        if (isUpcoming(appointment)) {
          const button = document.createElement("button");
          button.textContent = "Cancel Appointment";
          button.addEventListener("click", () => {
            cancelAppointment(appointment.id);
          });
          card.appendChild(button);
        }

        container.appendChild(card);
      });
    });

  } catch (error) {
    container.textContent = "Unable to connect to server.";
  }
}

// PATCH /api/appointments/:id/cancel
// Cancels a booked appointment, then refreshes the lists
async function cancelAppointment(id) {
  try {
    const response = await fetch(`/api/appointments/${id}/cancel`, {
      method: "PATCH",
      credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Unable to cancel appointment.");
      return;
    }

    alert("Appointment cancelled successfully!");

    await loadPatientAppointments();
    await loadSlots();

  } catch (error) {
    alert("Unable to connect to server.");
  }
}