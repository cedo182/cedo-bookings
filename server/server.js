const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const path = require('path');
require('dotenv').config();
const pool = require('./db');

const authRoutes = require('./routes/auth');
const laundryRoutes = require('./routes/laundry');
const djRoutes = require('./routes/dj');
const eventsRoutes = require('./routes/events');
const webdevRoutes = require('./routes/webdev');
const adminRoutes = require('./routes/admin');

const app = express();

app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));

app.use(cors());
app.use(express.json({ limit: '200kb' }));
app.use(express.static(path.join(__dirname, '../public')));

const bookingLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' }
});

app.get('/api', (req, res) => {
    res.json({ message: 'CedoBookings API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/laundry', bookingLimiter, laundryRoutes);
app.use('/api/dj', bookingLimiter, djRoutes);
app.use('/api/events', bookingLimiter, eventsRoutes);
app.use('/api/webdev', bookingLimiter, webdevRoutes);
app.use('/api/admin', adminRoutes);

(async () => {
    try {
        const conn = await pool.getConnection();
        console.log('✅ MySQL connected');
        conn.release();
    } catch (err) {
        console.error('❌ MySQL connection failed:', err.message);
    }
})();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));