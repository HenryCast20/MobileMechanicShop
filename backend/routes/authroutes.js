const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/auth');
const { register, loginUser, googleLogin, logout, getMe } = require('../controllers/authcontroller');

router.post('/register', register);
router.post('/login', loginUser);
router.post('/google', googleLogin);
router.post('/logout', logout);
router.get('/me', verifyToken, getMe);

module.exports = router;
