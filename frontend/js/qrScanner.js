// ============================================
// QR SCANNER MODULE
// ============================================
// Wraps the html5-qrcode library with a clean API.
// Used exclusively by guardDashboard.js
//
// CDN required in guard.html:
//   <script src="https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"></script>

// ============================================
// MODULE STATE
// ============================================
let _scanner       = null;   // Html5Qrcode instance
let _isScanning    = false;  // Running flag
let _onSuccess     = null;   // Callback set by caller
let _onError       = null;   // Optional error callback
let _containerId   = 'qr-reader'; // Default container element ID
let _lastScanned   = '';     // Debounce: last decoded string
let _debounceTimer = null;   // Debounce timer handle

// ============================================
// CONFIGURATION
// ============================================
const QR_CONFIG = {
  fps: 10,            // Frames per second for scanning
  qrbox: {            // Scanning box size (px)
    width:  260,
    height: 260,
  },
  aspectRatio: 1.0,   // Camera aspect ratio
  rememberLastUsedCamera: true,
  showTorchButtonIfSupported: true,   // Flashlight button on mobile
  showZoomSliderIfSupported: true,
  defaultZoomValueIfSupported: 1,
  formatsToSupport: [
    // Only scan QR codes (ignore barcodes for speed)
    0, // QR_CODE
  ],
};

// ============================================
// PUBLIC API
// ============================================

/**
 * Start the QR camera scanner.
 *
 * @param {Object}   options
 * @param {string}   [options.containerId='qr-reader'] - DOM element ID to render into
 * @param {Function} options.onScanSuccess  - Called with decoded string when QR found
 * @param {Function} [options.onScanError]  - Called with error message (optional)
 * @returns {Promise<void>}
 *
 * Usage in guardDashboard.js:
 *   await QRScanner.start({
 *     containerId: 'qrReaderBox',
 *     onScanSuccess: (decoded) => handleQRResult(decoded),
 *   });
 */
const start = async ({ containerId, onScanSuccess, onScanError } = {}) => {
  // ── Guard: don't start twice ──
  if (_isScanning) {
    console.warn('QRScanner: already running');
    return;
  }

  if (!onScanSuccess || typeof onScanSuccess !== 'function') {
    throw new Error('QRScanner.start() requires an onScanSuccess callback');
  }

  // ── Store callbacks & config ──
  _containerId = containerId || _containerId;
  _onSuccess   = onScanSuccess;
  _onError     = onScanError || null;

  // ── Verify container element exists ──
  const container = document.getElementById(_containerId);
  if (!container) {
    throw new Error(`QRScanner: element #${_containerId} not found in DOM`);
  }

  // ── Verify library is loaded ──
  if (typeof Html5Qrcode === 'undefined') {
    throw new Error(
      'html5-qrcode library not loaded. Add the CDN script tag to your HTML.'
    );
  }

  try {
    // ── Create scanner instance ──
    _scanner = new Html5Qrcode(_containerId, {
      verbose: false, // Suppress console noise
    });

    // ── Request camera list ──
    const cameras = await Html5Qrcode.getCameras();
    if (!cameras || cameras.length === 0) {
      throw new Error('No camera detected on this device');
    }

    // Prefer rear/environment camera on mobile devices
    const preferredCamera =
      cameras.find((c) =>
        c.label.toLowerCase().includes('back') ||
        c.label.toLowerCase().includes('rear') ||
        c.label.toLowerCase().includes('environment')
      ) || cameras[cameras.length - 1]; // fallback: last camera

    // ── Start scanning ──
    await _scanner.start(
      preferredCamera.id,
      QR_CONFIG,
      _handleSuccess,   // success callback
      _handleFrameError // per-frame error (not shown to user)
    );

    _isScanning = true;
    console.log(`✅ QRScanner started (camera: ${preferredCamera.label})`);

  } catch (err) {
    _isScanning = false;
    _scanner    = null;

    const msg = _friendlyError(err);
    console.error('QRScanner start error:', msg);

    // Notify caller
    if (_onError) _onError(msg);
    throw new Error(msg);
  }
};

/**
 * Stop the QR scanner and release the camera.
 * Safe to call even if scanner is not running.
 * @returns {Promise<void>}
 */
