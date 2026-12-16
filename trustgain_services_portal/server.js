require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const UPLOAD_DIRS = [
  path.join(__dirname, 'public', 'uploads', 'qr'),
  path.join(__dirname, 'public', 'uploads', 'payments'),
  path.join(__dirname, 'public', 'uploads', 'profiles')
];

[DATA_DIR, BACKUP_DIR, ...UPLOAD_DIRS].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Exact 20-Level Matrix Schedule from Trustgain Services Blueprint (₹350 Exact Pool)
const MATRIX_LEVELS = [
  { level: 1, commission: 50, cap: 500 },
  { level: 2, commission: 40, cap: 500 },
  { level: 3, commission: 30, cap: 1000 },
  { level: 4, commission: 25, cap: 1000 },
  { level: 5, commission: 20, cap: 2000 },
  { level: 6, commission: 18, cap: 2000 },
  { level: 7, commission: 16, cap: 3000 },
  { level: 8, commission: 15, cap: 3000 },
  { level: 9, commission: 14, cap: 5000 },
  { level: 10, commission: 12, cap: 5000 },
  { level: 11, commission: 12, cap: 7500 },
  { level: 12, commission: 12, cap: 7500 },
  { level: 13, commission: 12, cap: 10000 },
  { level: 14, commission: 12, cap: 10000 },
  { level: 15, commission: 12, cap: 15000 },
  { level: 16, commission: 10, cap: 15000 },
  { level: 17, commission: 10, cap: 20000 },
  { level: 18, commission: 10, cap: 20000 },
  { level: 19, commission: 10, cap: 25000 },
  { level: 20, commission: 10, cap: 25000 }
];

const RANK_CAPS = {
  Starter: { minDirects: 2, minTeam: 0, dailyCap: 2000 },
  Silver: { minDirects: 4, minTeam: 50, dailyCap: 5000 },
  Gold: { minDirects: 8, minTeam: 250, dailyCap: 12000 },
  Diamond: { minDirects: 15, minTeam: 1000, dailyCap: 25000 }
};

function loadSessions() {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) {
      fs.writeFileSync(SESSIONS_FILE, JSON.stringify({ userTokens: {}, adminTokens: {} }, null, 2), 'utf-8');
      return { userTokens: {}, adminTokens: {} };
    }
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8'));
  } catch (e) {
    return { userTokens: {}, adminTokens: {} };
  }
}

function saveSessions(sessions) {
  const tmp = SESSIONS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(sessions, null, 2), 'utf-8');
  fs.renameSync(tmp, SESSIONS_FILE);
}

loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}


function getInitialDatabase() {
  const adminHash = bcrypt.hashSync('Admin@1234', 10);
  return {
    admin: {
      adminId: 'ADMIN01',
      username: 'Trustgain Admin',
      email: 'girishchandramandal756@gmail.com',
      passwordHash: adminHash
    },
    settings: {
      minWithdraw: 100,
      maxWithdraw: 25000,
      deductionPercent: 10,
      directsRequiredForWithdraw: 2,
      companyReservePool: 0,
      totalTurnover: 0,
      todayTurnover: 0,
      todayDate: new Date().toISOString().slice(0, 10)
    },
    companyBank: {
      bankName: 'State Bank of India (SBI)',
      accountNumber: '39847261509',
      ifscCode: 'SBIN0004412',
      accountHolderName: 'TRUSTGAIN SERVICES PRIVATE LIMITED',
      upiId: 'trustgainservices@sbi',
      qrImage: '/assets/logo.jpeg',
      updatedAt: new Date().toISOString()
    },
    packages: [
      {
        id: 'PKG_JOIN_950',
        name: 'Joining Package - Monthly Ration Kit (450 BV)',
        type: 'joining',
        cost: 950,
        bv: 450,
        description: 'Annapurna Complete Kit or Standard Pulses & Oil Kit + 2x20 Matrix Entry',
        active: true
      },
      {
        id: 'PKG_TOPUP_1500',
        name: 'Top-Up Package - Premium Ration & Rank Booster',
        type: 'topup',
        cost: 1500,
        bv: 700,
        description: 'Renewal & High-Cap Rank Top-Up Package (Unlocks after first activation)',
        active: true
      }
    ],
    users: [],
    kycRequests: [],
    epinRequests: [],
    usedEpinsHistory: [],
    activationHistory: [],
    incomeLedger: [],
    withdrawals: [],
    inquiries: [],
    globalNotifications: [
      {
        id: 'NOTIF-1',
        title: 'Welcome to Trustgain Services Private Limited!',
        message: '16 Years of Trusted Community Growth & Ration Security. Complete your KYC and activate your ID to start earning across 20 Matrix Levels.',
        createdAt: new Date().toISOString()
      }
    ]
  };
}

let lastBackupHour = '';
function createDailyBackupSnapshot(serializedData) {
  try {
    const hourKey = new Date().toISOString().slice(0, 13); // YYYY-MM-DDTHH
    if (hourKey === lastBackupHour) return;
    lastBackupHour = hourKey;
    const backupFile = path.join(BACKUP_DIR, `db-backup-${hourKey}.json`);
    fs.writeFileSync(backupFile, serializedData, 'utf-8');
    // Keep last 24 snapshots
    const files = fs.readdirSync(BACKUP_DIR).sort();
    while (files.length > 24) {
      const oldest = files.shift();
      fs.unlinkSync(path.join(BACKUP_DIR, oldest));
    }
  } catch (e) {
    console.error('Backup snapshot warning:', e.message);
  }
}

function loadDB() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const init = getInitialDatabase();
      fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2), 'utf-8');
      return init;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Database load recovery:', err);
    const init = getInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2), 'utf-8');
    return init;
  }
}

function saveDB(db) {
  const serialized = JSON.stringify(db, null, 2);
  const tmpFile = DB_FILE + '.tmp';
  fs.writeFileSync(tmpFile, serialized, 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
  createDailyBackupSnapshot(serialized);
}

loadDB();

// ============================================================================
// ENTERPRISE SECURITY WALL (Headers, Rate Limiter, XSS/Prototype Guard)
// ============================================================================
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000), 10),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '10000', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'High-traffic rate shield active. Please retry shortly.' }
});

const authLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000), 10),
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '300', 10),
  message: { success: false, message: 'Too many login/registration attempts. Please wait a few minutes.' }
});

app.use('/api/', apiLimiter);

function sanitizeValue(val) {
  if (typeof val === 'string') {
    return val
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/[<>]/g, '')
      .trim();
  }
  if (Array.isArray(val)) return val.map(sanitizeValue);
  if (val && typeof val === 'object') {
    const clean = {};
    for (const k of Object.keys(val)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      clean[k] = sanitizeValue(val[k]);
    }
    return clean;
  }
  return val;
}

app.use((req, res, next) => {
  if (req.body) req.body = sanitizeValue(req.body);
  if (req.query) req.query = sanitizeValue(req.query);
  next();
});

app.get(['/admin-portal', '/admin'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin-portal.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

function createUploader(subFolder, maxBytes) {
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, path.join(__dirname, 'public', 'uploads', subFolder)),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
        const safeExt = allowed.includes(ext) ? ext : '.png';
        cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
      }
    }),
    limits: { fileSize: maxBytes },
    fileFilter: (req, file, cb) => {
      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Only JPG, PNG, and WEBP image files are allowed.'));
      }
    }
  });
}

const uploadProfile = createUploader('profiles', 200 * 1024);

// ============================================================================
// CLOUD OBJECT STORAGE SYNC HOOK (AWS S3 / Cloudflare R2 Compatible)
// ============================================================================
async function syncFileToCloudStorageIfConfigured(localFilePath, objectKey) {
  if (
    process.env.STORAGE_DRIVER === 'S3' &&
    process.env.S3_BUCKET &&
    process.env.S3_ACCESS_KEY &&
    process.env.S3_SECRET_KEY
  ) {
    try {
      const fileBuffer = fs.readFileSync(localFilePath);
      const endpoint = (process.env.S3_ENDPOINT || `https://s3.${process.env.S3_REGION || 'ap-south-1'}.amazonaws.com`).replace(/\/$/, '');
      const uploadUrl = `${endpoint}/${process.env.S3_BUCKET}/${objectKey}`;
      await axios.put(uploadUrl, fileBuffer, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-amz-acl': 'private'
        },
        timeout: 8000
      });
    } catch (s3Err) {
      console.warn('Cloud storage sync notice:', s3Err.message);
    }
  }
}

