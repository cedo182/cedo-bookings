const express = require('express');
const QRCode = require('qrcode');
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

const STARTING_RATES = {
    'DJ Night': 15000,
    'DJ + MC': 20000,
    'Event Organisation': 25000
};

router.post('/', async (req, res) => {
    const {
        client_name, phone, email, service_type,
        event_date, preferred_time, location, hours, expected_crowd, notes, proposed_budget
    } = req.body;

    if (!client_name || !phone || !service_type || !event_date || !location) {
        return res.status(400).json({ error: 'Name, phone, service type, date, and location required' });
    }
    if (!STARTING_RATES[service_type]) {
        return res.status(400).json({ error: 'Invalid service type' });
    }

    const today = new Date().toISOString().split('T')[0];
    if (event_date < today) {
        return res.status(400).json({ error: 'Event date cannot be in the past' });
    }

    const estimated_price = STARTING_RATES[service_type];

    try {
        const [result] = await pool.query(
            `INSERT INTO dj_bookings
             (client_name, phone, email, service_type, event_date, preferred_time,
              location, hours, expected_crowd, notes, proposed_budget, estimated_price)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                String(client_name).trim(),
                String(phone).trim(),
                email || null, service_type, event_date,
                preferred_time || null,
                String(location).trim(),
                hours || null, expected_crowd || null,
                notes || null,
                proposed_budget !== undefined && proposed_budget !== '' ? proposed_budget : null,
                estimated_price
            ]
        );

        res.status(201).json({
            message: 'DJ booking requested',
            booking_id: result.insertId,
            starting_rate: estimated_price
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

router.get('/all', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM dj_bookings ORDER BY created_at DESC');
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    const { status, agreed_price, deposit_paid } = req.body;
    try {
        const [rows] = await pool.query('SELECT * FROM dj_bookings WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: 'DJ booking not found' });

        const booking = rows[0];
        let qr_code = booking.qr_code;

        const finalPrice = (agreed_price !== undefined && agreed_price !== '' && agreed_price !== null)
            ? Number(agreed_price)
            : (booking.agreed_price || booking.estimated_price);

        if ((status === 'Confirmed' || status === 'Deposit Paid') && !qr_code) {
            const qrData = JSON.stringify({
                code: 'CB-DJ-' + String(booking.id).padStart(3, '0'),
                event: booking.service_type,
                date: booking.event_date,
                venue: booking.location,
                agreed_price: finalPrice
            });
            qr_code = await QRCode.toDataURL(qrData);
        }

        await pool.query(
            `UPDATE dj_bookings
             SET status = COALESCE(?, status),
                 agreed_price = COALESCE(?, agreed_price),
                 deposit_paid = COALESCE(?, deposit_paid),
                 qr_code = ?
             WHERE id = ?`,
            [
                status || null,
                (agreed_price !== undefined && agreed_price !== '') ? agreed_price : null,
                deposit_paid !== undefined && deposit_paid !== '' ? deposit_paid : null,
                qr_code,
                req.params.id
            ]
        );

        res.json({ message: 'DJ booking updated', qr_code });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;