const stop = async () => {
  if (!_isScanning || !_scanner) {
    _isScanning = false;
    return;
  }

  try {
    await _scanner.stop();
    _scanner.clear(); // Remove rendered HTML from container
    console.log('⏹️  QRScanner stopped');
  } catch (err) {
    console.warn('QRScanner stop warning:', err.message);
  } finally {
    _scanner    = null;
    _isScanning = false;
    _lastScanned = '';
    clearTimeout(_debounceTimer);
  }
};

/**
 * Check whether the scanner is currently active
 * @returns {boolean}
 */
const isRunning = () => _isScanning;

/**
 * Toggle scanner on/off
 * @param {Object} startOptions - Same as start() options (used when turning on)
 * @returns {Promise<void>}
 */
const toggle = async (startOptions = {}) => {
  if (_isScanning) {
    await stop();
  } else {
    await start(startOptions);
  }
};

/**
 * Pause scanning temporarily (camera stays on, decode stops)
 * Useful to prevent re-scans while processing a result
 */
const pause = () => {
  if (_scanner && _isScanning) {
    try {
      _scanner.pause(true); // true = pause video feed too
    } catch {}
  }
};

/**
 * Resume after pause()
 */
const resume = () => {
  if (_scanner && _isScanning) {
    try {
      _scanner.resume();
    } catch {}
  }
};

// ============================================
// DECODE FROM FILE / IMAGE (offline QR reading)
// ============================================

/**
 * Decode a QR code from an uploaded image file.
 * No camera needed – useful as a fallback.
 *
 * @param {File}     imageFile       - File object from <input type="file">
 * @param {string}   [containerId]   - Temp container for Html5Qrcode
 * @returns {Promise<string>}        - Decoded QR string
 *
 * Usage:
 *   const text = await QRScanner.decodeFromFile(fileInput.files[0]);
 */
const decodeFromFile = async (imageFile, containerId = 'qr-file-reader') => {
  if (!imageFile) throw new Error('No file provided');

  // ── Ensure a temp container exists ──
  let tempContainer = document.getElementById(containerId);
  if (!tempContainer) {
    tempContainer = document.createElement('div');
    tempContainer.id = containerId;
    tempContainer.style.display = 'none';
    document.body.appendChild(tempContainer);
  }

  const fileScanner = new Html5Qrcode(containerId, { verbose: false });

  try {
    const result = await fileScanner.scanFile(imageFile, true);
    return result; // decoded string
  } catch (err) {
    throw new Error('Could not read QR code from image. Please try again.');
  } finally {
    try { fileScanner.clear(); } catch {}
  }
};

// ============================================
// INTERNAL HANDLERS
// ============================================

/**
 * Called by Html5Qrcode on every successful decode
 * Includes debounce to prevent firing multiple times for same QR
 * @param {string} decodedText
 * @param {Object} decodedResult - raw result object from library
 */
const _handleSuccess = (decodedText, decodedResult) => {
  // ── Debounce: ignore if same QR decoded within 2 seconds ──
  if (decodedText === _lastScanned) return;

  _lastScanned = decodedText;

  // Reset debounce after 2s so same QR can be scanned again later
  clearTimeout(_debounceTimer);
  _debounceTimer = setTimeout(() => {
    _lastScanned = '';
  }, 2000);

  // ── Pause scanner while we process ──
  pause();

  // ── Visual feedback ──
  _flashSuccess();

  console.log('📷 QR Decoded:', decodedText.substring(0, 60) + '...');

  // ── Notify caller ──
  if (_onSuccess) {
    try {
      _onSuccess(decodedText, decodedResult);
    } catch (callbackErr) {
      console.error('QRScanner onSuccess callback error:', callbackErr);
    }
  }
};

/**
 * Called on every frame where no QR is detected.
 * Suppress most errors – they are normal during scanning.
 * @param {string} errorMessage
 */
const _handleFrameError = (errorMessage) => {
  // Only log non-trivial errors (not "QR not found" noise)
  if (
    !errorMessage.includes('No MultiFormat Readers') &&
    !errorMessage.includes('No QR code found') &&
    !errorMessage.includes('NotFoundException')
  ) {
    console.debug('QRScanner frame:', errorMessage);
  }
};

// ============================================
// VISUAL FEEDBACK
// ============================================