const uploadPayment = createUploader('payments', 2 * 1024 * 1024);
const uploadQr = createUploader('qr', 500 * 1024);

// ============================================================================
// 2x20 SPILLOVER MATRIX & DAILY CAPPING/FLUSHING ENGINE
// ============================================================================
// Calculate highest matrix depth reached under a member (Levels 1 to 20)
function getMemberMatrixLevel(db, rootId) {
  let maxDepth = 0;
  const queue = [{ id: rootId, depth: 0 }];
  const visited = new Set([rootId]);
  while (queue.length > 0) {
    const { id, depth } = queue.shift();
    if (depth > maxDepth) maxDepth = depth;
    if (depth >= 20) continue;
    const children = db.users.filter(u => u.matrixParentId === id);
    for (const child of children) {
      if (!visited.has(child.memberId)) {
        visited.add(child.memberId);
        queue.push({ id: child.memberId, depth: depth + 1 });
      }
    }
  }
  return maxDepth;
}

// Enforce Level 5, Level 10, and Level 15 Mandatory Top-Up Deactivation Gate
function evaluateLevelTopupLocks(db) {
  db.users.forEach(u => {
    if (u.topupsCompleted === undefined) u.topupsCompleted = 0;
    if (u.topupLocked === undefined) u.topupLocked = false;
    if (u.lockReason === undefined) u.lockReason = '';

    const currentLevel = getMemberMatrixLevel(db, u.memberId);
    u.currentMatrixLevel = currentLevel;

    // Only check milestone locks for users who have activated at least once
    if (!u.activationDate) return;

    let requiredTopups = 0;
    let milestoneTriggered = 0;
    if (currentLevel >= 15) {
      requiredTopups = 3;
      milestoneTriggered = 15;
    } else if (currentLevel >= 10) {
      requiredTopups = 2;
      milestoneTriggered = 10;
    } else if (currentLevel >= 5) {
      requiredTopups = 1;
      milestoneTriggered = 5;
    }

    if (u.topupsCompleted < requiredTopups) {
      if (!u.topupLocked || u.status !== 'Deactivated (Top-Up Required)') {
        u.topupLocked = true;
        u.lockedAtLevel = milestoneTriggered;
        u.status = 'Deactivated (Top-Up Required)';
        u.lockReason = `Your ID reached Level ${milestoneTriggered}. All panel features are locked until you complete Top-Up payment and get Admin approval.`;
        u.notifications = u.notifications || [];
        const notifKey = `TOPUP-LVL-${milestoneTriggered}`;
        if (!u.notifications.some(n => n.id === notifKey)) {
          u.notifications.unshift({
            id: notifKey,
            type: `Level ${milestoneTriggered} Top-Up Required`,
            message: `Your ID has reached Level ${milestoneTriggered} and is now DEACTIVATED. Please complete your Top-Up payment in E-Pin Request to unlock all features!`
          });
        }
      }
    }
  });
}

function resetDailyIfNeeded(db) {
  const today = new Date().toISOString().slice(0, 10);
  if (db.settings.todayDate !== today) {
    db.settings.todayDate = today;
    db.settings.todayTurnover = 0;
  }
  db.users.forEach(u => {
    if (u.dailyEarnedDate !== today) {
      u.dailyEarnedDate = today;
      u.dailyEarned = 0;
    }
  });
  evaluateLevelTopupLocks(db);
}

function getDirectCount(db, memberId) {
  return db.users.filter(u => u.referralId === memberId && u.status === 'Active').length;
}

function getDownlineTeam(db, rootId) {
  const result = [];
  const queue = [rootId];
  const visited = new Set([rootId]);
  while (queue.length > 0) {
    const curr = queue.shift();
    const children = db.users.filter(u => u.matrixParentId === curr);
    for (const child of children) {
      if (!visited.has(child.memberId)) {
        visited.add(child.memberId);
        result.push(child);
        queue.push(child.memberId);
      }
    }
  }
  return result;
}

function updateMemberRank(db, user) {
  const directs = getDirectCount(db, user.memberId);
  const teamCount = getDownlineTeam(db, user.memberId).length;
  if (directs >= 15 && teamCount >= 1000) user.rank = 'Diamond';
  else if (directs >= 8 && teamCount >= 250) user.rank = 'Gold';
  else if (directs >= 4 && teamCount >= 50) user.rank = 'Silver';
  else user.rank = 'Starter';
}

function findMatrixPlacement(db, sponsorId) {
  let startNode = db.users.find(u => u.memberId === sponsorId && u.matrixPosition !== null);
  if (!startNode) {
    startNode = db.users.find(u => u.matrixPosition === 'ROOT' || u.matrixParentId !== null);
  }
  if (!startNode) return { parentId: null, position: 'ROOT' };

  const queue = [startNode.memberId];
  const visited = new Set([startNode.memberId]);

  while (queue.length > 0) {
    const currentId = queue.shift();
    const children = db.users.filter(u => u.matrixParentId === currentId);
    const hasLeft = children.some(c => c.matrixPosition === 'LEFT');
    const hasRight = children.some(c => c.matrixPosition === 'RIGHT');

    if (!hasLeft) return { parentId: currentId, position: 'LEFT' };
    if (!hasRight) return { parentId: currentId, position: 'RIGHT' };

    const leftChild = children.find(c => c.matrixPosition === 'LEFT');
    const rightChild = children.find(c => c.matrixPosition === 'RIGHT');
    if (leftChild && !visited.has(leftChild.memberId)) {
      visited.add(leftChild.memberId);
      queue.push(leftChild.memberId);
    }
    if (rightChild && !visited.has(rightChild.memberId)) {
      visited.add(rightChild.memberId);
      queue.push(rightChild.memberId);
    }
  }
  return { parentId: startNode.memberId, position: 'LEFT' };
}

function distributeKitCommissions(db, buyerUser, packageCost) {
  resetDailyIfNeeded(db);
  const now = new Date().toISOString();

  const sponsor = db.users.find(u => u.memberId === buyerUser.referralId);
  if (sponsor && sponsor.status === 'Active') {
    updateMemberRank(db, sponsor);
    const cap = RANK_CAPS[sponsor.rank]?.dailyCap || 2000;
    const availableCap = Math.max(0, cap - sponsor.dailyEarned);
    const credit = Math.min(100, availableCap);
    const flushed = 100 - credit;

    if (credit > 0) {
      sponsor.dailyEarned += credit;
      sponsor.incomeWallet += credit;
      sponsor.totalIncome += credit;
      db.incomeLedger.unshift({
        id: 'INC-' + Date.now() + '-' + crypto.randomBytes(2).toString('hex'),
        memberId: sponsor.memberId,
        fromMemberId: buyerUser.memberId,
        type: 'Direct Sponsor Bonus',
        level: 0,
        amount: credit,
        date: now
      });
    }
    if (flushed > 0) {
      db.settings.companyReservePool += flushed;
    }
  } else {
    db.settings.companyReservePool += 100;
  }

  let currentParentId = buyerUser.matrixParentId;
  for (let lvl = 1; lvl <= 20; lvl++) {
    const levelSpec = MATRIX_LEVELS[lvl - 1];
    if (!currentParentId) {
      db.settings.companyReservePool += levelSpec.commission;
      continue;
    }

    const upline = db.users.find(u => u.memberId === currentParentId);
    if (!upline) {
      db.settings.companyReservePool += levelSpec.commission;
      break;
    }

    const activeDirects = getDirectCount(db, upline.memberId);
    const isQualified = upline.status === 'Active' && (lvl === 1 ? activeDirects >= 1 : activeDirects >= 2);

    if (isQualified) {
      updateMemberRank(db, upline);
      const rankCap = RANK_CAPS[upline.rank]?.dailyCap || 2000;
      const effectiveCap = Math.min(rankCap, levelSpec.cap);
      const availableCap = Math.max(0, rankCap - upline.dailyEarned);
      const credit = Math.min(levelSpec.commission, availableCap, effectiveCap);
      const flushed = levelSpec.commission - credit;

      if (credit > 0) {
        upline.dailyEarned += credit;
        upline.incomeWallet += credit;
        upline.totalIncome += credit;
        db.incomeLedger.unshift({
          id: 'INC-' + Date.now() + '-' + crypto.randomBytes(2).toString('hex'),
          memberId: upline.memberId,
          fromMemberId: buyerUser.memberId,
          type: `Level ${lvl} Matrix Income`,
          level: lvl,
          amount: credit,
          date: now
        });
      }
      if (flushed > 0) {
        db.settings.companyReservePool += flushed;
      }
    } else {
      db.settings.companyReservePool += levelSpec.commission;
    }

    currentParentId = upline.matrixParentId;
  }
}

