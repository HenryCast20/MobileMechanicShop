import React, { useState, useEffect } from "react";
import Login from "./pages/login";
import Dashboard from "./pages/dashboard";
import MyVehicles from "./pages/mycars";
import CustomerInvoices from "./pages/CustomerInvoices";
import AdminDashboard from "./pages/AdminDashboard";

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

  // Ask the server if the session is valid, and get the role from the database
  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });

        if (res.ok) {
          const data = await res.json(); // { customer_id, role }
          const savedUser = JSON.parse(localStorage.getItem("user")) || {};
          setUser({ ...savedUser, role: data.role }); // role always from the server
        } else {
          localStorage.removeItem("user");
          setUser(null);
        }
      } catch (err) {
        localStorage.removeItem("user");
        setUser(null);
      } finally {
        setCheckingSession(false);
      }
    };

    checkSession();
  }, []);

  if (checkingSession) {
    return null;
  }

  if (!user) {
    return <Login setUser={setUser} />;
  }

  // Admin gets the admin dashboard
  if (user.role === "admin") {
    return <AdminDashboard user={user} setUser={setUser} />;
  }

  if (currentView === "myVehicles") {
    return <MyVehicles user={user} setUser={setUser} setCurrentView={setCurrentView} />;
  }
  if (currentView === "CustomerInvoices") {
    return <CustomerInvoices user={user} setUser={setUser} setCurrentView={setCurrentView} />;
  }

    return <Dashboard user={user} setUser={setUser} setCurrentView={setCurrentView} />;
}
