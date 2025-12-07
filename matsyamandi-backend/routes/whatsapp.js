// routes/whatsapp.js
const express = require('express');
const axios = require('axios');
const router = express.Router();
const db = require('../db');

const WHATSAPP_TOKEN = process.env.WHATSAPP_API_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
  console.warn('⚠ WhatsApp config missing. Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env');
}

const WA_API_URL = `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;

// ---------- Helper: send a single text message ----------
async function sendWhatsAppText(to, body) {
  const payload = {
    messaging_product: 'whatsapp',
    to: to.replace('+', ''), // just in case user stores +91...
    type: 'text',
    text: { body },
  };

  try {
    const res = await axios.post(WA_API_URL, payload, {
      headers: {
        Authorization: `Bearer ${WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
    });
    console.log('✅ WhatsApp sent to', to, res.data);
  } catch (err) {
    console.error('❌ WhatsApp send failed for', to, err.response?.data || err.message);
    throw err;
  }
}

// ---------- 1) Simple test endpoint ----------
// POST /whatsapp/test  { "phone": "91XXXXXXXXXX", "message": "Hello" }
router.post('/test', async (req, res) => {
  const { phone, message } = req.body || {};

  if (!phone || !message) {
    return res.status(400).json({ error: 'phone and message are required' });
  }

  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    return res.status(500).json({ error: 'WhatsApp config missing on server' });
  }

  try {
    await sendWhatsAppText(phone, message);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to send WhatsApp' });
  }
});

// ---------- helpers for broadcast ----------
function queryAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Build message text for one harbour: today vs yesterday + movers
async function buildHarbourMessage(harbourId) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const todayStr = today.toISOString().slice(0, 10);
  const yStr = yesterday.toISOString().slice(0, 10);

  const [harbour] = await queryAll(
    'SELECT * FROM Harbours WHERE id = ?',
    [harbourId]
  );

  const todayRows = await queryAll(
    `SELECT r.species_id, s.name AS species_name, r.price
     FROM Rates r
     JOIN Species s ON s.id = r.species_id
     WHERE r.harbour_id = ? AND r.date = ?`,
    [harbourId, todayStr]
  );

  const yesterdayRows = await queryAll(
    `SELECT r.species_id, s.name AS species_name, r.price
     FROM Rates r
     JOIN Species s ON s.id = r.species_id
     WHERE r.harbour_id = ? AND r.date = ?`,
    [harbourId, yStr]
  );

  const yesterdayMap = {};
  yesterdayRows.forEach((row) => {
    yesterdayMap[row.species_id] = row.price;
  });

  const lines = [];
  lines.push(`MatsyaMandi – ${harbour?.name || 'Harbour'} (${todayStr})`);
  lines.push('');
  lines.push("Today's prices (vs yesterday):");

  const movers = [];

  todayRows.forEach((row) => {
    const yPrice = yesterdayMap[row.species_id];
    let diffStr = ' (no data yesterday)';
    let diff = null;

    if (typeof yPrice === 'number') {
      diff = row.price - yPrice;
      if (diff > 0) diffStr = ` (↑ ₹${diff.toFixed(1)})`;
      else if (diff < 0) diffStr = ` (↓ ₹${Math.abs(diff).toFixed(1)})`;
      else diffStr = ' (no change)';
    }

    lines.push(`• ${row.species_name}: ₹${row.price.toFixed(1)}${diffStr}`);

    if (diff !== null && diff !== 0) {
      movers.push({ species_name: row.species_name, diff });
    }
  });

  if (todayRows.length === 0) {
    lines.push('No rates entered yet for today.');
  }

  if (movers.length > 0) {
    const rising = movers
      .filter((m) => m.diff > 0)
      .sort((a, b) => b.diff - a.diff)
      .slice(0, 3);

    const falling = movers
      .filter((m) => m.diff < 0)
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 3);

    if (rising.length > 0) {
      lines.push('');
      lines.push('Top rising:');
      rising.forEach((m) =>
        lines.push(`• ${m.species_name}: +₹${m.diff.toFixed(1)}`)
      );
    }

    if (falling.length > 0) {
      lines.push('');
      lines.push('Top falling:');
      falling.forEach((m) =>
        lines.push(`• ${m.species_name}: -₹${Math.abs(m.diff).toFixed(1)}`)
      );
    }
  }

  lines.push('');
  lines.push('— Sent via MatsyaMandi');

  return lines.join('\n');
}

// ---------- 2) Broadcast to all subscribers ----------
// POST /whatsapp/broadcast
router.post('/broadcast', async (req, res) => {
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    return res.status(500).json({ error: 'WhatsApp config missing on server' });
  }

  try {
    const subscribers = await queryAll(
      'SELECT * FROM WhatsAppSubscribers WHERE phone IS NOT NULL'
    );

    if (subscribers.length === 0) {
      return res.json({ message: 'No subscribers to notify.' });
    }

    // cache messages by harbour id
    const messagesByHarbour = {};

    for (const sub of subscribers) {
      if (!messagesByHarbour[sub.harbour_id]) {
        messagesByHarbour[sub.harbour_id] = await buildHarbourMessage(
          sub.harbour_id
        );
      }
    }

    for (const sub of subscribers) {
      const msg = messagesByHarbour[sub.harbour_id];
      if (!msg) continue;
      await sendWhatsAppText(sub.phone, msg);
    }

    res.json({
      success: true,
      sent: subscribers.length,
      message: 'Broadcast triggered successfully',
    });
  } catch (err) {
    console.error('Broadcast error:', err);
    res.status(500).json({ error: 'Broadcast failed' });
  }
});

module.exports = router;
