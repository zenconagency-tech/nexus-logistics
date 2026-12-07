window.NexusApp = (function() {
  const API_BASE = window.location.origin;
  const STORAGE_KEY = 'nexus_db';
  const ADMIN_KEY = 'nexus_admin';
  const SESSION_KEY = 'nexus_admin_session';
  const SESSION_TIMEOUT_KEY = 'nexus_session_expiry';
  const PRICING_KEY = 'nexus_pricing';
  const ENT_PRICING_KEY = 'nexus_enterprise_pricing';
  const SITE_KEY = 'nexus_site';
  const SESSION_DURATION_MS = 30 * 60 * 1000;

  const DEFAULT_ADMIN = { username: 'admin', password: 'admin123' };

  const DEFAULT_DB = {
    "NX-84729104": {
      tracking_id: "NX-84729104", status: "transit", service_tier: "Express Priority",
      estimated_delivery: "June 02, 2026 by 6:00 PM", route: "JFK → LAX",
      origin: "New York, NY", destination: "Los Angeles, CA", sender_name: "Northstar Supply Co.", sender_location: "New York, NY", recipient_name: "Ava Thompson", recipient_email: "ava.thompson@example.com", recipient_phone: "+1 212 555 0148", weight: 3.2,
      history: {
        created:  { time: "May 28 • 10:00 AM", desc: "Sender generated package metadata and delivery sheets." },
        pickup:   { time: "May 29 • 2:30 PM",  desc: "Package physically collected and processed at New York Sortation Facility." },
        transit:  { time: "May 30 • 9:15 AM",  desc: "Dispatched via regional freight network toward destination depot." },
        delivered:{ time: null,                 desc: "Out for distribution with local courier team." }
      }
    },
    "NX-10293847": {
      tracking_id: "NX-10293847", status: "pickup", service_tier: "Standard Flow",
      estimated_delivery: "June 05, 2026", route: "ORD → SFO",
      origin: "Chicago, IL", destination: "San Francisco, CA", sender_name: "Lakeview Goods", sender_location: "Chicago, IL", recipient_name: "Marcus Reed", recipient_email: "marcus.reed@example.com", recipient_phone: "+1 312 555 0192", weight: 1.8,
      history: {
        created:  { time: "June 01 • 9:00 AM", desc: "Label created, awaiting courier pickup." },
        pickup:   { time: null,                 desc: "Scheduled pickup window: 2-4 PM." },
        transit:  { time: null,                 desc: "Waiting for pickup confirmation." },
        delivered:{ time: null,                 desc: "Not yet dispatched." }
      }
    },
    "NX-55918372": {
      tracking_id: "NX-55918372", status: "delivered", service_tier: "Express Priority",
      estimated_delivery: "May 30, 2026 by 10:00 AM", route: "MIA → ATL",
      origin: "Miami, FL", destination: "Atlanta, GA", sender_name: "Coastal Trading", sender_location: "Miami, FL", recipient_name: "Sofia Martinez", recipient_email: "sofia.martinez@example.com", recipient_phone: "+1 305 555 0116", weight: 0.9,
      history: {
        created:  { time: "May 27 • 8:30 AM",  desc: "Label created for express shipment." },
        pickup:   { time: "May 27 • 3:15 PM",  desc: "Picked up from Miami fulfillment center." },
        transit:  { time: "May 28 • 11:00 PM", desc: "In transit to Atlanta hub." },
        delivered:{ time: "May 30 • 9:45 AM",  desc: "Delivered and signed for by recipient." }
      }
    },
    "NX-77442091": {
      tracking_id: "NX-77442091", status: "created", service_tier: "Standard Flow",
      estimated_delivery: "June 10, 2026", route: "SEA → DEN",
      origin: "Seattle, WA", destination: "Denver, CO", sender_name: "Evergreen Outfitters", sender_location: "Seattle, WA", recipient_name: "Noah Brooks", recipient_email: "noah.brooks@example.com", recipient_phone: "+1 206 555 0173", weight: 5.0,
      history: {
        created:  { time: "June 04 • 7:00 AM",  desc: "Label generated, awaiting pickup scheduling." },
        pickup:   { time: null, desc: "Pickup window not yet confirmed." },
        transit:  { time: null, desc: "Awaiting pickup." },
        delivered:{ time: null, desc: "Not yet dispatched." }
      }
    },
    "NX-33668815": {
      tracking_id: "NX-33668815", status: "transit", service_tier: "Express Priority",
      estimated_delivery: "June 06, 2026 by 12:00 PM", route: "DFW → JFK",
      origin: "Dallas, TX", destination: "New York, NY", sender_name: "Lone Star Distribution", sender_location: "Dallas, TX", recipient_name: "Isabella Chen", recipient_email: "isabella.chen@example.com", recipient_phone: "+1 214 555 0155", weight: 2.1,
      history: {
        created:  { time: "June 03 • 1:00 PM",  desc: "Rush order processed." },
        pickup:   { time: "June 03 • 6:30 PM",  desc: "Picked up from Dallas depot." },
        transit:  { time: "June 04 • 4:00 AM",  desc: "En route to JFK via express air freight." },
        delivered:{ time: null,                  desc: "Expected delivery within window." }
      }
    }
  };

  const DEFAULT_SITE = { companyName: 'NEXUS', footerText: '\u00a9 2026 Nexus Logistics Inc. All rights reserved.' };
  const DEFAULT_PRICING = { baseEconomy: 10, baseStandard: 25, baseExpress: 60, weightMultiplier: 5.50 };
  const DEFAULT_ENT_PRICING = { airBase: 80, airPerKg: 12.0, oceanBase: 150, oceanPerKg: 3.5, groundBase: 20, groundPerKg: 4.0 };
  const STATUS_ORDER = ['created', 'pickup', 'transit', 'delivered'];

  let mockDatabase = {};
  let adminCredentials = {};
  let siteSettings = {};
  let pricingConfig = {};
  let enterprisePricing = {};
  let apiAvailable = true;

  let currentUser = null;
  let pendingBooking = null;
  let adminMeta = { total: 0, page: 1, limit: 10, search: '', status: '' };
  let adminUsersState = { items: [], total: 0, page: 1, limit: 10, search: '' };
  let timelineShipmentId = null;
  let timelineEvents = [];
  let activeBooking = null;
  let currentLabel = null;
  let pendingConfirm = null;

  function loadJSON(key, fallback) {
    const raw = localStorage.getItem(key);
    if (raw) { try { return JSON.parse(raw); } catch(e) {} }
    return fallback ? JSON.parse(JSON.stringify(fallback)) : null;
  }
  function saveJSON(key, data) { localStorage.setItem(key, JSON.stringify(data)); }

  function parseConfig(value, defaults) {
    let raw = value;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { return { ...defaults }; }
    }
    if (!raw || typeof raw !== 'object') return { ...defaults };
    const result = {};
    for (const [key, fallback] of Object.entries(defaults)) {
      const amount = parseFloat(raw[key]);
      result[key] = Number.isFinite(amount) && amount >= 0 ? amount : fallback;
    }
    return result;
  }

  function initData() {
    mockDatabase = loadJSON(STORAGE_KEY, DEFAULT_DB);
    adminCredentials = loadJSON(ADMIN_KEY, DEFAULT_ADMIN);
    siteSettings = loadJSON(SITE_KEY, DEFAULT_SITE);
    if (typeof siteSettings.footerText === 'string' && siteSettings.footerText.includes('modern tech')) {
      siteSettings.footerText = DEFAULT_SITE.footerText;
      saveJSON(SITE_KEY, siteSettings);
    }
    pricingConfig = parseConfig(loadJSON(PRICING_KEY, DEFAULT_PRICING), DEFAULT_PRICING);
    enterprisePricing = parseConfig(loadJSON(ENT_PRICING_KEY, DEFAULT_ENT_PRICING), DEFAULT_ENT_PRICING);
    applySiteSettings(siteSettings);
  }

  function saveDB() { saveJSON(STORAGE_KEY, mockDatabase); }
  function saveAdmin() { saveJSON(ADMIN_KEY, adminCredentials); }
  function saveSite() { saveJSON(SITE_KEY, siteSettings); applySiteSettings(siteSettings); }
  function savePricing() { saveJSON(PRICING_KEY, pricingConfig); }
  function saveEnterprisePricing() { saveJSON(ENT_PRICING_KEY, enterprisePricing); }

  function generateLocalTrackingId() {
    for (let attempt = 0; attempt < 20; attempt++) {
      let digits = '';
      if (window.crypto?.getRandomValues) {
        const values = new Uint32Array(8);
        window.crypto.getRandomValues(values);
        digits = Array.from(values, value => String(value % 10)).join('');
      } else {
        for (let i = 0; i < 8; i++) digits += String(Math.floor(Math.random() * 10));
      }
      const id = `NX-${digits}`;
      if (!mockDatabase[id]) return id;
    }
    return null;
  }

  function applySiteSettings(site) {
    const el = document.getElementById('company-name');
    if (el) el.innerHTML = `${site.companyName}<span class="text-blue-600">.</span>`;
    const f = document.getElementById('footer-text');
    if (f) f.innerText = site.footerText;
  }

  async function applyServerSettings() {
    const res = await apiRequest('GET', '/admin/settings');
    if (res.status === 401) return false;
    if (!res.ok || !res.data) return true;

    const server = res.data;
    if (typeof server.company_name === 'string') siteSettings.companyName = server.company_name;
    if (typeof server.footer_text === 'string') siteSettings.footerText = server.footer_text;
    if ('pricing_config' in server) pricingConfig = parseConfig(server.pricing_config, DEFAULT_PRICING);
    if ('enterprise_pricing' in server) enterprisePricing = parseConfig(server.enterprise_pricing, DEFAULT_ENT_PRICING);
    saveSite();
    savePricing();
    saveEnterprisePricing();
    return true;
  }

  function isAdminSessionActive() {
    const expiry = sessionStorage.getItem(SESSION_TIMEOUT_KEY);
    if (!expiry) return false;
    if (Date.now() > parseInt(expiry, 10)) {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_TIMEOUT_KEY);
      return false;
    }
    return sessionStorage.getItem(SESSION_KEY) === 'true';
  }

  function setAdminSession(active) {
    if (active) {
      sessionStorage.setItem(SESSION_KEY, 'true');
      sessionStorage.setItem(SESSION_TIMEOUT_KEY, String(Date.now() + SESSION_DURATION_MS));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_TIMEOUT_KEY);
    }
  }

  async function apiCall(method, path, body) {
    const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
    if (body) opts.body = JSON.stringify(body);
    try {
      const res = await fetch(`${API_BASE}/api${path}`, opts);
      if (!res.ok && res.status >= 500) { apiAvailable = false; return null; }
      const json = await res.json();
      return json.success ? json.data : null;
    } catch {
      apiAvailable = false;
      return null;
    }
  }

  async function apiRequest(method, path, body) {
    const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
    if (body !== undefined) opts.body = JSON.stringify(body);
    try {
      const res = await fetch(`${API_BASE}/api${path}`, opts);
      let json = null;
      try { json = await res.json(); } catch (e) {}
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          message: (json && json.message) || 'Request failed',
          data: json ? json.data : null,
        };
      }
      return { ok: true, status: res.status, data: json ? json.data : null, message: json ? json.message : null };
    } catch (e) {
      return { ok: false, status: 0, message: 'Network error. Check your connection.', data: null };
    }
  }

  function toggleMobileMenu() {
    const menu = document.getElementById('mobile-menu');
    const btn = document.querySelector('[aria-label="Toggle menu"]');
    if (!menu || !btn) return;
    const isHidden = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !isHidden);
    btn.setAttribute('aria-expanded', String(isHidden));
  }

  function getEl(id) { return document.getElementById(id); }

  function showToast(msg) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'bg-slate-900 text-white text-sm font-semibold px-5 py-3 rounded-xl shadow-xl transform translate-y-10 opacity-0 transition-all duration-300 pointer-events-auto max-w-xs';
    toast.innerText = msg;
    container.appendChild(toast);
    requestAnimationFrame(() => { toast.classList.remove('translate-y-10', 'opacity-0'); });
    setTimeout(() => {
      toast.classList.add('translate-y-10', 'opacity-0');
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  }

  function openModal(title, html) {
    getEl('modal-title').innerText = title;
    getEl('modal-body').innerHTML = html;
    const modal = getEl('global-modal');
    const content = getEl('modal-content-container');
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'false');
    content.classList.remove('scale-95');
  }

  function closeModal() {
    pendingConfirm = null;
    const modal = getEl('global-modal');
    const content = getEl('modal-content-container');
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'true');
    content.classList.add('scale-95');
  }

  function openLoginModal(mode) {
    openModal('Access Portal',
      `<div class="flex gap-1 mb-5 bg-slate-100 p-1 rounded-xl">
        <button id="tab-login" type="button" onclick="NexusApp.setAuthMode('login')" class="flex-1 py-2 rounded-lg text-sm font-bold bg-white text-slate-900 shadow-sm transition-all">Sign In</button>
        <button id="tab-register" type="button" onclick="NexusApp.setAuthMode('register')" class="flex-1 py-2 rounded-lg text-sm font-bold text-slate-500 hover:text-slate-700 transition-all">Create Account</button>
      </div>
      <div id="auth-login-panel" class="space-y-4">
        <p class="text-sm text-slate-500 font-medium">Sign in to book and manage your shipments.</p>
        <input id="auth-login-email" type="email" placeholder="Email Address" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" />
        <input id="auth-login-password" type="password" placeholder="Password" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" />
        <button type="button" onclick="NexusApp.login()" class="w-full bg-blue-600 text-white font-bold py-3.5 rounded-xl hover:bg-blue-700 transition-all shadow-sm hover:shadow-md tracking-wide">Sign In</button>
        <p class="text-xs text-center text-slate-400 mt-2 cursor-pointer hover:text-slate-600 font-medium" onclick="event.stopPropagation(); NexusApp.showToast('Password reset is not available yet.')">Forgot password?</p>
      </div>
      <div id="auth-register-panel" class="space-y-4 hidden">
        <p class="text-sm text-slate-500 font-medium">Create an account to start shipping.</p>
      <p class="text-xs text-slate-500 mt-1">By creating an account you agree to the <a href="#" class="text-slate-600 hover:text-slate-800">Terms of Service</a> and <a href="#" class="text-slate-600 hover:text-slate-800">Privacy Policy</a>.</p>
        <input id="auth-reg-name" type="text" placeholder="Full Name" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" />
        <input id="auth-reg-email" type="email" placeholder="Email Address" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" />
        <input id="auth-reg-password" type="password" placeholder="Password (min 8 characters)" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" />
        <button type="button" onclick="NexusApp.register()" class="w-full bg-slate-900 text-white font-bold py-3.5 rounded-xl hover:bg-slate-800 transition-all shadow-sm hover:shadow-md tracking-wide">Create Account</button>
      </div>
      <p id="auth-error" class="text-red-500 text-xs font-semibold mt-4 hidden"></p>`
    );
    setAuthMode(mode === 'register' ? 'register' : 'login');
  }

  function setAuthMode(mode) {
    const loginPanel = getEl('auth-login-panel');
    const regPanel = getEl('auth-register-panel');
    const tabLogin = getEl('tab-login');
    const tabRegister = getEl('tab-register');
    if (!loginPanel || !regPanel || !tabLogin || !tabRegister) return;

    const active = 'flex-1 py-2 rounded-lg text-sm font-bold bg-white text-slate-900 shadow-sm transition-all';
    const idle = 'flex-1 py-2 rounded-lg text-sm font-bold text-slate-500 hover:text-slate-700 transition-all';
    const isRegister = mode === 'register';
    loginPanel.classList.toggle('hidden', isRegister);
    regPanel.classList.toggle('hidden', !isRegister);
    tabLogin.className = isRegister ? idle : active;
    tabRegister.className = isRegister ? active : idle;
    showAuthError('');
  }

  function showAuthError(message) {
    const el = getEl('auth-error');
    if (!el) return;
    if (!message) {
      el.classList.add('hidden');
      el.innerText = '';
      return;
    }
    el.innerText = message;
    el.classList.remove('hidden');
  }

  function openPortal() {
    if (currentUser) openDashboard();
    else openLoginModal('login');
  }

  async function login() {
    const email = (getEl('auth-login-email')?.value || '').trim();
    const password = getEl('auth-login-password')?.value || '';
    if (!email || !password) { showAuthError('Enter your email and password.'); return; }

    const res = await apiRequest('POST', '/auth/login', { email, password });
    if (!res.ok) { showAuthError(res.message); return; }

    currentUser = res.data.user;
    updateAuthUI();
    closeModal();
    showToast(`Welcome back, ${currentUser.full_name || currentUser.email}`);
    if (pendingBooking) {
      const booking = pendingBooking;
      pendingBooking = null;
      openBookingForm(booking.tier, booking.price, booking);
    } else {
      openDashboard();
    }
  }

  async function register() {
    const fullName = (getEl('auth-reg-name')?.value || '').trim();
    const email = (getEl('auth-reg-email')?.value || '').trim();
    const password = getEl('auth-reg-password')?.value || '';
    if (!email || !password) { showAuthError('Enter your email and a password.'); return; }
    if (password.length < 8) { showAuthError('Password must be at least 8 characters.'); return; }

    const res = await apiRequest('POST', '/auth/register', { email, password, fullName });
    if (!res.ok) { showAuthError(res.message); return; }

    currentUser = res.data.user;
    updateAuthUI();
    closeModal();
    showToast('Account created. Welcome to NEXUS.');
    if (pendingBooking) {
      const booking = pendingBooking;
      pendingBooking = null;
      openBookingForm(booking.tier, booking.price, booking);
    } else {
      openDashboard();
    }
  }

  async function logout() {
    await apiRequest('POST', '/auth/logout');
    currentUser = null;
    updateAuthUI();
    closeAccountModal();
    closeModal();
    showToast('Signed out.');
  }

  async function loadSession() {
    const res = await apiRequest('GET', '/auth/me');
    if (res.ok && res.data?.user) {
      currentUser = res.data.user;
      updateAuthUI();
    }
  }

  function updateAuthUI() {
    const label = currentUser ? 'My Account' : 'Access Portal';
    const desktop = getEl('portal-btn');
    const mobile = getEl('portal-btn-mobile');
    if (desktop) {
      desktop.textContent = label;
      desktop.onclick = openPortal;
    }
    if (mobile) {
      mobile.textContent = label;
      mobile.onclick = () => { openPortal(); toggleMobileMenu(); };
    }
  }

  function openAccountModal(title, html) {
    const titleEl = getEl('account-modal-title');
    const bodyEl = getEl('account-body');
    const modal = getEl('account-modal');
    const content = getEl('account-content-container');
    if (!titleEl || !bodyEl || !modal || !content) return;
    titleEl.innerText = title;
    bodyEl.innerHTML = html;
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'false');
    content.classList.remove('scale-95');
  }

  function closeAccountModal() {
    const modal = getEl('account-modal');
    const content = getEl('account-content-container');
    if (!modal || !content) return;
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'true');
    content.classList.add('scale-95');
  }

  function openAdminModal(title, html) {
    getEl('admin-modal-title').innerText = title;
    getEl('admin-body').innerHTML = html;
    const modal = getEl('admin-modal');
    const content = getEl('admin-content-container');
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'false');
    content.classList.remove('scale-95');
  }

  function closeAdminModal() {
    const modal = getEl('admin-modal');
    const content = getEl('admin-content-container');
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'true');
    content.classList.add('scale-95');
  }

  async function openAdminEntry() {
    if (isAdminSessionActive()) {
      const remaining = parseInt(sessionStorage.getItem(SESSION_TIMEOUT_KEY), 10) - Date.now();
      if (remaining < 60000) setAdminSession(true);
      showAdminDashboard();
    } else {
      openAdminLogin();
    }
  }

  function openAdminLogin() {
    const content = `<form id="admin-login-form" class="space-y-4" onsubmit="event.preventDefault(); NexusApp.adminLogin();">
      <p class="text-sm text-slate-500 mb-4 font-medium">Administrator authentication.</p>
      <input type="text" id="admin-username" placeholder="Username" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" required />
      <input type="password" id="admin-password" placeholder="Password" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 text-sm font-semibold bg-slate-50/50 transition-all" required />
      <p id="admin-login-error" class="text-red-500 text-xs font-semibold hidden">Invalid credentials.</p>
      <button type="submit" class="w-full bg-slate-900 text-white font-bold py-3.5 rounded-xl hover:bg-slate-800 transition-all shadow-sm hover:shadow-md mt-2 tracking-wide">Login</button>
    </form>`;
    openAdminModal('Admin Login', content);
  }

  async function adminLogin() {
    const username = getEl('admin-username').value.trim();
    const password = getEl('admin-password').value;

    const result = await apiRequest('POST', '/admin/login', { username, password });
    if (result.ok) {
      getEl('admin-login-error').classList.add('hidden');
      setAdminSession(true);
      showAdminDashboard();
      return;
    }

    if (result.status === 0 && username === adminCredentials.username && password === adminCredentials.password) {
      getEl('admin-login-error').classList.add('hidden');
      setAdminSession(true);
      showAdminDashboard();
    } else {
      getEl('admin-login-error').classList.remove('hidden');
    }
  }

  function adminLogout() {
    apiCall('POST', '/admin/logout');
    setAdminSession(false);
    closeAdminModal();
    showToast('Admin session ended.');
  }

  async function showAdminDashboard() {
    const sessionOk = await applyServerSettings();
    if (!sessionOk) {
      setAdminSession(false);
      showToast('Admin session expired. Please sign in again.');
      openAdminLogin();
      return;
    }

    const params = new URLSearchParams();
    params.set('page', String(adminMeta.page));
    params.set('limit', String(adminMeta.limit));
    if (adminMeta.search) params.set('search', adminMeta.search);
    if (adminMeta.status) params.set('status', adminMeta.status);

    const res = await apiRequest('GET', `/admin/shipments?${params.toString()}`);
    if (res.status === 401) {
      setAdminSession(false);
      showToast('Admin session expired. Please sign in again.');
      openAdminLogin();
      return;
    }
    if (res.ok && res.data) {
      adminMeta.total = res.data.total || 0;
      adminMeta.page = res.data.page || adminMeta.page;
      adminMeta.limit = res.data.limit || adminMeta.limit;
      mockDatabase = {};
      (res.data.items || []).forEach(s => {
        mockDatabase[s.tracking_id] = { ...(mockDatabase[s.tracking_id] || {}), ...s };
      });
    } else if (res.status === 0) {
      adminMeta.total = Object.keys(mockDatabase).length;
    } else {
      showToast(res.message || 'Could not load shipments.');
    }

    const html = `
      <div class="space-y-8">
        <div class="flex justify-between items-center bg-slate-50 rounded-2xl px-5 py-3 border border-slate-200">
          <div class="flex items-center gap-2.5">
            <span class="w-2.5 h-2.5 rounded-full ${res.ok ? 'bg-emerald-500' : 'bg-amber-500'}"></span>
            <span class="text-xs font-semibold text-slate-600">${res.ok ? 'API Connected' : 'Offline Mode'}</span>
          </div>
          <div class="flex gap-2">
            <button onclick="NexusApp.showAdminDashboard()" class="text-xs font-bold text-slate-700 bg-white px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-all">Refresh</button>
            <button onclick="NexusApp.adminLogout()" class="text-xs font-bold text-red-500 hover:text-red-700 bg-white px-4 py-2 rounded-lg border border-red-200 hover:border-red-300 transition-all">Logout</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
          <button onclick="NexusApp.switchAdminTab('parcels')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold bg-slate-100 text-slate-900 transition-all" data-tab="parcels">Parcels</button>
          <button onclick="NexusApp.switchAdminTab('add')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="add">Add Parcel</button>
          <button onclick="NexusApp.switchAdminTab('dates')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="dates">Registration Dates</button>
          <button onclick="NexusApp.switchAdminTab('users')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="users">Users</button>
          <button onclick="NexusApp.switchAdminTab('pricing')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="pricing">Public Pricing</button>
          <button onclick="NexusApp.switchAdminTab('settings')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="settings">Site Settings</button>
          <button onclick="NexusApp.switchAdminTab('password')" class="admin-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="password">Change Password</button>
        </div>
        <div id="admin-tab-parcels" class="admin-tab-content">${renderParcelsTable()}</div>
        <div id="admin-tab-add" class="admin-tab-content hidden">${renderAddParcelForm()}</div>
        <div id="admin-tab-dates" class="admin-tab-content hidden">${renderRegistrationDates()}</div>
        <div id="admin-tab-users" class="admin-tab-content hidden"><p class="text-sm text-slate-400 font-medium py-6 text-center">Loading users…</p></div>
        <div id="admin-tab-pricing" class="admin-tab-content hidden">${renderPublicPricingSettings()}</div>
        <div id="admin-tab-settings" class="admin-tab-content hidden">${renderSiteSettings()}</div>
        <div id="admin-tab-password" class="admin-tab-content hidden">${renderChangePassword()}</div>
      </div>`;
    openAdminModal('Admin Dashboard', html);
  }

  function applyAdminFilters() {
    adminMeta.search = (getEl('admin-search')?.value || '').trim();
    adminMeta.status = getEl('admin-status-filter')?.value || '';
    adminMeta.page = 1;
    showAdminDashboard();
  }

  function gotoAdminPage(page) {
    const totalPages = Math.max(1, Math.ceil((adminMeta.total || 0) / adminMeta.limit));
    adminMeta.page = Math.min(totalPages, Math.max(1, page));
    showAdminDashboard();
  }

  function toggleAllParcels(checked) {
    document.querySelectorAll('.bulk-check').forEach(cb => { cb.checked = checked; });
  }

  async function bulkUpdateStatus() {
    const ids = Array.from(document.querySelectorAll('.bulk-check:checked')).map(cb => cb.value).filter(Boolean);
    const status = getEl('bulk-status')?.value;
    if (!ids.length) { showToast('Select at least one parcel.'); return; }
    if (!status) { showToast('Choose a status.'); return; }

    const description = (getEl('bulk-status-note')?.value || '').trim();
    const res = await apiRequest('POST', '/admin/shipments/bulk-status', { ids, status, description });
    if (!res.ok) { showToast(res.message); return; }
    showToast(res.message || 'Shipments updated.');
    showAdminDashboard();
  }

  async function openTimelineEditor(trackingId) {
    const p = mockDatabase[trackingId];
    await loadTimeline(p?.id || trackingId);
  }

  async function loadTimeline(shipmentId) {
    const res = await apiRequest('GET', `/admin/shipments/${shipmentId}`);
    if (!res.ok) { showToast(res.message); return; }
    timelineShipmentId = res.data.id;
    timelineEvents = res.data.events || [];
    renderTimelineEditor(res.data);
  }

  function toLocalInput(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function fromLocalInput(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  function renderTimelineEditor(shipment) {
    const inputClass = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold bg-white focus:outline-none focus:border-blue-400 transition-all';
    const statusOptions = [...STATUS_ORDER, 'cancelled']
      .map(s => `<option value="${s}" ${shipment.status === s ? 'selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`)
      .join('');
    const rows = timelineEvents.map((e, i) => `
      <div class="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold uppercase tracking-widest text-slate-500">Event ${i + 1}</span>
          <button onclick="NexusApp.deleteTimelineEvent(${i})" class="text-xs text-red-500 hover:text-red-700 font-semibold transition-colors">Delete</button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <input id="tl-status-${i}" value="${escAttr(e.status || '')}" placeholder="status" class="${inputClass}" />
          <input id="tl-time-${i}" value="${escAttr(e.time_text || '')}" placeholder="time text" class="${inputClass}" />
          <div class="col-span-2">
            <label class="text-[10px] font-bold uppercase tracking-widest text-slate-500">Occurred at</label>
            <input id="tl-occurred-${i}" type="datetime-local" value="${escAttr(toLocalInput(e.occurred_at))}" class="${inputClass}" />
          </div>
        </div>
        <textarea id="tl-desc-${i}" placeholder="Description" class="${inputClass} min-h-[64px]">${escHtml(e.description || '')}</textarea>
        <button onclick="NexusApp.saveTimelineEvent(${i})" class="text-xs font-bold bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-all">Save event</button>
      </div>`).join('');

    const html = `
      <div class="space-y-6">
        <div>
          <h3 class="font-extrabold text-lg">Timeline: <span class="font-mono text-blue-600">${escHtml(shipment.tracking_id)}</span></h3>
          <p class="text-xs text-slate-500 mt-1">Current status: <span class="font-semibold capitalize">${escHtml(shipment.status)}</span>. Edits appear on the public tracking page immediately.</p>
        </div>
        <div class="space-y-3">${rows || '<p class="text-sm text-slate-400">No events yet.</p>'}</div>
        <div class="border-t border-slate-200 pt-5 space-y-3">
          <h4 class="font-bold text-sm">Add event</h4>
          <div class="grid grid-cols-2 gap-3">
            <input id="tl-new-status" placeholder="status (e.g. pickup)" class="${inputClass}" />
            <input id="tl-new-time" placeholder="time text (e.g. Nov 27 3:00 PM)" class="${inputClass}" />
            <div class="col-span-2">
              <label class="text-[10px] font-bold uppercase tracking-widest text-slate-500">Occurred at</label>
              <input id="tl-new-occurred" type="datetime-local" class="${inputClass}" />
            </div>
          </div>
          <textarea id="tl-new-desc" placeholder="Description" class="${inputClass} min-h-[64px]"></textarea>
          <button onclick="NexusApp.addTimelineEvent()" class="text-xs font-bold bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800 transition-all">Add event</button>
        </div>
        <div class="border-t border-slate-200 pt-5 space-y-3">
          <h4 class="font-bold text-sm">Update shipment status</h4>
          <div class="grid grid-cols-2 gap-3">
            <select id="tl-ship-status" class="${inputClass}">${statusOptions}</select>
            <input id="tl-ship-note" placeholder="Status note (optional)" class="${inputClass}" />
          </div>
          <p class="text-[11px] text-slate-400">Changing the status here adds a timeline event and emails the recipient when configured.</p>
          <button onclick="NexusApp.updateShipmentStatus()" class="text-xs font-bold bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-all">Update status</button>
        </div>
        <button onclick="NexusApp.showAdminDashboard()" class="text-sm font-semibold text-slate-500 hover:text-slate-800 transition-colors">&larr; Back to parcels</button>
      </div>`;
    openAdminModal('Timeline Editor', html);
  }

  async function saveTimelineEvent(index) {
    const event = timelineEvents[index];
    if (!event) return;
    const status = getEl(`tl-status-${index}`)?.value || '';
    const time_text = getEl(`tl-time-${index}`)?.value || '';
    const description = getEl(`tl-desc-${index}`)?.value || '';
    if (!status) { showToast('Event status is required.'); return; }

    const occurredAt = fromLocalInput(getEl(`tl-occurred-${index}`)?.value);
    const res = await apiRequest('PUT', `/admin/shipments/${timelineShipmentId}/events/${event.id}`, {
      status, time_text, description, occurred_at: occurredAt,
    });
    if (!res.ok) { showToast(res.message); return; }
    showToast('Event updated.');
    loadTimeline(timelineShipmentId);
  }

  async function addTimelineEvent() {
    const status = (getEl('tl-new-status')?.value || '').trim();
    const time_text = (getEl('tl-new-time')?.value || '').trim();
    const description = (getEl('tl-new-desc')?.value || '').trim();
    if (!status) { showToast('Event status is required.'); return; }

    const occurredAt = fromLocalInput(getEl('tl-new-occurred')?.value);
    const res = await apiRequest('POST', `/admin/shipments/${timelineShipmentId}/events`, {
      status, time_text, description, occurred_at: occurredAt,
    });
    if (!res.ok) { showToast(res.message); return; }
    showToast('Event added.');
    loadTimeline(timelineShipmentId);
  }

  async function deleteTimelineEvent(index) {
    const event = timelineEvents[index];
    if (!event) return;
    const res = await apiRequest('DELETE', `/admin/shipments/${timelineShipmentId}/events/${event.id}`);
    if (!res.ok) { showToast(res.message); return; }
    showToast('Event deleted.');
    loadTimeline(timelineShipmentId);
  }

  async function updateShipmentStatus() {
    const status = getEl('tl-ship-status')?.value;
    const description = (getEl('tl-ship-note')?.value || '').trim();
    if (!status) { showToast('Choose a status.'); return; }

    const res = await apiRequest('PUT', `/admin/shipments/${timelineShipmentId}`, {
      status,
      status_description: description,
    });
    if (!res.ok) { showToast(res.message); return; }
    showToast('Shipment status updated.');
    loadTimeline(timelineShipmentId);
  }

  function switchAdminTab(tab) {
    document.querySelectorAll('.admin-tab').forEach(b => {
      if (b.dataset.tab === tab) {
        b.classList.add('bg-slate-100', 'text-slate-900');
        b.classList.remove('text-slate-600');
      } else {
        b.classList.remove('bg-slate-100', 'text-slate-900');
        b.classList.add('text-slate-600');
      }
    });
    document.querySelectorAll('.admin-tab-content').forEach(d => d.classList.add('hidden'));
    const target = getEl(`admin-tab-${tab}`);
    if (target) target.classList.remove('hidden');
    if (tab === 'users') loadUsersTab();
  }

  function renderParcelsTable() {
    const ids = Object.keys(mockDatabase);
    let rows = '';
    for (const id of ids) {
      const p = mockDatabase[id];
      rows += `<tr class="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
        <td class="py-3 px-3"><input type="checkbox" class="bulk-check" value="${escHtml(p.id || '')}" /></td>
        <td class="py-3 px-3 text-sm font-mono font-semibold">${escHtml(p.tracking_id)}</td>
        <td class="py-3 px-3 text-sm font-semibold capitalize">
          <span class="${STATUS_BADGE[p.status] || 'text-slate-500'}">${escHtml(p.status)}</span>
        </td>
        <td class="py-3 px-3 text-sm">${escHtml(p.origin || '-')} → ${escHtml(p.destination || '-')}</td>
        <td class="py-3 px-3 text-sm">${p.weight ? p.weight + ' kg' : '-'}</td>
        <td class="py-3 px-3 text-sm whitespace-nowrap">
          <button onclick="NexusApp.editParcel('${p.tracking_id}')" class="text-blue-600 hover:text-blue-800 font-semibold mr-3 transition-colors">Edit</button>
          <button onclick="NexusApp.openTimelineEditor('${p.tracking_id}')" class="text-slate-600 hover:text-slate-900 font-semibold mr-3 transition-colors">Timeline</button>
          <button onclick="NexusApp.deleteParcel('${p.tracking_id}')" class="text-red-500 hover:text-red-700 font-semibold transition-colors">Delete</button>
        </td>
      </tr>`;
    }

    const statusFilterOptions = ['', 'created', 'pickup', 'transit', 'delivered', 'cancelled']
      .map((s) => `<option value="${s}" ${adminMeta.status === s ? 'selected' : ''}>${s ? s.charAt(0).toUpperCase() + s.slice(1) : 'All statuses'}</option>`)
      .join('');
    const bulkStatusOptions = ['created', 'pickup', 'transit', 'delivered', 'cancelled']
      .map((s) => `<option value="${s}">${s.charAt(0).toUpperCase() + s.slice(1)}</option>`)
      .join('');
    const totalPages = Math.max(1, Math.ceil((adminMeta.total || 0) / adminMeta.limit));

    return `
      <div class="space-y-4 mb-4">
        <div class="flex flex-wrap items-center gap-2">
          <input id="admin-search" value="${escHtml(adminMeta.search || '')}" placeholder="Search tracking, route, recipient..." class="flex-1 min-w-[200px] px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" onkeydown="if(event.key==='Enter'){event.preventDefault();NexusApp.applyAdminFilters();}" />
          <select id="admin-status-filter" onchange="NexusApp.applyAdminFilters()" class="px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all">${statusFilterOptions}</select>
          <button onclick="NexusApp.applyAdminFilters()" class="text-xs font-bold bg-slate-900 text-white px-4 py-2.5 rounded-xl hover:bg-slate-800 transition-all">Filter</button>
        </div>
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <h3 class="font-extrabold text-lg">All Parcels <span class="text-slate-400 font-medium">(${adminMeta.total || ids.length})</span></h3>
          <div class="flex items-center gap-2 flex-wrap">
            <select id="bulk-status" class="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold bg-white">${bulkStatusOptions}</select>
            <input id="bulk-status-note" placeholder="Status note (optional)" class="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold bg-white w-44" />
            <button onclick="NexusApp.bulkUpdateStatus()" class="text-xs font-bold bg-slate-100 text-slate-700 px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-200 transition-all">Apply to selected</button>
            <button onclick="NexusApp.switchAdminTab('add')" class="text-xs font-bold bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-all">+ Add New</button>
          </div>
        </div>
      </div>
      <div class="overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full text-left">
          <thead>
            <tr class="bg-slate-50 text-[11px] uppercase tracking-widest text-slate-500 font-bold">
              <th class="py-3 px-3"><input type="checkbox" onchange="NexusApp.toggleAllParcels(this.checked)" /></th>
              <th class="py-3 px-3">ID</th>
              <th class="py-3 px-3">Status</th>
              <th class="py-3 px-3">Route</th>
              <th class="py-3 px-3">Weight</th>
              <th class="py-3 px-3">Actions</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="6" class="py-10 text-center text-slate-400 font-medium">No parcels found.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="flex items-center justify-between mt-4">
        <span class="text-xs font-semibold text-slate-500">Page ${adminMeta.page} of ${totalPages}</span>
        <div class="flex gap-2">
          <button onclick="NexusApp.gotoAdminPage(${adminMeta.page - 1})" ${adminMeta.page <= 1 ? 'disabled' : ''} class="text-xs font-bold px-4 py-2 rounded-lg border border-slate-200 ${adminMeta.page <= 1 ? 'text-slate-300 cursor-not-allowed' : 'text-slate-700 hover:bg-slate-50'} transition-all">Previous</button>
          <button onclick="NexusApp.gotoAdminPage(${adminMeta.page + 1})" ${adminMeta.page >= totalPages ? 'disabled' : ''} class="text-xs font-bold px-4 py-2 rounded-lg border border-slate-200 ${adminMeta.page >= totalPages ? 'text-slate-300 cursor-not-allowed' : 'text-slate-700 hover:bg-slate-50'} transition-all">Next</button>
        </div>
      </div>`;
  }

  function renderRegistrationDates() {
    const inputClass = 'px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold bg-white focus:outline-none focus:border-blue-400 transition-all';
    const rows = Object.keys(mockDatabase).map((id) => {
      const p = mockDatabase[id];
      const registered = p.created_at
        ? escHtml(formatTrackingTime(p.created_at) || p.created_at)
        : '<span class="text-slate-400">Not registered</span>';
      return `<tr class="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
        <td class="py-3 px-3 text-sm font-mono font-semibold">${escHtml(p.tracking_id)}</td>
        <td class="py-3 px-3 text-sm">${registered}</td>
        <td class="py-3 px-3">
          <div class="flex flex-wrap items-center gap-2">
            <input id="reg-${escAttr(id)}" type="datetime-local" value="${escAttr(toLocalInput(p.created_at))}" class="${inputClass}" />
            <button onclick="NexusApp.saveRegistrationDate('${escAttr(id)}')" class="text-xs font-bold bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 transition-all">Save</button>
            <button onclick="NexusApp.deleteRegistrationDate('${escAttr(id)}')" class="text-xs font-bold bg-white text-red-500 border border-red-200 px-3 py-2 rounded-lg hover:border-red-300 hover:text-red-700 transition-all" ${p.created_at ? '' : 'disabled'}>Delete</button>
          </div>
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="space-y-4">
        <div>
          <h3 class="font-extrabold text-lg">Registration Dates</h3>
          <p class="text-xs text-slate-500 mt-1">Edit or clear the date and time each parcel was registered. Public tracking reflects changes immediately.</p>
        </div>
        <div class="overflow-x-auto rounded-xl border border-slate-200">
          <table class="w-full text-left">
            <thead><tr class="bg-slate-50 text-[11px] uppercase tracking-widest text-slate-500 font-bold">
              <th class="py-3 px-3">Parcel</th>
              <th class="py-3 px-3">Registered at</th>
              <th class="py-3 px-3">Edit date &amp; time</th>
            </tr></thead>
            <tbody>${rows || '<tr><td colspan="3" class="py-10 text-center text-slate-400 font-medium">No parcels found.</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
  }

  async function saveRegistrationDate(trackingId) {
    const p = mockDatabase[trackingId];
    if (!p) return;
    const iso = fromLocalInput(getEl(`reg-${trackingId}`)?.value);
    if (!iso) { showToast('Choose a valid registration date and time.'); return; }

    const res = await apiRequest('PUT', `/admin/shipments/${p.id}`, { created_at: iso });
    if (!res.ok && res.status !== 0) { showToast(res.message || 'Could not update registration date.'); return; }
    p.created_at = iso;
    saveDB();
    showToast('Registration date updated.');
    showAdminDashboard();
  }

  async function deleteRegistrationDate(trackingId) {
    const p = mockDatabase[trackingId];
    if (!p) return;

    const res = await apiRequest('PUT', `/admin/shipments/${p.id}`, { created_at: null });
    if (!res.ok && res.status !== 0) { showToast(res.message || 'Could not delete registration date.'); return; }
    p.created_at = null;
    saveDB();
    showToast('Registration date deleted.');
    showAdminDashboard();
  }

  async function loadUsersTab() {
    const params = new URLSearchParams();
    params.set('page', String(adminUsersState.page));
    params.set('limit', String(adminUsersState.limit));
    if (adminUsersState.search) params.set('search', adminUsersState.search);

    const res = await apiRequest('GET', `/admin/users?${params.toString()}`);
    const container = getEl('admin-tab-users');
    if (!container) return;
    if (!res.ok && res.status !== 0) { showToast(res.message || 'Could not load users.'); return; }
    if (res.ok && res.data) {
      adminUsersState.items = res.data.items || [];
      adminUsersState.total = res.data.total || 0;
      adminUsersState.page = res.data.page || adminUsersState.page;
    }
    container.innerHTML = renderUsersTable();
  }

  function renderUsersTable() {
    const totalPages = Math.max(1, Math.ceil((adminUsersState.total || 0) / adminUsersState.limit));
    const rows = (adminUsersState.items || []).map(u => `
      <tr class="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
        <td class="py-3 px-3 text-sm font-semibold">${escHtml(u.full_name || '—')}</td>
        <td class="py-3 px-3 text-sm">${escHtml(u.email)}</td>
        <td class="py-3 px-3 text-sm whitespace-nowrap">${escHtml(formatTrackingTime(u.created_at) || '—')}</td>
        <td class="py-3 px-3 text-sm whitespace-nowrap">${escHtml(formatTrackingTime(u.last_login) || 'Never')}</td>
        <td class="py-3 px-3 text-sm whitespace-nowrap">
          <span class="text-[10px] font-bold uppercase tracking-widest ${u.is_restricted ? 'text-red-500' : 'text-emerald-600'}">${u.is_restricted ? 'Restricted' : 'Active'}</span>
        </td>
        <td class="py-3 px-3 text-sm whitespace-nowrap">
          <button onclick="NexusApp.editUser('${escAttr(u.id)}')" class="text-blue-600 hover:text-blue-800 font-semibold mr-3 transition-colors">Edit</button>
          <button onclick="NexusApp.deleteUser('${escAttr(u.id)}')" class="text-red-500 hover:text-red-700 font-semibold transition-colors">Delete</button>
        </td>
      </tr>`).join('');

    return `
      <div class="space-y-4 mb-4">
        <div class="flex flex-wrap items-center gap-2">
          <input id="admin-user-search" value="${escHtml(adminUsersState.search || '')}" placeholder="Search name or email..." class="flex-1 min-w-[200px] px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" onkeydown="if(event.key==='Enter'){event.preventDefault();NexusApp.applyUserFilters();}" />
          <button onclick="NexusApp.applyUserFilters()" class="text-xs font-bold bg-slate-900 text-white px-4 py-2.5 rounded-xl hover:bg-slate-800 transition-all">Filter</button>
        </div>
        <h3 class="font-extrabold text-lg">User Accounts <span class="text-slate-400 font-medium">(${adminUsersState.total || 0})</span></h3>
      </div>
      <div class="overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full text-left">
          <thead>
            <tr class="bg-slate-50 text-[11px] uppercase tracking-widest text-slate-500 font-bold">
              <th class="py-3 px-3">Name</th>
              <th class="py-3 px-3">Email</th>
              <th class="py-3 px-3">Joined</th>
              <th class="py-3 px-3">Last login</th>
              <th class="py-3 px-3">Status</th>
              <th class="py-3 px-3">Actions</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="6" class="py-10 text-center text-slate-400 font-medium">No user accounts found.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="flex items-center justify-between mt-4">
        <span class="text-xs font-semibold text-slate-500">Page ${adminUsersState.page} of ${totalPages}</span>
        <div class="flex gap-2">
          <button onclick="NexusApp.gotoUserPage(${adminUsersState.page - 1})" ${adminUsersState.page <= 1 ? 'disabled' : ''} class="text-xs font-bold px-4 py-2 rounded-lg border border-slate-200 ${adminUsersState.page <= 1 ? 'text-slate-300 cursor-not-allowed' : 'text-slate-700 hover:bg-slate-50'} transition-all">Previous</button>
          <button onclick="NexusApp.gotoUserPage(${adminUsersState.page + 1})" ${adminUsersState.page >= totalPages ? 'disabled' : ''} class="text-xs font-bold px-4 py-2 rounded-lg border border-slate-200 ${adminUsersState.page >= totalPages ? 'text-slate-300 cursor-not-allowed' : 'text-slate-700 hover:bg-slate-50'} transition-all">Next</button>
        </div>
      </div>`;
  }

  function applyUserFilters() {
    adminUsersState.search = (getEl('admin-user-search')?.value || '').trim();
    adminUsersState.page = 1;
    loadUsersTab();
  }

  function gotoUserPage(page) {
    const totalPages = Math.max(1, Math.ceil((adminUsersState.total || 0) / adminUsersState.limit));
    adminUsersState.page = Math.min(totalPages, Math.max(1, page));
    loadUsersTab();
  }

  async function editUser(id) {
    const u = (adminUsersState.items || []).find(x => x.id === id);
    if (!u) return;
    const inputClass = 'w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all';
    const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-slate-500';

    const html = `
      <h3 class="font-extrabold text-lg mb-5">Edit: <span class="font-mono text-blue-600">${escHtml(u.email)}</span></h3>
      <form onsubmit="event.preventDefault(); NexusApp.saveUserEdit('${escAttr(u.id)}')" class="space-y-4">
        <div><label class="${labelClass}">Full name</label><input id="user-edit-name" value="${escAttr(u.full_name || '')}" class="${inputClass}" /></div>
        <div><label class="${labelClass}">Email</label><input id="user-edit-email" type="email" value="${escAttr(u.email)}" class="${inputClass}" /></div>
        <div><label class="${labelClass}">New password <span class="normal-case text-slate-400 font-normal">(leave blank to keep current)</span></label><input id="user-edit-password" type="password" placeholder="Minimum 8 characters" class="${inputClass}" /></div>
        <label class="flex items-center gap-2 text-sm font-semibold text-slate-600"><input id="user-edit-restricted" type="checkbox" ${u.is_restricted ? 'checked' : ''} /> Restrict account (blocks sign-in)</label>
        <p id="user-edit-error" class="text-red-500 text-xs font-semibold hidden"></p>
        <div class="flex gap-3 justify-end pt-4 border-t">
          <button type="button" onclick="NexusApp.showAdminDashboard()" class="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold hover:bg-slate-50 transition-all">Cancel</button>
          <button type="submit" class="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-all shadow-sm">Save changes</button>
        </div>
      </form>`;
    openAdminModal('Edit User', html);
  }

  async function saveUserEdit(id) {
    const val = (field) => (getEl(field)?.value || '').trim();
    const errorEl = getEl('user-edit-error');
    const showError = (message) => {
      if (!errorEl) { showToast(message); return; }
      errorEl.innerText = message;
      errorEl.classList.remove('hidden');
    };

    const email = val('user-edit-email');
    if (!email) { showError('Email is required.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('Enter a valid email address.'); return; }

    const payload = {
      fullName: val('user-edit-name'),
      email,
      is_restricted: Boolean(getEl('user-edit-restricted')?.checked),
    };
    const password = val('user-edit-password');
    if (password) payload.password = password;
    else delete payload.password;

    const res = await apiRequest('PUT', `/admin/users/${id}`, payload);
    if (!res.ok && res.status !== 0) { showError(res.message); return; }

    showToast('Account updated.');
    await showAdminDashboard();
    switchAdminTab('users');
  }

  async function deleteUser(id) {
    const u = (adminUsersState.items || []).find(x => x.id === id);
    showConfirmModal(
      `Delete ${u ? u.email : 'user'}?`,
      `Permanently remove <strong>${escHtml(u ? u.email : id)}</strong>? This cannot be undone.`,
      async () => {
        const res = await apiRequest('DELETE', `/admin/users/${id}`);
        if (!res.ok && res.status !== 0) { showToast(res.message); return; }
        showToast('Account deleted.');
        await showAdminDashboard();
        switchAdminTab('users');
      }
    );
  }

  const STATUS_BADGE = {
    created: 'text-slate-500',
    pickup: 'text-amber-600',
    transit: 'text-blue-600',
    delivered: 'text-emerald-600',
    cancelled: 'text-red-500'
  };

  const STATUS_PILL = {
    created: 'bg-slate-100 text-slate-600',
    pickup: 'bg-amber-50 text-amber-700',
    transit: 'bg-blue-50 text-blue-700',
    delivered: 'bg-emerald-50 text-emerald-700',
    cancelled: 'bg-red-50 text-red-700'
  };

  const STEP_META = {
    created: { title: 'Label Created', desc: 'Sender prepared documentation.' },
    pickup: { title: 'Picked Up', desc: 'Handed over to NEXUS courier.' },
    transit: { title: 'In Transit', desc: 'Moving through regional sorting infrastructure.' },
    delivered: { title: 'Delivered', desc: 'Package signed for at delivery address.' },
  };

  function escHtml(str) {
    const div = document.createElement('div');
    div.appendChild(document.createTextNode(str == null ? '' : String(str)));
    return div.innerHTML;
  }

  function escAttr(str) {
    return escHtml(str).replace(/"/g, '&quot;');
  }

  async function editParcel(id) {
    const p = mockDatabase[id];
    if (!p) return;
    const statusOptions = [...STATUS_ORDER, 'cancelled']
      .map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`)
      .join('');
    const inputClass = 'w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all';
    const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-slate-500';

    const html = `
      <h3 class="font-extrabold text-lg mb-5">Edit: <span class="font-mono text-blue-600">${escHtml(id)}</span></h3>
      <form onsubmit="event.preventDefault(); NexusApp.saveParcelEdit('${escAttr(id)}')" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Origin *</label><input id="edit-origin" value="${escAttr(p.origin)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Destination *</label><input id="edit-destination" value="${escAttr(p.destination)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Pickup address</label><input id="edit-origin-address" value="${escAttr(p.origin_address)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Delivery address</label><input id="edit-destination-address" value="${escAttr(p.destination_address)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Sender name</label><input id="edit-sender-name" value="${escAttr(p.sender_name)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Sender location</label><input id="edit-sender-location" value="${escAttr(p.sender_location)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div><label class="${labelClass}">Status</label><select id="edit-status" class="${inputClass}">${statusOptions}</select></div>
          <div><label class="${labelClass}">Weight (kg)</label><input id="edit-weight" type="number" step="0.1" min="0" value="${escAttr(p.weight)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Service</label><input id="edit-service" value="${escAttr(p.service_tier)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Route</label><input id="edit-route" value="${escAttr(p.route)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Est. delivery</label><input id="edit-eta" value="${escAttr(p.estimated_delivery)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Recipient name</label><input id="edit-recipient-name" value="${escAttr(p.recipient_name)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Recipient email</label><input id="edit-recipient-email" type="email" value="${escAttr(p.recipient_email)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Recipient phone</label><input id="edit-recipient-phone" value="${escAttr(p.recipient_phone)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Package type</label><input id="edit-package-type" value="${escAttr(p.package_type)}" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Declared value ($)</label><input id="edit-declared-value" type="number" min="0" step="0.01" value="${escAttr(p.declared_value)}" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Notes</label><input id="edit-notes" value="${escAttr(p.notes)}" class="${inputClass}" /></div>
        </div>
        <div><label class="${labelClass}">Status note <span class="normal-case text-slate-400">(optional, emailed on status change)</span></label><input id="edit-status-note" placeholder="e.g. Handed to courier" class="${inputClass}" /></div>
        <p id="edit-error" class="text-red-500 text-xs font-semibold hidden"></p>
        <div class="flex gap-3 justify-end pt-4 border-t">
          <button type="button" onclick="NexusApp.showAdminDashboard()" class="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold hover:bg-slate-50 transition-all">Cancel</button>
          <button type="submit" class="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-all shadow-sm">Save changes</button>
        </div>
      </form>`;
    openAdminModal('Edit Parcel', html);
  }

  async function saveParcelEdit(id) {
    const p = mockDatabase[id];
    if (!p) return;
    const val = (field) => (getEl(field)?.value || '').trim();
    const errorEl = getEl('edit-error');
    const showError = (message) => {
      if (!errorEl) { showToast(message); return; }
      errorEl.innerText = message;
      errorEl.classList.remove('hidden');
    };

    const updates = {
      origin: val('edit-origin'),
      origin_address: val('edit-origin-address'),
      destination: val('edit-destination'),
      destination_address: val('edit-destination-address'),
      sender_name: val('edit-sender-name'),
      sender_location: val('edit-sender-location'),
      status: getEl('edit-status')?.value || p.status,
      weight: parseFloat(val('edit-weight')),
      service_tier: val('edit-service'),
      route: val('edit-route'),
      estimated_delivery: val('edit-eta'),
      recipient_name: val('edit-recipient-name'),
      recipient_email: val('edit-recipient-email'),
      recipient_phone: val('edit-recipient-phone'),
      package_type: val('edit-package-type'),
      declared_value: val('edit-declared-value'),
      notes: val('edit-notes'),
    };

    if (!updates.origin || !updates.destination) { showError('Origin and destination are required.'); return; }
    if (!Number.isFinite(updates.weight) || updates.weight < 0) { showError('Enter a valid weight.'); return; }

    const payload = { ...updates };
    const statusNote = val('edit-status-note');
    if (statusNote && updates.status !== p.status) payload.status_description = statusNote;

    if (p.id) {
      const res = await apiRequest('PUT', `/admin/shipments/${p.id}`, payload);
      if (!res.ok && res.status !== 0) { showError(res.message); return; }
    }
    Object.assign(p, updates);
    saveDB();
    showToast('Parcel updated');
    showAdminDashboard();
  }

  async function deleteParcel(id) {
    showConfirmModal(
      `Delete ${id}?`,
      `Permanently remove <strong>${escHtml(id)}</strong>?`,
      async () => {
        const p = mockDatabase[id];
        if (p && p.id) {
          const res = await apiRequest('DELETE', `/admin/shipments/${p.id}`);
          if (!res.ok && res.status !== 0) { showToast(res.message); return; }
        }
        delete mockDatabase[id];
        saveDB();
        showToast('Parcel deleted');
        showAdminDashboard();
      }
    );
  }

  function showConfirmModal(title, message, onConfirm) {
    pendingConfirm = typeof onConfirm === 'function' ? onConfirm : null;
    openModal(title, `
      <div class="space-y-5">
        <p class="text-sm text-slate-600">${message}</p>
        <div class="flex gap-3 justify-end pt-2">
          <button onclick="NexusApp.closeModal()" class="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold hover:bg-slate-50 transition-all">Cancel</button>
          <button onclick="NexusApp.runConfirm()" class="px-5 py-2.5 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-all shadow-sm">Delete</button>
        </div>
      </div>
    `);
  }

  async function runConfirm() {
    const fn = pendingConfirm;
    pendingConfirm = null;
    closeModal();
    if (!fn) return;
    try {
      await fn();
    } catch (err) {
      showToast((err && err.message) || 'Action failed.');
    }
  }

  function renderAddParcelForm() {
    const inputClass = 'w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all';
    const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-slate-500';
    return `
      <h3 class="font-extrabold text-lg mb-5">Add New Parcel</h3>
      <form onsubmit="event.preventDefault(); NexusApp.addParcel()" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Tracking ID <span class="normal-case text-slate-400">(optional)</span></label>
            <input id="add-id" pattern="^NX-[0-9]{8}$" placeholder="Leave blank to auto-generate" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Status</label>
            <select id="add-status" class="${inputClass}">${[...STATUS_ORDER, 'cancelled'].map(s => `<option value="${s}">${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join('')}</select></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Origin *</label><input id="add-origin" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Destination *</label><input id="add-destination" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Pickup address</label><input id="add-origin-address" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Delivery address</label><input id="add-destination-address" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Sender name</label><input id="add-sender-name" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Sender location</label><input id="add-sender-location" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Weight (kg)</label><input id="add-weight" type="number" step="0.1" min="0" value="1.0" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Service</label><input id="add-tier" value="Standard Flow" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Route</label><input id="add-route" placeholder="JFK → LAX" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Est. delivery</label><input id="add-eta" placeholder="June 10, 2026" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="${labelClass}">Recipient name</label><input id="add-recipient-name" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Recipient email</label><input id="add-recipient-email" type="email" class="${inputClass}" /></div>
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div><label class="${labelClass}">Recipient phone</label><input id="add-recipient-phone" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Package type</label><input id="add-package-type" class="${inputClass}" /></div>
          <div><label class="${labelClass}">Declared value ($)</label><input id="add-declared-value" type="number" min="0" step="0.01" class="${inputClass}" /></div>
        </div>
        <div><label class="${labelClass}">Notes</label><input id="add-notes" class="${inputClass}" /></div>
        <p id="add-error" class="text-red-500 text-xs font-semibold hidden"></p>
        <button type="submit" class="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-sm">Add parcel</button>
      </form>`;
  }

  async function addParcel() {
    const val = (field) => (getEl(field)?.value || '').trim();
    const errorEl = getEl('add-error');
    const showError = (message) => {
      if (!errorEl) { showToast(message); return; }
      errorEl.innerText = message;
      errorEl.classList.remove('hidden');
    };

    const rawId = val('add-id').toUpperCase();
    if (rawId && !/^NX-\d{8}$/.test(rawId)) { showError('Tracking ID format: NX-XXXXXXXX, or leave blank.'); return; }
    if (rawId && mockDatabase[rawId]) { showError('A parcel with this tracking ID already exists.'); return; }

    const p = {
      status: getEl('add-status')?.value || 'created',
      origin: val('add-origin'),
      origin_address: val('add-origin-address'),
      destination: val('add-destination'),
      destination_address: val('add-destination-address'),
      sender_name: val('add-sender-name'),
      sender_location: val('add-sender-location'),
      weight: parseFloat(val('add-weight')),
      service_tier: val('add-tier') || 'Standard Flow',
      route: val('add-route'),
      estimated_delivery: val('add-eta'),
      recipient_name: val('add-recipient-name'),
      recipient_email: val('add-recipient-email'),
      recipient_phone: val('add-recipient-phone'),
      package_type: val('add-package-type'),
      declared_value: val('add-declared-value'),
      notes: val('add-notes'),
    };
    if (rawId) p.tracking_id = rawId;
    if (!p.origin || !p.destination) { showError('Origin and destination are required.'); return; }
    if (!Number.isFinite(p.weight) || p.weight < 0) { showError('Enter a valid weight.'); return; }

    const res = await apiRequest('POST', '/admin/shipments', p);
    if (!res.ok && res.status !== 0) { showError(res.message); return; }

    let trackingId = rawId;
    let record = p;
    if (res.ok && res.data) {
      record = { ...p, ...res.data };
      trackingId = res.data.tracking_id;
    } else {
      if (!trackingId) {
        trackingId = generateLocalTrackingId();
        if (!trackingId) { showError('Could not generate a tracking ID. Try again.'); return; }
      }
      record = { ...record, tracking_id: trackingId };
    }
    mockDatabase[trackingId] = record;
    saveDB();
    showToast('Parcel added');
    showAdminDashboard();
  }

  function renderSiteSettings() {
    return `
      <h3 class="font-extrabold text-lg mb-5">Site Settings</h3>
      <form onsubmit="event.preventDefault(); NexusApp.saveSiteSettings()" class="space-y-5">
        <div><label class="text-[11px] font-bold uppercase">Company Name</label>
          <input id="site-company" value="${escHtml(siteSettings.companyName)}" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
        <div><label class="text-[11px] font-bold uppercase">Footer Text</label>
          <input id="site-footer" value="${escHtml(siteSettings.footerText)}" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
        <button type="submit" class="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-sm">Save</button>
      </form>`;
  }

  async function saveSiteSettings() {
    siteSettings.companyName = getEl('site-company').value;
    siteSettings.footerText = getEl('site-footer').value;
    saveSite();
    if (apiAvailable) {
      await apiCall('PUT', '/admin/settings', {
        company_name: siteSettings.companyName,
        footer_text: siteSettings.footerText,
      });
    }
    showToast('Settings saved');
    showAdminDashboard();
  }

  function renderChangePassword() {
    return `
      <h3 class="font-extrabold text-lg mb-5">Change Admin Password</h3>
      <form onsubmit="event.preventDefault(); NexusApp.changeAdminPassword()" class="space-y-5">
        <div><label class="text-[11px] font-bold uppercase">Current Password</label>
          <input id="old-password" type="password" required class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
        <div><label class="text-[11px] font-bold uppercase">New Password <span class="text-slate-400 font-normal lowercase">(min 6 chars)</span></label>
          <input id="new-password" type="password" required minlength="6" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
        <p id="pwd-error" class="text-red-500 text-xs font-semibold hidden">Incorrect current password.</p>
        <button type="submit" class="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-sm">Update</button>
      </form>`;
  }

  async function changeAdminPassword() {
    const old = getEl('old-password').value;
    if (old !== adminCredentials.password) {
      getEl('pwd-error').classList.remove('hidden');
      return;
    }
    const newPwd = getEl('new-password').value;
    if (newPwd.length < 6) { showToast('Min 6 characters'); return; }
    adminCredentials.password = newPwd;
    saveAdmin();
    setAdminSession(true);
    if (apiAvailable) {
      await apiCall('POST', '/admin/change-password', { currentPassword: old, newPassword: newPwd });
    }
    showToast('Password updated');
    showAdminDashboard();
  }

  function renderPublicPricingSettings() {
    const p = pricingConfig;
    return `
      <h3 class="font-extrabold text-lg mb-5">Public Rate Calculator</h3>
      <form onsubmit="event.preventDefault(); NexusApp.savePublicPricing()" class="space-y-5">
        <div class="grid grid-cols-2 gap-4">
          <div><label class="text-[11px] font-bold uppercase">Economy Base ($)</label>
            <input id="pricing-economy" type="number" step="0.01" min="0" value="${p.baseEconomy}" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
          <div><label class="text-[11px] font-bold uppercase">Standard Base ($)</label>
            <input id="pricing-standard" type="number" step="0.01" min="0" value="${p.baseStandard}" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div><label class="text-[11px] font-bold uppercase">Express Base ($)</label>
            <input id="pricing-express" type="number" step="0.01" min="0" value="${p.baseExpress}" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
          <div><label class="text-[11px] font-bold uppercase">Weight Multiplier ($/kg)</label>
            <input id="pricing-multiplier" type="number" step="0.01" min="0" value="${p.weightMultiplier}" class="w-full px-3 py-2.5 border rounded-xl text-sm" /></div>
        </div>
        <button type="submit" class="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-sm">Save</button>
      </form>`;
  }

  async function savePublicPricing() {
    const fields = [
      ['pricing-economy', 'baseEconomy'],
      ['pricing-standard', 'baseStandard'],
      ['pricing-express', 'baseExpress'],
      ['pricing-multiplier', 'weightMultiplier'],
    ];
    const next = {};
    for (const [id, key] of fields) {
      const amount = parseFloat(getEl(id)?.value);
      if (!Number.isFinite(amount) || amount < 0) { showToast('Enter valid non-negative prices.'); return; }
      next[key] = amount;
    }

    if (apiAvailable) {
      const res = await apiRequest('PUT', '/admin/settings', { pricing_config: JSON.stringify(next) });
      if (res.status === 0) apiAvailable = false;
      else if (!res.ok) { showToast(res.message || 'Could not save pricing.'); return; }
    }

    pricingConfig = next;
    savePricing();
    calculateRates();
    showToast('Pricing updated');
    showAdminDashboard();
  }

  async function openEnterpriseDashboard() {
    let analyticsHtml = renderEnterpriseAnalytics();
    if (apiAvailable) {
      const stats = await apiCall('GET', '/admin/stats');
      if (stats) {
        analyticsHtml = renderEnterpriseAnalytics(stats);
      }
    }
    const html = `
      <div class="space-y-8">
        <div class="flex items-center gap-2.5 bg-blue-50 rounded-2xl px-5 py-3 border border-blue-100">
          <span class="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
          <span class="text-xs font-semibold text-blue-800">Enterprise Portal</span>
        </div>
        <div class="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
          <button onclick="NexusApp.switchEntTab('analytics')" class="ent-tab px-4 py-2 rounded-lg text-sm font-semibold bg-slate-100 text-slate-900 transition-all" data-tab="analytics">Analytics</button>
          <button onclick="NexusApp.switchEntTab('api')" class="ent-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="api">API</button>
          <button onclick="NexusApp.switchEntTab('multimodal')" class="ent-tab px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all" data-tab="multimodal">Shipping Rates</button>
        </div>
        <div id="ent-tab-analytics" class="ent-tab-content">${analyticsHtml}</div>
        <div id="ent-tab-api" class="ent-tab-content hidden">${renderEnterpriseApi()}</div>
        <div id="ent-tab-multimodal" class="ent-tab-content hidden">${renderEnterprisePricing()}</div>
      </div>`;
    openEnterpriseModal('Enterprise Dashboard', html);
  }

  function switchEntTab(tab) {
    document.querySelectorAll('.ent-tab').forEach(b => {
      if (b.dataset.tab === tab) {
        b.classList.add('bg-slate-100', 'text-slate-900');
        b.classList.remove('text-slate-600');
      } else {
        b.classList.remove('bg-slate-100', 'text-slate-900');
        b.classList.add('text-slate-600');
      }
    });
    document.querySelectorAll('.ent-tab-content').forEach(d => d.classList.add('hidden'));
    const target = getEl(`ent-tab-${tab}`);
    if (target) target.classList.remove('hidden');
  }

  function renderEnterpriseAnalytics(stats) {
    const parcels = Object.values(mockDatabase);
    stats = (stats && typeof stats === 'object') ? stats : null;
    const total = stats ? stats.total : parcels.length;
    const statusCount = stats?.statusCount || { created: 0, pickup: 0, transit: 0, delivered: 0 };
    const avgWeight = stats ? (stats.avgWeight || 0).toFixed(1) : (total ? (parcels.reduce((a, p) => a + (p.weight || 0), 0) / total).toFixed(1) : '0');
    if (!stats) parcels.forEach(p => { if (statusCount[p.status] !== undefined) statusCount[p.status]++; });
    return `
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="bg-white border border-slate-200 rounded-2xl p-4 text-center">
          <p class="text-xs font-bold uppercase text-slate-500">Total Shipments</p>
          <p class="text-3xl font-extrabold text-slate-900 mt-1">${total}</p>
        </div>
        <div class="bg-white border border-slate-200 rounded-2xl p-4 text-center">
          <p class="text-xs font-bold uppercase text-slate-500">In Transit</p>
          <p class="text-3xl font-extrabold text-amber-500 mt-1">${statusCount.transit || 0}</p>
        </div>
        <div class="bg-white border border-slate-200 rounded-2xl p-4 text-center">
          <p class="text-xs font-bold uppercase text-slate-500">Delivered</p>
          <p class="text-3xl font-extrabold text-emerald-500 mt-1">${statusCount.delivered || 0}</p>
        </div>
        <div class="bg-white border border-slate-200 rounded-2xl p-4 text-center">
          <p class="text-xs font-bold uppercase text-slate-500">Avg Weight</p>
          <p class="text-3xl font-extrabold text-blue-600 mt-1">${avgWeight} kg</p>
        </div>
      </div>
      <div class="bg-white border border-slate-200 rounded-2xl p-5">
        <h4 class="font-bold text-sm mb-3">Status Distribution</h4>
        <div class="space-y-2">
          ${STATUS_ORDER.map(s => {
            const count = statusCount[s] || 0;
            const pct = total ? (count / total * 100) : 0;
            return `<div class="flex items-center gap-3">
              <span class="w-20 text-xs font-semibold capitalize">${s}</span>
              <div class="flex-1 bg-slate-100 rounded-full h-3">
                <div class="bg-blue-600 h-3 rounded-full transition-all" style="width:${pct}%"></div>
              </div>
              <span class="text-xs font-bold w-6 text-right">${count}</span>
            </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  function renderEnterpriseApi() {
    return `
      <div class="space-y-6">
        <div class="bg-slate-900 text-slate-100 rounded-2xl p-5 font-mono text-sm">
          <p class="text-blue-400 font-bold mb-2"># Track a shipment</p>
          <p>GET /api/track/{tracking_id}</p>
          <p class="text-slate-400 mt-1">curl http://localhost:4000/api/track/NX-84729104</p>
        </div>
        <div class="bg-slate-900 text-slate-100 rounded-2xl p-5 font-mono text-sm">
          <p class="text-blue-400 font-bold mb-2"># Get rates</p>
          <p>GET /api/rates?weight=2.5</p>
        </div>
        <div class="bg-slate-900 text-slate-100 rounded-2xl p-5 font-mono text-sm">
          <p class="text-blue-400 font-bold mb-2"># Admin login</p>
          <p>POST /api/admin/login</p>
        </div>
      </div>`;
  }

  function renderEnterprisePricing() {
    const ep = enterprisePricing;
    return `
      <h3 class="font-extrabold text-lg mb-5">Multi-Modal Rates</h3>
      <form onsubmit="event.preventDefault(); NexusApp.saveEnterprisePricingForm()" class="space-y-5">
        <div class="grid grid-cols-2 gap-4">
          <div><label class="text-[11px] font-bold uppercase">Air Base ($)</label>
            <input id="ent-air-base" type="number" step="0.01" min="0" value="${ep.airBase}" class="w-full px-3 py-2 border rounded-xl text-sm" /></div>
          <div><label class="text-[11px] font-bold uppercase">Air $/kg</label>
            <input id="ent-air-perkg" type="number" step="0.01" min="0" value="${ep.airPerKg}" class="w-full px-3 py-2 border rounded-xl text-sm" /></div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div><label class="text-[11px] font-bold uppercase">Ocean Base ($)</label>
            <input id="ent-ocean-base" type="number" step="0.01" min="0" value="${ep.oceanBase}" class="w-full px-3 py-2 border rounded-xl text-sm" /></div>
          <div><label class="text-[11px] font-bold uppercase">Ocean $/kg</label>
            <input id="ent-ocean-perkg" type="number" step="0.01" min="0" value="${ep.oceanPerKg}" class="w-full px-3 py-2 border rounded-xl text-sm" /></div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div><label class="text-[11px] font-bold uppercase">Ground Base ($)</label>
            <input id="ent-ground-base" type="number" step="0.01" min="0" value="${ep.groundBase}" class="w-full px-3 py-2 border rounded-xl text-sm" /></div>
          <div><label class="text-[11px] font-bold uppercase">Ground $/kg</label>
            <input id="ent-ground-perkg" type="number" step="0.01" min="0" value="${ep.groundPerKg}" class="w-full px-3 py-2 border rounded-xl text-sm" /></div>
        </div>
        <button type="submit" class="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-sm">Save</button>
      </form>`;
  }

  async function saveEnterprisePricingForm() {
    enterprisePricing = {
      airBase: parseFloat(getEl('ent-air-base').value) || 0,
      airPerKg: parseFloat(getEl('ent-air-perkg').value) || 0,
      oceanBase: parseFloat(getEl('ent-ocean-base').value) || 0,
      oceanPerKg: parseFloat(getEl('ent-ocean-perkg').value) || 0,
      groundBase: parseFloat(getEl('ent-ground-base').value) || 0,
      groundPerKg: parseFloat(getEl('ent-ground-perkg').value) || 0,
    };
    saveEnterprisePricing();
    if (apiAvailable) {
      await apiCall('PUT', '/admin/settings', { enterprise_pricing: JSON.stringify(enterprisePricing) });
    }
    showToast('Rates saved');
    openEnterpriseDashboard();
  }

  function openEnterpriseModal(title, html) {
    getEl('enterprise-modal-title').innerText = title;
    getEl('enterprise-body').innerHTML = html;
    const modal = getEl('enterprise-modal');
    const content = getEl('enterprise-content-container');
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'false');
    content.classList.remove('scale-95');
  }

  function closeEnterpriseModal() {
    const modal = getEl('enterprise-modal');
    const content = getEl('enterprise-content-container');
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.setAttribute('aria-hidden', 'true');
    content.classList.add('scale-95');
  }

  // ======================== TRACKING ========================
  function formatTrackingTime(value) {
    if (!value) return '';
    const str = String(value);
    if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
      const date = new Date(str);
      if (!Number.isNaN(date.getTime())) {
        return date.toLocaleString('en-US', {
          month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
        });
      }
    }
    return str;
  }

  function trackingEventTimestamp(event) {
    const raw = event.occurred_at || event.time_text || '';
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  function mockTrackingData(data) {
    const history = data.history || {};
    const events = Object.entries(history)
      .filter(([, entry]) => entry && entry.time)
      .map(([status, entry]) => ({
        id: status,
        status,
        description: entry.desc || '',
        time_text: entry.time,
        occurred_at: null,
      }));
    return { ...data, events, last_updated: events.length ? events[events.length - 1].time_text : null };
  }

  function renderTrackingEvents(data) {
    const events = Array.isArray(data.events) ? data.events : [];
    const wrap = getEl('tracking-events-wrap');
    const list = getEl('tracking-events');
    const count = getEl('res-event-count');
    if (!wrap || !list) return;
    if (!events.length) {
      wrap.classList.add('hidden');
      list.innerHTML = '';
      if (count) count.innerText = '';
      return;
    }

    const sorted = [...events].sort((a, b) =>
      trackingEventTimestamp(b) - trackingEventTimestamp(a)
    );
    wrap.classList.remove('hidden');
    if (count) count.innerText = `${events.length} event${events.length === 1 ? '' : 's'}`;
    list.innerHTML = sorted.map((event, index) => {
      const status = String(event.status || 'update');
      const pill = STATUS_PILL[status] || 'bg-slate-100 text-slate-600';
      const when = event.time_text || formatTrackingTime(event.occurred_at) || '—';
      return `<div class="flex gap-3 items-start rounded-xl border border-slate-100 bg-slate-50/60 p-3">
        <span class="mt-1.5 w-2 h-2 rounded-full ${index === 0 ? 'bg-blue-600' : 'bg-slate-300'} flex-shrink-0"></span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${pill}">${escHtml(status)}</span>
            <span class="text-[11px] font-semibold text-slate-400">${escHtml(when)}</span>
          </div>
          <p class="text-xs text-slate-600 mt-1 leading-relaxed">${escHtml(event.description || 'No description provided.')}</p>
        </div>
      </div>`;
    }).join('');
  }

  async function handleTracking() {
    const input = getEl('tracking-input');
    const trackingId = (input.value || '').trim().toUpperCase();
    input.value = trackingId;
    const resultsEl = getEl('tracking-results');
    const errorEl = getEl('tracking-error');
    const loadingEl = getEl('tracking-loading');

    const showError = (message) => {
      if (loadingEl) loadingEl.classList.add('hidden');
      resultsEl.classList.add('hidden');
      const text = errorEl.querySelector('#error-text');
      if (text) text.innerText = message;
      errorEl.classList.remove('hidden');
    };

    if (!trackingId) { showError('Enter a tracking ID.'); return; }
    if (!/^NX-\d{8}$/.test(trackingId)) {
      showError('Invalid tracking ID. Use the format NX-12345678.');
      return;
    }

    if (loadingEl) loadingEl.classList.remove('hidden');
    errorEl.classList.add('hidden');
    resultsEl.classList.add('hidden');

    const res = await apiRequest('GET', `/track/${trackingId}`);
    if (res.ok && res.data) {
      if (loadingEl) loadingEl.classList.add('hidden');
      errorEl.classList.add('hidden');
      displayTrackingResult(res.data);
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', `#track/${trackingId}`);
      }
      return;
    }

    if (res.status === 0 && mockDatabase[trackingId]) {
      if (loadingEl) loadingEl.classList.add('hidden');
      errorEl.classList.add('hidden');
      displayTrackingResult(mockTrackingData(mockDatabase[trackingId]));
      return;
    }

    showError(res.message || 'Shipment not found. Please verify the ID.');
  }

  function displayTrackingResult(data) {
    const status = data.status || 'created';
    const cancelled = status === 'cancelled';

    getEl('res-id').innerText = data.tracking_id || '';
    getEl('res-eta').innerText = cancelled ? 'Cancelled' : (data.estimated_delivery || '—');
    getEl('res-eta').style.color = cancelled ? '#dc2626' : '';
    getEl('res-route').innerText = data.route || [data.origin, data.destination].filter(Boolean).join(' → ');

    const statusEl = getEl('res-status');
    if (statusEl) {
      statusEl.innerText = status;
      statusEl.className = `inline-flex mt-2 text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full ${STATUS_PILL[status] || 'bg-slate-100 text-slate-600'}`;
    }
    const updatedEl = getEl('res-updated');
    if (updatedEl) {
      updatedEl.innerText = data.last_updated ? `Last updated ${formatTrackingTime(data.last_updated)}` : '';
    }

    const senderName = data.sender_name || '';
    const senderLocation = data.sender_location || '';
    const recipientName = data.recipient_name || '';
    const recipientContact = [data.recipient_phone, data.recipient_email].filter(Boolean).join(' \u00b7 ');
    if (getEl('res-sender')) getEl('res-sender').innerText = senderName || '\u2014';
    if (getEl('res-sender-location')) getEl('res-sender-location').innerText = senderLocation;
    if (getEl('res-recipient')) getEl('res-recipient').innerText = recipientName || '\u2014';
    if (getEl('res-recipient-contact')) getEl('res-recipient-contact').innerText = recipientContact;
    const partiesEl = getEl('shipment-parties');
    if (partiesEl) {
      partiesEl.classList.toggle('hidden', !senderName && !senderLocation && !recipientName && !recipientContact);
    }

    const history = data.history || {};
    const currentIndex = STATUS_ORDER.indexOf(status);
    STATUS_ORDER.forEach((step, index) => {
      const dot = getEl(`dot-${step}`);
      const core = getEl(`core-${step}`);
      const title = getEl(`title-${step}`);
      const desc = getEl(`desc-${step}`);
      const timeEl = getEl(`time-${step}`);
      if (!dot || !core || !title || !desc || !timeEl) return;

      const meta = STEP_META[step];
      const entry = history[step] || null;
      const hasEvent = Boolean(entry && entry.time);
      const reached = !cancelled && (currentIndex >= 0 ? index <= currentIndex : hasEvent);
      const active = hasEvent || reached;

      dot.className = "w-7 h-7 rounded-full bg-slate-100 flex-shrink-0 flex items-center justify-center z-10 ring-4 ring-white transition-all duration-500";
      core.className = "w-2.5 h-2.5 rounded-full bg-slate-300 transition-all duration-500";
      title.className = "font-bold text-slate-400 text-sm transition-colors duration-500";
      desc.className = "text-xs text-slate-400 leading-relaxed transition-colors duration-500";
      timeEl.className = "text-[11px] font-semibold text-slate-400";
      title.innerText = meta.title;
      desc.innerText = meta.desc;
      timeEl.innerText = "\u2014";
      dot.classList.remove('timeline-dot-active');

      if (active) {
        dot.classList.remove('bg-slate-100');
        dot.classList.add('bg-blue-50');
        core.classList.remove('bg-slate-300');
        core.classList.add('bg-blue-600');
        title.className = "font-bold text-slate-900 text-sm transition-colors duration-500";
        desc.className = "text-xs text-slate-600 leading-relaxed transition-colors duration-500";
        timeEl.className = "text-[11px] font-bold text-blue-600";
        timeEl.innerText = hasEvent ? formatTrackingTime(entry.time) : 'Pending';
        if (hasEvent && entry.desc) desc.innerText = entry.desc;
        if (step === status) dot.classList.add('timeline-dot-active');
      }
    });

    renderTrackingEvents(data);

    const resultsEl = getEl('tracking-results');
    resultsEl.classList.remove('hidden');
    STATUS_ORDER.forEach((s, i) => {
      const el = getEl(`step-${s}`);
      if (!el) return;
      el.classList.remove('animate-step-in');
      void el.offsetWidth;
      el.classList.add('animate-step-in');
      el.style.animationDelay = `${i * 80}ms`;
    });
    requestAnimationFrame(() => {
      resultsEl.classList.remove('translate-y-4', 'opacity-0');
      resultsEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    initMap(data);
  }

  // ======================== RATE CALCULATOR ========================
  function updateWeightDisplay() {
    getEl('weight-display').innerText = `${getEl('calc-weight').value} kg`;
    calculateRates();
  }

  async function calculateRates() {
    const weight = parseFloat(getEl('calc-weight').value);
    let ratesData = null;

    if (apiAvailable) {
      ratesData = await apiCall('GET', `/rates?weight=${weight}`);
    }

    if (!Array.isArray(ratesData)) {
      const { baseEconomy, baseStandard, baseExpress, weightMultiplier } = pricingConfig;
      ratesData = [
        { name: 'Economy Route', time: '3-5 Business Days', price: baseEconomy + (weight * weightMultiplier), popular: false },
        { name: 'Standard Flow', time: '2 Business Days', price: baseStandard + (weight * weightMultiplier), popular: true },
        { name: 'Express Priority', time: 'Next Day by 12 PM', price: baseExpress + (weight * weightMultiplier), popular: false },
      ];
    }
    const container = getEl('rates-container');
    container.innerHTML = ratesData.map(r => {
      const priceStr = `$${r.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      return `<div class="bg-white border ${r.popular ? 'border-blue-400 ring-2 ring-blue-500/10 shadow-md' : 'border-slate-200/70'} p-6 rounded-3xl flex flex-col justify-between space-y-5 card-premium transition-all duration-300 relative group hover:-translate-y-0.5">
        ${r.popular ? '<span class="absolute -top-3 left-6 text-[10px] font-bold tracking-widest uppercase bg-blue-600 text-white px-3 py-1 rounded-lg shadow-md">Optimal</span>' : ''}
        <div class="space-y-1.5">
          <h4 class="font-extrabold text-slate-900 text-base group-hover:text-blue-600 transition-colors">${r.name}</h4>
          <p class="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>${r.time}
          </p>
        </div>
        <div class="space-y-4">
          <div class="text-2xl font-extrabold text-slate-900 tracking-tight">${priceStr}</div>
          <button onclick="NexusApp.handleBooking('${r.name}','${priceStr}')" class="w-full text-center py-3 text-xs font-bold rounded-xl transition-all active:scale-[0.97] tracking-wide ${r.popular ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-md hover:shadow-lg' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'}">Book Routing</button>
        </div>
      </div>`;
    }).join('');
  }

  function handleBooking(tier, price) {
    const booking = {
      tier,
      price,
      origin: getEl('calc-from').value || '',
      destination: getEl('calc-to').value || '',
      weight: getEl('calc-weight').value || '',
    };
    if (!currentUser) {
      pendingBooking = booking;
      openLoginModal('login');
      showToast('Sign in to complete your booking.');
      return;
    }
    openBookingForm(tier, price, booking);
  }

  function openBookingForm(tier, price, booking) {
    activeBooking = { ...booking, tier, price };
    openModal('Confirm Booking',
      `<div class="space-y-4">
        <div class="bg-blue-50 rounded-2xl p-4 border border-blue-100 flex justify-between items-center gap-4 flex-wrap">
          <div>
            <p class="text-xs font-bold text-blue-600 uppercase tracking-widest">${escHtml(tier)}</p>
            <p class="text-sm font-semibold text-slate-700 mt-1">${escHtml(booking.origin || 'Origin')} &rarr; ${escHtml(booking.destination || 'Destination')}</p>
            <p class="text-xs text-slate-500 mt-0.5">Estimated charge: ${escHtml(price)}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Origin</label>
            <input id="bk-origin" value="${escAttr(booking.origin)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Destination</label>
            <input id="bk-destination" value="${escAttr(booking.destination)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Weight (kg)</label>
            <input id="bk-weight" type="number" step="0.1" min="0.1" value="${escAttr(booking.weight)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Package type</label>
            <input id="bk-package-type" placeholder="Box, envelope..." class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div><label class="text-[10px] font-bold uppercase text-slate-500">Pickup address</label>
          <input id="bk-origin-address" placeholder="Street, city, postal code" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        <div><label class="text-[10px] font-bold uppercase text-slate-500">Delivery address</label>
          <input id="bk-destination-address" placeholder="Street, city, postal code" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Sender name</label>
            <input id="bk-sender-name" value="${escAttr(currentUser?.full_name || '')}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Sender location</label>
            <input id="bk-sender-location" value="${escAttr(booking.origin)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Recipient name</label>
            <input id="bk-recipient-name" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Recipient phone</label>
            <input id="bk-recipient-phone" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div><label class="text-[10px] font-bold uppercase text-slate-500">Recipient email <span class="normal-case text-slate-400">(for updates)</span></label>
          <input id="bk-recipient-email" type="email" placeholder="recipient@email.com" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Declared value ($)</label>
            <input id="bk-declared-value" type="number" min="0" step="0.01" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Notes</label>
            <input id="bk-notes" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <p id="booking-error" class="text-red-500 text-xs font-semibold hidden"></p>
        <button onclick="NexusApp.submitBooking()" class="w-full bg-slate-900 text-white font-bold py-3.5 rounded-xl hover:bg-slate-800 transition-all shadow-sm hover:shadow-md tracking-wide">Confirm &amp; Generate Label</button>
      </div>`
    );
  }

  function readBookingFields() {
    return {
      origin: (getEl('bk-origin')?.value || '').trim(),
      destination: (getEl('bk-destination')?.value || '').trim(),
      weight: parseFloat(getEl('bk-weight')?.value),
      origin_address: (getEl('bk-origin-address')?.value || '').trim(),
      destination_address: (getEl('bk-destination-address')?.value || '').trim(),
      sender_name: (getEl('bk-sender-name')?.value || '').trim(),
      sender_location: (getEl('bk-sender-location')?.value || '').trim(),
      recipient_name: (getEl('bk-recipient-name')?.value || '').trim(),
      recipient_phone: (getEl('bk-recipient-phone')?.value || '').trim(),
      recipient_email: (getEl('bk-recipient-email')?.value || '').trim(),
      package_type: (getEl('bk-package-type')?.value || '').trim(),
      declared_value: getEl('bk-declared-value')?.value,
      notes: (getEl('bk-notes')?.value || '').trim(),
    };
  }

  function bookingError(message) {
    const el = getEl('booking-error');
    if (!el) { showToast(message); return; }
    if (!message) { el.classList.add('hidden'); el.innerText = ''; return; }
    el.innerText = message;
    el.classList.remove('hidden');
  }

  async function submitBooking() {
    const fields = readBookingFields();
    if (!fields.origin || !fields.destination) { bookingError('Origin and destination are required.'); return; }
    if (!Number.isFinite(fields.weight) || fields.weight <= 0) { bookingError('Enter a valid weight.'); return; }

    const payload = { ...fields, service_tier: activeBooking?.tier || 'Standard Flow' };
    const res = await apiRequest('POST', '/shipments', payload);
    if (!res.ok) { bookingError(res.message); return; }

    activeBooking = null;
    const label = res.data.label;
    const input = getEl('tracking-input');
    if (input) input.value = label.tracking_id;
    showToast(`Booked. Tracking ID ${label.tracking_id}`);
    openLabelFromData(label);
  }

  async function openDashboard() {
    if (!currentUser) { openLoginModal('login'); return; }

    const res = await apiRequest('GET', '/shipments?limit=100');
    if (!res.ok) {
      if (res.status === 401) { currentUser = null; updateAuthUI(); openLoginModal('login'); return; }
      showToast(res.message);
      return;
    }

    const items = res.data.items || [];
    const rows = items.map((s) => {
      const canCancel = s.status !== 'delivered' && s.status !== 'cancelled';
      return `<div class="border border-slate-200 rounded-2xl p-4 space-y-3 bg-white">
        <div class="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p class="font-mono font-extrabold text-slate-900">${escHtml(s.tracking_id)}</p>
            <p class="text-xs text-slate-500 mt-0.5">${escHtml(s.origin || '-')} &rarr; ${escHtml(s.destination || '-')}</p>
          </div>
          <span class="text-xs font-bold capitalize ${STATUS_BADGE[s.status] || 'text-slate-500'}">${escHtml(s.status)}</span>
        </div>
        <div class="grid grid-cols-2 gap-2 text-xs text-slate-600">
          <p><span class="text-slate-400 font-semibold">Service:</span> ${escHtml(s.service_tier || '-')}</p>
          <p><span class="text-slate-400 font-semibold">Weight:</span> ${s.weight ? s.weight + ' kg' : '-'}</p>
          <p class="col-span-2"><span class="text-slate-400 font-semibold">ETA:</span> ${escHtml(s.estimated_delivery || '-')}</p>
        </div>
        <div class="flex flex-wrap gap-2 pt-1">
          <button onclick="NexusApp.trackShipment('${escAttr(s.tracking_id)}')" class="text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-all">Track</button>
          <button onclick="NexusApp.viewLabel('${escAttr(s.id)}')" class="text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-2 rounded-lg transition-all">Label</button>
          ${canCancel ? `<button onclick="NexusApp.cancelShipment('${escAttr(s.id)}')" class="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 px-3 py-2 rounded-lg transition-all">Cancel</button>` : ''}
        </div>
      </div>`;
    }).join('');

    openAccountModal('My Shipments', `
      <div class="space-y-6">
        <div class="flex items-center justify-between gap-3 flex-wrap bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3">
          <div>
            <p class="text-sm font-bold text-slate-900">${escHtml(currentUser.full_name || currentUser.email)}</p>
            <p class="text-xs text-slate-500">${escHtml(currentUser.email)}</p>
          </div>
          <div class="flex gap-2">
            <button onclick="NexusApp.openNewShipmentForm()" class="text-xs font-bold bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-all">+ New Shipment</button>
            <button onclick="NexusApp.logout()" class="text-xs font-bold text-red-500 bg-white border border-red-200 px-4 py-2 rounded-lg hover:border-red-300 transition-all">Sign out</button>
          </div>
        </div>
        <div class="space-y-3">
          ${rows || '<div class="text-center py-12 border border-dashed border-slate-200 rounded-2xl"><p class="text-sm font-semibold text-slate-500">No shipments yet.</p><p class="text-xs text-slate-400 mt-1">Book your first shipment to get started.</p></div>'}
        </div>
      </div>`);
  }

  function openNewShipmentForm() {
    openAccountModal('New Shipment', `
      <form onsubmit="event.preventDefault(); NexusApp.createShipment()" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Origin *</label>
            <input id="ns-origin" placeholder="City, country" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Destination *</label>
            <input id="ns-destination" placeholder="City, country" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div><label class="text-[10px] font-bold uppercase text-slate-500">Pickup address</label>
          <input id="ns-origin-address" placeholder="Street, city, postal code" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        <div><label class="text-[10px] font-bold uppercase text-slate-500">Delivery address</label>
          <input id="ns-destination-address" placeholder="Street, city, postal code" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Sender name</label>
            <input id="ns-sender-name" value="${escAttr(currentUser?.full_name || '')}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Sender location</label>
            <input id="ns-sender-location" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Weight (kg) *</label>
            <input id="ns-weight" type="number" step="0.1" min="0.1" value="1.0" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Service</label>
            <select id="ns-service" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all">
              <option value="Economy Route">Economy Route</option>
              <option value="Standard Flow" selected>Standard Flow</option>
              <option value="Express Priority">Express Priority</option>
            </select></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Recipient name</label>
            <input id="ns-recipient-name" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Recipient phone</label>
            <input id="ns-recipient-phone" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Recipient email</label>
            <input id="ns-recipient-email" type="email" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Package type</label>
            <input id="ns-package-type" placeholder="Box, envelope..." class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Declared value ($)</label>
            <input id="ns-declared-value" type="number" min="0" step="0.01" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
          <div><label class="text-[10px] font-bold uppercase text-slate-500">Notes</label>
            <input id="ns-notes" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50/50 focus:outline-none focus:border-blue-400 transition-all" /></div>
        </div>
        <p id="ns-error" class="text-red-500 text-xs font-semibold hidden"></p>
        <div class="flex gap-3 pt-1">
          <button type="button" onclick="NexusApp.openDashboard()" class="px-5 py-3 rounded-xl text-sm font-semibold border border-slate-200 hover:bg-slate-50 transition-all">Back</button>
          <button type="submit" class="flex-1 bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-all shadow-sm">Create shipment</button>
        </div>
      </form>`);
  }

  function newShipmentError(message) {
    const el = getEl('ns-error');
    if (!el) { showToast(message); return; }
    if (!message) { el.classList.add('hidden'); el.innerText = ''; return; }
    el.innerText = message;
    el.classList.remove('hidden');
  }

  async function createShipment() {
    const fields = {
      origin: (getEl('ns-origin')?.value || '').trim(),
      destination: (getEl('ns-destination')?.value || '').trim(),
      origin_address: (getEl('ns-origin-address')?.value || '').trim(),
      destination_address: (getEl('ns-destination-address')?.value || '').trim(),
      sender_name: (getEl('ns-sender-name')?.value || '').trim(),
      sender_location: (getEl('ns-sender-location')?.value || '').trim(),
      weight: parseFloat(getEl('ns-weight')?.value),
      service_tier: getEl('ns-service')?.value || 'Standard Flow',
      recipient_name: (getEl('ns-recipient-name')?.value || '').trim(),
      recipient_phone: (getEl('ns-recipient-phone')?.value || '').trim(),
      recipient_email: (getEl('ns-recipient-email')?.value || '').trim(),
      package_type: (getEl('ns-package-type')?.value || '').trim(),
      declared_value: getEl('ns-declared-value')?.value,
      notes: (getEl('ns-notes')?.value || '').trim(),
    };
    if (!fields.origin || !fields.destination) { newShipmentError('Origin and destination are required.'); return; }
    if (!Number.isFinite(fields.weight) || fields.weight <= 0) { newShipmentError('Enter a valid weight.'); return; }

    const res = await apiRequest('POST', '/shipments', fields);
    if (!res.ok) { newShipmentError(res.message); return; }

    const label = res.data.label;
    const input = getEl('tracking-input');
    if (input) input.value = label.tracking_id;
    showToast(`Shipment ${label.tracking_id} created.`);
    openLabelFromData(label);
  }

  async function cancelShipment(id) {
    if (!window.confirm('Cancel this shipment? This cannot be undone.')) return;
    const res = await apiRequest('POST', `/shipments/${id}/cancel`);
    if (!res.ok) { showToast(res.message); return; }
    showToast('Shipment cancelled.');
    openDashboard();
  }

  async function viewLabel(id) {
    const res = await apiRequest('GET', `/shipments/${id}/label`);
    if (!res.ok) { showToast(res.message); return; }
    openLabelFromData(res.data);
  }

  function trackShipment(trackingId) {
    closeAccountModal();
    const input = getEl('tracking-input');
    if (input) input.value = trackingId;
    handleTracking();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openLabelFromData(label) {
    currentLabel = label;
    closeAccountModal();
    openModal('Shipping Label',
      `<div class="space-y-4">
        <div class="border-2 border-slate-900 rounded-xl p-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-[10px] font-extrabold tracking-widest text-slate-500">NEXUS LOGISTICS</p>
              <p class="font-mono text-lg font-extrabold text-slate-900 mt-1">${escHtml(label.tracking_id)}</p>
              <p class="text-xs font-semibold text-blue-600 mt-1">${escHtml(label.service_tier)}</p>
            </div>
            <img src="${escAttr(label.qr)}" alt="Tracking QR" class="w-20 h-20" />
          </div>
          <div class="grid grid-cols-2 gap-3 mt-4 text-xs">
            <div><p class="font-bold uppercase text-slate-400">From</p><p class="font-semibold text-slate-800">${escHtml(label.origin)}</p><p class="text-slate-500">${escHtml(label.origin_address || '')}</p></div>
            <div><p class="font-bold uppercase text-slate-400">To</p><p class="font-semibold text-slate-800">${escHtml(label.destination)}</p><p class="text-slate-500">${escHtml(label.destination_address || '')}</p></div>
            <div><p class="font-bold uppercase text-slate-400">Sender</p><p class="font-semibold text-slate-800">${escHtml(label.sender_name || '-')}</p><p class="text-slate-500">${escHtml(label.sender_location || '')}</p></div>
            <div><p class="font-bold uppercase text-slate-400">Recipient</p><p class="font-semibold text-slate-800">${escHtml(label.recipient_name || '-')}</p><p class="text-slate-500">${escHtml([label.recipient_phone, label.recipient_email].filter(Boolean).join(' \u00b7 '))}</p></div>
            <div class="col-span-2"><p class="font-bold uppercase text-slate-400">Details</p><p class="font-semibold text-slate-800">${label.weight ? label.weight + ' kg' : '-'} · ${escHtml(label.package_type || 'Parcel')}</p><p class="text-slate-500">ETA: ${escHtml(label.estimated_delivery || '-')}</p></div>
          </div>
        </div>
        <div class="flex gap-2">
          <button onclick="NexusApp.downloadLabelPdf()" class="flex-1 bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-all shadow-sm text-sm">Download PDF</button>
          <button onclick="NexusApp.printLabel()" class="flex-1 bg-slate-100 text-slate-800 font-bold py-3 rounded-xl hover:bg-slate-200 transition-all text-sm">Print</button>
        </div>
        <button onclick="NexusApp.closeModal()" class="w-full text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors">Done</button>
      </div>`);
  }

  function labelHtml(label) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Label ${escHtml(label.tracking_id)}</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;margin:0;padding:24px;color:#0f172a;}
        .label{border:3px solid #0f172a;border-radius:12px;padding:20px;max-width:420px;margin:0 auto;}
        .top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;}
        .brand{font-size:11px;letter-spacing:.18em;color:#64748b;font-weight:700;}
        .id{font-family:monospace;font-size:22px;font-weight:800;margin-top:6px;}
        .tier{color:#2563eb;font-size:12px;font-weight:700;margin-top:4px;}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px;font-size:11px;}
        .k{font-size:9px;text-transform:uppercase;letter-spacing:.1em;color:#94a3b8;font-weight:700;}
        .v{font-weight:700;margin-top:2px;}
        .muted{color:#64748b;}
        img{width:96px;height:96px;}
      </style></head><body>
      <div class="label">
        <div class="top">
          <div><div class="brand">NEXUS LOGISTICS</div><div class="id">${escHtml(label.tracking_id)}</div><div class="tier">${escHtml(label.service_tier)}</div></div>
          <img src="${escAttr(label.qr)}" alt="QR" />
        </div>
        <div class="grid">
          <div><div class="k">From</div><div class="v">${escHtml(label.origin)}</div><div class="muted">${escHtml(label.origin_address || '')}</div></div>
          <div><div class="k">To</div><div class="v">${escHtml(label.destination)}</div><div class="muted">${escHtml(label.destination_address || '')}</div></div>
          <div><div class="k">Sender</div><div class="v">${escHtml(label.sender_name || '-')}</div><div class="muted">${escHtml(label.sender_location || '')}</div></div>
          <div><div class="k">Recipient</div><div class="v">${escHtml(label.recipient_name || '-')}</div><div class="muted">${escHtml([label.recipient_phone, label.recipient_email].filter(Boolean).join(' \u00b7 '))}</div></div>
          <div><div class="k">Details</div><div class="v">${label.weight ? label.weight + ' kg' : '-'} · ${escHtml(label.package_type || 'Parcel')}</div><div class="muted">ETA: ${escHtml(label.estimated_delivery || '-')}</div></div>
        </div>
      </div>
      </body></html>`;
  }

  function downloadLabelPdf() {
    if (!currentLabel) return;
    const jsPDFCtor = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDFCtor) {
      showToast('PDF library unavailable. Opening print view.');
      printLabel();
      return;
    }
    const label = currentLabel;
    const doc = new jsPDFCtor({ unit: 'in', format: [4, 6] });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('NEXUS LOGISTICS', 0.3, 0.4);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.text('SEND IT. TRACK IT. FORGET ABOUT IT.', 0.3, 0.55);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(label.tracking_id, 0.3, 0.95);
    doc.setFontSize(9);
    doc.setTextColor(37, 99, 235);
    doc.text(String(label.service_tier || ''), 0.3, 1.12);
    doc.setTextColor(15, 23, 42);
    if (label.qr) doc.addImage(label.qr, 'PNG', 2.65, 0.25, 1.1, 1.1);
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('FROM', 0.3, 1.55);
    doc.text('TO', 2.05, 1.55);
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(String(label.origin || ''), 0.3, 1.7);
    doc.text(String(label.destination || ''), 2.05, 1.7);
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(String(label.origin_address || ''), 0.3, 1.82, { maxWidth: 1.6 });
    doc.text(String(label.destination_address || ''), 2.05, 1.82, { maxWidth: 1.6 });
    doc.text(String(label.sender_name || ''), 0.3, 1.94, { maxWidth: 1.6 });
    doc.text(String(label.sender_location || ''), 0.3, 2.06, { maxWidth: 1.6 });
    doc.setFontSize(7);
    doc.text('RECIPIENT', 0.3, 2.35);
    doc.text('DETAILS', 2.05, 2.35);
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(String(label.recipient_name || '-'), 0.3, 2.5);
    doc.text(`${label.weight ? label.weight + ' kg' : '-'} / ${label.package_type || 'Parcel'}`, 2.05, 2.5);
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(String(label.recipient_phone || ''), 0.3, 2.62);
    doc.text(`ETA: ${label.estimated_delivery || '-'}`, 2.05, 2.62, { maxWidth: 1.6 });
    doc.text(String(label.recipient_email || ''), 0.3, 2.74, { maxWidth: 1.6 });
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.03);
    doc.rect(0.15, 0.15, 3.7, 5.7);
    doc.save(`nexus-label-${label.tracking_id}.pdf`);
  }

  function printLabel() {
    if (!currentLabel) return;
    const win = window.open('', '_blank', 'width=480,height=760');
    if (!win) { showToast('Allow pop-ups to print the label.'); return; }
    win.document.write(labelHtml(currentLabel));
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 500);
  }

  // ======================== MAP VISUALIZATION ========================
  const CITY_COORDS = {
    'new york': [40.7128, -74.006], 'new york, ny': [40.7128, -74.006], 'jfk': [40.6413, -73.7781],
    'los angeles': [34.0522, -118.2437], 'los angeles, ca': [34.0522, -118.2437], 'lax': [33.9416, -118.4085],
    'chicago': [41.8781, -87.6298], 'chicago, il': [41.8781, -87.6298], 'ord': [41.9742, -87.9073],
    'san francisco': [37.7749, -122.4194], 'san francisco, ca': [37.7749, -122.4194], 'sfo': [37.6213, -122.379],
    'miami': [25.7617, -80.1918], 'miami, fl': [25.7617, -80.1918], 'mia': [25.7959, -80.287],
    'atlanta': [33.749, -84.388], 'atlanta, ga': [33.749, -84.388], 'atl': [33.6407, -84.4277],
    'seattle': [47.6062, -122.3321], 'seattle, wa': [47.6062, -122.3321], 'sea': [47.4502, -122.3088],
    'denver': [39.7392, -104.9903], 'denver, co': [39.7392, -104.9903], 'den': [39.8561, -104.6737],
    'dallas': [32.7767, -96.797], 'dallas, tx': [32.7767, -96.797], 'dfw': [32.8998, -97.0403],
    'houston': [29.7604, -95.3698], 'boston': [42.3601, -71.0589], 'phoenix': [33.4484, -112.074],
    'las vegas': [36.1699, -115.1398], 'london': [51.5074, -0.1278], 'paris': [48.8566, 2.3522],
    'dubai': [25.2048, 55.2708], 'lagos': [6.5244, 3.3792], 'tokyo': [35.6762, 139.6503]
  };

  function lookupCoords(name) {
    if (!name) return null;
    const key = String(name).trim().toLowerCase();
    if (CITY_COORDS[key]) return CITY_COORDS[key];
    const code = key.match(/\b([a-z]{3})\b/i);
    if (code && CITY_COORDS[code[1].toLowerCase()]) return CITY_COORDS[code[1].toLowerCase()];
    for (const [k, v] of Object.entries(CITY_COORDS)) { if (key.includes(k) || k.includes(key)) return v; }
    return null;
  }

  async function geocodePlace(name) {
    const local = lookupCoords(name);
    if (local) return local;
    try {
      const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(name);
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data[0]) return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
    } catch (e) {}
    return null;
  }

  async function initMap(shipment) {
    const container = document.getElementById('tracking-results');
    if (!container) return;
    const existingMap = document.getElementById('tracking-map');
    if (existingMap) existingMap.remove();
    const existingMeta = document.getElementById('tracking-map-meta');
    if (existingMeta) existingMeta.remove();

    const wrap = document.createElement('div');
    wrap.id = 'tracking-map-meta';
    wrap.className = 'mt-6';
    wrap.innerHTML = '<div class="flex items-center justify-between gap-3 mb-3"><h4 class="font-extrabold text-slate-900 text-sm">Route Map</h4><span id="tracking-map-label" class="text-[10px] font-bold uppercase tracking-widest text-slate-400">Live route view</span></div>';
    const mapDiv = document.createElement('div');
    mapDiv.id = 'tracking-map';
    mapDiv.className = 'w-full h-56 md:h-72 rounded-2xl overflow-hidden border border-slate-200 transition-all duration-500';
    mapDiv.style.opacity = '0';
    wrap.appendChild(mapDiv);
    container.appendChild(wrap);

    if (typeof L === 'undefined') {
      mapDiv.innerHTML = '<div class="w-full h-full flex items-center justify-center text-sm text-slate-500 bg-slate-50">Map unavailable.</div>';
      mapDiv.style.opacity = '1';
      return;
    }

    const originName = shipment?.origin || (shipment?.route || '').split(/→|->/)[0]?.trim() || '';
    const destName = shipment?.destination || (shipment?.route || '').split(/→|->/)[1]?.trim() || '';
    const [origin, dest] = await Promise.all([geocodePlace(originName), geocodePlace(destName)]);

    const map = L.map(mapDiv, { scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 18,
    }).addTo(map);

    const markers = [];
    if (origin) markers.push(L.marker(origin).addTo(map).bindPopup('<strong>Origin</strong><br>' + escHtml(originName || 'Origin')));
    if (dest) markers.push(L.marker(dest).addTo(map).bindPopup('<strong>Destination</strong><br>' + escHtml(destName || 'Destination')));

    if (origin && dest) {
      const line = L.polyline([origin, dest], { color: '#2563eb', weight: 3, opacity: 0.85, dashArray: '8 8' }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [28, 28] });
      const label = document.getElementById('tracking-map-label');
      if (label) label.textContent = originName && destName ? (originName + ' → ' + destName) : 'Route view';
    } else if (markers.length === 1) {
      map.setView(markers[0].getLatLng(), 8);
    } else {
      map.setView([39.8283, -98.5795], 4);
      const label = document.getElementById('tracking-map-label');
      if (label) label.textContent = 'Route location unavailable';
    }

    mapDiv.style.opacity = '1';
    setTimeout(() => map.invalidateSize(), 250);
  }

  // ======================== INIT ========================
  function init() {
    initData();
    loadSession();
    updateAuthUI();

    apiCall('GET', '/health').then(data => {
      if (data) {
        apiAvailable = true;
        console.log('[nexus] API connected:', data);
      }
    }).catch(() => {
      apiAvailable = false;
      console.log('[nexus] API unavailable, using localStorage');
    });

    document.getElementById('tracking-input').addEventListener('keypress', function(e) {
      if (e.key === 'Enter') handleTracking();
    });
    document.getElementById('calc-weight').addEventListener('input', updateWeightDisplay);

    document.addEventListener('click', (e) => {
      const menu = document.getElementById('mobile-menu');
      const btn = document.querySelector('[aria-label="Toggle menu"]');
      if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target) && e.target !== btn) {
        menu.classList.add('hidden');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });

    window.addEventListener('scroll', () => {
      const nav = document.getElementById('main-nav');
      if (nav) nav.classList.toggle('nav-scrolled', window.scrollY > 10);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!document.getElementById('account-modal').classList.contains('opacity-0')) closeAccountModal();
        else if (!document.getElementById('admin-modal').classList.contains('opacity-0')) closeAdminModal();
        else if (!document.getElementById('enterprise-modal').classList.contains('opacity-0')) closeEnterpriseModal();
        else if (!document.getElementById('global-modal').classList.contains('opacity-0')) closeModal();
      }
      if (e.ctrlKey && e.shiftKey && e.key === 'A') {
        e.preventDefault();
        openAdminEntry();
      }
    });

    calculateRates();
  }

  return {
    init, toggleMobileMenu, showToast, openModal, closeModal, openLoginModal, setAuthMode,
    openPortal, login, register, logout, loadSession, openDashboard, openNewShipmentForm,
    createShipment, cancelShipment, viewLabel, trackShipment, openLabelFromData,
    downloadLabelPdf, printLabel, openAccountModal, closeAccountModal,
    openAdminEntry, adminLogin, adminLogout, showAdminDashboard, switchAdminTab,
    applyAdminFilters, gotoAdminPage, toggleAllParcels, bulkUpdateStatus,
    openTimelineEditor, saveTimelineEvent, addTimelineEvent, deleteTimelineEvent, updateShipmentStatus,
    editParcel, saveParcelEdit, deleteParcel, addParcel, saveSiteSettings,
    saveRegistrationDate, deleteRegistrationDate,
    loadUsersTab, applyUserFilters, gotoUserPage, editUser, saveUserEdit, deleteUser,
    changeAdminPassword, savePublicPricing, openEnterpriseDashboard, switchEntTab,
    saveEnterprisePricingForm, closeEnterpriseModal, closeAdminModal,
    handleTracking, handleBooking, openBookingForm, submitBooking,
    updateWeightDisplay, calculateRates, showConfirmModal, runConfirm, initMap,
  };
})();

document.addEventListener('DOMContentLoaded', function() { NexusApp.init(); });
