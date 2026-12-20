const db = require('../config/db');

const ITEM_TYPES = ['Part', 'Labor', 'Fee'];
const PAYMENT_STATUSES = ['Unpaid', 'Pending', 'Paid'];
const PAYMENT_METHODS = ['Cash', 'Zelle', 'Square', 'Other'];

// GET /api/admin/customers
// Every customer, plus their role so the admin can be marked in the table.
const getCustomers = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        c.customer_id,
        c.first_name,
        c.last_name,
        c.phone_number,
        c.email,
        a.role
      FROM customers c
      LEFT JOIN accounts a ON a.customer_id = c.customer_id
      ORDER BY c.last_name, c.first_name`
    );

    res.set('Cache-Control', 'no-store');
    return res.json(rows);
  } catch (err) {
    console.error('getCustomers error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// GET /api/admin/customers/:id/vehicles
// Vehicles for one customer, for the invoice form's vehicle dropdown.
const getCustomerVehicles = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT car_id, year_produced, make, model, odometer, license_plate, vin
      FROM vehicles
      WHERE customer_id = ?
      ORDER BY year_produced DESC`,
      [req.params.id]
    );

    res.set('Cache-Control', 'no-store');
    return res.json(rows);
  } catch (err) {
    console.error('getCustomerVehicles error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// GET /api/admin/customers/:id/invoices
// Every invoice for one customer, newest first, each with its line items.
const getCustomerInvoices = async (req, res) => {
  try {
    const [invoices] = await db.query(
      `SELECT
        r.repair_id,
        DATE_FORMAT(r.service_date, '%Y-%m-%d') AS service_date,
        r.odometer_cur,
        r.category,
        r.customer_comments,
        r.mechanic_comments,
        r.total,
        r.payment_status,
        r.payment_method,
        v.year_produced,
        v.make,
        v.model,
        v.license_plate
      FROM repairs r
      JOIN vehicles v ON v.car_id = r.car_id
      WHERE r.customer_id = ?
      ORDER BY r.service_date DESC, r.repair_id DESC`,
      [req.params.id]
    );

    // Get all line items in ONE query instead of one query per invoice
    if (invoices.length > 0) {
      const ids = invoices.map((inv) => inv.repair_id);
      const [items] = await db.query(
        `SELECT repair_id, description, item_type, quantity, unit_price, unit_cost
        FROM repair_items
        WHERE repair_id IN (?)
        ORDER BY item_id`,
        [ids]
      );

      for (const inv of invoices) {
        inv.items = items.filter((item) => item.repair_id === inv.repair_id);
      }
    }

    res.set('Cache-Control', 'no-store');
    return res.json(invoices);
  } catch (err) {
    console.error('getCustomerInvoices error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// GET /api/admin/invoices?q=search
// Every invoice in the business, whether or not the customer has an account.
// Searches name, phone, email, car, plate, VIN, category, and invoice number.
const searchInvoices = async (req, res) => {
  const q = String(req.query.q || '').trim();
  const like = `%${q}%`;
  // Phone numbers are stored in different formats, so also compare digits only
  const digits = q.replace(/\D/g, '');
  const digitsLike = digits.length >= 3 ? `%${digits}%` : null;

  try {
    const [invoices] = await db.query(
      `SELECT
        r.repair_id,
        DATE_FORMAT(r.service_date, '%Y-%m-%d') AS service_date,
        r.odometer_cur,
        r.category,
        r.customer_comments,
        r.mechanic_comments,
        r.total,
        r.payment_status,
        r.payment_method,
        c.customer_id,
        c.first_name,
        c.last_name,
        c.phone_number,
        c.email,
        (a.customer_id IS NOT NULL) AS has_account,
        v.year_produced,
        v.make,
        v.model,
        v.license_plate,
        v.vin
      FROM repairs r
      JOIN customers c ON c.customer_id = r.customer_id
      JOIN vehicles v ON v.car_id = r.car_id
      LEFT JOIN accounts a ON a.customer_id = c.customer_id
      WHERE ? = ''
        OR CONCAT_WS(' ', r.repair_id, c.first_name, c.last_name, c.email, c.phone_number,
                     v.year_produced, v.make, v.model, v.license_plate, v.vin, r.category) LIKE ?
        OR (? IS NOT NULL AND REPLACE(REPLACE(REPLACE(REPLACE(c.phone_number, '-', ''), ' ', ''), '(', ''), ')', '') LIKE ?)
      ORDER BY r.service_date DESC, r.repair_id DESC
      LIMIT 200`,
      [q, like, digitsLike, digitsLike]
    );

    if (invoices.length > 0) {
      const ids = invoices.map((inv) => inv.repair_id);
      const [items] = await db.query(
        `SELECT repair_id, description, item_type, quantity, unit_price
        FROM repair_items
        WHERE repair_id IN (?)
        ORDER BY item_id`,
        [ids]
      );
      for (const inv of invoices) {
        inv.items = items.filter((item) => item.repair_id === inv.repair_id);
      }
    }

    res.set('Cache-Control', 'no-store');
    return res.json(invoices);
  } catch (err) {
    console.error('searchInvoices error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// POST /api/admin/invoices
// Creates one repair (the invoice) plus its line items in a single transaction.
// The total is calculated HERE from the items, never taken from the browser.
const createInvoice = async (req, res) => {
  const {
    customer_id,
    car_id,
    service_date,
    odometer_cur,
    category,
    customer_comments,
    mechanic_comments,
    payment_status,
    payment_method,
    items,
  } = req.body;

  // ---- Validate ----
  if (!customer_id || !car_id || !service_date) {
    return res.status(400).json({ message: 'Customer, vehicle, and service date are required.' });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Add at least one line item.' });
  }

  const status = payment_status || 'Unpaid';
  if (!PAYMENT_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid payment status.' });
  }

  const method = payment_method || null;
  if (method !== null && !PAYMENT_METHODS.includes(method)) {
    return res.status(400).json({ message: 'Invalid payment method.' });
  }

  const cleanItems = [];
  for (const item of items) {
    const description = String(item.description || '').trim();
    const itemType = item.item_type || 'Part';
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price);
    const unitCost =
      item.unit_cost === '' || item.unit_cost === null || item.unit_cost === undefined
        ? null
        : Number(item.unit_cost);

    if (!description) {
      return res.status(400).json({ message: 'Every line item needs a description.' });
    }
    if (!ITEM_TYPES.includes(itemType)) {
      return res.status(400).json({ message: 'Invalid item type.' });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ message: `Quantity must be more than 0 for "${description}".` });
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ message: `Price can't be negative for "${description}".` });
    }
    if (itemType === 'Part' && unitCost === null) {
      return res.status(400).json({ message: `Enter what "${description}" cost you.` });
    }
    if (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) {
      return res.status(400).json({ message: `Cost can't be negative for "${description}".` });
    }

    cleanItems.push({ description, itemType, quantity, unitPrice, unitCost });
  }

  // Add up in cents so 0.1 + 0.2 problems can't creep in
  const totalCents = cleanItems.reduce(
    (sum, i) => sum + Math.round(i.quantity * i.unitPrice * 100),
    0
  );
  const total = totalCents / 100;

  const odometer = odometer_cur === '' || odometer_cur === undefined ? null : Number(odometer_cur);

  // ---- Save ----
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // Make sure the vehicle really belongs to this customer
    const [vehicles] = await connection.query(
      'SELECT car_id, odometer FROM vehicles WHERE car_id = ? AND customer_id = ?',
      [car_id, customer_id]
    );

    if (vehicles.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'That vehicle does not belong to this customer.' });
    }

    const [repairResult] = await connection.query(
      `INSERT INTO repairs
      (car_id, customer_id, service_date, odometer_cur, category,
       customer_comments, mechanic_comments, total, payment_status, payment_method)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        car_id,
        customer_id,
        service_date,
        odometer,
        category || null,
        customer_comments || null,
        mechanic_comments || null,
        total,
        status,
        method,
      ]
    );

    const repairId = repairResult.insertId;

    for (const i of cleanItems) {
      await connection.query(
        `INSERT INTO repair_items
        (repair_id, description, item_type, quantity, unit_price, unit_cost)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [repairId, i.description, i.itemType, i.quantity, i.unitPrice, i.unitCost]
      );
    }

    // Keep the vehicle's odometer current if this reading is higher
    if (odometer !== null && (vehicles[0].odometer === null || odometer > vehicles[0].odometer)) {
      await connection.query(
        'UPDATE vehicles SET odometer = ? WHERE car_id = ?',
        [odometer, car_id]
      );
    }

    await connection.commit();

    return res.status(201).json({ message: 'Invoice created.', repair_id: repairId, total });
  } catch (err) {
    await connection.rollback();
    console.error('createInvoice error:', err);
    return res.status(500).json({ message: 'Server error while creating the invoice.' });
  } finally {
    connection.release();
  }
};

