// ============================================
// QR CODE GENERATION UTILITY
// ============================================
// Generates QR codes for parking bookings
// Uses 'qrcode' npm package
// Returns Base64 encoded data URL for display

const QRCode = require('qrcode');

/**
 * Generate QR Code for a booking
 * Encodes booking information as JSON in QR
 * Returns Base64 image data URL (displayable in <img> tag)
 *
 * @param {Object} bookingData - Data to encode in QR
 * @param {string} bookingData.bookingId - Unique booking ID
 * @param {string} bookingData.userId - User's MongoDB ID
 * @param {string} bookingData.slotNumber - Slot identifier
 * @param {string} bookingData.vehicleNumber - Vehicle plate
 * @returns {Promise<{qrCode: string, qrData: string}>}
 */
const generateQRCode = async (bookingData) => {
  try {
    // ── Step 1: Prepare QR data payload ──
    const qrPayload = {
      bookingId: bookingData.bookingId,
      userId: bookingData.userId,
      slotNumber: bookingData.slotNumber,
      vehicleNumber: bookingData.vehicleNumber,
      generatedAt: new Date().toISOString(),
      // Add a simple hash for basic validation
      checksum: Buffer.from(
        `${bookingData.bookingId}-${bookingData.userId}`
      ).toString('base64'),
    };

    // Convert payload to JSON string
    const qrData = JSON.stringify(qrPayload);

    // ── Step 2: QR Code generation options ──
    const qrOptions = {
      errorCorrectionLevel: 'H', // High error correction (30% damage tolerance)
      type: 'image/png',
      quality: 0.92,
      margin: 2,
      color: {
        dark: '#1a1a2e',  // Dark blue QR dots
        light: '#FFFFFF', // White background
      },
      width: 300, // QR code size in pixels
    };

    // ── Step 3: Generate QR code as Base64 Data URL ──
    // Returns: "data:image/png;base64,iVBORw0KGgo..."
    const qrCode = await QRCode.toDataURL(qrData, qrOptions);

    console.log(`✅ QR Code generated for booking: ${bookingData.bookingId}`);

    return {
      qrCode, // Base64 data URL - use as <img src="...">
      qrData, // Raw JSON string stored in DB for validation
    };

  } catch (error) {
    console.error('❌ QR Code generation failed:', error.message);
    throw new Error(`Failed to generate QR code: ${error.message}`);
  }
};

/**
 * Validate QR Code data
 * Parses QR string and verifies it's a valid booking QR
 * Used by guard to verify scanned QR codes
 *
 * @param {string} qrString - Raw QR code string (scanned or entered)
 * @returns {Object|null} - Parsed QR data or null if invalid
 */
const validateQRData = (qrString) => {
  try {
    // ── Step 1: Parse JSON string ──
    const parsed = JSON.parse(qrString);

    // ── Step 2: Check required fields exist ──
    const requiredFields = [
      'bookingId',
      'userId',
      'slotNumber',
      'vehicleNumber',
      'checksum',
    ];

    const hasAllFields = requiredFields.every(
      (field) => parsed[field] !== undefined
    );

    if (!hasAllFields) {
      return { valid: false, message: 'QR code is missing required fields' };
    }

    // ── Step 3: Verify checksum ──
    const expectedChecksum = Buffer.from(
      `${parsed.bookingId}-${parsed.userId}`
    ).toString('base64');

    if (parsed.checksum !== expectedChecksum) {
      return { valid: false, message: 'QR code checksum mismatch - possible tampering' };
    }

    // ── Step 4: Return valid result ──
    return {
      valid: true,
      bookingId: parsed.bookingId,
      userId: parsed.userId,
      slotNumber: parsed.slotNumber,
      vehicleNumber: parsed.vehicleNumber,
      generatedAt: parsed.generatedAt,
    };

  } catch (error) {
    // JSON parse failed - not a valid QR format
    return {
      valid: false,
      message: 'Invalid QR code format',
    };
  }
};

/**
 * Generate QR Code as SVG string (alternative format)
 * Useful when you need scalable vector format
 *
 * @param {string} data - String data to encode
 * @returns {Promise<string>} - SVG string
 */
const generateQRSVG = async (data) => {
  try {
    const svg = await QRCode.toString(data, {
      type: 'svg',
      errorCorrectionLevel: 'H',
      margin: 2,
    });
    return svg;
  } catch (error) {
    throw new Error(`Failed to generate QR SVG: ${error.message}`);
  }
};

module.exports = {
  generateQRCode,
  validateQRData,
  generateQRSVG,
};