import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

export const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json());

app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (origin.startsWith("chrome-extension://") || origin.startsWith("https://") || origin.startsWith("http://localhost"))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin-Email, Authorization");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

// Initialize Gemini AI Client lazily/safely
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
  }
  return aiClient;
}

// API Health Check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Cloud Firestore Constants & Helpers
const FIRESTORE_PROJECT_ID = "gen-lang-client-0881860234";
const FIRESTORE_DB_ID = "ai-studio-pocketoptionaitr-18f90f60-d35c-4bc1-94db-770af3ef9d27";
const FIRESTORE_API_KEY = "AIzaSyCvQnSi9FiOu_TwFweaqiI222P4TtqYbvQ";
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/${FIRESTORE_DB_ID}/documents`;
const FIRESTORE_USERS_URL = `${FIRESTORE_BASE_URL}/users?key=${FIRESTORE_API_KEY}&pageSize=300`;
const FIRESTORE_USERS_DOC_BASE = `${FIRESTORE_BASE_URL}/users`;
const FIRESTORE_PAYMENTS_URL = `${FIRESTORE_BASE_URL}/payments?key=${FIRESTORE_API_KEY}&pageSize=300`;
const FIRESTORE_PROMOS_URL = `${FIRESTORE_BASE_URL}/promo_codes?key=${FIRESTORE_API_KEY}&pageSize=300`;
const FIRESTORE_PROMOS_DOC_BASE = `${FIRESTORE_BASE_URL}/promo_codes`;
const FIRESTORE_LICENSES_URL = `${FIRESTORE_BASE_URL}/licenses?key=${FIRESTORE_API_KEY}&pageSize=300`;
const FIRESTORE_LICENSES_DOC_BASE = `${FIRESTORE_BASE_URL}/licenses`;

function isServerAdminEmail(email?: string): boolean {
  if (!email) return false;
  const clean = (email || '').trim().toLowerCase();
  return clean === "somfxstore@gmail.com" || clean === "hamze.zakarie@gmail.com";
}

function toFirestoreFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined || val === null) continue;
    if (typeof val === "string") {
      fields[key] = { stringValue: val };
    } else if (typeof val === "number") {
      fields[key] = Number.isInteger(val) ? { integerValue: val.toString() } : { doubleValue: val };
    } else if (typeof val === "boolean") {
      fields[key] = { booleanValue: val };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map((v) =>
            typeof v === "string" ? { stringValue: v } : { integerValue: String(v) }
          ),
        },
      };
    } else if (typeof val === "object") {
      fields[key] = { mapValue: { fields: toFirestoreFields(val) } };
    }
  }
  return fields;
}

function fromFirestoreDoc(doc: any): Record<string, any> {
  const fields = doc.fields || {};
  const obj: Record<string, any> = {
    id: doc.name ? doc.name.split("/").pop() : "",
    docName: doc.name,
  };
  for (const [key, valObj] of Object.entries(fields) as [string, any][]) {
    if (valObj.stringValue !== undefined) obj[key] = valObj.stringValue;
    else if (valObj.integerValue !== undefined) obj[key] = parseInt(valObj.integerValue, 10);
    else if (valObj.doubleValue !== undefined) obj[key] = valObj.doubleValue;
    else if (valObj.booleanValue !== undefined) obj[key] = valObj.booleanValue;
    else if (valObj.arrayValue !== undefined) {
      obj[key] = (valObj.arrayValue.values || []).map((v: any) => v.stringValue || v.integerValue || v.doubleValue);
    } else if (valObj.mapValue !== undefined) {
      obj[key] = valObj.mapValue.fields;
    }
  }
  return obj;
}

function getCanonicalUID(email: string, existingId?: string): string {
  if (existingId && existingId.startsWith('usr_')) {
    return existingId;
  }
  const clean = (email || '').trim().toLowerCase();
  return 'usr_' + clean.replace(/[^a-zA-Z0-9]/g, '_');
}

// In-memory fallback cache to ensure instant response if cloud Firestore takes time
let memoryUsersCache: any[] = [
  {
    id: "usr_somfxstore_gmail_com",
    uid: "usr_somfxstore_gmail_com",
    email: "somfxstore@gmail.com",
    role: "ADMIN",
    status: "ACTIVE",
    approved: true,
    active: true,
    password: "admin12345",
    plan: "LIFETIME",
    createdAt: new Date().toISOString(),
    expiresAt: "2099-12-31T23:59:59.000Z",
    notes: "Super Admin (somfxstore)",
    balance: 10000,
  },
  {
    id: "usr_hamze_zakarie_gmail_com",
    uid: "usr_hamze_zakarie_gmail_com",
    email: "hamze.zakarie@gmail.com",
    role: "ADMIN",
    status: "ACTIVE",
    approved: true,
    active: true,
    password: "admin12345",
    plan: "LIFETIME",
    createdAt: new Date().toISOString(),
    expiresAt: "2099-12-31T23:59:59.000Z",
    notes: "Super Admin (hamze)",
    balance: 5420.5,
  },
  {
    id: "usr_trade_vip_gmail_com",
    uid: "usr_trade_vip_gmail_com",
    email: "trade.vip@gmail.com",
    role: "USER",
    status: "ACTIVE",
    approved: true,
    active: true,
    password: "vip12345",
    plan: "LIFETIME",
    createdAt: new Date().toISOString(),
    expiresAt: "2099-12-31T23:59:59.000Z",
    notes: "Default Active VIP Trader Account",
    balance: 2500,
    licenseKey: "PO-VIP1-2026-8899",
  },
  {
    id: "usr_trader_vip_gmail_com",
    uid: "usr_trader_vip_gmail_com",
    email: "trader.vip@gmail.com",
    role: "USER",
    status: "ACTIVE",
    approved: true,
    active: true,
    password: "trader12345",
    plan: "LIFETIME",
    createdAt: new Date().toISOString(),
    expiresAt: "2099-12-31T23:59:59.000Z",
    notes: "Paid $50 Lifetime VIP USDT TRC20",
    balance: 1850,
  },
  {
    id: "usr_somali_trader_gmail_com",
    uid: "usr_somali_trader_gmail_com",
    email: "somali.trader@gmail.com",
    role: "USER",
    status: "ACTIVE",
    approved: true,
    active: true,
    password: "user12345",
    plan: "MONTHLY_1",
    createdAt: new Date().toISOString(),
    expiresAt: "2099-12-31T23:59:59.000Z",
    notes: "Active Trader account ($50 USDT TRC20)",
    balance: 500,
  },
];

// Helper to save a single user into Firestore at users/{uid}
async function saveUserToFirestore(userObj: any) {
  try {
    const cleanEmail = (userObj.email || "").trim().toLowerCase();
    const uid = userObj.uid || userObj.id || getCanonicalUID(cleanEmail);
    const url = `${FIRESTORE_USERS_DOC_BASE}/${uid}?key=${FIRESTORE_API_KEY}`;
    const isAdmin = isServerAdminEmail(cleanEmail) || userObj.role === "ADMIN";
    const rawStatus = (userObj.status || "").toUpperCase();
    const isApproved = isAdmin || userObj.approved === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
    const isActive = isAdmin || userObj.active === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
    const status = isApproved || isActive ? "ACTIVE" : (rawStatus || "PENDING");

    const fields = toFirestoreFields({
      id: uid,
      uid: uid,
      email: cleanEmail,
      name: userObj.name || "",
      role: isAdmin ? "ADMIN" : "USER",
      status: status,
      approved: isApproved,
      active: isActive,
      password: userObj.password || "123456",
      plan: userObj.plan || "LIFETIME",
      createdAt: userObj.createdAt || new Date().toISOString(),
      expiresAt: userObj.expiresAt || "2099-12-31T23:59:59.000Z",
      txid: userObj.txid || "",
      paymentAmountUSDT: userObj.paymentAmountUSDT || 50,
      balance: typeof userObj.balance === "number" ? userObj.balance : 1000,
      demoBalance: 10000,
      notes: userObj.notes || "",
      licenseKey: userObj.licenseKey ? normalizeLicenseKeyStr(userObj.licenseKey) : "",
    });

    await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
    });
  } catch (e: any) {
    // Non-blocking fallback
  }
}

async function fetchAllFirestoreCollectionDocs(collectionUrl: string): Promise<any[]> {
  const allDocs: any[] = [];
  let pageToken = "";
  for (let page = 0; page < 10; page++) {
    const url = pageToken
      ? `${collectionUrl}&pageToken=${encodeURIComponent(pageToken)}`
      : collectionUrl;
    const resp = await fetch(url, { cache: "no-cache" });
    if (!resp.ok) break;
    const data = (await resp.json()) as any;
    if (Array.isArray(data.documents) && data.documents.length > 0) {
      allDocs.push(...data.documents);
    }
    if (data.nextPageToken) {
      pageToken = String(data.nextPageToken);
    } else {
      break;
    }
  }
  return allDocs;
}

// 1. GET ALL USERS (Cloud Sync + Auto-Issue Licenses for All Active Users)
app.get("/api/auth/users", async (_req, res) => {
  try {
    const documents = await fetchAllFirestoreCollectionDocs(FIRESTORE_USERS_URL);
    if (documents.length > 0) {
      const cloudUsers = documents.map((doc: any) => {
        const u = fromFirestoreDoc(doc);
        const email = (u.email || "").trim().toLowerCase();
        const isAdmin = isServerAdminEmail(email) || u.role === "ADMIN";
        const rawStatus = (u.status || "").toUpperCase();
        const isApproved = isAdmin || u.approved === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
        const isActive = isAdmin || u.active === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
        const status = isApproved || isActive ? "ACTIVE" : (rawStatus || "PENDING");
        const uid = u.uid || u.id || doc.name?.split("/").pop() || getCanonicalUID(email);

        return {
          id: uid,
          uid: uid,
          email,
          name: u.name || "",
          role: isAdmin ? "ADMIN" : "USER",
          status,
          approved: isApproved,
          active: isActive,
          password: u.password || "123456",
          plan: u.plan || "LIFETIME",
          createdAt: u.createdAt || new Date().toISOString(),
          expiresAt: u.expiresAt || "2099-12-31T23:59:59.000Z",
          txid: u.txid || "",
          paymentAmountUSDT: u.paymentAmountUSDT || 50,
          balance: typeof u.balance === "number" ? u.balance : 1000,
          demoBalance: 10000,
          notes: u.notes || "",
          licenseKey: u.licenseKey ? normalizeLicenseKeyStr(u.licenseKey) : "",
        };
      }).filter((u: any) => !!u.email);

      const map = new Map();
      memoryUsersCache.forEach((u) => u && u.email && map.set((u.email || '').toLowerCase(), u));
      cloudUsers.forEach((u: any) => u && u.email && map.set((u.email || '').toLowerCase(), u));
      memoryUsersCache = Array.from(map.values());
    }
    await loadLicensesFromFirestore();
    await ensureLicensesForAllActiveUsers(false);
    return res.json({ success: true, users: memoryUsersCache });
  } catch (err: any) {
    return res.json({ success: true, users: memoryUsersCache });
  }
});

// 2. REGISTER NEW USER (Cloud Persistent)
app.post("/api/auth/register", async (req, res) => {
  try {
    const {
      email = "",
      password = "123456",
      name = "",
      plan = "LIFETIME",
      txid = "",
    } = req.body;

    const trimmedEmail = (email || "").trim().toLowerCase();
    if (!trimmedEmail) {
      return res.status(400).json({ success: false, error: "Email is required" });
    }

    const uid = getCanonicalUID(trimmedEmail);
    const isAdmin = isServerAdminEmail(trimmedEmail);
    const existingIndex = memoryUsersCache.findIndex(
      (u) => (u.email || '').toLowerCase() === trimmedEmail || (u.uid && u.uid === uid)
    );

    let userObj: any;

    if (existingIndex >= 0) {
      userObj = memoryUsersCache[existingIndex];
      if (password) userObj.password = password;
      if (txid) {
        userObj.txid = txid;
        userObj.status = isAdmin ? "ACTIVE" : "PENDING";
        userObj.approved = isAdmin;
        userObj.active = isAdmin;
      }
      if (isAdmin) {
        userObj.role = "ADMIN";
        userObj.status = "ACTIVE";
        userObj.approved = true;
        userObj.active = true;
      }
    } else {
      userObj = {
        id: uid,
        uid: uid,
        email: trimmedEmail,
        name: name || undefined,
        role: isAdmin ? "ADMIN" : "USER",
        status: isAdmin ? "ACTIVE" : (txid ? "PENDING" : "PENDING"),
        approved: isAdmin,
        active: isAdmin,
        password: password || "123456",
        plan: plan || "LIFETIME",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString(),
        txid: txid || "",
        paymentAmountUSDT: 50,
        balance: 1000,
        demoBalance: 10000,
        notes: isAdmin ? "System Admin" : "Registered user via Web / Extension",
      };
      memoryUsersCache.unshift(userObj);
    }

    // Auto-issue license if user is active (e.g. admin)
    await ensureLicenseForActiveUser(userObj, true);

    // Save to Cloud Firestore
    await saveUserToFirestore(userObj);

    return res.json({ success: true, user: userObj });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 3. VERIFY LOGIN / STATUS CHECK (Real-time Cloud Check)
app.post("/api/auth/verify", async (req, res) => {
  try {
    const { email = "", password = "" } = req.body;
    const trimmed = (email || "").trim().toLowerCase();
    if (!trimmed) {
      return res.status(400).json({ success: false, error: "Email is required" });
    }

    const uid = getCanonicalUID(trimmed);
    const isAdmin = isServerAdminEmail(trimmed);

    // Auto-allow Super Admin
    if (isAdmin) {
      let adminUser: any = memoryUsersCache.find((u) => (u.email || '').toLowerCase() === trimmed) || {
        id: uid,
        uid: uid,
        email: trimmed,
        role: "ADMIN",
        status: "ACTIVE",
        approved: true,
        active: true,
        plan: "LIFETIME",
        balance: 10000.0,
      };
      await ensureLicenseForActiveUser(adminUser, true);
      return res.json({ success: true, user: adminUser, isActive: true, status: "ACTIVE" });
    }

    // First check memory cache
    let foundUser = memoryUsersCache.find((u) => (u.email || '').toLowerCase() === trimmed || (u.uid && u.uid === uid));

    // Also fetch latest document from Cloud Firestore for realtime state across devices
    try {
      const response = await fetch(`${FIRESTORE_USERS_DOC_BASE}/${uid}?key=${FIRESTORE_API_KEY}`, { cache: "no-cache" });
      if (response.ok) {
        const doc = (await response.json()) as any;
        const u = fromFirestoreDoc(doc);
        if (u && (u.email || "").trim().toLowerCase() === trimmed) {
          const rawStatus = (u.status || "").toUpperCase();
          const isApproved = isAdmin || u.approved === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
          const isActive = isAdmin || u.active === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";

          foundUser = {
            id: uid,
            uid: uid,
            email: trimmed,
            name: u.name || "",
            role: u.role === "ADMIN" ? "ADMIN" : "USER",
            status: isApproved || isActive ? "ACTIVE" : (rawStatus || "PENDING"),
            approved: isApproved,
            active: isActive,
            password: u.password || "123456",
            plan: u.plan || "LIFETIME",
            balance: typeof u.balance === "number" ? u.balance : 1000,
            licenseKey: u.licenseKey ? normalizeLicenseKeyStr(u.licenseKey) : "",
          };
          // Update memory cache
          const idx = memoryUsersCache.findIndex((m) => (m.email || '').toLowerCase() === trimmed || m.uid === uid);
          if (idx >= 0) memoryUsersCache[idx] = foundUser;
          else memoryUsersCache.unshift(foundUser);
        }
      }
    } catch (e: any) {
      // Quiet fallback
    }

    // If user does not exist yet, auto-register as PENDING user
    if (!foundUser) {
      foundUser = {
        id: uid,
        uid: uid,
        email: trimmed,
        role: "USER",
        status: "PENDING",
        approved: false,
        active: false,
        password: password || "123456",
        plan: "LIFETIME",
        balance: 1000,
        createdAt: new Date().toISOString(),
      };
      memoryUsersCache.unshift(foundUser);
      saveUserToFirestore(foundUser).catch(console.warn);
    }

    // Check password if supplied
    if (password && foundUser.password && foundUser.password !== password) {
      return res.json({ success: false, error: "Incorrect password. Please try again." });
    }

    const isActive = isAdmin || (foundUser.active === true && foundUser.approved === true && (foundUser.status === "ACTIVE" || foundUser.status === "APPROVED"));
    if (isActive) {
      await ensureLicenseForActiveUser(foundUser, true);
    }

    return res.json({
      success: true,
      user: foundUser,
      isActive,
      status: foundUser.status,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4. ADMIN STATUS UPDATE (Activate / Deactivate across all devices)
app.post("/api/auth/update-status", async (req, res) => {
  try {
    const { email, userId, status, plan, balance, licenseKey } = req.body;
    const cleanEmail = (email || "").trim().toLowerCase();
    const uid = userId || getCanonicalUID(cleanEmail);
    const cleanProvidedKey = licenseKey ? normalizeLicenseKeyStr(licenseKey) : "";

    let target = memoryUsersCache.find(
      (u) => (cleanEmail && (u.email || '').toLowerCase() === cleanEmail) || (uid && (u.id === uid || u.uid === uid))
    );

    const isNowActive = status === "ACTIVE";

    if (!target && cleanEmail) {
      target = {
        id: uid,
        uid: uid,
        email: cleanEmail,
        role: isServerAdminEmail(cleanEmail) ? "ADMIN" : "USER",
        status: status || "ACTIVE",
        approved: isNowActive,
        active: isNowActive,
        password: "123456",
        plan: plan || "LIFETIME",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString(),
        balance: balance || 1000,
        ...(cleanProvidedKey ? { licenseKey: cleanProvidedKey } : {}),
      };
      memoryUsersCache.unshift(target);
    } else if (target) {
      if (status) {
        target.status = status;
        target.approved = isNowActive;
        target.active = isNowActive;
      }
      if (plan) target.plan = plan;
      if (typeof balance === "number") target.balance = balance;
      if (cleanProvidedKey) target.licenseKey = cleanProvidedKey;
      if (status === "ACTIVE") {
        target.expiresAt = new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString();
      }
    }

    if (target) {
      if (isNowActive || target.status === "ACTIVE") {
        await ensureLicenseForActiveUser(target, true);
      }
      // Save directly to Cloud Firestore
      await saveUserToFirestore(target);
      return res.json({ success: true, user: target });
    }

    return res.status(404).json({ success: false, error: "User not found" });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 5. BATCH SYNC ENDPOINT
app.post("/api/auth/sync", async (req, res) => {
  try {
    const { users = [] } = req.body;
    if (Array.isArray(users)) {
      await loadLicensesFromFirestore();
      for (const u of users) {
        if (!u || !u.email) continue;
        const cleanEmail = (u.email || '').trim().toLowerCase();
        const existing = memoryUsersCache.find((m) => (m.email || '').toLowerCase() === cleanEmail);
        if (existing) {
          if (u.status === "ACTIVE" && existing.status !== "ACTIVE") {
            existing.status = "ACTIVE";
            existing.approved = true;
            existing.active = true;
          }
          if (u.licenseKey && !existing.licenseKey) {
            existing.licenseKey = normalizeLicenseKeyStr(u.licenseKey);
          }
        } else {
          memoryUsersCache.unshift(u);
        }
        const target = existing || u;
        await ensureLicenseForActiveUser(target, false);
        await saveUserToFirestore(target);
      }
    }
    return res.json({ success: true, users: memoryUsersCache });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6. PROMO CODES ENDPOINTS
let memoryPromoCodesCache: any[] = [];

async function loadPromoCodesFromFirestore(): Promise<any[]> {
  try {
    const resp = await fetch(FIRESTORE_PROMOS_URL);
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.documents)) {
        const list = data.documents.map((d: any) => fromFirestoreDoc(d)).filter((p: any) => !!p.code);
        memoryPromoCodesCache = list;
        return list;
      }
    }
  } catch (_e) {}
  return memoryPromoCodesCache;
}

async function savePromoCodeToFirestore(promo: any) {
  const cleanCode = String(promo.code || '').trim().toUpperCase();
  if (!cleanCode) return;
  const docId = promo.id || `promo_${cleanCode.replace(/[^A-Z0-9]/g, '_')}`;
  promo.id = docId;
  promo.code = cleanCode;
  try {
    await fetch(`${FIRESTORE_PROMOS_DOC_BASE}/${encodeURIComponent(docId)}?key=${FIRESTORE_API_KEY}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: toFirestoreFields(promo) }),
    });
  } catch (_e) {}
}

