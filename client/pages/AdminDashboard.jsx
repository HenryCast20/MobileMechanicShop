import React, { useState, useEffect } from "react";
import Header from "../components/Header";
import "../app.css";
import AdminCustomerDetail from "./AdminCustomerDetail";
import AdminEarnings from "./AdminEarnings";
import AdminPending from "./AdminPending";
import InvoiceSheet, { money as fmtMoney, formatDate, vehicleName } from "./AdminInvoiceSheet";
import { CalendarIcon, SunIcon, MoonIcon, CloseIcon } from "../components/Icons";

// Paste the URL of your Square Appointments calendar here
// (log into Square, open the calendar, copy the address bar).
const SQUARE_CALENDAR_URL = "https://squareup.com/dashboard";

const TABS = [
  { key: "customers", label: "Customers" },
  { key: "invoice", label: "Create Invoice" },
  { key: "find", label: "Find Invoice" },
  { key: "earnings", label: "Earnings" },
  { key: "appointments", label: "Appointments" },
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
      <button
        id="theme-toggle"
        onClick={toggleTheme}
        aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
      >
        {isDarkMode ? <SunIcon /> : <MoonIcon />}
      </button>

      <Header user={user} setUser={setUser} />

      <main className="dashboard-container">
        <section className="dashboard-welcome">
          <h2>Admin Dashboard</h2>
          <div className="admin-subtitle-row">
            <p>Manage customers, invoices, and appointments.</p>
            <AdminPending />
          </div>
        </section>

        <section className="admin-card">
          <div className="tab-buttons">
            {TABS.map((t) => (
              <button
                key={t.key}
                className={`tab-btn${tab === t.key ? " active" : ""}`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="admin-panel">
            {tab === "customers" && <CustomersTab />}
            {tab === "invoice" && <InvoiceTab />}
            {tab === "find" && <FindInvoiceTab />}
            {tab === "earnings" && <AdminEarnings />}
            {tab === "appointments" && <AppointmentsTab />}
          </div>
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
  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);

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
  if (selected) {
    return <AdminCustomerDetail customer={selected} onBack={() => setSelected(null)} />;
  }

  // After creating a walk-in, add them to the list and open their page
  // so the admin can add their car right away
  const handleCreated = (customer) => {
    setCustomers([...customers, customer]);
    setShowAdd(false);
    setSelected(customer);
  };

  return (
    <>
      <div className="admin-panel-head">
        <h3>Customers ({filtered.length})</h3>
        <div className="admin-head-actions">
          <input
            className="admin-search"
            type="search"
            placeholder="Search name, email, or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="admin-row-btn admin-add-btn" onClick={() => setShowAdd(true)}>+ Add Customer</button>
        </div>
      </div>

      {showAdd && <AddCustomerModal onClose={() => setShowAdd(false)} onCreated={handleCreated} />}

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
                <th></th>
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
                  <td className="admin-right">
                    <button className="admin-row-btn" onClick={() => setSelected(c)}>Select</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const EMPTY_ITEM = { description: "", item_type: "Part", quantity: "1", unit_price: "", unit_cost: "" };
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
const money = (n) => `$${n.toFixed(2)}`;
const lineTotal = (item) =>
  Math.round((Number(item.quantity) || 0) * (Number(item.unit_price) || 0) * 100) / 100;

function AddCustomerModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ first_name: "", last_name: "", phone_number: "", email: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not add the customer.");
        return;
      }
      onCreated(data);
    } catch (err) {
      console.error(err);
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="terminal-card admin-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Add Customer</h3>
        <p className="admin-muted admin-modal-note">For walk-ins. They can create an account later.</p>
        {error && <p className="admin-error admin-modal-error">{error}</p>}
        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label>First name</label>
            <input name="first_name" value={form.first_name} onChange={update} required />
          </div>
          <div className="input-group">
            <label>Last name</label>
            <input name="last_name" value={form.last_name} onChange={update} required />
          </div>
          <div className="input-group">
            <label>Phone</label>
            <input name="phone_number" type="tel" placeholder="407-555-1234" value={form.phone_number} onChange={update} />
          </div>
          <div className="input-group">
            <label>Email</label>
            <input name="email" type="email" value={form.email} onChange={update} />
          </div>
          <div className="admin-modal-actions">
            <button type="submit" className="action-btn" disabled={saving}>{saving ? "Saving…" : "Add Customer"}</button>
            <button type="button" className="action-btn admin-cancel" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InvoiceTab() {
  const [customers, setCustomers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    customer_id: "",
    car_id: "",
    service_date: today(),
    odometer_cur: "",
    category: "",
    customer_comments: "",
    mechanic_comments: "",
    payment_status: "Unpaid",
    payment_method: "",
  });
  const [items, setItems] = useState([{ ...EMPTY_ITEM }]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  // Customers for the dropdown
  useEffect(() => {
    fetch("/api/admin/customers", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then(setCustomers)
      .catch(() => setCustomers([]));
  }, []);

  // When the customer changes, load their vehicles
  useEffect(() => {
    setVehicles([]);
    setForm((f) => ({ ...f, car_id: "" }));
    if (!form.customer_id) return;

    fetch(`/api/admin/customers/${form.customer_id}/vehicles`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then(setVehicles)
      .catch(() => setVehicles([]));
  }, [form.customer_id]);

  const updateForm = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const updateItem = (index, field, value) =>
    setItems(items.map((item, i) => (i === index ? { ...item, [field]: value } : item)));

  const addItem = () => setItems([...items, { ...EMPTY_ITEM }]);

  const removeItem = (index) =>
    setItems(items.length === 1 ? [{ ...EMPTY_ITEM }] : items.filter((_, i) => i !== index));

  const total = items.reduce((sum, item) => sum + lineTotal(item), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: "", text: "" });
    setSaving(true);

    try {
      const res = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...form, items }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Could not create the invoice." });
        return;
      }

      setMessage({ type: "success", text: `Invoice #${data.repair_id} created for ${money(data.total)}.` });
      window.dispatchEvent(new Event("invoices:changed")); // updates the Pending Invoices count
      setForm({ ...form, car_id: "", odometer_cur: "", category: "", customer_comments: "", mechanic_comments: "", payment_status: "Unpaid", payment_method: "" });
      setItems([{ ...EMPTY_ITEM }]);
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: "Could not reach the server." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="admin-invoice-form" onSubmit={handleSubmit}>
      <h3>Create Invoice</h3>

      <div className="admin-form-grid">
        <div className="input-group">
          <label>Customer</label>
          <select name="customer_id" value={form.customer_id} onChange={updateForm} required>
            <option value="">Select a customer</option>
            {customers.map((c) => (
              <option key={c.customer_id} value={c.customer_id}>
                {c.last_name}, {c.first_name}{c.phone_number ? ` (${c.phone_number})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="input-group">
          <label>Vehicle</label>
          <select name="car_id" value={form.car_id} onChange={updateForm} required disabled={!form.customer_id}>
            <option value="">
              {!form.customer_id ? "Pick a customer first" : vehicles.length ? "Select a vehicle" : "No vehicles on file"}
            </option>
            {vehicles.map((v) => (
              <option key={v.car_id} value={v.car_id}>
                {v.year_produced} {v.make} {v.model}{v.license_plate ? ` (${v.license_plate})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="input-group">
          <label>Service date</label>
          <input type="date" name="service_date" value={form.service_date} onChange={updateForm} required />
        </div>

        <div className="input-group">
          <label>Odometer</label>
          <input type="number" name="odometer_cur" min="0" placeholder="Miles" value={form.odometer_cur} onChange={updateForm} />
        </div>

        <div className="input-group admin-span-2">
          <label>Category</label>
          <input type="text" name="category" placeholder="Brakes, oil change, diagnostics…" value={form.category} onChange={updateForm} />
        </div>
      </div>

      <div className="admin-items">
        <div className="admin-items-head">
          <span>Description</span>
          <span>Type</span>
          <span>Qty</span>
          <span>Price</span>
          <span>Cost</span>
          <span className="admin-right">Line total</span>
          <span></span>
        </div>

        {items.map((item, i) => (
          <div className="admin-item-row" key={i}>
            <input type="text" placeholder="Front brake pads" value={item.description} onChange={(e) => updateItem(i, "description", e.target.value)} required />
            <select value={item.item_type} onChange={(e) => updateItem(i, "item_type", e.target.value)}>
              <option>Part</option>
              <option>Labor</option>
              <option>Fee</option>
            </select>
            <input type="number" min="0.01" step="0.01" value={item.quantity} onChange={(e) => updateItem(i, "quantity", e.target.value)} required />
            <input type="number" min="0" step="0.01" placeholder="0.00" value={item.unit_price} onChange={(e) => updateItem(i, "unit_price", e.target.value)} required />
            <input type="number" min="0" step="0.01" placeholder={item.item_type === "Part" ? "Required" : "Optional"} title="What it cost you. Not shown to the customer." value={item.unit_cost} onChange={(e) => updateItem(i, "unit_cost", e.target.value)} required={item.item_type === "Part"} />
            <span className="admin-right admin-line-total">{money(lineTotal(item))}</span>
            <button type="button" className="admin-remove" onClick={() => removeItem(i)} aria-label="Remove item"><CloseIcon size={18} /></button>
          </div>
        ))}

        <button type="button" className="admin-add-item" onClick={addItem}>+ Add line item</button>
      </div>

      <div className="admin-total">
        <span>Total</span>
        <strong>{money(total)}</strong>
      </div>

      <div className="admin-form-grid">
        <div className="input-group">
          <label>Customer comments</label>
          <textarea name="customer_comments" rows="3" placeholder="What the customer reported" value={form.customer_comments} onChange={updateForm} />
        </div>

        <div className="input-group">
          <label>Mechanic comments</label>
          <textarea name="mechanic_comments" rows="3" placeholder="What was found and done" value={form.mechanic_comments} onChange={updateForm} />
        </div>

        <div className="input-group">
          <label>Payment status</label>
          <select name="payment_status" value={form.payment_status} onChange={updateForm}>
            <option>Unpaid</option>
            <option>Pending</option>
            <option>Paid</option>
          </select>
        </div>

        <div className="input-group">
          <label>Payment method</label>
          <select name="payment_method" value={form.payment_method} onChange={updateForm}>
            <option value="">Not paid yet</option>
            <option>Cash</option>
            <option>Zelle</option>
            <option>Square</option>
            <option>Other</option>
          </select>
        </div>
      </div>

      {message.text && (
        <p className={message.type === "error" ? "admin-error" : "admin-success"}>{message.text}</p>
      )}

      <button type="submit" className="action-btn" disabled={saving}>
        {saving ? "Saving…" : "Create Invoice"}
      </button>
    </form>
  );
}

function FindInvoiceTab() {
  const [query, setQuery] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openInvoice, setOpenInvoice] = useState(null);

  // Search as you type, but wait 300ms after the last keystroke so we
  // don't hit the server on every letter
  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/admin/invoices?q=${encodeURIComponent(query.trim())}`, {
          credentials: "include",
        });
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        setInvoices(await res.json());
      } catch (err) {
        console.error(err);
        setError("Could not load invoices.");
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  return (
    <>
      <div className="admin-panel-head">
        <h3>All Invoices{!loading && !error ? ` (${invoices.length})` : ""}</h3>
        <input
          className="admin-search"
          type="search"
          placeholder="Name, phone, plate, car, VIN, or invoice #"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {loading && <p className="admin-muted">Searching…</p>}
      {error && <p className="admin-error">{error}</p>}

      {!loading && !error && (
        invoices.length === 0 ? (
          <p className="admin-muted">{query ? "No invoices match that search." : "No invoices yet."}</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-table-fit">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Date</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Vehicle</th>
                  <th scope="col" className="admin-right">Total</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.repair_id} className="admin-row-click" onClick={() => setOpenInvoice(inv)}>
                    <td data-label="Invoice">#{inv.repair_id}</td>
                    <td data-label="Date">{formatDate(inv.service_date)}</td>
                    <td data-label="Customer">
                      <span className="cell-main">
                        {inv.first_name} {inv.last_name}
                        {!inv.has_account && <span className="admin-badge">No account</span>}
                      </span>
                      <span className="cell-sub">{inv.phone_number || "No phone"}</span>
                    </td>
                    <td data-label="Vehicle">
                      <span className="cell-main">{vehicleName(inv)}</span>
                      <span className="cell-sub">{inv.license_plate || "No plate"}</span>
                    </td>
                    <td data-label="Total" className="admin-right">{fmtMoney(inv.total)}</td>
                    <td className="admin-right">
                      <button
                        className="admin-row-btn"
                        onClick={(e) => { e.stopPropagation(); setOpenInvoice(inv); }}
                        aria-label={`View invoice ${inv.repair_id}`}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {openInvoice && (
        <InvoiceSheet invoice={openInvoice} customer={openInvoice} onClose={() => setOpenInvoice(null)} />
      )}
    </>
  );
}

function AppointmentsTab() {
  return (
    <div className="hud-bar">
      <div className="hud-icon"><CalendarIcon /></div>
      <div className="hud-text">
        <h3>Square Calendar</h3>
        <p>See all booked appointments in Square.</p>
      </div>
      <button onClick={() => window.open(SQUARE_CALENDAR_URL, "_blank")}>Open</button>
    </div>
  );
}
