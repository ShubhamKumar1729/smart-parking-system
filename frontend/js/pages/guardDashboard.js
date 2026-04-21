// ============================================
// GUARD DASHBOARD LOGIC
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  if (!requireAuth('guard')) return;
  initGuardDashboard();
});

// Store current validated booking
let currentBooking = null;
let qrScanner      = null;
let isScanning     = false;

const pageTitles = {
  scan:      { title: 'Check-In / Check-Out', subtitle: 'Scan QR or enter Booking ID' },
  active:    { title: 'Active Vehicles',       subtitle: 'Currently parked vehicles' },
  completed: { title: 'Completed Bookings',    subtitle: 'Recently checked out' },
};

const initGuardDashboard = async () => {
  const user = getUser();
  if (user) {
    document.getElementById('guardName').textContent   = user.name;
    document.getElementById('guardEmail').textContent  = user.email;
    document.getElementById('guardAvatar').textContent = getInitials(user.name);
  }
  await showPage('scan');
  // Auto-refresh active count every 30 seconds
  setInterval(updateActiveCount, 30000);
};

// ── Page Router ──
const showPage = async (pageName) => {
  showPageSection(pageName, pageTitles);
  switch (pageName) {
    case 'scan':      await loadGuardStats();       break;
    case 'active':    await loadActiveVehicles();   break;
    case 'completed': await loadCompletedBookings();break;
  }
};

const refreshAll = async () => {
  await loadGuardStats();
  showToast('Refreshed!', 'success', 2000);
};

// ── GUARD STATS ──
const loadGuardStats = async () => {
  try {
    const [activeRes, completedRes] = await Promise.all([
      GuardAPI.getActive(),
      GuardAPI.getCompleted({ limit: 100 }),
    ]);

    const activeCount    = activeRes.activeVehicles?.length || 0;
    const completedToday = filterToday(completedRes.completedBookings || []);
    const todayRevenue   = completedToday.reduce((sum, b) => sum + (b.totalFee || 0), 0);

    document.getElementById('gStatActive').textContent    = activeCount;
    document.getElementById('gStatCompleted').textContent = completedToday.length;
    document.getElementById('gStatRevenue').textContent   = formatCurrency(todayRevenue);
    document.getElementById('activeCount').textContent    = activeCount;
  } catch (err) {
    console.error('Guard stats error:', err.message);
  }
};

// Filter bookings completed today
const filterToday = (bookings) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return bookings.filter(b => new Date(b.actualExit) >= today);
};

const updateActiveCount = async () => {
  try {
    const res   = await GuardAPI.getActive();
    const count = res.activeVehicles?.length || 0;
    document.getElementById('activeCount').textContent = count;
    document.getElementById('gStatActive').textContent = count;
  } catch {}
};

// ── TAB SWITCH (Manual / QR) ──
const switchTab = (tab) => {
  if (tab === 'manual') {
    document.getElementById('tabManualContent').style.display = 'block';
    document.getElementById('tabScanContent').style.display   = 'none';
    document.getElementById('tabManual').className = 'btn btn-primary btn-sm';
    document.getElementById('tabScan').className   = 'btn btn-outline btn-sm';
    stopQRScanner();
  } else {
    document.getElementById('tabManualContent').style.display = 'none';
    document.getElementById('tabScanContent').style.display   = 'block';
    document.getElementById('tabManual').className = 'btn btn-outline btn-sm';
    document.getElementById('tabScan').className   = 'btn btn-primary btn-sm';
  }
  resetBookingCard();
};

// ── QR SCANNER ──
const startQRScanner = async () => {
  if (isScanning) return;

  const placeholder = document.getElementById('qrPlaceholder');
  const scanLine    = document.getElementById('scanLine');
  const startBtn    = document.getElementById('startScanBtn');
  const stopBtn     = document.getElementById('stopScanBtn');
  const viewport    = document.getElementById('qrViewport');

  placeholder.style.display = 'none';
  scanLine.style.display    = 'block';
  viewport.classList.add('scanning');
  startBtn.style.display    = 'none';
  stopBtn.style.display     = 'inline-flex';
  isScanning                = true;

  try {
    qrScanner = new Html5Qrcode('qrReader');
    await qrScanner.start(
      { facingMode: 'environment' }, // Use rear camera
      { fps: 10, qrbox: { width: 220, height: 220 } },
      // ── On successful scan ──
      async (decodedText) => {
        await stopQRScanner();
        showToast('QR Code scanned! Validating...', 'info', 2000);
        await validateFromQR(decodedText);
      },
      // ── On scan failure (silent) ──
      (error) => {}
    );
  } catch (err) {
    showToast(`Camera error: ${err.message}`, 'error');
    stopQRScanner();
  }
};