app.get("/api/promo-codes", async (_req, res) => {
  try {
    const promos = await loadPromoCodesFromFirestore();
    return res.json({ success: true, promoCodes: promos });
  } catch (err: any) {
    return res.json({ success: true, promoCodes: memoryPromoCodesCache });
  }
});

app.post("/api/promo-codes", async (req, res) => {
  try {
    const { code, discountType = "FIXED", discountValue, active = true, maxUses = 0, description = "", usageCount = 0 } = req.body || {};
    const cleanCode = String(code || "").trim().toUpperCase().replace(/\s+/g, "");
    const numVal = Number(discountValue);
    if (!cleanCode || Number.isNaN(numVal) || numVal <= 0) {
      return res.status(400).json({ success: false, error: "Invalid promo code or discount value." });
    }
    const normalizedType = discountType === "PERCENT" ? "PERCENT" : "FIXED";
    const cappedVal = normalizedType === "PERCENT" ? Math.min(100, Math.max(1, numVal)) : Math.min(50, Math.max(1, numVal));
    const docId = `promo_${cleanCode.replace(/[^A-Z0-9]/g, "_")}`;

    await loadPromoCodesFromFirestore();
    const existingIdx = memoryPromoCodesCache.findIndex((p) => String(p.code).toUpperCase() === cleanCode);
    const promoObj = {
      id: docId,
      code: cleanCode,
      discountType: normalizedType,
      discountValue: cappedVal,
      active: Boolean(active),
      usageCount: typeof usageCount === "number" ? usageCount : (existingIdx >= 0 ? (memoryPromoCodesCache[existingIdx].usageCount || 0) : 0),
      maxUses: Number(maxUses) > 0 ? Number(maxUses) : 0,
      description: String(description || ""),
      createdAt: existingIdx >= 0 ? memoryPromoCodesCache[existingIdx].createdAt : new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      memoryPromoCodesCache[existingIdx] = promoObj;
    } else {
      memoryPromoCodesCache.unshift(promoObj);
    }

    await savePromoCodeToFirestore(promoObj);
    return res.json({ success: true, promo: promoObj, promoCodes: memoryPromoCodesCache });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.delete("/api/promo-codes/:id", async (req, res) => {
  try {
    const rawId = String(req.params.id || "").trim();
    const cleanUpper = rawId.toUpperCase();
    const target = memoryPromoCodesCache.find(
      (p) => p.id === rawId || String(p.code).toUpperCase() === cleanUpper
    );
    const docId = target?.id || (rawId.startsWith("promo_") ? rawId : `promo_${cleanUpper.replace(/[^A-Z0-9]/g, "_")}`);
    memoryPromoCodesCache = memoryPromoCodesCache.filter(
      (p) => p.id !== docId && String(p.code).toUpperCase() !== cleanUpper
    );
    try {
      await fetch(`${FIRESTORE_PROMOS_DOC_BASE}/${encodeURIComponent(docId)}?key=${FIRESTORE_API_KEY}`, {
        method: "DELETE",
      });
    } catch (_e) {}
    return res.json({ success: true, promoCodes: memoryPromoCodesCache });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/promo-codes/validate", async (req, res) => {
  try {
    const { code, baseAmount = 50 } = req.body || {};
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) {
      return res.status(400).json({ valid: false, error: "Please enter a promo code." });
    }
    const promos = await loadPromoCodesFromFirestore();
    const found = promos.find((p) => String(p.code || "").toUpperCase() === cleanCode);
    if (!found) {
      return res.status(404).json({ valid: false, error: "Invalid promo code." });
    }
    if (!found.active) {
      return res.status(400).json({ valid: false, error: "This promo code is currently inactive." });
    }
    if (found.maxUses && found.maxUses > 0 && (found.usageCount || 0) >= found.maxUses) {
      return res.status(400).json({ valid: false, error: "This promo code has reached its usage limit." });
    }
    const base = Number(baseAmount) || 50;
    const rawDiscount =
      found.discountType === "PERCENT"
        ? (base * Number(found.discountValue || 0)) / 100
        : Number(found.discountValue || 0);
    const discountAmountUSDT = Math.min(base, Math.max(0, Number(rawDiscount.toFixed(2))));
    const finalAmountUSDT = Math.max(0, Number((base - discountAmountUSDT).toFixed(2)));
    return res.json({
      valid: true,
      promo: found,
      discountAmountUSDT,
      finalAmountUSDT,
    });
  } catch (err: any) {
    return res.status(500).json({ valid: false, error: err.message });
  }
});

// 7. LICENSE KEYS ENDPOINTS (One-Time First-Install Overlay Activation)
function normalizeLicenseKeyStr(raw: unknown): string {
  return String(raw || "")
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^P0-/, "PO-");
}

function licenseAlnumKey(raw: unknown): string {
  return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^P0/, "PO");
}

function isSameLicenseKey(a: unknown, b: unknown): boolean {
  const normA = normalizeLicenseKeyStr(a);
  const normB = normalizeLicenseKeyStr(b);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  return licenseAlnumKey(normA) === licenseAlnumKey(normB);
}

function generateRandomLicenseKeyCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const seg = () => {
    let out = "";
    for (let i = 0; i < 4; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  };
  return `PO-${seg()}-${seg()}-${seg()}`;
}

function generateDeterministicUserLicenseCode(email: string): string {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanEmail === "trade.vip@gmail.com") return "PO-VIP1-2026-8899";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let h1 = 2166136261 >>> 0;
  let h2 = 3735928559 >>> 0;
  for (let i = 0; i < cleanEmail.length; i++) {
    const ch = cleanEmail.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = (Math.imul(h2 ^ ch, 2246822519) + 3266489917) >>> 0;
  }
  const segs: string[] = [];
  let state = (h1 ^ h2) >>> 0;
  for (let s = 0; s < 3; s++) {
    let seg = "";
    for (let c = 0; c < 4; c++) {
      state = (Math.imul(state ^ (s * 97 + c * 31), 1664525) + 1013904223) >>> 0;
      seg += chars.charAt(state % chars.length);
    }
    segs.push(seg);
  }
  return `PO-${segs[0]}-${segs[1]}-${segs[2]}`;
}

