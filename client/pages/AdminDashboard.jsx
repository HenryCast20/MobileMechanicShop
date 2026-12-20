import React, { useState, useEffect } from "react";
import Header from "../components/Header";
import "../app.css";
import "../admin.css";

// Paste the URL of your Square Appointments calendar here
// (log into Square, open the calendar, copy the address bar).
const SQUARE_CALENDAR_URL = "https://squareup.com/dashboard";

const TABS = [
  { key: "customers", label: "👥 Customers" },
  { key: "invoice", label: "🧾 Create Invoice" },
  { key: "appointments", label: "📅 Appointments" },
];

export default function AdminDashboard({ user, setUser }) {
  const [isDarkMode, setIsDarkMode] = useState(document.body.classList.contains("dark-mode"));
  const [tab, setTab] = useState("customers");

  const toggleTheme = () => {
    const isDark = document.body.classList.toggle("dark-mode");
    setIsDarkMode(isDark);
    localStorage.setItem("theme", isDark ? "dark" : "light");
  };

  return (
    <div className="dashboard-page">
      <button id="theme-toggle" onClick={toggleTheme}>
        {isDarkMode ? "☀️" : "🌙"}
      </button>

      <Header user={user} setUser={setUser} />

      <main className="dashboard-container">
        <section className="dashboard-welcome">
          <h2>Admin Dashboard</h2>
          <p>Manage customers, invoices, and appointments.</p>
        </section>

        <nav className="admin-tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`admin-tab${tab === t.key ? " active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <section className="admin-panel">
          {tab === "customers" && <CustomersTab />}
          {tab === "invoice" && <InvoiceTab />}
          {tab === "appointments" && <AppointmentsTab />}
        </section>
      </main>
    </div>
  );
}

function CustomersTab() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/admin/customers", { credentials: "include" });
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        setCustomers(await res.json());
      } catch (err) {
        setError("Could not load customers.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const term = search.trim().toLowerCase();
  const filtered = customers.filter((c) =>
    [c.first_name, c.last_name, c.email, c.phone_number]
      .filter(Boolean)
      .some((v) => v.toLowerCase().includes(term))
  );

  if (loading) return <p className="admin-muted">Loading customers…</p>;
  if (error) return <p className="admin-error">{error}</p>;

  return (
    <>
      <div className="admin-panel-head">
        <h3>Customers ({filtered.length})</h3>
        <input
          className="admin-search"
          type="search"
          placeholder="Search name, email, or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="admin-muted">No customers found.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Sign-in</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.customer_id}>
                  <td>
                    {c.first_name} {c.last_name}
                    {c.role === "admin" && <span className="admin-badge">Admin</span>}
                  </td>
                  <td>{c.phone_number || "—"}</td>
                  <td>{c.email || "—"}</td>
                  <td>{!c.username ? "No account" : c.uses_google ? "Google" : "Password"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function InvoiceTab() {
  return (
    <>
      <h3>Create Invoice</h3>
      <p className="admin-muted">Coming next: pick a customer and vehicle, add parts and labor, and save.</p>
    </>
  );
}

function AppointmentsTab() {
  return (
    <div className="hud-bar">
      <div className="hud-icon">📅</div>
      <div className="hud-text">
        <h3>Square Calendar</h3>
        <p>See all booked appointments in Square.</p>
      </div>
      <button onClick={() => window.open(SQUARE_CALENDAR_URL, "_blank")}>Open</button>
    </div>
  );
}
