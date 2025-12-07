// routes/harbours.js
const express = require('express');
const router = express.Router();
const db = require('../db'); // adjust path if your db file is elsewhere

// GET all harbours
router.get('/', (req, res) => {
  db.all('SELECT * FROM Harbours ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// ADD harbour  (NO auth for now, keep it simple)
router.post('/', (req, res) => {
  const { name, state, country } = req.body;

  if (!name || !state || !country) {
    return res.status(400).json({ error: 'name, state, country required' });
  }

  db.run(
    'INSERT INTO Harbours (name, state, country) VALUES (?, ?, ?)',
    [name.trim(), state.trim(), country.trim()],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

// DELETE harbour (optional)
router.delete('/:id', (req, res) => {
  db.run('DELETE FROM Harbours WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

module.exports = router;
