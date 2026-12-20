import React, { useState, useEffect } from "react";

const money = (n) =>
  Number(n || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });

// Local-time YYYY-MM-DD (avoids the UTC day shift you get from toISOString)
const ymd = (d) => d.toLocaleDateString("en-CA");

// Preset ranges. Weeks run Sunday to Saturday.
const rangeFor = (preset) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case "today":
      return { start: ymd(now), end: ymd(now) };
    case "week": {
      const s = new Date(now);
      s.setDate(now.getDate() - now.getDay());
      const e = new Date(s);
      e.setDate(s.getDate() + 6);
      return { start: ymd(s), end: ymd(e) };
    }
    case "month":
      return { start: ymd(new Date(y, m, 1)), end: ymd(new Date(y, m + 1, 0)) };
    case "lastMonth":
      return { start: ymd(new Date(y, m - 1, 1)), end: ymd(new Date(y, m, 0)) };
    case "year":
      return { start: ymd(new Date(y, 0, 1)), end: ymd(new Date(y, 11, 31)) };
    default:
      return null;
  }
};

// The period to compare against, matched day-for-day so a month in progress
// is compared with the same days of the previous month (Dec 1-20 vs Nov 1-20).
const atNoon = (str) => new Date(str + "T12:00:00");
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const clampDay = (y, m, day) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
const shortDate = (str) => atNoon(str).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const compareFor = (preset, range) => {
  const today = new Date();
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  switch (preset) {
    case "today": {
      const yd = addDays(today, -1);
      return { current: { start: ymd(today), end: ymd(today) }, previous: { start: ymd(yd), end: ymd(yd) }, label: "vs yesterday" };
    }
    case "week": {
      const start = addDays(today, -today.getDay());
      return {
        current: { start: ymd(start), end: ymd(today) },
        previous: { start: ymd(addDays(start, -7)), end: ymd(addDays(today, -7)) },
        label: "vs same days last week",
      };
    }
    case "month": {
      const prevStart = new Date(y, m - 1, 1);
      const prevEnd = clampDay(y, m - 1, d);
      return {
        current: { start: ymd(new Date(y, m, 1)), end: ymd(today) },
        previous: { start: ymd(prevStart), end: ymd(prevEnd) },
        label: `vs ${shortDate(ymd(prevStart))}–${prevEnd.getDate()}`,
      };
    }
    case "lastMonth": {
      const start = new Date(y, m - 2, 1), end = new Date(y, m - 1, 0);
      return {
        current: range,
        previous: { start: ymd(start), end: ymd(end) },
        label: `vs ${start.toLocaleDateString("en-US", { month: "long" })}`,
      };
    }
    case "year": {
      const prevEnd = clampDay(y - 1, m, d);
      return {
        current: { start: ymd(new Date(y, 0, 1)), end: ymd(today) },
        previous: { start: ymd(new Date(y - 1, 0, 1)), end: ymd(prevEnd) },
        label: `vs Jan 1–${shortDate(ymd(prevEnd))}, ${y - 1}`,
      };
    }
    default: {
      // Custom: the same number of days immediately before
      const s = atNoon(range.start), e = atNoon(range.end);
      const days = Math.round((e - s) / 86400000) + 1;
      const pe = addDays(s, -1), ps = addDays(s, -days);
      return { current: range, previous: { start: ymd(ps), end: ymd(pe) }, label: `vs previous ${days} ${days === 1 ? "day" : "days"}` };
    }
  }
};

// Pick a sensible chart grouping for the range length
const groupFor = (start, end) => {
  const days = (new Date(end + "T12:00:00") - new Date(start + "T12:00:00")) / 86400000 + 1;
  if (days <= 31) return "day";
  if (days <= 120) return "week";
  return "month";
};

