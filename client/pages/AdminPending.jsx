import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import InvoiceSheet, { money, formatDate, vehicleName } from "./AdminInvoiceSheet";
import { CloseIcon } from "../components/Icons";

const METHODS = ["Cash", "Zelle", "Square", "Other"];

// Red "Pending invoices" button with a count. Opens a popup listing every
// unpaid invoice, where each one can be marked Paid (with a method) or left pending.
export default function AdminPending() {
  const [invoices, setInvoices] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/invoices/pending", { credentials: "include" });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setInvoices(await res.json());
    } catch (err) {
      console.error(err);
      setError("Could not load pending invoices.");
    } finally {
      setLoading(false);
    }
  };

  // Keep the count current without clicking the button:
  // - right away when an invoice is created or its payment changes anywhere on the page
  // - when the admin comes back to this browser tab
  // - every 60 seconds as a fallback
  useEffect(() => {
    load();
    const refresh = () => load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    window.addEventListener("invoices:changed", refresh);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("invoices:changed", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, []);

  const count = invoices.length;

  return (
    <>
      <button
        type="button"
        className="pending-btn"
        onClick={() => { setOpen(true); load(); }}
        aria-haspopup="dialog"
      >
        Pending Invoices
        <span className="pending-count" aria-label={`${count} pending`}>{loading ? "…" : count}</span>
      </button>

      {open && (
        <PendingDialog
          invoices={invoices}
          setInvoices={setInvoices}
          loading={loading}
          error={error}
          onClose={() => { setOpen(false); load(); }}
        />
      )}
    </>
  );
}

function PendingDialog({ invoices, setInvoices, loading, error, onClose }) {
  const [viewing, setViewing] = useState(null);
  const closeRef = useRef(null);

  // Escape closes the popup; focus starts on the close button (keyboard users)
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape" && !viewing) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, viewing]);

  const handleSaved = (updated) => {
    if (updated.payment_status === "Paid") {
      setInvoices((list) => list.filter((inv) => inv.repair_id !== updated.repair_id));
    } else {
      setInvoices((list) => list.map((inv) => (inv.repair_id === updated.repair_id ? { ...inv, ...updated } : inv)));
    }
  };

  // Rendered straight into <body> so the page heading's styles don't leak in
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="terminal-card admin-modal pending-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pending-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pending-modal-head">
          <h3 id="pending-title">Pending Invoices ({invoices.length})</h3>
          <button ref={closeRef} type="button" className="pending-close" onClick={onClose} aria-label="Close">
            <CloseIcon size={20} />
          </button>
        </div>

        {loading && invoices.length === 0 && <p className="admin-muted">Loading…</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        {!loading && !error && invoices.length === 0 && (
          <p className="admin-muted">Nothing pending. Every invoice is paid.</p>
        )}

        <div className="pending-list">
          {invoices.map((inv) => (
            <PendingRow key={inv.repair_id} invoice={inv} onSaved={handleSaved} onView={() => setViewing(inv)} />
          ))}
        </div>
      </div>

      {viewing && (
        <div onClick={(e) => e.stopPropagation()}>
          <InvoiceSheet invoice={viewing} customer={viewing} onClose={() => setViewing(null)} />
        </div>
      )}
    </div>,
    document.body
  );
}

function PendingRow({ invoice, onSaved, onView }) {
  const [status, setStatus] = useState("Pending");
  const [method, setMethod] = useState(invoice.payment_method || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const id = invoice.repair_id;

  const save = async () => {
    if (status === "Paid" && !method) {
      setMessage({ type: "error", text: "Choose how it was paid." });
      return;
    }
    setSaving(true);
    setMessage({ type: "", text: "" });
    try {
      const res = await fetch(`/api/admin/invoices/${id}/payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ payment_status: status, payment_method: method || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Could not save." });
        return;
      }
      if (data.payment_status !== "Paid") setMessage({ type: "success", text: "Saved. Still pending." });
      onSaved(data);
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: "Could not reach the server." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pending-row">
      <div className="pending-info">
        <strong>#{id} · {invoice.first_name} {invoice.last_name}</strong>
        <span>{vehicleName(invoice)}{invoice.license_plate ? ` · ${invoice.license_plate}` : ""}</span>
        <span>{formatDate(invoice.service_date)}{invoice.phone_number ? ` · ${invoice.phone_number}` : ""}</span>
      </div>

      <div className="pending-amount">{money(invoice.total)}</div>

      <div className="pending-controls">
        <label className="sr-only" htmlFor={`status-${id}`}>Status for invoice {id}</label>
        <select id={`status-${id}`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="Pending">Still pending</option>
          <option value="Paid">Paid</option>
        </select>

        <label className="sr-only" htmlFor={`method-${id}`}>Payment method for invoice {id}</label>
        <select
          id={`method-${id}`}
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          aria-invalid={message.type === "error" && !method}
        >
          <option value="">Payment method</option>
          {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>

        <button type="button" className="admin-row-btn" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" className="admin-back pending-view" onClick={onView}>View</button>
      </div>

      {message.text && (
        <p className={message.type === "error" ? "admin-error pending-msg" : "admin-success pending-msg"} role="status">
          {message.text}
        </p>
      )}
    </div>
  );
}
