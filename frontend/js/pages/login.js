// ============================================
// LOGIN PAGE LOGIC
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  // Redirect if already logged in
  redirectIfLoggedIn();

  // Set default role
  selectRole('user', document.querySelector('.role-btn[data-role="user"]'));

  // Form submit listener
  document.getElementById('loginForm').addEventListener('submit', handleLogin);
});

// Handle login form submission
const handleLogin = async (e) => {
  e.preventDefault();

  const email    = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const btn      = document.getElementById('loginBtn');
  const errorEl  = document.getElementById('loginError');
  const errorMsg = document.getElementById('loginErrorMsg');

  // Hide previous error
  errorEl.classList.remove('show');

  // Basic validation
  if (!email || !password) {
    errorMsg.textContent = 'Please enter email and password.';
    errorEl.classList.add('show');
    return;
  }

  // Loading state
  btn.classList.add('loading');
  btn.disabled = true;

  try {
    const response = await AuthAPI.login({ email, password });

    if (response.success) {
      // Validate role matches selected role (optional UX check)
      if (selectedRole !== 'user' && response.user.role !== selectedRole) {
        throw new Error(`Invalid credentials for ${selectedRole} login`);
      }

      // Store auth data
      setAuth(response.token, response.user);
      showToast(`Welcome back, ${response.user.name}! 🎉`, 'success', 2000);

      // Redirect to dashboard after short delay
      setTimeout(() => redirectToDashboard(response.user.role), 1000);
    }
  } catch (error) {
    errorMsg.textContent = error.message || 'Login failed. Please try again.';
    errorEl.classList.add('show');
    showToast(error.message, 'error');
  } finally {
    btn.classList.remove('loading');
    btn.disabled = false;
  }
};