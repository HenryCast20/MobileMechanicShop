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
      `SELECT car_id, year_produced, make, model, odometer, license_plate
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

module.exports = { getCustomers, getCustomerVehicles, createInvoice };
