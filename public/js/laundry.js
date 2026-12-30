const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');

const authPrompt = document.getElementById('auth-prompt');
const laundryApp = document.getElementById('laundry-app');
const logoutLink = document.getElementById('logout-link');

if (!token || !user) {
    authPrompt.classList.remove('hidden');
    laundryApp.classList.add('hidden');
} else {
    authPrompt.classList.add('hidden');
    laundryApp.classList.remove('hidden');
    logoutLink.classList.remove('hidden');
    document.getElementById('welcome-text').textContent = `Logged in as ${user.full_name} (${user.email})`;
    document.getElementById('pickup_date').min = new Date().toISOString().split('T')[0];
    loadBookings();
}

logoutLink.addEventListener('click', function(e) {
    e.preventDefault();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'login.html';
});

// Live estimator
function calculateEstimate() {
    const kg = Number(document.getElementById('clothes_kg').value) || 0;
    const duvets = Number(document.getElementById('duvet_qty').value) || 0;
    const carpetSize = document.getElementById('carpet_size').value;
    const carpets = Number(document.getElementById('carpet_qty').value) || 0;
    const delivery = document.getElementById('delivery_type').value;
    const express = document.getElementById('express').checked;

    const CARPET = { Small: 250, Medium: 450, Large: 700 };
    const IRON = { Shirt: 40, Trouser: 40, Dress: 80, Suit: 150, Coat: 150 };

    let total = kg * 60 + duvets * 250;
    if (carpetSize && CARPET[carpetSize]) total += carpets * CARPET[carpetSize];

    document.querySelectorAll('.iron-qty').forEach(input => {
        const qty = Number(input.value) || 0;
        const item = input.getAttribute('data-iron');
        if (qty > 0 && IRON[item]) total += qty * IRON[item];
    });

    if (delivery === 'Pickup') total += 100;
    if (express) total += 150;

    document.getElementById('laundry-estimate').textContent = 'KSh ' + total.toLocaleString();
    return total;
}

['clothes_kg', 'duvet_qty', 'carpet_size', 'carpet_qty', 'delivery_type', 'express'].forEach(id => {
    document.getElementById(id).addEventListener('input', calculateEstimate);
    document.getElementById(id).addEventListener('change', calculateEstimate);
});
document.querySelectorAll('.iron-qty').forEach(inp => inp.addEventListener('input', calculateEstimate));

function statusStep(status) {
    const steps = ['Pending', 'Picked Up', 'Washing', 'Ready', 'Delivered'];
    const idx = steps.indexOf(status);
    const map = { 'Pending':'badge-pending', 'Picked Up':'badge-progress', 'Washing':'badge-progress', 'Ready':'badge-progress', 'Delivered':'badge-done' };
    const bar = steps.map((s, i) =>
        `<span style="font-weight:${i <= idx ? '700' : '400'}; color:${i <= idx ? 'var(--accent-2)' : 'var(--muted)'};">${s}</span>`
    ).join(' → ');
    return `<span class="badge ${map[status] || 'badge-pending'}">${status}</span><br><small>${bar}</small>`;
}

async function loadBookings() {
    const listEl = document.getElementById('bookings-list');
    try {
        const res = await fetch('/api/laundry/my', {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        const rows = await res.json();
        if (!res.ok) { listEl.innerHTML = `<p class="error-msg">${rows.error}</p>`; return; }
        if (rows.length === 0) { listEl.innerHTML = `<p class="muted">No laundry bookings yet.</p>`; return; }

        let html = `<table><thead><tr>
            <th>Code</th><th>Date</th><th>Items</th><th>Status</th><th>Total</th><th>Action</th>
        </tr></thead><tbody>`;

        rows.forEach(b => {
            const cancelBtn = b.status === 'Pending'
                ? `<button class="btn btn-danger btn-sm" onclick="cancelBooking(${b.id})">Cancel</button>`
                : '';
            html += `<tr>
                <td>${b.booking_code || '#' + b.id}</td>
                <td>${b.pickup_date ? b.pickup_date.slice(0,10) : '-'}</td>
                <td>${b.clothes_kg ? b.clothes_kg + 'kg ' : ''}${b.duvet_qty ? 'Duvet x' + b.duvet_qty + ' ' : ''}${b.carpet_size ? 'Carpet ' + b.carpet_size + ' x' + b.carpet_qty : ''}<br><small class="muted">${b.ironing_items || ''}</small></td>
                <td>${statusStep(b.status)}</td>
                <td>${b.total_price ? 'KSh ' + Number(b.total_price).toLocaleString() : 'TBD'}</td>
                <td>${cancelBtn}</td>
            </tr>`;
        });
        html += `</tbody></table>`;
        listEl.innerHTML = html;
    } catch (err) {
        listEl.innerHTML = `<p class="error-msg">Network error: ${err.message}</p>`;
    }
}

window.cancelBooking = async function(id) {
    if (!confirm('Cancel this pending booking?')) return;
    await fetch('/api/laundry/' + id, {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer ' + token }
    });
    loadBookings();
};

document.getElementById('laundry-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    const msg = document.getElementById('laundry-msg');
    msg.textContent = 'Submitting...';
    msg.style.color = 'var(--muted)';

    const ironing = {};
    document.querySelectorAll('.iron-qty').forEach(inp => {
        const q = Number(inp.value) || 0;
        if (q > 0) ironing[inp.getAttribute('data-iron')] = q;
    });

    const payload = {
        service_type: 'Clothes Wash & Fold',
        pickup_date: document.getElementById('pickup_date').value,
        delivery_type: document.getElementById('delivery_type').value,
        clothes_kg: document.getElementById('clothes_kg').value,
        duvet_qty: document.getElementById('duvet_qty').value,
        carpet_size: document.getElementById('carpet_size').value,
        carpet_qty: document.getElementById('carpet_qty').value,
        ironing_items: ironing,
        express: document.getElementById('express').checked,
        address: document.getElementById('address').value,
        notes: this.notes.value,
        mpesa_code: this.mpesa_code.value
    };

    try {
        const res = await fetch('/api/laundry', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok) {
            msg.textContent = '❌ ' + (data.error || 'Failed');
            msg.style.color = '#fca5a5';
            return;
        }

        msg.textContent = `✅ Booking ${data.booking_code} created! Estimated total: KSh ${Number(data.estimated_total).toLocaleString()}`;
        msg.style.color = '#86efac';
        this.reset();
        calculateEstimate();
        loadBookings();
    } catch (err) {
        msg.textContent = '❌ Network error: ' + err.message;
        msg.style.color = '#fca5a5';
    }
});