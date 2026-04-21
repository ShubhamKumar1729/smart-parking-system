// ============================================
// USER DASHBOARD LOGIC
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  if (!requireAuth('user')) return;
  initUserDashboard();
});

const pageTitles = {
  home:    { title: 'My Parking',      subtitle: 'Your current booking status' },
  book:    { title: 'Book a Slot',     subtitle: 'Reserve your parking space' },
  history: { title: 'Booking History', subtitle: 'All your past bookings' },
  profile: { title: 'My Profile',      subtitle: 'Manage your account' },
};

let selectedSlotId   = null;
let selectedSlotData = null;

const initUserDashboard = async () => {
  const user = getUser();
  if (user) {
    document.getElementById('userName').textContent   = user.name;
    document.getElementById('userEmail').textContent  = user.email;
    document.getElementById('userAvatar').textContent = getInitials(user.name);
  }

  // Set min date/time for booking form
  const nowStr = new Date().toISOString().slice(0, 16);
  document.getElementById('bookEntry').min = nowStr;
  document.getElementById('bookExit').min  = nowStr;

  // Listen for date changes to update fee estimate
  document.getElementById('bookEntry').addEventListener('change', updateFeeEstimate);
  document.getElementById('bookExit').addEventListener('change', updateFeeEstimate);

  // Booking form submit
  document.getElementById('bookingForm').addEventListener('submit', handleBooking);

  await showPage('home');
};

// ── Page Router ──
const showPage = async (pageName) => {
  showPageSection(pageName, pageTitles);
  switch (pageName) {
    case 'home':    await loadHomeData();       break;
    case 'book':    await loadAvailableSlots(); break;
    case 'history': await loadBookingHistory(); break;
    case 'profile': loadProfile();              break;
  }
};

// ── HOME ──
const loadHomeData = async () => {
  await Promise.all([loadActiveBooking(), loadUserStats()]);
};

