let token = localStorage.getItem('token');
let user = JSON.parse(localStorage.getItem('user') || 'null');

let cache = { laundry: [], dj: [], tickets: [], webdev: [] };

const loginBox = document.getElementById('admin-login-box');
const adminPanel = document.getElementById('admin-panel');
const logoutLink = document.getElementById('logout-link');

function initDashboard() {
    if (token && user && user.role === 'admin') {
        loginBox.classList.add('hidden');
        adminPanel.classList.remove('hidden');
        logoutLink.classList.remove('hidden');
        refreshAll();
    } else {
        loginBox.classList.remove('hidden');
        adminPanel.classList.add('hidden');
        logoutLink.classList.add('hidden');
    }
}

initDashboard();

function refreshAll() {
    loadStats();
    loadLaundry();
    loadDj();
    loadTickets();
    loadWebdev();
}

logoutLink.addEventListener('click', function(e) {
    e.preventDefault();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '../login.html';
});

document.getElementById('admin-login-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    const msg = document.getElementById('admin-login-msg');
    msg.textContent = 'Logging in...';
    msg.style.color = 'var(--muted)';

    const email = document.getElementById('admin-email').value;
    const password = document.getElementById('admin-pass').value;

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();

        if (!res.ok) {
            msg.textContent = '❌ ' + (data.error || 'Login failed');
            msg.style.color = '#fca5a5';
            return;
        }
        if (data.user.role !== 'admin') {
            msg.textContent = '❌ Not an admin account.';
            msg.style.color = '#fca5a5';
            return;
        }

        token = data.token;
        user = data.user;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        initDashboard();
    } catch (err) {
        msg.textContent = '❌ Network error: ' + err.message;
        msg.style.color = '#fca5a5';
    }
});

function formatWa(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.startsWith('0') ? '254' + digits.slice(1) : digits;
}

function waBtn(phone, text) {
    const p = formatWa(phone);
    if (!p) return '';
    const url = `https://wa.me/${p}?text=${encodeURIComponent(text || 'Hello from CedoBookings')}`;
    return `<a href="${url}" target="_blank" class="btn btn-sm" style="background:#22c55e;color:#0f172a;">WA</a>`;
}

async function loadStats() {
    try {
        const res = await fetch('/api/admin/stats', { headers: { 'Authorization': 'Bearer ' + token } });
        const s = await res.json();
        if (!res.ok) return;
        document.getElementById('stat-laundry').textContent = s.total_laundry;
        document.getElementById('stat-dj').textContent = s.total_dj;
        document.getElementById('stat-events').textContent = s.total_events;
        document.getElementById('stat-tickets').textContent = s.total_tickets;
        const wdEl = document.getElementById('stat-webdev');
        if (wdEl) wdEl.textContent = s.total_webdev;
        document.getElementById('stat-deposits').textContent = 'KSh ' + Number(s.total_deposits_collected).toLocaleString();
        document.getElementById('stat-ticket-rev').textContent = 'KSh ' + Number(s.total_ticket_revenue).toLocaleString();
    } catch (e) { console.error(e); }
}

// ================= LAUNDRY =================
async function loadLaundry() {
    const el = document.getElementById('laundry-table');
    try {
        const res = await fetch('/api/laundry/all', { headers: { 'Authorization': 'Bearer ' + token } });
        cache.laundry = await res.json();
        renderLaundry();
    } catch (e) { el.innerHTML = `<p class="error-msg">${e.message}</p>`; }
}

