// ============================================================================
// TRUSTGAIN SERVICES PRIVATE LIMITED - DEDICATED ADMIN PORTAL ENGINE
// ============================================================================

let ADMIN_TOKEN = sessionStorage.getItem('tg_admin_token') || '';
let ADMIN_DATA = null;

async function adminApiCall(url, method = 'GET', body = null, isFormData = false) {
  const headers = {};
  if (ADMIN_TOKEN) headers['X-Admin-Token'] = ADMIN_TOKEN;

  const opts = { method, headers };
  if (body) {
    if (isFormData) {
      if (ADMIN_TOKEN) body.append('_adminToken', ADMIN_TOKEN);
      opts.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
  }
  const res = await fetch(url, opts);
  return await res.json();
}

function showAdminAlert(elId, msg, type = 'success') {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = `<div class="alert alert-${type}">${msg}</div>`;
  setTimeout(() => { if (el) el.innerHTML = ''; }, 7000);
}

window.addEventListener('DOMContentLoaded', async () => {
  if (ADMIN_TOKEN) {
    const res = await adminApiCall('/api/admin/dashboard');
    if (res.success) {
      renderAdminPanel(res);
    } else {
      ADMIN_TOKEN = '';
      sessionStorage.removeItem('tg_admin_token');
    }
  }
});

async function submitAdminLogin(e) {
  e.preventDefault();
  const adminId = document.getElementById('admin_id').value.trim();
  const password = document.getElementById('admin_pass').value;

  const res = await adminApiCall('/api/admin/login', 'POST', { adminId, password });
  if (res.success) {
    ADMIN_TOKEN = res.token;
    sessionStorage.setItem('tg_admin_token', ADMIN_TOKEN);
    await loadAdminDashboard();
  } else {
    showAdminAlert('adminLoginAlert', res.message, 'error');
  }
}

function toggleSubmenu(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function showAdminTab(tabId, btnEl = null) {
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.add('hidden'));
  const target = document.getElementById(tabId);
  if (target) target.classList.remove('hidden');

  if (btnEl) {
    document.querySelectorAll('#adminPanelView .menu-item, #adminPanelView .submenu button').forEach(b => b.classList.remove('active'));
    btnEl.classList.add('active');
  }
}

async function loadAdminDashboard() {
  const res = await adminApiCall('/api/admin/dashboard');
  if (!res.success) return;
  renderAdminPanel(res);
}

function renderAdminPanel(res) {
  ADMIN_DATA = res;
  document.getElementById('adminLoginScreen').classList.add('hidden');
  document.getElementById('adminPanelView').classList.remove('hidden');

  const m = res.metrics;
  document.getElementById('adminKpiGrid').innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Total Turnover</div><div class="kpi-val">₹${m.totalTurnover.toFixed(2)}</div></div>
    <div class="kpi-card gold"><div class="kpi-label">Today Turnover</div><div class="kpi-val">₹${m.todayTurnover.toFixed(2)}</div></div>
    <div class="kpi-card navy"><div class="kpi-label">Total General Payout</div><div class="kpi-val">₹${m.totalGeneralPayout.toFixed(2)}</div></div>
    <div class="kpi-card"><div class="kpi-label">Today General Payout</div><div class="kpi-val">₹${m.todayGeneralPayout.toFixed(2)}</div></div>
    <div class="kpi-card gold"><div class="kpi-label">Total Daily Payout</div><div class="kpi-val">₹${m.totalDailyPayout.toFixed(2)}</div></div>
    <div class="kpi-card navy"><div class="kpi-label">Reserve / Reward Pool</div><div class="kpi-val">₹${m.totalRewardPayout.toFixed(2)}</div></div>
    <div class="kpi-card"><div class="kpi-label">Active Member</div><div class="kpi-val">${m.activeMembers}</div></div>
    <div class="kpi-card gold"><div class="kpi-label">Inactive Member</div><div class="kpi-val">${m.inactiveMembers}</div></div>
    <div class="kpi-card navy"><div class="kpi-label">Total Member</div><div class="kpi-val">${m.totalMembers}</div></div>
    <div class="kpi-card"><div class="kpi-label">Total Wallet Balance</div><div class="kpi-val">₹${m.totalWalletBalance.toFixed(2)}</div></div>
    <div class="kpi-card gold"><div class="kpi-label">Total Withdrawal</div><div class="kpi-val">₹${m.totalWithdrawal.toFixed(2)}</div></div>
    <div class="kpi-card navy"><div class="kpi-label">Pending Withdrawal</div><div class="kpi-val">₹${m.pendingWithdrawal.toFixed(2)}</div></div>
    <div class="kpi-card"><div class="kpi-label">Today Joining</div><div class="kpi-val">${m.todayJoining}</div></div>
  `;

  document.getElementById('adminRationBody').innerHTML = res.rationEligibleUsers.map(r => `
    <tr>
      <td><strong>${r.memberId}</strong></td>
      <td>${r.fullName}</td>
      <td>${r.mobile}</td>
      <td>${r.directs}</td>
      <td>${r.rationMonthsUsed} / 11</td>
      <td><strong>${r.rationCurrentPasscode || 'Pending Approval'}</strong></td>
      <td>
        ${!r.rationApproved
          ? `<button class="btn btn-sm btn-primary" onclick="adminApproveRation('${r.memberId}')">Approve Ration</button>`
          : (!r.rationPasscodeUsedThisMonth
              ? `<button class="btn btn-sm btn-gold" onclick="adminVerifyRationCode('${r.memberId}')">Verify & Mark Delivered</button>`
              : `<span class="badge badge-active">Delivered This Month</span>`)
        }
      </td>
    </tr>
  `).join('') || '<tr><td colspan="7">No eligible members (2+ active directs required).</td></tr>';

  document.getElementById('adminGenPayoutBody').innerHTML = res.incomeLedger.map(i => `
    <tr>
      <td>${new Date(i.date).toLocaleString('en-IN')}</td>
      <td><strong>${i.memberId}</strong></td>
      <td>${i.fromMemberId}</td>
      <td>${i.type}</td>
      <td>${i.level === 0 ? 'Direct' : 'L' + i.level}</td>
      <td><strong>₹${i.amount.toFixed(2)}</strong></td>
    </tr>
  `).join('') || '<tr><td colspan="6">No payouts generated yet.</td></tr>';

  document.getElementById('adminNotifList').innerHTML = res.notifications.map(n => `
    <div style="background:#f8fafc; padding:12px; border-radius:8px; border:1px solid var(--border); margin-bottom:10px; display:flex; justify-content:space-between; gap:10px;">
      <div>
        <strong>${n.title}</strong>
        <p style="font-size:13px; color:var(--text-muted);">${n.message}</p>
      </div>
      <button class="btn btn-sm btn-danger" onclick="adminDeleteNotif('${n.id}')">Delete</button>
    </div>
  `).join('');

  document.getElementById('ab_bankName').value = res.companyBank.bankName || '';
  document.getElementById('ab_accNum').value = res.companyBank.accountNumber || '';
  document.getElementById('ab_ifsc').value = res.companyBank.ifscCode || '';
  document.getElementById('ab_holder').value = res.companyBank.accountHolderName || '';
  document.getElementById('ab_upi').value = res.companyBank.upiId || '';

  const pkgEditSel = document.getElementById('ap_editId');
  pkgEditSel.innerHTML = '<option value="">-- Create New Package --</option>';
  document.getElementById('adminPkgList').innerHTML = res.packages.map(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.name} (₹${p.cost})`;
    pkgEditSel.appendChild(opt);
    return `
      <div style="background:#f8fafc; padding:12px; border-radius:8px; border:1px solid var(--border); margin-bottom:10px;">
        <strong>${p.name}</strong> <span class="badge badge-active">${p.type.toUpperCase()}</span>
        <div style="font-size:14px; color:var(--emerald); font-weight:700;">Cost: ₹${p.cost} | BV: ${p.bv}</div>
        <div style="font-size:12px; color:var(--text-muted);">${p.description}</div>
      </div>
    `;
  }).join('');

  document.getElementById('as_min').value = res.settings.minWithdraw;
  document.getElementById('as_max').value = res.settings.maxWithdraw;
  document.getElementById('as_ded').value = res.settings.deductionPercent;
  document.getElementById('as_dir').value = res.settings.directsRequiredForWithdraw;

  document.getElementById('apw_name').value = res.adminProfile.username;
  document.getElementById('apw_email').value = res.adminProfile.email;

  document.getElementById('adminInqBody').innerHTML = res.inquiries.map(iq => `
    <tr>
      <td>${new Date(iq.createdAt).toLocaleDateString('en-IN')}</td>
      <td><strong>${iq.fullName}</strong></td>
      <td>${iq.mobile}</td>
      <td>${iq.email}</td>
      <td>${iq.city} ${iq.state}</td>
      <td>${iq.address}</td>
      <td>${iq.message}</td>
    </tr>
  `).join('') || '<tr><td colspan="7">No public inquiries yet.</td></tr>';
}

