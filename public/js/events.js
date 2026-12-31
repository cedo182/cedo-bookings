let allEvents = [];

async function loadEvents() {
    const el = document.getElementById('events-list');
    try {
        const res = await fetch('/api/events');
        allEvents = await res.json();

        if (!Array.isArray(allEvents) || allEvents.length === 0) {
            el.innerHTML = `<div class="card"><p class="muted">No upcoming events yet. Check back soon!</p></div>`;
            return;
        }

        let html = '';
        allEvents.forEach(ev => {
            let tiersHtml = '';
            (ev.ticket_types || []).forEach(t => {
                tiersHtml += `<li style="margin-bottom:0.25rem;">
                    <strong>${t.name}</strong> — KSh ${Number(t.price).toLocaleString()}
                    <span class="muted">(${t.remaining} left)</span>
                </li>`;
            });

            html += `
                <div class="card">
                    <h3>${ev.title}</h3>
                    <p class="muted">📅 ${ev.event_date ? ev.event_date.slice(0,10) : ''} ${ev.start_time ? '• ' + ev.start_time : ''} • 📍 ${ev.venue}</p>
                    <p style="margin:0.75rem 0;">${ev.description || ''}</p>
                    <div style="margin-bottom:1rem;">
                        <strong>Ticket Tiers:</strong>
                        <ul style="list-style:none; padding-top:0.35rem;">${tiersHtml || '<li class="muted">No tiers set</li>'}</ul>
                    </div>
                    <button class="btn btn-primary" onclick="openBuyModal(${ev.id})">Buy Ticket</button>
                </div>
            `;
        });
        el.innerHTML = html;
    } catch (err) {
        el.innerHTML = `<p class="error-msg">Failed to load events: ${err.message}</p>`;
    }
}

loadEvents();

window.findTicket = async function() {
    const q = document.getElementById('find-ticket-input').value.trim();
    const msg = document.getElementById('find-ticket-msg');
    if (!q) { msg.textContent = 'Enter a ticket code or phone number.'; return; }
    msg.textContent = 'Searching...';
    try {
        const res = await fetch('/api/events/find-ticket?q=' + encodeURIComponent(q));
        const rows = await res.json();
        if (!res.ok) { msg.textContent = '❌ ' + (rows.error || 'Not found'); return; }
        if (rows.length === 0) { msg.textContent = '❌ No ticket found for that code/phone.'; return; }
        window.location.href = 'ticket.html?code=' + encodeURIComponent(rows[0].ticket_code);
    } catch (e) { msg.textContent = '❌ ' + e.message; }
};

// Host event form
document.getElementById('host-event-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    const msg = document.getElementById('he-msg');
    msg.textContent = 'Submitting...';
    msg.style.color = 'var(--muted)';

    const payload = {
        title: document.getElementById('he-title').value,
        venue: document.getElementById('he-venue').value,
        event_date: document.getElementById('he-date').value,
        start_time: document.getElementById('he-time').value,
        organizer_name: document.getElementById('he-org').value,
        organizer_phone: document.getElementById('he-phone').value,
        description: document.getElementById('he-desc').value,
        listing_mpesa_code: document.getElementById('he-mpesa').value,
        ticket_types: [{ name: 'Regular', price: 500, quantity_available: 100 }]
    };

    try {
        const res = await fetch('/api/events/request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) { msg.textContent = '❌ ' + data.error; msg.style.color = '#fca5a5'; return; }
        msg.textContent = '✅ ' + data.message;
        msg.style.color = '#86efac';
        this.reset();
    } catch (err) {
        msg.textContent = '❌ ' + err.message;
        msg.style.color = '#fca5a5';
    }
});

window.openBuyModal = function(eventId) {
    const ev = allEvents.find(e => e.id === eventId);
    if (!ev) return;

    document.getElementById('buy-event-id').value = ev.id;
    document.getElementById('modal-event-title').textContent = '🎟 ' + ev.title;
    document.getElementById('modal-payment-info').textContent = `${ev.event_date.slice(0,10)} • ${ev.venue}`;

    const payNum = ev.payment_number || '0740112216 - Pochi la Biashara';
    const payInst = ev.payment_instructions || `Send payment via M-Pesa to ${payNum} and enter the transaction code.`;
    document.getElementById('payment-prompt-text').textContent = payInst;

    const select = document.getElementById('buy-ticket-type');
    select.innerHTML = (ev.ticket_types || []).map(t =>
        `<option value="${t.id}" data-price="${t.price}" data-remaining="${t.remaining}">${t.name} — KSh ${Number(t.price).toLocaleString()} (${t.remaining} left)</option>`
    ).join('');

    document.getElementById('buy-qty').value = 1;
    updateTotal();
    document.getElementById('buy-ticket-form').classList.remove('hidden');
    document.getElementById('buy-msg').textContent = '';
    document.getElementById('ticket-modal').classList.remove('hidden');
};

window.closeModal = function() {
    document.getElementById('ticket-modal').classList.add('hidden');
};

function updateTotal() {
    const select = document.getElementById('buy-ticket-type');
    const opt = select.options[select.selectedIndex];
    if (!opt) return;
    const price = Number(opt.getAttribute('data-price')) || 0;
    const qty = Number(document.getElementById('buy-qty').value) || 1;
    document.getElementById('buy-total').value = 'KSh ' + (price * qty).toLocaleString();
}

document.getElementById('buy-ticket-type').addEventListener('change', updateTotal);
document.getElementById('buy-qty').addEventListener('input', updateTotal);

document.getElementById('buy-ticket-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    const msg = document.getElementById('buy-msg');
    msg.textContent = 'Submitting...';
    msg.style.color = 'var(--muted)';

    const eventId = document.getElementById('buy-event-id').value;
    const payload = {
        ticket_type_id: document.getElementById('buy-ticket-type').value,
        buyer_name: document.getElementById('buy-name').value,
        buyer_phone: document.getElementById('buy-phone').value,
        buyer_email: document.getElementById('buy-email').value,
        quantity: Number(document.getElementById('buy-qty').value),
        mpesa_code: document.getElementById('buy-mpesa').value
    };

    try {
        const res = await fetch(`/api/events/${eventId}/tickets`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
            msg.textContent = '❌ ' + (data.error || 'Failed to buy ticket');
            msg.style.color = '#fca5a5';
            return;
        }
        window.location.href = 'ticket.html?code=' + encodeURIComponent(data.ticket_code);
    } catch (err) {
        msg.textContent = '❌ Network error: ' + err.message;
        msg.style.color = '#fca5a5';
    }
});