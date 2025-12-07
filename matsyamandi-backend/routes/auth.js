// // routes/auth.js
// const express = require('express');
// const jwt = require('jsonwebtoken');

// const router = express.Router();

// const ADMIN_PIN = process.env.ADMIN_PIN;
// const JWT_SECRET = process.env.JWT_SECRET;

// // POST /auth/admin { pin: "4321" } -> { token: "..." }
// router.post('/admin', (req, res) => {
//   const { pin } = req.body;

//   if (!pin) {
//     return res.status(400).json({ error: 'PIN required' });
//   }

//   if (pin !== ADMIN_PIN) {
//     return res.status(401).json({ error: 'Invalid PIN' });
//   }

//   const token = jwt.sign(
//     {
//       role: 'admin',
//     },
//     JWT_SECRET,
//     { expiresIn: '12h' } // admin login valid 12 hours
//   );

//   res.json({ token });
// });

// module.exports = router;
// routes/auth.js
const express = require('express');
const jwt = require('jsonwebtoken');

const router = express.Router();

const APP_USERNAME = process.env.APP_USERNAME;
const APP_PASSWORD = process.env.APP_PASSWORD;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_change_me';

// POST /auth/login  { username, password }
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  if (username !== APP_USERNAME || password !== APP_PASSWORD) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { username, role: 'user' },
    JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.json({ token });
});

module.exports = router;
