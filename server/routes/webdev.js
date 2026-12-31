const express = require('express');
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

const BASE_RATES = {
    'Portfolio Website': 1500,
    'Business Website': 15000,
    'Booking System': 35000,
    'Custom Website / Web App': 10000
};

router.post('/', async (req, res) => {
    const {
        client_name, phone, email, package_type,
        project_details, proposed_budget, preferred_contact
    } = req.body;

    if (!client_name || !phone || !package_type || !project_details) {
        return res.status(400).json({ error: 'Name, phone, package type, and project details are required' });
    }
    if (!BASE_RATES[package_type]) {
        return res.status(400).json({ error: 'Invalid package type' });
    }

    const base_price = BASE_RATES[package_type];

    try {
        const [result] = await pool.query(
            `INSERT INTO webdev_bookings
             (client_name, phone, email, package_type, project_details, proposed_budget, agreed_price, preferred_contact, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Requested')`,
            [
                String(client_name).trim(),
                String(phone).trim(),
                email || null,
                package_type,
                String(project_details).trim(),
                proposed_budget !== undefined && proposed_budget !== '' ? proposed_budget : null,
                base_price,
                preferred_contact || 'WhatsApp'
            ]
        );

        const bookingCode = 'CB-WD-' + String(result.insertId).padStart(3, '0');
        await pool.query('UPDATE webdev_bookings SET booking_code = ? WHERE id = ?', [bookingCode, result.insertId]);

        res.status(201).json({
            message: 'Web development request received',
            booking_id: result.insertId,
            booking_code: bookingCode,
            base_price
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

router.get('/all', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM webdev_bookings ORDER BY created_at DESC');
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    const { status, agreed_price, deposit_paid } = req.body;
    try {
        const [result] = await pool.query(
            `UPDATE webdev_bookings
             SET status = COALESCE(?, status),
                 agreed_price = COALESCE(?, agreed_price),
                 deposit_paid = COALESCE(?, deposit_paid)
             WHERE id = ?`,
            [
                status || null,
                agreed_price !== undefined && agreed_price !== '' ? agreed_price : null,
                deposit_paid !== undefined && deposit_paid !== '' ? deposit_paid : null,
                req.params.id
            ]
        );
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Request not found' });
        res.json({ message: 'Web dev request updated' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;