function activateMemberFromOrder(db, user, reqItem, verifiedTxnId) {
  const now = new Date();

  reqItem.status = 'Accepted';
  if (verifiedTxnId) reqItem.transactionNo = verifiedTxnId;
  reqItem.reviewedAt = now.toISOString();

  if (!user.matrixParentId && user.matrixPosition !== 'ROOT') {
    const hasAnyRoot = db.users.some(u => u.matrixPosition === 'ROOT');
    if (!hasAnyRoot) {
      user.matrixParentId = null;
      user.matrixPosition = 'ROOT';
    } else {
      const placement = findMatrixPlacement(db, user.referralId);
      user.matrixParentId = placement.parentId;
      user.matrixPosition = placement.position;
    }
  }

  // If this is a Top-Up approval, unlock any Level 5 / 10 / 15 milestone lock
  if (reqItem.packageType === 'topup') {
    user.topupsCompleted = (user.topupsCompleted || 0) + 1;
    user.topupLocked = false;
    user.lockedAtLevel = null;
    user.lockReason = '';
  }

  user.status = 'Active';
  user.activePackage = reqItem.packageName;
  user.investmentAmount += reqItem.totalCost;
  if (!user.activationDate) user.activationDate = now.toISOString();
  user.expiryDate = null;
  user.usedEpins += reqItem.numPins;

  db.settings.totalTurnover += reqItem.totalCost;
  db.settings.todayTurnover += reqItem.totalCost;

  for (let i = 0; i < reqItem.numPins; i++) {
    db.usedEpinsHistory.unshift({
      epinCode: 'EPIN-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      memberId: user.memberId,
      packageName: reqItem.packageName,
      amount: reqItem.unitCost,
      usedAt: now.toISOString()
    });
    distributeKitCommissions(db, user, reqItem.unitCost);
  }

  db.activationHistory.unshift({
    id: 'ACT-' + Date.now(),
    memberId: user.memberId,
    type: reqItem.packageType === 'topup' ? `Top-Up #${user.topupsCompleted}` : 'Initial ID Activation',
    packageName: reqItem.packageName,
    amount: reqItem.totalCost,
    date: now.toISOString(),
    expiryDate: 'Active Until Next Level Milestone (L5 / L10 / L15)'
  });

  // Re-evaluate all uplines so if someone just hit Level 5, 10, or 15, their ID immediately locks for Top-Up
  evaluateLevelTopupLocks(db);

  user.notifications.unshift({
    id: 'UNOT-' + Date.now(),
    type: reqItem.packageType === 'topup' ? 'Top-Up Approved & ID Unlocked' : 'ID Activated',
    message: reqItem.packageType === 'topup'
      ? `Top-Up verified! Your ID (${user.memberId}) is ACTIVE again and all dashboard options are unlocked.`
      : `Congratulations! Your payment of ₹${reqItem.totalCost} is verified. Your ID (${user.memberId}) is now ACTIVE!`
  });
}

function requireUser(req, res, next) {
  const token = req.headers['x-user-token'] || (req.body && req.body._userToken);
  if (!token) {
    return res.status(401).json({ success: false, message: 'Unauthorized. Please log in to your Member Panel.' });
  }
  const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

  const memberId = sessions.userTokens[token];
  if (!memberId) {
    return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
  }
  req.userId = memberId;
  req.userToken = token;
  next();
}

function requireNotTopupLocked(req, res, next) {
  const db = loadDB();
  resetDailyIfNeeded(db);
  saveDB(db);
  const user = db.users.find(u => u.memberId === req.userId);
  if (user && user.topupLocked) {
    return res.status(403).json({
      success: false,
      topupLocked: true,
      message: user.lockReason || `Your ID reached Level ${user.lockedAtLevel || ''} and is DEACTIVATED. Please complete Top-Up payment to unlock all options.`
    });
  }
  next();
}

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'] || (req.body && req.body._adminToken);
  if (!token) {
    return res.status(403).json({ success: false, message: 'Forbidden. Admin login required.' });
  }
  const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

  if (!sessions.adminTokens[token]) {
    return res.status(403).json({ success: false, message: 'Admin session expired. Please log in again.' });
  }
  req.adminToken = token;
  next();
}

// ============================================================================
// PUBLIC & USER PORTAL API ROUTES
// ============================================================================
app.get('/api/bootstrap', (req, res) => {
  const db = loadDB();
  resetDailyIfNeeded(db);
  saveDB(db);

  const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

  const uToken = req.headers['x-user-token'];
  const aToken = req.headers['x-admin-token'];

  const gatewayConfigured = Boolean(
    process.env.CASHFREE_APP_ID &&
    process.env.CASHFREE_APP_ID !== 'YOUR_CASHFREE_APP_ID' &&
    process.env.CASHFREE_SECRET_KEY &&
    process.env.CASHFREE_SECRET_KEY !== 'YOUR_CASHFREE_SECRET_KEY'
  );

  res.json({
    success: true,
    userLoggedIn: Boolean(uToken && sessions.userTokens[uToken]),
    adminLoggedIn: Boolean(aToken && sessions.adminTokens[aToken]),
    gatewayConfigured,
    companyBank: db.companyBank,
    packages: db.packages.filter(p => p.active),
    settings: {
      minWithdraw: db.settings.minWithdraw,
      maxWithdraw: db.settings.maxWithdraw,
      deductionPercent: db.settings.deductionPercent,
      directsRequiredForWithdraw: db.settings.directsRequiredForWithdraw
    }
  });
});

