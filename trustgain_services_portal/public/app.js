// ============================================================================
// TRUSTGAIN SERVICES PRIVATE LIMITED - PUBLIC & MEMBER PORTAL ENGINE
// ============================================================================

let USER_TOKEN = sessionStorage.getItem('tg_user_token') || '';
let BOOTSTRAP_DATA = null;
let USER_DATA = null;

const INDIA_STATES_CITIES = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Tirupati", "Kurnool"],
  "Arunachal Pradesh": ["Itanagar", "Tawang", "Naharlagun", "Pasighat"],
  "Assam": ["Guwahati", "Silchar", "Dibrugarh", "Jorhat", "Tezpur"],
  "Bihar": ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Darbhanga", "Purnia"],
  "Chhattisgarh": ["Raipur", "Bhilai", "Bilaspur", "Korba", "Durg"],
  "Delhi": ["New Delhi", "North Delhi", "South Delhi", "East Delhi", "West Delhi", "Dwarka"],
  "Goa": ["Panaji", "Margao", "Vasco da Gama", "Mapusa"],
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar", "Jamnagar"],
  "Haryana": ["Gurugram", "Faridabad", "Panipat", "Ambala", "Karnal", "Hisar"],
  "Himachal Pradesh": ["Shimla", "Manali", "Dharamshala", "Solan", "Mandi"],
  "Jammu & Kashmir": ["Srinagar", "Jammu", "Anantnag", "Baramulla"],
  "Jharkhand": ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Hazaribagh"],
  "Karnataka": ["Bengaluru", "Mysuru", "Hubballi", "Mangaluru", "Belagavi"],
  "Kerala": ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur", "Kollam"],
  "Madhya Pradesh": ["Bhopal", "Indore", "Jabalpur", "Gwalior", "Ujjain"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Nashik", "Thane", "Aurangabad"],
  "Manipur": ["Imphal", "Thoubal", "Bishnupur"],
  "Meghalaya": ["Shillong", "Tura", "Jowai"],
  "Mizoram": ["Aizawl", "Lunglei", "Champhai"],
  "Nagaland": ["Kohima", "Dimapur", "Mokokchung"],
  "Odisha": ["Bhubaneswar", "Cuttack", "Rourkela", "Berhampur", "Sambalpur", "Puri", "Balasore", "Bhadrak", "Baripada", "Jeypore"],
  "Punjab": ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda"],
  "Rajasthan": ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner"],
  "Sikkim": ["Gangtok", "Namchi", "Gyalshing"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"],
  "Telangana": ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar"],
  "Tripura": ["Agartala", "Udaipur", "Dharmanagar"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Varanasi", "Agra", "Prayagraj", "Noida", "Ghaziabad"],
  "Uttarakhand": ["Dehradun", "Haridwar", "Roorkee", "Haldwani", "Nainital"],
  "West Bengal": ["Kolkata", "Howrah", "Durgapur", "Asansol", "Siliguri", "Kharagpur"]
};

function populateStateDropdowns() {
  const stateIds = ['reg_state', 'm_state', 'up_state'];
  stateIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const current = el.value;
    el.innerHTML = '<option value="">-- Select State --</option>';
    Object.keys(INDIA_STATES_CITIES).sort().forEach(st => {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      el.appendChild(opt);
    });
    if (current) el.value = current;
  });
}

function populateCities(stateElId, cityElId, preselectCity = '') {
  const stEl = document.getElementById(stateElId);
  const ctEl = document.getElementById(cityElId);
  if (!stEl || !ctEl) return;
  const cities = INDIA_STATES_CITIES[stEl.value] || [];
  ctEl.innerHTML = cities.length
    ? '<option value="">-- Select City --</option>'
    : '<option value="">-- Select State First --</option>';
  cities.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    ctEl.appendChild(opt);
  });
  if (preselectCity) ctEl.value = preselectCity;
}

