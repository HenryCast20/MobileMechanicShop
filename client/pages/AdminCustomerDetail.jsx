import React, { useState, useEffect } from "react";
import InvoiceSheet, { money, formatDate, vehicleName } from "./AdminInvoiceSheet";

// One customer's page inside the admin Customers tab: their cars and their invoices.
export default function AdminCustomerDetail({ customer, onBack }) {
  const [section, setSection] = useState("cars");
  const [vehicles, setVehicles] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openInvoice, setOpenInvoice] = useState(null);
  // null = closed, {} = adding a new car, a car object = editing that car
  const [vehicleForm, setVehicleForm] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [carsRes, invRes] = await Promise.all([
          fetch(`/api/admin/customers/${customer.customer_id}/vehicles`, { credentials: "include" }),
          fetch(`/api/admin/customers/${customer.customer_id}/invoices`, { credentials: "include" }),
        ]);
        if (!carsRes.ok || !invRes.ok) throw new Error("Request failed");
        setVehicles(await carsRes.json());
        setInvoices(await invRes.json());
      } catch (err) {
        console.error(err);
        setError("Could not load this customer's cars and invoices.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [customer.customer_id]);

  const name = `${customer.first_name} ${customer.last_name}`;

  return (
    <>
      <div className="admin-panel-head">
        <div>
          <h3>{name}</h3>
          <p className="admin-muted">
            {[customer.phone_number, customer.email].filter(Boolean).join(" · ") || "No contact info"}
          </p>
        </div>
        <button className="admin-back" onClick={onBack}>← All customers</button>
      </div>

      <div className="admin-subtabs">
        <button className={section === "cars" ? "active" : ""} onClick={() => setSection("cars")}>
          🚗 Cars ({vehicles.length})
        </button>
        <button className={section === "invoices" ? "active" : ""} onClick={() => setSection("invoices")}>
          🧾 Invoices ({invoices.length})
        </button>
      </div>

      {loading && <p className="admin-muted">Loading…</p>}
      {error && <p className="admin-error">{error}</p>}

      {!loading && !error && section === "cars" && (
        <div className="admin-section-actions">
          <button className="admin-row-btn admin-add-btn" onClick={() => setVehicleForm({})}>+ Add Vehicle</button>
        </div>
      )}

      {!loading && !error && section === "cars" && (
        vehicles.length === 0 ? (
          <p className="admin-muted">No vehicles on file.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Plate</th>
                  <th>VIN</th>
                  <th>Odometer</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.car_id}>
                    <td>{vehicleName(v)}</td>
                    <td>{v.license_plate || "—"}</td>
                    <td>{v.vin || "—"}</td>
                    <td>{v.odometer != null ? `${Number(v.odometer).toLocaleString()} mi` : "—"}</td>
                    <td className="admin-right">
                      <button className="admin-row-btn" onClick={() => setVehicleForm(v)}>Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {!loading && !error && section === "invoices" && (
        invoices.length === 0 ? (
          <p className="admin-muted">No invoices yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Date</th>
                  <th>Vehicle</th>
                  <th>Category</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.repair_id}>
                    <td>{inv.repair_id}</td>
                    <td>{formatDate(inv.service_date)}</td>
                    <td>{vehicleName(inv)}</td>
                    <td>{inv.category || "—"}</td>
                    <td>{money(inv.total)}</td>
                    <td>
                      <span className={inv.payment_status === "Paid" ? "invoice-status-paid" : "invoice-status-unpaid"}>
                        {inv.payment_status}
                      </span>
                    </td>
                    <td className="admin-right">
                      <button className="admin-row-btn" onClick={() => setOpenInvoice(inv)}>View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {vehicleForm && (
        <VehicleModal
          customerId={customer.customer_id}
          car={vehicleForm.car_id ? vehicleForm : null}
          onClose={() => setVehicleForm(null)}
          onSaved={(saved) => {
            setVehicles((list) =>
              list.some((v) => v.car_id === saved.car_id)
                ? list.map((v) => (v.car_id === saved.car_id ? saved : v))
                : [saved, ...list]
            );
            setVehicleForm(null);
          }}
        />
      )}

      {openInvoice && (
        <InvoiceSheet invoice={openInvoice} customer={customer} onClose={() => setOpenInvoice(null)} />
      )}
    </>
  );
}

// Add a new car for this customer, or edit an existing one
function VehicleModal({ customerId, car, onClose, onSaved }) {
  const [form, setForm] = useState({
    year_produced: car?.year_produced ?? "",
    make: car?.make ?? "",
    model: car?.model ?? "",
    license_plate: car?.license_plate ?? "",
    vin: car?.vin ?? "",
    odometer: car?.odometer ?? "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (e) => {
    const upper = ["make", "model", "license_plate", "vin"].includes(e.target.name);
    setForm({ ...form, [e.target.name]: upper ? e.target.value.toUpperCase() : e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(
        car ? `/api/admin/vehicles/${car.car_id}` : `/api/admin/customers/${customerId}/vehicles`,
        {
          method: car ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not save the vehicle.");
        return;
      }
      onSaved(data);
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
        <h3>{car ? "Edit Vehicle" : "Add Vehicle"}</h3>
        {error && <p className="admin-error admin-modal-error">{error}</p>}
        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label>Year</label>
            <input name="year_produced" type="number" placeholder="2020" value={form.year_produced} onChange={update} required />
          </div>
          <div className="input-group">
            <label>Make</label>
            <input name="make" placeholder="DODGE" value={form.make} onChange={update} required />
          </div>
          <div className="input-group">
            <label>Model</label>
            <input name="model" placeholder="CHARGER" value={form.model} onChange={update} required />
          </div>
          <div className="input-group">
            <label>License plate</label>
            <input name="license_plate" placeholder="ABC1234" value={form.license_plate} onChange={update} />
          </div>
          <div className="input-group">
            <label>VIN</label>
            <input name="vin" placeholder="17 characters" maxLength={17} value={form.vin} onChange={update} />
          </div>
          <div className="input-group">
            <label>Odometer (miles)</label>
            <input name="odometer" type="number" min="0" placeholder="45000" value={form.odometer} onChange={update} />
          </div>
          <div className="admin-modal-actions">
            <button type="submit" className="action-btn" disabled={saving}>{saving ? "Saving…" : car ? "Save Changes" : "Add Vehicle"}</button>
            <button type="button" className="action-btn admin-cancel" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