// ---------- Customers & vehicles (admin is the only one who creates these) ----------

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/; // 17 chars, no I, O, or Q

const clean = (v) => {
  const s = String(v ?? '').trim();
  return s === '' ? null : s;
};

// Turns MySQL "duplicate entry" errors into a readable message
const duplicateMessage = (err) => {
  const msg = err.sqlMessage || '';
  if (msg.includes('vin')) return 'A vehicle with that VIN is already on file.';
  if (msg.includes('email')) return 'A customer with that email is already on file.';
  return 'That record already exists.';
};

const readVehicle = (body) => {
  const vehicle = {
    year: clean(body.year_produced),
    make: clean(body.make)?.toUpperCase() ?? null,
    model: clean(body.model)?.toUpperCase() ?? null,
    plate: clean(body.license_plate)?.toUpperCase() ?? null,
    vin: clean(body.vin)?.toUpperCase() ?? null,
    odometer: clean(body.odometer),
  };

  const maxYear = new Date().getFullYear() + 1;
  if (!vehicle.make || !vehicle.model || !vehicle.year) {
    return { error: 'Year, make, and model are required.' };
  }
  if (!/^\d{4}$/.test(vehicle.year) || Number(vehicle.year) < 1900 || Number(vehicle.year) > maxYear) {
    return { error: `Year must be between 1900 and ${maxYear}.` };
  }
  if (vehicle.vin && !VIN_PATTERN.test(vehicle.vin)) {
    return { error: 'VIN must be 17 letters/numbers (no I, O, or Q).' };
  }
  if (vehicle.odometer !== null && (!/^\d+$/.test(vehicle.odometer))) {
    return { error: 'Odometer must be a whole number.' };
  }

  vehicle.year = Number(vehicle.year);
  vehicle.odometer = vehicle.odometer === null ? null : Number(vehicle.odometer);
  return { vehicle };
};

