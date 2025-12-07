// server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const nodeCron = require('node-cron');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

// Routers
const harboursRouter = require('./routes/harbours');
const speciesRouter = require('./routes/species');
const ratesRouter = require('./routes/rates');
const subscribersRouter = require('./routes/subscribers');
const whatsappRouter = require('./routes/whatsapp');
const authRoutes = require('./routes/auth');
const auctionRoutes = require('./routes/auction');
const auctionVoiceRoutes = require('./routes/auctionVoice');
const auctionBidRoutes = require('./routes/auctionBid'); // for LED/WebSocket bids
const assistantRoutes = require('./routes/assistant');

const app = express();
const PORT = process.env.PORT || 4000;

// HTTP server wrapper for Socket.IO
const server = http.createServer(app);

// Socket.IO for LED / live events
const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

// make io available in routes via req.app.get('io')
app.set('io', io);

// Middlewares
app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
  res.json({ message: 'MatsyaMandi API live' });
});

// API routes
app.use('/harbours', harboursRouter);
app.use('/species', speciesRouter);
app.use('/rates', ratesRouter); // 👈 VERY IMPORTANT – this wires /rates/today and /rates/trend
app.use('/subscribers', subscribersRouter);
app.use('/whatsapp', whatsappRouter);
app.use('/auth', authRoutes);
app.use('/auction', auctionRoutes);
app.use('/auction', auctionVoiceRoutes);
app.use('/auction', auctionBidRoutes);
app.use('/assistant', assistantRoutes);

// Static files (e.g. LED preview: /led-test.html)
app.use(express.static(path.join(__dirname, 'public')));

// Cron placeholder
nodeCron.schedule('0 7 * * *', () => {
  console.log('Daily cron would trigger WhatsApp broadcast here.');
});

// WebSocket events
io.on('connection', (socket) => {
  console.log('WS client connected:', socket.id);

  socket.on('disconnect', () => {
    console.log('WS client disconnected:', socket.id);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`MatsyaMandi backend running on http://localhost:${PORT}`);
});
