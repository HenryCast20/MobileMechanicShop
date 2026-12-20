import React, { useState, useEffect } from "react";
import Header from "../components/Header";
import "../app.css";

// Customer view of their vehicles: read-only. Cars are added and edited by the shop.
export default function MyVehicles({ user, setUser, setCurrentView }) {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [historyCar, setHistoryCar] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        const response = await fetch("/api/vehicles", { credentials: "include" });
        if (!response.ok) throw new Error("Failed to fetch vehicles.");
        setVehicles(await response.json());
        setError("");
      } catch (err) {
        setError(err.message || "Error loading vehicles.");
      } finally {
        setLoading(false);
      }
    };
    fetchVehicles();
  }, []);

  const openHistory = async (car) => {
    setHistoryCar(car);
    setHistory([]);
    try {
      const response = await fetch(`/api/repairs/car/${car.car_id}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to load history.");
      setHistory(await response.json());
    } catch (err) {
      setError(err.message);
    }
  };

  const money = (v) => Number(v || 0).toFixed(2);

  const filtered = vehicles.filter((car) => {
    const term = searchTerm.toLowerCase();
    return `${car.year_produced} ${car.make} ${car.model} ${car.license_plate || ""}`
      .toLowerCase().includes(term);
  });

  return (
    <div className="dashboard-page">
      <Header user={user} setUser={setUser} />

      <main className="dashboard-container">
        <div className="vehicles-header-row">
          <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
            <button className="action-btn"
              style={{ width: "auto", padding: "8px 15px", background: "#6c757d" }}
              onClick={() => setCurrentView("dashboard")}>
              ← Back
            </button>
            <div>
              <h2>My Vehicles</h2>
              <p>Your vehicles and service history. Need a change? Contact us and we'll update it.</p>
            </div>
          </div>
        </div>

        <div className="input-group" style={{ marginBottom: "20px" }}>
          <input type="text" placeholder="Search by year, make, model, or plate"
            value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
        </div>

        {error && (
          <p className="error-message" style={{ color: "red", textAlign: "center", marginBottom: "15px" }}>
            {error}
          </p>
        )}

        {loading ? (
          <p style={{ textAlign: "center", padding: "40px" }}>Loading your vehicles...</p>
        ) : filtered.length === 0 ? (
          <div className="dashboard-card" style={{ textAlign: "center", padding: "40px" }}>
            <h3>No vehicles found</h3>
            <p>{vehicles.length === 0
              ? "Your vehicles will show up here after your first service with us."
              : "No vehicles match your search."}</p>
          </div>
        ) : (
          <div className="dashboard-grid">
            {filtered.map((car) => (
              <div className="dashboard-card vehicle-card" key={car.car_id}>
                <div>
                  <h3>🚗 {car.make} {car.model}</h3>
                  <p><strong>Year:</strong> {car.year_produced}</p>
                  <p><strong>License Plate:</strong> {car.license_plate || "Not Provided"}</p>
                  <p><strong>Odometer:</strong> {car.odometer ? `${car.odometer.toLocaleString()} mi` : "Not Provided"}</p>
                  <p><strong>VIN:</strong> {car.vin || "Not Provided"}</p>
                </div>
                <div className="card-btn-row">
                  <button onClick={() => openHistory(car)}>History</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {historyCar && (
          <div className="modal-backdrop" onClick={() => setHistoryCar(null)}>
            <div className="terminal-card" onClick={(e) => e.stopPropagation()}
              style={{ width: "600px", maxWidth: "92%", padding: "30px", maxHeight: "85vh", overflowY: "auto" }}>
              <h3>{historyCar.year_produced} {historyCar.make} {historyCar.model}</h3>
              {history.length === 0 ? (
                <p style={{ padding: "20px 0" }}>No service history for this vehicle yet.</p>
              ) : (
                <div className="history-list">
                  {history.map((r) => (
                    <div className="history-row" key={r.repair_id}>
                      <div>
                        <strong>{r.category || "Service"}</strong>
                        <p>{r.service_date ? new Date(r.service_date).toLocaleDateString() : ""}</p>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <strong>${money(r.total)}</strong>
                        <p>{r.payment_status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button className="action-btn" style={{ marginTop: "20px" }}
                onClick={() => setHistoryCar(null)}>Close</button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
