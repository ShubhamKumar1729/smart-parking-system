// ============================================
// ADMIN DASHBOARD LOGIC
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  if (!requireAuth('admin')) return;
  initAdminDashboard();
});

const pageTitles = {
  dashboard: { title: 'Dashboard',       subtitle: 'Overview of all operations' },
  slots:     { title: 'Parking Slots',   subtitle: 'Manage all parking slots' },
  bookings:  { title: 'All Bookings',    subtitle: 'View and manage bookings' },
  users:     { title: 'Users & Guards',  subtitle: 'Manage registered users' },
  revenue:   { title: 'Revenue Report',  subtitle: 'Financial analytics' },
};

// Pagination state
let bookingsPage = 1;
let usersPage    = 1;

// Slot editing state
let editingSlotId = null;
let allSlots      = [];
let currentSlotFilter = '';

const initAdminDashboard = async () => {
  const user = getUser();
  if (user) {
    document.getElementById('adminName').textContent   = user.name;
    document.getElementById('adminEmail').textContent  = user.email;
    document.getElementById('adminAvatar').textContent = getInitials(user.name);
  }
  await showPage('dashboard');
};

// ── Page Router ──
const showPage = async (pageName) => {
  showPageSection(pageName, pageTitles);
  switch (pageName) {
    case 'dashboard': await loadDashboardStats(); break;
    case 'slots':     await loadSlots(); break;
    case 'bookings':  await loadAllBookings(); break;
    case 'users':     await loadUsers(); break;
    case 'revenue':   await loadRevenueReport(); break;
  }
};

const refreshAll = async () => {
  const activePage = document.querySelector('.page-section.active')?.id?.replace('page-', '');
  if (activePage) await showPage(activePage);
  showToast('Refreshed!', 'success', 2000);
};

