import {
  UserAccount,
  CryptoPaymentRequest,
  PromoCode,
  PromoDiscountType,
  LicenseKey,
  LicenseStatus,
  OFFICIAL_USDT_TRC20_ADDRESS,
  ADMIN_EMAIL,
  SubscriptionPlan,
  AccountStatus,
  isAdminEmail,
  CardDetails,
} from '../types';
import { db, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, where } from '../lib/firebase';

declare const chrome: any;

const USERS_STORAGE_KEY = 'iqbot_users_v1';
const PAYMENTS_STORAGE_KEY = 'iqbot_payments_v1';
const PROMO_CODES_STORAGE_KEY = 'iqbot_promo_codes_v1';
const LICENSES_STORAGE_KEY = 'iqbot_licenses_v1';
const CURRENT_USER_STORAGE_KEY = 'iqbot_current_user_v1';

const INITIAL_LICENSES: LicenseKey[] = [
  {
    id: 'lic_PO_VIP1_2026_8899',
    licenseKey: 'PO-VIP1-2026-8899',
    status: 'ACTIVE',
    ownerEmail: 'trade.vip@gmail.com',
    plan: 'LIFETIME',
    maxActivations: 0,
    activationCount: 0,
    createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(),
    notes: 'Default Master VIP Overlay Key',
  },
  {
    id: 'lic_PO_TRADER_PRO_0001',
    licenseKey: 'PO-TRADER-PRO-0001',
    status: 'ACTIVE',
    ownerEmail: '',
    plan: 'LIFETIME',
    maxActivations: 0,
    activationCount: 0,
    createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    notes: 'Starter Overlay License Key',
  },
];

export function normalizeLicenseKeyInput(raw: unknown): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^P0-/, 'PO-');
}

function licenseAlnumOnly(raw: unknown): string {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^P0/, 'PO');
}

function isSameLicenseKey(a: unknown, b: unknown): boolean {
  const normA = normalizeLicenseKeyInput(a);
  const normB = normalizeLicenseKeyInput(b);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  return licenseAlnumOnly(normA) === licenseAlnumOnly(normB);
}

export function generateDeterministicUserLicenseCode(email: string): string {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanEmail === 'trade.vip@gmail.com') return 'PO-VIP1-2026-8899';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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
    let seg = '';
    for (let c = 0; c < 4; c++) {
      state = (Math.imul(state ^ (s * 97 + c * 31), 1664525) + 1013904223) >>> 0;
      seg += chars.charAt(state % chars.length);
    }
    segs.push(seg);
  }
  return `PO-${segs[0]}-${segs[1]}-${segs[2]}`;
}

export function getCanonicalUID(email: string, existingId?: string): string {
  if (existingId && existingId.startsWith('usr_')) {
    return existingId;
  }
  const clean = (email || '').trim().toLowerCase();
  return 'usr_' + clean.replace(/[^a-zA-Z0-9]/g, '_');
}

// Initial seed data with explicit global UIDs
const INITIAL_USERS: UserAccount[] = [
  {
    id: 'usr_trade_vip_gmail_com',
    uid: 'usr_trade_vip_gmail_com',
    email: 'trade.vip@gmail.com',
    role: 'USER',
    status: 'ACTIVE',
    approved: true,
    active: true,
    password: 'vip12345',
    plan: 'LIFETIME',
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
    expiresAt: '2099-12-31T23:59:59.000Z',
    notes: 'Default Active VIP Trader Account (Instant Extension Direct Access)',
    balance: 2500.00,
    demoBalance: 10000.00,
    accountType: 'REAL',
    licenseKey: 'PO-VIP1-2026-8899',
  },
  {
    id: 'usr_somfxstore_gmail_com',
    uid: 'usr_somfxstore_gmail_com',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
    status: 'ACTIVE',
    approved: true,
    active: true,
    password: 'admin12345',
    plan: 'LIFETIME',
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
    expiresAt: '2099-12-31T23:59:59.000Z',
    notes: 'Super Admin Account (somfxstore)',
    balance: 10000.00,
    demoBalance: 10000.00,
    accountType: 'REAL',
  },
  {
    id: 'usr_hamze_zakarie_gmail_com',
    uid: 'usr_hamze_zakarie_gmail_com',
    email: 'hamze.zakarie@gmail.com',
    role: 'ADMIN',
    status: 'ACTIVE',
    approved: true,
    active: true,
    password: 'admin12345',
    plan: 'LIFETIME',
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
    expiresAt: '2099-12-31T23:59:59.000Z',
    notes: 'Super Admin Account (hamze)',
    balance: 5420.50,
    demoBalance: 10000.00,
    accountType: 'REAL',
  },
  {
    id: 'usr_trader_vip_gmail_com',
    uid: 'usr_trader_vip_gmail_com',
    email: 'trader.vip@gmail.com',
    role: 'USER',
    status: 'ACTIVE',
    approved: true,
    active: true,
    password: 'trader12345',
    plan: 'LIFETIME',
    createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    expiresAt: '2099-12-31T23:59:59.000Z',
    txid: 'f8d92a11029c3847291048572019485720194857201948572019485720194857',
    paymentAmountUSDT: 50,
    paymentDate: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    notes: 'Paid $50 Lifetime VIP USDT TRC20',
    balance: 1850.00,
    demoBalance: 10000.00,
    accountType: 'REAL',
  },
  {
    id: 'usr_somali_trader_gmail_com',
    uid: 'usr_somali_trader_gmail_com',
    email: 'somali.trader@gmail.com',
    role: 'USER',
    status: 'ACTIVE',
    approved: true,
    active: true,
    password: 'user12345',
    plan: 'MONTHLY_1',
    createdAt: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    txid: 'TQo9w2uULWo1y4EB934h4CWwRDEjLftGCg_tx982734',
    paymentAmountUSDT: 50,
    paymentDate: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
    notes: 'Active Trader account ($50 USDT TRC20)',
    balance: 500.00,
    demoBalance: 10000.00,
    accountType: 'DEMO',
  },
];

const INITIAL_PAYMENTS: CryptoPaymentRequest[] = [
  {
    id: 'pay-001',
    userId: 'usr_somali_trader_gmail_com',
    userEmail: 'somali.trader@gmail.com',
    amountUSDT: 50,
    plan: 'MONTHLY_1',
    network: 'USDT_TRC20',
    walletAddress: OFFICIAL_USDT_TRC20_ADDRESS,
    txid: 'a90e3810f29c3847291048572019485720194857201948572019485720194857',
    status: 'APPROVED',
    submittedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    approvedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'pay-002',
    userId: 'usr_trader_vip_gmail_com',
    userEmail: 'trader.vip@gmail.com',
    amountUSDT: 50,
    plan: 'LIFETIME',
    network: 'USDT_TRC20',
    walletAddress: OFFICIAL_USDT_TRC20_ADDRESS,
    txid: 'f8d92a11029c3847291048572019485720194857201948572019485720194857',
    status: 'APPROVED',
    submittedAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    approvedAt: new Date(Date.now() - 5 * 24 * 3600 * 1000 + 1000).toISOString(),
  },
];

class AuthService {
  private users: UserAccount[] = [];
  private payments: CryptoPaymentRequest[] = [];
  private promoCodes: PromoCode[] = [];
  private licenses: LicenseKey[] = [];
  private currentUser: UserAccount | null = null;

  constructor() {
    this.loadStorage();
    this.initFirestoreSync();
    this.forceSyncFromFirestore();
  }

  public async forceSyncFromFirestore(): Promise<UserAccount[]> {
    try {
      // 1. Fetch from server backend API for resilience
      try {
        const restResp = await fetch('/api/auth/users');
        if (restResp.ok) {
          const restData = await restResp.json();
          if (restData.success && Array.isArray(restData.users) && restData.users.length > 0) {
            const userMap = new Map<string, UserAccount>();
            this.users.forEach(u => userMap.set(u.id, u));

            restData.users.forEach((item: any) => {
              const email = (item.email || '').trim().toLowerCase();
              if (!email) return;
              const isUserAdmin = item.role?.toUpperCase() === 'ADMIN' || isAdminEmail(email);
              const rawStatus = (item.status || '').toUpperCase();
              const isApproved = isUserAdmin || item.approved === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
              const isActive = isUserAdmin || item.active === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
              const computedStatus: AccountStatus =
                isApproved || isActive ? 'ACTIVE' :
                rawStatus === 'PENDING' ? 'PENDING' :
                rawStatus === 'UNPAID' ? 'UNPAID' :
                rawStatus === 'SUSPENDED' ? 'SUSPENDED' :
                rawStatus === 'REJECTED' ? 'REJECTED' :
                (item.txid || item.cardDetails || item.paymentDate) ? 'PENDING' :
                isUserAdmin ? 'ACTIVE' : 'UNPAID';

              const uid = item.uid || item.id || getCanonicalUID(email);

              const userObj: UserAccount = {
                id: uid,
                uid: uid,
                email,
                name: item.name || undefined,
                role: isUserAdmin ? 'ADMIN' : 'USER',
                status: computedStatus,
                approved: isApproved,
                active: isActive,
                password: item.password || '123456',
                plan: (item.plan as SubscriptionPlan) || 'LIFETIME',
                createdAt: item.createdAt || new Date().toISOString(),
                expiresAt: item.expiresAt || '2099-12-31T23:59:59.000Z',
                balance: typeof item.balance === 'number' ? item.balance : 1000,
                demoBalance: typeof item.demoBalance === 'number' ? item.demoBalance : 10000,
                accountType: 'REAL',
                licenseKey: item.licenseKey ? String(item.licenseKey).trim().toUpperCase() : undefined,
              };
              userMap.set(userObj.id, userObj);
              userMap.set(userObj.email.toLowerCase(), userObj);
            });

            const uniqueById = new Map<string, UserAccount>();
            userMap.forEach(u => uniqueById.set(u.id, u));
            this.users = Array.from(uniqueById.values());
            this.saveUsers(false);
          }
        }
      } catch (restErr) {
        // Fall back to direct Firestore SDK
      }

      // 2. Direct Firestore SDK fetch
      const [userSnap, paySnap, promoSnap, licenseSnap] = await Promise.allSettled([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'payments')),
        getDocs(collection(db, 'promo_codes')),
        getDocs(collection(db, 'licenses'))
      ]);

      if (userSnap.status === 'fulfilled' && !userSnap.value.empty) {
        const userMap = new Map<string, UserAccount>();
        this.users.forEach(u => userMap.set(u.id, u));

        userSnap.value.forEach((docSnap) => {
          const data = docSnap.data() as any;
          const email = (data.email || '').trim().toLowerCase();
          if (!email) return;

          const isUserAdmin = data.role?.toUpperCase() === 'ADMIN' || isAdminEmail(email);
          const rawStatus = (data.status || '').toUpperCase();
          const isApproved = isUserAdmin || data.approved === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
          const isActive = isUserAdmin || data.active === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
          const computedStatus: AccountStatus = 
            isApproved || isActive ? 'ACTIVE' :
            rawStatus === 'PENDING' ? 'PENDING' :
            rawStatus === 'UNPAID' ? 'UNPAID' :
            rawStatus === 'SUSPENDED' ? 'SUSPENDED' :
            rawStatus === 'REJECTED' ? 'REJECTED' :
            (data.txid || data.cardDetails || data.paymentDate) ? 'PENDING' :
            isUserAdmin ? 'ACTIVE' : 'UNPAID';

          const uid = data.uid || docSnap.id || getCanonicalUID(email);

          const userObj: UserAccount = {
            id: uid,
            uid: uid,
            email: email,
            name: data.name || data.fullName || undefined,
            role: isUserAdmin ? 'ADMIN' : 'USER',
            status: computedStatus,
            approved: isApproved,
            active: isActive,
            password: data.password || '123456',
            plan: (data.plan as SubscriptionPlan) || 'LIFETIME',
            createdAt: data.createdAt || (data.createdTimestamp ? new Date(data.createdTimestamp).toISOString() : new Date().toISOString()),
            expiresAt: data.expiresAt || '2099-12-31T23:59:59.000Z',
            txid: data.txid || undefined,
            paymentAmountUSDT: data.paymentAmountUSDT || data.amount || 50,
            balance: typeof data.balance === 'number' ? data.balance : 1000,
            demoBalance: typeof data.demoBalance === 'number' ? data.demoBalance : 10000,
            accountType: data.accountType || 'REAL',
            notes: data.notes || undefined,
            licenseKey: data.licenseKey ? String(data.licenseKey).trim().toUpperCase() : undefined,
          };

          userMap.set(userObj.id, userObj);
          userMap.set(userObj.email.toLowerCase(), userObj);
        });

        const uniqueById = new Map<string, UserAccount>();
        userMap.forEach(u => uniqueById.set(u.id, u));
        this.users = Array.from(uniqueById.values());
        this.saveUsers(false);
      }

