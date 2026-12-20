const db = require('../config/db');

// GET /api/admin/customers
// Every customer, with whether they have a login account and how they sign in.
const getCustomers = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        c.customer_id,
        c.first_name,
        c.last_name,
        c.phone_number,
        c.email,
        a.username,
        a.role,
        (a.google_id IS NOT NULL) AS uses_google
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

module.exports = { getCustomers };
