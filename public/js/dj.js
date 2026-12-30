const STARTING_RATES = {
    'DJ Night': 15000,
    'DJ + MC': 20000,
    'Event Organisation': 25000
};

const serviceSelect = document.getElementById('service_type');
const rateDisplay = document.getElementById('quote-display');
const msgEl = document.getElementById('dj-msg');
const form = document.getElementById('dj-form');

// Block past dates
const dateInput = document.getElementById('event_date');
if (dateInput) dateInput.min = new Date().toISOString().split('T')[0];

serviceSelect.addEventListener('change', function() {
    const rate = STARTING_RATES[this.value] || 0;
    rateDisplay.textContent = 'From KSh ' + rate.toLocaleString();
});

form.addEventListener('submit', async function(e) {
    e.preventDefault();
    msgEl.textContent = 'Sending request...';
    msgEl.style.color = 'var(--muted)';

    const payload = Object.fromEntries(new FormData(form).entries());

    try {
        const res = await fetch('/api/dj', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok) {
            msgEl.textContent = '❌ ' + (data.error || 'Failed to book');
            msgEl.style.color = '#fca5a5';
            return;
        }

        msgEl.textContent = `✅ Booking #${data.booking_id} received! Starting rate: KSh ${Number(data.starting_rate).toLocaleString()}. DJ Blitz will contact you to negotiate and confirm.`;
        msgEl.style.color = '#86efac';
        form.reset();
        rateDisplay.textContent = 'From KSh 15,000';
    } catch (err) {
        msgEl.textContent = '❌ Network error: ' + err.message;
        msgEl.style.color = '#fca5a5';
    }
});