// server/src/seed.js  ->  run with: node src/seed.js
require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('./config/db');

const users = [
  { name: 'Demo Customer', email: 'customer@demo.com', role: 'customer' },
  { name: 'Demo Agent',    email: 'agent@demo.com',    role: 'agent' },
  { name: 'Demo Admin',    email: 'admin@demo.com',    role: 'admin' },
];

(async () => {
  try {
    const hash = await bcrypt.hash('Demo@123', 10);
    for (const u of users) {
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING`,
        [u.name, u.email, hash, u.role]
      );
    }
    console.log('Seeded demo users. Password for all: Demo@123');
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();
