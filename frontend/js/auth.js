// ============================================
// AUTH HELPERS
// ============================================
// Token management, role checking, redirects

// ── Store auth data after login ──
const setAuth = (token, user) => {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
};

// ── Get stored user ──
const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch { return null; }
};

// ── Get token ──
const getToken = () => localStorage.getItem('token');

// ── Clear auth on logout ──
const clearAuth = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

// ── Logout function ──
const logout = (force = false) => {
  if (!force) {
    const shouldLogout = window.confirm('Are you sure you want to log out?');
    if (!shouldLogout) return;
  }

  clearAuth();
  window.location.href = './login.html';
};

// ── Check if authenticated ──
const isAuthenticated = () => !!getToken() && !!getUser();

// ── Require specific role - redirect if not matching ──
const requireAuth = (requiredRole = null) => {
  if (!isAuthenticated()) {
    window.location.href = 'login.html';
    return false;
  }

  if (requiredRole) {
    const user = getUser();
    // Admin can access all pages
    if (user.role !== requiredRole && user.role !== 'admin') {
      redirectToDashboard(user.role);
      return false;
    }
  }

  return true;
};

// ── Redirect based on role after login ──
const redirectToDashboard = (role) => {
  const routes = {
    admin: 'admin.html',
    user:  'user.html',
    guard: 'guard.html',
  };
  window.location.href = routes[role] || 'login.html';
};

// ── Redirect if already logged in (for login/register pages) ──
const redirectIfLoggedIn = () => {
  if (isAuthenticated()) {
    const user = getUser();
    redirectToDashboard(user.role);
  }
};