app.post('/api/register', authLimiter, (req, res) => {
  const { referralId, fullName, email, mobile, state, city, address, password, confirmPassword } = req.body;

  if (!fullName || !email || !mobile || !state || !city || !address || !password) {
    return res.status(400).json({ success: false, message: 'All registration fields are mandatory.' });
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return res.status(400).json({ success: false, message: 'Enter a valid 10-digit Indian mobile number.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid Email / Gmail address.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: 'Password and Confirm Password do not match.' });
  }

  const db = loadDB();
  let validSponsor = null;
  if (referralId) {
    validSponsor = db.users.find(u => u.memberId.toUpperCase() === referralId.toUpperCase());
    if (!validSponsor) {
      return res.status(400).json({ success: false, message: 'Invalid Referral ID. Please check the Sponsor Member ID or leave blank if joining directly.' });
    }
  }

  let newMemberId;
  do {
    newMemberId = 'TG' + Math.floor(100000 + Math.random() * 900000);
  } while (db.users.some(u => u.memberId === newMemberId));

  const newUser = {
    memberId: newMemberId,
    referralId: validSponsor ? validSponsor.memberId : 'DIRECT',
    matrixParentId: null,
    matrixPosition: null,
    fullName,
    email,
    mobile,
    country: 'India',
    state,
    city,
    zipCode: '',
    address,
    passwordHash: bcrypt.hashSync(password, 10),
    status: 'Inactive',
    activePackage: 'None (Pending Activation)',
    investmentAmount: 0,
    activationDate: null,
    expiryDate: null,
    profilePhoto: '/assets/logo.jpeg',
    unusedEpins: 0,
    usedEpins: 0,
    incomeWallet: 0,
    rationWallet: 0,
    totalIncome: 0,
    pendingWithdrawal: 0,
    totalWithdrawal: 0,
    dailyEarned: 0,
    dailyEarnedDate: new Date().toISOString().slice(0, 10),
    rank: 'Starter',
    currentMatrixLevel: 0,
    topupsCompleted: 0,
    topupLocked: false,
    lockedAtLevel: null,
    lockReason: '',
    rationApproved: false,
    rationMonthsUsed: 0,
    rationCurrentPasscode: '',
    rationPasscodeUsedThisMonth: false,
    rationLastGeneratedMonth: '',
    notifications: [],
    createdAt: new Date().toISOString()
  };

  db.users.push(newUser);
  saveDB(db);

  res.json({
    success: true,
    memberId: newMemberId,
    fullName: newUser.fullName,
    message: `Registration Successful! Your Auto-Generated Member ID is ${newMemberId}. Use this Member ID and your chosen password to log in.`
  });
});

app.post('/api/user/login', authLimiter, (req, res) => {
  const { memberId, password } = req.body;
  if (!memberId || !password) {
    return res.status(400).json({ success: false, message: 'Member ID and Password are required.' });
  }
  const db = loadDB();
  const user = db.users.find(u => u.memberId.toUpperCase() === memberId.toUpperCase());
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ success: false, message: 'Invalid Member ID or Password.' });
  }

  const token = 'USR-' + crypto.randomBytes(24).toString('hex');
  const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

  sessions.userTokens[token] = user.memberId;
  saveSessions(sessions);

  res.json({ success: true, token, memberId: user.memberId, fullName: user.fullName });
});

app.post('/api/user/logout', (req, res) => {
  const token = req.headers['x-user-token'];
  if (token) {
    const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

    delete sessions.userTokens[token];
    saveSessions(sessions);
  }
  res.json({ success: true });
});

app.post('/api/inquiry', (req, res) => {
  const { fullName, mobile, email, city, state, address, message } = req.body;
  if (!fullName || !mobile || !email || !message) {
    return res.status(400).json({ success: false, message: 'Please fill in Name, Mobile, Email, and Inquiry details.' });
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit mobile number.' });
  }

  const db = loadDB();
  db.inquiries.unshift({
    id: 'INQ-' + Date.now(),
    fullName,
    mobile,
    email,
    city: city || '',
    state: state || '',
    address: address || '',
    message,
    createdAt: new Date().toISOString()
  });
  saveDB(db);

  res.json({ success: true, message: 'Thank you! Your inquiry has been submitted to Trustgain Services. Our team will contact you shortly.' });
});

app.get('/api/user/dashboard', requireUser, (req, res) => {
  const db = loadDB();
  resetDailyIfNeeded(db);
  const user = db.users.find(u => u.memberId === req.userId);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Member account not found.' });
  }

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  if (user.rationApproved && user.rationMonthsUsed < 11) {
    if (user.rationLastGeneratedMonth !== currentMonthKey) {
      user.rationLastGeneratedMonth = currentMonthKey;
      user.rationPasscodeUsedThisMonth = false;
      user.rationCurrentPasscode = 'TG-RAT-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    }
  } else if (user.rationMonthsUsed >= 11) {
    user.rationApproved = false;
    user.rationCurrentPasscode = 'COMPLETED (11/11 MONTHS)';
  }
  saveDB(db);

  const myDirects = db.users
    .filter(u => u.referralId === user.memberId)
    .map(u => ({
      memberId: u.memberId,
      fullName: u.fullName,
      mobile: u.mobile,
      status: u.status,
      activePackage: u.activePackage,
      activationDate: u.activationDate,
      createdAt: u.createdAt
    }));

  const myTeam = getDownlineTeam(db, user.memberId).map(u => ({
    memberId: u.memberId,
    fullName: u.fullName,
    referralId: u.referralId,
    matrixPosition: u.matrixPosition,
    status: u.status,
    activePackage: u.activePackage,
    activationDate: u.activationDate
  }));

  const myKyc = db.kycRequests
    .filter(k => k.memberId === user.memberId)
    .map(k => ({
      ...k,
      accountNumber: decryptSensitive(k.accountNumber),
      panNumber: decryptSensitive(k.panNumber),
      aadhaarNumber: decryptSensitive(k.aadhaarNumber)
    }));
  const myEpinRequests = db.epinRequests.filter(e => e.memberId === user.memberId);
  const myUsedEpins = db.usedEpinsHistory.filter(e => e.memberId === user.memberId);
  const myActivations = db.activationHistory.filter(a => a.memberId === user.memberId);
  const myIncome = db.incomeLedger.filter(i => i.memberId === user.memberId);
  const myWithdrawals = db.withdrawals.filter(w => w.memberId === user.memberId);

  const { passwordHash, ...safeUser } = user;
  res.json({
    success: true,
    user: safeUser,
    myDirects,
    myTeam,
    myKyc,
    myEpinRequests,
    myUsedEpins,
    myActivations,
    myIncome,
    myWithdrawals,
    globalNotifications: db.globalNotifications,
    companyBank: db.companyBank,
    packages: db.packages.filter(p => p.active),
    settings: db.settings
  });
});

app.post('/api/user/profile', requireUser, requireNotTopupLocked, (req, res) => {
  uploadProfile.single('profilePhoto')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Photo upload error (Max 200KB).' });
    }

    const db = loadDB();
    const user = db.users.find(u => u.memberId === req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const { fullName, email, mobile, state, city, zipCode, address } = sanitizeValue(req.body);
    if (fullName) user.fullName = fullName;
    if (email) user.email = email;
    if (mobile && /^[6-9]\d{9}$/.test(mobile)) user.mobile = mobile;
    user.country = 'India';
    if (state) user.state = state;
    if (city) user.city = city;
    if (zipCode !== undefined) user.zipCode = zipCode;
    if (address) user.address = address;
    if (req.file) {
      user.profilePhoto = '/uploads/profiles/' + req.file.filename;
    }

    saveDB(db);
    res.json({ success: true, message: 'Profile updated successfully!' });
  });
});

app.post('/api/user/password', requireUser, requireNotTopupLocked, (req, res) => {
  const { oldPassword, newPassword, confirmPassword } = req.body;
  if (!oldPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ success: false, message: 'All password fields are required.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ success: false, message: 'New password and Confirm password do not match.' });
  }

  const db = loadDB();
  const user = db.users.find(u => u.memberId === req.userId);
  if (!bcrypt.compareSync(oldPassword, user.passwordHash)) {
    return res.status(400).json({ success: false, message: 'Old password is incorrect.' });
  }

  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  saveDB(db);
  res.json({ success: true, message: 'Password changed successfully!' });
});

app.post('/api/user/kyc', requireUser, requireNotTopupLocked, (req, res) => {
  const { bankName, bankBranch, accountNumber, ifscCode, accountHolderName, panNumber, aadhaarNumber } = req.body;
  if (!bankName || !bankBranch || !accountNumber || !ifscCode || !accountHolderName || !panNumber || !aadhaarNumber) {
    return res.status(400).json({ success: false, message: 'All Bank & KYC fields (PAN, Aadhaar, Bank Details) are required.' });
  }
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(panNumber)) {
    return res.status(400).json({ success: false, message: 'Invalid PAN Card format (e.g., ABCDE1234F).' });
  }
  if (!/^\d{12}$/.test(aadhaarNumber)) {
    return res.status(400).json({ success: false, message: 'Aadhaar number must be exactly 12 digits.' });
  }

  const db = loadDB();
  const user = db.users.find(u => u.memberId === req.userId);
  const existingCount = db.kycRequests.filter(k => k.memberId === user.memberId).length;

  db.kycRequests.unshift({
    id: 'KYC-' + Date.now(),
    revision: existingCount + 1,
    memberId: user.memberId,
    fullName: user.fullName,
    mobile: user.mobile,
    bankName,
    bankBranch,
    accountNumber: encryptSensitive(accountNumber),
    ifscCode: ifscCode.toUpperCase(),
    accountHolderName,
    panNumber: encryptSensitive(panNumber.toUpperCase()),
    aadhaarNumber: encryptSensitive(aadhaarNumber),
    status: 'Pending',
    submittedAt: new Date().toISOString()
  });

  saveDB(db);
  res.json({ success: true, message: 'KYC & Bank Details submitted for Admin verification!' });
});

