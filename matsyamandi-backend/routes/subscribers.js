const express = require('express');
const router = express.Router();
const db = require('../db');

// Subscribe
router.post('/', (req, res) => {
  const { phone, harbour_id } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone required' });

  db.run(
    'INSERT INTO WhatsAppSubscribers (phone, harbour_id) VALUES (?, ?)',
    [phone, harbour_id || null],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json({ id: this.lastID });
    }
  );
});

// List subscribers
router.get('/', (req, res) => {
  db.all('SELECT * FROM WhatsAppSubscribers', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});
// Get all WhatsApp subscribers with harbour name
router.get('/', (req, res) => {
  const sql = `
    SELECT s.id, s.phone, s.harbour_id, h.name AS harbour_name
    FROM WhatsAppSubscribers s
    LEFT JOIN Harbours h ON h.id = s.harbour_id
    ORDER BY s.id DESC
  `;

  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

module.exports = router;
