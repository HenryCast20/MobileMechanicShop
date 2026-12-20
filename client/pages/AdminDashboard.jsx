import React from "react";
import Header from "../components/Header";
import "../app.css";

export default function AdminDashboard({ user, setUser }) {
  return (
    <div className="dashboard-page">
      <Header user={user} setUser={setUser} />
      <main className="dashboard-container">
        <section className="dashboard-welcome">
          <h2>Admin Dashboard</h2>
          <p>Signed in as {user?.firstName || user?.username}.</p>
        </section>
      </main>
    </div>
  );
}
