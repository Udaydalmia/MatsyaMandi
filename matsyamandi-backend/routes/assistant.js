// routes/assistant.js
const express = require('express');
const dayjs = require('dayjs');
const db = require('../db');

const router = express.Router();

/**
 * POST /assistant/chat
 * body: { harbourId, message }
 *
 * For now this is a rule-based “AI-ish” helper:
 * - If we get harbourId, we try to pull today’s avg price.
 * - Otherwise we just answer generic help text.
 */
router.post('/chat', (req, res) => {
  const { harbourId, message } = req.body || {};

  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message is required' });
  }

  const trimmed = message.trim().toLowerCase();

  // If we have harbour, try to compute simple stats
  if (harbourId) {
    const today = dayjs().format('YYYY-MM-DD');

    const sql = `
      SELECT s.name AS species_name, r.price
      FROM Rates r
      JOIN Species s ON s.id = r.species_id
      WHERE r.harbour_id = ?
        AND r.date = ?
    `;

    db.all(sql, [harbourId, today], (err, rows) => {
      if (err) {
        console.error('assistant chat db error', err);
        return res.json({
          reply:
            'I could not read today’s rates right now. Please try again later.',
        });
      }

      if (!rows || rows.length === 0) {
        return res.json({
          reply:
            "I don't see any rates entered for today for this harbour yet.\n" +
            'Ask the admin to enter prices in the Admin → Enter Rates screen.',
        });
      }

      const avg =
        rows.reduce((sum, r) => sum + (r.price || 0), 0) / rows.length;

      const top3 = [...rows]
        .sort((a, b) => (b.price || 0) - (a.price || 0))
        .slice(0, 3);

      let reply =
        `Here is a quick view for today:\n` +
        `• Species with rates: ${rows.length}\n` +
        `• Average price across all species: ₹ ${avg.toFixed(0)}\n\n` +
        `Top high-value species today:\n`;

      top3.forEach((r, idx) => {
        reply += `${idx + 1}. ${r.species_name} – ₹ ${
          r.price?.toFixed ? r.price.toFixed(0) : r.price
        }\n`;
      });

      reply +=
        '\nAsk me things like:\n' +
        '• “Which fish is most expensive today?”\n' +
        '• “Do we have rates entered today?”\n' +
        '• “How do I change harbour or enter prices?”';

      return res.json({ reply });
    });
  } else {
    // No harbour context – just app help
    const helpText =
      'I am your MatsyaMandi assistant.\n\n' +
      'You can:\n' +
      '• Select a harbour on the top of the Rates screen.\n' +
      '• See today’s prices and 7-day trend.\n' +
      '• Subscribe fishermen for WhatsApp alerts on the Subscribe tab.\n' +
      '• Use the Admin tab to add harbours, species and daily rates.\n\n' +
      'Once a harbour is selected and rates are filled, ask me about prices and I’ll summarise them.';

    return res.json({ reply: helpText });
  }
});

module.exports = router;
