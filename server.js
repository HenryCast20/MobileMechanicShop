const path = require('path');
require('dotenv').config({ path: path.join(process.cwd(), '.env') });
const express = require('express');
const authroutes = require('./backend/routes/authroutes');
const vehicleRoutes = require('./backend/routes/vehicleRoutes');
const repairRoutes = require('./backend/routes/repairRoutes');
const cookieParser = require('cookie-parser');
const profileRoutes = require('./backend/routes/profileRoutes');
const weatherRoutes = require('./backend/routes/weatherRoutes');
const verifyToken = require('./backend/middleware/verifyToken'); // NEW: confirm this path
const app = express();

app.disable('x-powered-by'); // NEW: don't advertise Express in response headers

// Middleware to parse incoming JSON data
app.use(express.json());
app.use(cookieParser());

// ==========================================
// API ROUTES
// ==========================================

app.use('/api/auth', authroutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/repairs', repairRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/weather', weatherRoutes);

// NEW: lets the frontend check if the session cookie is still valid
app.get('/api/me', verifyToken, (req, res) => {
  res.json({ customer_id: req.user.customer_id });
});

// ==========================================
// FRONTEND STATIC FILES & CATCH-ALL ROUTE
// ==========================================

app.use(express.static(path.join(__dirname, 'client/dist')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist', 'index.html'));
});

const PORT = process.env.PORT || 3000;

// NEW: '127.0.0.1' = only nginx on this server can reach the app, not the whole internet
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Server running on port ${PORT}`);
});
