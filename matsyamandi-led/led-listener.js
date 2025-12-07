// led-listener.js
const { io } = require('socket.io-client');

// 👉 change this to your backend IP on LAN:
const BACKEND_URL = 'http://192.168.0.79:4000'; // example

const socket = io(BACKEND_URL, {
  transports: ['websocket'],
});

socket.on('connect', () => {
  console.log('Connected to MatsyaMandi WS:', socket.id);
});

socket.on('auction_bid_update', (payload) => {
  console.log('--- BID UPDATE ---');
  console.log('Session:', payload.sessionId);
  console.log('Harbour:', payload.harbourId);
  console.log('Species:', payload.speciesId);
  console.log('Text:', payload.text);
  console.log('Bid: ₹', payload.bid);
  console.log('Time:', payload.ts);

  // 👇 HERE you integrate with your LED driver:
  // e.g. sendSerialToLED(`₹ ${payload.bid}`);
  // or call some LED library / python script
});

socket.on('disconnect', () => {
  console.log('Disconnected from WS');
});
