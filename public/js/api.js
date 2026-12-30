const API_BASE = '/api';

function authHeaders() {
    const token = localStorage.getItem('token');
    return {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': 'Bearer ' + token } : {})
    };
}

function showToast(message, isError = false) {
    let toast = document.getElementById('cedo-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'cedo-toast';
        toast.style.cssText = `
            position: fixed; bottom: 1.25rem; right: 1.25rem; z-index: 999;
            background: #1e293b; color: #f8fafc; padding: 0.75rem 1.2rem;
            border-radius: 8px; border: 1px solid #eab308;
            box-shadow: 0 8px 24px rgba(0,0,0,0.4); font-weight: 600;
            transition: opacity 0.25s; max-width: 320px;
        `;
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.borderColor = isError ? '#ef4444' : '#22c55e';
    toast.style.opacity = '1';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 3500);
}