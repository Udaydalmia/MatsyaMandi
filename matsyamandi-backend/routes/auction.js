// routes/auction.js
const express = require('express');
const router = express.Router();
const db = require('../db');

// ---------- helper: queryAll / queryOne / run ----------
function queryAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function queryOne(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row || null);
    });
  });
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this); // this.lastID, this.changes
    });
  });
}

// ---------- 1) Simple number extractor from text ----------
// Example input: "hilsa 820 830 850 final bidder 12"
function extractBidsFromTranscript(transcript) {
  if (!transcript) return { bids: [], highestBid: null };

  const tokens = transcript.toLowerCase().split(/[\s,]+/);
  const bids = [];
  let currentBidder = null;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    // bidder detection: "buyer 5", "bidder 12"
    if (t === 'buyer' || t === 'bidder') {
      const next = tokens[i + 1];
      if (next && /^\d+$/.test(next)) {
        currentBidder = next;
        i++;
        continue;
      }
    }

    // numbers = bids: 820, 830, 850...
    if (/^\d+(\.\d+)?$/.test(t)) {
      const amount = parseFloat(t);
      bids.push({ amount, bidder: currentBidder });
      continue;
    }
  }

  const highestBid = bids.length
    ? bids.reduce((max, b) => (b.amount > max.amount ? b : max), bids[0])
    : null;

  return {
    bids,
    highestBid, // full object {amount, bidder}
  };
}

// ---------- 2) Create / start auction session ----------
// POST /auction/session
// body: { harbourId, speciesId }
router.post('/session', async (req, res) => {
  const { harbourId, speciesId } = req.body || {};

  if (!harbourId || !speciesId) {
    return res
      .status(400)
      .json({ error: 'harbourId and speciesId are required' });
  }

  try {
    const now = new Date().toISOString();
    const result = await run(
      `INSERT INTO AuctionSessions (harbour_id, species_id, started_at)
       VALUES (?, ?, ?)`,
      [harbourId, speciesId, now]
    );

    res.json({ success: true, sessionId: result.lastID });
  } catch (e) {
    console.error('create session error', e);
    res.status(500).json({ error: 'Failed to create auction session' });
  }
});

// ---------- 3) Parse one shouted line & save bids ----------
// POST /auction/parse
// body: { sessionId, text }
router.post('/parse', async (req, res) => {
  const { sessionId, text } = req.body || {};

  if (!sessionId || !text) {
    return res.status(400).json({ error: 'sessionId and text are required' });
  }

  try {
    // check if session is already closed
    const session = await queryOne(
      'SELECT * FROM AuctionSessions WHERE id = ?',
      [sessionId]
    );
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (session.ended_at) {
      return res.status(400).json({ error: 'Session already closed' });
    }

    const { bids, highestBid } = extractBidsFromTranscript(text);
    const now = new Date().toISOString();

    // store each bid
    for (const b of bids) {
      await run(
        `INSERT INTO AuctionBids (session_id, bidder_code, amount, created_at)
         VALUES (?, ?, ?, ?)`,
        [sessionId, b.bidder || null, b.amount, now]
      );
    }

    res.json({
      success: true,
      parsedText: text,
      bids,
      highestBid,
    });
  } catch (e) {
    console.error('parse auction text error', e);
    res.status(500).json({ error: 'Failed to parse auction line' });
  }
});

// ---------- 4) Get current highest bid for a session ----------
// GET /auction/current?sessionId=1
router.get('/current', async (req, res) => {
  const { sessionId } = req.query;

  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required' });
  }

  try {
    // we anchor on AuctionSessions so we still get info even if no bids yet
    const row = await queryOne(
      `SELECT 
          se.id AS session_id,
          se.started_at,
          se.ended_at AS session_ended_at,
          s.name AS species_name,
          h.name AS harbour_name,
          a.id AS bid_id,
          a.amount,
          a.bidder_code,
          a.created_at
       FROM AuctionSessions se
       JOIN Species s ON s.id = se.species_id
       LEFT JOIN Harbours h ON h.id = se.harbour_id
       LEFT JOIN AuctionBids a ON a.session_id = se.id
       WHERE se.id = ?
       ORDER BY a.amount DESC
       LIMIT 1`,
      [sessionId]
    );

    // row can be null if session doesn't exist
    res.json(row || null);
  } catch (e) {
    console.error('get current bid error', e);
    res.status(500).json({ error: 'Failed to load current bid' });
  }
});

// ---------- 5) Close auction (mark SOLD) ----------
// POST /auction/close
// body: { sessionId }
router.post('/close', async (req, res) => {
  const { sessionId } = req.body || {};

  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required' });
  }

  try {
    const session = await queryOne(
      'SELECT * FROM AuctionSessions WHERE id = ?',
      [sessionId]
    );
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (session.ended_at) {
      // already closed; just return current highest
      const current = await queryOne(
        `SELECT 
            a.id AS bid_id,
            a.amount,
            a.bidder_code,
            a.created_at
         FROM AuctionBids a
         WHERE a.session_id = ?
         ORDER BY a.amount DESC
         LIMIT 1`,
        [sessionId]
      );
      return res.json({
        success: true,
        alreadyClosed: true,
        closedAt: session.ended_at,
        highestBid: current || null,
      });
    }

    const now = new Date().toISOString();
    await run('UPDATE AuctionSessions SET ended_at = ? WHERE id = ?', [
      now,
      sessionId,
    ]);

    const highestBid = await queryOne(
      `SELECT 
          a.id AS bid_id,
          a.amount,
          a.bidder_code,
          a.created_at
       FROM AuctionBids a
       WHERE a.session_id = ?
       ORDER BY a.amount DESC
       LIMIT 1`,
      [sessionId]
    );

    res.json({
      success: true,
      closedAt: now,
      highestBid: highestBid || null,
    });
  } catch (e) {
    console.error('close auction error', e);
    res.status(500).json({ error: 'Failed to close auction' });
  }
});
// ---------- 6) Auction history (closed sessions) ----------
// GET /auction/history
router.get('/history', async (req, res) => {
  try {
    const rows = await queryAll(
      `
      SELECT
        se.id AS session_id,
        se.started_at,
        se.ended_at,
        s.name AS species_name,
        h.name AS harbour_name,
        -- highest bid amount
        (
          SELECT MAX(amount)
          FROM AuctionBids ab
          WHERE ab.session_id = se.id
        ) AS final_amount,
        -- bidder for that highest bid
        (
          SELECT bidder_code
          FROM AuctionBids ab
          WHERE ab.session_id = se.id
          ORDER BY amount DESC
          LIMIT 1
        ) AS final_bidder
      FROM AuctionSessions se
      JOIN Species s ON s.id = se.species_id
      LEFT JOIN Harbours h ON h.id = se.harbour_id
      WHERE se.ended_at IS NOT NULL
      ORDER BY se.ended_at DESC
      `
    );

    res.json(rows || []);
  } catch (e) {
    console.error('get auction history error', e);
    res.status(500).json({ error: 'Failed to load auction history' });
  }
});

module.exports = router;
