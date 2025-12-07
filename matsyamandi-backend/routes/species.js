// routes/species.js
const express = require('express');
const router = express.Router();
const db = require('../db'); // adjust path if db is elsewhere

// GET all species
router.get('/', (req, res) => {
  db.all('SELECT * FROM Species ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// ADD species (no auth for now – same as harbours)
router.post('/', (req, res) => {
  let { name } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }

  name = name.trim();
  if (!name) {
    return res.status(400).json({ error: 'name cannot be empty' });
  }

  db.run(
    'INSERT INTO Species (name) VALUES (?)',
    [name],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

// DELETE species
router.delete('/:id', (req, res) => {
  db.run('DELETE FROM Species WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

module.exports = router;