const periodLabel = (period, group) => {
  const d = new Date(period + "T12:00:00");
  if (group === "month") return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  if (group === "week") return `Week of ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const PRESETS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "lastMonth", label: "Last Month" },
  { key: "year", label: "This Year" },
  { key: "custom", label: "Custom" },
];

export default function AdminEarnings() {
  const [preset, setPreset] = useState("month");
  const [range, setRange] = useState(rangeFor("month"));
  const [data, setData] = useState(null);
  const [compare, setCompare] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const choosePreset = (key) => {
    setPreset(key);
    if (key !== "custom") setRange(rangeFor(key));
  };

  useEffect(() => {
    if (!range.start || !range.end) return;
    if (range.start > range.end) {
      setError("Start date must be on or before the end date.");
      setData(null);
      return;
    }

    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const group = groupFor(range.start, range.end);
        const res = await fetch(
          `/api/admin/earnings?start=${range.start}&end=${range.end}&group=${group}`,
          { credentials: "include" }
        );
        const body = await res.json();
        if (!res.ok) throw new Error(body.message || "Could not load earnings.");
        setData(body);

        // Comparison: same-length earlier period, matched day-for-day
        const cmp = compareFor(preset, range);
        const [curRes, prevRes] = await Promise.all([
          fetch(`/api/admin/earnings?start=${cmp.current.start}&end=${cmp.current.end}&group=month`, { credentials: "include" }),
          fetch(`/api/admin/earnings?start=${cmp.previous.start}&end=${cmp.previous.end}&group=month`, { credentials: "include" }),
        ]);
        if (curRes.ok && prevRes.ok) {
          const cur = (await curRes.json()).summary.profit;
          const prev = (await prevRes.json()).summary.profit;
          setCompare({ cur, prev, diff: Math.round((cur - prev) * 100) / 100, label: cmp.label });
        } else {
          setCompare(null);
        }
      } catch (err) {
        console.error(err);
        setError(err.message || "Could not load earnings.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [range.start, range.end, preset]);

  // Sale-item fields are optional (older backend doesn't send them), so default to 0
  const s = data?.summary && {
    product_revenue: 0, product_cost: 0, product_profit: 0, fees: 0,
    ...data.summary,
  };
  const maxRevenue = Math.max(1, ...(data?.periods || []).map((p) => p.revenue));

  return (
    <>
      <div className="admin-panel-head">
        <h3>Earnings</h3>
      </div>

      <div className="earn-range" role="group" aria-label="Date range">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            className={preset === p.key ? "active" : ""}
            aria-pressed={preset === p.key}
            onClick={() => choosePreset(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {preset === "custom" && (
        <div className="earn-custom admin-form-grid">
          <div className="input-group">
            <label htmlFor="earn-start">From</label>
            <input id="earn-start" type="date" value={range.start}
              onChange={(e) => setRange({ ...range, start: e.target.value })} />
          </div>
          <div className="input-group">
            <label htmlFor="earn-end">To</label>
            <input id="earn-end" type="date" value={range.end}
              onChange={(e) => setRange({ ...range, end: e.target.value })} />
          </div>
        </div>
      )}

      {loading && <p className="admin-muted">Loading earnings…</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}

      {!loading && !error && s && (
        <>
          <div className="earn-grid">
            <div className="earn-card earn-card-primary">
              <span className="earn-label">Profit</span>
              <span className="earn-value">{money(s.profit)}</span>
              <span className="earn-sub">Collected minus parts cost</span>
            </div>
            <div className="earn-card">
              <span className="earn-label">Collected</span>
              <span className="earn-value">{money(s.revenue)}</span>
              <span className="earn-sub">{s.jobs} {s.jobs === 1 ? "job" : "jobs"}{s.jobs ? ` · avg ${money(s.revenue / s.jobs)}` : ""}</span>
            </div>
            <div className="earn-card">
              <span className="earn-label">Labor</span>
              <span className="earn-value">{money(s.labor)}</span>
              <span className="earn-sub">{s.revenue ? `${Math.round((s.labor / s.revenue) * 100)}% of collected` : "—"}</span>
            </div>
            <div className="earn-card">
              <span className="earn-label">Parts profit</span>
              <span className="earn-value">{money(s.parts_profit + s.product_profit)}</span>
              <span className="earn-sub">Sold {money(s.parts_revenue + s.product_revenue)} · cost {money(s.parts_cost + s.product_cost)}</span>
            </div>
            <div className="earn-card">
              <span className="earn-label">Spent on parts</span>
              <span className="earn-value">{money(s.parts_cost + s.product_cost)}</span>
              <span className="earn-sub">{(s.parts_cost + s.product_cost) ? `${Math.round(((s.parts_profit + s.product_profit) / (s.parts_cost + s.product_cost)) * 100)}% markup` : "—"}</span>
            </div>
            <div className="earn-card">
              <span className="earn-label">Profit change</span>
              {compare ? (
                <>
                  <span className={`earn-value ${compare.diff > 0 ? "earn-up" : compare.diff < 0 ? "earn-down" : ""}`}>
                    {compare.diff > 0 ? "▲ +" : compare.diff < 0 ? "▼ −" : ""}{money(Math.abs(compare.diff))}
                  </span>
                  <span className="earn-sub">
                    {compare.prev > 0
                      ? `${compare.diff >= 0 ? "+" : "−"}${Math.abs(Math.round((compare.diff / compare.prev) * 100))}% `
                      : compare.cur > 0 ? "New earnings " : ""}
                    {compare.label} ({money(compare.prev)})
                  </span>
                </>
              ) : (
                <span className="earn-sub">No comparison available</span>
              )}
            </div>
          </div>

          {s.fees > 0 && (
            <p className="earn-note earn-note-info">
              Collected and Profit include {money(s.fees)} in shop fees.
            </p>
          )}
          {s.parts_missing_cost > 0 && (
            <p className="earn-note">
              Note: {s.parts_missing_cost} {s.parts_missing_cost === 1 ? "item" : "items"} on older invoices
              {s.parts_missing_cost === 1 ? " has" : " have"} no recorded cost and {s.parts_missing_cost === 1 ? "is" : "are"} excluded from parts cost.
            </p>
          )}
          {data.pending.jobs > 0 && (
            <p className="earn-note earn-note-info">
              Not counted yet: {data.pending.jobs} pending {data.pending.jobs === 1 ? "invoice" : "invoices"} worth {money(data.pending.amount)}.
            </p>
          )}

          {data.periods.length === 0 ? (
            <p className="admin-muted">No paid invoices in this range.</p>
          ) : (
            <>
              {/* Visual chart. The table below has the same numbers for screen readers. */}
              <div className="earn-chart" aria-hidden="true">
                <div className="earn-legend">
                  <span><i className="earn-swatch earn-swatch-revenue"></i>Collected</span>
                  <span><i className="earn-swatch earn-swatch-profit"></i>Profit</span>
                </div>
                <div className="earn-bars">
                  {data.periods.map((p) => (
                    <div className="earn-bar-col" key={p.period} title={`${periodLabel(p.period, data.group)}: ${money(p.revenue)} collected, ${money(p.profit)} profit`}>
                      <div className="earn-bar" style={{ height: `${(p.revenue / maxRevenue) * 100}%` }}>
                        <div className="earn-bar-profit" style={{ height: `${p.revenue ? (p.profit / p.revenue) * 100 : 0}%` }} />
                      </div>
                      <span className="earn-bar-label">{periodLabel(p.period, data.group)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Earnings by {data.group}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{data.group === "day" ? "Day" : data.group === "week" ? "Week" : "Month"}</th>
                      <th scope="col" className="admin-right">Jobs</th>
                      <th scope="col" className="admin-right">Collected</th>
                      <th scope="col" className="admin-right">Labor</th>
                      <th scope="col" className="admin-right">Parts cost</th>
                      <th scope="col" className="admin-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.periods.map((p) => (
                      <tr key={p.period}>
                        <th scope="row" className="earn-row-head">{periodLabel(p.period, data.group)}</th>
                        <td className="admin-right">{p.jobs}</td>
                        <td className="admin-right">{money(p.revenue)}</td>
                        <td className="admin-right">{money(p.labor)}</td>
                        <td className="admin-right">{money(p.parts_cost)}</td>
                        <td className="admin-right earn-profit-cell">{money(p.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
