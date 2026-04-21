// ============================================
// CLIENT-SIDE ROUTER
// ============================================
// Handles navigation, role-based redirects,
// page protection, and auth state management
// Used across all dashboard pages

// ============================================
// CONSTANTS
// ============================================
const TOKEN_KEY = 'parking_token';
const USER_KEY  = 'parking_user';

// Role → dashboard page mapping
const ROLE_DASHBOARD = {
  admin: '../pages/admin.html',
  user:  '../pages/user.html',
  guard: '../pages/guard.html',
};

// Pages that don't need authentication
const PUBLIC_PAGES = ['login.html', 'register.html', 'index.html'];

// ============================================
// TOKEN HELPERS
// ============================================

/**
 * Save token and user object to localStorage after login
 * @param {string} token - JWT token string
 * @param {Object} user  - User object from API response
 */
const saveAuth = (token, user) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

/**
 * Retrieve stored JWT token
 * @returns {string|null}
 */
const getToken = () => localStorage.getItem(TOKEN_KEY);

/**
 * Retrieve stored user object
 * @returns {Object|null}
 */
const getUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/**
 * Remove token and user from localStorage (logout)
 */
const clearAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

/**
 * Check whether a valid token exists
 * Does a lightweight expiry check without server round-trip
 * @returns {boolean}
 */
const isLoggedIn = () => {
  const token = getToken();
  if (!token) return false;

  try {
    // Decode JWT payload (base64url middle segment)
    const payload = JSON.parse(
      atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );

    // exp is in seconds; Date.now() is in ms
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      clearAuth(); // Token expired – clean up
      return false;
    }

    return true;
  } catch {
    // Malformed token
    clearAuth();
    return false;
  }
};

/**
 * Get role from stored user object
 * @returns {string|null}  'admin' | 'user' | 'guard' | null
 */
const getUserRole = () => {
  const user = getUser();
  return user ? user.role : null;
};

// ============================================
// REDIRECT HELPERS
// ============================================

/**
 * Redirect to the correct dashboard for the current user's role
 */
const redirectToDashboard = () => {
  const role = getUserRole();
  const destination = ROLE_DASHBOARD[role];

  if (destination) {
    window.location.href = destination;
  } else {
    // Unknown role – clear and go to login
    clearAuth();
    window.location.href = '../pages/login.html';
  }
};

/**
 * Redirect to login page (with optional return URL)
 * @param {string} [returnUrl] - URL to come back to after login
 */
const redirectToLogin = (returnUrl) => {
  if (returnUrl) {
    sessionStorage.setItem('returnUrl', returnUrl);
  }
  window.location.href = '../pages/login.html';
};

// ============================================
// ROUTE PROTECTION
// ============================================

/**
 * requireAuth – call at top of every protected page script.
 *
 * • If user is NOT logged in  → redirect to login.
 * • If allowedRole is given and user's role doesn't match → redirect to their own dashboard.
 * • Returns true when access is granted (so the caller can proceed).
 *
 * @param {string} [allowedRole] - Role string required for this page
 * @returns {boolean} true if access granted, false if redirecting
 *
 * Usage:
 *   if (!requireAuth('admin')) return;   // admin.js
 *   if (!requireAuth('guard')) return;   // guard.js
 *   if (!requireAuth('user'))  return;   // user.js
 */
const requireAuth = (allowedRole) => {
  // ── Not logged in at all ──
  if (!isLoggedIn()) {
    redirectToLogin(window.location.href);
    return false;
  }

  // ── Wrong role ──
  if (allowedRole && getUserRole() !== allowedRole) {
    // Admins are super-users; allow them everywhere
    if (getUserRole() === 'admin') return true;

    redirectToDashboard(); // Go to their own dashboard
    return false;
  }

  return true; // ✅ Access granted
};

/**
 * requireGuest – call on login / register pages.
 * If already logged in, send user to their dashboard immediately.
 */
const requireGuest = () => {
  if (isLoggedIn()) {
    redirectToDashboard();
    return false;
  }
  return true;
};

// ============================================
// LOGOUT
// ============================================

/**
 * Log out the current user.
 * Clears storage, shows optional toast, then redirects to login.
 * @param {boolean} [showMessage=true]
 */
const logout = (showMessage = true) => {
  const userName = getUser()?.name || 'User';
  clearAuth();

  if (showMessage) {
    // Brief message before redirect
    sessionStorage.setItem(
      'flashMessage',
      JSON.stringify({ text: `Goodbye, ${userName}!`, type: 'success' })
    );
  }

  window.location.href = '../pages/login.html';
};

// ============================================
// SHARED UI HELPERS
// (used by all three dashboards)
// ============================================

