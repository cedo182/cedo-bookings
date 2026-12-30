const bcrypt = require('bcryptjs');
const pool = require('./db');

(async () => {
    const email = 'cedrickokwara@gmail.com';
    const password = 'cedo12198';
    const hash = await bcrypt.hash(password, 10);

    try {
        const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
        if (rows.length > 0) {
            await pool.query('UPDATE users SET password_hash = ?, role = ? WHERE email = ?', [hash, 'admin', email]);
            console.log('✅ Admin password updated for', email);
        } else {
            await pool.query(
                'INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
                ['Cedrick Admin', email, '0740112216', hash, 'admin']
            );
            console.log('✅ Admin user created:', email);
        }
    } catch (err) {
        console.error('❌ Error:', err.message);
    } finally {
        await pool.end();
    }
})();