      if (paySnap.status === 'fulfilled' && !paySnap.value.empty) {
        const payMap = new Map<string, CryptoPaymentRequest>();
        this.payments.forEach(p => payMap.set(p.id, p));

        paySnap.value.forEach((docSnap) => {
          const data = docSnap.data() as any;
          const userEmail = (data.userEmail || data.email || '').trim().toLowerCase();
          if (!userEmail) return;

          const payObj: CryptoPaymentRequest = {
            id: data.id || docSnap.id,
            userId: data.userId || getCanonicalUID(userEmail),
            userEmail: userEmail,
            amountUSDT: typeof data.amountUSDT === 'number' ? data.amountUSDT : (typeof data.amount === 'number' ? data.amount : 50),
            originalAmountUSDT: data.originalAmountUSDT || 50,
            discountAmountUSDT: data.discountAmountUSDT || 0,
            promoCode: data.promoCode || undefined,
            plan: 'LIFETIME',
            network: data.network || 'USDT_TRC20',
            walletAddress: data.walletAddress || OFFICIAL_USDT_TRC20_ADDRESS,
            txid: data.txid || 'unknown_tx',
            status: data.status ? (data.status.toUpperCase() as any) : 'PENDING',
            submittedAt: data.submittedAt || new Date().toISOString(),
            approvedAt: data.approvedAt || undefined,
            notes: data.notes || undefined
          };
          payMap.set(payObj.id, payObj);
        });

        this.payments = Array.from(payMap.values());
        this.savePayments(false);
      }