let memoryLicensesCache: any[] = [
  {
    id: "lic_PO_VIP1_2026_8899",
    licenseKey: "PO-VIP1-2026-8899",
    status: "ACTIVE",
    ownerEmail: "trade.vip@gmail.com",
    plan: "LIFETIME",
    maxActivations: 0,
    activationCount: 0,
    createdAt: new Date().toISOString(),
    notes: "Default Master VIP Overlay Key",
  },
  {
    id: "lic_PO_TRADER_PRO_0001",
    licenseKey: "PO-TRADER-PRO-0001",
    status: "ACTIVE",
    ownerEmail: "",
    plan: "LIFETIME",
    maxActivations: 0,
    activationCount: 0,
    createdAt: new Date().toISOString(),
    notes: "Starter Overlay License Key",
  },
];

async function queryFirestoreCollectionByField(collectionId: string, fieldPath: string, value: string): Promise<any[]> {
  try {
    const queryUrl = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/${FIRESTORE_DB_ID}/documents:runQuery?key=${FIRESTORE_API_KEY}`;
    const resp = await fetch(queryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: "EQUAL",
              value: { stringValue: value },
            },
          },
          limit: 10,
        },
      }),
    });
    if (!resp.ok) return [];
    const rows = (await resp.json()) as any[];
    if (!Array.isArray(rows)) return [];
    return rows.filter((r) => r && r.document).map((r) => fromFirestoreDoc(r.document));
  } catch (_e) {
    return [];
  }
}

async function loadLicensesFromFirestore(): Promise<any[]> {
  try {
    const docs = await fetchAllFirestoreCollectionDocs(FIRESTORE_LICENSES_URL);
    if (docs.length > 0) {
      const list = docs
        .map((d: any) => fromFirestoreDoc(d))
        .filter((l: any) => !!l.licenseKey);
      if (list.length > 0) {
        const mergedMap = new Map<string, any>();
        memoryLicensesCache.forEach((l) => mergedMap.set(normalizeLicenseKeyStr(l.licenseKey), l));
        list.forEach((l: any) => mergedMap.set(normalizeLicenseKeyStr(l.licenseKey), l));
        memoryLicensesCache = Array.from(mergedMap.values());
        return memoryLicensesCache;
      }
    }
  } catch (_e) {}
  return memoryLicensesCache;
}

async function saveLicenseToFirestore(license: any) {
  const cleanKey = normalizeLicenseKeyStr(license.licenseKey);
  if (!cleanKey) return;
  const docId = license.id || `lic_${cleanKey.replace(/[^A-Z0-9]/g, "_")}`;
  license.id = docId;
  license.licenseKey = cleanKey;
  try {
    await fetch(`${FIRESTORE_LICENSES_DOC_BASE}/${encodeURIComponent(docId)}?key=${FIRESTORE_API_KEY}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: toFirestoreFields(license) }),
    });
  } catch (_e) {}
}

function isUserActiveRecord(u: any): boolean {
  if (!u || !u.email) return false;
  const clean = String(u.email).trim().toLowerCase();
  const rawStatus = String(u.status || "").toUpperCase();
  return (
    isServerAdminEmail(clean) ||
    String(u.role || "").toUpperCase() === "ADMIN" ||
    u.approved === true ||
    u.active === true ||
    rawStatus === "ACTIVE" ||
    rawStatus === "APPROVED"
  );
}

function generateUniqueServerLicenseCode(email?: string): string {
  if (email && email.includes("@")) {
    const det = generateDeterministicUserLicenseCode(email);
    const conflict = memoryLicensesCache.find(
      (l) =>
        isSameLicenseKey(l.licenseKey, det) &&
        l.ownerEmail &&
        String(l.ownerEmail).trim().toLowerCase() !== String(email).trim().toLowerCase()
    );
    if (!conflict) return det;
  }
  for (let i = 0; i < 15; i++) {
    const candidate = generateRandomLicenseKeyCode();
    if (!memoryLicensesCache.some((l) => isSameLicenseKey(l.licenseKey, candidate))) {
      return candidate;
    }
  }
  return generateRandomLicenseKeyCode();
}

async function ensureLicenseForActiveUser(userObj: any, loadLicensesFirst = false): Promise<{ license: any | null; created: boolean }> {
  if (!isUserActiveRecord(userObj)) {
    return { license: null, created: false };
  }
  if (loadLicensesFirst) {
    await loadLicensesFromFirestore();
  }
  const cleanEmail = String(userObj.email || "").trim().toLowerCase();
  const userKey = normalizeLicenseKeyStr(userObj.licenseKey);

  let found =
    (cleanEmail === "trade.vip@gmail.com"
      ? memoryLicensesCache.find((l) => isSameLicenseKey(l.licenseKey, "PO-VIP1-2026-8899"))
      : undefined) ||
    memoryLicensesCache.find((l) => String(l.ownerEmail || "").trim().toLowerCase() === cleanEmail) ||
    (userKey ? memoryLicensesCache.find((l) => isSameLicenseKey(l.licenseKey, userKey)) : undefined);

  if (!found && userKey && userKey.length >= 6) {
    const byKeyDocs = await queryFirestoreCollectionByField("licenses", "licenseKey", userKey);
    if (byKeyDocs.length > 0) found = byKeyDocs[0];
  }
  if (!found && cleanEmail) {
    const byOwnerDocs = await queryFirestoreCollectionByField("licenses", "ownerEmail", cleanEmail);
    if (byOwnerDocs.length > 0) found = byOwnerDocs[0];
  }

  if (found) {
    let changed = false;
    const foundCleanKey = normalizeLicenseKeyStr(found.licenseKey);
    if (!found.ownerEmail) {
      found.ownerEmail = cleanEmail;
      changed = true;
    }
    if (!isSameLicenseKey(userObj.licenseKey, foundCleanKey)) {
      userObj.licenseKey = foundCleanKey;
      await saveUserToFirestore(userObj);
    }
    if (changed) {
      await saveLicenseToFirestore(found);
    }
    return { license: found, created: false };
  }

  const keyCode = userKey && userKey.length >= 6 ? userKey : generateUniqueServerLicenseCode(cleanEmail);
  const docId = `lic_${keyCode.replace(/[^A-Z0-9]/g, "_")}`;
  const newLicense = {
    id: docId,
    licenseKey: keyCode,
    status: "ACTIVE",
    ownerEmail: cleanEmail,
    plan: userObj.plan || "LIFETIME",
    maxActivations: 0,
    activationCount: 0,
    createdAt: new Date().toISOString(),
    activatedAt: "",
    expiresAt: userObj.expiresAt || "",
    notes: "Auto-issued for Active Account",
  };

  memoryLicensesCache = [newLicense, ...memoryLicensesCache.filter((l) => l.id !== docId && !isSameLicenseKey(l.licenseKey, keyCode))];
  userObj.licenseKey = keyCode;
  await Promise.allSettled([saveLicenseToFirestore(newLicense), saveUserToFirestore(userObj)]);
  return { license: newLicense, created: true };
}

async function ensureLicensesForAllActiveUsers(fetchUsersFirst = true): Promise<number> {
  try {
    if (fetchUsersFirst) {
      const documents = await fetchAllFirestoreCollectionDocs(FIRESTORE_USERS_URL);
      if (documents.length > 0) {
        const map = new Map<string, any>();
        memoryUsersCache.forEach((u) => u && u.email && map.set(String(u.email).toLowerCase(), u));
        documents.forEach((doc: any) => {
          const u = fromFirestoreDoc(doc);
          const email = String(u.email || "").trim().toLowerCase();
          if (!email) return;
          const isAdmin = isServerAdminEmail(email) || u.role === "ADMIN";
          const rawStatus = String(u.status || "").toUpperCase();
          const isApproved = isAdmin || u.approved === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
          const isActive = isAdmin || u.active === true || rawStatus === "ACTIVE" || rawStatus === "APPROVED";
          const uid = u.uid || u.id || doc.name?.split("/").pop() || getCanonicalUID(email);
          map.set(email, {
            ...u,
            id: uid,
            uid,
            email,
            role: isAdmin ? "ADMIN" : "USER",
            status: isApproved || isActive ? "ACTIVE" : (rawStatus || "PENDING"),
            approved: isApproved,
            active: isActive,
            licenseKey: u.licenseKey ? normalizeLicenseKeyStr(u.licenseKey) : "",
          });
        });
        memoryUsersCache = Array.from(map.values());
      }
      await loadLicensesFromFirestore();
    }

    let issuedCount = 0;
    const activeTargets = memoryUsersCache.filter((u) => isUserActiveRecord(u));
    const batchSize = 15;
    for (let i = 0; i < activeTargets.length; i += batchSize) {
      const slice = activeTargets.slice(i, i + batchSize);
      const results = await Promise.all(slice.map((u) => ensureLicenseForActiveUser(u, false)));
      issuedCount += results.filter((r) => r.created).length;
    }
    return issuedCount;
  } catch (_e) {
    return 0;
  }
}