// ── DASHBOARD STATS ──
const loadDashboardStats = async () => {
  try {
    const res = await AdminAPI.getStats();
    const { overview, bookings, revenue, recentBookings } = res.stats;

    // Slot stats
    document.getElementById('statTotalSlots').textContent    = overview.totalSlots;
    document.getElementById('statAvailable').textContent     = overview.availableSlots;
    document.getElementById('statOccupied').textContent      = overview.occupiedSlots;
    document.getElementById('statTotalBookings').textContent = bookings.total;
    document.getElementById('statTotalUsers').textContent    = overview.totalUsers;
    document.getElementById('statTotalRevenue').textContent  = formatCurrency(revenue.total);

    // Revenue cards
    document.getElementById('revTotal').textContent = formatCurrency(revenue.total);
    document.getElementById('revToday').textContent = formatCurrency(revenue.today);
    document.getElementById('revMonth').textContent = formatCurrency(revenue.thisMonth);

    // Booking status breakdown
    renderBookingStatus(bookings);

    // Recent bookings table
    renderRecentBookings(recentBookings);
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const renderBookingStatus = (bookings) => {
  const container = document.getElementById('bookingStatusList');
  const items = [
    { label: 'Pending',   value: bookings.pending,   color: 'var(--warning)' },
    { label: 'Active',    value: bookings.active,    color: 'var(--success)' },
    { label: 'Completed', value: bookings.completed, color: 'var(--info)' },
    { label: 'Cancelled', value: bookings.cancelled, color: 'var(--danger)' },
  ];

  container.innerHTML = items.map(item => {
    const pct = bookings.total ? Math.round((item.value / bookings.total) * 100) : 0;
    return `
      <div style="margin-bottom:1rem">
        <div class="d-flex justify-between mb-1">
          <span style="font-size:.875rem;font-weight:600;color:var(--gray-700)">${item.label}</span>
          <span style="font-size:.875rem;font-weight:700">${item.value}</span>
        </div>
        <div style="height:8px;background:var(--gray-100);border-radius:4px;overflow:hidden">
          <div style="height:100%;width:${pct}%;background:${item.color};
            border-radius:4px;transition:width .5s ease"></div>
        </div>
      </div>`;
  }).join('');
};

const renderRecentBookings = (bookings) => {
  const tbody = document.getElementById('recentBookingsTable');
  if (!bookings?.length) {
    tbody.innerHTML = `<tr><td colspan="5">${emptyState('🎫', 'No bookings yet', 'Bookings will appear here')}</td></tr>`;
    return;
  }
  tbody.innerHTML = bookings.map(b => `
    <tr>
      <td><span class="booking-id" style="font-family:monospace;font-size:.85rem">${b.bookingId}</span></td>
      <td>${b.user?.name || '–'}</td>
      <td>${b.slot?.slotNumber || '–'}</td>
      <td>${statusBadge(b.status)}</td>
      <td>${formatDate(b.createdAt)}</td>
    </tr>`).join('');
};

// ── SLOTS ──
const loadSlots = async () => {
  const grid = document.getElementById('slotsGrid');
  grid.innerHTML = `<div class="loading-overlay" style="grid-column:1/-1"><div class="spinner"></div></div>`;

  try {
    const params = currentSlotFilter ? `?status=${currentSlotFilter}` : '';
    const res = await SlotAPI.getAll(params);
    allSlots = res.slots;
    renderSlotsGrid(allSlots);
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const renderSlotsGrid = (slots) => {
  const grid = document.getElementById('slotsGrid');
  if (!slots.length) {
    grid.innerHTML = `<div style="grid-column:1/-1">${emptyState('🅿️', 'No slots found', 'Create parking slots to get started')}</div>`;
    return;
  }
  grid.innerHTML = slots.map(slot => `
    <div class="slot-card ${slot.status}" onclick="editSlot('${slot._id}')">
      <div class="slot-number">${slot.slotNumber}</div>
      <div class="slot-type">${slot.type}</div>
      <div style="font-size:.7rem;color:var(--gray-500);margin-top:.2rem">
        ${slot.floor} • ₹${slot.pricePerHour}/hr
      </div>
      <div class="slot-status-dot ${slot.status}"></div>
      ${slot.features?.isCovered    ? '<span style="font-size:.65rem">🏠</span>' : ''}
      ${slot.features?.hasEVCharging ? '<span style="font-size:.65rem">⚡</span>' : ''}
    </div>`).join('');
};

const filterSlots = (status, btn) => {
  currentSlotFilter = status;
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  loadSlots();
};

// ── Slot Modal ──
const openAddSlotModal = () => {
  editingSlotId = null;
  document.getElementById('slotModalTitle').textContent = '➕ Add New Slot';
  document.getElementById('slotNumber').value  = '';
  document.getElementById('slotFloor').value   = 'Ground';
  document.getElementById('slotSection').value = 'A';
  document.getElementById('slotType').value    = 'four-wheeler';
  document.getElementById('slotPrice').value   = 50;
  document.getElementById('slotStatus').value  = 'available';
  document.getElementById('featCovered').checked  = false;
  document.getElementById('featEV').checked        = false;
  document.getElementById('featHandicap').checked  = false;
  openModal('addSlotModal');
};

const editSlot = async (slotId) => {
  const slot = allSlots.find(s => s._id === slotId);
  if (!slot) return;

  editingSlotId = slotId;
  document.getElementById('slotModalTitle').textContent = `✏️ Edit Slot ${slot.slotNumber}`;
  document.getElementById('slotNumber').value  = slot.slotNumber;
  document.getElementById('slotNumber').disabled = true;
  document.getElementById('slotFloor').value   = slot.floor;
  document.getElementById('slotSection').value = slot.section;
  document.getElementById('slotType').value    = slot.type;
  document.getElementById('slotPrice').value   = slot.pricePerHour;
  document.getElementById('slotStatus').value  = slot.status;
  document.getElementById('featCovered').checked  = slot.features?.isCovered    || false;
  document.getElementById('featEV').checked        = slot.features?.hasEVCharging || false;
  document.getElementById('featHandicap').checked  = slot.features?.isHandicapped || false;
  openModal('addSlotModal');
};

const closeAddSlotModal = () => {
  document.getElementById('slotNumber').disabled = false;
  editingSlotId = null;
  closeModal('addSlotModal');
};

const saveSlot = async () => {
  const btn = document.getElementById('saveSlotBtn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border-width:2px"></div>';

  const data = {
    slotNumber:  document.getElementById('slotNumber').value.toUpperCase(),
    floor:       document.getElementById('slotFloor').value   || 'Ground',
    section:     document.getElementById('slotSection').value.toUpperCase() || 'A',
    type:        document.getElementById('slotType').value,
    pricePerHour:parseFloat(document.getElementById('slotPrice').value),
    status:      document.getElementById('slotStatus').value,
    features: {
      isCovered:     document.getElementById('featCovered').checked,
      hasEVCharging: document.getElementById('featEV').checked,
      isHandicapped: document.getElementById('featHandicap').checked,
    },
  };

  try {
    if (editingSlotId) {
      await SlotAPI.update(editingSlotId, data);
      showToast(`Slot ${data.slotNumber} updated!`, 'success');
    } else {
      if (!data.slotNumber) { showToast('Slot number is required', 'error'); return; }
      await SlotAPI.create(data);
      showToast(`Slot ${data.slotNumber} created!`, 'success');
    }
    closeAddSlotModal();
    await loadSlots();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> Save Slot';
  }
};

// ── ALL BOOKINGS ──
const loadAllBookings = async () => {
  const tbody  = document.getElementById('allBookingsTable');
  const status = document.getElementById('bookingStatusFilter').value;
  tbody.innerHTML = loadingRow(7);

  try {
    const params = `?page=${bookingsPage}&limit=15${status ? `&status=${status}` : ''}`;
    const res    = await BookingAPI.getAll(params);

    if (!res.bookings.length) {
      tbody.innerHTML = `<tr><td colspan="7">${emptyState('🎫', 'No bookings', 'No bookings found')}</td></tr>`;
    } else {
      tbody.innerHTML = res.bookings.map(b => `
        <tr>
          <td><span style="font-family:monospace;font-weight:700;font-size:.8rem">${b.bookingId}</span></td>
          <td>${b.user?.name || '–'}<br><span style="font-size:.75rem;color:var(--gray-500)">${b.user?.email || ''}</span></td>
          <td><strong>${b.slot?.slotNumber || '–'}</strong></td>
          <td>${b.vehicleNumber}</td>
          <td>${statusBadge(b.status)}</td>
          <td>${b.totalFee ? formatCurrency(b.totalFee) : '–'}</td>
          <td>${formatDate(b.createdAt)}</td>
        </tr>`).join('');
    }

    // Pagination info
    document.getElementById('bookingsPaginationInfo').textContent =
      `Page ${res.page} of ${res.totalPages} (${res.total} total)`;
    document.getElementById('bookingsPrevBtn').disabled = bookingsPage <= 1;
    document.getElementById('bookingsNextBtn').disabled = bookingsPage >= res.totalPages;
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const filterBookings = () => { bookingsPage = 1; loadAllBookings(); };
const changeBookingsPage = (dir) => { bookingsPage += dir; loadAllBookings(); };

// ── USERS ──
const loadUsers = async () => {
  const tbody  = document.getElementById('usersTable');
  const role   = document.getElementById('userRoleFilter').value;
  const search = document.getElementById('userSearch').value.trim();
  tbody.innerHTML = loadingRow(7);

  try {
    let params = `?page=${usersPage}&limit=15`;
    if (role)   params += `&role=${role}`;
    if (search) params += `&search=${encodeURIComponent(search)}`;

    const res = await AdminAPI.getUsers(params);

    if (!res.users.length) {
      tbody.innerHTML = `<tr><td colspan="7">${emptyState('👤', 'No users', 'No users found')}</td></tr>`;
    } else {
      tbody.innerHTML = res.users.map(u => `
        <tr>
          <td>
            <div class="d-flex align-center gap-1">
              <div class="profile-avatar avatar-${u.role}" style="width:34px;height:34px;font-size:.8rem">
                ${getInitials(u.name)}
              </div>
              <div>
                <div style="font-weight:600;font-size:.875rem">${u.name}</div>
              </div>
            </div>
          </td>
          <td style="font-size:.85rem">${u.email}</td>
          <td>${roleBadge(u.role)}</td>
          <td style="font-size:.85rem">${u.phone || '–'}</td>
          <td>
            <span class="badge ${u.isActive ? 'badge-success' : 'badge-danger'}">
              ${u.isActive ? 'Active' : 'Inactive'}
            </span>
          </td>
          <td style="font-size:.8rem">${formatDate(u.createdAt)}</td>
          <td>
            <div class="action-btns">
              <button class="btn-icon ${u.isActive ? 'delete' : 'view'}"
                onclick="toggleUserStatus('${u._id}', ${u.isActive})"
                title="${u.isActive ? 'Deactivate' : 'Activate'}">
                <i class="fas fa-${u.isActive ? 'ban' : 'check'}"></i>
              </button>
            </div>
          </td>
        </tr>`).join('');
    }

    document.getElementById('usersPaginationInfo').textContent =
      `Page ${res.page} of ${res.totalPages} (${res.total} total)`;
    document.getElementById('usersPrevBtn').disabled = usersPage <= 1;
    document.getElementById('usersNextBtn').disabled = usersPage >= res.totalPages;
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const filterUsers  = () => { usersPage = 1; loadUsers(); };
const changeUsersPage = (dir) => { usersPage += dir; loadUsers(); };
const searchUsers  = debounce(() => { usersPage = 1; loadUsers(); }, 500);

const toggleUserStatus = async (userId, isCurrentlyActive) => {
  try {
    await AdminAPI.updateUser(userId, { isActive: !isCurrentlyActive });
    showToast(`User ${isCurrentlyActive ? 'deactivated' : 'activated'}`, 'success');
    loadUsers();
  } catch (err) { showToast(err.message, 'error'); }
};

// ── CREATE USER MODAL ──
const openCreateUserModal  = () => openModal('createUserModal');
const closeCreateUserModal = () => closeModal('createUserModal');

const createUser = async () => {
  const name     = document.getElementById('newUserName').value.trim();
  const role     = document.getElementById('newUserRole').value;
  const email    = document.getElementById('newUserEmail').value.trim();
  const password = document.getElementById('newUserPassword').value;
  const phone    = document.getElementById('newUserPhone').value.trim();

  if (!name || !email || !password) {
    showToast('Name, email and password are required', 'error'); return;
  }

  try {
    await AdminAPI.createUser({ name, email, password, role, phone });
    showToast(`${role} account created!`, 'success');
    closeCreateUserModal();
    loadUsers();
  } catch (err) { showToast(err.message, 'error'); }
};

// ── REVENUE REPORT ──
const loadRevenueReport = async () => {
  const container = document.getElementById('revenueTable');
  const period    = document.getElementById('revenuePeriod').value;
  container.innerHTML = '<div class="loading-overlay"><div class="spinner"></div></div>';

  try {
    const res  = await AdminAPI.getRevenue(period);
    const data = res.revenueData;

    if (!data.length) {
      container.innerHTML = emptyState('💹', 'No revenue data', 'Complete some bookings first');
      return;
    }

    container.innerHTML = `
      <div class="table-wrapper">
        <table class="table">
          <thead>
            <tr>
              <th>Period</th>
              <th>Bookings</th>
              <th>Revenue</th>
              <th>Avg. Fee</th>
            </tr>
          </thead>
          <tbody>
            ${data.map(d => `
              <tr>
                <td><strong>${d._id}</strong></td>
                <td>${d.bookings}</td>
                <td style="color:var(--success);font-weight:700">${formatCurrency(d.revenue)}</td>
                <td>${formatCurrency(d.avgFee)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } catch (err) {
    showToast(err.message, 'error');
  }
};