function renderLaundry() {
    const el = document.getElementById('laundry-table');
    const q = (document.getElementById('global-search')?.value || '').toLowerCase();
    const rows = cache.laundry.filter(b => {
        const hay = `${b.booking_code||''} ${b.full_name||''} ${b.phone||''} ${b.mpesa_code||''} ${b.address||''} ${b.status||''}`.toLowerCase();
        return hay.includes(q);
    });
    if (rows.length === 0) { el.innerHTML = `<p class="muted">No laundry bookings found.</p>`; return; }

    const statuses = ['Pending', 'Picked Up', 'Washing', 'Ready', 'Delivered', 'Cancelled'];
    let html = `<table><thead><tr><th>Code</th><th>Customer</th><th>Details</th><th>M-Pesa</th><th>Status</th><th>Price</th><th>Save</th></tr></thead><tbody>`;
    rows.forEach(b => {
        const opts = statuses.map(s => `<option value="${s}" ${b.status === s ? 'selected' : ''}>${s}</option>`).join('');
        html += `<tr>
            <td>${b.booking_code || '#' + b.id}</td>
            <td>${b.full_name || 'Customer'}<br><small class="muted">${b.phone || ''}</small><br>${waBtn(b.phone, 'Hello ' + (b.full_name||'') + ', update on your CedoBookings laundry ' + (b.booking_code||''))}</td>
            <td>${b.clothes_kg ? b.clothes_kg + 'kg ' : ''}${b.duvet_qty ? 'Duvet x' + b.duvet_qty : ''} ${b.carpet_size ? 'Carpet ' + b.carpet_size + ' x' + b.carpet_qty : ''}<br><small class="muted">${b.ironing_items || ''}</small></td>
            <td><small>${b.mpesa_code || '-'}</small></td>
            <td><select id="status-${b.id}">${opts}</select></td>
            <td><input type="number" id="price-${b.id}" value="${b.total_price || ''}" style="width:85px;"></td>
            <td><button class="btn btn-blue btn-sm" onclick="updateLaundry(${b.id})">Save</button></td>
        </tr>`;
    });
    el.innerHTML = html + `</tbody></table>`;
}

window.updateLaundry = async function(id) {
    await fetch('/api/laundry/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({
            status: document.getElementById('status-' + id).value,
            total_price: document.getElementById('price-' + id).value
        })
    });
    loadStats(); loadLaundry();
};

// ================= DJ =================
async function loadDj() {
    const el = document.getElementById('dj-table');
    try {
        const res = await fetch('/api/dj/all', { headers: { 'Authorization': 'Bearer ' + token } });
        cache.dj = await res.json();
        renderDj();
    } catch (e) { el.innerHTML = `<p class="error-msg">${e.message}</p>`; }
}

function renderDj() {
    const el = document.getElementById('dj-table');
    const q = (document.getElementById('global-search')?.value || '').toLowerCase();
    const rows = cache.dj.filter(b => {
        const hay = `cb-dj-${b.id} ${b.client_name||''} ${b.phone||''} ${b.service_type||''} ${b.location||''} ${b.status||''}`.toLowerCase();
        return hay.includes(q);
    });
    if (rows.length === 0) { el.innerHTML = `<p class="muted">No DJ bookings found.</p>`; return; }

    const statuses = ['Requested', 'Confirmed', 'Deposit Paid', 'Completed', 'Cancelled'];
    let html = `<table><thead><tr><th>#</th><th>Client</th><th>Service &amp; Date</th><th>Budget / Start</th><th>Agreed</th><th>Deposit</th><th>Status</th><th>QR</th><th>Save</th></tr></thead><tbody>`;
    rows.forEach(b => {
        const opts = statuses.map(s => `<option value="${s}" ${b.status === s ? 'selected' : ''}>${s}</option>`).join('');
        const qr = b.qr_code ? `<a href="${b.qr_code}" target="_blank" class="btn btn-blue btn-sm">QR</a>` : '-';
        const agreed = b.agreed_price || b.estimated_price || 0;
        const balance = Math.max(0, Number(agreed) - Number(b.deposit_paid || 0));
        html += `<tr>
            <td>#${b.id}<br><small class="muted">CB-DJ-${String(b.id).padStart(3,'0')}</small></td>
            <td>${b.client_name}<br><small class="muted">${b.phone || ''}</small><br>${waBtn(b.phone, `Hi ${b.client_name}, regarding your DJ Blitz booking CB-DJ-${String(b.id).padStart(3,'0')} (${b.service_type}).`)}</td>
            <td>${b.service_type}<br><small class="muted">${b.event_date ? b.event_date.slice(0,10) : ''} ${b.preferred_time || ''}</small></td>
            <td>${b.proposed_budget ? 'Offer: KSh ' + Number(b.proposed_budget).toLocaleString() : ''}<br><small class="muted">Start: KSh ${Number(b.estimated_price).toLocaleString()}</small></td>
            <td><input type="number" id="agreed-${b.id}" value="${b.agreed_price || ''}" placeholder="Agreed" style="width:85px;"><br><small class="muted">Bal: KSh ${balance.toLocaleString()}</small></td>
            <td><input type="number" id="dep-${b.id}" value="${b.deposit_paid || 0}" style="width:75px;"></td>
            <td><select id="djstatus-${b.id}">${opts}</select></td>
            <td>${qr}</td>
            <td><button class="btn btn-primary btn-sm" onclick="updateDj(${b.id})">Save</button></td>
        </tr>`;
    });
    el.innerHTML = html + `</tbody></table>`;
}