function showAdminAssoc(filter, btnEl) {
  showAdminTab('a-associates', btnEl);
  if (!ADMIN_DATA) return;
  let list = ADMIN_DATA.users;
  let title = 'All Associates';
  if (filter === 'active') { list = list.filter(u => u.status === 'Active'); title = 'Active Associates'; }
  else if (filter === 'inactive') { list = list.filter(u => u.status !== 'Active'); title = 'Inactive Associates'; }
  else if (filter === 'team') { title = 'Full 2×20 Matrix Team Placement Tree'; }

  document.getElementById('adminAssocTitle').textContent = `${title} (${list.length})`;
  document.getElementById('adminAssocBody').innerHTML = list.map(u => `
    <tr>
      <td><strong>${u.memberId}</strong></td>
      <td>${u.fullName}<br/><small style="color:var(--text-muted);">${u.email}</small></td>
      <td>${u.referralId} ${u.matrixParentId ? `(Under ${u.matrixParentId} ${u.matrixPosition})` : (u.matrixPosition === 'ROOT' ? '(ROOT)' : '')}</td>
      <td>${u.mobile}</td>
      <td>${u.city}, ${u.state}<br/><small>${u.address}</small></td>
      <td><span class="badge badge-${u.status.toLowerCase()}">${u.status}</span></td>
      <td>${u.activationDate ? new Date(u.activationDate).toLocaleDateString('en-IN') : '-'}</td>
      <td>Directs: ${u.directs} | Team: ${u.teamSize}</td>
      <td>${u.kycDetail ? `${u.kycDetail.bankName} (${u.kycDetail.accountNumber})` : 'No KYC'}</td>
    </tr>
  `).join('') || '<tr><td colspan="9">No registered members yet.</td></tr>';
}

