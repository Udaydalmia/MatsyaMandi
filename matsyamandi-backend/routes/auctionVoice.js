// routes/auctionVoice.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const router = express.Router();

// store uploaded audio in tmp/ folder
const upload = multer({
  dest: path.join(__dirname, '..', 'tmp'),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

function fakeSpeechToText(buffer, langCode = 'en-IN') {
  // TODO: replace this with real Google / Azure / Whisper call
  // For now we just return a dummy text so you can see pipeline working.
  return 'three zero zero zero'; // "3000"
}

function extractBidFromText(text) {
  // very simple: find biggest 2–5 digit number in text
  const matches = text.match(/\d{2,5}/g);
  if (!matches) return null;
  const nums = matches.map((n) => parseInt(n, 10)).filter(Boolean);
  if (!nums.length) return null;
  return Math.max(...nums);
}

router.post(
  '/transcribe',
  upload.single('audio'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No audio file uploaded' });
      }

      const lang = req.body.lang || 'en-IN';

      const filePath = req.file.path;
      const audioBuffer = fs.readFileSync(filePath);

      // 1) STT (stub – plug real engine here)
      const text = fakeSpeechToText(audioBuffer, lang);

      // 2) Extract bid from the text
      const bid = extractBidFromText(text);

      // clean temp file
      fs.unlink(filePath, () => {});

      return res.json({
        text,
        bid,
        lang,
      });
    } catch (err) {
      console.error('transcribe error', err);
      return res.status(500).json({ error: 'Failed to transcribe audio' });
    }
  }
);

module.exports = router;