window.updateDj = async function(id) {
    await fetch('/api/dj/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({
            status: document.getElementById('djstatus-' + id).value,
            agreed_price: document.getElementById('agreed-' + id).value || null,
            deposit_paid: document.getElementById('dep-' + id).value || 0
        })
    });
    loadStats(); loadDj();
};

// ================= WEB DEV =================
async function loadWebdev() {
    const el = document.getElementById('webdev-table');
    if (!el) return;
    try {
        const res = await fetch('/api/webdev/all', { headers: { 'Authorization': 'Bearer ' + token } });
        cache.webdev = await res.json();
        renderWebdev();
    } catch (e) { el.innerHTML = `<p class="error-msg">${e.message}</p>`; }
}

function renderWebdev() {
    const el = document.getElementById('webdev-table');
    if (!el) return;
    const q = (document.getElementById('global-search')?.value || '').toLowerCase();
    const rows = cache.webdev.filter(b => {
        const hay = `${b.booking_code||''} ${b.client_name||''} ${b.phone||''} ${b.package_type||''} ${b.status||''}`.toLowerCase();
        return hay.includes(q);
    });
    if (rows.length === 0) { el.innerHTML = `<p class="muted">No web development requests yet.</p>`; return; }

    const statuses = ['Requested', 'Quoted', 'Confirmed', 'Deposit Paid', 'In Progress', 'Delivered', 'Cancelled'];
    let html = `<table><thead><tr><th>Code</th><th>Client</th><th>Package</th><th>Details</th><th>Budget</th><th>Agreed</th><th>Deposit</th><th>Status</th><th>Save</th></tr></thead><tbody>`;
    rows.forEach(b => {
        const opts = statuses.map(s => `<option value="${s}" ${b.status === s ? 'selected' : ''}>${s}</option>`).join('');
        const agreed = b.agreed_price || 0;
        const balance = Math.max(0, Number(agreed) - Number(b.deposit_paid || 0));
        html += `<tr>
            <td>${b.booking_code || 'CB-WD-' + String(b.id).padStart(3,'0')}</td>
            <td>${b.client_name}<br><small class="muted">${b.phone || ''}</small><br>${waBtn(b.phone, `Hi ${b.client_name}, regarding your ${b.package_type} request ${b.booking_code || ''}.`)}</td>
            <td>${b.package_type}</td>
            <td style="max-width:220px;"><small>${b.project_details || ''}</small></td>
            <td>${b.proposed_budget ? 'KSh ' + Number(b.proposed_budget).toLocaleString() : '-'}</td>
            <td><input type="number" id="wd-agreed-${b.id}" value="${b.agreed_price || ''}" placeholder="Agreed" style="width:85px;"><br><small class="muted">Bal: KSh ${balance.toLocaleString()}</small></td>
            <td><input type="number" id="wd-dep-${b.id}" value="${b.deposit_paid || 0}" style="width:75px;"></td>
            <td><select id="wdstatus-${b.id}">${opts}</select></td>
            <td><button class="btn btn-primary btn-sm" onclick="updateWebdev(${b.id})">Save</button></td>
        </tr>`;
    });
    el.innerHTML = html + `</tbody></table>`;
}

window.updateWebdev = async function(id) {
    await fetch('/api/webdev/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({
            status: document.getElementById('wdstatus-' + id).value,
            agreed_price: document.getElementById('wd-agreed-' + id).value || null,
            deposit_paid: document.getElementById('wd-dep-' + id).value || 0
        })
    });
    loadStats(); loadWebdev();
};

// ================= CREATE EVENT =================
document.getElementById('create-event-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    const msg = document.getElementById('ev-msg');
    msg.textContent = 'Creating event...';
    msg.style.color = 'var(--muted)';

    const ticket_types = [];
    if (document.getElementById('tt1-name').value) {
        ticket_types.push({
            name: document.getElementById('tt1-name').value,
            price: Number(document.getElementById('tt1-price').value),
            quantity_available: Number(document.getElementById('tt1-qty').value)
        });
    }
    if (document.getElementById('tt2-name').value) {
        ticket_types.push({
            name: document.getElementById('tt2-name').value,
            price: Number(document.getElementById('tt2-price').value),
            quantity_available: Number(document.getElementById('tt2-qty').value)
        });
    }

    const payload = {
        title: document.getElementById('ev-title').value,
        venue: document.getElementById('ev-venue').value,
        event_date: document.getElementById('ev-date').value,
        start_time: document.getElementById('ev-time').value,
        payment_number: document.getElementById('ev-payment').value,
        payment_instructions: document.getElementById('ev-instr').value,
        description: document.getElementById('ev-desc').value,
        ticket_types
    };

    try {
        const res = await fetch('/api/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
            msg.textContent = '❌ ' + data.error;
            msg.style.color = '#fca5a5';
            return;
        }
        msg.textContent = '✅ Event created!';
        msg.style.color = '#86efac';
        this.reset();
        loadStats();
    } catch (err) {
        msg.textContent = '❌ ' + err.message;
        msg.style.color = '#fca5a5';
    }
});