const stopQRScanner = async () => {
  if (qrScanner && isScanning) {
    try { await qrScanner.stop(); } catch {}
    qrScanner  = null;
    isScanning = false;
  }

  const placeholder = document.getElementById('qrPlaceholder');
  const scanLine    = document.getElementById('scanLine');
  const startBtn    = document.getElementById('startScanBtn');
  const stopBtn     = document.getElementById('stopScanBtn');
  const viewport    = document.getElementById('qrViewport');

  if (placeholder) placeholder.style.display = 'flex';
  if (scanLine)    scanLine.style.display    = 'none';
  if (startBtn)    startBtn.style.display    = 'inline-flex';
  if (stopBtn)     stopBtn.style.display     = 'none';
  if (viewport)    viewport.classList.remove('scanning');
};

// ── VALIDATE FROM QR DATA ──
const validateFromQR = async (qrString) => {
  try {
    const res = await GuardAPI.validate({ identifier: qrString, type: 'qr' });
    currentBooking = res.booking;
    renderBookingCard(res.booking);
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ── VALIDATE FROM BOOKING ID ──
const validateBookingId = async () => {
  const input = document.getElementById('bookingIdInput');
  const bookingId = input.value.trim().toUpperCase();

  if (!bookingId) {
    showToast('Please enter a Booking ID', 'warning');
    input.focus();
    return;
  }

  try {
    const res = await GuardAPI.validate({ identifier: bookingId, type: 'bookingId' });
    currentBooking = res.booking;
    renderBookingCard(res.booking);
  } catch (err) {
    showToast(err.message, 'error');
    resetBookingCard();
  }
};

// ── RENDER BOOKING RESULT CARD ──
const renderBookingCard = (booking) => {
  const card = document.getElementById('bookingResultCard');
  card.classList.remove('hidden');

  // Status indicator
  document.getElementById('resultStatusDot').className = `status-indicator ${booking.status}`;
  document.getElementById('resultStatus').textContent  =
    booking.status.charAt(0).toUpperCase() + booking.status.slice(1);
  document.getElementById('resultBookingId').textContent = booking.bookingId;

  // Details
  document.getElementById('resultVehicle').textContent = booking.vehicleNumber;
  document.getElementById('resultSlot').textContent    =
    `${booking.slot?.slotNumber} (${booking.slot?.floor || ''})`;
  document.getElementById('resultUser').textContent    = booking.user?.name || '–';
  document.getElementById('resultPhone').textContent   = booking.user?.phone || '–';
  document.getElementById('resultEntry').textContent   = formatDateTime(booking.scheduledEntry);
  document.getElementById('resultExit').textContent    = formatDateTime(booking.scheduledExit);

  // Reset banner
  document.getElementById('actionBanner').style.display = 'none';

  // Show/hide action buttons based on status
  const checkInBtn  = document.getElementById('checkInBtn');
  const checkOutBtn = document.getElementById('checkOutBtn');

  if (booking.canCheckIn) {
    checkInBtn.style.display  = 'inline-flex';
    checkOutBtn.style.display = 'none';
    checkInBtn.disabled       = false;
  } else if (booking.canCheckOut) {
    checkInBtn.style.display  = 'none';
    checkOutBtn.style.display = 'inline-flex';
    checkOutBtn.disabled      = false;
  } else {
    // Completed or cancelled
    checkInBtn.style.display  = 'none';
    checkOutBtn.style.display = 'none';
    document.getElementById('actionBanner').style.display = 'block';
    document.getElementById('actionBanner').innerHTML = `
      <div class="alert alert-info">
        <i class="fas fa-info-circle"></i>
        This booking is <strong>${booking.status}</strong>.
        ${booking.status === 'completed'
          ? `Fee collected: ${formatCurrency(booking.totalFee)}`
          : ''}
      </div>`;
  }
};

// ── RESET BOOKING CARD ──
const resetBookingCard = () => {
  currentBooking = null;
  document.getElementById('bookingResultCard').classList.add('hidden');
  document.getElementById('bookingIdInput').value = '';
};

// ── PERFORM CHECK-IN ──
const performCheckIn = async () => {
  if (!currentBooking) return;
  const btn = document.getElementById('checkInBtn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner" style="width:16px;height:16px;border-width:2px"></div>';

  try {
    const res = await GuardAPI.checkIn({ bookingId: currentBooking.bookingId });
    showToast(`✅ ${res.message}`, 'success', 4000);

    // Show success banner
    document.getElementById('actionBanner').style.display = 'block';
    document.getElementById('actionBanner').innerHTML = `
      <div class="action-success-banner checkin-success">
        <div class="banner-icon">🚗</div>
        <div class="banner-content">
          <div class="banner-title">Vehicle Checked In!</div>
          <div class="banner-detail">
            ${res.checkIn.vehicleNumber} → Slot ${res.checkIn.slotNumber}
            at ${formatTime(res.checkIn.entryTime)}
          </div>
        </div>
      </div>`;

    btn.style.display = 'none';
    document.getElementById('checkOutBtn').style.display = 'inline-flex';
    document.getElementById('checkOutBtn').disabled      = false;

    // Update status dot
    document.getElementById('resultStatusDot').className = 'status-indicator active';
    document.getElementById('resultStatus').textContent  = 'Active';

    // Update stats
    await updateActiveCount();
  } catch (err) {
    showToast(err.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Check In Vehicle';
  }
};

// ── PERFORM CHECK-OUT ──
const performCheckOut = async () => {
  if (!currentBooking) return;
  const btn = document.getElementById('checkOutBtn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner" style="width:16px;height:16px;border-width:2px"></div>';

  try {
    const res = await GuardAPI.checkOut({ bookingId: currentBooking.bookingId });
    showToast(`✅ ${res.message}`, 'success', 4000);

    // Show checkout success with fee
    document.getElementById('actionBanner').style.display = 'block';
    document.getElementById('actionBanner').innerHTML = `
      <div class="action-success-banner checkout-success">
        <div class="banner-icon">✅</div>
        <div class="banner-content">
          <div class="banner-title">Vehicle Checked Out!</div>
          <div class="banner-detail">
            Duration: ${res.checkOut.duration} |
            <strong>Fee: ${res.checkOut.totalFee}</strong>
          </div>
        </div>
      </div>
      <div class="fee-breakdown mt-3">
        <div class="fee-label">Total Parking Fee</div>
        <div class="fee-amount">${res.checkOut.totalFee}</div>
        <div class="fee-label" style="margin-top:.3rem">${res.checkOut.duration} @ ${res.checkOut.pricePerHour}</div>
      </div>`;

    btn.style.display = 'none';

    // Update status
    document.getElementById('resultStatusDot').className = 'status-indicator completed';
    document.getElementById('resultStatus').textContent  = 'Completed';

    // Refresh stats
    await loadGuardStats();
  } catch (err) {
    showToast(err.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sign-out-alt"></i> Check Out Vehicle';
  }
};

// ── ACTIVE VEHICLES TABLE ──
const loadActiveVehicles = async () => {
  const tbody = document.getElementById('activeVehiclesTable');
  tbody.innerHTML = loadingRow(8);

  try {
    const res = await GuardAPI.getActive();
    const vehicles = res.activeVehicles || [];

    if (!vehicles.length) {
      tbody.innerHTML = `<tr><td colspan="8">
        ${emptyState('🅿️', 'No active vehicles', 'No vehicles are currently parked')}
      </td></tr>`;
      return;
    }

    tbody.innerHTML = vehicles.map(v => `
      <tr class="active-vehicle-row">
        <td><span style="font-family:monospace;font-weight:700">${v.bookingId}</span></td>
        <td><strong>${v.vehicleNumber}</strong></td>
        <td>${v.slot?.slotNumber || '–'}</td>
        <td>${v.user?.name || '–'}<br>
          <span style="font-size:.75rem;color:var(--gray-500)">${v.user?.phone || ''}</span>
        </td>
        <td>${formatTime(v.entryTime)}</td>
        <td><span class="duration-badge">${v.durationSoFar}</span></td>
        <td style="color:var(--warning);font-weight:700">${v.estimatedFee}</td>
        <td>
          <button class="btn btn-danger btn-sm"
            onclick="quickCheckout('${v.bookingId}')">
            <i class="fas fa-sign-out-alt"></i> Checkout
          </button>
        </td>
      </tr>`).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ── QUICK CHECKOUT from active table ──
const quickCheckout = async (bookingId) => {
  if (!confirm(`Check out vehicle with booking ${bookingId}?`)) return;
  try {
    const res = await GuardAPI.checkOut({ bookingId });
    showToast(
      `✅ Checked out! Fee: ${res.checkOut.totalFee} | Duration: ${res.checkOut.duration}`,
      'success', 5000
    );
    await loadActiveVehicles();
    await updateActiveCount();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ── COMPLETED BOOKINGS TABLE ──
const loadCompletedBookings = async () => {
  const tbody = document.getElementById('completedBookingsTable');
  tbody.innerHTML = loadingRow(8);

  try {
    const res = await GuardAPI.getCompleted({ limit: 30 });
    const bookings = res.completedBookings || [];

    if (!bookings.length) {
      tbody.innerHTML = `<tr><td colspan="8">
        ${emptyState('✅', 'No completed bookings', 'Completed bookings will appear here')}
      </td></tr>`;
      return;
    }

    tbody.innerHTML = bookings.map(b => `
      <tr>
        <td><span style="font-family:monospace;font-size:.82rem">${b.bookingId}</span></td>
        <td>${b.vehicleNumber}</td>
        <td>${b.slot?.slotNumber || '–'}</td>
        <td>${b.user?.name || '–'}</td>
        <td>${formatTime(b.actualEntry)}</td>
        <td>${formatTime(b.actualExit)}</td>
        <td><span class="duration-badge">${b.duration} hrs</span></td>
        <td style="color:var(--success);font-weight:700">${formatCurrency(b.totalFee)}</td>
      </tr>`).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
};