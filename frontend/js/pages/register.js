// ============================================
// REGISTER PAGE LOGIC
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  redirectIfLoggedIn();
  
  // Registration ONLY creates user accounts
  // Guards are staff accounts created by admin only
  selectedRole = 'user';
  
  // Disable role selection (no onclick needed anymore)
  const userBtn = document.querySelector('.role-btn[data-role="user"]');
  if (userBtn) {
    userBtn.style.pointerEvents = 'none';
    userBtn.style.opacity = '0.8';
  }

  // Set min datetime for scheduled fields
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());

  document.getElementById('registerForm').addEventListener('submit', handleRegister);
});

const handleRegister = async (e) => {
  e.preventDefault();

  // Ensure role is set
  if (!selectedRole) {
    selectedRole = 'user'; // Default to user if not set
  }

  const name            = document.getElementById('name').value.trim();
  const phone           = document.getElementById('phone').value.trim();
  const email           = document.getElementById('regEmail').value.trim();
  const vehicleNumber   = document.getElementById('vehicleNumber')?.value.trim();
  const password        = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  const btn             = document.getElementById('registerBtn');
  const errorEl         = document.getElementById('registerError');
  const errorMsg        = document.getElementById('registerErrorMsg');

  errorEl.classList.remove('show');

  // Validation
  let hasError = false;

  if (!name || name.length < 2) {
    document.getElementById('nameError').classList.add('show');
    hasError = true;
  } else {
    document.getElementById('nameError').classList.remove('show');
  }

  const emailRegex = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
  if (!email || !emailRegex.test(email)) {
    document.getElementById('regEmailError').classList.add('show');
    hasError = true;
  } else {
    document.getElementById('regEmailError').classList.remove('show');
  }

  if (!password || password.length < 6) {
    document.getElementById('regPasswordError').classList.add('show');
    hasError = true;
  } else {
    document.getElementById('regPasswordError').classList.remove('show');
  }

  if (password !== confirmPassword) {
    document.getElementById('confirmPasswordError').classList.add('show');
    hasError = true;
  } else {
    document.getElementById('confirmPasswordError').classList.remove('show');
  }

  if (hasError) return;

  btn.classList.add('loading');
  btn.disabled = true;

  try {
    // Registration ONLY creates user accounts (guards are admin-only staff)
    const payload = { name, email, password, role: 'user' };
    if (phone) payload.phone = phone;
    if (vehicleNumber) payload.vehicleNumber = vehicleNumber.toUpperCase();

    console.log('Registering new USER account with email:', email);
    const response = await AuthAPI.register(payload);

    if (response.success) {
      setAuth(response.token, response.user);
      showToast('Account created successfully! 🎉', 'success', 2000);
      setTimeout(() => redirectToDashboard(response.user.role), 1200);
    }
  } catch (error) {
    errorMsg.textContent = error.message || 'Registration failed.';
    errorEl.classList.add('show');
    showToast(error.message, 'error');
  } finally {
    btn.classList.remove('loading');
    btn.disabled = false;
  }
};