// Manual E-Pin Request with Strict Duplicate UTR Fraud Shield
app.post('/api/user/epin-request', requireUser, (req, res) => {
  uploadPayment.single('paymentScreenshot')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Screenshot upload failed.' });
    }

    const db = loadDB();
    const user = db.users.find(u => u.memberId === req.userId);
    const { packageId, numPins, mop, transactionNo, remark } = sanitizeValue(req.body);

    const pkg = db.packages.find(p => p.id === packageId && p.active);
    if (!pkg) {
      return res.status(400).json({ success: false, message: 'Please select a valid package.' });
    }

    if (pkg.type === 'topup' && !user.activationDate) {
      return res.status(400).json({ success: false, message: 'Top-Up package is only unlocked after your initial Joining Package activation!' });
    }
    if (user.topupLocked && pkg.type !== 'topup') {
      return res.status(400).json({ success: false, message: `Your ID is deactivated at Level ${user.lockedAtLevel}. Please select the Top-Up Package to reactivate your ID.` });
    }

    const quantity = user.status === 'Inactive' ? 1 : Math.max(1, parseInt(numPins || '1', 10));
    const totalCost = pkg.cost * quantity;

    if (!mop || !transactionNo) {
      return res.status(400).json({ success: false, message: 'Mode of Payment and Transaction Number are mandatory.' });
    }

    // Duplicate UTR / Transaction Number Block
    const cleanTxn = transactionNo.replace(/\s+/g, '').toUpperCase();
    const isDuplicateTxn = db.epinRequests.some(
      item =>
        item.transactionNo &&
        item.transactionNo.replace(/\s+/g, '').toUpperCase() === cleanTxn &&
        item.status !== 'Rejected'
    );
    if (isDuplicateTxn) {
      return res.status(400).json({
        success: false,
        message: 'Security Alert: This UTR / Transaction Number has already been submitted. Duplicate UTR numbers are blocked.'
      });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload the payment screenshot for verification.' });
    }

    db.epinRequests.unshift({
      id: 'EPREQ-' + Date.now(),
      memberId: user.memberId,
      fullName: user.fullName,
      mobile: user.mobile,
      packageId: pkg.id,
      packageName: pkg.name,
      packageType: pkg.type,
      unitCost: pkg.cost,
      numPins: quantity,
      totalCost,
      mop,
      transactionNo: cleanTxn,
      remark: remark || '',
      screenshotUrl: '/uploads/payments/' + req.file.filename,
      status: 'Pending',
      createdAt: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, message: 'E-Pin & Payment Verification Request submitted to Admin!' });
  });
});

// ============================================================================
// AUTOMATED UPI PAYMENT GATEWAY (PhonePe, Google Pay, Paytm via Cashfree)
// ============================================================================
const CASHFREE_BASE = process.env.CASHFREE_ENV === 'PRODUCTION'
  ? 'https://api.cashfree.com/pg'
  : 'https://sandbox.cashfree.com/pg';

app.post('/api/user/create-upi-order', requireUser, async (req, res) => {
  try {
    if (
      !process.env.CASHFREE_APP_ID ||
      process.env.CASHFREE_APP_ID === 'YOUR_CASHFREE_APP_ID' ||
      !process.env.CASHFREE_SECRET_KEY ||
      process.env.CASHFREE_SECRET_KEY === 'YOUR_CASHFREE_SECRET_KEY'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Instant UPI Gateway keys are not configured yet in .env. Please add CASHFREE_APP_ID & CASHFREE_SECRET_KEY in .env or use the QR / Bank Transfer upload method.'
      });
    }

    const db = loadDB();
    const user = db.users.find(u => u.memberId === req.userId);
    const { packageId, numPins } = req.body;

    const pkg = db.packages.find(p => p.id === packageId && p.active);
    if (!pkg) return res.status(400).json({ success: false, message: 'Please select a valid package.' });
    if (pkg.type === 'topup' && !user.activationDate) {
      return res.status(400).json({ success: false, message: 'Top-Up package unlocks only after your first activation.' });
    }
    if (user.topupLocked && pkg.type !== 'topup') {
      return res.status(400).json({ success: false, message: `Your ID is deactivated at Level ${user.lockedAtLevel}. Please select the Top-Up Package to reactivate your ID.` });
    }

    const quantity = user.status === 'Inactive' ? 1 : Math.max(1, parseInt(numPins || '1', 10));
    const totalCost = pkg.cost * quantity;
    const orderId = 'ORD_' + Date.now() + '_' + user.memberId;

    const response = await axios.post(
      `${CASHFREE_BASE}/orders`,
      {
        order_id: orderId,
        order_amount: totalCost,
        order_currency: 'INR',
        customer_details: {
          customer_id: user.memberId,
          customer_name: user.fullName,
          customer_email: user.email,
          customer_phone: user.mobile
        },
        order_meta: {
          return_url: `${req.protocol}://${req.get('host')}/?order_id={order_id}`
        }
      },
      {
        headers: {
          'x-client-id': process.env.CASHFREE_APP_ID,
          'x-client-secret': process.env.CASHFREE_SECRET_KEY,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json'
        }
      }
    );

    db.epinRequests.unshift({
      id: orderId,
      memberId: user.memberId,
      fullName: user.fullName,
      mobile: user.mobile,
      packageId: pkg.id,
      packageName: pkg.name,
      packageType: pkg.type,
      unitCost: pkg.cost,
      numPins: quantity,
      totalCost,
      mop: 'Online UPI (PhonePe / GPay / Paytm)',
      transactionNo: orderId,
      remark: 'Automated UPI Checkout',
      screenshotUrl: '/assets/logo.jpeg',
      status: 'Pending',
      createdAt: new Date().toISOString()
    });
    saveDB(db);

    res.json({
      success: true,
      orderId,
      paymentSessionId: response.data.payment_session_id,
      env: process.env.CASHFREE_ENV === 'PRODUCTION' ? 'production' : 'sandbox'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'UPI Gateway Error: ' + (err.response?.data?.message || err.message)
    });
  }
});

app.post('/api/user/verify-upi-order', requireUser, async (req, res) => {
  try {
    const { orderId } = req.body;
    if (!orderId) return res.status(400).json({ success: false, message: 'Order ID missing.' });

    const response = await axios.get(`${CASHFREE_BASE}/orders/${orderId}`, {
      headers: {
        'x-client-id': process.env.CASHFREE_APP_ID,
        'x-client-secret': process.env.CASHFREE_SECRET_KEY,
        'x-api-version': '2023-08-01'
      }
    });

    if (response.data.order_status !== 'PAID') {
      return res.status(400).json({ success: false, message: 'Payment status: ' + response.data.order_status });
    }

    const db = loadDB();
    resetDailyIfNeeded(db);
    const reqItem = db.epinRequests.find(e => e.id === orderId);
    if (!reqItem) return res.status(404).json({ success: false, message: 'Order record not found.' });
    if (reqItem.status === 'Accepted') {
      return res.json({ success: true, message: 'Your ID is already activated!' });
    }

    const user = db.users.find(u => u.memberId === reqItem.memberId);
    activateMemberFromOrder(db, user, reqItem, String(response.data.cf_order_id || orderId));
    saveDB(db);

    res.json({ success: true, message: 'Online UPI Payment Verified! Your ID is now ACTIVE.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Verification error: ' + err.message });
  }
});