/**
 * Get initials from a full name (up to 2 chars)
 * @param {string} name
 * @returns {string}  e.g. "John Doe" → "JD"
 */
const getInitials = (name = '') =>
  name
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

/**
 * Format a number as Indian Rupee currency string
 * @param {number} amount
 * @returns {string}  e.g. 1250 → "₹1,250.00"
 */
const formatCurrency = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/**
 * Format a date/time string in a human-readable way
 * @param {string|Date} dateStr
 * @returns {string}
 */
const formatDateTime = (dateStr) => {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'N/A';
  }
};

/**
 * Format date only (no time)
 * @param {string|Date} dateStr
 * @returns {string}
 */
const formatDate = (dateStr) => {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'N/A';
  }
};

/**
 * Return a Bootstrap-style badge class for a booking/slot status
 * @param {string} status
 * @returns {string} CSS class name
 */
const getStatusClass = (status) => {
  const map = {
    available:  'badge-success',
    occupied:   'badge-danger',
    reserved:   'badge-warning',
    maintenance:'badge-secondary',
    pending:    'badge-warning',
    active:     'badge-success',
    completed:  'badge-info',
    cancelled:  'badge-danger',
  };
  return map[status] || 'badge-secondary';
};

// ============================================
// TOAST NOTIFICATION
// ============================================

/**
 * Show a brief toast notification at the bottom of the screen.
 * Automatically creates and removes the DOM element.
 *
 * @param {string} message   - Text to display
 * @param {string} [type]    - 'success' | 'error' | 'info' | 'warning'
 * @param {number} [duration]- ms before auto-dismiss (default 3500)
 */
