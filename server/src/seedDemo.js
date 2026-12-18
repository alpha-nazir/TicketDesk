// Adds ~10 realistic sample tickets (with replies, history, notifications) for demo purposes.
// Safe to re-run: it skips anything already added. Run from the server folder:
//   node src/seedDemo.js
// To wipe the sample data again:
//   node src/seedDemo.js --remove
require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const HOUR = 3600 * 1000;
const SLA_HOURS = { urgent: 4, high: 24, medium: 48, low: 72 };

// Extra sample people (cannot log in: random unusable password). Demo accounts are reused.
const SAMPLE_USERS = [
  { key: 'priya', name: 'Priya Nair', email: 'priya.nair@example.com', role: 'customer' },
  { key: 'rahul', name: 'Rahul Verma', email: 'rahul.verma@example.com', role: 'customer' },
  { key: 'ananya', name: 'Ananya Iyer', email: 'ananya.iyer@example.com', role: 'customer' },
  { key: 'karthik', name: 'Karthik Raja', email: 'karthik.raja@example.com', role: 'agent' },
];

// hoursAgo = when created. replies: [who, hoursAfterCreate, text, internal?]
const TICKETS = [
  {
    customer: 'demo', agent: 'demoAgent', category: 'Billing', priority: 'high', status: 'in_progress', hoursAgo: 52,
    subject: 'Charged twice for my monthly subscription',
    description: 'Hi, I checked my bank statement and I was charged twice for this month (two debits of the same amount on the 3rd). Please refund the duplicate payment as soon as possible.',
    ai: ['Billing', 'high'],
    replies: [
      ['agent', 3, 'Sorry about that! I can see two successful payments on your account. I have raised a refund request for the duplicate charge.'],
      ['agent', 3.5, 'Payments team confirmed it is a gateway retry bug. Refund approved, waiting for the bank to settle.', true],
      ['customer', 10, 'Thanks. How many days will the refund take to show up?'],
    ],
  },
  {
    customer: 'rahul', agent: 'demoAgent', category: 'Technical Issue', priority: 'urgent', status: 'in_progress', hoursAgo: 1.5,
    subject: 'Checkout page crashes with error 500',
    description: 'Every time I click "Pay now" the page shows Internal Server Error 500. I tried Chrome and Edge on two laptops. I cannot complete my order and it is urgent.',
    ai: ['Technical Issue', 'urgent'],
    replies: [
      ['agent', 0.3, 'Thanks for the details. We are looking at this right now. Can you tell me the time of your last attempt?'],
      ['customer', 0.6, 'About 10 minutes ago, around the same time as my first message.'],
    ],
  },
  {
    customer: 'demo', agent: 'demoAgent', category: 'Account', priority: 'medium', status: 'waiting_customer', hoursAgo: 20,
    subject: 'Need to change the email address on my account',
    description: 'I changed my job and my old work email will be deactivated next week. How can I update the email address linked to my account without losing my ticket history?',
    ai: ['Account', 'medium'],
    replies: [
      ['agent', 2, 'Happy to help. For security I need to verify ownership first. Please reply with the last 4 digits of the payment method on file and the new email address you want to use.'],
    ],
  },
  {
    customer: 'ananya', agent: null, category: 'Feature Request', priority: 'low', status: 'open', hoursAgo: 48,
    subject: 'Please add a dark mode to the dashboard',
    description: 'I use the dashboard late at night and the white background is very bright. A dark theme (or a toggle that follows the system setting) would be great.',
    ai: ['Feature Request', 'low'],
    replies: [],
  },
  {
    customer: 'priya', agent: 'karthik', category: 'Technical Issue', priority: 'medium', status: 'resolved', hoursAgo: 6 * 24, resolveAfter: 20,
    subject: 'CSV export downloads an empty file',
    description: 'When I export my report as CSV the file downloads but it has only the header row. The same report shows data on screen.',
    ai: ['Technical Issue', 'medium'],
    replies: [
      ['agent', 2, 'Reproduced it. The export ignored the date filter when it was set to "Last 7 days". A fix is being deployed today.'],
      ['agent', 19, 'The fix is live. Please try the export again and let us know if you still see an empty file.'],
      ['customer', 19.5, 'Works now, the file has all rows. Thank you!'],
    ],
  },
  {
    customer: 'demo', agent: 'karthik', category: 'Billing', priority: 'low', status: 'resolved', hoursAgo: 9 * 24, resolveAfter: 30,
    subject: 'Need a GST invoice for last quarter',
    description: 'Our accounts team needs a GST invoice with our company name and GSTIN for the last quarter payments. Can you send it as a PDF?',
    ai: ['Billing', 'low'],
    replies: [
      ['agent', 5, 'Please share your company name and GSTIN and I will generate the invoice.'],
      ['customer', 8, 'Company: Nova Retail Pvt Ltd, GSTIN 33ABCDE1234F1Z5.'],
      ['agent', 29, 'The invoice has been emailed to you as a PDF. Marking this as resolved.'],
    ],
  },
  {
    customer: 'rahul', agent: 'demoAgent', category: 'General', priority: 'low', status: 'closed', hoursAgo: 14 * 24, resolveAfter: 5,
    subject: 'Where can I find your refund policy?',
    description: 'I could not find the refund policy anywhere on the website. Can you share the link?',
    ai: ['General', 'low'],
    replies: [
      ['agent', 1, 'Sure! Our refund policy is under Help Center > Billing > Refunds. Refunds are possible within 14 days of purchase.'],
      ['customer', 2, 'Found it. Thanks!'],
    ],
  },
  {
    customer: 'priya', agent: 'demoAgent', category: 'Technical Issue', priority: 'high', status: 'resolved', hoursAgo: 12 * 24, resolveAfter: 40,
    subject: 'Mobile app logs me out every few minutes',
    description: 'Since the last update the Android app keeps logging me out after a few minutes and I have to sign in again each time.',
    ai: ['Technical Issue', 'high'],
    replies: [
      ['agent', 6, 'Thanks for reporting. Which Android version and app version are you on?'],
      ['customer', 9, 'Android 14, app version 2.8.1.'],
      ['agent', 11, 'Known token refresh bug in 2.8.1, patched in 2.8.2. Please update from the Play Store.', true],
      ['agent', 39, 'Version 2.8.2 is now available. Update and you should stay signed in. Resolving this ticket.'],
    ],
  },
  {
    customer: 'ananya', agent: null, category: 'Account', priority: 'urgent', status: 'open', hoursAgo: 0.5,
    subject: 'Account locked after too many login attempts',
    description: 'I forgot my password, tried a few times and now my account says it is locked. I have a client presentation in two hours and need access urgently.',
    ai: ['Account', 'urgent'],
    replies: [],
  },
  {
    customer: 'demo', agent: null, category: 'General', priority: 'medium', status: 'open', hoursAgo: 5,
    subject: 'Do you offer an annual plan discount?',
    description: 'We are a team of 12 and are thinking about moving to yearly billing. Is there a discount for annual plans or for teams of this size?',
    ai: ['General', 'medium'],
    replies: [],
  },
];

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (check server/.env)');
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false } });
  try {
    await run(pool, process.argv.includes('--remove'));
  } finally {
    await pool.end();
  }
}