app.post('/api/user/withdraw', requireUser, requireNotTopupLocked, (req, res) => {
  const amount = parseFloat(req.body.amount);
  const db = loadDB();
  resetDailyIfNeeded(db);
  const user = db.users.find(u => u.memberId === req.userId);

  if (user.status !== 'Active') {
    return res.status(400).json({ success: false, message: 'Your ID must be Active to request a withdrawal.' });
  }

  const approvedKyc = db.kycRequests.find(k => k.memberId === user.memberId && k.status === 'Accepted');
  if (!approvedKyc) {
    return res.status(400).json({ success: false, message: 'Please complete and get Admin approval on your KYC & Bank Details first.' });
  }

  const activeDirects = getDirectCount(db, user.memberId);
  if (activeDirects < db.settings.directsRequiredForWithdraw) {
    return res.status(400).json({
      success: false,
      message: `Minimum ${db.settings.directsRequiredForWithdraw} Active Direct Referrals required for withdrawal (You currently have ${activeDirects}).`
    });
  }

  if (isNaN(amount) || amount < db.settings.minWithdraw) {
    return res.status(400).json({ success: false, message: `Minimum withdrawal amount is ₹${db.settings.minWithdraw}.` });
  }
  if (amount > user.incomeWallet) {
    return res.status(400).json({ success: false, message: 'Insufficient Income Wallet balance.' });
  }

  const rankCap = RANK_CAPS[user.rank]?.dailyCap || 2000;
  const maxAllowed = Math.min(db.settings.maxWithdraw, rankCap);
  const eligibleAmount = Math.min(amount, maxAllowed);
  const flushedAmount = amount - eligibleAmount;

  const deductionPercent = db.settings.deductionPercent;
  const deductionAmount = Number(((eligibleAmount * deductionPercent) / 100).toFixed(2));
  const netPayout = Number((eligibleAmount - deductionAmount).toFixed(2));

  user.incomeWallet = Number((user.incomeWallet - amount).toFixed(2));
  user.pendingWithdrawal = Number((user.pendingWithdrawal + netPayout).toFixed(2));
  if (flushedAmount > 0) {
    db.settings.companyReservePool = Number((db.settings.companyReservePool + flushedAmount).toFixed(2));
  }

  db.withdrawals.unshift({
    id: 'WDR-' + Date.now(),
    memberId: user.memberId,
    fullName: user.fullName,
    mobile: user.mobile,
    requestedAmount: amount,
    eligibleAmount,
    flushedAmount,
    deductionPercent,
    deductionAmount,
    netPayout,
    bankDetails: {
      bankName: approvedKyc.bankName,
      accountNumber: approvedKyc.accountNumber,
      ifscCode: approvedKyc.ifscCode,
      accountHolderName: approvedKyc.accountHolderName
    },
    status: 'Processing',
    createdAt: new Date().toISOString()
  });

  saveDB(db);
  res.json({
    success: true,
    message: `Withdrawal Request submitted! Net Payout: ₹${netPayout} after ${deductionPercent}% deduction.${flushedAmount > 0 ? ` Excess ₹${flushedAmount} above daily limit flushed to Company Reserve.` : ''}`
  });
});

app.post('/api/user/dismiss-notification', requireUser, (req, res) => {
  const { notifId } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.memberId === req.userId);
  if (user && user.notifications) {
    user.notifications = user.notifications.filter(n => n.id !== notifId);
    saveDB(db);
  }
  res.json({ success: true });
});

// ============================================================================
// DEDICATED ADMIN PORTAL API ROUTES
// ============================================================================
app.post('/api/admin/login', authLimiter, (req, res) => {
  const { adminId, password } = req.body;
  const db = loadDB();
  if (
    adminId &&
    adminId.toUpperCase() === db.admin.adminId.toUpperCase() &&
    bcrypt.compareSync(password || '', db.admin.passwordHash)
  ) {
    const token = 'ADM-' + crypto.randomBytes(24).toString('hex');
    const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

    sessions.adminTokens[token] = db.admin.adminId;
    saveSessions(sessions);
    return res.json({ success: true, token });
  }
  res.status(401).json({ success: false, message: 'Invalid Admin ID or Password.' });
});

app.post('/api/admin/logout', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token) {
    const sessions = loadSessions();

// ============================================================================
// AES-256-GCM SENSITIVE KYC & BANK DATA ENCRYPTION SHIELD
// ============================================================================
const KYC_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.KYC_ENCRYPTION_KEY || 'TrustgainServices_AES256_MasterKey_2026')
  .digest();

function encryptSensitive(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSensitive(cipherText) {
  if (!cipherText) return '';
  const str = String(cipherText);
  if (!str.startsWith('enc:v1:')) return str;
  try {
    const parts = str.split(':');
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const enc = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KYC_ENC_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '[ENCRYPTED]';
  }
}

    delete sessions.adminTokens[token];
    saveSessions(sessions);
  }
  res.json({ success: true });
});

