const express = require('express');
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/stats', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const [[laundryCount]] = await pool.query('SELECT COUNT(*) AS total FROM laundry_bookings');
        const [[djCount]] = await pool.query('SELECT COUNT(*) AS total FROM dj_bookings');
        const [[eventCount]] = await pool.query('SELECT COUNT(*) AS total FROM events');
        const [[ticketCount]] = await pool.query('SELECT COUNT(*) AS total FROM tickets');
        const [[webdevCount]] = await pool.query('SELECT COUNT(*) AS total FROM webdev_bookings');
        const [[pendingLaundry]] = await pool.query("SELECT COUNT(*) AS total FROM laundry_bookings WHERE status = 'Pending'");
        const [[pendingDj]] = await pool.query("SELECT COUNT(*) AS total FROM dj_bookings WHERE status = 'Requested'");
        const [[pendingTickets]] = await pool.query("SELECT COUNT(*) AS total FROM tickets WHERE status = 'Pending Verification'");
        const [[pendingWebdev]] = await pool.query("SELECT COUNT(*) AS total FROM webdev_bookings WHERE status = 'Requested'");
        const [[djRevenue]] = await pool.query('SELECT COALESCE(SUM(deposit_paid), 0) AS total FROM dj_bookings');
        const [[ticketRevenue]] = await pool.query("SELECT COALESCE(SUM(total_paid), 0) AS total FROM tickets WHERE status != 'Cancelled'");

        res.json({
            total_laundry: laundryCount.total,
            total_dj: djCount.total,
            total_events: eventCount.total,
            total_tickets: ticketCount.total,
            total_webdev: webdevCount.total,
            pending_laundry: pendingLaundry.total,
            pending_dj: pendingDj.total,
            pending_tickets: pendingTickets.total,
            pending_webdev: pendingWebdev.total,
            total_deposits_collected: djRevenue.total,
            total_ticket_revenue: ticketRevenue.total
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;