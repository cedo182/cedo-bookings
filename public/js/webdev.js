const form = document.getElementById('webdev-form');
const msgEl = document.getElementById('webdev-msg');

form.addEventListener('submit', async function(e) {
    e.preventDefault();
    msgEl.textContent = 'Sending request...';
    msgEl.style.color = 'var(--muted)';

    const payload = Object.fromEntries(new FormData(form).entries());

    try {
        const res = await fetch('/api/webdev', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok) {
            msgEl.textContent = '❌ ' + (data.error || 'Failed to submit');
            msgEl.style.color = '#fca5a5';
            return;
        }

        msgEl.innerHTML = `✅ Request <strong>${data.booking_code}</strong> sent! Base rate: KSh ${Number(data.base_price).toLocaleString()}. I will contact you via WhatsApp/phone to confirm details and final quote.`;
        msgEl.style.color = '#86efac';
        form.reset();
    } catch (err) {
        msgEl.textContent = '❌ Network error: ' + err.message;
        msgEl.style.color = '#fca5a5';
    }
});