function getRequestAdminEmail(req: express.Request): string {
  const headerVal = req.headers["x-admin-email"];
  const raw =
    (typeof headerVal === "string" ? headerVal : Array.isArray(headerVal) ? headerVal[0] : "") ||
    (req.body && typeof req.body.adminEmail === "string" ? req.body.adminEmail : "") ||
    (typeof req.query.adminEmail === "string" ? req.query.adminEmail : "");
  return String(raw || "").trim().toLowerCase();
}

app.get("/api/licenses/my", async (req, res) => {
  try {
    const cleanEmail = String(req.query.email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return res.status(400).json({ success: false, error: "Valid email query parameter is required." });
    }
    const uid = getCanonicalUID(cleanEmail);
    let userObj = memoryUsersCache.find(
      (u) => (u.email || "").toLowerCase() === cleanEmail || u.uid === uid || u.id === uid
    );

    if (!userObj || !userObj.licenseKey || !isUserActiveRecord(userObj)) {
      try {
        const uResp = await fetch(`${FIRESTORE_USERS_DOC_BASE}/${encodeURIComponent(uid)}?key=${FIRESTORE_API_KEY}`, { cache: "no-cache" });
        if (uResp.ok) {
          const uDoc = await uResp.json();
          const parsed = fromFirestoreDoc(uDoc);
          if (parsed && parsed.email) {
            userObj = { ...parsed, id: uid, uid, email: cleanEmail };
            const idx = memoryUsersCache.findIndex((u) => (u.email || "").toLowerCase() === cleanEmail || u.uid === uid);
            if (idx >= 0) memoryUsersCache[idx] = userObj;
            else memoryUsersCache.unshift(userObj);
          }
        }
      } catch (_e) {}
    }

    if (!userObj) {
      const matchedUsers = await queryFirestoreCollectionByField("users", "email", cleanEmail);
      if (matchedUsers.length > 0) {
        userObj = { ...matchedUsers[0], email: cleanEmail };
      }
    }

    if (!userObj && isServerAdminEmail(cleanEmail)) {
      userObj = {
        id: uid,
        uid,
        email: cleanEmail,
        role: "ADMIN",
        status: "ACTIVE",
        approved: true,
        active: true,
        plan: "LIFETIME",
      };
    }

    if (!userObj || !isUserActiveRecord(userObj)) {
      return res.json({
        success: false,
        status: userObj?.status || "PENDING",
        licenseKey: "",
        error: "License key will be issued automatically once your account is ACTIVE.",
      });
    }

    const { license } = await ensureLicenseForActiveUser(userObj, true);
    return res.json({
      success: true,
      status: license?.status || "ACTIVE",
      licenseKey: license?.licenseKey || userObj.licenseKey || "",
      license,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/licenses/sync-active", async (req, res) => {
  try {
    const adminEmail = getRequestAdminEmail(req);
    if (!isServerAdminEmail(adminEmail)) {
      return res.status(403).json({ success: false, error: "Admin access required." });
    }
    const issuedCount = await ensureLicensesForAllActiveUsers(true);
    return res.json({
      success: true,
      issuedCount,
      licenses: memoryLicensesCache,
      users: memoryUsersCache,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/licenses", async (req, res) => {
  try {
    const adminEmail = getRequestAdminEmail(req);
    if (!isServerAdminEmail(adminEmail)) {
      return res.status(403).json({ success: false, error: "Admin access required." });
    }
    await ensureLicensesForAllActiveUsers(true);
    return res.json({ success: true, licenses: memoryLicensesCache });
  } catch (_err: any) {
    return res.json({ success: true, licenses: memoryLicensesCache });
  }
});

app.post("/api/licenses", async (req, res) => {
  try {
    const adminEmail = getRequestAdminEmail(req);
    if (!isServerAdminEmail(adminEmail)) {
      return res.status(403).json({ success: false, error: "Admin access required." });
    }
    const body = req.body || {};
    const rawKey = body.licenseKey ? normalizeLicenseKeyStr(body.licenseKey) : generateRandomLicenseKeyCode();
    if (!rawKey || rawKey.length < 6 || rawKey.length > 48) {
      return res.status(400).json({ success: false, error: "License key must be between 6 and 48 characters." });
    }
    const docId = `lic_${rawKey.replace(/[^A-Z0-9]/g, "_")}`;
    await loadLicensesFromFirestore();

    const existingIdx = memoryLicensesCache.findIndex(
      (l) => isSameLicenseKey(l.licenseKey, rawKey) || l.id === docId
    );
    const maxActNum = Number(body.maxActivations);
    const maxActivations = Number.isFinite(maxActNum) && maxActNum > 0 ? Math.floor(maxActNum) : 0;
    const status = String(body.status || "ACTIVE").toUpperCase() === "REVOKED" ? "REVOKED" : "ACTIVE";

    const licenseObj = {
      id: docId,
      licenseKey: rawKey,
      status,
      ownerEmail: typeof body.ownerEmail === "string" ? body.ownerEmail.trim().toLowerCase().slice(0, 120) : "",
      plan: typeof body.plan === "string" && body.plan.trim() ? body.plan.trim().slice(0, 32) : "LIFETIME",
      maxActivations,
      activationCount:
        typeof body.activationCount === "number"
          ? body.activationCount
          : existingIdx >= 0
          ? memoryLicensesCache[existingIdx].activationCount || 0
          : 0,
      createdAt: existingIdx >= 0 ? memoryLicensesCache[existingIdx].createdAt : new Date().toISOString(),
      activatedAt: existingIdx >= 0 ? memoryLicensesCache[existingIdx].activatedAt || "" : "",
      expiresAt: typeof body.expiresAt === "string" ? body.expiresAt.trim().slice(0, 64) : "",
      notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 160) : "",
    };

    if (existingIdx >= 0) {
      memoryLicensesCache[existingIdx] = licenseObj;
    } else {
      memoryLicensesCache.unshift(licenseObj);
    }

    await saveLicenseToFirestore(licenseObj);
    return res.json({ success: true, license: licenseObj, licenses: memoryLicensesCache });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/licenses/status", async (req, res) => {
  try {
    const adminEmail = getRequestAdminEmail(req);
    if (!isServerAdminEmail(adminEmail)) {
      return res.status(403).json({ success: false, error: "Admin access required." });
    }
    const { id, licenseKey, status } = req.body || {};
    const cleanKey = normalizeLicenseKeyStr(licenseKey || id);
    await loadLicensesFromFirestore();
    const target = memoryLicensesCache.find(
      (l) => l.id === id || isSameLicenseKey(l.licenseKey, cleanKey)
    );
    if (!target) {
      return res.status(404).json({ success: false, error: "License key not found." });
    }
    const nextStatus =
      String(status || "").toUpperCase() === "REVOKED"
        ? "REVOKED"
        : String(status || "").toUpperCase() === "ACTIVE"
        ? "ACTIVE"
        : target.status === "ACTIVE"
        ? "REVOKED"
        : "ACTIVE";
    target.status = nextStatus;
    await saveLicenseToFirestore(target);
    return res.json({ success: true, license: target, licenses: memoryLicensesCache });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.delete("/api/licenses/:id", async (req, res) => {
  try {
    const adminEmail = getRequestAdminEmail(req);
    if (!isServerAdminEmail(adminEmail)) {
      return res.status(403).json({ success: false, error: "Admin access required." });
    }
    const rawId = String(req.params.id || "").trim();
    const cleanKey = normalizeLicenseKeyStr(rawId);
    await loadLicensesFromFirestore();
    const target = memoryLicensesCache.find(
      (l) => l.id === rawId || isSameLicenseKey(l.licenseKey, cleanKey)
    );
    const docId =
      target?.id ||
      (rawId.startsWith("lic_") ? rawId : `lic_${cleanKey.replace(/[^A-Z0-9]/g, "_")}`);
    memoryLicensesCache = memoryLicensesCache.filter(
      (l) => l.id !== docId && !isSameLicenseKey(l.licenseKey, cleanKey)
    );
    try {
      await fetch(`${FIRESTORE_LICENSES_DOC_BASE}/${encodeURIComponent(docId)}?key=${FIRESTORE_API_KEY}`, {
        method: "DELETE",
      });
    } catch (_e) {}
    return res.json({ success: true, licenses: memoryLicensesCache });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/licenses/verify", async (req, res) => {
  try {
    const rawKey = req.body && typeof req.body.licenseKey === "string" ? req.body.licenseKey : "";
    const cleanKey = normalizeLicenseKeyStr(rawKey);
    const alnumKey = licenseAlnumKey(cleanKey);
    if (!cleanKey || alnumKey.length < 6 || cleanKey.length > 48) {
      return res.status(400).json({ valid: false, error: "Please enter a valid License Number." });
    }

    const licenses = await loadLicensesFromFirestore();
    const docId = `lic_${cleanKey.replace(/[^A-Z0-9]/g, "_")}`;
    const altDocId = `lic_${alnumKey}`;
    let found = licenses.find(
      (l) =>
        isSameLicenseKey(l.licenseKey, cleanKey) ||
        l.id === docId ||
        l.id === altDocId ||
        (l.id && `lic_${licenseAlnumKey(l.id.replace(/^lic_/, ""))}` === altDocId)
    );

    if (!found) {
      try {
        const directResp = await fetch(`${FIRESTORE_LICENSES_DOC_BASE}/${encodeURIComponent(docId)}?key=${FIRESTORE_API_KEY}`, {
          cache: "no-cache",
        });
        if (directResp.ok) {
          const directDoc = await directResp.json();
          const parsed = fromFirestoreDoc(directDoc);
          if (parsed && parsed.licenseKey) {
            found = parsed;
            memoryLicensesCache.unshift(parsed);
          }
        }
      } catch (_e) {}
    }

    if (!found) {
      const queriedLicenses = await queryFirestoreCollectionByField("licenses", "licenseKey", cleanKey);
      if (queriedLicenses.length > 0) {
        found = queriedLicenses[0];
        memoryLicensesCache.unshift(found);
      }
    }

    // Fallback: Check active users in memory cache or Cloud Firestore whose licenseKey (or deterministic active key) matches
    if (!found) {
      let matchedUser = memoryUsersCache.find(
        (u) =>
          isSameLicenseKey(u.licenseKey, cleanKey) ||
          (isUserActiveRecord(u) && isSameLicenseKey(generateDeterministicUserLicenseCode(u.email), cleanKey))
      );

      if (!matchedUser) {
        const queriedUsers = await queryFirestoreCollectionByField("users", "licenseKey", cleanKey);
        if (queriedUsers.length > 0) {
          matchedUser = queriedUsers[0];
        }
      }

      if (!matchedUser) {
        const allUserDocs = await fetchAllFirestoreCollectionDocs(FIRESTORE_USERS_URL);
        for (const docItem of allUserDocs) {
          const u = fromFirestoreDoc(docItem);
          const uEmail = String(u.email || "").trim().toLowerCase();
          if (!uEmail) continue;
          const uid = u.uid || u.id || getCanonicalUID(uEmail);
          const activeUserCheck = isUserActiveRecord({ ...u, uid, id: uid, email: uEmail });
          if (
            isSameLicenseKey(u.licenseKey, cleanKey) ||
            (activeUserCheck && isSameLicenseKey(generateDeterministicUserLicenseCode(uEmail), cleanKey))
          ) {
            matchedUser = { ...u, uid, id: uid, email: uEmail };
            break;
          }
        }
      }

      if (matchedUser) {
        if (!isUserActiveRecord(matchedUser)) {
          return res.status(403).json({
            valid: false,
            error: "Account is not active yet. Please wait for Admin approval.",
          });
        }
        const canonicalKey = normalizeLicenseKeyStr(matchedUser.licenseKey || cleanKey);
        const canonicalDocId = `lic_${canonicalKey.replace(/[^A-Z0-9]/g, "_")}`;
        const autoHealedLic = {
          id: canonicalDocId,
          licenseKey: canonicalKey,
          status: "ACTIVE",
          ownerEmail: String(matchedUser.email || "").trim().toLowerCase(),
          plan: matchedUser.plan || "LIFETIME",
          maxActivations: 0,
          activationCount: 0,
          createdAt: matchedUser.createdAt || new Date().toISOString(),
          activatedAt: "",
          expiresAt: matchedUser.expiresAt || "",
          notes: "Synced from Active Trader Account",
        };
        found = autoHealedLic;
        memoryLicensesCache = [autoHealedLic, ...memoryLicensesCache.filter((l) => !isSameLicenseKey(l.licenseKey, canonicalKey))];
      }
    }

    if (!found) {
      return res.status(404).json({ valid: false, error: "Invalid License Number. Please check with Admin." });
    }
    if (String(found.status || "").toUpperCase() !== "ACTIVE") {
      return res.status(403).json({ valid: false, error: "This License Number has been revoked." });
    }
    if (found.expiresAt) {
      const expMs = Date.parse(found.expiresAt);
      if (!Number.isNaN(expMs) && expMs < Date.now()) {
        return res.status(403).json({ valid: false, error: "This License Number has expired." });
      }
    }
    const maxAct = Number(found.maxActivations || 0);
    const curAct = Number(found.activationCount || 0);
    if (maxAct > 0 && curAct >= maxAct) {
      return res.status(403).json({ valid: false, error: "License activation limit reached (" + maxAct + ")." });
    }

    found.activationCount = curAct + 1;
    found.activatedAt = new Date().toISOString();
    await saveLicenseToFirestore(found);

    return res.json({
      valid: true,
      success: true,
      license: {
        id: found.id,
        licenseKey: found.licenseKey,
        status: found.status,
        ownerEmail: found.ownerEmail || "",
        plan: found.plan || "LIFETIME",
        maxActivations: maxAct,
        activationCount: found.activationCount,
        activatedAt: found.activatedAt,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ valid: false, success: false, error: err.message });
  }
});

// In-memory rate-limit cooldown & signal cache tracker
let lastGeminiCallTime = 0;
let rateLimitCooldownUntil = 0;
let cachedSignals: Record<string, { signal: any; timestamp: number }> = {};

// Quantitative Math & Multi-Timeframe Strategy Profiles (30s Turbo / 1m Precision / 5m Macro)
interface TimeframeSpec {
  id: '30s' | '1m' | '5m';
  title: string;
  expiryLabel: string;
  emaFastPeriod: number;
  emaMidPeriod: number;
  emaSlowPeriod: number;
  rsiPeriod: number;
  rsiOversold: number;
  rsiOverbought: number;
  bbPeriod: number;
  bbStdDev: number;
  timingRule: string;
}

function getTimeframeStrategySpec(tfRaw: string): TimeframeSpec {
  const tf = String(tfRaw || '1m').toLowerCase();
  if (tf === '30s') {
    return {
      id: '30s',
      title: '30S TURBO MICRO-SCALPING ENGINE',
      expiryLabel: '30-second turbo expiry',
      emaFastPeriod: 5,
      emaMidPeriod: 13,
      emaSlowPeriod: 21,
      rsiPeriod: 7,
      rsiOversold: 32,
      rsiOverbought: 68,
      bbPeriod: 14,
      bbStdDev: 1.8,
      timingRule: 'Enter within first 2-3 seconds of 30s candle open; block abnormal vertical spikes >2.4x ATR.',
    };
  }
  if (tf === '5m') {
    return {
      id: '5m',
      title: '5M MACRO STRUCTURE & INSTITUTIONAL FLOW ENGINE',
      expiryLabel: '5-minute standard expiry',
      emaFastPeriod: 10,
      emaMidPeriod: 20,
      emaSlowPeriod: 50,
      rsiPeriod: 14,
      rsiOversold: 38,
      rsiOverbought: 62,
      bbPeriod: 20,
      bbStdDev: 2.2,
      timingRule: 'Enter at 5m bar open after structural BOS/Order-Block close; hold full 5m swing.',
    };
  }
  return {
    id: '1m',
    title: '1M PRECISION REVERSAL & PULLBACK ENGINE',
    expiryLabel: '60-second standard expiry',
    emaFastPeriod: 5,
    emaMidPeriod: 10,
    emaSlowPeriod: 21,
    rsiPeriod: 7,
    rsiOversold: 30,
    rsiOverbought: 70,
    bbPeriod: 20,
    bbStdDev: 2.0,
    timingRule: 'Enter within first 5 seconds of 1m candle open on Bollinger + EMA pullback confirmation.',
  };
}

function calcEMASeries(values: number[], period: number): number[] {
  if (!values || values.length === 0) return [];
  const p = Math.max(1, period);
  const k = 2 / (p + 1);
  const series: number[] = [];
  if (values.length >= p) {
    const smaSeed = values.slice(0, p).reduce((a, b) => a + b, 0) / p;
    for (let i = 0; i < p - 1; i++) {
      series.push(values[i]);
    }
    let ema = smaSeed;
    series.push(ema);
    for (let i = p; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
      series.push(ema);
    }
  } else {
    let ema = values[0];
    series.push(ema);
    for (let i = 1; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
      series.push(ema);
    }
  }
  return series;
}

function calcEMA(values: number[], period: number): number {
  const s = calcEMASeries(values, period);
  return s.length > 0 ? s[s.length - 1] : 0;
}

// Wilder's Smoothed RSI
function calcRSI(closes: number[], period: number): number {
  if (!closes || closes.length < 3) return 50;
  const p = Math.max(2, period);
  const diffs: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    diffs.push(closes[i] - closes[i - 1]);
  }
  const seedLen = Math.min(p, diffs.length);
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 0; i < seedLen; i++) {
    if (diffs[i] >= 0) avgGain += diffs[i];
    else avgLoss += Math.abs(diffs[i]);
  }
  avgGain /= seedLen;
  avgLoss /= seedLen;

  for (let i = seedLen; i < diffs.length; i++) {
    const gain = diffs[i] >= 0 ? diffs[i] : 0;
    const loss = diffs[i] < 0 ? Math.abs(diffs[i]) : 0;
    avgGain = (avgGain * (p - 1) + gain) / p;
    avgLoss = (avgLoss * (p - 1) + loss) / p;
  }

  if (avgGain === 0 && avgLoss === 0) return 50;
  if (avgLoss === 0) return 92.5;
  if (avgGain === 0) return 7.5;
  const rs = avgGain / avgLoss;
  return +Math.min(99, Math.max(1, 100 - 100 / (1 + rs))).toFixed(1);
}

function calcBollinger(closes: number[], period: number, stdDevMult: number) {
  const slice = closes.slice(-Math.min(closes.length, period));
  if (slice.length === 0) {
    return { middle: 0, upper: 0, lower: 0, bandwidthPct: 0, percentB: 0.5 };
  }
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / slice.length;
  const sd = Math.sqrt(variance);
  const upper = mean + sd * stdDevMult;
  const lower = mean - sd * stdDevMult;
  const last = slice[slice.length - 1];
  const bandWidth = upper - lower;
  const bandwidthPct = mean > 0 ? (bandWidth / mean) * 100 : 0;
  const percentB = bandWidth > 1e-9 ? (last - lower) / bandWidth : 0.5;
  return { middle: mean, upper, lower, bandwidthPct, percentB };
}

function calcATR(candles: any[], period: number = 10, minFloor: number = 1e-6): number {
  if (!candles || candles.length === 0) return minFloor;
  const trs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const h = Number(candles[i].high ?? candles[i].close ?? 0);
    const l = Number(candles[i].low ?? candles[i].close ?? 0);
    const prevC = i > 0 ? Number(candles[i - 1].close ?? h) : Number(candles[i].open ?? h);
    const tr = Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
    trs.push(Math.max(minFloor * 0.05, tr));
  }
  const slice = trs.slice(-Math.min(trs.length, period));
  return slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
}

function calcMACD(closes: number[], fast: number = 8, slow: number = 17, signalPeriod: number = 5) {
  if (!closes || closes.length < 4) {
    return { macd: 0, signal: 0, hist: 0, prevHist: 0 };
  }
  const fastSeries = calcEMASeries(closes, fast);
  const slowSeries = calcEMASeries(closes, slow);
  const macdSeries = closes.map((_, i) => (fastSeries[i] ?? 0) - (slowSeries[i] ?? 0));
  const sigSeries = calcEMASeries(macdSeries, signalPeriod);
  const n = macdSeries.length - 1;
  const hist = (macdSeries[n] ?? 0) - (sigSeries[n] ?? 0);
  const prevHist = n > 0 ? (macdSeries[n - 1] ?? 0) - (sigSeries[n - 1] ?? 0) : hist;
  return {
    macd: macdSeries[n] ?? 0,
    signal: sigSeries[n] ?? 0,
    hist,
    prevHist,
  };
}

function calcStochasticK(candles: any[], period: number = 7): { k: number; prevK: number } {
  const computeAt = (slice: any[]) => {
    if (slice.length === 0) return 50;
    const highs = slice.map((c: any) => Number(c.high ?? c.close ?? 0));
    const lows = slice.map((c: any) => Number(c.low ?? c.close ?? 0));
    const hh = Math.max(...highs);
    const ll = Math.min(...lows);
    const lastClose = Number(slice[slice.length - 1].close ?? 0);
    if (hh - ll < 1e-9) return 50;
    return Math.min(100, Math.max(0, ((lastClose - ll) / (hh - ll)) * 100));
  };
  const k = computeAt(candles.slice(-period));
  const prevK = candles.length > 2 ? computeAt(candles.slice(-(period + 1), -1)) : k;
  return { k: +k.toFixed(1), prevK: +prevK.toFixed(1) };
}

// AI Signal Generation Endpoint
app.post("/api/ai-signal", async (req, res) => {
  const {
    pair = "EUR/USD",
    timeframe = "1m",
    currentPrice = 1.08550,
    recentCandles = [],
    minConfidence = 80,
  } = req.body;

  const rawTf = String(timeframe).toLowerCase();
  const validTf = ["30s", "1m", "2m", "3m", "5m"].includes(rawTf) ? rawTf : "1m";
  const spec = getTimeframeStrategySpec(validTf);
  const quantPreview = generateRuleBasedSignal(pair, currentPrice, recentCandles, minConfidence, validTf);
  const cacheKey = `${pair}_${validTf}`;
  const now = Date.now();

  // If rate limit active or called too frequently (< 12s since last Gemini API call), use cache or rule-based signal
  if (now < rateLimitCooldownUntil || (now - lastGeminiCallTime < 12000)) {
    if (cachedSignals[cacheKey] && (now - cachedSignals[cacheKey].timestamp < 15000)) {
      return res.json(cachedSignals[cacheKey].signal);
    }
    return res.json(quantPreview);
  }

  // If quantitative safety filters rejected setup (flat squeeze, spike exhaustion, or severe conflict), block immediately
  if (quantPreview.confidence < 70) {
    return res.json(quantPreview);
  }

  try {
    const ai = getGenAI();

    if (!ai) {
      return res.json(quantPreview);
    }

    lastGeminiCallTime = now;

    const prompt = `You are an elite quantitative analyst operating the "${spec.title}" for ${validTf.toUpperCase()} binary trading.
Analyze the following ${validTf.toUpperCase()} market context for ${pair} (${validTf.toUpperCase()} Chart, ${spec.expiryLabel}):
- Current Price: ${currentPrice}
- Recent 10 Candles: ${JSON.stringify(recentCandles.slice(-10))}
- Live Pre-Computed Quantitative Snapshot: ${JSON.stringify(quantPreview.keyLevels)} (Baseline Score: ${quantPreview.confidence}/100, Quantitative Decision: ${quantPreview.decision}, Regime: ${quantPreview.trendDirection})

- Dedicated ${validTf.toUpperCase()} Strategy Indicators & Rules:
  1. Bollinger Bands (${spec.bbPeriod}, ${spec.bbStdDev}): Outer band extreme touch/pierce or pullback rejection.
  2. RSI(${spec.rsiPeriod}): Oversold (< ${spec.rsiOversold}) curling upward for CALL, Overbought (> ${spec.rsiOverbought}) curling downward for PUT, or healthy trend pullback continuation (avoid buying RSI>74 or selling RSI<26).
  3. EMA Alignment: EMA ${spec.emaFastPeriod} / EMA ${spec.emaMidPeriod} / EMA ${spec.emaSlowPeriod} + MACD Momentum.
  4. Support & Resistance / Swing Pivots & Liquidity Sweeps.
  5. Candle Confirmation: Pinbar rejection wick, engulfing candle, or solid directional close.
  6. Volatility & Exhaustion Filter: ${spec.timingRule}

- 100-Point Confluence Scoring Rules:
  * Bollinger Extreme / Pullback: Max 20 pts
  * RSI(${spec.rsiPeriod}) Confirmation: Max 15 pts
  * EMA ${spec.emaFastPeriod}/${spec.emaMidPeriod}/${spec.emaSlowPeriod} Alignment: Max 20 pts
  * Support / Resistance / OB: Max 15 pts
  * Candle Structure Confirmation: Max 15 pts
  * Volume Filter: Max 10 pts
  * Volatility Filter: Max 5 pts
  * TOTAL: 100 pts

- Signal Thresholds:
  * 85 - 100 pts -> STRONG SETUP (CALL / PUT)
  * 75 - 84 pts -> VALID SETUP (CALL / PUT)
  * Below 75 pts or flat/squeezed/spike market -> NO_SIGNAL (NO TRADE)

Return a valid JSON object strictly adhering to this schema without markdown code blocks:
{
  "decision": "CALL" | "PUT" | "NO_SIGNAL",
  "confidence": number between 0 and 100,
  "setupLevel": "STRONG SETUP" | "VALID SETUP" | "NO TRADE",
  "reason": "Brief 1-2 sentence ${validTf.toUpperCase()} multi-confluence summary",
  "confluences": ["string array of 4 to 6 ${validTf.toUpperCase()} technical confirmations"],
  "scoreBreakdown": {
    "bollingerExtreme": number,
    "rsiReversal": number,
    "emaAlignment": number,
    "supportResistance": number,
    "candleConfirmation": number,
    "volumeFilter": number,
    "volatilityFilter": number,
    "totalScore": number
  },
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "suggestedExpiry": "${validTf}",
  "trendDirection": "BULLISH" | "BEARISH" | "NEUTRAL",
  "keyLevels": {
    "ema5": number,
    "ema10": number,
    "ema21": number,
    "bollingerUpper": number,
    "bollingerLower": number,
    "rsi7": number
  }
}

Important Rules:
1. If total technical confluence score is less than 75 or less than ${minConfidence}%, return decision "NO_SIGNAL".
2. Prioritize quality trend-aligned ${validTf.toUpperCase()} setups over trade frequency; reject choppy/conflicting candles.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const jsonText = response.text || "{}";
    const parsedSignal = JSON.parse(jsonText);
    parsedSignal.suggestedExpiry = validTf;

    // Enforce minConfidence gate on LLM responses
    const reqMin = Math.min(96, Math.max(70, Number(minConfidence) || 80));
    if (typeof parsedSignal.confidence !== "number" || parsedSignal.confidence < reqMin) {
      parsedSignal.decision = "NO_SIGNAL";
      parsedSignal.setupLevel = "NO TRADE";
    }

    // Cache successful signal per pair + timeframe
    cachedSignals[cacheKey] = { signal: parsedSignal, timestamp: now };

    return res.json(parsedSignal);
  } catch (err: any) {
    const errStr = String(err?.message || err || "");
    const isHighDemandOrQuota =
      err?.status === 503 ||
      err?.status === 429 ||
      errStr.includes("503") ||
      errStr.includes("high demand") ||
      errStr.includes("UNAVAILABLE") ||
      errStr.includes("quota") ||
      errStr.includes("RESOURCE_EXHAUSTED");

    if (isHighDemandOrQuota) {
      rateLimitCooldownUntil = Date.now() + 60000;
      console.log("Gemini AI model busy/high demand (503). Auto-switched to Quantitative Scalping Engine for 60s.");
    } else {
      console.log("AI Signal notice: Switching to Quantitative Engine fallback.");
    }

    return res.json(quantPreview);
  }
});

// Dedicated Gemini AI Strategy Verification & Decision Accuracy Endpoint
app.post("/api/gemini/verify-decision", async (req, res) => {
  const {
    pair = "EUR/USD",
    currentPrice = 1.0855,
    recentCandles = [],
    signal = {},
    strategyFlags = {},
    timeframe,
  } = req.body;

  const validTf = String(timeframe || signal.suggestedExpiry || "1m").toLowerCase();
  const spec = getTimeframeStrategySpec(validTf);
  const quantAudit = generateRuleBasedSignal(pair, currentPrice, recentCandles, 75, validTf);
  const decision = signal.decision || quantAudit.decision || "NO_SIGNAL";
  const confidence = typeof signal.confidence === "number" ? signal.confidence : quantAudit.confidence;
  const rsiVal = quantAudit.keyLevels?.rsi7 ?? signal.rsi7 ?? 50;

  try {
    const ai = getGenAI();

    if (ai) {
      const verifyPrompt = `You are the Lead Quantitative Risk & AI Strategy Auditor for the "${spec.title}" (${validTf.toUpperCase()} Pocket Option Trading).
Perform a strict strategy audit and verify the accuracy of the following ${validTf.toUpperCase()} trade setup:
- Asset Pair: ${pair}
- Timeframe: ${validTf.toUpperCase()} (${spec.expiryLabel})
- Current Live Price: ${currentPrice}
- Signal Decision to Verify: ${decision}
- Algorithm Confidence Score: ${confidence} / 100 (Quantitative Check: ${quantAudit.decision} @ ${quantAudit.confidence}/100)
- Setup Level: ${signal.setupLevel || quantAudit.setupLevel}
- RSI(${spec.rsiPeriod}): ${rsiVal}
- Key Quantitative Levels: ${JSON.stringify(quantAudit.keyLevels)}
- Strategy Filter Flags: ${JSON.stringify(strategyFlags)}
- Recent Candlestick History: ${JSON.stringify(recentCandles.slice(-8))}

Your task:
1. Verify if this ${decision} setup obeys the ${validTf.toUpperCase()} strategy rules (${spec.timingRule}).
2. Check for false breakout traps, Bollinger squeezes, spike exhaustion, or conflicting indicators.
3. Compute an independent Gemini AI Accuracy Confidence (0-100%).
4. Provide a clear verdict ("VERIFIED_SAFE", "CAUTION_HIGH_RISK", or "REJECTED_LOW_CONFLUENCE").
5. Provide specific execution timing guidance for ${spec.expiryLabel}.

Return a valid JSON object strictly matching this schema without markdown formatting:
{
  "verified": boolean,
  "verdict": "VERIFIED_SAFE" | "CAUTION_HIGH_RISK" | "REJECTED_LOW_CONFLUENCE",
  "accuracyConfidence": number (between 40 and 99),
  "setupAssessment": "Precise 2-3 sentence strategic verdict on whether to execute this ${validTf.toUpperCase()} trade.",
  "strategyConfluenceAudit": {
    "bollingerStatus": "string assessing outer band touch/pierce",
    "rsiStatus": "string assessing RSI(${spec.rsiPeriod}) oversold/overbought and turning curve",
    "emaAlignmentStatus": "string assessing EMA ${spec.emaFastPeriod}/${spec.emaMidPeriod}/${spec.emaSlowPeriod} momentum and crossover",
    "srLevelStatus": "string assessing Support/Resistance or dynamic EMA bounce",
    "candlePatternStatus": "string assessing rejection wick/pinbar or engulfing strength",
    "volumeStatus": "string assessing volume confirmation",
    "volatilityStatus": "string assessing band width and lack of squeeze"
  },
  "recommendation": "EXECUTE_CALL" | "EXECUTE_PUT" | "WAIT_NEXT_CANDLE" | "AVOID_TRADE",
  "timingGuidance": "Clear entry recommendation for ${spec.expiryLabel}",
  "keyRisks": ["1-3 concise risk notes or clean trade validation factors"],
  "timestamp": "${new Date().toLocaleTimeString()}"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: verifyPrompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      return res.json(parsed);
    }
  } catch (err) {
    console.log("Gemini verification endpoint using quantitative auditor fallback:", err);
  }

  // Real Quantitative Audit Fallback (no blind VERIFIED_SAFE)
  const isNoSignal = decision === "NO_SIGNAL";
  const directionMatchesQuant = !isNoSignal && (quantAudit.decision === "NO_SIGNAL" ? false : quantAudit.decision === decision);
  const blendedConf = Math.round((confidence + quantAudit.confidence) / 2);
  const isCall = decision === "CALL";

  let verdict: "VERIFIED_SAFE" | "CAUTION_HIGH_RISK" | "REJECTED_LOW_CONFLUENCE" = "REJECTED_LOW_CONFLUENCE";
  let recommendation: "EXECUTE_CALL" | "EXECUTE_PUT" | "WAIT_NEXT_CANDLE" | "AVOID_TRADE" = "WAIT_NEXT_CANDLE";

  if (!isNoSignal && directionMatchesQuant && blendedConf >= 85) {
    verdict = "VERIFIED_SAFE";
    recommendation = isCall ? "EXECUTE_CALL" : "EXECUTE_PUT";
  } else if (!isNoSignal && blendedConf >= 75 && quantAudit.confidence >= 70) {
    verdict = "CAUTION_HIGH_RISK";
    recommendation = directionMatchesQuant ? (isCall ? "EXECUTE_CALL" : "EXECUTE_PUT") : "WAIT_NEXT_CANDLE";
  } else {
    verdict = "REJECTED_LOW_CONFLUENCE";
    recommendation = quantAudit.confidence < 68 ? "AVOID_TRADE" : "WAIT_NEXT_CANDLE";
  }

  const verified = verdict === "VERIFIED_SAFE";
  const accuracyConfidence = Math.min(98, Math.max(42, blendedConf));

  return res.json({
    verified,
    verdict,
    accuracyConfidence,
    setupAssessment: verified
      ? `Quantitative Audit confirms ${validTf.toUpperCase()} ${decision} setup on ${pair} (${accuracyConfidence}/100). EMA ${spec.emaFastPeriod}/${spec.emaMidPeriod}/${spec.emaSlowPeriod}, Bollinger Bands, and RSI(${spec.rsiPeriod}) = ${rsiVal} are aligned without squeeze or spike exhaustion.`
      : verdict === "CAUTION_HIGH_RISK"
      ? `Mixed confluence detected on ${pair} (${validTf.toUpperCase()}): quantitative check scored ${quantAudit.confidence}/100 (${quantAudit.decision}). Wait for stronger candle confirmation before entry.`
      : `Setup rejected on ${pair} (${validTf.toUpperCase()}): ${quantAudit.reason}`,
    strategyConfluenceAudit: {
      bollingerStatus: `${quantAudit.scoreBreakdown.bollingerExtreme}/20 — BB(${spec.bbPeriod},${spec.bbStdDev}) [${quantAudit.keyLevels.bollingerLower} .. ${quantAudit.keyLevels.bollingerUpper}]`,
      rsiStatus: `${quantAudit.scoreBreakdown.rsiReversal}/15 — RSI(${spec.rsiPeriod}) = ${rsiVal}`,
      emaAlignmentStatus: `${quantAudit.scoreBreakdown.emaAlignment}/20 — EMA ${spec.emaFastPeriod}/${spec.emaMidPeriod}/${spec.emaSlowPeriod} (${quantAudit.trendDirection})`,
      srLevelStatus: `${quantAudit.scoreBreakdown.supportResistance}/15 — Swing S/R & 10-candle structure check`,
      candlePatternStatus: `${quantAudit.scoreBreakdown.candleConfirmation}/15 — Rejection wick & body close filter`,
      volumeStatus: `${quantAudit.scoreBreakdown.volumeFilter}/10 — Volume 10 participation check`,
      volatilityStatus: `${quantAudit.scoreBreakdown.volatilityFilter}/5 — Squeeze & ATR spike exhaustion guard`,
    },
    recommendation,
    timingGuidance: spec.timingRule,
    keyRisks: [
      spec.timingRule,
      `Quantitative Confluence Check: ${quantAudit.decision} (${quantAudit.confidence}/100).`,
    ],
    timestamp: new Date().toLocaleTimeString(),
  });
});

// Hardened Multi-Timeframe Quantitative Strategy Engine (30s Turbo / 1m Precision / 5m Macro)
function generateRuleBasedSignal(
  pair: string,
  price: number,
  candles: any[],
  minConfidence: number,
  timeframe: string = "1m"
) {
  const spec = getTimeframeStrategySpec(timeframe);
  const isJpy = pair.includes("JPY");
  const isBtc = pair.includes("BTC") || pair.includes("ETH");
  const priceDecimalPlaces = isBtc ? 1 : isJpy ? 3 : 5;
  const spreadOffset = isBtc ? 8.0 : isJpy ? 0.025 : 0.00014;

  const hasCandles = Array.isArray(candles) && candles.length >= 6;
  const workingCandles = hasCandles
    ? candles.slice(-30).map((c: any) => {
        const closeVal = Number(c.close ?? price);
        const openVal = Number(c.open ?? closeVal);
        const highVal = Number(c.high ?? Math.max(openVal, closeVal));
        const lowVal = Number(c.low ?? Math.min(openVal, closeVal));
        return {
          open: openVal,
          close: closeVal,
          high: Math.max(highVal, openVal, closeVal),
          low: Math.min(lowVal, openVal, closeVal),
          volume: Number(c.volume ?? 55),
        };
      })
    : Array.from({ length: 12 }).map(() => ({
        open: price,
        close: price,
        high: price + spreadOffset * 0.05,
        low: price - spreadOffset * 0.05,
        volume: 50,
      }));

  const closes = workingCandles.map((c) => c.close);
  const lastCandle = workingCandles[workingCandles.length - 1];
  const prevCandle = workingCandles[Math.max(0, workingCandles.length - 2)];
  const prev2Candle = workingCandles[Math.max(0, workingCandles.length - 3)];
  const lookback10 = workingCandles.slice(-10);

  // 1. Core Technical Indicators tailored to timeframe (30s / 1m / 5m)
  const emaFast = calcEMA(closes, spec.emaFastPeriod);
  const emaMid = calcEMA(closes, spec.emaMidPeriod);
  const emaSlow = calcEMA(closes, spec.emaSlowPeriod);
  const prevCloses = closes.length > 3 ? closes.slice(0, -1) : closes;
  const prevEmaFast = calcEMA(prevCloses, spec.emaFastPeriod);
  const emaSlopePositive = emaFast >= prevEmaFast;

  const rsiVal = calcRSI(closes, spec.rsiPeriod);
  const prevRsiVal = closes.length > 4 ? calcRSI(prevCloses, spec.rsiPeriod) : rsiVal;
  const rsiCurlingUp = rsiVal > prevRsiVal;
  const rsiCurlingDown = rsiVal < prevRsiVal;

  const bb = calcBollinger(closes, spec.bbPeriod, spec.bbStdDev);
  const atr = calcATR(workingCandles, 10, spreadOffset * 0.15);
  const macd = calcMACD(closes, spec.id === "30s" ? 5 : 8, spec.id === "30s" ? 13 : 17, 5);
  const stoch = calcStochasticK(workingCandles, 7);

  // 2. Candle Anatomy & Volatility Guards (closed confirmation + live candle rejection)
  const lastRange = Math.max(1e-8, lastCandle.high - lastCandle.low);
  const lastBody = Math.abs(lastCandle.close - lastCandle.open);
  const lowerWick = Math.min(lastCandle.open, lastCandle.close) - lastCandle.low;
  const upperWick = lastCandle.high - Math.max(lastCandle.open, lastCandle.close);
  const lowerWickRatio = lowerWick / lastRange;
  const upperWickRatio = upperWick / lastRange;
  const bodyRatio = lastBody / lastRange;

  const prevRange = Math.max(1e-8, prevCandle.high - prevCandle.low);
  const prevBull = prevCandle.close > prevCandle.open;
  const prevBear = prevCandle.close < prevCandle.open;

  const bullCount10 = lookback10.filter((c) => c.close > c.open).length;
  const bearCount10 = lookback10.filter((c) => c.close < c.open).length;
  const netSlope10 = lookback10[lookback10.length - 1].close - lookback10[0].open;

  const priorSwingWindow = workingCandles.slice(-14, -1);
  const swingHigh = priorSwingWindow.length > 0 ? Math.max(...priorSwingWindow.map((c) => c.high)) : lastCandle.high;
  const swingLow = priorSwingWindow.length > 0 ? Math.min(...priorSwingWindow.map((c) => c.low)) : lastCandle.low;

  const avgVol = lookback10.reduce((s, c) => s + c.volume, 0) / Math.max(1, lookback10.length);
  const volRatio = avgVol > 0 ? lastCandle.volume / avgVol : 1;

  // Safety Guards: Flat Squeeze, Abnormal Spike Exhaustion, Missing Candles
  const minBandwidthThreshold = spec.id === "30s" ? 0.008 : spec.id === "5m" ? 0.018 : 0.012;
  const isFlatSqueeze =
    !hasCandles ||
    (bb.bandwidthPct > 0 && bb.bandwidthPct < minBandwidthThreshold && atr < spreadOffset * 0.2);
  const isSpikeExhaustion =
    hasCandles && (lastRange > atr * 2.45 || prevRange > atr * 2.8);

  let trendRegime: "STRONG_UPTREND" | "STRONG_DOWNTREND" | "RANGING" = "RANGING";
  if (
    (emaFast > emaMid && emaMid > emaSlow && emaSlopePositive) ||
    (bullCount10 >= 6 && netSlope10 > atr * 0.9)
  ) {
    trendRegime = "STRONG_UPTREND";
  } else if (
    (emaFast < emaMid && emaMid < emaSlow && !emaSlopePositive) ||
    (bearCount10 >= 6 && netSlope10 < -atr * 0.9)
  ) {
    trendRegime = "STRONG_DOWNTREND";
  }

  // 3. Evaluate BOTH Directions Independently (Zero Inflation Baseline: earns points from 0)
  const evaluateDirection = (dir: "CALL" | "PUT") => {
    const call = dir === "CALL";

    // ① Bollinger Bands Positioning / Extreme / Pullback (Max 20)
    let bollingerScore = 6;
    if (call) {
      if (bb.percentB <= 0.18 || (lastCandle.low <= bb.lower && lastCandle.close >= bb.lower)) {
        bollingerScore = 20; // Lower outer band bounce
      } else if (trendRegime === "STRONG_UPTREND" && bb.percentB >= 0.25 && bb.percentB <= 0.78) {
        bollingerScore = 18; // Trend pullback / riding upper band
      } else if (trendRegime === "STRONG_UPTREND" && bb.percentB <= 0.94) {
        bollingerScore = 14; // Healthy uptrend continuation
      } else if (bb.percentB <= 0.42 || lowerWickRatio >= 0.30) {
        bollingerScore = 15;
      } else if (bb.percentB > 0.94) {
        bollingerScore = 6; // Extreme upper extension
      } else {
        bollingerScore = 9;
      }
    } else {
      if (bb.percentB >= 0.82 || (lastCandle.high >= bb.upper && lastCandle.close <= bb.upper)) {
        bollingerScore = 20; // Upper outer band rejection
      } else if (trendRegime === "STRONG_DOWNTREND" && bb.percentB >= 0.22 && bb.percentB <= 0.75) {
        bollingerScore = 18; // Trend pullback / riding lower band
      } else if (trendRegime === "STRONG_DOWNTREND" && bb.percentB >= 0.06) {
        bollingerScore = 14; // Healthy downtrend continuation
      } else if (bb.percentB >= 0.58 || upperWickRatio >= 0.30) {
        bollingerScore = 15;
      } else if (bb.percentB < 0.06) {
        bollingerScore = 6; // Extreme lower extension
      } else {
        bollingerScore = 9;
      }
    }

    // ② RSI & Stochastic Curl Confirmation (Max 15)
    let rsiScore = 4;
    if (call) {
      if (rsiVal <= spec.rsiOversold && (rsiCurlingUp || stoch.k > stoch.prevK)) {
        rsiScore = 15;
      } else if (rsiVal <= spec.rsiOversold + 8 && rsiVal < 52) {
        rsiScore = 13;
      } else if (trendRegime === "STRONG_UPTREND" && rsiVal >= 45 && rsiVal <= 76) {
        rsiScore = rsiCurlingUp ? 14 : 12;
      } else if (rsiVal > 82) {
        rsiScore = 4; // Extreme overbought exhaustion
      } else if (rsiCurlingUp && rsiVal < 68) {
        rsiScore = 11;
      }
    } else {
      if (rsiVal >= spec.rsiOverbought && (rsiCurlingDown || stoch.k < stoch.prevK)) {
        rsiScore = 15;
      } else if (rsiVal >= spec.rsiOverbought - 8 && rsiVal > 48) {
        rsiScore = 13;
      } else if (trendRegime === "STRONG_DOWNTREND" && rsiVal >= 24 && rsiVal <= 55) {
        rsiScore = rsiCurlingDown ? 14 : 12;
      } else if (rsiVal < 18) {
        rsiScore = 4; // Extreme oversold exhaustion
      } else if (rsiCurlingDown && rsiVal > 32) {
        rsiScore = 11;
      }
    }

    // ③ EMA Stack + Slope + MACD Histogram Alignment (Max 20)
    let emaScore = 4;
    const macdAlignedBull = macd.hist > 0 && macd.hist >= macd.prevHist;
    const macdAlignedBear = macd.hist < 0 && macd.hist <= macd.prevHist;
    if (call) {
      if (emaFast > emaMid && emaMid > emaSlow && emaSlopePositive) {
        emaScore = macdAlignedBull ? 20 : 17;
      } else if (emaFast > emaMid && emaSlopePositive) {
        emaScore = macdAlignedBull ? 16 : 13;
      } else if (emaFast > emaMid || macdAlignedBull) {
        emaScore = 10;
      } else {
        emaScore = 4;
      }
    } else {
      if (emaFast < emaMid && emaMid < emaSlow && !emaSlopePositive) {
        emaScore = macdAlignedBear ? 20 : 17;
      } else if (emaFast < emaMid && !emaSlopePositive) {
        emaScore = macdAlignedBear ? 16 : 13;
      } else if (emaFast < emaMid || macdAlignedBear) {
        emaScore = 10;
      } else {
        emaScore = 4;
      }
    }

    // ④ Support/Resistance Swing Proximity + 10-Candle Structural Flow (Max 15)
    let srScore = 4;
    const nearSwingSupport = Math.abs(lastCandle.low - swingLow) <= atr * 0.65 || lastCandle.low <= emaSlow;
    const nearSwingResistance = Math.abs(lastCandle.high - swingHigh) <= atr * 0.65 || lastCandle.high >= emaSlow;
    if (call) {
      if ((nearSwingSupport && bullCount10 >= 5) || (trendRegime === "STRONG_UPTREND" && bullCount10 >= 6)) {
        srScore = 15;
      } else if (nearSwingSupport || bullCount10 >= 6) {
        srScore = 12;
      } else if (bullCount10 >= 5) {
        srScore = 9;
      }
    } else {
      if ((nearSwingResistance && bearCount10 >= 5) || (trendRegime === "STRONG_DOWNTREND" && bearCount10 >= 6)) {
        srScore = 15;
      } else if (nearSwingResistance || bearCount10 >= 6) {
        srScore = 12;
      } else if (bearCount10 >= 5) {
        srScore = 9;
      }
    }
    if (isSpikeExhaustion) srScore = Math.max(2, srScore - 7);

    // ⑤ Closed + Forming Candlestick Confirmation (Pinbar / Engulfing / Strong Body) (Max 15)
    let candleScore = 3;
    const bullEngulf = lastCandle.close > prevCandle.high && lastCandle.close > lastCandle.open;
    const bearEngulf = lastCandle.close < prevCandle.low && lastCandle.close < lastCandle.open;
    const bullPin = lowerWickRatio >= 0.34 && lastCandle.close >= lastCandle.open;
    const bearPin = upperWickRatio >= 0.34 && lastCandle.close <= lastCandle.open;
    const prevBullReversal = prevBull && prev2Candle.close < prev2Candle.open && lastCandle.close >= prevCandle.close;
    const prevBearReversal = prevBear && prev2Candle.close > prev2Candle.open && lastCandle.close <= prevCandle.close;

    if (call) {
      if (bullEngulf || (bullPin && bodyRatio >= 0.25)) candleScore = 15;
      else if (lastCandle.close > lastCandle.open && (bodyRatio >= 0.45 || prevBullReversal)) candleScore = 13;
      else if (lastCandle.close > lastCandle.open || lowerWickRatio >= 0.28) candleScore = 9;
    } else {
      if (bearEngulf || (bearPin && bodyRatio >= 0.25)) candleScore = 15;
      else if (lastCandle.close < lastCandle.open && (bodyRatio >= 0.45 || prevBearReversal)) candleScore = 13;
      else if (lastCandle.close < lastCandle.open || upperWickRatio >= 0.28) candleScore = 9;
    }

    // ⑥ Volume 10 Filter (Max 10)
    const volumeScore = volRatio >= 1.1 ? 10 : volRatio >= 0.9 ? 8 : volRatio >= 0.7 ? 6 : 4;

    // ⑦ Volatility & Exhaustion Filter (Max 5)
    const volatilityScore = isFlatSqueeze ? 0 : isSpikeExhaustion ? 1 : 5;
    const trendAligned =
      (call && trendRegime === "STRONG_UPTREND") ||
      (!call && trendRegime === "STRONG_DOWNTREND");
    const counterTrend =
      (call && trendRegime === "STRONG_DOWNTREND") ||
      (!call && trendRegime === "STRONG_UPTREND");
    const emaAndCandleAligned =
      (call ? (emaFast > emaMid && lastCandle.close >= lastCandle.open) : (emaFast < emaMid && lastCandle.close <= lastCandle.open));
    let confluenceBonus = 0;
    if (!isFlatSqueeze && !isSpikeExhaustion) {
      if (trendAligned) confluenceBonus += 10;
      else if (emaAndCandleAligned) confluenceBonus += 7;
      if (counterTrend) confluenceBonus -= 10;
    }

    const totalScore = Math.max(
      10,
      Math.min(
        98,
        bollingerScore + rsiScore + emaScore + srScore + candleScore + volumeScore + volatilityScore + confluenceBonus
      )
    );

    return {
      bollingerScore,
      rsiScore,
      emaScore,
      srScore,
      candleScore,
      volumeScore,
      volatilityScore,
      totalScore,
    };
  };

  const bullEval = evaluateDirection("CALL");
  const bearEval = evaluateDirection("PUT");
  const isCall = bullEval.totalScore >= bearEval.totalScore;
  const chosen = isCall ? bullEval : bearEval;
  const scoreSpread = Math.abs(bullEval.totalScore - bearEval.totalScore);

  // Penalize ambiguous / choppy setups where both CALL & PUT score similarly
  let effectiveScore = chosen.totalScore;
  if (isFlatSqueeze) {
    effectiveScore = Math.min(effectiveScore, 52);
  } else if (isSpikeExhaustion) {
    effectiveScore = Math.min(effectiveScore, 64);
  } else if (scoreSpread < 8) {
    effectiveScore = Math.min(effectiveScore, 69);
  }

  const confidence = Math.min(97, Math.max(15, effectiveScore));

  let setupLevel: "STRONG SETUP" | "VALID SETUP" | "NO TRADE" = "STRONG SETUP";
  if (confidence < 75 || isFlatSqueeze || isSpikeExhaustion || scoreSpread < 8) setupLevel = "NO TRADE";
  else if (confidence < 85) setupLevel = "VALID SETUP";

  const requiredThreshold = Math.min(96, Math.max(70, Number(minConfidence) || 80));
  const decision =
    !isFlatSqueeze &&
    !isSpikeExhaustion &&
    scoreSpread >= 8 &&
    confidence >= requiredThreshold
      ? isCall
        ? "CALL"
        : "PUT"
      : "NO_SIGNAL";

  const trendDesc =
    trendRegime === "STRONG_DOWNTREND"
      ? `Bearish Structure (${bearCount10}/10 Red, EMA ${spec.emaFastPeriod}<${spec.emaMidPeriod}<${spec.emaSlowPeriod})`
      : trendRegime === "STRONG_UPTREND"
      ? `Bullish Structure (${bullCount10}/10 Green, EMA ${spec.emaFastPeriod}>${spec.emaMidPeriod}>${spec.emaSlowPeriod})`
      : `Balanced S/R Range (${bullCount10}G/${bearCount10}R)`;

  const bullishConfluences = [
    `① ${spec.id.toUpperCase()} Trend & Structure: ${trendDesc}`,
    `② Bollinger (${spec.bbPeriod},${spec.bbStdDev}) [${chosen.bollingerScore}/20]: Lower ${bb.lower.toFixed(priceDecimalPlaces)} (%B ${Math.round(bb.percentB * 100)}%)`,
    `③ RSI(${spec.rsiPeriod}) [${chosen.rsiScore}/15]: RSI=${rsiVal} (${rsiCurlingUp ? "curling up" : "neutral"}), Stoch %K=${stoch.k}`,
    `④ EMA ${spec.emaFastPeriod}/${spec.emaMidPeriod}/${spec.emaSlowPeriod} + MACD [${chosen.emaScore}/20]: ${macd.hist >= 0 ? "Bullish" : "Mixed"} momentum`,
    `⑤ Candle & S/R [${chosen.candleScore + chosen.srScore}/30]: Rejection wick ${Math.round(lowerWickRatio * 100)}%, body ${Math.round(bodyRatio * 100)}%`,
    `⑥ Volume & Volatility [${chosen.volumeScore + chosen.volatilityScore}/15]: Vol ${volRatio.toFixed(2)}x SMA10`,
  ];

  const bearishConfluences = [
    `① ${spec.id.toUpperCase()} Trend & Structure: ${trendDesc}`,
    `② Bollinger (${spec.bbPeriod},${spec.bbStdDev}) [${chosen.bollingerScore}/20]: Upper ${bb.upper.toFixed(priceDecimalPlaces)} (%B ${Math.round(bb.percentB * 100)}%)`,
    `③ RSI(${spec.rsiPeriod}) [${chosen.rsiScore}/15]: RSI=${rsiVal} (${rsiCurlingDown ? "turning down" : "neutral"}), Stoch %K=${stoch.k}`,
    `④ EMA ${spec.emaFastPeriod}/${spec.emaMidPeriod}/${spec.emaSlowPeriod} + MACD [${chosen.emaScore}/20]: ${macd.hist <= 0 ? "Bearish" : "Mixed"} momentum`,
    `⑤ Candle & S/R [${chosen.candleScore + chosen.srScore}/30]: Upper wick ${Math.round(upperWickRatio * 100)}%, body ${Math.round(bodyRatio * 100)}%`,
    `⑥ Volume & Volatility [${chosen.volumeScore + chosen.volatilityScore}/15]: Vol ${volRatio.toFixed(2)}x SMA10`,
  ];

  const blockReason = isFlatSqueeze
    ? "Low-volatility squeeze detected"
    : isSpikeExhaustion
    ? "Abnormal vertical spike (>2.4x ATR) blocked"
    : scoreSpread < 10
    ? `Conflicting directional pressure (Bull ${bullEval.totalScore} vs Bear ${bearEval.totalScore})`
    : `Score ${confidence}/100 < ${requiredThreshold}% required`;

  const tradeReason = isCall
    ? `[${spec.id.toUpperCase()} ${spec.id === "30s" ? "Turbo Scalp" : spec.id === "5m" ? "Macro Structure" : "Precision Pullback"}] (${pair}): ${trendDesc} + RSI(${spec.rsiPeriod})=${rsiVal} + MACD bullish confluence (${confidence}/100).`
    : `[${spec.id.toUpperCase()} ${spec.id === "30s" ? "Turbo Scalp" : spec.id === "5m" ? "Macro Structure" : "Precision Pullback"}] (${pair}): ${trendDesc} + RSI(${spec.rsiPeriod})=${rsiVal} + MACD bearish confluence (${confidence}/100).`;

  return {
    decision,
    confidence,
    setupLevel: decision === "NO_SIGNAL" ? "NO TRADE" : setupLevel,
    reason:
      decision === "NO_SIGNAL"
        ? `${spec.id.toUpperCase()} Filter: ${blockReason}. Waiting for clean ${spec.id.toUpperCase()} setup.`
        : tradeReason,
    confluences: isCall ? bullishConfluences : bearishConfluences,
    scoreBreakdown: {
      bollingerExtreme: chosen.bollingerScore,
      rsiReversal: chosen.rsiScore,
      emaAlignment: chosen.emaScore,
      supportResistance: chosen.srScore,
      candleConfirmation: chosen.candleScore,
      volumeFilter: chosen.volumeScore,
      volatilityFilter: chosen.volatilityScore,
      totalScore: confidence,
    },
    riskLevel: confidence >= 90 ? "LOW" : confidence >= 78 ? "MEDIUM" : "HIGH",
    suggestedExpiry: timeframe,
    trendDirection: trendRegime === "STRONG_DOWNTREND" ? "BEARISH" : trendRegime === "STRONG_UPTREND" ? "BULLISH" : "NEUTRAL",
    keyLevels: {
      ema5: +emaFast.toFixed(priceDecimalPlaces),
      ema10: +emaMid.toFixed(priceDecimalPlaces),
      ema21: +emaSlow.toFixed(priceDecimalPlaces),
      bollingerUpper: +bb.upper.toFixed(priceDecimalPlaces),
      bollingerLower: +bb.lower.toFixed(priceDecimalPlaces),
      bollingerMiddle: +bb.middle.toFixed(priceDecimalPlaces),
      rsi7: rsiVal,
    },
  };
}

// Start Server & Vite Integration
async function main() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Pocket Option AI Server running on http://localhost:${PORT}`);
    // Auto-issue license keys to all existing active users on boot
    ensureLicensesForAllActiveUsers(true).catch(() => {});
  });
}

if (!process.env.VERCEL) {
  main().catch(console.error);
}

export default app;
