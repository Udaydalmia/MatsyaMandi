const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

const dbPath = process.env.DB_FILE || path.join(__dirname, 'matsyamandi.db');

const db = new sqlite3.Database(dbPath);

function initDb() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS Harbours (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        state TEXT,
        country TEXT
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS Species (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS Rates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        harbour_id INTEGER NOT NULL,
        species_id INTEGER NOT NULL,
        price REAL NOT NULL,
        date TEXT NOT NULL,
        FOREIGN KEY (harbour_id) REFERENCES Harbours(id),
        FOREIGN KEY (species_id) REFERENCES Species(id)
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS WhatsAppSubscribers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone TEXT NOT NULL,
        harbour_id INTEGER,
        FOREIGN KEY (harbour_id) REFERENCES Harbours(id)
      );
    `);
        db.run(`
      CREATE TABLE IF NOT EXISTS AuctionSessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        harbour_id INTEGER,
        species_id INTEGER,
        started_at TEXT,
        ended_at TEXT,
        FOREIGN KEY (harbour_id) REFERENCES Harbours(id),
        FOREIGN KEY (species_id) REFERENCES Species(id)
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS AuctionBids (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        bidder_code TEXT,
        amount REAL NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES AuctionSessions(id)
      );
    `);

  });
}

initDb();

module.exports = db;
