// ============================================
// UTILITY FUNCTIONS
// ============================================
// Shared helpers used across all dashboards

// ── Clock ──
const startClock = () => {
  const el = document.getElementById('topbarTime');
  if (!el) return;
  const update = () => {
    el.textContent = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  };
  update();
  setInterval(update, 1000);
};

// ── Initials ──
const getInitials = (name = '') =>
  name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

// ── Currency ──
const formatCurrency = (amount) =>
  `₹${parseFloat(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;

// ── Date/Time ──
const formatDate = (dateStr) => {
  if (!dateStr) return '–';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
};

const formatDateTime = (dateStr) => {
  if (!dateStr) return '–';
  return new Date(dateStr).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
};

const formatTime = (dateStr) => {
  if (!dateStr) return '–';
  return new Date(dateStr).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit',
  });
};

// ── Status Badge HTML ──
const statusBadge = (status) => {
  const map = {
    pending:   'warning',
    active:    'success',
    completed: 'info',
    cancelled: 'danger',
    available:   'success',
    occupied:    'danger',
    reserved:    'warning',
    maintenance: 'gray',
  };
  return `<span class="badge badge-${map[status] || 'gray'}">${status}</span>`;
};

// ── Role Badge HTML ──
const roleBadge = (role) => {
  const map = { admin: 'purple', user: 'success', guard: 'warning' };
  const icons = { admin: '⚙️', user: '👤', guard: '🛡️' };
  return `<span class="badge badge-${map[role] || 'gray'}">${icons[role] || ''} ${role}</span>`;
};

// ── Toast Notifications ──
const showToast = (message, type = 'info', duration = 4000) => {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const icons = {
    success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️',
  };

  const titles = {
    success: 'Success', error: 'Error', warning: 'Warning', info: 'Info',
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <div class="toast-icon">${icons[type] || 'ℹ️'}</div>
    <div class="toast-body">
      <div class="toast-title">${titles[type]}</div>
      <div class="toast-message">${message}</div>
    </div>
  `;

  container.appendChild(toast);

  // Auto-remove
  setTimeout(() => {
    toast.style.animation = 'slideOutRight 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
};

// ── Modal ──
const openModal = (id) => {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('hidden');
};

const closeModal = (id) => {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('hidden');
};

// ── Sidebar Toggle ──
const toggleSidebar = () => {
  const sidebar  = document.getElementById('sidebar');
  const overlay  = document.getElementById('sidebarOverlay');
  if (!sidebar) return;
  sidebar.classList.toggle('open');
  overlay.classList.toggle('show');
};

// ── Page Section Switcher ──
const showPageSection = (pageName, pageTitles = {}) => {
  // Hide all sections
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  // Show target section
  const section = document.getElementById(`page-${pageName}`);
  if (section) section.classList.add('active');

  // Highlight nav item
  document.querySelectorAll('.nav-item').forEach(btn => {
    if (btn.getAttribute('onclick')?.includes(`'${pageName}'`)) {
      btn.classList.add('active');
    }
  });

  // Update topbar title
  if (pageTitles[pageName]) {
    const titleEl    = document.getElementById('pageTitle');
    const subtitleEl = document.getElementById('pageSubtitle');
    if (titleEl)    titleEl.textContent    = pageTitles[pageName].title;
    if (subtitleEl) subtitleEl.textContent = pageTitles[pageName].subtitle;
  }

  // Close sidebar on mobile
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
  }
};

// ── Password Toggle ──
const togglePassword = (inputId, btn) => {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  btn.innerHTML = `<i class="fas fa-eye${isHidden ? '-slash' : ''}"></i>`;
};

// ── Role Selection (auth pages) ──
let selectedRole = 'user';
const selectRole = (role, btn) => {
  selectedRole = role;
  document.querySelectorAll('.role-btn').forEach(b => {
    b.classList.remove('active', 'admin-role', 'guard-role', 'user-role');
  });
  btn.classList.add('active');
  if (role === 'admin') btn.classList.add('admin-role');
  if (role === 'guard') btn.classList.add('guard-role');

  // Show/hide vehicle field on register page
  const vehicleGroup = document.getElementById('vehicleGroup');
  if (vehicleGroup) {
    vehicleGroup.style.display = role === 'user' ? 'block' : 'none';
  }
};

// ── Empty State HTML ──
const emptyState = (icon, title, message) => `
  <div class="empty-state">
    <div class="empty-state-icon">${icon}</div>
    <h3>${title}</h3>
    <p>${message}</p>
  </div>
`;

// ── Loading Row HTML ──
const loadingRow = (cols) => `
  <tr><td colspan="${cols}">
    <div class="loading-overlay"><div class="spinner"></div></div>
  </td></tr>
`;

// ── Debounce ──
const debounce = (fn, delay = 400) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
};

// Start clock on load
document.addEventListener('DOMContentLoaded', startClock);