async function run(pool, remove = false) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (remove) {
      const del = await client.query(`DELETE FROM users WHERE email = ANY($1::text[]) RETURNING email`, [SAMPLE_USERS.map((u) => u.email)]);
      const subjects = TICKETS.map((t) => t.subject);
      const t = await client.query(`DELETE FROM tickets WHERE subject = ANY($1::text[]) RETURNING id`, [subjects]);
      await client.query('COMMIT');
      console.log(`Removed ${t.rowCount} sample tickets and ${del.rowCount} sample users.`);
      return;
    }

    // Demo accounts must already exist (created by seed.js)
    const ids = {};
    for (const [key, email] of [['demo', 'customer@demo.com'], ['demoAgent', 'agent@demo.com'], ['admin', 'admin@demo.com']]) {
      const r = await client.query('SELECT id FROM users WHERE email = $1', [email]);
      if (!r.rows[0]) throw new Error(`${email} not found. Run "node src/seed.js" first.`);
      ids[key] = r.rows[0].id;
    }

    // Sample users
    for (const u of SAMPLE_USERS) {
      const hash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
      const r = await client.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [u.name, u.email, hash, u.role]
      );
      ids[u.key] = r.rows[0].id;
    }

    const cats = {};
    (await client.query('SELECT id, name FROM categories')).rows.forEach((c) => { cats[c.name] = c.id; });

    const now = Date.now();
    let added = 0;
    for (const t of TICKETS) {
      const exists = await client.query('SELECT 1 FROM tickets WHERE subject = $1 AND customer_id = $2', [t.subject, ids[t.customer]]);
      if (exists.rowCount) continue;

      const created = new Date(now - t.hoursAgo * HOUR);
      const due = new Date(created.getTime() + SLA_HOURS[t.priority] * HOUR);
      const finished = t.resolveAfter != null ? new Date(created.getTime() + t.resolveAfter * HOUR) : null;
      const lastReply = t.replies.length ? Math.max(...t.replies.map((r) => r[1])) : 0;
      const updated = finished || new Date(created.getTime() + lastReply * HOUR);
      const agentId = t.agent ? ids[t.agent] : null;

      const ins = await client.query(
        `INSERT INTO tickets (customer_id, assigned_to, category_id, subject, description, status, priority,
                              ai_category, ai_priority, due_at, resolved_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [ids[t.customer], agentId, cats[t.category], t.subject, t.description, t.status, t.priority,
         t.ai[0], t.ai[1], due, finished, created, updated]
      );
      const tid = ins.rows[0].id;
      const hist = (actor, action, oldV, newV, hrs) =>
        client.query(
          `INSERT INTO ticket_history (ticket_id, actor_id, action, old_value, new_value, created_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [tid, actor, action, oldV, newV, new Date(created.getTime() + hrs * HOUR)]
        );
      await hist(ids[t.customer], 'created', null, 'open', 0);
      if (agentId) await hist(ids.admin, 'assigned', null, agentId, 0.2);
      if (['in_progress', 'waiting_customer', 'resolved', 'closed'].includes(t.status)) await hist(agentId, 'status_changed', 'open', 'in_progress', 0.4);
      if (t.status === 'waiting_customer') await hist(agentId, 'status_changed', 'in_progress', 'waiting_customer', lastReply);
      if (t.status === 'resolved') await hist(agentId, 'status_changed', 'in_progress', 'resolved', t.resolveAfter);
      if (t.status === 'closed') await hist(agentId, 'status_changed', 'in_progress', 'closed', t.resolveAfter);

      for (const [who, hrs, body, internal] of t.replies) {
        const sender = who === 'customer' ? ids[t.customer] : agentId;
        await client.query(
          `INSERT INTO messages (ticket_id, sender_id, body, is_internal, created_at) VALUES ($1,$2,$3,$4,$5)`,
          [tid, sender, body, !!internal, new Date(created.getTime() + hrs * HOUR)]
        );
      }

      // A few unread notifications so the bell looks alive for the demo logins
      if (t.status === 'open' && !agentId && ['urgent', 'medium'].includes(t.priority)) {
        await client.query(`INSERT INTO notifications (user_id, ticket_id, message) VALUES ($1,$2,$3)`,
          [ids.admin, tid, `New ${t.priority} ticket: ${t.subject}`]);
      }
      if (t.customer === 'demo' && agentId && t.replies.some((r) => r[0] === 'agent')) {
        await client.query(`INSERT INTO notifications (user_id, ticket_id, message) VALUES ($1,$2,$3)`,
          [ids.demo, tid, `New reply on: ${t.subject}`]);
      }
      if (t.agent === 'demoAgent' && ['in_progress', 'waiting_customer'].includes(t.status)) {
        await client.query(`INSERT INTO notifications (user_id, ticket_id, message) VALUES ($1,$2,$3)`,
          [ids.demoAgent, tid, `Ticket assigned to you: ${t.subject}`]);
      }
      added++;
    }

    await client.query('COMMIT');
    console.log(added ? `Added ${added} sample tickets.` : 'Sample tickets already exist. Nothing to add.');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { run, TICKETS };
if (require.main === module) main().catch((e) => { console.error('Seed failed:', e.message); process.exit(1); });