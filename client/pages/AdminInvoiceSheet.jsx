import React from "react";

export const money = (n) => `$${Number(n || 0).toFixed(2)}`;

// "2026-12-20" -> "Dec 20, 2026" without timezone shifting the day
export const formatDate = (s) =>
  s ? new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export const vehicleName = (v) => [v.year_produced, v.make, v.model].filter(Boolean).join(" ") || "Vehicle";

// Same invoice sheet styles as the customer side (.invoice-sheet etc. in app.css),
// so Print works the same way.
export default function InvoiceSheet({ invoice, customer, onClose }) {
  const items = invoice.items || [];

  return (
    <div className="invoice-overlay" onClick={onClose}>
      <div className="invoice-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="invoice-head">
          <div>
            <h2>Enrique Mobile Mechanic</h2>
            <p>Invoice #{invoice.repair_id}</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <h3>{customer.first_name} {customer.last_name}</h3>
            {customer.phone_number && <p>{customer.phone_number}</p>}
            {customer.email && <p>{customer.email}</p>}
          </div>
        </div>

        <div className="invoice-meta">
          <p><strong>Date:</strong> {formatDate(invoice.service_date)}</p>
          <p><strong>Vehicle:</strong> {vehicleName(invoice)}</p>
          <p><strong>Plate:</strong> {invoice.license_plate || "—"}</p>
          <p><strong>Odometer:</strong> {invoice.odometer_cur != null ? `${Number(invoice.odometer_cur).toLocaleString()} mi` : "—"}</p>
          <p><strong>Service:</strong> {invoice.category || "—"}</p>
          <p><strong>Payment:</strong> {invoice.payment_status}{invoice.payment_method ? ` (${invoice.payment_method})` : ""}</p>
        </div>

        <table className="invoice-table">
          <thead>
            <tr>
              <th>Description</th>
              <th>Type</th>
              <th>Qty</th>
              <th>Price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i}>
                <td>{item.description}</td>
                <td>{item.item_type}</td>
                <td>{Number(item.quantity)}</td>
                <td>{money(item.unit_price)}</td>
                <td>{money(Number(item.quantity) * Number(item.unit_price))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="invoice-total">
          <strong>Total: {money(invoice.total)}</strong>
          <p>{invoice.payment_status}{invoice.payment_method ? ` via ${invoice.payment_method}` : ""}</p>
        </div>

        {(invoice.customer_comments || invoice.mechanic_comments) && (
          <div className="invoice-notes">
            {invoice.customer_comments && (
              <>
                <strong>Customer comments</strong>
                <p>{invoice.customer_comments}</p>
              </>
            )}
            {invoice.mechanic_comments && (
              <>
                <strong style={{ marginTop: invoice.customer_comments ? 12 : 0 }}>Mechanic notes</strong>
                <p>{invoice.mechanic_comments}</p>
              </>
            )}
          </div>
        )}

        <div className="invoice-actions">
          <button className="action-btn" onClick={() => window.print()}>Print</button>
          <button className="action-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
