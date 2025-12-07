// routes/rates.js
const express = require('express');
const dayjs = require('dayjs');
const db = require('../db');

const router = express.Router();

/**
 * HELPER: run SQL with params and return a Promise
 */
function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function runExec(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

/**
 * GET /rates/today?harbourId=1
 * Returns species + today's price + yesterday price + change
 */
router.get('/today', async (req, res) => {
  try {
    const harbourId = req.query.harbourId;
    if (!harbourId) {
      return res.status(400).json({ error: 'harbourId is required' });
    }

    const today = dayjs().format('YYYY-MM-DD');
    const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');

    const sql = `
      SELECT
        r.id,
        r.species_id,
        s.name AS species_name,
        r.price,
        r.date,
        y.price AS yesterday_price,
        (r.price - COALESCE(y.price, r.price)) AS change
      FROM Rates r
      JOIN Species s ON s.id = r.species_id
      LEFT JOIN Rates y
        ON y.harbour_id = r.harbour_id
        AND y.species_id = r.species_id
        AND y.date = ?
      WHERE r.harbour_id = ?
        AND r.date = ?
      ORDER BY s.name ASC
    `;

    const rows = await runQuery(sql, [yesterday, harbourId, today]);
    res.json(rows);
  } catch (err) {
    console.error('GET /rates/today error', err);
    res.status(500).json({ error: 'Failed to fetch today rates' });
  }
});

/**
 * GET /rates/trend?harbourId=1
 * Returns last 7 days avg price per day for that harbour
 */
router.get('/trend', async (req, res) => {
  try {
    const harbourId = req.query.harbourId;
    if (!harbourId) {
      return res.status(400).json({ error: 'harbourId is required' });
    }

    const today = dayjs().format('YYYY-MM-DD');
    const fromDate = dayjs().subtract(6, 'day').format('YYYY-MM-DD'); // last 7 days

    const sql = `
      SELECT
        date,
        AVG(price) AS avg_price
      FROM Rates
      WHERE harbour_id = ?
        AND date BETWEEN ? AND ?
      GROUP BY date
      ORDER BY date ASC
    `;

    const rows = await runQuery(sql, [harbourId, fromDate, today]);
    res.json(rows);
  } catch (err) {
    console.error('GET /rates/trend error', err);
    res.status(500).json({ error: 'Failed to fetch trend data' });
  }
});

/**
 * POST /rates/bulk
 * body: { harbourId, date, rows: [{ speciesId, price }] }
 * Saves all rates for that harbour + date (overwrites existing ones for those species)
 */
router.post('/bulk', async (req, res) => {
  try {
    const { harbourId, date, rows } = req.body;

    if (!harbourId || !date || !Array.isArray(rows)) {
      return res.status(400).json({
        error: 'harbourId, date, and rows[] are required',
      });
    }

    const cleanDate = dayjs(date).format('YYYY-MM-DD');

    // Use a transaction: delete existing rates for those species on that day, then insert
    await runExec('BEGIN TRANSACTION');

    for (const row of rows) {
      const { speciesId, price } = row;
      if (!speciesId || price == null || price === '') continue;

      // delete any existing for that combo
      await runExec(
        `
          DELETE FROM Rates
          WHERE harbour_id = ?
            AND species_id = ?
            AND date = ?
        `,
        [harbourId, speciesId, cleanDate]
      );

      // insert fresh rate
      await runExec(
        `
          INSERT INTO Rates (harbour_id, species_id, price, date)
          VALUES (?, ?, ?, ?)
        `,
        [harbourId, speciesId, Number(price), cleanDate]
      );
    }

    await runExec('COMMIT');

    res.json({ ok: true });
  } catch (err) {
    console.error('POST /rates/bulk error', err);
    await runExec('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Failed to save rates' });
  }
});

module.exports = router;