async function apiCall(url, method = 'GET', body = null, isFormData = false) {
  const headers = {};
  if (USER_TOKEN) headers['X-User-Token'] = USER_TOKEN;

  const opts = { method, headers };
  if (body) {
    if (isFormData) {
      if (USER_TOKEN) body.append('_userToken', USER_TOKEN);
      opts.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
  }
  const res = await fetch(url, opts);
  return await res.json();
}

function showAlert(elId, msg, type = 'success') {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = `<div class="alert alert-${type}">${msg}</div>`;
  setTimeout(() => { if (el) el.innerHTML = ''; }, 9000);
}

window.addEventListener('DOMContentLoaded', async () => {
  populateStateDropdowns();
  startMotivationalCanvasVideo();

  const params = new URLSearchParams(window.location.search);
  const ref = params.get('ref');
  if (ref) {
    const refInput = document.getElementById('reg_referralId');
    if (refInput) refInput.value = ref;
    showPublicPage('register');
  }

  const boot = await apiCall('/api/bootstrap');
  if (boot.success) {
    BOOTSTRAP_DATA = boot;
    renderPublicBankDetails(boot.companyBank);
    if (boot.userLoggedIn) {
      await loadUserDashboard();
      const returnedOrderId = params.get('order_id');
      if (returnedOrderId) {
        const vRes = await apiCall('/api/user/verify-upi-order', 'POST', { orderId: returnedOrderId });
        alert(vRes.message);
        window.history.replaceState({}, document.title, '/');
        await loadUserDashboard();
      }
    }
  }
});

function renderPublicBankDetails(bank) {
  const box = document.getElementById('publicBankBox');
  if (!box || !bank) return;
  box.innerHTML = `
    <p><strong>Account Name:</strong> ${bank.accountHolderName}</p>
    <p><strong>Bank Name:</strong> ${bank.bankName}</p>
    <p><strong>Account Number:</strong> ${bank.accountNumber}</p>
    <p><strong>IFSC Code:</strong> ${bank.ifscCode}</p>
    <p><strong>UPI ID:</strong> ${bank.upiId || 'trustgainservices@sbi'}</p>
  `;
}

let expCounterStarted = false;
function animateExperienceCounter() {
  if (expCounterStarted) return;
  expCounterStarted = true;
  let current = 1;
  const el = document.getElementById('expCounterNum');
  const timer = setInterval(() => {
    if (el) el.textContent = current;
    if (current >= 16) clearInterval(timer);
    current++;
  }, 95);
}

function showPublicPage(pageId) {
  document.querySelectorAll('.pub-page').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.pub-nav-links a').forEach(a => a.classList.remove('active'));

  const target = document.getElementById('page-' + pageId);
  if (target) target.classList.remove('hidden');

  const navLink = document.getElementById('nav-' + pageId);
  if (navLink) navLink.classList.add('active');

  if (pageId === 'about') {
    expCounterStarted = false;
    animateExperienceCounter();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openLoginModal() { document.getElementById('loginModal').classList.remove('hidden'); }
function openInquiryModal() { document.getElementById('inquiryModal').classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function startMotivationalCanvasVideo() {
  const canvas = document.getElementById('motivationalCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const slides = [
    {
      title: 'TRUSTGAIN SERVICES — CHARITY FOR FOODS',
      subtitle: 'Delivering Nutritious Monthly Ration Kits to Families Across India',
      quote: '"Every ₹950 Ration Kit Feeds a Household & Builds Community Prosperity"',
      bg1: '#064e3b', bg2: '#0a192f'
    },
    {
      title: 'SHIKSHA JYOTI — EDUCATION FOR EVERY CHILD',
      subtitle: 'Books, School Bags & Scholarships for Underprivileged Students',
      quote: '"Educating One Child Illuminates an Entire Generation"',
      bg1: '#1e3a8a', bg2: '#0f172a'
    },
    {
      title: 'SWASTHYA RAKSHA — RURAL HEALTH CAMPS',
      subtitle: 'Free Medical Checkups, Maternal Nutrition & Healthcare Support',
      quote: '"Together We Serve Humanity With Dignity & Transparency"',
      bg1: '#9a3412', bg2: '#111827'
    }
  ];

  let frame = 0;
  function draw() {
    const slideIdx = Math.floor(frame / 240) % slides.length;
    const progress = (frame % 240) / 240;
    const s = slides[slideIdx];

    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, s.bg1);
    grad.addColorStop(1, s.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 110 + Math.sin(frame * 0.05) * 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(28, 24, 130, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.fillText('● MISSION REEL', 42, 42);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 16px Segoe UI, sans-serif';
    ctx.fillText('TRUSTGAIN SERVICES PRIVATE LIMITED', canvas.width / 2, 95);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Segoe UI, sans-serif';
    ctx.fillText(s.title, canvas.width / 2, 148);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '17px Segoe UI, sans-serif';
    ctx.fillText(s.subtitle, canvas.width / 2, 190);

    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'italic bold 16px Segoe UI, sans-serif';
    ctx.fillText(s.quote, canvas.width / 2, 240);

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(0, canvas.height - 6, canvas.width, 6);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, canvas.height - 6, canvas.width * progress, 6);

    ctx.textAlign = 'left';
    frame++;
    requestAnimationFrame(draw);
  }
  draw();
}

async function submitRegistration(e) {
  e.preventDefault();
  const payload = {
    referralId: document.getElementById('reg_referralId').value.trim(),
    fullName: document.getElementById('reg_fullName').value.trim(),
    email: document.getElementById('reg_email').value.trim(),
    mobile: document.getElementById('reg_mobile').value.trim(),
    state: document.getElementById('reg_state').value,
    city: document.getElementById('reg_city').value,
    address: document.getElementById('reg_address').value.trim(),
    password: document.getElementById('reg_password').value,
    confirmPassword: document.getElementById('reg_confirmPassword').value
  };

  const res = await apiCall('/api/register', 'POST', payload);
  if (res.success) {
    showAlert('regAlert', `${res.message}`, 'success');
    document.getElementById('registrationForm').reset();
    document.getElementById('login_memberId').value = res.memberId;
  } else {
    showAlert('regAlert', res.message, 'error');
  }
}

async function submitInquiryForm(e, source) {
  e.preventDefault();
  const prefix = source === 'modal' ? 'm_' : 'c_';
  const payload = {
    fullName: document.getElementById(prefix + 'name').value.trim(),
    mobile: document.getElementById(prefix + 'mobile').value.trim(),
    email: document.getElementById(prefix + 'email').value.trim(),
    state: document.getElementById(prefix + 'state')?.value || '',
    city: document.getElementById(prefix + 'city')?.value || '',
    address: document.getElementById(prefix + 'address')?.value || '',
    message: document.getElementById(prefix + 'msg').value.trim()
  };

  const res = await apiCall('/api/inquiry', 'POST', payload);
  if (res.success) {
    if (source === 'modal') {
      showAlert('inqAlert', res.message, 'success');
      setTimeout(() => closeModal('inquiryModal'), 2000);
    } else {
      alert(res.message);
      e.target.reset();
    }
  } else {
    if (source === 'modal') showAlert('inqAlert', res.message, 'error');
    else alert(res.message);
  }
}

async function submitUserLogin(e) {
  e.preventDefault();
  const memberId = document.getElementById('login_memberId').value.trim();
  const password = document.getElementById('login_password').value;

  const res = await apiCall('/api/user/login', 'POST', { memberId, password });
  if (res.success) {
    USER_TOKEN = res.token;
    sessionStorage.setItem('tg_user_token', USER_TOKEN);
    closeModal('loginModal');
    await loadUserDashboard();
  } else {
    showAlert('loginAlert', res.message, 'error');
  }
}

function toggleSubmenu(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function showUserTab(tabId, btnEl = null) {
  if (USER_DATA && USER_DATA.user && USER_DATA.user.topupLocked && tabId !== 'u-pin-req') {
    alert(USER_DATA.user.lockReason || 'Your ID is deactivated at this Level milestone. Please complete your Top-Up payment first to unlock all options!');
    tabId = 'u-pin-req';
  }
  document.querySelectorAll('.user-tab').forEach(t => t.classList.add('hidden'));
  const target = document.getElementById(tabId);
  if (target) target.classList.remove('hidden');

  if (btnEl && !(USER_DATA && USER_DATA.user && USER_DATA.user.topupLocked)) {
    document.querySelectorAll('#userPanelView .menu-item, #userPanelView .submenu button').forEach(b => b.classList.remove('active'));
    btnEl.classList.add('active');
  }
}

let motPopupShownThisSession = false;

async function loadUserDashboard() {
  const res = await apiCall('/api/user/dashboard');
  if (!res.success) return;

  USER_DATA = res;
  document.getElementById('publicView').classList.add('hidden');
  document.getElementById('userPanelView').classList.remove('hidden');

  const u = res.user;
  const actDateStr = u.activationDate ? new Date(u.activationDate).toLocaleString('en-IN') : 'Not Activated';

  document.getElementById('userTopMeta').innerHTML = `
    <span class="user-meta-pill">Name: <strong>${u.fullName}</strong></span>
    <span class="user-meta-pill">Member ID: <strong>${u.memberId}</strong></span>
    <span class="user-meta-pill">Referral ID: <strong>${u.referralId}</strong></span>
    <span class="user-meta-pill">Package: <strong>${u.activePackage}</strong></span>
    <span class="user-meta-pill">Activated: <strong>${actDateStr}</strong></span>
  `;

  document.getElementById('uDashPhoto').src = u.profilePhoto || '/assets/logo.jpeg';
  document.getElementById('uDashName').textContent = `${u.fullName} (${u.memberId})`;
  document.getElementById('uDashRank').textContent = `${u.rank} (Matrix Level: ${u.currentMatrixLevel || 0} | Top-Ups: ${u.topupsCompleted || 0})`;
  const badgeClass = u.topupLocked ? 'inactive' : u.status.toLowerCase();
  document.getElementById('uDashStatusBadge').innerHTML = `<span class="badge badge-${badgeClass}">${u.status}</span>`;

  const refUrl = `${window.location.origin}/?ref=${u.memberId}`;
  document.getElementById('uRefLinkInput').value = refUrl;

  document.getElementById('kpiDirect').textContent = res.myDirects.length;
  document.getElementById('kpiTeam').textContent = res.myTeam.length;
  document.getElementById('kpiEpins').textContent = `${u.unusedEpins} / ${u.usedEpins}`;
  document.getElementById('kpiWallet').textContent = `₹${u.incomeWallet.toFixed(2)}`;
  document.getElementById('kpiTotalIncome').textContent = `₹${u.totalIncome.toFixed(2)}`;
  document.getElementById('kpiPendingWdr').textContent = `₹${u.pendingWithdrawal.toFixed(2)}`;
  document.getElementById('kpiTotalWdr').textContent = `₹${u.totalWithdrawal.toFixed(2)}`;

  const alertBox = document.getElementById('userPersonalAlerts');
  alertBox.innerHTML = (u.notifications || []).map(n => `
    <div class="alert alert-info" style="display:flex; justify-content:space-between; align-items:center;">
      <span><strong>${n.type}:</strong> ${n.message}</span>
      <button class="btn btn-sm btn-navy" onclick="dismissUserNotif('${n.id}')">OK</button>
    </div>
  `).join('');

  if (!motPopupShownThisSession && res.globalNotifications && res.globalNotifications.length > 0) {
    motPopupShownThisSession = true;
    const latest = res.globalNotifications[0];
    document.getElementById('motTitle').textContent = latest.title;
    document.getElementById('motBody').textContent = latest.message;
    const modal = document.getElementById('userMotivationalModal');
    const closeBtn = document.getElementById('motCloseBtn');
    modal.classList.remove('hidden');

    let sec = 3;
    closeBtn.disabled = true;
    closeBtn.textContent = `Please wait ${sec}s...`;
    const timer = setInterval(() => {
      sec--;
      if (sec <= 0) {
        clearInterval(timer);
        closeBtn.disabled = false;
        closeBtn.textContent = 'Continue to Dashboard';
        closeBtn.onclick = () => modal.classList.add('hidden');
      } else {
        closeBtn.textContent = `Please wait ${sec}s...`;
      }
    }, 1000);
  }

  document.getElementById('profActDate').textContent = actDateStr;
  document.getElementById('profPkgLocked').textContent = `${u.activePackage} (₹${u.investmentAmount})`;
  document.getElementById('up_fullName').value = u.fullName;
  document.getElementById('up_email').value = u.email;
  document.getElementById('up_mobile').value = u.mobile;
  document.getElementById('up_state').value = u.state;
  populateCities('up_state', 'up_city', u.city);
  document.getElementById('up_zip').value = u.zipCode || '';
  document.getElementById('up_address').value = u.address;

  document.getElementById('userKycHistoryBody').innerHTML = res.myKyc.map(k => `
    <tr>
      <td>#${k.revision}</td>
      <td>${k.bankName} (${k.bankBranch})</td>
      <td>${k.accountNumber} / ${k.ifscCode}</td>
      <td>${k.accountHolderName}</td>
      <td>${k.panNumber} / ${k.aadhaarNumber}</td>
      <td><span class="badge badge-${k.status.toLowerCase()}">${k.status}</span></td>
      <td>${new Date(k.submittedAt).toLocaleDateString('en-IN')}</td>
    </tr>
  `).join('') || '<tr><td colspan="7">No KYC submitted yet.</td></tr>';

  document.getElementById('userIncomeBody').innerHTML = res.myIncome.map(i => `
    <tr>
      <td>${new Date(i.date).toLocaleString('en-IN')}</td>
      <td>${i.type}</td>
      <td>${i.fromMemberId}</td>
      <td>${i.level === 0 ? 'Direct' : 'Level ' + i.level}</td>
      <td><strong>₹${i.amount.toFixed(2)}</strong></td>
    </tr>
  `).join('') || '<tr><td colspan="5">No income records yet.</td></tr>';

  document.getElementById('userDirectsBody').innerHTML = res.myDirects.map(d => `
    <tr>
      <td>${d.memberId}</td>
      <td>${d.fullName}</td>
      <td><span class="badge badge-${d.status.toLowerCase()}">${d.status}</span></td>
      <td>${d.activePackage}</td>
    </tr>
  `).join('') || '<tr><td colspan="4">No direct referrals yet.</td></tr>';

  document.getElementById('userTeamBody').innerHTML = res.myTeam.map(t => `
    <tr>
      <td>${t.memberId}</td>
      <td>${t.fullName}</td>
      <td>${t.matrixPosition || '-'}</td>
      <td><span class="badge badge-${t.status.toLowerCase()}">${t.status}</span></td>
    </tr>
  `).join('') || '<tr><td colspan="4">No downline team yet.</td></tr>';

  document.getElementById('userActivationBody').innerHTML = res.myActivations.map(a => `
    <tr>
      <td>${a.id}</td>
      <td>${a.type}</td>
      <td>${a.packageName}</td>
      <td>₹${a.amount}</td>
      <td>${new Date(a.date).toLocaleDateString('en-IN')}</td>
      <td>${a.expiryDate && a.expiryDate.includes('Active Until') ? a.expiryDate : (a.expiryDate ? new Date(a.expiryDate).toLocaleDateString('en-IN') : 'Active Until Next Level Milestone')}</td>
    </tr>
  `).join('') || '<tr><td colspan="6">No activations recorded yet.</td></tr>';

  const qtyInput = document.getElementById('ep_qty');
  if (u.status === 'Inactive') {
    qtyInput.value = 1;
    qtyInput.readOnly = true;
    document.getElementById('epQtyHint').textContent = 'Locked to 1 E-Pin for initial activation.';
  } else {
    qtyInput.readOnly = false;
    document.getElementById('epQtyHint').textContent = 'Customizable E-Pin quantity for active members.';
  }

  const pkgSelect = document.getElementById('ep_pkg');
  pkgSelect.innerHTML = '';
  res.packages.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.dataset.cost = p.cost;
    opt.textContent = `${p.name} — ₹${p.cost}`;
    if (p.type === 'topup' && !u.activationDate) {
      opt.disabled = true;
      opt.textContent += ' (Unlocks After 1st Activation)';
    }
    if (u.topupLocked && p.type !== 'topup') {
      opt.disabled = true;
      opt.textContent += ' (Top-Up Required at Level ' + u.lockedAtLevel + ')';
    }
    if (u.topupLocked && p.type === 'topup') {
      opt.selected = true;
    }
    pkgSelect.appendChild(opt);
  });
  recalcEpinTotal();

  // Enforce full UI lock when u.topupLocked is true (Level 5, 10, or 15 reached)
  applyTopupLockState(u);

  document.getElementById('userPayQrImg').src = res.companyBank.qrImage || '/assets/logo.jpeg';
  document.getElementById('userPayBankDetails').innerHTML = `
    <p><strong>Bank Name:</strong> ${res.companyBank.bankName}</p>
    <p><strong>Account Holder:</strong> ${res.companyBank.accountHolderName}</p>
    <p><strong>Account Number:</strong> ${res.companyBank.accountNumber}</p>
    <p><strong>IFSC Code:</strong> ${res.companyBank.ifscCode}</p>
    <p><strong>UPI ID:</strong> ${res.companyBank.upiId || ''}</p>
  `;

  document.getElementById('userEpinHistBody').innerHTML = res.myEpinRequests.map(e => `
    <tr>
      <td>${new Date(e.createdAt).toLocaleDateString('en-IN')}</td>
      <td>${e.packageName}</td>
      <td>${e.numPins} / ₹${e.totalCost}</td>
      <td>${e.mop} (${e.transactionNo})</td>
      <td><a href="${e.screenshotUrl}" target="_blank">View Proof</a></td>
      <td><span class="badge badge-${e.status.toLowerCase()}">${e.status}</span></td>
    </tr>
  `).join('') || '<tr><td colspan="6">No E-Pin requests yet.</td></tr>';

  document.getElementById('userUsedEpinBody').innerHTML = res.myUsedEpins.map(ue => `
    <tr>
      <td><strong>${ue.epinCode}</strong></td>
      <td>${ue.packageName}</td>
      <td>₹${ue.amount}</td>
      <td>${new Date(ue.usedAt).toLocaleDateString('en-IN')}</td>
    </tr>
  `).join('') || '<tr><td colspan="4">No used E-Pins yet.</td></tr>';

  document.getElementById('wdrAvailBal').textContent = `₹${u.incomeWallet.toFixed(2)}`;
  document.getElementById('wdrDedPct').textContent = res.settings.deductionPercent;
  document.getElementById('wdrLimitsText').textContent = `Min: ₹${res.settings.minWithdraw} | Max Daily Limit: ₹${res.settings.maxWithdraw} (Excess flushes to company account)`;

  document.getElementById('userPayoutHistBody').innerHTML = res.myWithdrawals.map(w => `
    <tr>
      <td>${new Date(w.createdAt).toLocaleDateString('en-IN')}</td>
      <td>₹${w.requestedAmount}</td>
      <td>₹${w.flushedAmount || 0}</td>
      <td>₹${w.deductionAmount} (${w.deductionPercent}%)</td>
      <td><strong>₹${w.netPayout}</strong></td>
      <td><span class="badge badge-${w.status.toLowerCase()}">${w.status}</span></td>
    </tr>
  `).join('') || '<tr><td colspan="6">No withdrawal history yet.</td></tr>';

  const rationBox = document.getElementById('userRationBox');
  if (u.rationApproved) {
    rationBox.innerHTML = `
      <div class="alert alert-success">
        <strong>Congratulations! Monthly Ration Facility is ACTIVE for your ID (${u.memberId}).</strong><br/>
        Months Completed: <strong>${u.rationMonthsUsed} / 11 Months</strong>
      </div>
      <div style="background:#f8fafc; padding:18px; border-radius:12px; border:2px dashed var(--gold-light); margin-bottom:16px;">
        <div style="font-size:13px; color:var(--text-muted);">This Month's Auto-Generated Ration Verification Passcode:</div>
        <div style="font-size:26px; font-weight:900; color:var(--navy); letter-spacing:2px; margin:6px 0;">
          ${u.rationCurrentPasscode}
        </div>
        <div style="font-size:12px; color:var(--text-muted);">
          Share this one-time passcode with Trustgain Admin / District Ration Hub to claim this month's ration kit. Once redeemed, it expires automatically and a fresh code generates next month (up to 11 months).
        </div>
      </div>
      <p style="font-size:14px;"><strong>Ration Dispatch Contact:</strong> +91 9142655452 | girishchandramandal756@gmail.com</p>
    `;
  } else {
    rationBox.innerHTML = `
      <div class="alert alert-info">
        <strong>Eligibility Status:</strong> Active ID + 2 Direct Referrals unlocks Monthly Ration Facility upon Admin Approval (${u.rationMonthsUsed}/11 months completed).
      </div>
      <p style="font-size:14px;">Contact Support for Ration Queries: <strong>+91 9142655452</strong></p>
    `;
  }
}

function copyRefLink() {
  const inp = document.getElementById('uRefLinkInput');
  inp.select();
  navigator.clipboard.writeText(inp.value);
  alert('Referral link copied: ' + inp.value);
}

function shareWhatsApp() {
  const link = document.getElementById('uRefLinkInput').value;
  const text = encodeURIComponent(`Join Trustgain Services Private Limited for Monthly Ration Security & 2x20 Matrix Income! Register here: ${link}`);
  window.open(`https://wa.me/?text=${text}`, '_blank');
}

function recalcEpinTotal() {
  const pkgSel = document.getElementById('ep_pkg');
  const qty = parseInt(document.getElementById('ep_qty').value || '1', 10);
  if (!pkgSel || pkgSel.selectedIndex < 0) return;
  const cost = parseFloat(pkgSel.options[pkgSel.selectedIndex].dataset.cost || '0');
  document.getElementById('ep_totalCost').value = `₹${(cost * qty).toFixed(2)}`;
}

function calcNetPayout() {
  if (!USER_DATA) return;
  const amt = parseFloat(document.getElementById('wdr_amount').value || '0');
  const maxAllowed = Math.min(USER_DATA.settings.maxWithdraw, 25000);
  const eligible = Math.min(amt, maxAllowed);
  const pct = USER_DATA.settings.deductionPercent;
  const ded = (eligible * pct) / 100;
  const net = Math.max(0, eligible - ded);
  document.getElementById('wdrDedAmt').textContent = `- ₹${ded.toFixed(2)}`;
  document.getElementById('wdrNetAmt').textContent = `₹${net.toFixed(2)}`;
}

async function submitProfileUpdate(e) {
  e.preventDefault();
  const fd = new FormData();
  fd.append('fullName', document.getElementById('up_fullName').value.trim());
  fd.append('email', document.getElementById('up_email').value.trim());
  fd.append('mobile', document.getElementById('up_mobile').value.trim());
  fd.append('state', document.getElementById('up_state').value);
  fd.append('city', document.getElementById('up_city').value);
  fd.append('zipCode', document.getElementById('up_zip').value.trim());
  fd.append('address', document.getElementById('up_address').value.trim());

  const photoFile = document.getElementById('up_photo').files[0];
  if (photoFile) {
    if (photoFile.size > 200 * 1024) {
      return showAlert('profAlert', 'Profile photo must not exceed 200KB.', 'error');
    }
    fd.append('profilePhoto', photoFile);
  }

  const res = await apiCall('/api/user/profile', 'POST', fd, true);
  if (res.success) {
    showAlert('profAlert', res.message, 'success');
    await loadUserDashboard();
  } else {
    showAlert('profAlert', res.message, 'error');
  }
}

async function submitPasswordChange(e) {
  e.preventDefault();
  const res = await apiCall('/api/user/password', 'POST', {
    oldPassword: document.getElementById('cp_old').value,
    newPassword: document.getElementById('cp_new').value,
    confirmPassword: document.getElementById('cp_confirm').value
  });
  if (res.success) {
    showAlert('passAlert', res.message, 'success');
    e.target.reset();
  } else {
    showAlert('passAlert', res.message, 'error');
  }
}

async function submitKycForm(e) {
  e.preventDefault();
  const res = await apiCall('/api/user/kyc', 'POST', {
    bankName: document.getElementById('kyc_bankName').value.trim(),
    bankBranch: document.getElementById('kyc_bankBranch').value.trim(),
    accountNumber: document.getElementById('kyc_accNum').value.trim(),
    ifscCode: document.getElementById('kyc_ifsc').value.trim(),
    accountHolderName: document.getElementById('kyc_holder').value.trim(),
    panNumber: document.getElementById('kyc_pan').value.trim(),
    aadhaarNumber: document.getElementById('kyc_aadhaar').value.trim()
  });
  if (res.success) {
    showAlert('kycAlert', res.message, 'success');
    e.target.reset();
    await loadUserDashboard();
  } else {
    showAlert('kycAlert', res.message, 'error');
  }
}

async function submitEpinRequest(e) {
  e.preventDefault();
  const fd = new FormData();
  fd.append('numPins', document.getElementById('ep_qty').value);
  fd.append('packageId', document.getElementById('ep_pkg').value);
  fd.append('mop', document.getElementById('ep_mop').value);
  fd.append('transactionNo', document.getElementById('ep_txn').value.trim());
  fd.append('remark', document.getElementById('ep_remark').value.trim());
  const file = document.getElementById('ep_file').files[0];
  if (file) fd.append('paymentScreenshot', file);

  const res = await apiCall('/api/user/epin-request', 'POST', fd, true);
  if (res.success) {
    showAlert('epinAlert', res.message, 'success');
    e.target.reset();
    await loadUserDashboard();
  } else {
    showAlert('epinAlert', res.message, 'error');
  }
}

async function submitWithdrawal(e) {
  e.preventDefault();
  const amount = document.getElementById('wdr_amount').value;
  const res = await apiCall('/api/user/withdraw', 'POST', { amount });
  if (res.success) {
    showAlert('wdrAlert', res.message, 'success');
    e.target.reset();
    await loadUserDashboard();
  } else {
    showAlert('wdrAlert', res.message, 'error');
  }
}

async function dismissUserNotif(notifId) {
  await apiCall('/api/user/dismiss-notification', 'POST', { notifId });
  await loadUserDashboard();
}

async function userLogout() {
  await apiCall('/api/user/logout', 'POST');
  USER_TOKEN = '';
  sessionStorage.removeItem('tg_user_token');
  document.getElementById('userPanelView').classList.add('hidden');
  document.getElementById('publicView').classList.remove('hidden');
  showPublicPage('home');
}


async function startOnlineUpiCheckout() {
  const packageId = document.getElementById('ep_pkg').value;
  const numPins = document.getElementById('ep_qty').value;
  const res = await apiCall('/api/user/create-upi-order', 'POST', { packageId, numPins });
  if (!res.success) {
    return showAlert('epinAlert', res.message, 'error');
  }
  if (typeof Cashfree === 'undefined') {
    return showAlert('epinAlert', 'Cashfree SDK blocked or offline. Please use the QR / Bank Transfer screenshot upload method.', 'error');
  }
  const cashfree = Cashfree({ mode: res.env });
  cashfree.checkout({
    paymentSessionId: res.paymentSessionId,
    redirectTarget: '_self'
  });
}


function applyTopupLockState(u) {
  const sidebarButtons = document.querySelectorAll('#userPanelView .sidebar-menu .menu-item, #userPanelView .sidebar-menu .submenu button');
  const topbarButtons = document.querySelectorAll('#userPanelView .panel-topbar button');

  if (u.topupLocked) {
    // Disable all sidebar options except E-Pin Request and Logout
    sidebarButtons.forEach(btn => {
      const label = btn.textContent.trim();
      if (label === 'E-Pin Request' || label === 'Logout' || label.startsWith('Pin Request')) {
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
      } else {
        btn.disabled = true;
        btn.style.opacity = '0.38';
        btn.style.pointerEvents = 'none';
        btn.title = `Locked at Level ${u.lockedAtLevel} — Complete Top-Up to Unlock`;
      }
    });

    // Disable topbar Edit Profile & Account Setting buttons
    topbarButtons.forEach(btn => {
      btn.disabled = true;
      btn.style.opacity = '0.4';
      btn.style.pointerEvents = 'none';
    });

    // Ensure Pin Request submenu is open and highlight E-Pin Request
    const pinSub = document.getElementById('u-pin-sub');
    if (pinSub) pinSub.classList.remove('hidden');

    // Force open E-Pin Request Top-Up screen immediately
    document.querySelectorAll('.user-tab').forEach(t => t.classList.add('hidden'));
    const pinReqTab = document.getElementById('u-pin-req');
    if (pinReqTab) pinReqTab.classList.remove('hidden');

    // Show prominent lock notice inside E-Pin Request
    showAlert(
      'epinAlert',
      `<strong>ID DEACTIVATED AT LEVEL ${u.lockedAtLevel}:</strong> ${u.lockReason} Only Top-Up payment is open until Admin approves your Top-Up.`,
      'error'
    );
  } else {
    // Unlock all sidebar and topbar options when Active
    sidebarButtons.forEach(btn => {
      btn.disabled = false;
      btn.style.opacity = '1';
      btn.style.pointerEvents = 'auto';
      btn.title = '';
    });
    topbarButtons.forEach(btn => {
      btn.disabled = false;
      btn.style.opacity = '1';
      btn.style.pointerEvents = 'auto';
    });
  }
}