function showAdminKyc(statusFilter, btnEl) {
  showAdminTab('a-kyc', btnEl);
  if (!ADMIN_DATA) return;
  const list = ADMIN_DATA.kycRequests.filter(k => k.status === statusFilter);
  document.getElementById('adminKycTitle').textContent = `${statusFilter} KYC Requests (${list.length})`;
  document.getElementById('adminKycBody').innerHTML = list.map(k => `
    <tr>
      <td><strong>${k.memberId}</strong><br/>${k.fullName}</td>
      <td>${k.mobile}</td>
      <td>${k.bankName}<br/><small>${k.bankBranch}</small></td>
      <td>${k.accountNumber}<br/><strong>${k.ifscCode}</strong></td>
      <td>${k.accountHolderName}</td>
      <td>PAN: ${k.panNumber}<br/>Aadhaar: ${k.aadhaarNumber}</td>
      <td><span class="badge badge-${k.status.toLowerCase()}">${k.status}</span></td>
      <td>
        ${k.status === 'Pending' ? `
          <button class="btn btn-sm btn-primary" onclick="adminProcessKyc('${k.id}', 'Accepted')">Approve</button>
          <button class="btn btn-sm btn-danger" onclick="adminProcessKyc('${k.id}', 'Rejected')">Reject</button>
        ` : '-'}
      </td>
    </tr>
  `).join('') || `<tr><td colspan="8">No ${statusFilter} KYC requests.</td></tr>`;
}