/**
 * Flash the scanner container green briefly on success
 */
const _flashSuccess = () => {
  const container = document.getElementById(_containerId);
  if (!container) return;

  const original = container.style.border;
  container.style.border = '3px solid #10b981';
  container.style.transition = 'border 0.2s';

  setTimeout(() => {
    container.style.border = original;
  }, 600);
};

// ============================================
// ERROR MESSAGES
// ============================================

/**
 * Convert technical camera/permission errors into user-friendly messages
 * @param {Error|string} err
 * @returns {string}
 */
const _friendlyError = (err) => {
  const msg = (err?.message || String(err)).toLowerCase();

  if (msg.includes('permission') || msg.includes('notallowederror')) {
    return 'Camera permission denied. Please allow camera access in your browser settings.';
  }
  if (msg.includes('notfounderror') || msg.includes('no camera')) {
    return 'No camera found on this device. Use manual Booking ID entry instead.';
  }
  if (msg.includes('notreadableerror') || msg.includes('in use')) {
    return 'Camera is in use by another app. Close it and try again.';
  }
  if (msg.includes('overconstrained')) {
    return 'Camera constraints not supported. Try a different browser.';
  }
  if (msg.includes('https') || msg.includes('secure')) {
    return 'Camera requires HTTPS. Please use a secure connection.';
  }
  return err?.message || 'Failed to start camera scanner.';
};

// ============================================
// TORCH (FLASHLIGHT) CONTROL
// ============================================

/**
 * Toggle device torch/flashlight (supported on some Android browsers)
 * @returns {Promise<boolean>} true if torch is now ON
 */
const toggleTorch = async () => {
  if (!_scanner || !_isScanning) return false;
  try {
    const state = await _scanner.getRunningTrackCapabilities();
    if (state?.torch) {
      await _scanner.applyVideoConstraints({ advanced: [{ torch: !state.torch }] });
      return !state.torch;
    }
  } catch (err) {
    console.warn('Torch not supported:', err.message);
  }
  return false;
};

// ============================================
// CAMERA LIST UTILITY
// ============================================

/**
 * Get list of available cameras
 * @returns {Promise<Array<{id:string, label:string}>>}
 */
const getCameras = async () => {
  try {
    return await Html5Qrcode.getCameras();
  } catch {
    return [];
  }
};

/**
 * Switch to a specific camera while scanner is running
 * @param {string} cameraId - Camera device ID
 * @returns {Promise<void>}
 */
const switchCamera = async (cameraId) => {
  if (!_scanner || !_isScanning) return;
  try {
    await _scanner.stop();
    await _scanner.start(cameraId, QR_CONFIG, _handleSuccess, _handleFrameError);
    console.log('📷 Switched camera to:', cameraId);
  } catch (err) {
    console.error('Camera switch failed:', err.message);
    throw err;
  }
};

// ============================================
// EXPORTED NAMESPACE
// ============================================
// Attach to window so all dashboard scripts can use:
//   QRScanner.start(...)  QRScanner.stop()  etc.

window.QRScanner = {
  start,
  stop,
  pause,
  resume,
  toggle,
  isRunning,
  toggleTorch,
  getCameras,
  switchCamera,
  decodeFromFile,
};

// ============================================
// USAGE REFERENCE (for guard dashboard)
// ============================================
/*
  ── Start scanner ──────────────────────────────────────
  await QRScanner.start({
    containerId: 'qrReaderBox',
    onScanSuccess: async (decoded) => {
      await QRScanner.stop();          // stop camera first
      handleScannedQR(decoded);        // process result
    },
    onScanError: (msg) => {
      showToast(msg, 'error');
    },
  });

  ── Stop scanner ───────────────────────────────────────
  await QRScanner.stop();

  ── Pause during processing (camera stays on) ──────────
  QRScanner.pause();
  // ... do async work ...
  QRScanner.resume();

  ── Read QR from uploaded image ────────────────────────
  const input = document.getElementById('qrFileInput');
  input.addEventListener('change', async (e) => {
    try {
      const text = await QRScanner.decodeFromFile(e.target.files[0]);
      handleScannedQR(text);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  ── Check if running ───────────────────────────────────
  if (QRScanner.isRunning()) { ... }
*/