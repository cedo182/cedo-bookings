const params = new URLSearchParams(window.location.search);
const code = params.get('code');

const loadingEl = document.getElementById('ticket-loading');
const errorEl = document.getElementById('ticket-error');
const cardEl = document.getElementById('ticket-card');

function showError(msg) {
    loadingEl.classList.add('hidden');
    cardEl.classList.add('hidden');
    errorEl.classList.remove('hidden');
    document.getElementById('ticket-error-msg').textContent = msg;
}

function badgeClass(status) {
    if (status === 'Valid' || status === 'Checked In') return 'badge-done';
    if (status === 'Cancelled') return 'badge-cancel';
    return 'badge-pending';
}

function statusNote(status) {
    switch (status) {
        case 'Pending Verification':
            return 'Admin is checking your M-Pesa payment against the expected amount. Do not enter until Valid.';
        case 'Valid':
            return 'Payment verified! Show this QR code at the entrance.';
        case 'Checked In':
            return 'This ticket has already been checked in at the gate.';
        case 'Cancelled':
            return 'This ticket has been cancelled (payment not confirmed or rejected).';
        default:
            return '';
    }
}

async function loadTicket() {
    if (!code) {
        showError('No ticket code was provided in the link.');
        return;
    }

    try {
        const res = await fetch('/api/events/tickets/' + encodeURIComponent(code));
        const t = await res.json();

        if (!res.ok) {
            showError(t.error || 'Ticket not found.');
            return;
        }

        loadingEl.classList.add('hidden');
        errorEl.classList.add('hidden');
        cardEl.classList.remove('hidden');

        document.getElementById('t-ev-title').textContent = t.event_title;
        document.getElementById('t-ev-meta').textContent =
            `📅 ${t.event_date ? t.event_date.slice(0, 10) : ''} ${t.start_time ? '• ' + t.start_time : ''} • 📍 ${t.venue}`;

        const badge = document.getElementById('t-status');
        badge.textContent = t.status;
        badge.className = 'badge ' + badgeClass(t.status);
        document.getElementById('t-status-note').textContent = statusNote(t.status);

        const pendingBanner = document.getElementById('pending-banner');
        const verifiedBanner = document.getElementById('verified-banner');
        const verifiedLabel = document.getElementById('t-verified-label');

        if (t.status === 'Pending Verification') {
            pendingBanner.style.display = 'block';
            verifiedBanner.classList.add('hidden');
            document.getElementById('t-expected-banner').textContent = 'KSh ' + Number(t.total_paid).toLocaleString();
            verifiedLabel.textContent = '⏳ Not Verified Yet';
            verifiedLabel.style.color = '#fde047';
        } else if (t.status === 'Valid' || t.status === 'Checked In') {
            pendingBanner.style.display = 'none';
            verifiedBanner.classList.remove('hidden');
            document.getElementById('t-verified-amt').textContent = 'KSh ' + Number(t.verified_amount || t.total_paid).toLocaleString();
            document.getElementById('t-verified-at').textContent = t.verified_at ? ('Verified on: ' + new Date(t.verified_at).toLocaleString()) : '';
            verifiedLabel.textContent = '✅ Verified';
            verifiedLabel.style.color = '#86efac';
        } else {
            pendingBanner.style.display = 'none';
            verifiedBanner.classList.add('hidden');
            verifiedLabel.textContent = '❌ Cancelled / Rejected';
            verifiedLabel.style.color = '#fca5a5';
        }

        document.getElementById('t-qr').src = t.qr_code;
        document.getElementById('t-download').href = t.qr_code;
        document.getElementById('t-code').textContent = t.ticket_code;
        document.getElementById('t-tier').textContent = t.ticket_type_name;
        document.getElementById('t-qty').textContent = t.quantity;
        document.getElementById('t-paid').textContent = 'KSh ' + Number(t.total_paid).toLocaleString();
        document.getElementById('t-mpesa').textContent = t.mpesa_code;
        document.getElementById('t-buyer').textContent = `${t.buyer_name} (${t.buyer_phone})`;
    } catch (err) {
        showError('Network error: ' + err.message);
    }
}

loadTicket();