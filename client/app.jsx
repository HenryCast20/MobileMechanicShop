import React, { useState, useEffect } from "react";
import Login from "./pages/login";
import Dashboard from "./pages/dashboard";
import MyVehicles from "./pages/mycars";
import CustomerInvoices from "./pages/CustomerInvoices";

export default function App() {
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark") {
      document.body.classList.add("dark-mode");
    } else {
      document.body.classList.remove("dark-mode");
    }
  }, []);

  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [currentView, setCurrentView] = useState("dashboard");

  // On load, ask the SERVER if the session (cookie token) is still valid
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (res.ok) {
          // Session valid: restore saved display info (name, etc.)
          setUser(JSON.parse(localStorage.getItem("user")) || null);
        } else {
          // Token expired/missing: clear the stale saved user
          localStorage.removeItem("user");
          setUser(null);
        }
      })
      .catch(() => {
        localStorage.removeItem("user");
        setUser(null);
      })
      .finally(() => setCheckingSession(false));
  }, []);

  // Don't show anything until the server answers (prevents a dashboard "flash")
  if (checkingSession) {
    return null;
  }

  if (!user) {
    return <Login setUser={setUser} />;
  }

  if (currentView === "myVehicles") {
    return <MyVehicles user={user} setUser={setUser} setCurrentView={setCurrentView} />;
  }
  if (currentView === "CustomerInvoices") {
    return <CustomerInvoices user={user} setUser={setUser} setCurrentView={setCurrentView} />;
  }

  return <Dashboard user={user} setUser={setUser} setCurrentView={setCurrentView} />;
}
