const authSection = document.getElementById("auth-section");
const dashboardSection = document.getElementById("dashboard-section");

const authForm = document.getElementById("auth-form");
const authMessage = document.getElementById("auth-message");

const loginTab = document.getElementById("login-tab");
const signupTab = document.getElementById("signup-tab");

const nameField = document.getElementById("name-field");
const authSubmit = document.getElementById("auth-submit");

const userName = document.getElementById("user-name");
const logoutButton = document.getElementById("logout-button");

let authMode = "login";

// Shows a message below the form (red for error, green for success)
function showMessage(message, isError = true) {
  authMessage.textContent = message;
  authMessage.style.color = isError ? "#dc2626" : "#16a34a";
}

// Switches the form between Login and Sign Up
function setAuthMode(mode) {
  authMode = mode;

  const isSignup = mode === "signup";

  loginTab.classList.toggle("active", !isSignup);
  signupTab.classList.toggle("active", isSignup);

  nameField.classList.toggle("hidden", !isSignup);

  document.getElementById("name").required = isSignup;

  authSubmit.textContent = isSignup ? "Create Account" : "Login";

  showMessage("");
}

loginTab.addEventListener("click", () => setAuthMode("login"));
signupTab.addEventListener("click", () => setAuthMode("signup"));

// POST /api/auth/signup or POST /api/auth/login
// Submits the form based on the selected tab
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const endpoint = authMode === "signup"
    ? "/api/auth/signup"
    : "/api/auth/login";

  const body = authMode === "signup"
    ? { name, email, password }
    : { email, password };

  try {
    authSubmit.disabled = true;
    authSubmit.textContent = "Please wait...";

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify(body)
    });

    const data = await response.json();

    if (!response.ok) {
      showMessage(data.message || "Something went wrong");
      return;
    }

    // Signup does not create a session, so ask the user to log in
    if (authMode === "signup") {
      authForm.reset();
      setAuthMode("login");
      showMessage("Account created. Please log in.", false);
      return;
    }

    showMessage(data.message, false);
    await checkAuth();

  } catch (error) {
    showMessage("Unable to connect to server");
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = authMode === "signup"
      ? "Create Account"
      : "Login";
  }
});

// GET /api/auth/me
// Checks the session and shows the doctor or patient dashboard
async function checkAuth() {
  try {
    const response = await fetch("/api/auth/me", {
      credentials: "same-origin"
    });

    if (!response.ok) {
      authSection.classList.remove("hidden");
      dashboardSection.classList.add("hidden");
      return;
    }

    const data = await response.json();

    authSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");

    userName.textContent = data.user.name;

    if (data.user.role === "doctor") {
      renderDoctorDashboard();
    } else {
      renderPatientDashboard();
    }

  } catch (error) {
    showMessage("Unable to connect to server");
  }
}

// POST /api/auth/logout
// Ends the session and returns to the login screen
logoutButton.addEventListener("click", async () => {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin"
    });

    dashboardSection.classList.add("hidden");
    authSection.classList.remove("hidden");

    authForm.reset();
    setAuthMode("login");

  } catch (error) {
    alert("Unable to logout");
  }
});

// On page load, keep the user logged in if a session exists
checkAuth();