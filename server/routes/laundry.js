const express = require('express');
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

// Pricing constants (Kilifi Town)
const CLOTHES_PER_KG = 60;
const DUVET_PRICE = 250;
const CARPET_PRICES = { Small: 250, Medium: 450, Large: 700 };
const IRONING_PRICES = { Shirt: 40, Trouser: 40, Dress: 80, Suit: 150, Coat: 150 };
const DELIVERY_FEE_KILIFI = 100;
const EXPRESS_FEE = 150;

function calculateEstimate(body) {
    const kg = Number(body.clothes_kg) || 0;
    const duvets = Number(body.duvet_qty) || 0;
    const carpetSize = body.carpet_size;
    const carpets = Number(body.carpet_qty) || 0;
    const express = body.express ? 1 : 0;
    const deliveryType = body.delivery_type || 'Drop-off';

    let total = kg * CLOTHES_PER_KG;
    total += duvets * DUVET_PRICE;
    if (carpetSize && CARPET_PRICES[carpetSize]) {
        total += carpets * CARPET_PRICES[carpetSize];
    }

    let ironingList = [];
    if (body.ironing_items) {
        if (Array.isArray(body.ironing_items)) {
            ironingList = body.ironing_items;
        } else if (typeof body.ironing_items === 'object') {
            for (const [item, qty] of Object.entries(body.ironing_items)) {
                const q = Number(qty) || 0;
                if (q > 0 && IRONING_PRICES[item]) {
                    total += q * IRONING_PRICES[item];
                    ironingList.push(`${item} x${q}`);
                }
            }
        }
    }

    if (deliveryType === 'Pickup') total += DELIVERY_FEE_KILIFI;
    if (express) total += EXPRESS_FEE;

    return { total, ironingText: ironingList.join(', '), express, deliveryType };
}

// Create laundry booking (customer must be logged in)
router.post('/', verifyToken, async (req, res) => {
    const { service_type, pickup_date, address, notes, mpesa_code } = req.body;

    if (!service_type || !pickup_date) {
        return res.status(400).json({ error: 'Service type and pickup date required' });
    }
    if (!address || !address.toLowerCase().includes('kilifi')) {
        return res.status(400).json({ error: 'Laundry service is currently available in Kilifi Town only. Please include Kilifi in the address.' });
    }

    const calc = calculateEstimate(req.body);

    try {
        const [result] = await pool.query(
            `INSERT INTO laundry_bookings
             (user_id, service_type, clothes_kg, duvet_qty, carpet_size, carpet_qty,
              ironing_items, delivery_type, kilifi_area, express,
              pickup_date, address, notes, total_price, mpesa_code)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                req.user.id,
                service_type,
                Number(req.body.clothes_kg) || null,
                Number(req.body.duvet_qty) || 0,
                req.body.carpet_size || null,
                Number(req.body.carpet_qty) || 0,
                calc.ironingText || null,
                calc.deliveryType,
                address,
                calc.express,
                pickup_date,
                address,
                notes || null,
                calc.total,
                mpesa_code || null
            ]
        );

        const bookingCode = 'CB-LN-' + String(result.insertId).padStart(3, '0');
        await pool.query('UPDATE laundry_bookings SET booking_code = ? WHERE id = ?', [bookingCode, result.insertId]);

        res.status(201).json({
            message: 'Laundry booking created',
            booking_id: result.insertId,
            booking_code: bookingCode,
            estimated_total: calc.total
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get customer's laundry bookings
router.get('/my', verifyToken, async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT * FROM laundry_bookings WHERE user_id = ? ORDER BY created_at DESC',
            [req.user.id]
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Customer cancel pending booking
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT * FROM laundry_bookings WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Booking not found' });
        if (rows[0].status !== 'Pending') {
            return res.status(400).json({ error: 'Only Pending bookings can be cancelled' });
        }
        await pool.query('UPDATE laundry_bookings SET status = ? WHERE id = ?', ['Cancelled', req.params.id]);
        res.json({ message: 'Booking cancelled' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Admin: all laundry bookings
router.get('/all', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT lb.*, u.full_name, u.email, u.phone
             FROM laundry_bookings lb
             LEFT JOIN users u ON lb.user_id = u.id
             ORDER BY lb.created_at DESC`
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Admin: update status / price
router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    const { status, total_price } = req.body;
    try {
        const [result] = await pool.query(
            'UPDATE laundry_bookings SET status = COALESCE(?, status), total_price = COALESCE(?, total_price) WHERE id = ?',
            [status || null, total_price !== undefined && total_price !== '' ? total_price : null, req.params.id]
        );
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Booking not found' });
        res.json({ message: 'Laundry booking updated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;