// ================= TICKETS =================
async function loadTickets() {
    const el = document.getElementById('tickets-table');
    try {
        const res = await fetch('/api/events/tickets/all', { headers: { 'Authorization': 'Bearer ' + token } });
        cache.tickets = await res.json();
        renderTickets();
    } catch (e) { el.innerHTML = `<p class="error-msg">${e.message}</p>`; }
}

function renderTickets() {
    const el = document.getElementById('tickets-table');
    const q = (document.getElementById('global-search')?.value || '').toLowerCase();
    const rows = cache.tickets.filter(t => {
        const hay = `${t.ticket_code||''} ${t.buyer_name||''} ${t.buyer_phone||''} ${t.mpesa_code||''} ${t.event_title||''} ${t.status||''}`.toLowerCase();
        return hay.includes(q);
    });
    if (rows.length === 0) { el.innerHTML = `<p class="muted">No tickets sold yet.</p>`; return; }

    const statuses = ['Pending Verification', 'Valid', 'Checked In', 'Cancelled'];
    let html = `<table><thead><tr>
        <th>Code</th><th>Event</th><th>Buyer</th><th>Tier / Qty</th>
        <th>Expected</th><th>M-Pesa Code</th><th>Actual Paid (Admin)</th>
        <th>Status</th><th>QR</th><th>Verify Payment</th>
    </tr></thead><tbody>`;

    rows.forEach(t => {
        const opts = statuses.map(s => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${s}</option>`).join('');
        const qr = t.qr_code ? `<a href="${t.qr_code}" target="_blank" class="btn btn-blue btn-sm">QR</a>` : '-';
        const isPending = t.status === 'Pending Verification';

        const actualInput = isPending
            ? `<input type="number" id="actual-${t.id}" placeholder="Actual KSh" value="${Number(t.total_paid)}" style="width:90px;">`
            : `<span class="muted">Verified</span>`;

        const verifyControls = isPending
            ? `<button class="btn btn-primary btn-sm" onclick="verifyTicket(${t.id}, 'Valid')">✅ Confirm</button>
               <button class="btn btn-danger btn-sm" style="margin-top:4px;" onclick="verifyTicket(${t.id}, 'Cancelled')">❌ Reject</button>`
            : `<select id="tstatus-${t.id}">${opts}</select>
               <button class="btn btn-blue btn-sm" style="margin-top:4px;" onclick="updateTicket(${t.id})">Save</button>`;

        html += `<tr>
            <td>${t.ticket_code}</td>
            <td>${t.event_title}</td>
            <td>${t.buyer_name}<br><small class="muted">${t.buyer_phone}</small><br>${waBtn(t.buyer_phone, `Hi ${t.buyer_name}, your CedoBookings ticket ${t.ticket_code} for ${t.event_title}.`)}</td>
            <td>${t.ticket_type_name} x${t.quantity}</td>
            <td><strong>KSh ${Number(t.total_paid).toLocaleString()}</strong></td>
            <td><code>${t.mpesa_code}</code></td>
            <td>${actualInput}</td>
            <td><span class="badge ${t.status === 'Valid' || t.status === 'Checked In' ? 'badge-done' : t.status === 'Cancelled' ? 'badge-cancel' : 'badge-pending'}">${t.status}</span></td>
            <td>${qr}</td>
            <td>${verifyControls}</td>
        </tr>`;
    });
    el.innerHTML = html + `</tbody></table>`;
}

window.updateTicket = async function(id) {
    await fetch('/api/events/tickets/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ status: document.getElementById('tstatus-' + id).value })
    });
    loadStats(); loadTickets();
};

window.verifyTicket = async function(id, action) {
    let actual_amount = null;
    if (action === 'Valid') {
        const input = document.getElementById('actual-' + id);
        actual_amount = Number(input.value);
        if (!actual_amount || actual_amount <= 0) {
            alert('Enter the actual amount seen on M-Pesa before confirming.');
            return;
        }
    }

    const res = await fetch('/api/events/tickets/' + id + '/verify', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ action, actual_amount })
    });
    const data = await res.json();
    if (!res.ok) {
        alert('❌ ' + (data.error || 'Verification failed'));
        return;
    }
    loadStats();
    loadTickets();
};

// ================= QUICK TICKET CHECK-IN =================
window.quickTicketAction = async function() {
    const input = document.getElementById('quick-ticket-input').value.trim();
    const action = document.getElementById('quick-ticket-action').value;
    const msg = document.getElementById('quick-ticket-msg');

    if (!input) {
        msg.textContent = 'Enter a ticket code or M-Pesa code first.';
        msg.style.color = '#fca5a5';
        return;
    }

    const match = cache.tickets.find(t =>
        (t.ticket_code || '').toUpperCase() === input.toUpperCase() ||
        (t.mpesa_code || '').toUpperCase() === input.toUpperCase()
    );

    if (!match) {
        msg.textContent = '❌ No ticket found for "' + input + '"';
        msg.style.color = '#fca5a5';
        return;
    }

    await fetch('/api/events/tickets/' + match.id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ status: action })
    });

    msg.textContent = `✅ Ticket ${match.ticket_code} marked as "${action}"`;
    msg.style.color = '#86efac';
    document.getElementById('quick-ticket-input').value = '';
    loadStats();
    loadTickets();
};

// ================= SEARCH & CSV =================
window.applySearch = function() {
    renderLaundry();
    renderDj();
    renderTickets();
    renderWebdev();
};

window.exportAllCsv = function() {
    const lines = [];

    lines.push('=== LAUNDRY BOOKINGS ===');
    lines.push('Code,Customer,Phone,Details,M-Pesa,Status,Total Price');
    cache.laundry.forEach(b => {
        const details = `${b.clothes_kg || 0}kg Duvet:${b.duvet_qty || 0} Carpet:${b.carpet_size || ''} x${b.carpet_qty || 0}`;
        lines.push(`"${b.booking_code || b.id}","${(b.full_name || '').replace(/"/g, '""')}","${b.phone || ''}","${details}","${b.mpesa_code || ''}","${b.status}","${b.total_price || ''}"`);
    });

    lines.push('');
    lines.push('=== DJ BOOKINGS ===');
    lines.push('ID,Code,Client,Phone,Service,Event Date,Preferred Time,Location,Starting Rate,Proposed Budget,Agreed Price,Deposit,Balance,Status');
    cache.dj.forEach(b => {
        const agreed = b.agreed_price || b.estimated_price || 0;
        const bal = Math.max(0, Number(agreed) - Number(b.deposit_paid || 0));
        lines.push(`${b.id},"CB-DJ-${String(b.id).padStart(3,'0')}","${(b.client_name || '').replace(/"/g, '""')}","${b.phone || ''}","${b.service_type}","${b.event_date ? b.event_date.slice(0,10) : ''}","${b.preferred_time || ''}","${(b.location || '').replace(/"/g, '""')}","${b.estimated_price}","${b.proposed_budget || ''}","${agreed}","${b.deposit_paid || 0}","${bal}","${b.status}"`);
    });

    lines.push('');
    lines.push('=== WEB DEV REQUESTS ===');
    lines.push('Code,Client,Phone,Package,Details,Budget,Agreed,Deposit,Balance,Status');
    cache.webdev.forEach(b => {
        const agreed = b.agreed_price || 0;
        const bal = Math.max(0, Number(agreed) - Number(b.deposit_paid || 0));
        lines.push(`"${b.booking_code || b.id}","${(b.client_name || '').replace(/"/g, '""')}","${b.phone || ''}","${b.package_type}","${(b.project_details || '').replace(/"/g, '""')}","${b.proposed_budget || ''}","${agreed}","${b.deposit_paid || 0}","${bal}","${b.status}"`);
    });

    lines.push('');
    lines.push('=== TICKETS ===');
    lines.push('Ticket Code,Event,Buyer,Phone,Tier,Qty,Total Paid,M-Pesa,Status');
    cache.tickets.forEach(t => {
        lines.push(`"${t.ticket_code}","${(t.event_title || '').replace(/"/g, '""')}","${(t.buyer_name || '').replace(/"/g, '""')}","${t.buyer_phone || ''}","${t.ticket_type_name}","${t.quantity}","${t.total_paid}","${t.mpesa_code}","${t.status}"`);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cedo-bookings-' + new Date().toISOString().slice(0,10) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
};