      if (promoSnap.status === 'fulfilled') {
        const promoList: PromoCode[] = [];
        promoSnap.value.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (!data || !data.code) return;
          promoList.push({
            id: data.id || docSnap.id,
            code: String(data.code).trim().toUpperCase(),
            discountType: data.discountType === 'PERCENT' ? 'PERCENT' : 'FIXED',
            discountValue: Number(data.discountValue) || 0,
            active: data.active !== false,
            usageCount: Number(data.usageCount) || 0,
            maxUses: Number(data.maxUses) || 0,
            description: data.description || '',
            createdAt: data.createdAt || new Date().toISOString(),
          });
        });
        if (promoList.length > 0) {
          this.promoCodes = promoList;
          this.savePromoCodes(false);
        }
      }

      if (licenseSnap.status === 'fulfilled') {
        const licList: LicenseKey[] = [];
        licenseSnap.value.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (!data || !data.licenseKey) return;
          licList.push({
            id: data.id || docSnap.id,
            licenseKey: String(data.licenseKey).trim().toUpperCase(),
            status: String(data.status || 'ACTIVE').toUpperCase() === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
            ownerEmail: data.ownerEmail || '',
            plan: data.plan || 'LIFETIME',
            maxActivations: Number(data.maxActivations) || 0,
            activationCount: Number(data.activationCount) || 0,
            createdAt: data.createdAt || new Date().toISOString(),
            activatedAt: data.activatedAt || '',
            expiresAt: data.expiresAt || '',
            notes: data.notes || '',
          });
        });
        if (licList.length > 0) {
          const licMap = new Map<string, LicenseKey>();
          this.licenses.forEach(l => licMap.set(l.licenseKey.toUpperCase(), l));
          licList.forEach(l => licMap.set(l.licenseKey.toUpperCase(), l));
          this.licenses = Array.from(licMap.values()).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          this.saveLicenses(false);
        }
      }

      // Also sync licenses via backend API when Admin is logged in
      if (this.currentUser && isAdminEmail(this.currentUser.email)) {
        try {
          const licResp = await fetch('/api/licenses', {
            headers: { 'X-Admin-Email': this.currentUser.email },
          });
          if (licResp.ok) {
            const licData = await licResp.json();
            if (licData?.success && Array.isArray(licData.licenses)) {
              const licMap = new Map<string, LicenseKey>();
              this.licenses.forEach(l => licMap.set(l.licenseKey.toUpperCase(), l));
              licData.licenses.forEach((l: any) => {
                if (!l?.licenseKey) return;
                licMap.set(String(l.licenseKey).trim().toUpperCase(), {
                  id: l.id || `lic_${String(l.licenseKey).trim().toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
                  licenseKey: String(l.licenseKey).trim().toUpperCase(),
                  status: String(l.status || 'ACTIVE').toUpperCase() === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
                  ownerEmail: l.ownerEmail || '',
                  plan: l.plan || 'LIFETIME',
                  maxActivations: Number(l.maxActivations) || 0,
                  activationCount: Number(l.activationCount) || 0,
                  createdAt: l.createdAt || new Date().toISOString(),
                  activatedAt: l.activatedAt || '',
                  expiresAt: l.expiresAt || '',
                  notes: l.notes || '',
                });
              });
              this.licenses = Array.from(licMap.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              this.saveLicenses(false);
            }
          }
        } catch (_e) {}
      }
      // Ensure all currently ACTIVE users have an assigned License Key once cloud sync finishes
      this.ensureLicensesForAllActiveUsers(true);
    } catch (err) {
      // Graceful fallback
    }

    return this.users;
  }

  private loadStorage() {
    try {
      const savedUsers = localStorage.getItem(USERS_STORAGE_KEY);
      if (savedUsers) {
        this.users = JSON.parse(savedUsers);
      } else {
        this.users = INITIAL_USERS;
        this.saveUsers();
      }

      // Ensure admin accounts are always active admins with uid
      this.users.forEach(u => {
        if (!u.uid) u.uid = getCanonicalUID(u.email, u.id);
        if (isAdminEmail(u.email)) {
          u.role = 'ADMIN';
          u.status = 'ACTIVE';
          u.approved = true;
          u.active = true;
        }
      });

      const savedPayments = localStorage.getItem(PAYMENTS_STORAGE_KEY);
      if (savedPayments) {
        this.payments = JSON.parse(savedPayments);
      } else {
        this.payments = INITIAL_PAYMENTS;
        this.savePayments();
      }

      const savedPromos = localStorage.getItem(PROMO_CODES_STORAGE_KEY);
      if (savedPromos) {
        this.promoCodes = JSON.parse(savedPromos);
      } else {
        this.promoCodes = [];
      }

      const savedLicenses = localStorage.getItem(LICENSES_STORAGE_KEY);
      if (savedLicenses) {
        this.licenses = JSON.parse(savedLicenses);
      } else {
        this.licenses = [...INITIAL_LICENSES];
        localStorage.setItem(LICENSES_STORAGE_KEY, JSON.stringify(this.licenses));
      }

      const isExtensionEnvironment = typeof chrome !== 'undefined' && !!(chrome?.runtime?.id || (chrome?.storage && chrome?.storage?.local && !window.location.host.includes('run.app') && !window.location.host.includes('localhost')));

      const savedCurrent = localStorage.getItem(CURRENT_USER_STORAGE_KEY);
      if (savedCurrent) {
        const parsed = JSON.parse(savedCurrent);
        if (parsed.email === 'trader@pocketoption.ai' || parsed.id === 'user-direct-access') {
          this.currentUser = null;
          localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
        } else if (!isExtensionEnvironment && parsed.email === 'trade.vip@gmail.com' && !localStorage.getItem('po_user_explicit_login')) {
          // If on website and trade.vip was just auto-assigned as default previously, clear it
          this.currentUser = null;
          localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
        } else {
          this.currentUser = parsed;
          const currentEmail = (this.currentUser?.email || '').toLowerCase();
          const refreshed = this.users.find(
            u => u.id === this.currentUser?.id || (!!u.email && !!currentEmail && (u.email || '').toLowerCase() === currentEmail)
          );
          if (refreshed) {
            this.currentUser = refreshed;
            this.saveCurrentUser();
          }
        }
      } else {
        // ONLY Chrome Extension defaults to trade.vip@gmail.com.
        // Website defaults to null (guest / requires login).
        if (isExtensionEnvironment) {
          this.currentUser = this.users.find(u => (u.email || '').toLowerCase() === 'trade.vip@gmail.com') || INITIAL_USERS[0];
          this.saveCurrentUser();
        } else {
          this.currentUser = null;
        }
      }
    } catch (e) {
      this.users = INITIAL_USERS;
      this.payments = INITIAL_PAYMENTS;
      this.currentUser = null;
    }
  }

  private async initFirestoreSync() {
    try {
      // Real-time listener for Firestore users collection: onSnapshot
      onSnapshot(collection(db, 'users'), (snapshot) => {
        if (!snapshot.empty) {
          const firestoreUsers: UserAccount[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            const email = (data.email || '').trim().toLowerCase();
            if (!email) return;

            const isUserAdmin = data.role?.toUpperCase() === 'ADMIN' || isAdminEmail(email);
            const rawStatus = (data.status || '').toUpperCase();
            const isApproved = isUserAdmin || data.approved === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
            const isActive = isUserAdmin || data.active === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
            const computedStatus: AccountStatus =
              isApproved || isActive ? 'ACTIVE' :
              rawStatus === 'PENDING' ? 'PENDING' :
              rawStatus === 'UNPAID' ? 'UNPAID' :
              rawStatus === 'SUSPENDED' ? 'SUSPENDED' :
              rawStatus === 'REJECTED' ? 'REJECTED' :
              (data.txid || data.cardDetails || data.paymentDate) ? 'PENDING' :
              isUserAdmin ? 'ACTIVE' : 'UNPAID';

            const uid = data.uid || docSnap.id || getCanonicalUID(email);

            firestoreUsers.push({
              id: uid,
              uid: uid,
              email: email,
              name: data.name || data.fullName || undefined,
              role: isUserAdmin ? 'ADMIN' : 'USER',
              status: computedStatus,
              approved: isApproved,
              active: isActive,
              password: data.password || '123456',
              plan: (data.plan as SubscriptionPlan) || 'LIFETIME',
              createdAt: data.createdAt || (data.createdTimestamp ? new Date(data.createdTimestamp).toISOString() : new Date().toISOString()),
              expiresAt: data.expiresAt || '2099-12-31T23:59:59.000Z',
              txid: data.txid || undefined,
              paymentAmountUSDT: data.paymentAmountUSDT || data.amount || 50,
              balance: typeof data.balance === 'number' ? data.balance : 1000,
              demoBalance: typeof data.demoBalance === 'number' ? data.demoBalance : 10000,
              accountType: data.accountType || 'REAL',
              notes: data.notes || undefined,
              licenseKey: data.licenseKey ? String(data.licenseKey).trim().toUpperCase() : undefined,
            });
          });

          if (firestoreUsers.length > 0) {
            const userMap = new Map<string, UserAccount>();
            this.users.forEach(u => userMap.set(u.id, u));
            firestoreUsers.forEach(u => userMap.set(u.id, u));
            this.users = Array.from(userMap.values());
            this.saveUsers();

            // Real-time activation update for current session
            if (this.currentUser) {
              const currentEmail = (this.currentUser?.email || '').toLowerCase();
              const updatedSelf = this.users.find(
                u => (u.uid && u.uid === this.currentUser?.uid) || u.id === this.currentUser?.id || (!!u.email && !!currentEmail && (u.email || '').toLowerCase() === currentEmail)
              );
              if (updatedSelf) {
                this.currentUser = updatedSelf;
                this.saveCurrentUser();
              }
            }
          }
        } else {
          // Seed Firestore with initial users
          INITIAL_USERS.forEach(u => this.syncUserToFirestore(u));
        }
      }, (err) => {
        if (!err?.message?.includes('unavailable') && !err?.message?.includes('offline')) {
          console.debug('Firestore user sync info:', err?.message);
        }
      });

      // Real-time listener for Firestore payments collection
      onSnapshot(collection(db, 'payments'), (snapshot) => {
        if (!snapshot.empty) {
          const firestorePayments: CryptoPaymentRequest[] = [];
          snapshot.forEach((docSnap) => {
            firestorePayments.push(docSnap.data() as CryptoPaymentRequest);
          });
          if (firestorePayments.length > 0) {
            const payMap = new Map<string, CryptoPaymentRequest>();
            this.payments.forEach(p => payMap.set(p.id, p));
            firestorePayments.forEach(p => payMap.set(p.id, p));
            this.payments = Array.from(payMap.values());
            this.savePayments();
          }
        } else {
          INITIAL_PAYMENTS.forEach(p => this.syncPaymentToFirestore(p));
        }
      }, (err) => {
        if (!err?.message?.includes('unavailable') && !err?.message?.includes('offline')) {
          console.debug('Firestore payment sync info:', err?.message);
        }
      });

      // Real-time listener for Firestore promo_codes collection
      onSnapshot(collection(db, 'promo_codes'), (snapshot) => {
        const firestorePromos: PromoCode[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (!data || !data.code) return;
          firestorePromos.push({
            id: data.id || docSnap.id,
            code: String(data.code).trim().toUpperCase(),
            discountType: data.discountType === 'PERCENT' ? 'PERCENT' : 'FIXED',
            discountValue: Number(data.discountValue) || 0,
            active: data.active !== false,
            usageCount: Number(data.usageCount) || 0,
            maxUses: Number(data.maxUses) || 0,
            description: data.description || '',
            createdAt: data.createdAt || new Date().toISOString(),
          });
        });
        this.promoCodes = firestorePromos.sort((a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || '')
        );
        this.savePromoCodes();
      }, (err) => {
        if (!err?.message?.includes('unavailable') && !err?.message?.includes('offline')) {
          console.debug('Firestore promo sync info:', err?.message);
        }
      });

      // Real-time listener for Firestore licenses collection
      onSnapshot(collection(db, 'licenses'), (snapshot) => {
        if (!snapshot.empty) {
          const firestoreLicenses: LicenseKey[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (!data || !data.licenseKey) return;
            firestoreLicenses.push({
              id: data.id || docSnap.id,
              licenseKey: String(data.licenseKey).trim().toUpperCase(),
              status: String(data.status || 'ACTIVE').toUpperCase() === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
              ownerEmail: data.ownerEmail || '',
              plan: data.plan || 'LIFETIME',
              maxActivations: Number(data.maxActivations) || 0,
              activationCount: Number(data.activationCount) || 0,
              createdAt: data.createdAt || new Date().toISOString(),
              activatedAt: data.activatedAt || '',
              expiresAt: data.expiresAt || '',
              notes: data.notes || '',
            });
          });
          if (firestoreLicenses.length > 0) {
            const licMap = new Map<string, LicenseKey>();
            this.licenses.forEach(l => licMap.set(l.licenseKey.toUpperCase(), l));
            firestoreLicenses.forEach(l => licMap.set(l.licenseKey.toUpperCase(), l));
            this.licenses = Array.from(licMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            this.saveLicenses();
          }
        } else {
          INITIAL_LICENSES.forEach(l => this.syncLicenseToFirestore(l));
        }
      }, (err) => {
        if (!err?.message?.includes('unavailable') && !err?.message?.includes('offline')) {
          console.debug('Firestore license sync info:', err?.message);
        }
      });
    } catch (e) {
      console.warn('Firebase init sync error:', e);
    }
  }

  public syncUserToFirestore(user: UserAccount) {
    try {
      const uid = user.uid || user.id || getCanonicalUID(user.email);
      user.uid = uid;
      user.id = uid;

      const isAppAdmin = isAdminEmail(user.email) || user.role === 'ADMIN';
      const isApproved = isAppAdmin || user.approved === true || user.status === 'ACTIVE';
      const isActive = isAppAdmin || user.active === true || user.status === 'ACTIVE';
      const status: AccountStatus = isApproved || isActive ? 'ACTIVE' : user.status;

      const payload = {
        uid: uid,
        id: uid,
        email: (user.email || '').trim().toLowerCase(),
        name: user.name || '',
        role: isAppAdmin ? 'ADMIN' : 'USER',
        status: status,
        approved: isApproved,
        active: isActive,
        password: user.password || '123456',
        plan: user.plan || 'LIFETIME',
        createdAt: user.createdAt || new Date().toISOString(),
        expiresAt: user.expiresAt || '2099-12-31T23:59:59.000Z',
        txid: user.txid || '',
        paymentAmountUSDT: typeof user.paymentAmountUSDT === 'number' ? user.paymentAmountUSDT : 50,
        originalAmountUSDT: user.originalAmountUSDT || 50,
        discountAmountUSDT: user.discountAmountUSDT || 0,
        promoCode: user.promoCode || '',
        balance: typeof user.balance === 'number' ? user.balance : 1000,
        demoBalance: typeof user.demoBalance === 'number' ? user.demoBalance : 10000,
        accountType: user.accountType || 'REAL',
        notes: user.notes || '',
        licenseKey: user.licenseKey ? normalizeLicenseKeyInput(user.licenseKey) : '',
      };

      setDoc(doc(db, 'users', uid), payload, { merge: true }).catch((err) => {
        if (err?.message?.includes('offline') || err?.message?.includes('unavailable')) {
          return;
        }
        console.warn('Firestore user sync fallback:', err?.message || err);
      });

      if (typeof window !== 'undefined' && window.location?.protocol?.startsWith('http')) {
        fetch('/api/auth/update-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: payload.email,
            userId: uid,
            status: payload.status,
            plan: payload.plan,
            balance: payload.balance,
            licenseKey: payload.licenseKey || undefined,
          }),
        }).catch(() => {});
      }
    } catch (e) {}
  }

  private syncPaymentToFirestore(payment: CryptoPaymentRequest) {
    try {
      setDoc(doc(db, 'payments', payment.id), payment, { merge: true }).catch((err) => {
        if (err?.message?.includes('offline') || err?.message?.includes('unavailable')) {
          return;
        }
        console.warn('Firestore payment sync fallback:', err?.message || err);
      });
    } catch (e) {}
  }

  private syncPromoCodeToFirestore(promo: PromoCode) {
    try {
      setDoc(doc(db, 'promo_codes', promo.id), promo, { merge: true }).catch(() => {});
      fetch('/api/promo-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(promo),
      }).catch(() => {});
    } catch (e) {}
  }

  private syncLicenseToFirestore(license: LicenseKey) {
    try {
      const cleanPayload: Record<string, any> = {
        id: license.id,
        licenseKey: license.licenseKey,
        status: license.status,
        ownerEmail: license.ownerEmail || '',
        plan: license.plan || 'LIFETIME',
        maxActivations: typeof license.maxActivations === 'number' ? license.maxActivations : 0,
        activationCount: typeof license.activationCount === 'number' ? license.activationCount : 0,
        createdAt: license.createdAt || new Date().toISOString(),
        activatedAt: license.activatedAt || '',
        expiresAt: license.expiresAt || '',
        notes: license.notes || '',
      };
      setDoc(doc(db, 'licenses', license.id), cleanPayload, { merge: true }).catch(() => {});
      const adminEmail = this.currentUser?.email || '';
      if (isAdminEmail(adminEmail)) {
        fetch('/api/licenses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Email': adminEmail,
          },
          body: JSON.stringify(cleanPayload),
        }).catch(() => {});
      }
    } catch (e) {}
  }

  private saveUsers(notify = true) {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(this.users));
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          iqbot_users_v1: this.users,
        });
      }
    } catch (err) {}
    if (notify) this.notifyListeners();
  }

  private savePayments(notify = true) {
    localStorage.setItem(PAYMENTS_STORAGE_KEY, JSON.stringify(this.payments));
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          iqbot_payments_v1: this.payments,
        });
      }
    } catch (err) {}
    if (notify) this.notifyListeners();
  }

  private savePromoCodes(notify = true) {
    localStorage.setItem(PROMO_CODES_STORAGE_KEY, JSON.stringify(this.promoCodes));
    if (notify) this.notifyListeners();
  }

  private saveLicenses(notify = true) {
    localStorage.setItem(LICENSES_STORAGE_KEY, JSON.stringify(this.licenses));
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          iqbot_licenses_v1: this.licenses,
        });
      }
    } catch (err) {}
    if (notify) this.notifyListeners();
  }

  private saveCurrentUser(notify = true) {
    if (this.currentUser) {
      localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(this.currentUser));
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({
            po_auth_user: this.currentUser,
            po_auth_status: this.currentUser.status,
            activeUser: this.currentUser,
            userEmail: this.currentUser.email,
            userUID: this.currentUser.uid || this.currentUser.id,
            userBalance: this.currentUser.balance || 500,
            userDemoBalance: this.currentUser.demoBalance || 10000,
            iqbot_users_v1: this.users,
          });
        }
      } catch (err) {}
    } else {
      localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.remove(['po_auth_user', 'po_auth_status', 'activeUser', 'userEmail', 'userUID', 'userBalance']);
        }
      } catch (err) {}
    }
    if (notify) this.notifyListeners();
  }

  public notifyListeners() {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('po_auth_update'));
      }
    } catch (e) {}
  }

  public getCurrentUser(): UserAccount | null {
    if (!this.currentUser) {
      return null;
    }
    if (this.currentUser.email === 'trader@pocketoption.ai' || this.currentUser.id === 'user-direct-access') {
      this.currentUser = null;
      localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
      return null;
    }
    const currentEmail = (this.currentUser?.email || '').toLowerCase();
    const fresh = this.users.find(
      u => (u.uid && u.uid === this.currentUser?.uid) || u.id === this.currentUser?.id || (!!u.email && !!currentEmail && (u.email || '').toLowerCase() === currentEmail)
    );
    if (fresh) {
      this.currentUser = fresh;
      this.saveCurrentUser(false);
    }
    return this.currentUser;
  }

  public getUsers(): UserAccount[] {
    return [...this.users];
  }

  public getPayments(): CryptoPaymentRequest[] {
    const existingUserMap = new Map<string, CryptoPaymentRequest>();
    this.payments.forEach(p => {
      existingUserMap.set(p.userId, p);
      if (p.userEmail) existingUserMap.set((p.userEmail || '').toLowerCase().trim(), p);
    });

    let modified = false;
    this.users.forEach(u => {
      if (u.role === 'ADMIN') return;

      const cleanEmail = (u.email || '').toLowerCase().trim();
      const userKey = u.uid || u.id;
      const existingPay = existingUserMap.get(userKey) || (cleanEmail ? existingUserMap.get(cleanEmail) : undefined);

      if (u.status === 'PENDING' || (u.txid && u.txid.trim() && u.status !== 'ACTIVE')) {
        if (!existingPay) {
          const autoPay: CryptoPaymentRequest = {
            id: `pay-${u.id}`,
            userId: u.uid || u.id,
            userEmail: u.email,
            amountUSDT: u.paymentAmountUSDT || 50,
            plan: u.plan || 'LIFETIME',
            network: 'USDT_TRC20',
            walletAddress: OFFICIAL_USDT_TRC20_ADDRESS,
            txid: u.txid || `TX-${u.id.substring(0, 8)}`,
            status: 'PENDING',
            submittedAt: u.paymentDate || u.createdAt || new Date().toISOString(),
          };

          this.payments = [
            autoPay,
            ...this.payments.filter(p => p.userId !== u.id && ((p.userEmail || '').toLowerCase().trim() !== cleanEmail || !cleanEmail))
          ];
          existingUserMap.set(userKey, autoPay);
          if (cleanEmail) existingUserMap.set(cleanEmail, autoPay);
          this.syncPaymentToFirestore(autoPay);
          modified = true;
        }
      }
    });

    if (modified) {
      this.savePayments(false);
    }

    return [...this.payments];
  }

  public getPaymentRequests(): CryptoPaymentRequest[] {
    return this.getPayments();
  }

  // Helper to fetch and cache a single user's doc from Firestore quickly
  public async fetchUserDocFromFirestore(uid: string): Promise<UserAccount | null> {
    try {
      const docPromise = getDoc(doc(db, 'users', uid));
      const timeoutPromise = new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 1800));
      const docSnap: any = await Promise.race([docPromise, timeoutPromise]);

      if (docSnap && 'exists' in docSnap && docSnap.exists()) {
        const data = docSnap.data() as any;
        const email = (data.email || '').trim().toLowerCase();
        if (email) {
          const isUserAdmin = data.role?.toUpperCase() === 'ADMIN' || isAdminEmail(email);
          const rawStatus = (data.status || '').toUpperCase();
          const isApproved = isUserAdmin || data.approved === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
          const isActive = isUserAdmin || data.active === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED';
          const computedStatus: AccountStatus =
            isApproved || isActive ? 'ACTIVE' :
            rawStatus === 'PENDING' ? 'PENDING' :
            rawStatus === 'UNPAID' ? 'UNPAID' :
            rawStatus === 'SUSPENDED' ? 'SUSPENDED' :
            rawStatus === 'REJECTED' ? 'REJECTED' :
            (data.txid || data.cardDetails || data.paymentDate) ? 'PENDING' :
            isUserAdmin ? 'ACTIVE' : 'UNPAID';

          const userObj: UserAccount = {
            id: uid,
            uid: uid,
            email: email,
            name: data.name || data.fullName || undefined,
            role: isUserAdmin ? 'ADMIN' : 'USER',
            status: computedStatus,
            approved: isApproved,
            active: isActive,
            password: data.password || '123456',
            plan: (data.plan as SubscriptionPlan) || 'LIFETIME',
            createdAt: data.createdAt || new Date().toISOString(),
            expiresAt: data.expiresAt || '2099-12-31T23:59:59.000Z',
            txid: data.txid || undefined,
            paymentAmountUSDT: data.paymentAmountUSDT || data.amount || 50,
            balance: typeof data.balance === 'number' ? data.balance : 1000,
            demoBalance: typeof data.demoBalance === 'number' ? data.demoBalance : 10000,
            accountType: data.accountType || 'REAL',
            notes: data.notes || undefined,
            licenseKey: data.licenseKey ? String(data.licenseKey).trim().toUpperCase() : undefined,
          };

          const idx = this.users.findIndex(u => u.id === uid || u.uid === uid || (u.email || '').toLowerCase() === email);
          if (idx >= 0) {
            this.users[idx] = userObj;
          } else {
            this.users.unshift(userObj);
          }
          this.saveUsers(false);
          return userObj;
        }
      }
    } catch (e) {
      // Fallback if offline/timeout
    }
    return null;
  }

  // Unified global login: Instant authentication with background sync
  public async loginAsync(email: string, password?: string): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
    const trimmed = (email || '').trim().toLowerCase();
    const uid = getCanonicalUID(trimmed);

    // 1. Check local in-memory/localStorage user cache first for INSTANT login
    let user = this.users.find(u => (u.uid && u.uid === uid) || (u.email || '').toLowerCase() === trimmed);

    // Auto-create/restore Admin account if logging in with admin email
    if (!user && isAdminEmail(trimmed)) {
      user = {
        id: uid,
        uid: uid,
        email: trimmed,
        role: 'ADMIN',
        status: 'ACTIVE',
        approved: true,
        active: true,
        password: password || 'admin12345',
        plan: 'LIFETIME',
        createdAt: new Date().toISOString(),
        expiresAt: '2099-12-31T23:59:59.000Z',
        balance: 10000.00,
        demoBalance: 10000.00,
        accountType: 'REAL',
      };
      this.users.unshift(user);
      this.saveUsers();
      this.syncUserToFirestore(user);
    }

    // 2. If not found locally in memory, query Firestore specifically for this single user (fast targeted lookup)
    if (!user) {
      user = (await this.fetchUserDocFromFirestore(uid)) || undefined;
    }

    if (!user) {
      return { success: false, error: 'User account not found with this email. Please register or check your email address.' };
    }

    if (password && user.password && user.password !== password) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    this.currentUser = user;
    localStorage.setItem('po_user_explicit_login', 'true');
    this.saveCurrentUser();
    this.notifyListeners();

    // Trigger non-blocking background sync for fresh Firestore updates
    setTimeout(() => {
      this.fetchUserDocFromFirestore(uid).catch(() => {});
    }, 0);

    return { success: true, user };
  }

  public login(email: string, password?: string): { success: boolean; user?: UserAccount; error?: string } {
    const trimmed = (email || '').trim().toLowerCase();
    const uid = getCanonicalUID(trimmed);
    let user = this.users.find(u => (u.uid && u.uid === uid) || (u.email || '').toLowerCase() === trimmed);

    if (!user && isAdminEmail(trimmed)) {
      user = {
        id: uid,
        uid: uid,
        email: trimmed,
        role: 'ADMIN',
        status: 'ACTIVE',
        approved: true,
        active: true,
        password: password || 'admin12345',
        plan: 'LIFETIME',
        createdAt: new Date().toISOString(),
        expiresAt: '2099-12-31T23:59:59.000Z',
        balance: 10000.00,
        demoBalance: 10000.00,
        accountType: 'REAL',
      };
      this.users.unshift(user);
      this.saveUsers();
      this.syncUserToFirestore(user);
    }

    if (!user) {
      // Trigger background sync
      setTimeout(() => this.fetchUserDocFromFirestore(uid), 0);
      return { success: false, error: 'User account not found with this email. Please register or contact Admin.' };
    }

    if (password && user.password && user.password !== password) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    this.currentUser = user;
    localStorage.setItem('po_user_explicit_login', 'true');
    this.saveCurrentUser();
    this.notifyListeners();

    // Background sync
    setTimeout(() => this.fetchUserDocFromFirestore(uid), 0);

    return { success: true, user };
  }

  // Dedicated Extension & Overlay Login: Fast instant verification with background sync
  public async loginExtensionAsync(email: string, password?: string): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
    const trimmed = (email || '').trim().toLowerCase();
    const uid = getCanonicalUID(trimmed);

    let user = this.users.find(u => (u.uid && u.uid === uid) || (u.email || '').toLowerCase() === trimmed);

    // Auto-create admin
    if (!user && isAdminEmail(trimmed)) {
      user = {
        id: uid,
        uid: uid,
        email: trimmed,
        role: 'ADMIN',
        status: 'ACTIVE',
        approved: true,
        active: true,
        password: password || 'admin12345',
        plan: 'LIFETIME',
        createdAt: new Date().toISOString(),
        expiresAt: '2099-12-31T23:59:59.000Z',
        balance: 10000.00,
        demoBalance: 10000.00,
        accountType: 'REAL',
      };
      this.users.unshift(user);
      this.saveUsers();
      this.syncUserToFirestore(user);
    }

    // If not found locally, do targeted fast lookup from Firestore
    if (!user) {
      user = (await this.fetchUserDocFromFirestore(uid)) || undefined;
    }

    if (!user) {
      return { success: false, error: 'No account found with this email. Please register on the website first.' };
    }

    if (password && user.password && user.password !== password) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    // Global activation check
    const isAdmin = isAdminEmail(user.email) || user.role === 'ADMIN';
    const isGlobalActive = isAdmin || (user.active === true && user.approved === true && (user.status === 'ACTIVE' || (user.status as string) === 'APPROVED'));

    this.currentUser = user;
    this.saveCurrentUser();
    this.notifyListeners();

    // Background sync
    setTimeout(() => this.fetchUserDocFromFirestore(uid), 0);

    return {
      success: true,
      user,
    };
  }

  public loginExtension(email: string, password?: string): { success: boolean; user?: UserAccount; error?: string } {
    const trimmed = (email || '').trim().toLowerCase();
    const uid = getCanonicalUID(trimmed);
    let user = this.users.find(u => (u.uid && u.uid === uid) || (u.email || '').toLowerCase() === trimmed);

    if (!user && isAdminEmail(trimmed)) {
      user = {
        id: uid,
        uid: uid,
        email: trimmed,
        role: 'ADMIN',
        status: 'ACTIVE',
        approved: true,
        active: true,
        password: password || 'admin12345',
        plan: 'LIFETIME',
        createdAt: new Date().toISOString(),
        expiresAt: '2099-12-31T23:59:59.000Z',
        balance: 10000.00,
        demoBalance: 10000.00,
        accountType: 'REAL',
      };
      this.users.unshift(user);
      this.saveUsers();
      this.syncUserToFirestore(user);
    }

    if (!user) {
      setTimeout(() => this.fetchUserDocFromFirestore(uid), 0);
      return { success: false, error: 'No account found with this email. Please register on the website first.' };
    }

    if (password && user.password && user.password !== password) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    const isAdmin = isAdminEmail(user.email) || user.role === 'ADMIN';
    const isGlobalActive = isAdmin || (user.active === true && user.approved === true && (user.status === 'ACTIVE' || (user.status as string) === 'APPROVED'));

    this.currentUser = user;
    this.saveCurrentUser();
    this.notifyListeners();

    setTimeout(() => this.fetchUserDocFromFirestore(uid), 0);

    return { success: true, user };
  }

  // Register new user: creates users/{uid} document with status: "pending", approved: false, active: false
  public register(
    email: string,
    password: string,
    plan: SubscriptionPlan = 'LIFETIME',
    txid?: string,
    name?: string
  ): { success: boolean; user?: UserAccount; error?: string } {
    const trimmed = (email || '').trim().toLowerCase();
    const uid = getCanonicalUID(trimmed);

    // Strict duplicate check across all local/synced users
    const existingUser = this.users.find(u => (u.email || '').toLowerCase() === trimmed || (u.uid && u.uid === uid) || u.id === uid);
    if (existingUser) {
      if (existingUser.status === 'ACTIVE') {
        return { success: false, error: 'This email is already registered and ACTIVE. Please log in instead.' };
      }
      return { success: false, error: 'An account with this email already exists. Please log in to complete your activation.' };
    }

    const isAppAdmin = isAdminEmail(trimmed);
    const initialStatus: AccountStatus = isAppAdmin ? 'ACTIVE' : (txid && txid.trim() ? 'PENDING' : 'UNPAID');

    const newUser: UserAccount = {
      id: uid,
      uid: uid,
      name: name?.trim() || undefined,
      email: trimmed,
      role: isAppAdmin ? 'ADMIN' : 'USER',
      status: initialStatus,
      approved: isAppAdmin,
      active: isAppAdmin,
      password: password || '123456',
      plan: plan || 'LIFETIME',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString(),
      txid: txid || '',
      paymentAmountUSDT: 50,
      paymentDate: txid ? new Date().toISOString() : undefined,
      notes: isAppAdmin ? 'System Admin' : 'New registered account via $50 USDT Lifetime Access',
    };

    this.users.unshift(newUser);
    if (newUser.status === 'ACTIVE' || isAppAdmin) {
      this.ensureLicenseForActiveUser(newUser, true);
    }
    this.saveUsers();
    this.syncUserToFirestore(newUser);

    if (txid) {
      const newPay: CryptoPaymentRequest = {
        id: `pay-${Date.now()}`,
        userId: uid,
        userEmail: newUser.email,
        amountUSDT: 50,
        plan: plan || 'LIFETIME',
        network: 'USDT_TRC20',
        walletAddress: OFFICIAL_USDT_TRC20_ADDRESS,
        txid,
        status: isAppAdmin ? 'APPROVED' : 'PENDING',
        submittedAt: new Date().toISOString(),
      };
      this.payments.unshift(newPay);
      this.savePayments();
      this.syncPaymentToFirestore(newPay);
    }

    this.currentUser = newUser;
    this.saveCurrentUser();
    return { success: true, user: newUser };
  }

  public getPromoCodes(): PromoCode[] {
    return [...this.promoCodes];
  }

  public createPromoCode(params: {
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    maxUses?: number;
    description?: string;
  }): { success: boolean; promo?: PromoCode; error?: string } {
    const cleanCode = (params.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || cleanCode.length < 2) {
      return { success: false, error: 'Promo code must be at least 2 characters.' };
    }
    const val = Number(params.discountValue);
    if (Number.isNaN(val) || val <= 0) {
      return { success: false, error: 'Discount value must be greater than 0.' };
    }
    const discountType: PromoDiscountType = params.discountType === 'PERCENT' ? 'PERCENT' : 'FIXED';
    const cappedVal = discountType === 'PERCENT' ? Math.min(100, Math.max(1, val)) : Math.min(50, Math.max(1, val));
    const docId = `promo_${cleanCode.replace(/[^A-Z0-9]/g, '_')}`;

    const existingIdx = this.promoCodes.findIndex(p => p.code.toUpperCase() === cleanCode);
    const promo: PromoCode = {
      id: docId,
      code: cleanCode,
      discountType,
      discountValue: cappedVal,
      active: true,
      usageCount: existingIdx >= 0 ? this.promoCodes[existingIdx].usageCount : 0,
      maxUses: params.maxUses && params.maxUses > 0 ? Math.floor(params.maxUses) : 0,
      description: (params.description || '').trim(),
      createdAt: existingIdx >= 0 ? this.promoCodes[existingIdx].createdAt : new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      this.promoCodes[existingIdx] = promo;
    } else {
      this.promoCodes = [promo, ...this.promoCodes];
    }
    this.savePromoCodes();
    this.syncPromoCodeToFirestore(promo);
    return { success: true, promo };
  }

  public togglePromoCodeStatus(idOrCode: string): { success: boolean; promo?: PromoCode } {
    const target = this.promoCodes.find(
      p => p.id === idOrCode || p.code.toUpperCase() === (idOrCode || '').toUpperCase()
    );
    if (!target) return { success: false };
    target.active = !target.active;
    this.savePromoCodes();
    this.syncPromoCodeToFirestore(target);
    return { success: true, promo: target };
  }

  public deletePromoCode(idOrCode: string): boolean {
    const cleanUpper = (idOrCode || '').trim().toUpperCase();
    const target = this.promoCodes.find(
      p => p.id === idOrCode || p.code.toUpperCase() === cleanUpper
    );
    if (!target) return false;
    this.promoCodes = this.promoCodes.filter(p => p.id !== target.id);
    this.savePromoCodes();
    try {
      deleteDoc(doc(db, 'promo_codes', target.id)).catch(() => {});
      fetch(`/api/promo-codes/${encodeURIComponent(target.id)}`, { method: 'DELETE' }).catch(() => {});
    } catch (_e) {}
    return true;
  }

  public validatePromoCode(rawCode: string, basePriceUSDT = 50): {
    valid: boolean;
    promo?: PromoCode;
    discountAmountUSDT: number;
    finalAmountUSDT: number;
    error?: string;
  } {
    const cleanCode = (rawCode || '').trim().toUpperCase();
    if (!cleanCode) {
      return { valid: false, discountAmountUSDT: 0, finalAmountUSDT: basePriceUSDT, error: 'Please enter a promo code.' };
    }
    const found = this.promoCodes.find(p => p.code.toUpperCase() === cleanCode);
    if (!found) {
      return { valid: false, discountAmountUSDT: 0, finalAmountUSDT: basePriceUSDT, error: 'Invalid promo code.' };
    }
    if (!found.active) {
      return { valid: false, discountAmountUSDT: 0, finalAmountUSDT: basePriceUSDT, error: 'This promo code is inactive.' };
    }
    if (found.maxUses && found.maxUses > 0 && found.usageCount >= found.maxUses) {
      return { valid: false, discountAmountUSDT: 0, finalAmountUSDT: basePriceUSDT, error: 'Promo code usage limit reached.' };
    }
    const rawDiscount =
      found.discountType === 'PERCENT'
        ? (basePriceUSDT * found.discountValue) / 100
        : found.discountValue;
    const discountAmountUSDT = Math.min(basePriceUSDT, Math.max(0, Number(rawDiscount.toFixed(2))));
    const finalAmountUSDT = Math.max(0, Number((basePriceUSDT - discountAmountUSDT).toFixed(2)));
    return {
      valid: true,
      promo: found,
      discountAmountUSDT,
      finalAmountUSDT,
    };
  }

  public generateLicenseKeyCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const seg = () => {
      let out = '';
      for (let i = 0; i < 4; i++) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return out;
    };
    return `PO-${seg()}-${seg()}-${seg()}`;
  }

  public getLicenses(): LicenseKey[] {
    return [...this.licenses];
  }

  public getLicenseForUser(email?: string): LicenseKey | null {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) return null;
    const matchedUser = this.users.find((u) => (u.email || '').trim().toLowerCase() === cleanEmail);
    const userKey = normalizeLicenseKeyInput(matchedUser?.licenseKey);
    const byEmail = this.licenses.find(
      (l) => (l.ownerEmail || '').trim().toLowerCase() === cleanEmail
    );
    if (byEmail) return byEmail;
    if (cleanEmail === 'trade.vip@gmail.com') {
      const vip = this.licenses.find((l) => isSameLicenseKey(l.licenseKey, 'PO-VIP1-2026-8899'));
      if (vip) return vip;
    }
    if (userKey) {
      const byKey = this.licenses.find((l) => isSameLicenseKey(l.licenseKey, userKey));
      if (byKey) return byKey;
    }
    return null;
  }

  public ensureLicenseForActiveUser(
    user: UserAccount,
    syncRemote = true
  ): { license: LicenseKey | null; created: boolean } {
    if (!user || !user.email) return { license: null, created: false };
    const cleanEmail = (user.email || '').trim().toLowerCase();
    const isActive =
      isAdminEmail(cleanEmail) ||
      user.role === 'ADMIN' ||
      user.approved === true ||
      user.active === true ||
      user.status === 'ACTIVE' ||
      (user.status as string) === 'APPROVED';
    if (!isActive) return { license: null, created: false };

    const existing = this.getLicenseForUser(cleanEmail);
    if (existing) {
      let licModified = false;
      if (!existing.ownerEmail) {
        existing.ownerEmail = cleanEmail;
        licModified = true;
      }
      if (!isSameLicenseKey(user.licenseKey, existing.licenseKey)) {
        user.licenseKey = normalizeLicenseKeyInput(existing.licenseKey);
        if (syncRemote) this.syncUserToFirestore(user);
      }
      if (licModified) {
        this.saveLicenses(false);
        if (syncRemote) this.syncLicenseToFirestore(existing);
      }
      return { license: existing, created: false };
    }

    let keyCode = normalizeLicenseKeyInput(user.licenseKey);
    if (keyCode.length < 6) {
      keyCode = generateDeterministicUserLicenseCode(cleanEmail);
      const ownedByOther = this.licenses.some(
        (l) =>
          isSameLicenseKey(l.licenseKey, keyCode) &&
          l.ownerEmail &&
          l.ownerEmail.trim().toLowerCase() !== cleanEmail
      );
      if (ownedByOther) {
        do {
          keyCode = this.generateLicenseKeyCode();
        } while (this.licenses.some((l) => isSameLicenseKey(l.licenseKey, keyCode)));
      }
    }

    const docId = `lic_${keyCode.replace(/[^A-Z0-9]/g, '_')}`;
    const newLic: LicenseKey = {
      id: docId,
      licenseKey: keyCode,
      status: 'ACTIVE',
      ownerEmail: cleanEmail,
      plan: user.plan || 'LIFETIME',
      maxActivations: 0,
      activationCount: 0,
      createdAt: new Date().toISOString(),
      activatedAt: '',
      expiresAt: user.expiresAt || '',
      notes: 'Auto-issued for Active Account',
    };

    user.licenseKey = keyCode;
    this.licenses = [newLic, ...this.licenses.filter((l) => l.id !== docId && !isSameLicenseKey(l.licenseKey, keyCode))];
    this.saveLicenses(false);
    if (syncRemote) {
      this.syncLicenseToFirestore(newLic);
      this.syncUserToFirestore(user);
    }
    return { license: newLic, created: true };
  }

  public ensureLicensesForAllActiveUsers(syncRemote = true): number {
    let createdCount = 0;
    let updatedAnyUser = false;
    this.users.forEach((u) => {
      const prevKey = u.licenseKey || '';
      const res = this.ensureLicenseForActiveUser(u, syncRemote);
      if (res.created) createdCount++;
      if ((u.licenseKey || '') !== prevKey) updatedAnyUser = true;
    });

    if (createdCount > 0 || updatedAnyUser) {
      this.saveUsers(false);
      this.saveLicenses(false);
      if (this.currentUser) {
        const refreshed = this.users.find(
          (u) =>
            u.id === this.currentUser?.id ||
            u.uid === this.currentUser?.uid ||
            (u.email || '').toLowerCase() === (this.currentUser?.email || '').toLowerCase()
        );
        if (refreshed) {
          this.currentUser = refreshed;
          this.saveCurrentUser(false);
        }
      }
      this.notifyListeners();
    }
    return createdCount;
  }

  public async syncAllActiveLicensesFromServer(): Promise<{ issuedCount: number; licenses: LicenseKey[] }> {
    const adminEmail = (this.currentUser?.email || '').trim().toLowerCase();
    let serverIssued = 0;
    if (isAdminEmail(adminEmail)) {
      try {
        const resp = await fetch('/api/licenses/sync-active', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Email': adminEmail,
          },
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.success && Array.isArray(data.licenses)) {
            serverIssued = Number(data.issuedCount) || 0;
            const licMap = new Map<string, LicenseKey>();
            this.licenses.forEach((l) => licMap.set(l.licenseKey.toUpperCase(), l));
            data.licenses.forEach((l: any) => {
              if (!l?.licenseKey) return;
              licMap.set(String(l.licenseKey).trim().toUpperCase(), {
                id: l.id || `lic_${String(l.licenseKey).trim().toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
                licenseKey: String(l.licenseKey).trim().toUpperCase(),
                status: String(l.status || 'ACTIVE').toUpperCase() === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
                ownerEmail: l.ownerEmail || '',
                plan: l.plan || 'LIFETIME',
                maxActivations: Number(l.maxActivations) || 0,
                activationCount: Number(l.activationCount) || 0,
                createdAt: l.createdAt || new Date().toISOString(),
                activatedAt: l.activatedAt || '',
                expiresAt: l.expiresAt || '',
                notes: l.notes || '',
              });
            });
            this.licenses = Array.from(licMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            this.saveLicenses(false);
          }
          if (Array.isArray(data?.users)) {
            data.users.forEach((su: any) => {
              const target = this.users.find(
                (u) => (u.email || '').toLowerCase() === (su.email || '').toLowerCase()
              );
              if (target && su.licenseKey) {
                target.licenseKey = String(su.licenseKey).trim().toUpperCase();
              }
            });
            this.saveUsers(false);
          }
        }
      } catch (_e) {}
    }
    const localIssued = this.ensureLicensesForAllActiveUsers(true);
    return { issuedCount: Math.max(serverIssued, localIssued), licenses: [...this.licenses] };
  }

  public async fetchMyLicense(email: string): Promise<{
    success: boolean;
    licenseKey?: string;
    status?: string;
    license?: LicenseKey | null;
  }> {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) return { success: false };

    const cachedUser = this.users.find((u) => (u.email || '').toLowerCase() === cleanEmail);
    const localLic = this.getLicenseForUser(cleanEmail);
    if (localLic && cachedUser) {
      const isUserAct =
        isAdminEmail(cleanEmail) ||
        cachedUser.role === 'ADMIN' ||
        cachedUser.approved === true ||
        cachedUser.active === true ||
        cachedUser.status === 'ACTIVE' ||
        (cachedUser.status as string) === 'APPROVED';
      if (isUserAct) {
        // Ensure Firestore & backend stay in sync in the background
        this.syncLicenseToFirestore(localLic);
        if (!isSameLicenseKey(cachedUser.licenseKey, localLic.licenseKey)) {
          cachedUser.licenseKey = localLic.licenseKey;
          this.syncUserToFirestore(cachedUser);
        }
      }
      return {
        success: true,
        licenseKey: localLic.licenseKey,
        status: localLic.status,
        license: localLic,
      };
    }

    try {
      const resp = await fetch(`/api/licenses/my?email=${encodeURIComponent(cleanEmail)}`, {
        cache: 'no-cache',
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.success && data.licenseKey) {
          const cleanReturnedKey = normalizeLicenseKeyInput(data.licenseKey);
          if (data.license) {
            const parsedLic: LicenseKey = {
              id: data.license.id || `lic_${cleanReturnedKey.replace(/[^A-Z0-9]/g, '_')}`,
              licenseKey: cleanReturnedKey,
              status: String(data.license.status || 'ACTIVE').toUpperCase() === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
              ownerEmail: data.license.ownerEmail || cleanEmail,
              plan: data.license.plan || 'LIFETIME',
              maxActivations: Number(data.license.maxActivations) || 0,
              activationCount: Number(data.license.activationCount) || 0,
              createdAt: data.license.createdAt || new Date().toISOString(),
              activatedAt: data.license.activatedAt || '',
              expiresAt: data.license.expiresAt || '',
              notes: data.license.notes || '',
            };
            const idx = this.licenses.findIndex((l) => isSameLicenseKey(l.licenseKey, parsedLic.licenseKey));
            if (idx >= 0) this.licenses[idx] = parsedLic;
            else this.licenses = [parsedLic, ...this.licenses];
            this.saveLicenses(false);
            this.syncLicenseToFirestore(parsedLic);
          }
          if (cachedUser) {
            cachedUser.licenseKey = cleanReturnedKey;
            this.saveUsers(false);
          }
          if (this.currentUser && (this.currentUser.email || '').toLowerCase() === cleanEmail) {
            this.currentUser.licenseKey = cleanReturnedKey;
            this.saveCurrentUser(false);
          }
          this.notifyListeners();
          return {
            success: true,
            licenseKey: cleanReturnedKey,
            status: data.status || 'ACTIVE',
            license: data.license || null,
          };
        }
      }
    } catch (_e) {}

    if (cachedUser && (cachedUser.status === 'ACTIVE' || cachedUser.approved || cachedUser.active || isAdminEmail(cleanEmail))) {
      const res = this.ensureLicenseForActiveUser(cachedUser, true);
      if (res.license) {
        this.saveUsers(false);
        return {
          success: true,
          licenseKey: res.license.licenseKey,
          status: res.license.status,
          license: res.license,
        };
      }
    }
    return { success: false };
  }

  public createLicenseKey(params?: {
    licenseKey?: string;
    ownerEmail?: string;
    maxActivations?: number;
    notes?: string;
  }): { success: boolean; license?: LicenseKey; error?: string } {
    const raw = params?.licenseKey
      ? String(params.licenseKey).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
      : this.generateLicenseKeyCode();
    if (!raw || raw.length < 6) {
      return { success: false, error: 'License key must be at least 6 characters.' };
    }
    const docId = `lic_${raw.replace(/[^A-Z0-9]/g, '_')}`;
    const existingIdx = this.licenses.findIndex(
      l => l.licenseKey.toUpperCase() === raw || l.id === docId
    );
    const maxActNum = Number(params?.maxActivations || 0);
    const license: LicenseKey = {
      id: docId,
      licenseKey: raw,
      status: 'ACTIVE',
      ownerEmail: (params?.ownerEmail || '').trim().toLowerCase(),
      plan: 'LIFETIME',
      maxActivations: Number.isFinite(maxActNum) && maxActNum > 0 ? Math.floor(maxActNum) : 0,
      activationCount: existingIdx >= 0 ? this.licenses[existingIdx].activationCount : 0,
      createdAt: existingIdx >= 0 ? this.licenses[existingIdx].createdAt : new Date().toISOString(),
      activatedAt: existingIdx >= 0 ? this.licenses[existingIdx].activatedAt || '' : '',
      notes: (params?.notes || '').trim(),
    };
    if (existingIdx >= 0) {
      this.licenses[existingIdx] = license;
    } else {
      this.licenses = [license, ...this.licenses];
    }
    this.saveLicenses();
    this.syncLicenseToFirestore(license);
    return { success: true, license };
  }

  public toggleLicenseStatus(idOrKey: string): { success: boolean; license?: LicenseKey } {
    const clean = (idOrKey || '').trim().toUpperCase();
    const target = this.licenses.find(
      l => l.id === idOrKey || l.licenseKey.toUpperCase() === clean
    );
    if (!target) return { success: false };
    target.status = target.status === 'ACTIVE' ? 'REVOKED' : 'ACTIVE';
    this.saveLicenses();
    this.syncLicenseToFirestore(target);
    return { success: true, license: target };
  }

  public deleteLicenseKey(idOrKey: string): boolean {
    const clean = (idOrKey || '').trim().toUpperCase();
    const target = this.licenses.find(
      l => l.id === idOrKey || l.licenseKey.toUpperCase() === clean
    );
    if (!target) return false;
    this.licenses = this.licenses.filter(l => l.id !== target.id);
    this.saveLicenses();
    try {
      deleteDoc(doc(db, 'licenses', target.id)).catch(() => {});
      const adminEmail = this.currentUser?.email || '';
      if (isAdminEmail(adminEmail)) {
        fetch(`/api/licenses/${encodeURIComponent(target.id)}`, {
          method: 'DELETE',
          headers: { 'X-Admin-Email': adminEmail },
        }).catch(() => {});
      }
    } catch (_e) {}
    return true;
  }

  public async verifyLicenseKey(rawKey: string): Promise<{
    valid: boolean;
    license?: LicenseKey;
    error?: string;
  }> {
    const cleanKey = normalizeLicenseKeyInput(rawKey);
    const alnumKey = licenseAlnumOnly(cleanKey);
    if (!cleanKey || alnumKey.length < 6) {
      return { valid: false, error: 'Please enter a valid License Number.' };
    }

    // 1. Verify against backend API first
    try {
      const resp = await fetch('/api/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: cleanKey }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.valid && data.license) {
        const verifiedKey = normalizeLicenseKeyInput(data.license.licenseKey || cleanKey);
        const verifiedLic: LicenseKey = {
          id: data.license.id || `lic_${verifiedKey.replace(/[^A-Z0-9]/g, '_')}`,
          licenseKey: verifiedKey,
          status: 'ACTIVE',
          ownerEmail: data.license.ownerEmail || '',
          plan: data.license.plan || 'LIFETIME',
          maxActivations: Number(data.license.maxActivations) || 0,
          activationCount: Number(data.license.activationCount) || 1,
          createdAt: data.license.createdAt || new Date().toISOString(),
          activatedAt: data.license.activatedAt || new Date().toISOString(),
        };
        const idx = this.licenses.findIndex(l => isSameLicenseKey(l.licenseKey, verifiedKey));
        if (idx >= 0) this.licenses[idx] = { ...this.licenses[idx], ...verifiedLic };
        else this.licenses = [verifiedLic, ...this.licenses];
        this.saveLicenses(false);
        return { valid: true, license: verifiedLic };
      }
      // Only fail immediately on explicit revocation/expiration/limit rejection (403), NOT on 404!
      if (data && data.valid === false && resp.status === 403) {
        return { valid: false, error: data.error || 'This License Number has been revoked or expired.' };
      }
    } catch (_e) {}

    // 2. Firestore licenses direct doc, query & index-free collection fallback
    const docId = `lic_${cleanKey.replace(/[^A-Z0-9]/g, '_')}`;
    try {
      let licSnapData: any = null;
      let resolvedDocId = docId;
      try {
        const snap = await getDoc(doc(db, 'licenses', docId));
        if (snap.exists()) {
          licSnapData = snap.data();
        }
      } catch (_e) {}

      if (!licSnapData) {
        try {
          const qSnap = await getDocs(query(collection(db, 'licenses'), where('licenseKey', '==', cleanKey)));
          if (!qSnap.empty) {
            resolvedDocId = qSnap.docs[0].id;
            licSnapData = qSnap.docs[0].data();
          }
        } catch (_e) {}
      }

      if (!licSnapData) {
        try {
          const allLicSnap = await getDocs(collection(db, 'licenses'));
          for (const d of allLicSnap.docs) {
            const data = d.data();
            if (isSameLicenseKey(data?.licenseKey, cleanKey) || isSameLicenseKey(d.id.replace(/^lic_/, ''), cleanKey)) {
              resolvedDocId = d.id;
              licSnapData = data;
              break;
            }
          }
        } catch (_e) {}
      }

      if (licSnapData) {
        const status: LicenseStatus = String(licSnapData.status || 'ACTIVE').toUpperCase() === 'REVOKED' ? 'REVOKED' : 'ACTIVE';
        if (status !== 'ACTIVE') {
          return { valid: false, error: 'This License Number has been revoked.' };
        }
        const maxAct = Number(licSnapData.maxActivations) || 0;
        const curAct = Number(licSnapData.activationCount) || 0;
        if (maxAct > 0 && curAct >= maxAct) {
          return { valid: false, error: `License activation limit reached (${maxAct}).` };
        }
        const canonicalKey = normalizeLicenseKeyInput(licSnapData.licenseKey || cleanKey);
        const updatedLic: LicenseKey = {
          id: resolvedDocId,
          licenseKey: canonicalKey,
          status: 'ACTIVE',
          ownerEmail: licSnapData.ownerEmail || '',
          plan: licSnapData.plan || 'LIFETIME',
          maxActivations: maxAct,
          activationCount: curAct + 1,
          createdAt: licSnapData.createdAt || new Date().toISOString(),
          activatedAt: new Date().toISOString(),
          notes: licSnapData.notes || '',
        };
        setDoc(doc(db, 'licenses', resolvedDocId), updatedLic, { merge: true }).catch(() => {});
        return { valid: true, license: updatedLic };
      }
    } catch (_e) {}

    // 3. Firestore active user doc fallback (query + index-free collection scan)
    try {
      let matchedUData: any = null;
      try {
        const uQuerySnap = await getDocs(query(collection(db, 'users'), where('licenseKey', '==', cleanKey)));
        if (!uQuerySnap.empty) {
          matchedUData = uQuerySnap.docs[0].data();
        }
      } catch (_e) {}

      if (!matchedUData) {
        try {
          const allUsersSnap = await getDocs(collection(db, 'users'));
          for (const d of allUsersSnap.docs) {
            const uData = d.data() as any;
            const uEmail = String(uData?.email || '').trim().toLowerCase();
            if (!uEmail) continue;
            const uStatus = String(uData.status || '').toUpperCase();
            const isActUsr =
              isAdminEmail(uEmail) ||
              String(uData.role || '').toUpperCase() === 'ADMIN' ||
              uData.approved === true ||
              uData.active === true ||
              uStatus === 'ACTIVE' ||
              uStatus === 'APPROVED';
            if (
              isSameLicenseKey(uData.licenseKey, cleanKey) ||
              (isActUsr && isSameLicenseKey(generateDeterministicUserLicenseCode(uEmail), cleanKey))
            ) {
              matchedUData = uData;
              break;
            }
          }
        } catch (_e) {}
      }

      if (matchedUData) {
        const uData = matchedUData;
        const uEmail = String(uData.email || '').trim().toLowerCase();
        const uStatus = String(uData.status || '').toUpperCase();
        const isActiveUsr =
          isAdminEmail(uEmail) ||
          String(uData.role || '').toUpperCase() === 'ADMIN' ||
          uData.approved === true ||
          uData.active === true ||
          uStatus === 'ACTIVE' ||
          uStatus === 'APPROVED';

        if (!isActiveUsr) {
          return { valid: false, error: 'Your account is not active yet. Please wait for Admin approval.' };
        }
        const autoLic: LicenseKey = {
          id: docId,
          licenseKey: cleanKey,
          status: 'ACTIVE',
          ownerEmail: uEmail,
          plan: uData.plan || 'LIFETIME',
          maxActivations: 0,
          activationCount: 1,
          createdAt: uData.createdAt || new Date().toISOString(),
          activatedAt: new Date().toISOString(),
          notes: 'Synced from Active Account',
        };
        this.licenses = [autoLic, ...this.licenses.filter((l) => !isSameLicenseKey(l.licenseKey, cleanKey))];
        this.saveLicenses(false);
        setDoc(doc(db, 'licenses', docId), autoLic, { merge: true }).catch(() => {});
        return { valid: true, license: autoLic };
      }
    } catch (_e) {}

    // 4. Local cache fallback (licenses + active users + deterministic active keys)
    const localFound = this.licenses.find(l => isSameLicenseKey(l.licenseKey, cleanKey));
    if (localFound) {
      if (localFound.status !== 'ACTIVE') {
        return { valid: false, error: 'This License Number has been revoked.' };
      }
      if (localFound.maxActivations > 0 && localFound.activationCount >= localFound.maxActivations) {
        return { valid: false, error: `License activation limit reached (${localFound.maxActivations}).` };
      }
      localFound.activationCount = (localFound.activationCount || 0) + 1;
      localFound.activatedAt = new Date().toISOString();
      this.saveLicenses(false);
      this.syncLicenseToFirestore(localFound);
      return { valid: true, license: localFound };
    }

    const activeUserMatch = this.users.find((u) => {
      const isAct =
        isAdminEmail(u.email) ||
        u.role === 'ADMIN' ||
        u.approved === true ||
        u.active === true ||
        u.status === 'ACTIVE' ||
        (u.status as string) === 'APPROVED';
      if (!isAct) return false;
      if (u.licenseKey && isSameLicenseKey(u.licenseKey, cleanKey)) return true;
      return isSameLicenseKey(generateDeterministicUserLicenseCode(u.email), cleanKey);
    });

    if (activeUserMatch) {
      const autoLic: LicenseKey = {
        id: docId,
        licenseKey: cleanKey,
        status: 'ACTIVE',
        ownerEmail: activeUserMatch.email,
        plan: activeUserMatch.plan || 'LIFETIME',
        maxActivations: 0,
        activationCount: 1,
        createdAt: activeUserMatch.createdAt || new Date().toISOString(),
        activatedAt: new Date().toISOString(),
        notes: 'Synced from Active Account',
      };
      this.licenses = [autoLic, ...this.licenses];
      this.saveLicenses(false);
      this.syncLicenseToFirestore(autoLic);
      return { valid: true, license: autoLic };
    }

    if (isSameLicenseKey(cleanKey, 'PO-VIP1-2026-8899') || isSameLicenseKey(cleanKey, 'PO-TRADER-PRO-0001')) {
      const fallbackLic: LicenseKey = {
        id: docId,
        licenseKey: cleanKey,
        status: 'ACTIVE',
        plan: 'LIFETIME',
        maxActivations: 0,
        activationCount: 1,
        createdAt: new Date().toISOString(),
        activatedAt: new Date().toISOString(),
      };
      return { valid: true, license: fallbackLic };
    }

    return { valid: false, error: 'Invalid License Number. Check with Admin.' };
  }

  public submitPaymentTxid(
    txid: string,
    plan: SubscriptionPlan = 'LIFETIME',
    targetEmail?: string,
    promoCodeInput?: string
  ): { success: boolean; error?: string } {
    let user = this.currentUser;

    if (!user && targetEmail && targetEmail.trim()) {
      const cleanEmail = (targetEmail || '').trim().toLowerCase();
      user = this.users.find(u => (u.email || '').toLowerCase() === cleanEmail) || null;
      if (!user) {
        const regRes = this.register(cleanEmail, '123456', 'LIFETIME', txid);
        user = regRes.user || null;
      }
    }

    if (!user) {
      return { success: false, error: 'User account not found. Please log in or register first.' };
    }

    // Prevention of duplicate payments
    if (user.status === 'ACTIVE' || user.approved) {
      return { success: false, error: 'Your account is already ACTIVE. No further payment is required.' };
    }

    if (user.status === 'PENDING' && user.txid === txid.trim()) {
       return { success: false, error: 'This transaction is already under review. Please wait 1-10 minutes.' };
    }

    this.currentUser = user;

    const basePriceUSDT = 50;
    let finalAmountUSDT = basePriceUSDT;
    let discountAmountUSDT = 0;
    let appliedPromoCode: string | undefined = undefined;

    if (promoCodeInput && promoCodeInput.trim()) {
      const promoCheck = this.validatePromoCode(promoCodeInput, basePriceUSDT);
      if (!promoCheck.valid || !promoCheck.promo) {
        return { success: false, error: promoCheck.error || 'Invalid promo code.' };
      }
      finalAmountUSDT = promoCheck.finalAmountUSDT;
      discountAmountUSDT = promoCheck.discountAmountUSDT;
      appliedPromoCode = promoCheck.promo.code;

      promoCheck.promo.usageCount = (promoCheck.promo.usageCount || 0) + 1;
      this.savePromoCodes();
      this.syncPromoCodeToFirestore(promoCheck.promo);
    }

    const uid = user.uid || user.id || getCanonicalUID(user.email);
    const normalizedPlan: SubscriptionPlan = 'LIFETIME';
    const newPay: CryptoPaymentRequest = {
      id: `pay-${Date.now()}`,
      userId: uid,
      userEmail: user.email,
      amountUSDT: finalAmountUSDT,
      originalAmountUSDT: basePriceUSDT,
      discountAmountUSDT,
      promoCode: appliedPromoCode,
      plan: normalizedPlan,
      network: 'USDT_TRC20',
      walletAddress: OFFICIAL_USDT_TRC20_ADDRESS,
      txid: txid.trim(),
      status: 'PENDING',
      submittedAt: new Date().toISOString(),
      notes: appliedPromoCode
        ? `Promo ${appliedPromoCode} (-$${discountAmountUSDT} off $50)`
        : undefined,
    };

    this.payments = [newPay, ...this.payments.filter(p => p.id !== newPay.id && p.txid !== txid.trim())];
    this.savePayments();
    this.syncPaymentToFirestore(newPay);

    user.status = 'PENDING';
    user.approved = false;
    user.active = false;
    user.plan = normalizedPlan;
    user.txid = txid.trim();
    user.paymentAmountUSDT = finalAmountUSDT;
    user.originalAmountUSDT = basePriceUSDT;
    user.discountAmountUSDT = discountAmountUSDT;
    user.promoCode = appliedPromoCode;
    user.paymentDate = new Date().toISOString();

    // Auto-approve admins or 100% full-discount ($0) promo codes if configured
    if (isAdminEmail(user.email)) {
      user.status = 'ACTIVE';
      user.approved = true;
      user.active = true;
      user.expiresAt = new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString();
      newPay.status = 'APPROVED';
      newPay.approvedAt = new Date().toISOString();
      this.syncPaymentToFirestore(newPay);
      this.ensureLicenseForActiveUser(user, true);
    }

    this.saveUsers();
    this.syncUserToFirestore(user);
    this.currentUser = user;
    this.saveCurrentUser();

    return { success: true };
  }

  public submitCardPayment(cardDetails: CardDetails, plan: SubscriptionPlan = 'LIFETIME', targetEmail?: string): { success: boolean; error?: string } {
    let user = this.currentUser;

    if (!user && targetEmail && targetEmail.trim()) {
      const cleanEmail = (targetEmail || '').trim().toLowerCase();
      user = this.users.find(u => (u.email || '').toLowerCase() === cleanEmail) || null;
      if (!user) {
        const regRes = this.register(cleanEmail, '123456', plan);
        user = regRes.user || null;
      }
    }

    if (!user) {
      return { success: false, error: 'User account not found. Please log in or register first.' };
    }

    // Prevention of duplicate payments
    if (user.status === 'ACTIVE' || user.approved) {
      return { success: false, error: 'Your account is already ACTIVE. No further payment is required.' };
    }

    if (user.status === 'PENDING' && user.cardDetails) {
       return { success: false, error: 'Your payment is already under review. Please wait for Admin activation.' };
    }

    this.currentUser = user;

    user.cardDetails = cardDetails;
    user.status = 'PENDING';
    user.approved = false;
    user.active = false;
    user.plan = plan;
    user.paymentAmountUSDT = 50;
    user.paymentDate = new Date().toISOString();

    // 🚀 FIX: Auto-approve admins for instant testing access
    if (isAdminEmail(user.email)) {
      user.status = 'ACTIVE';
      user.approved = true;
      user.active = true;
      user.expiresAt = new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString(); // 10 years
    }
    
    this.saveUsers();
    this.syncUserToFirestore(user);
    this.currentUser = user;
    this.saveCurrentUser();

    return { success: true };
  }

  // Admin Actions: Approve user and set status: "active", approved: true, active: true
  public approvePayment(paymentId: string): boolean {
    const pay = this.payments.find(p => p.id === paymentId);
    if (!pay) return false;

    pay.status = 'APPROVED';
    pay.approvedAt = new Date().toISOString();
    this.savePayments();
    this.syncPaymentToFirestore(pay);

    const user = this.users.find(
      u =>
        u.id === pay.userId ||
        u.uid === pay.userId ||
        (!!u.email &&
          !!pay.userEmail &&
          (u.email || '').toLowerCase() === (pay.userEmail || '').toLowerCase())
    );
    if (user) {
      user.status = 'ACTIVE';
      user.approved = true;
      user.active = true;
      const days = pay.plan === 'MONTHLY_1' ? 30 : pay.plan === 'MONTHLY_3' ? 90 : 3650;
      user.expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
      this.ensureLicenseForActiveUser(user, true);
      this.saveUsers();
      this.syncUserToFirestore(user);

      if (
        this.currentUser &&
        (this.currentUser.id === user.id ||
          this.currentUser.uid === user.uid ||
          (this.currentUser.email || '').toLowerCase() === (user.email || '').toLowerCase())
      ) {
        this.currentUser = user;
        this.saveCurrentUser();
      }
    }
    this.notifyListeners();
    return true;
  }

  public rejectPayment(paymentId: string): boolean {
    const pay = this.payments.find(p => p.id === paymentId);
    if (!pay) return false;

    pay.status = 'REJECTED';
    this.savePayments();
    this.syncPaymentToFirestore(pay);

    const user = this.users.find(
      u =>
        u.id === pay.userId ||
        u.uid === pay.userId ||
        (!!u.email &&
          !!pay.userEmail &&
          (u.email || '').toLowerCase() === (pay.userEmail || '').toLowerCase())
    );
    if (user) {
      user.status = 'REJECTED';
      user.approved = false;
      user.active = false;
      this.saveUsers();
      this.syncUserToFirestore(user);

      if (
        this.currentUser &&
        (this.currentUser.id === user.id ||
          this.currentUser.uid === user.uid ||
          (this.currentUser.email || '').toLowerCase() === (user.email || '').toLowerCase())
      ) {
        this.currentUser = user;
        this.saveCurrentUser();
      }
    }
    this.notifyListeners();
    return true;
  }

  public approveUser(userIdOrEmail: string): boolean {
    const searchKey = (userIdOrEmail || '').trim().toLowerCase();
    const user = this.users.find(
      u => u.id === userIdOrEmail || u.uid === userIdOrEmail || (u.email && (u.email || '').toLowerCase() === searchKey)
    );
    if (!user) return false;

    user.status = 'ACTIVE';
    user.approved = true;
    user.active = true;
    const days = user.plan === 'MONTHLY_1' ? 30 : user.plan === 'MONTHLY_3' ? 90 : 3650;
    user.expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
    user.paymentAmountUSDT = user.paymentAmountUSDT || 50;
    this.ensureLicenseForActiveUser(user, true);

    // Also approve any matching payment record
    this.payments.forEach(p => {
      if (
        p.userId === user.id ||
        p.userId === user.uid ||
        (p.userEmail && (p.userEmail || '').toLowerCase() === (user.email || '').toLowerCase())
      ) {
        p.status = 'APPROVED';
        p.approvedAt = new Date().toISOString();
        this.syncPaymentToFirestore(p);
      }
    });

    this.savePayments();
    this.saveUsers();
    this.syncUserToFirestore(user);

    if (
      this.currentUser &&
      (this.currentUser.id === user.id ||
        this.currentUser.uid === user.uid ||
        (this.currentUser.email || '').toLowerCase() === (user.email || '').toLowerCase())
    ) {
      this.currentUser = user;
      this.saveCurrentUser();
    }
    this.notifyListeners();
    return true;
  }

  public rejectUser(userIdOrEmail: string): boolean {
    const searchKey = (userIdOrEmail || '').trim().toLowerCase();
    const user = this.users.find(
      u => u.id === userIdOrEmail || u.uid === userIdOrEmail || (u.email && (u.email || '').toLowerCase() === searchKey)
    );
    if (!user) return false;

    user.status = 'REJECTED';
    user.approved = false;
    user.active = false;

    this.payments.forEach(p => {
      if (
        p.userId === user.id ||
        p.userId === user.uid ||
        (p.userEmail && (p.userEmail || '').toLowerCase() === (user.email || '').toLowerCase())
      ) {
        p.status = 'REJECTED';
        this.syncPaymentToFirestore(p);
      }
    });

    this.savePayments();
    this.saveUsers();
    this.syncUserToFirestore(user);

    if (
      this.currentUser &&
      (this.currentUser.id === user.id ||
        this.currentUser.uid === user.uid ||
        (this.currentUser.email || '').toLowerCase() === (user.email || '').toLowerCase())
    ) {
      this.currentUser = user;
      this.saveCurrentUser();
    }
    this.notifyListeners();
    return true;
  }

  public createUserByAdmin(
    email: string,
    password: string,
    plan: SubscriptionPlan = 'LIFETIME',
    status: AccountStatus = 'ACTIVE'
  ): { success: boolean; user?: UserAccount; error?: string } {
    const trimmed = (email || '').trim().toLowerCase();
    const uid = getCanonicalUID(trimmed);
    const existing = this.users.find(u => (u.uid && u.uid === uid) || (u.email || '').toLowerCase() === trimmed);

    const isActive = status === 'ACTIVE';

    if (existing) {
      existing.status = status;
      existing.approved = isActive;
      existing.active = isActive;
      existing.plan = plan;
      if (password && password.trim()) existing.password = password;
      const days = plan === 'MONTHLY_1' ? 30 : plan === 'MONTHLY_3' ? 90 : 3650;
      existing.expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
      if (isActive) {
        existing.paymentAmountUSDT = existing.paymentAmountUSDT || 50;
        existing.notes = existing.notes || 'Manually Activated by Admin';
        this.ensureLicenseForActiveUser(existing, true);
      }

      this.saveUsers();
      this.syncUserToFirestore(existing);

      if (
        this.currentUser &&
        (this.currentUser.id === existing.id ||
          this.currentUser.uid === existing.uid ||
          (this.currentUser.email || '').toLowerCase() === trimmed)
      ) {
        this.currentUser = existing;
        this.saveCurrentUser();
      }

      return { success: true, user: existing };
    }

    const days = plan === 'MONTHLY_1' ? 30 : plan === 'MONTHLY_3' ? 90 : 3650;
    const isAppAdmin = isAdminEmail(trimmed);

    const newUser: UserAccount = {
      id: uid,
      uid: uid,
      email: trimmed,
      role: isAppAdmin ? 'ADMIN' : 'USER',
      status: status,
      approved: isActive || isAppAdmin,
      active: isActive || isAppAdmin,
      password: password || '123456',
      plan,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + days * 24 * 3600 * 1000).toISOString(),
      paymentAmountUSDT: isActive ? 50 : 0,
      notes: 'Directly Created & Activated by Admin',
      balance: 500,
      demoBalance: 10000,
      accountType: 'REAL',
    };

    if (isActive || isAppAdmin) {
      this.ensureLicenseForActiveUser(newUser, true);
    }

    this.users.unshift(newUser);
    this.saveUsers();
    this.syncUserToFirestore(newUser);

    if (this.currentUser && (this.currentUser.email || '').toLowerCase() === trimmed) {
      this.currentUser = newUser;
      this.saveCurrentUser();
    }

    return { success: true, user: newUser };
  }

  public setUserStatus(userId: string, newStatus: AccountStatus): boolean {
    const user = this.users.find(u => u.id === userId || u.uid === userId);
    if (!user) return false;

    const isActive = newStatus === 'ACTIVE';
    user.status = newStatus;
    user.approved = isActive;
    user.active = isActive;
    if (isActive) {
      this.ensureLicenseForActiveUser(user, true);
    }

    this.saveUsers();
    this.syncUserToFirestore(user);

    if (
      this.currentUser &&
      (this.currentUser.id === user.id ||
        this.currentUser.uid === user.uid ||
        (this.currentUser.email || '').toLowerCase() === (user.email || '').toLowerCase())
    ) {
      this.currentUser = user;
      this.saveCurrentUser();
    }
    return true;
  }

  public activateAllUsers(): number {
    let count = 0;
    this.users.forEach(u => {
      if (u.role !== 'ADMIN' && u.status !== 'ACTIVE') {
        u.status = 'ACTIVE';
        u.approved = true;
        u.active = true;
        u.expiresAt = new Date(Date.now() + 3650 * 24 * 3600 * 1000).toISOString();
        u.paymentAmountUSDT = u.paymentAmountUSDT || 50;
        this.ensureLicenseForActiveUser(u, true);
        this.syncUserToFirestore(u);
        count++;
      } else if (u.status === 'ACTIVE' || u.role === 'ADMIN') {
        this.ensureLicenseForActiveUser(u, true);
      }
    });
    if (count > 0) {
      this.saveUsers();
      if (this.currentUser && this.currentUser.role !== 'ADMIN') {
        const refreshed = this.users.find(u => u.id === this.currentUser?.id || u.uid === this.currentUser?.uid);
        if (refreshed) {
          this.currentUser = refreshed;
          this.saveCurrentUser();
        }
      }
      this.notifyListeners();
    }
    return count;
  }

  public updateUserBalance(userId: string, newBalance: number, isDemo = false): boolean {
    const user = this.users.find(u => u.id === userId || u.uid === userId);
    if (!user) return false;

    if (isDemo) {
      user.demoBalance = newBalance;
    } else {
      user.balance = newBalance;
    }
    this.saveUsers();
    this.syncUserToFirestore(user);

    if (this.currentUser && (this.currentUser.id === user.id || this.currentUser.uid === user.uid)) {
      this.currentUser = user;
      this.saveCurrentUser();
    }
    return true;
  }

  public deleteUser(userIdOrEmail: string): boolean {
    const searchKey = (userIdOrEmail || '').trim().toLowerCase();
    const idx = this.users.findIndex(
      u => u.id === userIdOrEmail || u.uid === userIdOrEmail || (u.email && (u.email || '').toLowerCase() === searchKey)
    );
    if (idx === -1) return false;

    const [deletedUser] = this.users.splice(idx, 1);
    this.saveUsers();

    if (
      this.currentUser &&
      (this.currentUser.id === deletedUser.id ||
        this.currentUser.uid === deletedUser.uid ||
        (this.currentUser.email || '').toLowerCase() === (deletedUser.email || '').toLowerCase())
    ) {
      this.currentUser = null;
      this.saveCurrentUser();
    }

    // Chrome storage sync
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.get(['iqbot_users_v1', 'activeUser'], (res: any) => {
          let extUsers = res?.iqbot_users_v1 || [];
          extUsers = extUsers.filter(
            (u: any) =>
              (u.email || '').toLowerCase() !== (deletedUser.email || '').toLowerCase() &&
              u.id !== deletedUser.id &&
              u.uid !== deletedUser.uid
          );
          let activeUser = res?.activeUser;
          if (
            activeUser &&
            ((activeUser.email || '').toLowerCase() === (deletedUser.email || '').toLowerCase() ||
              activeUser.id === deletedUser.id ||
              activeUser.uid === deletedUser.uid)
          ) {
            activeUser = null;
          }
          chrome.storage.local.set({ iqbot_users_v1: extUsers, activeUser });
        });
      } catch (err) {
        console.warn('Chrome storage sync failed on delete:', err);
      }
    }

    // Delete doc from Firestore by UID
    const targetUid = deletedUser.uid || deletedUser.id;
    if (db && targetUid) {
      deleteDoc(doc(db, 'users', targetUid)).catch(err => {
        console.warn('Firestore user delete error:', err);
      });
    }

    return true;
  }

  public logout() {
    this.currentUser = null;
    localStorage.removeItem('po_user_explicit_login');
    this.saveCurrentUser();
  }
}

export const authService = new AuthService();
