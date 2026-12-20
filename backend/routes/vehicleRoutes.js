const express = require('express');
const router = express.Router();
const { getCars } = require('../controllers/vehicleController');
const verifyToken = require('../middleware/auth');

// Customers can only VIEW their cars. Adding and editing cars is admin-only
// (see adminRoutes.js), so these routes no longer exist for customers.
router.get('/', verifyToken, getCars); // all cars for the logged-in customer

module.exports = router;
