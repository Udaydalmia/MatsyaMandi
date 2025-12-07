// routes/auctionBid.js
const express = require('express');
const router = express.Router();

// POST /auction/bid
// body: { sessionId, harbourId, speciesId, bid, text }
router.post('/bid', (req, res) => {
  try {
    const io = req.app.get('io');
    if (!io) {
      return res.status(500).json({ error: 'WebSocket not initialised' });
    }

    const {
      sessionId = null,
      harbourId = null,
      speciesId = null,
      bid,
      text = '',
    } = req.body;

    if (!bid) {
      return res.status(400).json({ error: 'Bid is required' });
    }

    const payload = {
      sessionId,
      harbourId,
      speciesId,
      bid: Number(bid),
      text,
      ts: new Date().toISOString(),
    };

    // broadcast to all connected LED / display clients
    io.emit('auction_bid_update', payload);

    return res.json({ ok: true, payload });
  } catch (err) {
    console.error('auction /bid error', err);
    return res.status(500).json({ error: 'Failed to broadcast bid' });
  }
});

module.exports = router;