const showToast = (message, type = 'info', duration = 3500) => {
  // ── Ensure container exists ──
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: 340px;
    `;
    document.body.appendChild(container);
  }

  // ── Icon map ──
  const icons = {
    success: '✅',
    error:   '❌',
    warning: '⚠️',
    info:    'ℹ️',
  };

  // ── Colour map ──
  const colours = {
    success: '#10b981',
    error:   '#ef4444',
    warning: '#f59e0b',
    info:    '#3b82f6',
  };

  // ── Build toast element ──
  const toast = document.createElement('div');
  toast.style.cssText = `
    background: #1e293b;
    color: #f1f5f9;
    border-left: 4px solid ${colours[type] || colours.info};
    border-radius: 8px;
    padding: 14px 18px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.9rem;
    box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    animation: slideIn 0.3s ease;
    cursor: pointer;
  `;
  toast.innerHTML = `
    <span style="font-size:1.1rem">${icons[type] || icons.info}</span>
    <span style="flex:1">${message}</span>
    <span style="opacity:0.5;font-size:0.75rem;cursor:pointer" 
          onclick="this.parentElement.remove()">✕</span>
  `;

  // Click anywhere on toast to dismiss
  toast.addEventListener('click', () => toast.remove());

  container.appendChild(toast);

  // Auto-remove after duration
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.4s ease';
    setTimeout(() => toast.remove(), 400);
  }, duration);
};

// ============================================
// LOADING OVERLAY
// ============================================

/**
 * Show / hide a full-screen loading spinner overlay
 * @param {boolean} show
 * @param {string}  [message]
 */
const setLoading = (show, message = 'Loading...') => {
  let overlay = document.getElementById('loadingOverlay');

  if (show) {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'loadingOverlay';
      overlay.style.cssText = `
        position: fixed; inset: 0;
        background: rgba(15,23,42,0.75);
        display: flex; flex-direction: column;
        align-items: center; justify-content: center;
        z-index: 9998; backdrop-filter: blur(3px);
      `;
      overlay.innerHTML = `
        <div style="
          width:52px; height:52px;
          border:4px solid #334155;
          border-top-color:#6366f1;
          border-radius:50%;
          animation: spin 0.8s linear infinite;
        "></div>
        <p style="color:#94a3b8;margin-top:16px;font-size:0.95rem">${message}</p>
      `;
      document.body.appendChild(overlay);
    }
  } else {
    overlay?.remove();
  }
};

// ============================================
// MODAL HELPER
// ============================================

/**
 * Open a modal by its ID
 * @param {string} modalId
 */
const openModal = (modalId) => {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    // Allow clicking backdrop to close
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal(modalId);
    }, { once: true });
  }
};

/**
 * Close a modal by its ID
 * @param {string} modalId
 */
const closeModal = (modalId) => {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.style.display = 'none';
    document.body.style.overflow = '';
  }
};

// ============================================
// SIDEBAR / PAGE NAVIGATION
// (shared pattern used by all three dashboards)
// ============================================

/**
 * Show a named content section and highlight its nav link.
 * Each dashboard uses data-page attributes on nav links.
 *
 * @param {string} pageName                - e.g. 'dashboard', 'slots'
 * @param {Object} [titles]                - { pageName: { title, subtitle } }
 */
const showPageSection = (pageName, titles = {}) => {
  // ── Hide all sections ──
  document.querySelectorAll('.page-section').forEach((sec) => {
    sec.style.display = 'none';
  });

  // ── Show target section ──
  const target = document.getElementById(`page-${pageName}`);
  if (target) target.style.display = 'block';

  // ── Update nav link active state ──
  document.querySelectorAll('.nav-link[data-page]').forEach((link) => {
    link.classList.toggle('active', link.dataset.page === pageName);
  });

  // ── Update page title / subtitle if provided ──
  const info = titles[pageName];
  if (info) {
    const titleEl    = document.getElementById('pageTitle');
    const subtitleEl = document.getElementById('pageSubtitle');
    if (titleEl)    titleEl.textContent    = info.title    || '';
    if (subtitleEl) subtitleEl.textContent = info.subtitle || '';
  }

  // ── Close sidebar on mobile ──
  const sidebar = document.getElementById('sidebar');
  if (sidebar && window.innerWidth <= 768) {
    sidebar.classList.remove('open');
  }
};

/**
 * Toggle sidebar open/close (mobile)
 */
const toggleSidebar = () => {
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.toggle('open');
};

// ============================================
// FLASH MESSAGE (login → dashboard)
// ============================================
/**
 * Display a flash message stored in sessionStorage.
 * Call once at the top of each dashboard's init function.
 */
const showFlashMessage = () => {
  try {
    const raw = sessionStorage.getItem('flashMessage');
    if (!raw) return;
    const { text, type } = JSON.parse(raw);
    sessionStorage.removeItem('flashMessage');
    // Small delay so the page renders first
    setTimeout(() => showToast(text, type, 4000), 500);
  } catch {}
};

// ============================================
// CONFIRM DIALOG
// ============================================

/**
 * Show a custom confirm dialog (replaces window.confirm)
 * @param {string}   message  - Question to show
 * @param {Function} onConfirm - Called when user clicks Yes
 * @param {string}   [title]
 */
const showConfirm = (message, onConfirm, title = 'Confirm Action') => {
  // Remove existing confirm if any
  document.getElementById('confirmModal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'confirmModal';
  modal.style.cssText = `
    position:fixed; inset:0;
    background:rgba(15,23,42,0.8);
    display:flex; align-items:center; justify-content:center;
    z-index:10000; padding:20px;
  `;
  modal.innerHTML = `
    <div style="
      background:#1e293b; border-radius:12px;
      padding:28px; max-width:420px; width:100%;
      border:1px solid #334155; text-align:center;
    ">
      <div style="font-size:2.5rem;margin-bottom:12px">⚠️</div>
      <h3 style="color:#f1f5f9;margin-bottom:8px">${title}</h3>
      <p style="color:#94a3b8;margin-bottom:24px;line-height:1.5">${message}</p>
      <div style="display:flex;gap:12px;justify-content:center">
        <button id="confirmNo"
          style="
            padding:10px 28px;border-radius:8px;border:1px solid #475569;
            background:transparent;color:#94a3b8;cursor:pointer;font-size:0.95rem
          ">
          Cancel
        </button>
        <button id="confirmYes"
          style="
            padding:10px 28px;border-radius:8px;border:none;
            background:#6366f1;color:#fff;cursor:pointer;font-size:0.95rem
          ">
          Confirm
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('confirmYes').onclick = () => {
    modal.remove();
    onConfirm();
  };
  document.getElementById('confirmNo').onclick = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
};

// ============================================
// GLOBAL KEYFRAME INJECTION
// (for spinner + slideIn animations)
// ============================================
(() => {
  if (document.getElementById('routerStyles')) return;
  const style = document.createElement('style');
  style.id = 'routerStyles';
  style.textContent = `
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    @keyframes slideIn {
      from { opacity: 0; transform: translateX(40px); }
      to   { opacity: 1; transform: translateX(0); }
    }
  `;
  document.head.appendChild(style);
})();

// ============================================
// AUTO-RUN ON PAGE LOAD
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  // Show any pending flash messages
  showFlashMessage();

  // Wire up all nav links that use data-page attribute
  document.querySelectorAll('.nav-link[data-page]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      // Each dashboard defines its own showPage() function
      if (typeof showPage === 'function') showPage(page);
    });
  });

  // Wire up sidebar toggle button
  const toggleBtn = document.getElementById('sidebarToggle');
  if (toggleBtn) toggleBtn.addEventListener('click', toggleSidebar);

  // Wire up logout buttons
  document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showConfirm(
        'Are you sure you want to log out?',
        () => logout(true),
        'Logout'
      );
    });
  });
});