app.get('/api/admin/dashboard', requireAdmin, (req, res) => {
  const db = loadDB();
  resetDailyIfNeeded(db);
  saveDB(db);

  const activeMembers = db.users.filter(u => u.status === 'Active').length;
  const inactiveMembers = db.users.filter(u => u.status !== 'Active').length;
  const totalWalletBalance = db.users.reduce((sum, u) => sum + (u.incomeWallet || 0), 0);
  const totalWithdrawal = db.users.reduce((sum, u) => sum + (u.totalWithdrawal || 0), 0);
  const pendingWithdrawal = db.users.reduce((sum, u) => sum + (u.pendingWithdrawal || 0), 0);
  const totalGeneralPayout = db.incomeLedger.reduce((sum, i) => sum + (i.amount || 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const todayGeneralPayout = db.incomeLedger
    .filter(i => i.date && i.date.startsWith(today))
    .reduce((sum, i) => sum + (i.amount || 0), 0);
  const todayJoining = db.activationHistory
    .filter(a => a.date && a.date.startsWith(today))
    .length;

  const rationEligibleUsers = db.users
    .filter(u => u.status === 'Active' && getDirectCount(db, u.memberId) >= 2)
    .map(u => ({
      memberId: u.memberId,
      fullName: u.fullName,
      mobile: u.mobile,
      directs: getDirectCount(db, u.memberId),
      rationApproved: u.rationApproved,
      rationMonthsUsed: u.rationMonthsUsed,
      rationCurrentPasscode: u.rationCurrentPasscode,
      rationPasscodeUsedThisMonth: u.rationPasscodeUsedThisMonth
    }));

  const safeUsers = db.users.map(u => {
    const kyc = db.kycRequests.find(k => k.memberId === u.memberId && k.status === 'Accepted') ||
                db.kycRequests.find(k => k.memberId === u.memberId);
    return {
      memberId: u.memberId,
      referralId: u.referralId,
      matrixParentId: u.matrixParentId,
      matrixPosition: u.matrixPosition,
      fullName: u.fullName,
      email: u.email,
      mobile: u.mobile,
      state: u.state,
      city: u.city,
      address: u.address,
      status: u.status,
      activePackage: u.activePackage,
      investmentAmount: u.investmentAmount,
      activationDate: u.activationDate,
      expiryDate: u.expiryDate,
      directs: getDirectCount(db, u.memberId),
      teamSize: getDownlineTeam(db, u.memberId).length,
      incomeWallet: u.incomeWallet,
      totalIncome: u.totalIncome,
      totalWithdrawal: u.totalWithdrawal,
      kycDetail: kyc || null
    };
  });

  res.json({
    success: true,
    metrics: {
      totalTurnover: db.settings.totalTurnover,
      todayTurnover: db.settings.todayTurnover,
      totalGeneralPayout,
      todayGeneralPayout,
      totalDailyPayout: todayGeneralPayout,
      totalRewardPayout: db.settings.companyReservePool,
      activeMembers,
      inactiveMembers,
      totalMembers: db.users.length,
      totalWalletBalance,
      totalWithdrawal,
      pendingWithdrawal,
      todayJoining
    },
    users: safeUsers,
    kycRequests: db.kycRequests.map(k => ({
      ...k,
      accountNumber: decryptSensitive(k.accountNumber),
      panNumber: decryptSensitive(k.panNumber),
      aadhaarNumber: decryptSensitive(k.aadhaarNumber)
    })),
    epinRequests: db.epinRequests,
    incomeLedger: db.incomeLedger,
    withdrawals: db.withdrawals,
    rationEligibleUsers,
    notifications: db.globalNotifications,
    companyBank: db.companyBank,
    packages: db.packages,
    settings: db.settings,
    inquiries: db.inquiries,
    adminProfile: {
      adminId: db.admin.adminId,
      username: db.admin.username,
      email: db.admin.email
    }
  });
});

app.post('/api/admin/kyc/:id', requireAdmin, (req, res) => {
  const { action } = req.body;
  const db = loadDB();
  const kyc = db.kycRequests.find(k => k.id === req.params.id);
  if (!kyc) return res.status(404).json({ success: false, message: 'KYC request not found.' });

  kyc.status = action;
  kyc.reviewedAt = new Date().toISOString();

  if (action === 'Rejected') {
    const user = db.users.find(u => u.memberId === kyc.memberId);
    if (user) {
      user.notifications.unshift({
        id: 'UNOT-' + Date.now(),
        type: 'KYC Rejected',
        message: 'Your KYC & Bank Details were rejected by Admin. Please fill in the correct details in the KYC section and resubmit.'
      });
    }
  }

  saveDB(db);
  res.json({ success: true, message: `KYC marked as ${action}.` });
});

app.post('/api/admin/epin/:id', requireAdmin, (req, res) => {
  const { action } = req.body;
  const db = loadDB();
  resetDailyIfNeeded(db);

  const reqItem = db.epinRequests.find(e => e.id === req.params.id);
  if (!reqItem) return res.status(404).json({ success: false, message: 'E-Pin request not found.' });
  if (reqItem.status !== 'Pending') {
    return res.status(400).json({ success: false, message: 'This request has already been processed.' });
  }

  const user = db.users.find(u => u.memberId === reqItem.memberId);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  if (action === 'Accepted') {
    activateMemberFromOrder(db, user, reqItem, null);
  } else if (action === 'Rejected') {
    reqItem.status = 'Rejected';
    reqItem.reviewedAt = new Date().toISOString();
    user.notifications.unshift({
      id: 'UNOT-' + Date.now(),
      type: 'E-Pin Rejected',
      message: 'Your E-Pin payment proof was rejected by Admin. Please upload a valid payment screenshot and transaction ID.'
    });
  }

  saveDB(db);
  res.json({ success: true, message: `E-Pin request ${action}.` });
});

app.post('/api/admin/ration/approve', requireAdmin, (req, res) => {
  const { memberId } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.memberId === memberId);
  if (!user) return res.status(404).json({ success: false, message: 'Member not found.' });

  user.rationApproved = true;
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  user.rationLastGeneratedMonth = currentMonthKey;
  user.rationPasscodeUsedThisMonth = false;
  user.rationCurrentPasscode = 'TG-RAT-' + crypto.randomBytes(3).toString('hex').toUpperCase();

  user.notifications.unshift({
    id: 'UNOT-' + Date.now(),
    type: 'Monthly Ration Approved',
    message: 'Admin has approved your Monthly Ration Facility! Check your Monthly Ration section for your monthly verification passcode.'
  });

  saveDB(db);
  res.json({ success: true, message: `Monthly Ration Facility approved for ${user.fullName}.` });
});

app.post('/api/admin/ration/verify-passcode', requireAdmin, (req, res) => {
  const { memberId } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.memberId === memberId);
  if (!user || !user.rationApproved) {
    return res.status(400).json({ success: false, message: 'User not approved for ration.' });
  }
  if (user.rationPasscodeUsedThisMonth) {
    return res.status(400).json({ success: false, message: 'Passcode for this month is already redeemed and expired.' });
  }

  user.rationMonthsUsed += 1;
  user.rationPasscodeUsedThisMonth = true;
  user.rationCurrentPasscode = 'REDEEMED (Next code auto-generates next month)';
  if (user.rationMonthsUsed >= 11) {
    user.rationApproved = false;
    user.rationCurrentPasscode = '11-Month Ration Cycle Completed';
  }

  saveDB(db);
  res.json({ success: true, message: `Ration passcode verified! Month ${user.rationMonthsUsed}/11 marked delivered.` });
});

app.post('/api/admin/withdrawal/:id', requireAdmin, async (req, res) => {
  const { action } = req.body;
  const db = loadDB();
  const wdr = db.withdrawals.find(w => w.id === req.params.id);
  if (!wdr) return res.status(404).json({ success: false, message: 'Withdrawal not found.' });
  if (wdr.status !== 'Processing') {
    return res.status(400).json({ success: false, message: 'Withdrawal already processed.' });
  }

  const user = db.users.find(u => u.memberId === wdr.memberId);
  wdr.status = action;
  wdr.processedAt = new Date().toISOString();

  if (action === 'Accepted') {
    // Enforce completed KYC check before bank transfer
    const approvedKyc = db.kycRequests.find(k => k.memberId === wdr.memberId && k.status === 'Accepted');
    if (!approvedKyc) {
      wdr.status = 'Processing';
      return res.status(400).json({ success: false, message: 'Cannot transfer payout: Member KYC is not yet Accepted.' });
    }
    try {
      const payoutResult = await triggerCashfreePayout(wdr);
      wdr.payoutMeta = payoutResult;
      if (user) {
        user.pendingWithdrawal = Math.max(0, Number((user.pendingWithdrawal - wdr.netPayout).toFixed(2)));
        user.totalWithdrawal = Number((user.totalWithdrawal + wdr.netPayout).toFixed(2));
        user.notifications.unshift({
          id: 'UNOT-' + Date.now(),
          type: 'Payout Transferred',
          message: `Your withdrawal of ₹${wdr.netPayout} has been approved and transferred to your bank account!`
        });
      }
      saveDB(db);
      return res.json({ success: true, message: `Withdrawal Approved! ${payoutResult.note}` });
    } catch (payErr) {
      wdr.status = 'Processing';
      return res.status(500).json({ success: false, message: 'Bank Payout API error: ' + payErr.message });
    }
  } else if (action === 'Rejected') {
    if (user) {
      user.pendingWithdrawal = Math.max(0, Number((user.pendingWithdrawal - wdr.netPayout).toFixed(2)));
      user.incomeWallet = Number((user.incomeWallet + wdr.eligibleAmount).toFixed(2));
      user.notifications.unshift({
        id: 'UNOT-' + Date.now(),
        type: 'Withdrawal Rejected',
        message: 'Your withdrawal request was rejected by Admin. Your balance has been restored—please verify your bank KYC and withdraw again.'
      });
    }
  }

  saveDB(db);
  res.json({ success: true, message: `Withdrawal ${action}.` });
});

app.post('/api/admin/notification', requireAdmin, (req, res) => {
  const { title, message } = req.body;
  if (!message) return res.status(400).json({ success: false, message: 'Notification message is required.' });
  const db = loadDB();
  db.globalNotifications.unshift({
    id: 'NOTIF-' + Date.now(),
    title: title || 'Important Update from Trustgain Services',
    message,
    createdAt: new Date().toISOString()
  });
  saveDB(db);
  res.json({ success: true, message: 'Notification published to all users!' });
});

app.delete('/api/admin/notification/:id', requireAdmin, (req, res) => {
  const db = loadDB();
  db.globalNotifications = db.globalNotifications.filter(n => n.id !== req.params.id);
  saveDB(db);
  res.json({ success: true, message: 'Notification deleted.' });
});