// POST /api/admin/customers
// Creates a customer record with NO login account (a walk-in).
const createCustomer = async (req, res) => {
  const first = clean(req.body.first_name);
  const last = clean(req.body.last_name);
  const phone = clean(req.body.phone_number);
  const email = clean(req.body.email)?.toLowerCase() ?? null;

  if (!first || !last) {
    return res.status(400).json({ message: 'First and last name are required.' });
  }
  if (!phone && !email) {
    return res.status(400).json({ message: 'Add a phone number or email so you can reach them.' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'That email address does not look right.' });
  }

  try {
    const [result] = await db.query(
      `INSERT INTO customers (first_name, last_name, phone_number, email)
      VALUES (?, ?, ?, ?)`,
      [first, last, phone, email]
    );

    return res.status(201).json({
      customer_id: result.insertId,
      first_name: first,
      last_name: last,
      phone_number: phone,
      email,
      role: null,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: duplicateMessage(err) });
    }
    console.error('createCustomer error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// POST /api/admin/customers/:id/vehicles
const addVehicle = async (req, res) => {
  const { vehicle, error } = readVehicle(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const [customers] = await db.query(
      'SELECT customer_id FROM customers WHERE customer_id = ?',
      [req.params.id]
    );
    if (customers.length === 0) {
      return res.status(404).json({ message: 'Customer not found.' });
    }

    const [result] = await db.query(
      `INSERT INTO vehicles (customer_id, year_produced, make, model, odometer, license_plate, vin)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.params.id, vehicle.year, vehicle.make, vehicle.model, vehicle.odometer, vehicle.plate, vehicle.vin]
    );

    return res.status(201).json({
      car_id: result.insertId,
      year_produced: vehicle.year,
      make: vehicle.make,
      model: vehicle.model,
      odometer: vehicle.odometer,
      license_plate: vehicle.plate,
      vin: vehicle.vin,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: duplicateMessage(err) });
    }
    console.error('addVehicle error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// PUT /api/admin/vehicles/:id
const updateVehicle = async (req, res) => {
  const { vehicle, error } = readVehicle(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const [result] = await db.query(
      `UPDATE vehicles
      SET year_produced = ?, make = ?, model = ?, odometer = ?, license_plate = ?, vin = ?
      WHERE car_id = ?`,
      [vehicle.year, vehicle.make, vehicle.model, vehicle.odometer, vehicle.plate, vehicle.vin, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Vehicle not found.' });
    }

    return res.json({
      car_id: Number(req.params.id),
      year_produced: vehicle.year,
      make: vehicle.make,
      model: vehicle.model,
      odometer: vehicle.odometer,
      license_plate: vehicle.plate,
      vin: vehicle.vin,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: duplicateMessage(err) });
    }
    console.error('updateVehicle error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// ---------- Earnings / analytics ----------

// Each grouping maps to a fixed SQL expression (never user text in SQL).
// Weeks run Sunday to Saturday.
const PERIOD_SQL = {
  day: "DATE_FORMAT(r.service_date, '%Y-%m-%d')",
  week: "DATE_FORMAT(DATE_SUB(r.service_date, INTERVAL (DAYOFWEEK(r.service_date) - 1) DAY), '%Y-%m-%d')",
  month: "DATE_FORMAT(r.service_date, '%Y-%m-01')",
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const cents = (v) => Math.round(Number(v || 0) * 100) / 100;

// The same money columns for the summary and for each period
const MONEY_COLUMNS = `
  COUNT(DISTINCT r.repair_id) AS jobs,
  COALESCE(SUM(i.quantity * i.unit_price), 0) AS revenue,
  COALESCE(SUM(CASE WHEN i.item_type = 'Part'  THEN i.quantity * i.unit_price ELSE 0 END), 0) AS parts_revenue,
  COALESCE(SUM(CASE WHEN i.item_type = 'Part'  THEN i.quantity * COALESCE(i.unit_cost, 0) ELSE 0 END), 0) AS parts_cost,
  COALESCE(SUM(CASE WHEN i.item_type = 'Labor' THEN i.quantity * i.unit_price ELSE 0 END), 0) AS labor,
  COALESCE(SUM(CASE WHEN i.item_type = 'Fee'   THEN i.quantity * i.unit_price ELSE 0 END), 0) AS fees,
  COALESCE(SUM(i.quantity * COALESCE(i.unit_cost, 0)), 0) AS total_cost,
  COALESCE(SUM(CASE WHEN i.item_type = 'Part' AND i.unit_cost IS NULL THEN 1 ELSE 0 END), 0) AS parts_missing_cost
`;

const shapeMoney = (row) => {
  const revenue = cents(row.revenue);
  const totalCost = cents(row.total_cost);
  const partsRevenue = cents(row.parts_revenue);
  const partsCost = cents(row.parts_cost);
  return {
    jobs: Number(row.jobs || 0),
    revenue,
    parts_revenue: partsRevenue,
    parts_cost: partsCost,
    parts_profit: cents(partsRevenue - partsCost),
    labor: cents(row.labor),
    fees: cents(row.fees),
    total_cost: totalCost,
    profit: cents(revenue - totalCost),
    parts_missing_cost: Number(row.parts_missing_cost || 0),
  };
};

// GET /api/admin/earnings?start=YYYY-MM-DD&end=YYYY-MM-DD&group=day|week|month
// Counts PAID invoices only (money actually collected). Pending is reported separately.
const getEarnings = async (req, res) => {
  const { start, end } = req.query;
  const group = PERIOD_SQL[req.query.group] ? req.query.group : 'day';

  if (!DATE_ONLY.test(start || '') || !DATE_ONLY.test(end || '')) {
    return res.status(400).json({ message: 'Start and end dates are required (YYYY-MM-DD).' });
  }
  if (start > end) {
    return res.status(400).json({ message: 'Start date must be on or before the end date.' });
  }

  try {
    const [[summaryRow]] = await db.query(
      `SELECT ${MONEY_COLUMNS}
      FROM repairs r
      JOIN repair_items i ON i.repair_id = r.repair_id
      WHERE r.payment_status = 'Paid'
        AND r.service_date BETWEEN ? AND ?`,
      [start, end]
    );

    const [periodRows] = await db.query(
      `SELECT ${PERIOD_SQL[group]} AS period, ${MONEY_COLUMNS}
      FROM repairs r
      JOIN repair_items i ON i.repair_id = r.repair_id
      WHERE r.payment_status = 'Paid'
        AND r.service_date BETWEEN ? AND ?
      GROUP BY period
      ORDER BY period`,
      [start, end]
    );

    const [[pendingRow]] = await db.query(
      `SELECT COUNT(*) AS jobs, COALESCE(SUM(total), 0) AS amount
      FROM repairs
      WHERE payment_status = 'Pending'
        AND service_date BETWEEN ? AND ?`,
      [start, end]
    );

    res.set('Cache-Control', 'no-store');
    return res.json({
      start,
      end,
      group,
      summary: shapeMoney(summaryRow || {}),
      periods: periodRows.map((row) => ({ period: row.period, ...shapeMoney(row) })),
      pending: { jobs: Number(pendingRow?.jobs || 0), amount: cents(pendingRow?.amount) },
    });
  } catch (err) {
    console.error('getEarnings error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// ---------- Pending invoices ----------

// GET /api/admin/invoices/pending
// Every invoice that isn't paid yet (Pending, or Unpaid from older invoices), oldest first.
const getPendingInvoices = async (req, res) => {
  try {
    const [invoices] = await db.query(
      `SELECT
        r.repair_id,
        DATE_FORMAT(r.service_date, '%Y-%m-%d') AS service_date,
        r.odometer_cur,
        r.category,
        r.customer_comments,
        r.mechanic_comments,
        r.total,
        r.payment_status,
        r.payment_method,
        c.customer_id,
        c.first_name,
        c.last_name,
        c.phone_number,
        c.email,
        v.year_produced,
        v.make,
        v.model,
        v.license_plate
      FROM repairs r
      JOIN customers c ON c.customer_id = r.customer_id
      JOIN vehicles v ON v.car_id = r.car_id
      WHERE r.payment_status IN ('Pending', 'Unpaid')
      ORDER BY r.service_date ASC, r.repair_id ASC`
    );

    if (invoices.length > 0) {
      const [items] = await db.query(
        `SELECT repair_id, description, item_type, quantity, unit_price
        FROM repair_items
        WHERE repair_id IN (?)
        ORDER BY item_id`,
        [invoices.map((inv) => inv.repair_id)]
      );
      for (const inv of invoices) {
        inv.items = items.filter((item) => item.repair_id === inv.repair_id);
      }
    }

    res.set('Cache-Control', 'no-store');
    return res.json(invoices);
  } catch (err) {
    console.error('getPendingInvoices error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// PATCH /api/admin/invoices/:id/payment   body: { payment_status, payment_method }
// Marking Paid requires a payment method.
const updateInvoicePayment = async (req, res) => {
  const status = req.body.payment_status;
  const method = req.body.payment_method || null;

  if (!PAYMENT_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid payment status.' });
  }
  if (method !== null && !PAYMENT_METHODS.includes(method)) {
    return res.status(400).json({ message: 'Invalid payment method.' });
  }
  if (status === 'Paid' && !method) {
    return res.status(400).json({ message: 'Choose how it was paid before marking it Paid.' });
  }

  try {
    const [result] = await db.query(
      'UPDATE repairs SET payment_status = ?, payment_method = ? WHERE repair_id = ?',
      [status, method, req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Invoice not found.' });
    }
    return res.json({ repair_id: Number(req.params.id), payment_status: status, payment_method: method });
  } catch (err) {
    console.error('updateInvoicePayment error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = {
  getCustomers,
  getCustomerVehicles,
  getCustomerInvoices,
  searchInvoices,
  createInvoice,
  createCustomer,
  addVehicle,
  updateVehicle,
  getEarnings,
  getPendingInvoices,
  updateInvoicePayment,
};