function showAdminEpin(statusFilter, btnEl) {
  showAdminTab('a-epin', btnEl);
  if (!ADMIN_DATA) return;
  const list = ADMIN_DATA.epinRequests.filter(e => e.status === statusFilter);
  document.getElementById('adminEpinTitle').textContent = `${statusFilter} E-Pin Requests (${list.length})`;
  document.getElementById('adminEpinBody').innerHTML = list.map(e => `
    <tr>
      <td>${new Date(e.createdAt).toLocaleDateString('en-IN')}</td>
      <td><strong>${e.memberId}</strong><br/>${e.fullName}</td>
      <td>${e.packageName}</td>
      <td>${e.numPins} Pin(s) — <strong>₹${e.totalCost}</strong></td>
      <td>${e.mop}<br/>UTR: <strong>${e.transactionNo}</strong></td>
      <td><a href="${e.screenshotUrl}" target="_blank" class="btn btn-sm btn-outline">View Screenshot</a></td>
      <td><span class="badge badge-${e.status.toLowerCase()}">${e.status}</span></td>
      <td>
        ${e.status === 'Pending' ? `
          <button class="btn btn-sm btn-primary" onclick="adminProcessEpin('${e.id}', 'Accepted')">Accept & Activate</button>
          <button class="btn btn-sm btn-danger" onclick="adminProcessEpin('${e.id}', 'Rejected')">Reject</button>
        ` : '-'}
      </td>
    </tr>
  `).join('') || `<tr><td colspan="8">No ${statusFilter} E-Pin requests.</td></tr>`;
}

function showAdminWdr(statusFilter, btnEl) {
  showAdminTab('a-withdrawal', btnEl);
  if (!ADMIN_DATA) return;
  const list = ADMIN_DATA.withdrawals.filter(w => w.status === statusFilter);
  document.getElementById('adminWdrTitle').textContent = `${statusFilter} Withdrawal Requests (${list.length})`;
  document.getElementById('adminWdrBody').innerHTML = list.map(w => `
    <tr>
      <td>${new Date(w.createdAt).toLocaleDateString('en-IN')}</td>
      <td><strong>${w.memberId}</strong><br/>${w.fullName}</td>
      <td>₹${w.requestedAmount}</td>
      <td>₹${w.deductionAmount} (${w.deductionPercent}%)</td>
      <td><strong style="color:var(--emerald); font-size:15px;">₹${w.netPayout}</strong></td>
      <td>${w.bankDetails.bankName} | A/C: ${w.bankDetails.accountNumber} | IFSC: ${w.bankDetails.ifscCode} (${w.bankDetails.accountHolderName})</td>
      <td><span class="badge badge-${w.status.toLowerCase()}">${w.status}</span></td>
      <td>
        ${w.status === 'Processing' ? `
          <button class="btn btn-sm btn-primary" onclick="adminProcessWdr('${w.id}', 'Accepted')">Pay Now</button>
          <button class="btn btn-sm btn-danger" onclick="adminProcessWdr('${w.id}', 'Rejected')">Reject</button>
        ` : '-'}
      </td>
    </tr>
  `).join('') || `<tr><td colspan="8">No ${statusFilter} withdrawal requests.</td></tr>`;
}

async function adminProcessKyc(id, action) {
  const res = await adminApiCall(`/api/admin/kyc/${id}`, 'POST', { action });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminKyc('Pending');
}

async function adminProcessEpin(id, action) {
  const res = await adminApiCall(`/api/admin/epin/${id}`, 'POST', { action });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminEpin('Pending');
}

async function adminProcessWdr(id, action) {
  const res = await adminApiCall(`/api/admin/withdrawal/${id}`, 'POST', { action });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminWdr('Processing');
}

async function adminApproveRation(memberId) {
  const res = await adminApiCall('/api/admin/ration/approve', 'POST', { memberId });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminTab('a-ration');
}

