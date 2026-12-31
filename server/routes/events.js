const express = require('express');
const QRCode = require('qrcode');
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

const DEFAULT_PAYMENT_NUMBER = '0740112216 - Pochi la Biashara';
const DEFAULT_PAYMENT_INSTRUCTIONS = 'Send payment via M-Pesa to 0740112216 (Pochi la Biashara) and enter the transaction code below.';

// ================= PUBLIC EVENTS =================
router.get('/', async (req, res) => {
    try {
        const [events] = await pool.query("SELECT * FROM events WHERE status = 'Approved' ORDER BY event_date ASC");
        for (const ev of events) {
            const [types] = await pool.query('SELECT * FROM ticket_types WHERE event_id = ?', [ev.id]);
            const [soldRows] = await pool.query(
                "SELECT ticket_type_id, COALESCE(SUM(quantity), 0) AS sold FROM tickets WHERE event_id = ? AND status != 'Cancelled' GROUP BY ticket_type_id",
                [ev.id]
            );
            const soldMap = {};
            soldRows.forEach(r => { soldMap[r.ticket_type_id] = Number(r.sold); });
            ev.ticket_types = types.map(t => ({
                ...t,
                sold: soldMap[t.id] || 0,
                remaining: Math.max(0, t.quantity_available - (soldMap[t.id] || 0))
            }));
        }
        res.json(events);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Public: request to host an event
router.post('/request', async (req, res) => {
    const {
        title, description, event_date, start_time, venue,
        organizer_name, organizer_phone, organizer_email,
        payment_number, payment_instructions, listing_mpesa_code,
        ticket_types
    } = req.body;

    if (!title || !event_date || !venue || !organizer_name || !organizer_phone) {
        return res.status(400).json({ error: 'Title, date, venue, organizer name and phone are required' });
    }
    if (!listing_mpesa_code || String(listing_mpesa_code).trim().length < 5) {
        return res.status(400).json({ error: 'Listing fee M-Pesa code required' });
    }

    const cleanMpesa = String(listing_mpesa_code).trim().toUpperCase();
    const [dupT] = await pool.query('SELECT id FROM tickets WHERE UPPER(mpesa_code) = ?', [cleanMpesa]);
    const [dupL] = await pool.query('SELECT id FROM laundry_bookings WHERE UPPER(mpesa_code) = ?', [cleanMpesa]);
    const [dupD] = await pool.query('SELECT id FROM dj_bookings WHERE UPPER(mpesa_code) = ?', [cleanMpesa]);
    const [dupE] = await pool.query('SELECT id FROM events WHERE UPPER(listing_mpesa_code) = ?', [cleanMpesa]);
    if (dupT.length || dupL.length || dupD.length || dupE.length) {
        return res.status(400).json({ error: 'This M-Pesa code has already been used' });
    }

    try {
        const [evResult] = await pool.query(
            `INSERT INTO events
             (title, description, event_date, start_time, venue, organizer_name, organizer_phone, organizer_email,
              payment_number, payment_instructions, listing_fee, listing_mpesa_code, requested_by_public, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1000, ?, 1, 'Pending Approval')`,
            [
                title, description || null, event_date, start_time || null, venue,
                organizer_name, organizer_phone, organizer_email || null,
                payment_number || DEFAULT_PAYMENT_NUMBER,
                payment_instructions || DEFAULT_PAYMENT_INSTRUCTIONS,
                cleanMpesa
            ]
        );
        const eventId = evResult.insertId;

        if (Array.isArray(ticket_types)) {
            for (const t of ticket_types) {
                if (!t.name || t.price === undefined) continue;
                await pool.query(
                    'INSERT INTO ticket_types (event_id, name, price, quantity_available) VALUES (?, ?, ?, ?)',
                    [eventId, t.name, t.price, t.quantity_available || 100]
                );
            }
        }

        res.status(201).json({
            message: 'Event request submitted! Admin will verify your KSh 1,000 listing fee and approve it.',
            event_id: eventId
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin: create event
router.post('/', verifyToken, verifyAdmin, async (req, res) => {
    const { title, description, event_date, start_time, venue, payment_number, payment_instructions, ticket_types } = req.body;
    if (!title || !event_date || !venue) return res.status(400).json({ error: 'Title, event date, and venue required' });

    try {
        const [evResult] = await pool.query(
            `INSERT INTO events (title, description, event_date, start_time, venue, payment_number, payment_instructions, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Approved')`,
            [title, description || null, event_date, start_time || null, venue, payment_number || DEFAULT_PAYMENT_NUMBER, payment_instructions || DEFAULT_PAYMENT_INSTRUCTIONS]
        );
        const eventId = evResult.insertId;

        if (Array.isArray(ticket_types)) {
            for (const t of ticket_types) {
                if (!t.name || t.price === undefined) continue;
                await pool.query(
                    'INSERT INTO ticket_types (event_id, name, price, quantity_available) VALUES (?, ?, ?, ?)',
                    [eventId, t.name, t.price, t.quantity_available || 100]
                );
            }
        }
        res.status(201).json({ message: 'Event created', event_id: eventId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin: all events
router.get('/all', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM events ORDER BY event_date DESC');
        for (const ev of rows) {
            const [types] = await pool.query('SELECT * FROM ticket_types WHERE event_id = ?', [ev.id]);
            ev.ticket_types = types;
        }
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin: update event
router.put('/:id(\\d+)', verifyToken, verifyAdmin, async (req, res) => {
    const { title, description, event_date, start_time, venue, payment_number, payment_instructions, status } = req.body;
    try {
        const [result] = await pool.query(
            `UPDATE events SET title = COALESCE(?, title), description = COALESCE(?, description),
             event_date = COALESCE(?, event_date), start_time = COALESCE(?, start_time),
             venue = COALESCE(?, venue), payment_number = COALESCE(?, payment_number),
             payment_instructions = COALESCE(?, payment_instructions), status = COALESCE(?, status)
             WHERE id = ?`,
            [title || null, description || null, event_date || null, start_time || null, venue || null, payment_number || null, payment_instructions || null, status || null, req.params.id]
        );
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Event not found' });
        res.json({ message: 'Event updated' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Public: find ticket by ticket code OR phone
router.get('/find-ticket', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ error: 'Enter a ticket code or phone number' });
    try {
        const [rows] = await pool.query(
            `SELECT ticket_code FROM tickets
             WHERE ticket_code = ? OR buyer_phone = ?
             ORDER BY created_at DESC LIMIT 5`,
            [q, q]
        );
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Public: buy ticket
router.post('/:eventId(\\d+)/tickets', async (req, res) => {
    const { ticket_type_id, buyer_name, buyer_phone, buyer_email, quantity, mpesa_code } = req.body;
    if (!ticket_type_id || !buyer_name || !buyer_phone || !quantity || !mpesa_code) {
        return res.status(400).json({ error: 'Ticket type, name, phone, quantity, and M-Pesa code required' });
    }

    const cleanMpesa = String(mpesa_code).trim().toUpperCase();
    if (cleanMpesa.length < 5) return res.status(400).json({ error: 'Please enter a valid M-Pesa transaction code' });

    try {
        const [dupTicket] = await pool.query('SELECT id FROM tickets WHERE UPPER(mpesa_code) = ?', [cleanMpesa]);
        if (dupTicket.length > 0) return res.status(400).json({ error: 'This M-Pesa code has already been used for a ticket' });
        const [dupLaundry] = await pool.query('SELECT id FROM laundry_bookings WHERE UPPER(mpesa_code) = ?', [cleanMpesa]);
        const [dupDj] = await pool.query('SELECT id FROM dj_bookings WHERE UPPER(mpesa_code) = ?', [cleanMpesa]);
        if (dupLaundry.length > 0 || dupDj.length > 0) return res.status(400).json({ error: 'This M-Pesa code has already been used' });

        const [evRows] = await pool.query('SELECT * FROM events WHERE id = ? AND status = ?', [req.params.eventId, 'Approved']);
        if (evRows.length === 0) return res.status(404).json({ error: 'Event not available' });

        const [typeRows] = await pool.query('SELECT * FROM ticket_types WHERE id = ? AND event_id = ?', [ticket_type_id, req.params.eventId]);
        if (typeRows.length === 0) return res.status(400).json({ error: 'Invalid ticket type' });

        const ticketType = typeRows[0];
        const qty = Number(quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > 20) return res.status(400).json({ error: 'Quantity must be between 1 and 20' });

        const [soldRows] = await pool.query("SELECT COALESCE(SUM(quantity), 0) AS sold FROM tickets WHERE ticket_type_id = ? AND status != 'Cancelled'", [ticket_type_id]);
        const sold = Number(soldRows[0].sold);
        if (sold + qty > ticketType.quantity_available) return res.status(400).json({ error: 'Not enough tickets remaining for this tier' });

        const total_paid = Number(ticketType.price) * qty;
        const [ins] = await pool.query(
            `INSERT INTO tickets (ticket_code, event_id, ticket_type_id, buyer_name, buyer_phone, buyer_email, quantity, total_paid, mpesa_code, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Verification')`,
            ['TEMP', req.params.eventId, ticket_type_id, String(buyer_name).trim(), String(buyer_phone).trim(), buyer_email || null, qty, total_paid, cleanMpesa]
        );

        const ticketCode = 'CB-TKT-' + String(ins.insertId).padStart(4, '0');
        const qrData = JSON.stringify({ ticket_code: ticketCode, event: evRows[0].title, date: evRows[0].event_date, venue: evRows[0].venue, type: ticketType.name, qty });
        const qr_code = await QRCode.toDataURL(qrData);
        await pool.query('UPDATE tickets SET ticket_code = ?, qr_code = ? WHERE id = ?', [ticketCode, qr_code, ins.insertId]);

        res.status(201).json({ message: 'Ticket submitted — pending M-Pesa verification', ticket_id: ins.insertId, ticket_code: ticketCode, total_paid, qr_code, status: 'Pending Verification' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin: all tickets
router.get('/tickets/all', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT t.*, e.title AS event_title, tt.name AS ticket_type_name
             FROM tickets t JOIN events e ON t.event_id = e.id JOIN ticket_types tt ON t.ticket_type_id = tt.id
             ORDER BY t.created_at DESC`
        );
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin: verify by ticket_code or mpesa_code (MUST come before /tickets/:id and /tickets/:code)
router.put('/tickets/verify-by-code', verifyToken, verifyAdmin, async (req, res) => {
    const { query, actual_amount, action } = req.body;
    if (!query) return res.status(400).json({ error: 'Enter a ticket code or M-Pesa code' });

    try {
        const [rows] = await pool.query(
            'SELECT * FROM tickets WHERE ticket_code = ? OR UPPER(mpesa_code) = ? LIMIT 1',
            [query.trim(), query.trim().toUpperCase()]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'No ticket found for that code' });

        const t = rows[0];

        if (action === 'Cancelled') {
            await pool.query('UPDATE tickets SET status = ?, verified_at = NOW() WHERE id = ?', ['Cancelled', t.id]);
            return res.json({ message: `Ticket ${t.ticket_code} cancelled`, ticket_code: t.ticket_code });
        }

        if (action === 'Valid' || action === 'Checked In') {
            const amt = Number(actual_amount);
            if (!Number.isFinite(amt) || amt < Number(t.total_paid)) {
                return res.status(400).json({
                    error: `Amount paid (KSh ${amt || 0}) is less than expected (KSh ${Number(t.total_paid).toLocaleString()}) for ticket ${t.ticket_code}`
                });
            }
            await pool.query(
                'UPDATE tickets SET status = ?, verified_amount = ?, verified_at = NOW() WHERE id = ?',
                [action, amt, t.id]
            );
            return res.json({ message: `Ticket ${t.ticket_code} marked as ${action}`, ticket_code: t.ticket_code });
        }

        return res.status(400).json({ error: 'Invalid action' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Public: get ticket by code
router.get('/tickets/:code', async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT t.id, t.ticket_code, t.buyer_name, t.buyer_phone, t.quantity, t.total_paid,
                    t.mpesa_code, t.verified_amount, t.verified_at, t.status, t.qr_code, t.created_at,
                    e.title AS event_title, e.event_date, e.start_time, e.venue,
                    tt.name AS ticket_type_name, tt.price AS ticket_price
             FROM tickets t
             JOIN events e ON t.event_id = e.id
             JOIN ticket_types tt ON t.ticket_type_id = tt.id
             WHERE t.ticket_code = ?`,
            [req.params.code]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Ticket not found' });
        res.json(rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin/Staff: update ticket status
router.put('/tickets/:id(\\d+)', verifyToken, async (req, res) => {
    if (req.user.role !== 'admin' && req.user.role !== 'staff') {
        return res.status(403).json({ error: 'Admin or staff access required' });
    }
    const { status } = req.body;
    try {
        await pool.query('UPDATE tickets SET status = COALESCE(?, status) WHERE id = ?', [status || null, req.params.id]);
        res.json({ message: 'Ticket updated' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin: verify payment amount by ticket id
router.put('/tickets/:id(\\d+)/verify', verifyToken, verifyAdmin, async (req, res) => {
    const { actual_amount, action } = req.body;
    try {
        const [rows] = await pool.query('SELECT * FROM tickets WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: 'Ticket not found' });
        const t = rows[0];

        if (action === 'Cancelled') {
            await pool.query('UPDATE tickets SET status = ?, verified_at = NOW() WHERE id = ?', ['Cancelled', req.params.id]);
            return res.json({ message: 'Ticket cancelled and seats released' });
        }

        if (action === 'Valid') {
            const amt = Number(actual_amount);
            if (!Number.isFinite(amt) || amt < Number(t.total_paid)) {
                return res.status(400).json({
                    error: `Amount paid (KSh ${amt || 0}) is less than expected (KSh ${Number(t.total_paid).toLocaleString()}). Cannot validate ticket.`
                });
            }
            await pool.query(
                'UPDATE tickets SET status = ?, verified_amount = ?, verified_at = NOW() WHERE id = ?',
                ['Valid', amt, req.params.id]
            );
            return res.json({ message: 'Payment verified — ticket marked Valid', verified_amount: amt });
        }

        return res.status(400).json({ error: 'Invalid action' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;