app.post('/api/admin/company-bank', requireAdmin, (req, res) => {
  uploadQr.single('qrFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'QR upload failed (Max 500KB).' });
    }

    const db = loadDB();
    const { bankName, accountNumber, ifscCode, accountHolderName, upiId } = sanitizeValue(req.body);
    if (bankName) db.companyBank.bankName = bankName;
    if (accountNumber) db.companyBank.accountNumber = accountNumber;
    if (ifscCode) db.companyBank.ifscCode = ifscCode.toUpperCase();
    if (accountHolderName) db.companyBank.accountHolderName = accountHolderName;
    if (upiId) db.companyBank.upiId = upiId;
    if (req.file) {
      db.companyBank.qrImage = '/uploads/qr/' + req.file.filename;
    }
    db.companyBank.updatedAt = new Date().toISOString();

    saveDB(db);
    res.json({ success: true, message: 'Company Bank Details & Payment QR Code updated for all users!' });
  });
});

app.post('/api/admin/packages', requireAdmin, (req, res) => {
  const { id, name, type, cost, bv, description } = req.body;
  if (!name || !cost) return res.status(400).json({ success: false, message: 'Package name and cost are required.' });
  const db = loadDB();
  if (id) {
    const pkg = db.packages.find(p => p.id === id);
    if (pkg) {
      pkg.name = name;
      pkg.type = type || pkg.type;
      pkg.cost = Number(cost);
      pkg.bv = Number(bv || cost * 0.45);
      pkg.description = description || pkg.description;
    }
  } else {
    db.packages.push({
      id: 'PKG-' + Date.now(),
      name,
      type: type || 'joining',
      cost: Number(cost),
      bv: Number(bv || cost * 0.45),
      description: description || '',
      active: true
    });
  }
  saveDB(db);
  res.json({ success: true, message: 'Package saved successfully!' });
});

app.post('/api/admin/settings', requireAdmin, (req, res) => {
  const { minWithdraw, maxWithdraw, deductionPercent, directsRequiredForWithdraw } = req.body;
  const db = loadDB();
  if (minWithdraw !== undefined) db.settings.minWithdraw = Number(minWithdraw);
  if (maxWithdraw !== undefined) db.settings.maxWithdraw = Number(maxWithdraw);
  if (deductionPercent !== undefined) db.settings.deductionPercent = Number(deductionPercent);
  if (directsRequiredForWithdraw !== undefined) db.settings.directsRequiredForWithdraw = Number(directsRequiredForWithdraw);
  saveDB(db);
  res.json({ success: true, message: 'Withdrawal & Admin Charge settings updated across all users!' });
});

app.post('/api/admin/credentials', requireAdmin, (req, res) => {
  const { oldPassword, newPassword, confirmPassword, username, email } = req.body;
  const db = loadDB();
  if (!oldPassword || !bcrypt.compareSync(oldPassword, db.admin.passwordHash)) {
    return res.status(400).json({ success: false, message: 'Current Admin password is incorrect.' });
  }
  if (username) db.admin.username = username;
  if (email) db.admin.email = email;
  if (newPassword) {
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'New password and Confirm password do not match.' });
    }
    db.admin.passwordHash = bcrypt.hashSync(newPassword, 10);
  }
  saveDB(db);
  res.json({ success: true, message: 'Admin credentials updated successfully!' });
});


// ============================================================================
// CASHFREE SERVER-TO-SERVER WEBHOOK (Auto-Activates ID Even If Browser Closes)
// ============================================================================
app.post('/api/webhooks/cashfree', (req, res) => {
  try {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const rawBody = JSON.stringify(req.body || {});

    if (process.env.CASHFREE_SECRET_KEY && process.env.CASHFREE_SECRET_KEY !== 'YOUR_CASHFREE_SECRET_KEY') {
      if (!signature || !timestamp) {
        return res.status(401).json({ success: false, message: 'Missing Cashfree webhook signature' });
      }
      const expectedSig = crypto
        .createHmac('sha256', process.env.CASHFREE_SECRET_KEY)
        .update(timestamp + rawBody)
        .digest('base64');
      if (signature !== expectedSig) {
        return res.status(401).json({ success: false, message: 'Invalid Cashfree webhook signature' });
      }
    }

    const data = req.body?.data;
    const orderId = data?.order?.order_id;
    const paymentStatus = data?.payment?.payment_status;

    if (orderId && paymentStatus === 'SUCCESS') {
      const db = loadDB();
      resetDailyIfNeeded(db);
      const reqItem = db.epinRequests.find(e => e.id === orderId);
      if (reqItem && reqItem.status === 'Pending') {
        const user = db.users.find(u => u.memberId === reqItem.memberId);
        if (user) {
          activateMemberFromOrder(db, user, reqItem, String(data?.payment?.cf_payment_id || orderId));
          saveDB(db);
        }
      }
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Helper: Trigger Cashfree Payouts IMPS Transfer when configured in .env
async function triggerCashfreePayout(wdr) {
  const payoutClientId = process.env.CASHFREE_PAYOUT_CLIENT_ID;
  const payoutClientSecret = process.env.CASHFREE_PAYOUT_CLIENT_SECRET;
  if (
    !payoutClientId ||
    payoutClientId === 'YOUR_PAYOUT_CLIENT_ID' ||
    !payoutClientSecret ||
    payoutClientSecret === 'YOUR_PAYOUT_CLIENT_SECRET'
  ) {
    return { liveTransferSent: false, note: 'Recorded & approved in ledger (configure Cashfree Payout keys in .env for direct bank IMPS transfer).' };
  }

  const payoutBase = process.env.CASHFREE_ENV === 'PRODUCTION'
    ? 'https://payout-api.cashfree.com'
    : 'https://payout-gamma.cashfree.com';

  const authResp = await axios.post(
    `${payoutBase}/payout/v1/authorize`,
    {},
    {
      headers: {
        'X-Client-Id': payoutClientId,
        'X-Client-Secret': payoutClientSecret
      }
    }
  );
  const bearerToken = authResp.data?.data?.token;
  if (!bearerToken) {
    throw new Error('Failed to authorize Cashfree Payouts token');
  }

  const transferId = 'TRF_' + Date.now();
  const beneId = 'BENE_' + wdr.memberId;

  // Ensure beneficiary exists
  await axios.post(
    `${payoutBase}/payout/v1/addBeneficiary`,
    {
      beneId,
      name: wdr.bankDetails.accountHolderName || wdr.fullName,
      email: 'girishchandramandal756@gmail.com',
      phone: wdr.mobile || '9142655452',
      bankAccount: decryptSensitive(wdr.bankDetails.accountNumber),
      ifsc: wdr.bankDetails.ifscCode,
      address1: 'India'
    },
    {
      headers: { Authorization: `Bearer ${bearerToken}` }
    }
  ).catch(() => {});

  const trfResp = await axios.post(
    `${payoutBase}/payout/v1/requestTransfer`,
    {
      beneId,
      amount: Number(wdr.netPayout).toFixed(2),
      transferId,
      transferMode: 'imps',
      remarks: `Trustgain Payout ${wdr.id}`
    },
    {
      headers: { Authorization: `Bearer ${bearerToken}` }
    }
  );

  return {
    liveTransferSent: true,
    utr: trfResp.data?.data?.utr || transferId,
    note: `Bank IMPS Transfer Initiated (Ref: ${transferId})`
  };
}

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n=============================================================`);
  console.log(`  TRUSTGAIN SERVICES PRIVATE LIMITED - DUAL PORTAL SYSTEM`);
  console.log(`  1. Public & User Portal : http://localhost:${PORT}`);
  console.log(`  2. Dedicated Admin URL  : http://localhost:${PORT}/admin-portal`);
  console.log(`     Admin ID : ADMIN01   | Password : Admin@1234`);
  console.log(`     Security : Duplicate UTR Shield + Rolling Backups + Cashfree UPI Ready`);
  console.log(`=============================================================\n`);
});