async function adminVerifyRationCode(memberId) {
  const res = await adminApiCall('/api/admin/ration/verify-passcode', 'POST', { memberId });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminTab('a-ration');
}

async function submitAdminNotification(e) {
  e.preventDefault();
  const res = await adminApiCall('/api/admin/notification', 'POST', {
    title: document.getElementById('an_title').value.trim(),
    message: document.getElementById('an_msg').value.trim()
  });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  e.target.reset();
  await loadAdminDashboard();
  showAdminTab('a-add-notif');
}

async function adminDeleteNotif(id) {
  await adminApiCall(`/api/admin/notification/${id}`, 'DELETE');
  await loadAdminDashboard();
  showAdminTab('a-add-notif');
}

async function submitAdminBankQr(e) {
  e.preventDefault();
  const fd = new FormData();
  fd.append('bankName', document.getElementById('ab_bankName').value.trim());
  fd.append('accountNumber', document.getElementById('ab_accNum').value.trim());
  fd.append('ifscCode', document.getElementById('ab_ifsc').value.trim());
  fd.append('accountHolderName', document.getElementById('ab_holder').value.trim());
  fd.append('upiId', document.getElementById('ab_upi').value.trim());
  const qrFile = document.getElementById('ab_qrFile').files[0];
  if (qrFile) {
    if (qrFile.size > 500 * 1024) {
      return showAdminAlert('adminGlobalAlert', 'QR image size must not exceed 500KB.', 'error');
    }
    fd.append('qrFile', qrFile);
  }
  const res = await adminApiCall('/api/admin/company-bank', 'POST', fd, true);
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminTab('a-add-qr');
}

function fillPackageForm() {
  const id = document.getElementById('ap_editId').value;
  if (!id || !ADMIN_DATA) {
    document.getElementById('ap_name').value = '';
    document.getElementById('ap_cost').value = '';
    document.getElementById('ap_desc').value = '';
    return;
  }
  const pkg = ADMIN_DATA.packages.find(p => p.id === id);
  if (pkg) {
    document.getElementById('ap_name').value = pkg.name;
    document.getElementById('ap_type').value = pkg.type;
    document.getElementById('ap_cost').value = pkg.cost;
    document.getElementById('ap_desc').value = pkg.description;
  }
}

async function submitAdminPackage(e) {
  e.preventDefault();
  const res = await adminApiCall('/api/admin/packages', 'POST', {
    id: document.getElementById('ap_editId').value || null,
    name: document.getElementById('ap_name').value.trim(),
    type: document.getElementById('ap_type').value,
    cost: document.getElementById('ap_cost').value,
    description: document.getElementById('ap_desc').value.trim()
  });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminTab('a-packages');
}

async function submitAdminSettings(e) {
  e.preventDefault();
  const res = await adminApiCall('/api/admin/settings', 'POST', {
    minWithdraw: document.getElementById('as_min').value,
    maxWithdraw: document.getElementById('as_max').value,
    deductionPercent: document.getElementById('as_ded').value,
    directsRequiredForWithdraw: document.getElementById('as_dir').value
  });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  await loadAdminDashboard();
  showAdminTab('a-settings');
}

async function submitAdminPassword(e) {
  e.preventDefault();
  const res = await adminApiCall('/api/admin/credentials', 'POST', {
    username: document.getElementById('apw_name').value.trim(),
    email: document.getElementById('apw_email').value.trim(),
    oldPassword: document.getElementById('apw_old').value,
    newPassword: document.getElementById('apw_new').value,
    confirmPassword: document.getElementById('apw_confirm').value
  });
  showAdminAlert('adminGlobalAlert', res.message, res.success ? 'success' : 'error');
  document.getElementById('apw_old').value = '';
  document.getElementById('apw_new').value = '';
  document.getElementById('apw_confirm').value = '';
}

async function adminLogout() {
  await adminApiCall('/api/admin/logout', 'POST');
  ADMIN_TOKEN = '';
  sessionStorage.removeItem('tg_admin_token');
  document.getElementById('adminPanelView').classList.add('hidden');
  document.getElementById('adminLoginScreen').classList.remove('hidden');
}
