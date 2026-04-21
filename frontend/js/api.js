// ============================================
// API WRAPPER
// ============================================
// Centralized fetch wrapper for all API calls
// Automatically attaches JWT token headers
// Handles errors consistently

const BASE_URL = 'http://127.0.0.1:4000/api';

// ── Core Request Function ──
const apiRequest = async (endpoint, method = 'GET', body = null) => {
  const token = localStorage.getItem('token');

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const config = { method, headers };
  if (body) config.body = JSON.stringify(body);

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, config);
    const data = await response.json();

    if (!response.ok) {
      // Handle token expiry
      if (response.status === 401) {
        localStorage.clear();
        window.location.href = 'login.html';
        return;
      }
      throw new Error(data.message || `HTTP ${response.status}`);
    }

    return data;
  } catch (error) {
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('Cannot connect to server. Make sure backend is running.');
    }
    throw error;
  }
};

// ── Auth API ──
const AuthAPI = {
  register: (data)   => apiRequest('/auth/register', 'POST', data),
  login:    (data)   => apiRequest('/auth/login', 'POST', data),
  getMe:    ()       => apiRequest('/auth/me'),
  updateProfile: (d) => apiRequest('/auth/updateprofile', 'PUT', d),
  changePassword:(d) => apiRequest('/auth/changepassword', 'PUT', d),
};

// ── Slots API ──
const SlotAPI = {
  getAll:       (params = '') => apiRequest(`/slots${params}`),
  getAvailable: (type = '')   => apiRequest(`/slots/available${type ? `?type=${type}` : ''}`),
  getById:      (id)          => apiRequest(`/slots/${id}`),
  autoAssign:   (type)        => apiRequest(`/slots/auto-assign?vehicleType=${type}`),
  create:       (data)        => apiRequest('/slots', 'POST', data),
  update:       (id, data)    => apiRequest(`/slots/${id}`, 'PUT', data),
  delete:       (id)          => apiRequest(`/slots/${id}`, 'DELETE'),
};

// ── Bookings API ──
const BookingAPI = {
  create:    (data)           => apiRequest('/bookings', 'POST', data),
  getMine:   (params = '')    => apiRequest(`/bookings/my${params}`),
  getById:   (id)             => apiRequest(`/bookings/${id}`),
  getAll:    (params = '')    => apiRequest(`/bookings${params}`),
  cancel:    (id)             => apiRequest(`/bookings/${id}/cancel`, 'PUT'),
};

// ── Guard API ──
const GuardAPI = {
  validate:     (data)        => apiRequest('/guard/validate', 'POST', data),
  checkIn:      (data)        => apiRequest('/guard/checkin', 'POST', data),
  checkOut:     (data)        => apiRequest('/guard/checkout', 'POST', data),
  getActive:    ()            => apiRequest('/guard/active'),
  getCompleted: (params = '') => {
    const q = params.limit ? `?limit=${params.limit}` : '';
    return apiRequest(`/guard/completed${q}`);
  },
};

// ── Admin API ──
const AdminAPI = {
  getStats:    ()             => apiRequest('/admin/stats'),
  getRevenue:  (period)       => apiRequest(`/admin/revenue?period=${period}`),
  getUsers:    (params = '')  => apiRequest(`/admin/users${params}`),
  getUserById: (id)           => apiRequest(`/admin/users/${id}`),
  createUser:  (data)         => apiRequest('/admin/users', 'POST', data),
  updateUser:  (id, data)     => apiRequest(`/admin/users/${id}`, 'PUT', data),
  deleteUser:  (id)           => apiRequest(`/admin/users/${id}`, 'DELETE'),
};