const loadActiveBooking = async () => {
  const section = document.getElementById('activeBookingSection');
  section.innerHTML = '<div class="loading-overlay"><div class="spinner"></div></div>';

  try {
    const res = await BookingAPI.getMine('?status=active&limit=1');
    const active = res.bookings?.[0];

    if (active) {
      section.innerHTML = `
        <div class="active-booking-hero">
          <h3>🟢 Currently Parked</h3>
          <div class="slot-big">${active.slot?.slotNumber || '–'}</div>
          <p>${active.slot?.floor || ''} Floor • ${active.vehicleNumber}</p>
          <p style="margin-top:.5rem;font-size:.85rem">
            Checked in: ${formatDateTime(active.actualEntry)}
          </p>
        </div>
        <div class="qr-display-card mt-3">
          <h4 style="margin-bottom:.5rem">Your Booking QR</h4>
          <div class="qr-booking-id">${active.bookingId}</div>
          <div class="qr-image-wrapper">
            <img src="${active.qrCode}" alt="QR Code" />
          </div>
          <p style="font-size:.8rem;color:var(--gray-500)">
            Show to guard at exit
          </p>
          <button class="btn btn-outline btn-sm mt-3" onclick="showQRModal('${active._id}')">
            <i class="fas fa-expand"></i> View Full QR
          </button>
        </div>`;
    } else {
      // Check pending
      const pending = await BookingAPI.getMine('?status=pending&limit=1');
      const pendingBooking = pending.bookings?.[0];

      if (pendingBooking) {
        section.innerHTML = `
          <div class="no-booking-card" style="border-color:var(--warning);background:var(--warning-bg)">
            <div class="icon">⏳</div>
            <h3>Booking Pending</h3>
            <p style="margin-bottom:1rem">
              Slot <strong>${pendingBooking.slot?.slotNumber}</strong> reserved for ${pendingBooking.vehicleNumber}
            </p>
            <div class="qr-booking-id" style="margin-bottom:1rem">${pendingBooking.bookingId}</div>
            <div class="qr-image-wrapper" style="display:inline-block;margin-bottom:1rem">
              <img src="${pendingBooking.qrCode}" alt="QR Code" style="width:140px;height:140px" />
            </div>
            <p style="font-size:.8rem;color:var(--gray-600)">
              Show this QR to the guard at entry
            </p>
            <div class="d-flex gap-1 justify-center mt-3">
              <button class="btn btn-outline btn-sm" onclick="showQRModal('${pendingBooking._id}')">
                <i class="fas fa-expand"></i> View QR
              </button>
              <button class="btn btn-danger btn-sm" onclick="cancelBooking('${pendingBooking._id}')">
                <i class="fas fa-times"></i> Cancel
              </button>
            </div>
          </div>`;
      } else {
        section.innerHTML = `
          <div class="no-booking-card">
            <div class="icon">🅿️</div>
            <h3>No Active Booking</h3>
            <p>You don't have any active parking booking</p>
            <button class="btn btn-primary mt-3" onclick="showPage('book')">
              <i class="fas fa-plus"></i> Book a Slot Now
            </button>
          </div>`;
      }
    }
  } catch (err) {
    section.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
};

const loadUserStats = async () => {
  try {
    const res = await BookingAPI.getMine('?limit=100');
    const bookings = res.bookings || [];

    const total     = res.total || 0;
    const completed = bookings.filter(b => b.status === 'completed').length;
    const pending   = bookings.filter(b => b.status === 'pending').length;
    const spent     = bookings
      .filter(b => b.status === 'completed')
      .reduce((sum, b) => sum + (b.totalFee || 0), 0);

    document.getElementById('statMyTotal').textContent     = total;
    document.getElementById('statMyCompleted').textContent = completed;
    document.getElementById('statMyPending').textContent   = pending;
    document.getElementById('statMySpent').textContent     = formatCurrency(spent);
  } catch {}
};

// ── BOOKING ──
const loadAvailableSlots = async () => {
  const grid = document.getElementById('availableSlotsGrid');
  const type = document.getElementById('bookVehicleType').value;
  grid.innerHTML = '<div class="loading-overlay" style="grid-column:1/-1"><div class="spinner"></div></div>';

  selectedSlotId   = null;
  selectedSlotData = null;
  resetSlotDisplay();

  try {
    const res = await SlotAPI.getAvailable(type);
    if (!res.slots.length) {
      grid.innerHTML = `<div style="grid-column:1/-1">
        ${emptyState('🅿️', 'No slots available', 'No available slots for this vehicle type')}
      </div>`;
      return;
    }
    grid.innerHTML = res.slots.map(slot => `
      <div class="slot-option" id="slotOpt-${slot._id}" onclick="selectSlot('${slot._id}', this)">
        <div class="slot-num">${slot.slotNumber}</div>
        <div class="slot-info">${slot.floor} • ${slot.type}</div>
        <div class="slot-price">₹${slot.pricePerHour}/hr</div>
        ${slot.features?.isCovered    ? '<span style="font-size:.65rem">🏠 Covered</span>' : ''}
        ${slot.features?.hasEVCharging ? '<span style="font-size:.65rem">⚡ EV</span>' : ''}
      </div>
    `).join('');

    // Store slot data globally for fee calculation
    window._availableSlots = res.slots;
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const selectSlot = (slotId, el) => {
  document.querySelectorAll('.slot-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  selectedSlotId = slotId;

  const slot = (window._availableSlots || []).find(s => s._id === slotId);
  selectedSlotData = slot;

  if (slot) {
    document.getElementById('selectedSlotDisplay').innerHTML = `
      <div style="display:flex;align-items:center;gap:.75rem">
        <div style="width:40px;height:40px;background:var(--primary-bg);border-radius:8px;
          display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--primary)">
          ${slot.slotNumber}
        </div>
        <div style="text-align:left">
          <div style="font-weight:700;color:var(--gray-900)">${slot.slotNumber}</div>
          <div style="font-size:.75rem;color:var(--gray-500)">${slot.floor} • ₹${slot.pricePerHour}/hr</div>
        </div>
      </div>`;
    document.getElementById('selectedSlotId').value = slotId;
    updateFeeEstimate();
  }
};

const resetSlotDisplay = () => {
  document.getElementById('selectedSlotDisplay').innerHTML =
    'No slot selected. Choose from the list →';
  document.getElementById('selectedSlotId').value = '';
  document.getElementById('feeEstimate').style.display = 'none';
};

const updateFeeEstimate = () => {
  if (!selectedSlotData) return;

  const entry = document.getElementById('bookEntry').value;
  const exit  = document.getElementById('bookExit').value;
  if (!entry || !exit) return;

  const entryDate = new Date(entry);
  const exitDate  = new Date(exit);
  if (exitDate <= entryDate) return;

  const durationMs    = exitDate - entryDate;
  const durationHours = Math.max(durationMs / (1000 * 60 * 60), 1);
  const rounded       = Math.ceil(durationHours * 2) / 2;
  const fee           = rounded * selectedSlotData.pricePerHour;

  document.getElementById('feeSlot').textContent    = selectedSlotData.slotNumber;
  document.getElementById('feeDuration').textContent = `${rounded} hour${rounded > 1 ? 's' : ''}`;
  document.getElementById('feeRate').textContent     = `₹${selectedSlotData.pricePerHour}/hr`;
  document.getElementById('feeTotal').textContent    = formatCurrency(fee);
  document.getElementById('feeEstimate').style.display = 'block';
};

const handleBooking = async (e) => {
  e.preventDefault();
  const btn = document.getElementById('bookBtn');

  const vehicleNumber = document.getElementById('bookVehicle').value.trim();
  const vehicleType   = document.getElementById('bookVehicleType').value;
  const slotId        = document.getElementById('selectedSlotId').value;
  const entry         = document.getElementById('bookEntry').value;
  const exit          = document.getElementById('bookExit').value;

  if (!vehicleNumber) { showToast('Vehicle number is required', 'error'); return; }
  if (!slotId)        { showToast('Please select a parking slot', 'error'); return; }
  if (!entry || !exit){ showToast('Please select entry and exit times', 'error'); return; }
  if (new Date(exit) <= new Date(entry)) {
    showToast('Exit time must be after entry time', 'error'); return;
  }

  btn.disabled = true;
  btn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border-width:2px;margin:0 auto"></div>';

  try {
    const res = await BookingAPI.create({
      slotId,
      vehicleNumber: vehicleNumber.toUpperCase(),
      vehicleType,
      scheduledEntry: entry,
      scheduledExit:  exit,
    });

    showToast(`Booking confirmed! ID: ${res.booking.bookingId} 🎉`, 'success', 5000);

    // Show QR immediately
    showQRModal(res.booking._id, res.booking);

    // Reset form
    document.getElementById('bookingForm').reset();
    resetSlotDisplay();
    selectedSlotId = selectedSlotData = null;
    document.getElementById('feeEstimate').style.display = 'none';

    await loadAvailableSlots();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-parking"></i> Confirm Booking';
  }
};

// ── BOOKING HISTORY ──
const loadBookingHistory = async () => {
  const list   = document.getElementById('bookingHistoryList');
  const status = document.getElementById('historyFilter').value;
  list.innerHTML = '<div class="loading-overlay"><div class="spinner"></div></div>';

  try {
    const params = status ? `?status=${status}` : '';
    const res    = await BookingAPI.getMine(params);

    if (!res.bookings.length) {
      list.innerHTML = emptyState('📋', 'No bookings found', 'Your booking history will appear here');
      return;
    }

    list.innerHTML = res.bookings.map(b => `
      <div class="booking-card">
        <div class="booking-card-header">
          <span class="booking-id">${b.bookingId}</span>
          ${statusBadge(b.status)}
        </div>
        <div class="booking-card-body">
          <div class="booking-detail-row">
            <span class="detail-icon"><i class="fas fa-parking"></i></span>
            <span class="detail-label">Slot</span>
            <span class="detail-value"><strong>${b.slot?.slotNumber || '–'}</strong>
              (${b.slot?.floor || ''})</span>
          </div>
          <div class="booking-detail-row">
            <span class="detail-icon"><i class="fas fa-car"></i></span>
            <span class="detail-label">Vehicle</span>
            <span class="detail-value">${b.vehicleNumber}</span>
          </div>
          <div class="booking-detail-row">
            <span class="detail-icon"><i class="fas fa-clock"></i></span>
            <span class="detail-label">Entry</span>
            <span class="detail-value">${formatDateTime(b.scheduledEntry)}</span>
          </div>
          ${b.actualExit ? `
          <div class="booking-detail-row">
            <span class="detail-icon"><i class="fas fa-rupee-sign"></i></span>
            <span class="detail-label">Fee</span>
            <span class="detail-value" style="color:var(--success);font-weight:700">
              ${formatCurrency(b.totalFee)} (${b.duration} hrs)
            </span>
          </div>` : ''}
        </div>
        <div class="booking-card-footer">
          <span style="font-size:.8rem;color:var(--gray-500)">${formatDate(b.createdAt)}</span>
          <div class="d-flex gap-1">
            ${b.qrCode ? `<button class="btn btn-outline btn-sm" onclick="showQRModal('${b._id}')">
              <i class="fas fa-qrcode"></i> QR
            </button>` : ''}
            ${b.status === 'pending' ? `<button class="btn btn-danger btn-sm"
              onclick="cancelBooking('${b._id}')">
              <i class="fas fa-times"></i> Cancel
            </button>` : ''}
          </div>
        </div>
      </div>`).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const cancelBooking = async (bookingId) => {
  if (!confirm('Are you sure you want to cancel this booking?')) return;
  try {
    await BookingAPI.cancel(bookingId);
    showToast('Booking cancelled', 'success');
    await loadHomeData();
    await loadBookingHistory();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ── QR MODAL ──
const showQRModal = async (bookingId, bookingData = null) => {
  try {
    let booking = bookingData;
    if (!booking) {
      const res = await BookingAPI.getById(bookingId);
      booking   = res.booking;
    }

    document.getElementById('qrModalBookingId').textContent = booking.bookingId;
    document.getElementById('qrModalImage').src = booking.qrCode;
    document.getElementById('qrModalDetails').innerHTML = `
      <div class="fee-summary">
        <div class="fee-row"><span>Slot</span><strong>${booking.slot?.slotNumber || '–'}</strong></div>
        <div class="fee-row"><span>Vehicle</span><strong>${booking.vehicleNumber}</strong></div>
        <div class="fee-row"><span>Status</span>${statusBadge(booking.status)}</div>
        <div class="fee-row"><span>Entry</span>${formatDateTime(booking.scheduledEntry)}</div>
        <div class="fee-row"><span>Exit</span>${formatDateTime(booking.scheduledExit)}</div>
        ${booking.totalFee ? `<div class="fee-row total"><span>Fee Paid</span>${formatCurrency(booking.totalFee)}</div>` : ''}
      </div>`;
    openModal('qrModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const printQR = () => {
  const img = document.getElementById('qrModalImage').src;
  const id  = document.getElementById('qrModalBookingId').textContent;
  const win = window.open('', '_blank');
  win.document.write(`
    <html><head><title>QR - ${id}</title>
    <style>body{text-align:center;font-family:sans-serif;padding:2rem}
    img{width:250px}h2{margin-bottom:1rem}p{color:#666}</style></head>
    <body><h2>Smart Parking QR</h2><p>${id}</p>
    <img src="${img}" /><p>Show to guard at entry/exit</p>
    <script>window.print();window.close();</script></body></html>`);
};

// ── PROFILE ──
const loadProfile = () => {
  const user = getUser();
  if (!user) return;
  document.getElementById('profileName').value    = user.name    || '';
  document.getElementById('profileEmail').value   = user.email   || '';
  document.getElementById('profilePhone').value   = user.phone   || '';
  document.getElementById('profileVehicle').value = user.vehicleNumber || '';
};

const updateProfile = async () => {
  const name          = document.getElementById('profileName').value.trim();
  const phone         = document.getElementById('profilePhone').value.trim();
  const vehicleNumber = document.getElementById('profileVehicle').value.trim();

  try {
    const res = await AuthAPI.updateProfile({ name, phone, vehicleNumber });
    // Update stored user
    const user = getUser();
    setAuth(getToken(), { ...user, name: res.user.name, phone: res.user.phone,
      vehicleNumber: res.user.vehicleNumber });
    document.getElementById('userName').textContent   = res.user.name;
    document.getElementById('userAvatar').textContent = getInitials(res.user.name);
    showToast('Profile updated!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const changePassword = async () => {
  const current  = document.getElementById('currentPassword').value;
  const newPass  = document.getElementById('newPassword').value;
  const confirm2 = document.getElementById('confirmNewPassword').value;

  if (!current || !newPass) { showToast('All fields required', 'error'); return; }
  if (newPass !== confirm2)  { showToast('Passwords do not match', 'error'); return; }
  if (newPass.length < 6)    { showToast('Min. 6 characters', 'error'); return; }

  try {
    await AuthAPI.changePassword({ currentPassword: current, newPassword: newPass });
    showToast('Password changed! Please log in again.', 'success');
    setTimeout(logout, 2000);
  } catch (err) {
    showToast(err.message, 'error');
  }
};