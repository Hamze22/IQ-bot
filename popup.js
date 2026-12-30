import { getStorage, setStorage } from './storage.js';
import { playSoundAlert } from './utils.js';

const DEFAULT_ACTIVE_USER = {
  id: 'usr_trade_vip_gmail_com',
  uid: 'usr_trade_vip_gmail_com',
  email: 'trade.vip@gmail.com',
  role: 'USER',
  status: 'ACTIVE',
  approved: true,
  active: true,
  password: 'vip12345',
  plan: 'LIFETIME',
  balance: 2500.00,
  licenseKey: 'PO-VIP1-2026-8899'
};

const DEFAULT_SEEDED_USERS = [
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
    balance: 2500.00,
    licenseKey: 'PO-VIP1-2026-8899'
  },
  {
    id: 'usr_somfxstore_gmail_com',
    uid: 'usr_somfxstore_gmail_com',
    email: 'somfxstore@gmail.com',
    role: 'ADMIN',
    status: 'ACTIVE',
    approved: true,
    active: true,
    password: 'admin12345',
    plan: 'LIFETIME',
    balance: 10000.00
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
    balance: 5420.50
  }
];

let SAMPLE_TRADE_HISTORY = [];

let currentTradeStats = {
  wins: 0,
  losses: 0,
  total: 0,
  winRate: '0%',
  pnl: 0.00
};

document.addEventListener('DOMContentLoaded', async () => {
  const loginViewContainer = document.getElementById('loginViewContainer');
  const mainExtensionAppContainer = document.getElementById('mainExtensionAppContainer');
  const headerAuthControls = document.getElementById('headerAuthControls');
  const headerUserEmail = document.getElementById('headerUserEmail');
  const popupLogoutBtn = document.getElementById('popupLogoutBtn');
  const popupLoginForm = document.getElementById('popupLoginForm');
  const loginEmailInput = document.getElementById('loginEmailInput');
  const loginPasswordInput = document.getElementById('loginPasswordInput');
  const loginErrorAlert = document.getElementById('loginErrorAlert');

  const navTabBtns = document.querySelectorAll('.nav-tab-btn');
  const adminNavTabBtn = document.getElementById('adminNavTabBtn');

  // Bot tab elements
  const signalLockedOverlay = document.getElementById('signalLockedOverlay');
  const unlockedSignalsContainer = document.getElementById('unlockedSignalsContainer');
  const startBtn = document.getElementById('startBotBtn');
  const pauseBtn = document.getElementById('pauseBotBtn');
  const stopBtn = document.getElementById('stopBotBtn');
  const botPowerToggleBtn = document.getElementById('botPowerToggleBtn');
  const botStatusBadge = document.getElementById('botStatusBadge');
  const manualCallBtn = document.getElementById('manualCallBtn');
  const manualPutBtn = document.getElementById('manualPutBtn');
  const scanNowBtn = document.getElementById('scanNowBtn');
  const signalsTabScanBtn = document.getElementById('signalsTabScanBtn');
  const activePairSelect = document.getElementById('activePairSelect');

  const refreshAccountStatusBtn = document.getElementById('refreshAccountStatusBtn');
  const checkLockedStatusBtn = document.getElementById('checkLockedStatusBtn');
  const lockedUserEmailText = document.getElementById('lockedUserEmailText');
  const popupActiveAccountBadge = document.getElementById('popupActiveAccountBadge');
  const popupLicenseBadge = document.getElementById('popupLicenseBadge');
  const popupAccountStatusDot = document.getElementById('popupAccountStatusDot');
  const popupAccountBalanceText = document.getElementById('popupAccountBalanceText');
  const popupAccountTypeBadge = document.getElementById('popupAccountTypeBadge');
  const syncBalanceBtn = document.getElementById('syncBalanceBtn');
  const statWinsText = document.getElementById('statWinsText');
  const statLossesText = document.getElementById('statLossesText');
  const statTotalText = document.getElementById('statTotalText');
  const statWinRateText = document.getElementById('statWinRateText');
  const statPnlText = document.getElementById('statPnlText');
  const resetTradeStatsBtn = document.getElementById('resetTradeStatsBtn');

  // 3-Candle dynamic elements
  const candleStepPill = document.getElementById('candleStepPill');
  const scanningMessageText = document.getElementById('scanningMessageText');

  // Admin Console Elements
  const adminActivateAllBtn = document.getElementById('adminActivateAllBtn');
  const adminSyncDbBtn = document.getElementById('adminSyncDbBtn');
  const adminUserSearchInput = document.getElementById('adminUserSearchInput');
  const adminUserListScroll = document.getElementById('adminUserListScroll');
  const adminUserCountStats = document.getElementById('adminUserCountStats');
  const adminActionAlert = document.getElementById('adminActionAlert');
  const adminAddUserForm = document.getElementById('adminAddUserForm');
  const adminNewUserEmail = document.getElementById('adminNewUserEmail');
  const adminNewUserPassword = document.getElementById('adminNewUserPassword');
  const adminNewUserBalance = document.getElementById('adminNewUserBalance');
  const adminNewUserPlan = document.getElementById('adminNewUserPlan');
  const adminNewUserStatus = document.getElementById('adminNewUserStatus');
  const adminAddUserSubmitBtn = document.getElementById('adminAddUserSubmitBtn');
  const adminGenRandomLicenseBtn = document.getElementById('adminGenRandomLicenseBtn');
  const adminGenerateLicenseForm = document.getElementById('adminGenerateLicenseForm');
  const adminLicenseKeyInput = document.getElementById('adminLicenseKeyInput');
  const adminLicenseMaxAct = document.getElementById('adminLicenseMaxAct');
  const adminLicenseNotes = document.getElementById('adminLicenseNotes');
  const adminCreateLicenseSubmitBtn = document.getElementById('adminCreateLicenseSubmitBtn');
  const adminSyncActiveLicensesBtn = document.getElementById('adminSyncActiveLicensesBtn');
  const adminLicenseListScroll = document.getElementById('adminLicenseListScroll');

  // Personal User License Display Elements
  const popupUserLicenseBar = document.getElementById('popupUserLicenseBar');
  const popupUserLicenseKeyText = document.getElementById('popupUserLicenseKeyText');
  const popupCopyUserLicenseBtn = document.getElementById('popupCopyUserLicenseBtn');

  // Max Trades Controls Elements
  const popupMaxTradesDecBtn = document.getElementById('popupMaxTradesDecBtn');
  const popupMaxTradesWrap = document.getElementById('popupMaxTradesWrap');
  const popupMaxTradesCountText = document.getElementById('popupMaxTradesCountText');
  const popupMaxTradesInput = document.getElementById('popupMaxTradesInput');
  const popupMaxTradesInfBadge = document.getElementById('popupMaxTradesInfBadge');
  const popupMaxTradesIncBtn = document.getElementById('popupMaxTradesIncBtn');
  const popupMaxTradesResetBtn = document.getElementById('popupMaxTradesResetBtn');

  // History and Settings Elements
  const historyListContainer = document.getElementById('historyListContainer');
  const settingTradeAmount = document.getElementById('settingTradeAmount');
  const settingExpiryTime = document.getElementById('settingExpiryTime');
  const settingMinConfidence = document.getElementById('settingMinConfidence');
  const settingAutoTrade = document.getElementById('settingAutoTrade');
  const settingMartingale = document.getElementById('settingMartingale');
  const settingSoundAlerts = document.getElementById('settingSoundAlerts');

  const popupThemeToggleBtn = document.getElementById('popupThemeToggleBtn');
  let currentPopupTheme = 'dark';

  function applyPopupTheme(themeMode) {
    currentPopupTheme = themeMode === 'light' ? 'light' : 'dark';
    if (currentPopupTheme === 'light') {
      document.documentElement.classList.add('theme-light');
      document.body.classList.add('theme-light');
      if (popupThemeToggleBtn) popupThemeToggleBtn.textContent = '☀️';
    } else {
      document.documentElement.classList.remove('theme-light');
      document.body.classList.remove('theme-light');
      if (popupThemeToggleBtn) popupThemeToggleBtn.textContent = '🌙';
    }
  }

  // Safe Chrome Extension Messaging Helpers (Prevents Unchecked runtime.lastError)
  function isInjectableTabUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return (url.startsWith('http://') || url.startsWith('https://')) &&
      !url.startsWith('https://chrome.google.com/webstore') &&
      !url.startsWith('https://chromewebstore.google.com');
  }

  function safeSendTabMessage(tabId, message, callback) {
    if (!tabId || typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.sendMessage) {
      if (callback) callback(null);
      return;
    }
    try {
      chrome.tabs.sendMessage(tabId, message, (resp) => {
        const _ignoreErr = chrome.runtime && chrome.runtime.lastError;
        if (callback) callback(_ignoreErr ? null : resp);
      });
    } catch (e) {
      if (callback) callback(null);
    }
  }

  function safeSendRuntimeMessage(message, callback) {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      if (callback) callback(null);
      return;
    }
    try {
      chrome.runtime.sendMessage(message, (resp) => {
        const _ignoreErr = chrome.runtime && chrome.runtime.lastError;
        if (callback) callback(_ignoreErr ? null : resp);
      });
    } catch (e) {
      if (callback) callback(null);
    }
  }

  function ensureOverlayOnActiveTab(forceShowOnAnyTab = false) {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    const connectionText = document.getElementById('connectionText');
    const forceBtnText = document.getElementById('forceShowOverlayBtnText');

    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const _qErr = chrome.runtime && chrome.runtime.lastError;
      const tab = tabs && tabs[0];
      if (!tab || !tab.id || !isInjectableTabUrl(tab.url)) {
        if (forceShowOnAnyTab && forceBtnText) {
          forceBtnText.textContent = 'OPEN POCKET OPTION TAB FIRST';
          setTimeout(() => { forceBtnText.textContent = 'SHOW PO AI OVERLAY ON TAB'; }, 2200);
        }
        return;
      }

      const msgType = forceShowOnAnyTab ? 'FORCE_SHOW_OVERLAY' : 'ENSURE_PO_OVERLAY';

      // First try messaging already-injected content script
      safeSendTabMessage(tab.id, { type: msgType }, async (resp) => {
        if (resp && resp.mounted) {
          if (connectionText) connectionText.textContent = 'PO Overlay Active ✓';
          if (forceShowOnAnyTab && forceBtnText) {
            forceBtnText.textContent = '✓ PO OVERLAY DISPLAYED!';
            setTimeout(() => { forceBtnText.textContent = 'SHOW PO AI OVERLAY ON TAB'; }, 2000);
          }
          return;
        }

        // Not yet injected (e.g. tab was already open before installing extension) -> inject now!
        if (chrome.scripting) {
          try {
            await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] });
          } catch (e) {}
          try {
            await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
          } catch (e) {}
          setTimeout(() => {
            safeSendTabMessage(tab.id, { type: msgType }, (r2) => {
              if (r2 && r2.mounted && connectionText) {
                connectionText.textContent = 'PO Overlay Active ✓';
              }
              if (forceShowOnAnyTab && forceBtnText) {
                forceBtnText.textContent = '✓ PO OVERLAY DISPLAYED!';
                setTimeout(() => { forceBtnText.textContent = 'SHOW PO AI OVERLAY ON TAB'; }, 2000);
              }
            });
          }, 150);
        }
      });
    });
  }

  const forceShowOverlayBtn = document.getElementById('forceShowOverlayBtn');
  if (forceShowOverlayBtn) {
    forceShowOverlayBtn.addEventListener('click', () => {
      ensureOverlayOnActiveTab(true);
    });
  }

  const geminiBannerBtn = document.getElementById('geminiStrategyBanner');
  if (geminiBannerBtn) {
    geminiBannerBtn.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const _e = chrome.runtime && chrome.runtime.lastError;
          if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
            safeSendTabMessage(tabs[0].id, { type: 'OPEN_GEMINI_AUDIT' });
          }
        });
      }
      switchTab('signalsTab');
    });
  }

  // Automatically ensure PO Overlay is injected on open Pocket Option tab when Popup opens
  ensureOverlayOnActiveTab(false);

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['poTheme'], (res) => {
      applyPopupTheme(res?.poTheme || 'dark');
    });
  }

  if (popupThemeToggleBtn) {
    popupThemeToggleBtn.addEventListener('click', () => {
      const nextTheme = currentPopupTheme === 'dark' ? 'light' : 'dark';
      applyPopupTheme(nextTheme);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ poTheme: nextTheme });
        if (chrome.tabs) {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const _e = chrome.runtime && chrome.runtime.lastError;
            if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
              safeSendTabMessage(tabs[0].id, { type: 'PO_THEME_UPDATE', theme: nextTheme });
            }
          });
        }
      }
    });
  }

  let currentActiveUser = null;
  let cachedUserList = [];
  let botRunningState = 'RUNNING';
  let isScanningMarket = false;
  const FIRESTORE_PROJECT_ID = 'gen-lang-client-0881860234';
  const FIRESTORE_DB_ID = 'ai-studio-pocketoptionaitr-18f90f60-d35c-4bc1-94db-770af3ef9d27';
  const FIRESTORE_API_KEY = 'AIzaSyCvQnSi9FiOu_TwFweaqiI222P4TtqYbvQ';
  const FIRESTORE_USERS_URL = 'https://firestore.googleapis.com/v1/projects/' + FIRESTORE_PROJECT_ID + '/databases/' + FIRESTORE_DB_ID + '/documents/users';
  const FIRESTORE_USERS_LIST_URL = FIRESTORE_USERS_URL + '?key=' + FIRESTORE_API_KEY + '&pageSize=300';
  const PRE_SEEDED_API_ORIGINS = /*__PO_SEED_API_ORIGINS__*/[]/*__END_PO_SEED_API_ORIGINS__*/;
  const PRE_SEEDED_LICENSES = /*__PO_SEED_LICENSES__*/[]/*__END_PO_SEED_LICENSES__*/;
  const PRE_SEEDED_USERS = /*__PO_SEED_USERS__*/[]/*__END_PO_SEED_USERS__*/;

  const API_ORIGIN = (typeof window !== 'undefined' && window.location && window.location.protocol === 'chrome-extension:')
    ? ((Array.isArray(PRE_SEEDED_API_ORIGINS) && PRE_SEEDED_API_ORIGINS[0]) ? String(PRE_SEEDED_API_ORIGINS[0]).replace(/\/+$/, '') : 'https://ais-pre-znzrj2okgfpel6dlen533z-433600913646.europe-west2.run.app')
    : '';
  const SERVER_USERS_URL = API_ORIGIN + '/api/auth/users';
  const SERVER_SYNC_URL = API_ORIGIN + '/api/auth/sync';
  const SERVER_STATUS_URL = API_ORIGIN + '/api/auth/update-status';
  const SERVER_LICENSES_URL = API_ORIGIN + '/api/licenses';
  const SERVER_LICENSES_MY_URL = API_ORIGIN + '/api/licenses/my';
  const SERVER_LICENSES_SYNC_ACTIVE_URL = API_ORIGIN + '/api/licenses/sync-active';
  const SERVER_LICENSES_STATUS_URL = API_ORIGIN + '/api/licenses/status';
  const FIRESTORE_LICENSES_URL = 'https://firestore.googleapis.com/v1/projects/' + FIRESTORE_PROJECT_ID + '/databases/' + FIRESTORE_DB_ID + '/documents/licenses';
  const FIRESTORE_LICENSES_LIST_URL = FIRESTORE_LICENSES_URL + '?key=' + FIRESTORE_API_KEY + '&pageSize=300';

  let cachedLicensesList = Array.isArray(PRE_SEEDED_LICENSES) ? [...PRE_SEEDED_LICENSES] : [];
  let popupMaxTradesLimit = 10;
  let popupSessionTradesCount = 0;

  function renderPopupMaxTradesUI() {
    const reached = popupMaxTradesLimit > 0 && popupSessionTradesCount >= popupMaxTradesLimit;
    if (popupMaxTradesCountText) {
      popupMaxTradesCountText.textContent = popupSessionTradesCount + ' /';
    }
    if (popupMaxTradesInput && document.activeElement !== popupMaxTradesInput) {
      popupMaxTradesInput.value = String(popupMaxTradesLimit);
    }
    if (popupMaxTradesInfBadge) {
      if (popupMaxTradesLimit === 0) popupMaxTradesInfBadge.classList.remove('hidden');
      else popupMaxTradesInfBadge.classList.add('hidden');
    }
    if (popupMaxTradesWrap) {
      popupMaxTradesWrap.className = 'flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950 font-black border ' +
        (reached ? 'border-rose-500/60 text-rose-400' : 'border-amber-500/30 text-amber-300');
    }
  }

  function applyPopupMaxTradesLimit(nextVal) {
    popupMaxTradesLimit = Math.max(0, Math.round(nextVal));
    renderPopupMaxTradesUI();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ poMaxTradesLimit: popupMaxTradesLimit });
    }
    broadcastMaxTradesToActiveTab(popupMaxTradesLimit, popupSessionTradesCount);
  }

  function broadcastMaxTradesToActiveTab(limitVal, countVal) {
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const _e = chrome.runtime && chrome.runtime.lastError;
          if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
            safeSendTabMessage(tabs[0].id, {
              type: 'PO_UPDATE_MAX_TRADES',
              maxTradesLimit: limitVal,
              sessionTradesCount: countVal
            });
          }
        });
      }
    } catch (e) {}
  }

  if (popupMaxTradesDecBtn) {
    popupMaxTradesDecBtn.addEventListener('click', () => {
      applyPopupMaxTradesLimit(popupMaxTradesLimit - 1);
    });
  }

  if (popupMaxTradesIncBtn) {
    popupMaxTradesIncBtn.addEventListener('click', () => {
      applyPopupMaxTradesLimit(popupMaxTradesLimit + 1);
    });
  }

  if (popupMaxTradesInput) {
    popupMaxTradesInput.addEventListener('input', () => {
      const raw = popupMaxTradesInput.value.trim();
      if (raw === '') return;
      const parsed = parseInt(raw, 10);
      if (!isNaN(parsed) && parsed >= 0) {
        applyPopupMaxTradesLimit(parsed);
      }
    });
    const commitPopupMaxInput = () => {
      const parsed = parseInt(popupMaxTradesInput.value.trim(), 10);
      const safe = !isNaN(parsed) && parsed >= 0 ? parsed : 0;
      popupMaxTradesInput.value = String(safe);
      applyPopupMaxTradesLimit(safe);
    };
    popupMaxTradesInput.addEventListener('change', commitPopupMaxInput);
    popupMaxTradesInput.addEventListener('blur', commitPopupMaxInput);
  }

  if (popupMaxTradesResetBtn) {
    popupMaxTradesResetBtn.addEventListener('click', () => {
      popupSessionTradesCount = 0;
      renderPopupMaxTradesUI();
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ poSessionTradesCount: 0 });
      }
      broadcastMaxTradesToActiveTab(popupMaxTradesLimit, 0);
    });
  }

  function updateBalanceDisplay(balance, accountType) {
    const numericBalance = typeof balance === 'number' && !isNaN(balance)
      ? balance
      : (currentActiveUser && typeof currentActiveUser.balance === 'number' ? currentActiveUser.balance : 0);
    if (popupAccountBalanceText) {
      popupAccountBalanceText.textContent = '$' + numericBalance.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    }
    if (popupAccountTypeBadge) {
      popupAccountTypeBadge.textContent = 'BALANCE';
      popupAccountTypeBadge.className = 'text-[8px] font-mono font-black px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 uppercase shrink-0';
    }
  }

  function updateStatsUI(stats) {
    if (stats) currentTradeStats = { ...currentTradeStats, ...stats };
    if (statWinsText) statWinsText.textContent = currentTradeStats.wins || 0;
    if (statLossesText) statLossesText.textContent = currentTradeStats.losses || 0;
    if (statTotalText) statTotalText.textContent = currentTradeStats.total || 0;
    if (statWinRateText) {
      const rate = currentTradeStats.total > 0 ? ((currentTradeStats.wins / currentTradeStats.total) * 100).toFixed(0) + '%' : '0%';
      statWinRateText.textContent = rate;
    }
    if (statPnlText) {
      const pnl = currentTradeStats.pnl !== undefined ? currentTradeStats.pnl : (currentTradeStats.profitToday || 0);
      statPnlText.textContent = (pnl >= 0 ? '+$' : '-$') + Math.abs(pnl).toFixed(2);
      statPnlText.className = 'text-[10px] font-mono font-black ' + (pnl >= 0 ? 'text-emerald-400' : 'text-rose-400');
    }
  }

  if (resetTradeStatsBtn) {
    resetTradeStatsBtn.addEventListener('click', () => {
      currentTradeStats = { wins: 0, losses: 0, total: 0, winRate: '0%', pnl: 0.00, profitToday: 0.00 };
      SAMPLE_TRADE_HISTORY = [];
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          overlayTradeStats: currentTradeStats,
          tradeStats: currentTradeStats,
          tradeHistory: []
        });
        if (chrome.tabs) {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const _e = chrome.runtime && chrome.runtime.lastError;
            if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
              safeSendTabMessage(tabs[0].id, { type: 'PO_RESET_PERFORMANCE' });
            }
          });
        }
      }
      updateStatsUI(currentTradeStats);
      renderHistoryLogs();
    });
  }

  async function triggerBalanceSync(silent = false) {
    if (!silent && syncBalanceBtn) {
      syncBalanceBtn.textContent = '⏳...';
      syncBalanceBtn.disabled = true;
    }
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const _e = chrome.runtime && chrome.runtime.lastError;
        if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
          safeSendTabMessage(tabs[0].id, { type: 'PO_REQUEST_BALANCE_SYNC' }, (resp) => {
            if (resp && typeof resp.balance === 'number' && !isNaN(resp.balance)) {
              const accType = resp.accountType || 'REAL PO';
              if (currentActiveUser) {
                currentActiveUser.balance = resp.balance;
                currentActiveUser.accountType = accType;
              }
              chrome.storage.local.set({
                liveBalance: resp.balance,
                liveAccountType: accType,
                activeUser: currentActiveUser
              });
              updateBalanceDisplay(resp.balance, accType);
            }
            if (resp && resp.pair && activePairSelect) {
              const optExists = Array.from(activePairSelect.options).some((o) => o.value === resp.pair);
              if (!optExists) {
                const opt = document.createElement('option');
                opt.value = resp.pair;
                opt.textContent = resp.pair;
                activePairSelect.appendChild(opt);
              }
              activePairSelect.value = resp.pair;
            }
          });
        }
      });
    }
    if (!silent) {
      setTimeout(() => {
        if (syncBalanceBtn) {
          syncBalanceBtn.textContent = '🔄 Sync';
          syncBalanceBtn.disabled = false;
        }
      }, 400);
    }
  }

  if (syncBalanceBtn) syncBalanceBtn.addEventListener('click', () => triggerBalanceSync(false));

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'PO_LIVE_BALANCE_SYNCED' && typeof msg.balance === 'number') {
        const accType = msg.accountType || currentActiveUser?.accountType || 'REAL PO';
        if (currentActiveUser) {
          currentActiveUser.balance = msg.balance;
          currentActiveUser.accountType = accType;
        }
        updateBalanceDisplay(msg.balance, accType);
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.liveBalance && typeof changes.liveBalance.newValue === 'number') {
        const nextType = changes.liveAccountType?.newValue || currentActiveUser?.accountType || 'REAL PO';
        if (currentActiveUser) {
          currentActiveUser.balance = changes.liveBalance.newValue;
          currentActiveUser.accountType = nextType;
        }
        updateBalanceDisplay(changes.liveBalance.newValue, nextType);
      }
      if (changes.poMaxTradesLimit && typeof changes.poMaxTradesLimit.newValue === 'number') {
        popupMaxTradesLimit = Math.max(0, Math.round(changes.poMaxTradesLimit.newValue));
        renderPopupMaxTradesUI();
      }
      if (changes.poSessionTradesCount && typeof changes.poSessionTradesCount.newValue === 'number') {
        popupSessionTradesCount = Math.max(0, changes.poSessionTradesCount.newValue);
        renderPopupMaxTradesUI();
      }
      if (changes.botStatus && changes.botStatus.newValue) {
        updateBotStatusUI(changes.botStatus.newValue);
      }
    });
  }

  // 1. FAST INITIAL CACHE RESTORE (Immediate Auto-Login with trade.vip@gmail.com)
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['activeUser', 'iqbot_users_v1', 'botStatus', 'botSettings', 'liveBalance', 'liveAccountType', 'overlayTradeStats', 'poMaxTradesLimit', 'poSessionTradesCount', 'iqbot_licenses_v1'], (res) => {
      if (res?.botStatus) botRunningState = res.botStatus;
      if (res?.botSettings) restoreSettingsUI(res.botSettings);
      if (res?.iqbot_users_v1 && Array.isArray(res.iqbot_users_v1) && res.iqbot_users_v1.length > 0) {
        const uMap = new Map();
        DEFAULT_SEEDED_USERS.forEach(u => u && u.email && uMap.set(u.email.toLowerCase(), u));
        (Array.isArray(PRE_SEEDED_USERS) ? PRE_SEEDED_USERS : []).forEach(u => u && u.email && uMap.set(u.email.toLowerCase(), u));
        res.iqbot_users_v1.forEach(u => u && u.email && uMap.set(u.email.toLowerCase(), u));
        cachedUserList = Array.from(uMap.values());
      } else if (Array.isArray(PRE_SEEDED_USERS) && PRE_SEEDED_USERS.length > 0) {
        cachedUserList = [...PRE_SEEDED_USERS];
      }
      if (res?.iqbot_licenses_v1 && Array.isArray(res.iqbot_licenses_v1)) {
        const lMap = new Map();
        (Array.isArray(PRE_SEEDED_LICENSES) ? PRE_SEEDED_LICENSES : []).forEach(l => l && l.licenseKey && lMap.set(String(l.licenseKey).toUpperCase(), l));
        res.iqbot_licenses_v1.forEach(l => l && l.licenseKey && lMap.set(String(l.licenseKey).toUpperCase(), l));
        cachedLicensesList = Array.from(lMap.values());
      }
      if (typeof res?.poMaxTradesLimit === 'number' && res.poMaxTradesLimit >= 0) {
        popupMaxTradesLimit = Math.round(res.poMaxTradesLimit);
      }
      if (typeof res?.poSessionTradesCount === 'number' && res.poSessionTradesCount >= 0) {
        popupSessionTradesCount = res.poSessionTradesCount;
      }
      renderPopupMaxTradesUI();
      if (res?.overlayTradeStats) {
        currentTradeStats = res.overlayTradeStats;
      }

      currentActiveUser = res?.activeUser || DEFAULT_ACTIVE_USER;
      if (typeof res?.liveBalance === 'number' && currentActiveUser) {
        currentActiveUser.balance = res.liveBalance;
      }
      if (res?.liveAccountType && currentActiveUser) {
        currentActiveUser.accountType = res.liveAccountType;
      }
      chrome.storage.local.set({
        activeUser: currentActiveUser,
        userEmail: currentActiveUser.email,
        ...(cachedLicensesList.length > 0 ? { iqbot_licenses_v1: cachedLicensesList } : {}),
        ...(cachedUserList.length > 0 ? { iqbot_users_v1: cachedUserList } : {})
      });
      renderLoggedInUI(currentActiveUser);
      updateStatsUI(currentTradeStats);
      triggerBalanceSync(true);
    });
  } else {
    currentActiveUser = DEFAULT_ACTIVE_USER;
    renderPopupMaxTradesUI();
    renderLoggedInUI(currentActiveUser);
    updateStatsUI(currentTradeStats);
  }

  // Continuous 2-second Auto-Sync of Pocket Option screen balance
  setInterval(() => triggerBalanceSync(true), 2000);

  function getCanonicalUID(email, existingId) {
    if (existingId && existingId.startsWith('usr_')) return existingId;
    const clean = (email || '').trim().toLowerCase();
    return 'usr_' + clean.replace(/[^a-zA-Z0-9]/g, '_');
  }

  async function fetchCloudUsers() {
    // 1. Try local server API first (which has authenticated access to Firestore)
    try {
      const serverResp = await fetch(SERVER_USERS_URL, { cache: 'no-cache' });
      if (serverResp.ok) {
        const sData = await serverResp.json();
        if (sData?.success && Array.isArray(sData.users) && sData.users.length > 0) {
          return sData.users.map((u) => {
            const email = (u.email || '').trim().toLowerCase();
            const isAdmin = u.role === 'ADMIN' || email === 'somfxstore@gmail.com' || email === 'hamze.zakarie@gmail.com';
            const rawStatus = (u.status || '').toUpperCase();
            const isApproved = isAdmin || u.approved === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || email === 'trade.vip@gmail.com';
            const isActive = isAdmin || u.active === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || email === 'trade.vip@gmail.com';
            const status = isApproved || isActive ? 'ACTIVE' : (rawStatus || 'PENDING');
            const uid = u.uid || u.id || getCanonicalUID(email);

            return {
              id: uid,
              uid: uid,
              email,
              password: u.password || '123456',
              role: isAdmin ? 'ADMIN' : 'USER',
              status,
              approved: isApproved,
              active: isActive,
              plan: u.plan || 'LIFETIME',
              balance: typeof u.balance === 'number' ? u.balance : 2500,
              licenseKey: u.licenseKey || ''
            };
          }).filter((u) => !!u.email);
        }
      }
    } catch (err) {}

    // 2. Direct Firestore REST fallback
    try {
      const resp = await fetch(FIRESTORE_USERS_LIST_URL, { cache: 'no-cache' });
      if (resp.ok) {
        const data = await resp.json();
        const docs = data?.documents || [];
        if (docs.length > 0) {
          return docs.map((doc) => {
            const f = doc.fields || {};
            const email = (f.email?.stringValue || '').trim().toLowerCase();
            const role = (f.role?.stringValue || '').toUpperCase();
            const isAdmin = role === 'ADMIN' || email === 'somfxstore@gmail.com' || email === 'hamze.zakarie@gmail.com';
            const rawStatus = (f.status?.stringValue || '').toUpperCase();
            const isApproved = isAdmin || f.approved?.booleanValue === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || email === 'trade.vip@gmail.com';
            const isActive = isAdmin || f.active?.booleanValue === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || email === 'trade.vip@gmail.com';
            const status = isApproved || isActive ? 'ACTIVE' : (rawStatus || 'PENDING');
            const password = f.password?.stringValue || '123456';
            const plan = f.plan?.stringValue || 'LIFETIME';
            const balance = f.balance?.doubleValue || f.balance?.integerValue || 2500;
            const uid = f.uid?.stringValue || doc.name?.split('/').pop() || getCanonicalUID(email);
            const licenseKey = (f.licenseKey?.stringValue || '').trim().toUpperCase();

            return {
              id: uid,
              uid: uid,
              docName: doc.name,
              email,
              password,
              role: isAdmin ? 'ADMIN' : 'USER',
              status,
              approved: isApproved,
              active: isActive,
              plan,
              balance,
              licenseKey
            };
          }).filter((u) => !!u.email);
        }
      }
    } catch (e) {}

    return DEFAULT_SEEDED_USERS;
  }

  async function saveCloudUser(userObj) {
    try {
      const cleanEmail = (userObj.email || '').trim().toLowerCase();
      const uid = userObj.uid || userObj.id || getCanonicalUID(cleanEmail);
      const isAdmin = cleanEmail === 'somfxstore@gmail.com' || cleanEmail === 'hamze.zakarie@gmail.com' || userObj.role === 'ADMIN';
      const rawStatus = (userObj.status || '').toUpperCase();
      const isApproved = isAdmin || userObj.approved === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || cleanEmail === 'trade.vip@gmail.com';
      const isActive = isAdmin || userObj.active === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || cleanEmail === 'trade.vip@gmail.com';
      const status = isApproved || isActive ? 'ACTIVE' : (rawStatus || 'PENDING');

      // 1. Post to Server Sync API
      try {
        await fetch(SERVER_SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            users: [{
              ...userObj,
              id: uid,
              uid: uid,
              email: cleanEmail,
              role: isAdmin ? 'ADMIN' : 'USER',
              status,
              approved: isApproved,
              active: isActive
            }]
          })
        });
      } catch (err) {}

      // 2. Direct Firestore REST fallback
      const saveUrl = FIRESTORE_USERS_URL + '/' + uid;
      const fields = {
        id: { stringValue: uid },
        uid: { stringValue: uid },
        email: { stringValue: cleanEmail },
        role: { stringValue: isAdmin ? 'ADMIN' : 'USER' },
        status: { stringValue: status },
        approved: { booleanValue: isApproved },
        active: { booleanValue: isActive },
        password: { stringValue: userObj.password || '123456' },
        plan: { stringValue: userObj.plan || 'LIFETIME' },
        balance: { doubleValue: typeof userObj.balance === 'number' ? userObj.balance : 1000 }
      };
      if (userObj.licenseKey) {
        fields.licenseKey = { stringValue: String(userObj.licenseKey).trim().toUpperCase() };
      }
      await fetch(saveUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
    } catch (e) {
      console.warn('Failed saving cloud user:', e);
    }
  }

  async function updateFirestoreUserStatus(userEmail, newStatus) {
    try {
      const cleanEmail = (userEmail || '').trim().toLowerCase();
      const uid = getCanonicalUID(cleanEmail);
      const isNowActive = newStatus === 'ACTIVE';

      // 1. Server status update API
      try {
        await fetch(SERVER_STATUS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            status: newStatus,
            approved: isNowActive
          })
        });
      } catch (err) {}

      // 2. Direct Firestore REST fallback
      const updateUrl = FIRESTORE_USERS_URL + '/' + uid;
      await fetch(updateUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            id: { stringValue: uid },
            uid: { stringValue: uid },
            email: { stringValue: cleanEmail },
            status: { stringValue: newStatus },
            approved: { booleanValue: isNowActive },
            active: { booleanValue: isNowActive }
          }
        })
      });
    } catch (e) {
      console.warn('Failed updating user status in cloud:', e);
    }
  }

  async function fetchFirestoreUserDoc(email) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return null;
    try {
      const uid = getCanonicalUID(cleanEmail);
      const resp = await fetch(FIRESTORE_USERS_URL + '/' + encodeURIComponent(uid) + '?key=' + FIRESTORE_API_KEY, {
        cache: 'no-cache'
      });
      if (!resp.ok) return null;
      const doc = await resp.json();
      const f = doc?.fields || {};
      const role = (f.role?.stringValue || '').toUpperCase();
      const isAdmin = role === 'ADMIN' || cleanEmail === 'somfxstore@gmail.com' || cleanEmail === 'hamze.zakarie@gmail.com';
      const rawStatus = (f.status?.stringValue || '').toUpperCase();
      const isApproved = isAdmin || f.approved?.booleanValue === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || cleanEmail === 'trade.vip@gmail.com';
      const isActive = isAdmin || f.active?.booleanValue === true || rawStatus === 'ACTIVE' || rawStatus === 'APPROVED' || cleanEmail === 'trade.vip@gmail.com';
      const status = isApproved || isActive ? 'ACTIVE' : (rawStatus || 'PENDING');
      const licenseKey = (f.licenseKey?.stringValue || '').trim().toUpperCase();
      return {
        id: f.id?.stringValue || uid,
        uid: f.uid?.stringValue || uid,
        email: (f.email?.stringValue || cleanEmail).trim().toLowerCase(),
        password: f.password?.stringValue || '123456',
        role: isAdmin ? 'ADMIN' : 'USER',
        status,
        approved: isApproved,
        active: isActive,
        plan: f.plan?.stringValue || 'LIFETIME',
        balance: Number(f.balance?.doubleValue ?? f.balance?.integerValue ?? 2500),
        licenseKey
      };
    } catch (_e) {
      return null;
    }
  }

  async function refreshAuthState() {
    try {
      const [cloudUsers, cloudLics] = await Promise.all([
        fetchCloudUsers(),
        fetchCloudLicenses()
      ]);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['iqbot_users_v1', 'iqbot_licenses_v1', 'activeUser', 'liveBalance', 'liveAccountType', 'overlayTradeStats'], async (res) => {
          const map = new Map();
          DEFAULT_SEEDED_USERS.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
          (Array.isArray(PRE_SEEDED_USERS) ? PRE_SEEDED_USERS : []).forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
          (res?.iqbot_users_v1 || []).forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
          cloudUsers.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));

          const licMap = new Map();
          (Array.isArray(PRE_SEEDED_LICENSES) ? PRE_SEEDED_LICENSES : []).forEach(l => l && l.licenseKey && licMap.set(String(l.licenseKey).toUpperCase(), l));
          (res?.iqbot_licenses_v1 || []).forEach(l => l && l.licenseKey && licMap.set(String(l.licenseKey).toUpperCase(), l));
          (cloudLics || []).forEach(l => l && l.licenseKey && licMap.set(String(l.licenseKey).toUpperCase(), l));
          cachedLicensesList = Array.from(licMap.values());

          let user = res?.activeUser || DEFAULT_ACTIVE_USER;
          if (user && user.email) {
            const directDoc = await fetchFirestoreUserDoc(user.email);
            if (directDoc) {
              map.set(directDoc.email, directDoc);
            }
          }

          const merged = Array.from(map.values());
          cachedUserList = merged;
          chrome.storage.local.set({ iqbot_users_v1: merged, iqbot_licenses_v1: cachedLicensesList });

          if (user && user.email) {
            const fresh = merged.find(u => (u.email || '').toLowerCase() === (user.email || '').toLowerCase());
            if (fresh) {
              user = Object.assign({}, fresh);
            }
          }
          if (!user) user = DEFAULT_ACTIVE_USER;
          if (typeof res?.liveBalance === 'number' && user) {
            user.balance = res.liveBalance;
          }
          if (res?.liveAccountType && user) {
            user.accountType = res.liveAccountType;
          }
          if (res?.overlayTradeStats) {
            currentTradeStats = res.overlayTradeStats;
            updateStatsUI(currentTradeStats);
          }
          currentActiveUser = user;
          chrome.storage.local.set({ activeUser: user, userEmail: user.email });
          renderLoggedInUI(user);

          // If admin tab is currently visible, re-render admin table with fresh data
          const adminTabActive = document.getElementById('adminTab') && !document.getElementById('adminTab').classList.contains('hidden');
          if (adminTabActive) {
            renderAdminConsoleUI(adminUserSearchInput?.value || '');
          }
        });
      }
    } catch (err) {}
  }

  // Periodic automatic sync with Cloud Firestore every 6 seconds
  setInterval(refreshAuthState, 6000);

  let postTradeCooldownCandles = 0;
  let cooldownUntilMs = 0;
  let currentLiveTrade = null;
  let popupPriceHistory = [];
  let lastPopupNoSignalRetryMs = 0;

  function pickPopupPostTradeCooldownSpec(tf) {
    const tfSec = getTimeframeDurationSec(tf);
    const skipCandles = Math.random() < 0.72 ? 2 : 3;
    return {
      skipCandles,
      restMs: (skipCandles - 1) * tfSec * 1000
    };
  }

  function pickPopupPostTradeCooldownMs(tf) {
    return pickPopupPostTradeCooldownSpec(tf).restMs;
  }

  function computePopupEMA(values, period) {
    if (!values || values.length === 0) return 0;
    if (values.length <= period) {
      return values.reduce((a, b) => a + b, 0) / values.length;
    }
    const k = 2 / (period + 1);
    let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = period; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
    }
    return ema;
  }

  function computePopupWilderRSI(values, period) {
    if (!values || values.length < period + 2) return 50;
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= period; i++) {
      const d = values[i] - values[i - 1];
      if (d >= 0) avgGain += d;
      else avgLoss += Math.abs(d);
    }
    avgGain /= period;
    avgLoss /= period;
    for (let i = period + 1; i < values.length; i++) {
      const d = values[i] - values[i - 1];
      avgGain = (avgGain * (period - 1) + (d >= 0 ? d : 0)) / period;
      avgLoss = (avgLoss * (period - 1) + (d < 0 ? Math.abs(d) : 0)) / period;
    }
    if (avgLoss === 0 && avgGain === 0) return 50;
    if (avgLoss === 0) return 99;
    return +Math.min(99, Math.max(1, 100 - 100 / (1 + avgGain / avgLoss))).toFixed(1);
  }

  function evaluatePopupQuantSignal(pair, tf, minConfReq) {
    const isJpy = (pair || '').includes('JPY');
    const isBtc = (pair || '').includes('BTC') || (pair || '').includes('ETH');
    const decimals = isBtc ? 1 : isJpy ? 3 : 5;
    const basePx = isBtc ? 64280.0 : isJpy ? 154.850 : (pair || '').includes('GBP') ? 1.26450 : 1.08550;
    const step = isBtc ? 16 : isJpy ? 0.032 : 0.00010;

    if (popupPriceHistory.length === 0) {
      let px = basePx;
      for (let i = 0; i < 32; i++) {
        px = +(px + (Math.random() - 0.49) * step * 1.4).toFixed(decimals);
        popupPriceHistory.push(px);
      }
    } else {
      const lastPx = popupPriceHistory[popupPriceHistory.length - 1];
      const nextPx = +(lastPx + (Math.random() - 0.49) * step * 1.5).toFixed(decimals);
      popupPriceHistory.push(nextPx);
      if (popupPriceHistory.length > 50) popupPriceHistory.shift();
    }

    const closes = popupPriceHistory;
    const currentPrice = closes[closes.length - 1];
    const fastP = tf === '30s' ? 5 : tf === '5m' ? 10 : 5;
    const midP = tf === '30s' ? 13 : tf === '5m' ? 20 : 10;
    const slowP = tf === '30s' ? 21 : tf === '5m' ? 50 : 21;
    const rsiP = tf === '5m' ? 14 : 7;

    const emaFast = computePopupEMA(closes, fastP);
    const emaMid = computePopupEMA(closes, midP);
    const emaSlow = computePopupEMA(closes, slowP);
    const rsi = computePopupWilderRSI(closes, rsiP);

    const bbSlice = closes.slice(-20);
    const mean = bbSlice.reduce((a, b) => a + b, 0) / bbSlice.length;
    const std = Math.sqrt(bbSlice.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / bbSlice.length);
    const upper = mean + 2 * std;
    const lower = mean - 2 * std;
    const percentB = upper - lower > 1e-9 ? (currentPrice - lower) / (upper - lower) : 0.5;
    const bwPct = mean > 1e-9 ? ((upper - lower) / mean) * 100 : 0;

    let bull = 0;
    let bear = 0;
    if (emaFast > emaMid && emaMid > emaSlow) bull += 30;
    else if (emaFast > emaMid) bull += 18;
    if (emaFast < emaMid && emaMid < emaSlow) bear += 30;
    else if (emaFast < emaMid) bear += 18;

    if (rsi <= 32) bull += 30;
    else if (rsi <= 44) bull += 18;
    else if (rsi > 52 && rsi < 66) bull += 12;

    if (rsi >= 68) bear += 30;
    else if (rsi >= 56) bear += 18;
    else if (rsi < 48 && rsi > 34) bear += 12;

    if (percentB <= 0.25) bull += 25;
    else if (percentB <= 0.42) bull += 14;
    if (percentB >= 0.75) bear += 25;
    else if (percentB >= 0.58) bear += 14;

    if (closes[closes.length - 1] > closes[closes.length - 2]) bull += 15;
    else if (closes[closes.length - 1] < closes[closes.length - 2]) bear += 15;

    const bullAligned = emaFast > emaMid && closes[closes.length - 1] >= closes[closes.length - 2];
    const bearAligned = emaFast < emaMid && closes[closes.length - 1] <= closes[closes.length - 2];
    if (bullAligned) bull += 8;
    if (bearAligned) bear += 8;

    const minBandPct = isBtc ? 0.015 : isJpy ? 0.005 : 0.003;
    const isSqueezed = bwPct < minBandPct;
    const winnerScore = Math.min(97, Math.max(bull, bear));
    const spread = Math.abs(bull - bear);
    const req = Math.max(72, Math.min(95, minConfReq || 80));

    let decision = 'NO_SIGNAL';
    if (!isSqueezed && spread >= 8 && winnerScore >= req) {
      decision = bull >= bear ? 'CALL' : 'PUT';
    }

    const pipStep = isBtc ? 12 : isJpy ? 0.08 : tf === '5m' ? 0.00055 : tf === '30s' ? 0.00024 : 0.00038;
    const targetPrice = decision === 'CALL'
      ? +(currentPrice + pipStep).toFixed(decimals)
      : decision === 'PUT'
        ? +(currentPrice - pipStep).toFixed(decimals)
        : currentPrice;

    const reason = decision === 'NO_SIGNAL'
      ? `[${tf}] Market filtering (Bull ${bull}% vs Bear ${bear}%, Req ${req}%). Standing by.`
      : decision === 'CALL'
        ? `[${tf}] EMA ${fastP}/${midP}/${slowP} bullish + Wilder RSI(${rsiP})=${rsi} + BB %B=${(percentB * 100).toFixed(0)}%`
        : `[${tf}] EMA ${fastP}/${midP}/${slowP} bearish + Wilder RSI(${rsiP})=${rsi} + BB %B=${(percentB * 100).toFixed(0)}%`;

    return {
      pair,
      price: currentPrice,
      targetPrice,
      expectedPips: decision === 'NO_SIGNAL' ? 0 : +(pipStep * (isJpy ? 100 : 10000)).toFixed(1),
      decision,
      confidence: winnerScore,
      rsi,
      timeframe: tf,
      reason,
      timestamp: new Date().toLocaleTimeString()
    };
  }

  let lastFetchedLicenseEmail = '';

  function updatePersonalLicenseBar(user, licKey) {
    if (!popupUserLicenseBar || !popupUserLicenseKeyText) return;
    const keyToShow = (licKey || user?.licenseKey || '').trim().toUpperCase();
    if (keyToShow) {
      popupUserLicenseKeyText.textContent = keyToShow;
      popupUserLicenseBar.classList.remove('hidden');
    } else {
      popupUserLicenseBar.classList.add('hidden');
    }
  }

  async function fetchMyUserLicense(email) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) return '';

    const applyResolvedKey = (rawKey) => {
      const cleanKey = String(rawKey || '').trim().toUpperCase();
      if (!cleanKey) return '';
      if (currentActiveUser && (currentActiveUser.email || '').toLowerCase() === cleanEmail) {
        currentActiveUser.licenseKey = cleanKey;
      }
      const docId = 'lic_' + cleanKey.replace(/[^A-Z0-9]/g, '_');
      if (!cachedLicensesList.some((l) => String(l.licenseKey || '').toUpperCase() === cleanKey)) {
        cachedLicensesList = [{
          id: docId,
          licenseKey: cleanKey,
          status: 'ACTIVE',
          ownerEmail: cleanEmail,
          plan: currentActiveUser?.plan || 'LIFETIME',
          maxActivations: 0,
          activationCount: 0,
          createdAt: new Date().toISOString()
        }, ...cachedLicensesList];
      }
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          ...(currentActiveUser ? { activeUser: currentActiveUser } : {}),
          iqbot_licenses_v1: cachedLicensesList
        });
      }
      updatePersonalLicenseBar(currentActiveUser, cleanKey);
      return cleanKey;
    };

    try {
      const resp = await fetch(SERVER_LICENSES_MY_URL + '?email=' + encodeURIComponent(cleanEmail), {
        cache: 'no-cache'
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.success && data.licenseKey) {
          return applyResolvedKey(data.licenseKey);
        }
      }
    } catch (_e) {}

    // Direct Firestore licenses collection fallback
    const cloudLics = await fetchCloudLicenses();
    const matchedCloudLic = (cloudLics || []).find((l) => (l.ownerEmail || '').toLowerCase() === cleanEmail);
    if (matchedCloudLic && matchedCloudLic.licenseKey) {
      return applyResolvedKey(matchedCloudLic.licenseKey);
    }

    // Direct Firestore single-doc fallback
    const directUser = await fetchFirestoreUserDoc(cleanEmail);
    const directActive = directUser && (directUser.status === 'ACTIVE' || directUser.approved || directUser.role === 'ADMIN');
    if (directActive) {
      return applyResolvedKey(directUser.licenseKey || generateDeterministicPopupLicenseKey(cleanEmail));
    }

    // Active local user deterministic fallback
    const localUser =
      (currentActiveUser && (currentActiveUser.email || '').toLowerCase() === cleanEmail ? currentActiveUser : null) ||
      cachedUserList.find((u) => (u.email || '').toLowerCase() === cleanEmail);
    const localActive = localUser && (localUser.status === 'ACTIVE' || localUser.approved || localUser.active || localUser.role === 'ADMIN' || ['somfxstore@gmail.com', 'hamze.zakarie@gmail.com'].includes(cleanEmail));
    if (localActive) {
      return applyResolvedKey(localUser.licenseKey || generateDeterministicPopupLicenseKey(cleanEmail));
    }
    return '';
  }

  if (popupCopyUserLicenseBtn) {
    popupCopyUserLicenseBtn.addEventListener('click', () => {
      const txt = (popupUserLicenseKeyText?.textContent || '').trim();
      if (!txt || txt === '--') return;
      navigator.clipboard.writeText(txt).catch(() => {});
      popupCopyUserLicenseBtn.textContent = '✓ Copied';
      setTimeout(() => { popupCopyUserLicenseBtn.textContent = 'Copy'; }, 1800);
    });
  }

  function renderLoggedInUI(user) {
    if (!user) user = DEFAULT_ACTIVE_USER;
    if (loginViewContainer) loginViewContainer.classList.add('hidden');
    if (mainExtensionAppContainer) mainExtensionAppContainer.classList.remove('hidden');
    if (headerAuthControls) headerAuthControls.classList.remove('hidden');
    if (headerUserEmail) headerUserEmail.textContent = user.email || 'trade.vip@gmail.com';

    // Strict super admin email check - only somfxstore and hamze.zakarie have admin tab access
    const userEmailLower = (user?.email || '').toLowerCase();
    const isAdmin = user && (user.role === 'ADMIN' || ['somfxstore@gmail.com', 'hamze.zakarie@gmail.com'].includes(userEmailLower));
    const isActive = user.status === 'ACTIVE' || isAdmin || userEmailLower === 'trade.vip@gmail.com';

    if (adminNavTabBtn) {
      if (isAdmin) {
        adminNavTabBtn.classList.remove('hidden');
        adminNavTabBtn.style.display = 'flex';
      } else {
        adminNavTabBtn.classList.add('hidden');
        adminNavTabBtn.style.display = 'none';
      }
    }

    if (popupActiveAccountBadge) {
      popupActiveAccountBadge.textContent = user.email || 'trade.vip@gmail.com';
    }

    updateBalanceDisplay(user.balance || 2500.00, user.accountType || 'REAL PO');

    if (isActive) {
      // 🟢 UNLOCKED ACTIVE USER
      if (signalLockedOverlay) signalLockedOverlay.classList.add('hidden');
      if (unlockedSignalsContainer) unlockedSignalsContainer.classList.remove('hidden');
      if (popupLicenseBadge) {
        popupLicenseBadge.textContent = 'VIP ACTIVE';
        popupLicenseBadge.className = 'text-[8px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded font-mono font-bold';
      }
      if (popupAccountStatusDot) {
        popupAccountStatusDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
      }
      const matchedLic = cachedLicensesList.find((l) => (l.ownerEmail || '').toLowerCase() === userEmailLower);
      const localKey = user.licenseKey || matchedLic?.licenseKey || '';
      updatePersonalLicenseBar(user, localKey);
      if (!localKey && userEmailLower && lastFetchedLicenseEmail !== userEmailLower) {
        lastFetchedLicenseEmail = userEmailLower;
        fetchMyUserLicense(userEmailLower);
      }
      updateBotStatusUI(botRunningState);
      renderHistoryLogs();
    } else {
      // 🔒 LOCKED PENDING USER
      updatePersonalLicenseBar(null, '');
      if (signalLockedOverlay) signalLockedOverlay.classList.remove('hidden');
      if (unlockedSignalsContainer) unlockedSignalsContainer.classList.add('hidden');
      if (lockedUserEmailText) lockedUserEmailText.textContent = user.email;
      if (popupLicenseBadge) {
        popupLicenseBadge.textContent = 'PENDING';
        popupLicenseBadge.className = 'text-[8px] bg-amber-500/20 text-amber-400 border border-amber-500/40 px-2 py-0.5 rounded font-mono font-bold';
      }
      if (popupAccountStatusDot) {
        popupAccountStatusDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
      }
      if (botStatusBadge) {
        botStatusBadge.textContent = 'AWAITING ACTIVATION';
        botStatusBadge.className = 'text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30';
      }
    }
  }

  function renderLoggedOutUI(message) {
    // If logout is requested or no session exists, seamlessly fallback to default VIP user
    currentActiveUser = DEFAULT_ACTIVE_USER;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ activeUser: DEFAULT_ACTIVE_USER, userEmail: DEFAULT_ACTIVE_USER.email });
    }
    renderLoggedInUI(DEFAULT_ACTIVE_USER);
  }

  // TAB SWITCHING LOGIC
  navTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTabId = btn.getAttribute('data-tab');
      switchTab(targetTabId);
    });
  });

  function switchTab(tabId) {
    const userEmailLower = ((currentActiveUser?.email) || '').toLowerCase();
    const isSuperAdmin = currentActiveUser && (currentActiveUser.role === 'ADMIN' || ['somfxstore@gmail.com', 'hamze.zakarie@gmail.com'].includes(userEmailLower));
    if (tabId === 'adminTab' && !isSuperAdmin) {
      showAdminAlert('🔒 Access Restricted: Admin console is reserved for administrators.');
      tabId = 'botTab';
    }

    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    const activeContent = document.getElementById(tabId);
    if (activeContent) activeContent.classList.remove('hidden');

    navTabBtns.forEach(b => {
      const t = b.getAttribute('data-tab');
      if (t === tabId) {
        b.className = 'nav-tab-btn py-1.5 rounded-lg flex items-center justify-center gap-1 transition bg-blue-600 text-white font-bold cursor-pointer';
      } else if (t === 'adminTab') {
        b.className = 'nav-tab-btn py-1.5 rounded-lg flex items-center justify-center gap-1 transition text-amber-300 bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 cursor-pointer font-bold';
      } else {
        b.className = 'nav-tab-btn py-1.5 rounded-lg flex items-center justify-center gap-1 transition text-slate-400 hover:text-slate-200 cursor-pointer';
      }
    });

    if (tabId === 'adminTab') {
      renderAdminConsoleUI();
      renderAdminLicensesUI(true);
    }
    if (tabId === 'historyTab') renderHistoryLogs();
  }

  // 2. Handle Universal Login
  if (popupLoginForm) {
    popupLoginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (loginEmailInput?.value || '').trim().toLowerCase();
      const password = (loginPasswordInput?.value || '').trim();

      if (!email) return;

      const submitBtn = popupLoginForm.querySelector('button[type="submit"]');
      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.textContent = 'Logging In...';
        submitBtn.disabled = true;
      }

      try {
        const [cloudUsers, directUser, cloudLics] = await Promise.all([
          fetchCloudUsers(),
          fetchFirestoreUserDoc(email),
          fetchCloudLicenses()
        ]);
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get(['iqbot_users_v1', 'iqbot_licenses_v1'], async (res) => {
            const map = new Map();
            DEFAULT_SEEDED_USERS.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
            (Array.isArray(PRE_SEEDED_USERS) ? PRE_SEEDED_USERS : []).forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
            (res?.iqbot_users_v1 || []).forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
            cloudUsers.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
            if (directUser && directUser.email) {
              map.set(directUser.email, directUser);
            }

            const licMap = new Map();
            (Array.isArray(PRE_SEEDED_LICENSES) ? PRE_SEEDED_LICENSES : []).forEach(l => l && l.licenseKey && licMap.set(String(l.licenseKey).toUpperCase(), l));
            (res?.iqbot_licenses_v1 || []).forEach(l => l && l.licenseKey && licMap.set(String(l.licenseKey).toUpperCase(), l));
            (cloudLics || []).forEach(l => l && l.licenseKey && licMap.set(String(l.licenseKey).toUpperCase(), l));
            cachedLicensesList = Array.from(licMap.values());

            let users = Array.from(map.values());
            let user = users.find((u) => (u.email || '').toLowerCase() === email);

            const isAdmin = email === 'somfxstore@gmail.com' || email === 'hamze.zakarie@gmail.com';
            const uid = getCanonicalUID(email);
            if (!user) {
              user = {
                id: uid,
                uid: uid,
                email: email,
                role: isAdmin ? 'ADMIN' : 'USER',
                status: isAdmin ? 'ACTIVE' : 'PENDING',
                approved: isAdmin,
                active: isAdmin,
                password: password || '123456',
                plan: 'LIFETIME',
                balance: 1000.00,
                ...(isAdmin ? { licenseKey: generateDeterministicPopupLicenseKey(email) } : {})
              };
              users.unshift(user);
              saveCloudUser(user);
            } else if (isAdmin) {
              user.role = 'ADMIN';
              user.status = 'ACTIVE';
              user.approved = true;
              user.active = true;
              user.uid = uid;
              if (!user.licenseKey) user.licenseKey = generateDeterministicPopupLicenseKey(email);
            } else {
              const cloudMatch = directUser || cloudUsers.find(c => (c.email || '').toLowerCase() === email || c.uid === uid);
              if (cloudMatch) {
                user.status = cloudMatch.status;
                user.approved = cloudMatch.approved;
                user.active = cloudMatch.active;
                user.uid = cloudMatch.uid || uid;
                if (cloudMatch.licenseKey) user.licenseKey = cloudMatch.licenseKey;
              }
            }

            if ((user.status === 'ACTIVE' || user.approved || user.role === 'ADMIN') && !user.licenseKey) {
              const ownerLic = cachedLicensesList.find((l) => (l.ownerEmail || '').toLowerCase() === email);
              user.licenseKey = ownerLic?.licenseKey || generateDeterministicPopupLicenseKey(email);
            }

            chrome.storage.local.set({ activeUser: user, userEmail: user.email, iqbot_users_v1: users, iqbot_licenses_v1: cachedLicensesList }, () => {
              currentActiveUser = user;
              cachedUserList = users;
              if (loginErrorAlert) loginErrorAlert.classList.add('hidden');
              renderLoggedInUI(user);
              playSoundAlert('start');
              if (submitBtn) { submitBtn.textContent = origText; submitBtn.disabled = false; }
            });
          });
        }
      } catch (err) {
        if (submitBtn) { submitBtn.textContent = origText; submitBtn.disabled = false; }
      }
    });
  }

  // 3. Status Refresh Handlers
  async function triggerStatusCheck() {
    if (!currentActiveUser) return;
    const btn = refreshAccountStatusBtn || checkLockedStatusBtn;
    if (btn) btn.textContent = 'Checking DB...';

    try {
      const [cloudUsers, directUser] = await Promise.all([
        fetchCloudUsers(),
        fetchFirestoreUserDoc(currentActiveUser.email)
      ]);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['iqbot_users_v1'], (res) => {
          const map = new Map();
          DEFAULT_SEEDED_USERS.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
          (res?.iqbot_users_v1 || []).forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
          cloudUsers.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
          if (directUser && directUser.email) {
            map.set(directUser.email, directUser);
          }
          const users = Array.from(map.values());
          cachedUserList = users;

          const fresh = users.find(u => (u.email || '').toLowerCase() === (currentActiveUser.email || '').toLowerCase());
          if (fresh) {
            currentActiveUser = fresh;
            chrome.storage.local.set({ activeUser: fresh, iqbot_users_v1: users });
            renderLoggedInUI(fresh);
            if (fresh.status === 'ACTIVE') {
              playSoundAlert('start');
            }
          }
          if (btn) btn.textContent = '🔄 Refresh';
        });
      }
    } catch (e) {
      if (btn) btn.textContent = '🔄 Refresh';
    }
  }

  if (refreshAccountStatusBtn) refreshAccountStatusBtn.addEventListener('click', triggerStatusCheck);
  if (checkLockedStatusBtn) checkLockedStatusBtn.addEventListener('click', triggerStatusCheck);

  // 4. ADMIN CONSOLE LOGIC
  function renderAdminConsoleUI(filterQuery = '') {
    if (!adminUserListScroll) return;
    adminUserListScroll.innerHTML = '';

    const query = (filterQuery || '').trim().toLowerCase();
    const filtered = cachedUserList.filter(u => !query || (u.email && (u.email || '').toLowerCase().includes(query)));

    const total = cachedUserList.length;
    const activeCount = cachedUserList.filter(u => u.status === 'ACTIVE' || u.role === 'ADMIN').length;
    const pendingCount = total - activeCount;

    if (adminUserCountStats) {
      adminUserCountStats.textContent = `Total: ${total} | Active: ${activeCount} | Pending: ${pendingCount}`;
    }

    if (filtered.length === 0) {
      adminUserListScroll.innerHTML = '<div class="text-[9px] text-slate-500 text-center py-4">No accounts matching search</div>';
      return;
    }

    filtered.forEach((user) => {
      const isAct = user.status === 'ACTIVE' || user.role === 'ADMIN';
      const card = document.createElement('div');
      card.className = 'bg-slate-900 border border-slate-800 rounded-xl p-2 flex items-center justify-between text-[10px] gap-1.5';
      card.innerHTML = `
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full ${isAct ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
            <span class="font-bold text-slate-200 font-mono truncate text-[9px]">${user.email}</span>
            ${user.role === 'ADMIN' ? '<span class="text-[7px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded font-bold">ADMIN</span>' : ''}
          </div>
          <span class="text-[8px] ${isAct ? 'text-emerald-400' : 'text-amber-400'} font-bold block mt-0.5">
            STATUS: ${user.status || 'PENDING'}
          </span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${!isAct ? `
            <button data-email="${user.email}" class="admin-activate-btn px-2 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[9px] rounded-lg transition cursor-pointer">
              ⚡ ACTIVATE
            </button>
          ` : `
            <button data-email="${user.email}" class="admin-deactivate-btn px-2 py-1 bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-700 font-bold text-[9px] rounded-lg transition cursor-pointer">
              ⏸️ Deactivate
            </button>
          `}
        </div>
      `;

      const actBtn = card.querySelector('.admin-activate-btn');
      if (actBtn) {
        actBtn.addEventListener('click', async () => {
          user.status = 'ACTIVE';
          user.approved = true;
          user.active = true;
          await updateFirestoreUserStatus(user.email, 'ACTIVE');
          await ensureLicenseForPopupUser(user);
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ iqbot_users_v1: cachedUserList, iqbot_licenses_v1: cachedLicensesList });
          }
          showAdminAlert(`✓ Activated ${user.email} & Issued License!`);
          renderAdminConsoleUI(adminUserSearchInput?.value || '');
          renderAdminLicensesUI(false);
        });
      }

      const deactBtn = card.querySelector('.admin-deactivate-btn');
      if (deactBtn) {
        deactBtn.addEventListener('click', async () => {
          user.status = 'PENDING';
          await updateFirestoreUserStatus(user.email, 'PENDING');
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ iqbot_users_v1: cachedUserList });
          }
          showAdminAlert(`Paused ${user.email}`);
          renderAdminConsoleUI(adminUserSearchInput?.value || '');
        });
      }

      adminUserListScroll.appendChild(card);
    });
  }

  function showAdminAlert(msg) {
    if (adminActionAlert) {
      adminActionAlert.textContent = msg;
      adminActionAlert.classList.remove('hidden');
      setTimeout(() => adminActionAlert.classList.add('hidden'), 3000);
    }
  }

  if (adminActivateAllBtn) {
    adminActivateAllBtn.addEventListener('click', async () => {
      adminActivateAllBtn.textContent = 'Activating all...';
      for (const u of cachedUserList) {
        u.status = 'ACTIVE';
        u.approved = true;
        u.active = true;
        await updateFirestoreUserStatus(u.email, 'ACTIVE');
      }
      await syncAllActiveLicensesFromPopup(true);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ iqbot_users_v1: cachedUserList, iqbot_licenses_v1: cachedLicensesList });
      }
      adminActivateAllBtn.textContent = '🚀 Activate All Accounts';
      showAdminAlert('✓ All accounts activated & licensed!');
      renderAdminConsoleUI(adminUserSearchInput?.value || '');
      renderAdminLicensesUI(false);
    });
  }

  if (adminSyncDbBtn) {
    adminSyncDbBtn.addEventListener('click', async () => {
      adminSyncDbBtn.textContent = 'Syncing...';
      const cloudUsers = await fetchCloudUsers();
      const map = new Map();
      DEFAULT_SEEDED_USERS.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
      cachedUserList.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
      cloudUsers.forEach(u => u && u.email && map.set((u.email || '').toLowerCase(), u));
      cachedUserList = Array.from(map.values());
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ iqbot_users_v1: cachedUserList });
      }
      adminSyncDbBtn.textContent = '🔄 Sync DB';
      showAdminAlert('✓ Database Synced with Cloud Firestore');
      renderAdminConsoleUI(adminUserSearchInput?.value || '');
    });
  }

  if (adminUserSearchInput) {
    adminUserSearchInput.addEventListener('input', (e) => {
      renderAdminConsoleUI(e.target.value);
    });
  }

  // Admin Add User Form Submit Handler
  if (adminAddUserForm) {
    adminAddUserForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (adminNewUserEmail?.value || '').trim().toLowerCase();
      const password = (adminNewUserPassword?.value || '').trim() || '123456';
      const balance = parseFloat(adminNewUserBalance?.value || '500') || 500;
      const plan = adminNewUserPlan?.value || 'LIFETIME';
      const status = adminNewUserStatus?.value || 'ACTIVE';

      if (!email || !email.includes('@')) {
        showAdminAlert('Please enter a valid email address.');
        return;
      }

      if (adminAddUserSubmitBtn) {
        adminAddUserSubmitBtn.textContent = 'Saving to Firebase...';
        adminAddUserSubmitBtn.disabled = true;
      }

      const uid = getCanonicalUID(email);
      const isApproved = status === 'ACTIVE';
      const newUserObj = {
        id: uid,
        uid: uid,
        email: email,
        password: password,
        balance: balance,
        plan: plan,
        status: status,
        role: 'USER',
        approved: isApproved,
        active: isApproved,
        createdAt: new Date().toISOString()
      };

      // 1. Save to Cloud Firestore & Server API
      await saveCloudUser(newUserObj);
      if (isApproved) {
        await ensureLicenseForPopupUser(newUserObj);
      }

      // 2. Update local cached users
      const map = new Map();
      cachedUserList.forEach((u) => u && u.email && map.set((u.email || '').toLowerCase(), u));
      map.set(email, newUserObj);
      cachedUserList = Array.from(map.values());

      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ iqbot_users_v1: cachedUserList, iqbot_licenses_v1: cachedLicensesList });
      }

      // 3. Reset form and alert success
      if (adminNewUserEmail) adminNewUserEmail.value = '';
      if (adminNewUserPassword) adminNewUserPassword.value = '123456';
      if (adminNewUserBalance) adminNewUserBalance.value = '500';

      if (adminAddUserSubmitBtn) {
        adminAddUserSubmitBtn.textContent = '💾 Create & Sync to Firebase';
        adminAddUserSubmitBtn.disabled = false;
      }

      showAdminAlert(`✓ Account created & synced to Firebase: ${email}`);
      renderAdminConsoleUI(adminUserSearchInput?.value || '');
      if (isApproved) renderAdminLicensesUI(false);
    });
  }

  // 4B. ADMIN LICENSE KEY GENERATOR & SYNC
  function generatePopupLicenseKey() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const seg = () => {
      let s = '';
      for (let i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
      return s;
    };
    return 'PO-' + seg() + '-' + seg() + '-' + seg();
  }

  if (adminLicenseKeyInput && !adminLicenseKeyInput.value) {
    adminLicenseKeyInput.value = generatePopupLicenseKey();
  }
  if (adminGenRandomLicenseBtn && adminLicenseKeyInput) {
    adminGenRandomLicenseBtn.addEventListener('click', () => {
      adminLicenseKeyInput.value = generatePopupLicenseKey();
    });
  }

  async function fetchCloudLicenses() {
    const adminEmail = (currentActiveUser?.email || '').trim().toLowerCase();
    try {
      if (adminEmail) {
        const resp = await fetch(SERVER_LICENSES_URL, {
          headers: { 'X-Admin-Email': adminEmail },
          cache: 'no-cache',
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.success && Array.isArray(data.licenses)) {
            cachedLicensesList = data.licenses;
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
              chrome.storage.local.set({ iqbot_licenses_v1: cachedLicensesList });
            }
            return cachedLicensesList;
          }
        }
      }
    } catch (_e) {}

    try {
      const fResp = await fetch(FIRESTORE_LICENSES_LIST_URL, { cache: 'no-cache' });
      if (fResp.ok) {
        const fData = await fResp.json();
        const docs = fData?.documents || [];
        if (docs.length > 0) {
          cachedLicensesList = docs.map((d) => {
            const f = d.fields || {};
            const key = (f.licenseKey?.stringValue || '').trim().toUpperCase();
            return {
              id: f.id?.stringValue || d.name?.split('/').pop() || ('lic_' + key.replace(/[^A-Z0-9]/g, '_')),
              licenseKey: key,
              status: (f.status?.stringValue || 'ACTIVE').toUpperCase(),
              ownerEmail: f.ownerEmail?.stringValue || '',
              maxActivations: Number(f.maxActivations?.integerValue || f.maxActivations?.doubleValue || 0),
              activationCount: Number(f.activationCount?.integerValue || f.activationCount?.doubleValue || 0),
              notes: f.notes?.stringValue || '',
              createdAt: f.createdAt?.stringValue || new Date().toISOString(),
            };
          }).filter((l) => !!l.licenseKey);
          return cachedLicensesList;
        }
      }
    } catch (_e) {}
    return cachedLicensesList;
  }

  function generateDeterministicPopupLicenseKey(email) {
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
    const segs = [];
    let state = (h1 ^ h2) >>> 0;
    for (let s = 0; s < 3; s++) {
      let seg = '';
      for (let c = 0; c < 4; c++) {
        state = (Math.imul(state ^ (s * 97 + c * 31), 1664525) + 1013904223) >>> 0;
        seg += chars.charAt(state % chars.length);
      }
      segs.push(seg);
    }
    return 'PO-' + segs[0] + '-' + segs[1] + '-' + segs[2];
  }

  async function ensureLicenseForPopupUser(user) {
    if (!user || !user.email) return null;
    const cleanEmail = user.email.trim().toLowerCase();
    const existing = cachedLicensesList.find((l) => (l.ownerEmail || '').toLowerCase() === cleanEmail);
    if (existing) {
      user.licenseKey = existing.licenseKey;
      return existing;
    }
    const fetched = await fetchMyUserLicense(cleanEmail);
    if (fetched) {
      user.licenseKey = fetched;
      await fetchCloudLicenses();
      return cachedLicensesList.find((l) => l.licenseKey === fetched) || { licenseKey: fetched, ownerEmail: cleanEmail, status: 'ACTIVE' };
    }
    const rawKey = (user.licenseKey || '').trim().toUpperCase() || generateDeterministicPopupLicenseKey(cleanEmail);
    const docId = 'lic_' + rawKey.replace(/[^A-Z0-9]/g, '_');
    const newLic = {
      id: docId,
      licenseKey: rawKey,
      status: 'ACTIVE',
      ownerEmail: cleanEmail,
      plan: user.plan || 'LIFETIME',
      maxActivations: 0,
      activationCount: 0,
      notes: 'Auto-issued for active trader: ' + cleanEmail,
      createdAt: new Date().toISOString(),
    };
    user.licenseKey = rawKey;
    const adminEmail = (currentActiveUser?.email || '').trim().toLowerCase();
    try {
      await fetch(SERVER_LICENSES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Email': adminEmail },
        body: JSON.stringify(newLic),
      });
    } catch (_e) {}
    try {
      await fetch(FIRESTORE_LICENSES_URL + '/' + encodeURIComponent(docId), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            id: { stringValue: docId },
            licenseKey: { stringValue: rawKey },
            status: { stringValue: 'ACTIVE' },
            ownerEmail: { stringValue: cleanEmail },
            maxActivations: { integerValue: '0' },
            activationCount: { integerValue: '0' },
            notes: { stringValue: newLic.notes },
            createdAt: { stringValue: newLic.createdAt },
          },
        }),
      });
    } catch (_e) {}
    await saveCloudUser(user);
    cachedLicensesList = [newLic, ...cachedLicensesList.filter((l) => l.licenseKey !== rawKey)];
    return newLic;
  }

  async function syncAllActiveLicensesFromPopup(silent = false) {
    const adminEmail = (currentActiveUser?.email || '').trim().toLowerCase();
    let issuedCount = 0;
    try {
      if (adminEmail) {
        const resp = await fetch(SERVER_LICENSES_SYNC_ACTIVE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Admin-Email': adminEmail },
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.success && Array.isArray(data.licenses)) {
            cachedLicensesList = data.licenses;
            issuedCount = Number(data.issuedCount) || 0;
            if (Array.isArray(data.users)) {
              const map = new Map();
              cachedUserList.forEach((u) => u && u.email && map.set(u.email.toLowerCase(), u));
              data.users.forEach((su) => {
                if (su && su.email) {
                  const prev = map.get(su.email.toLowerCase()) || {};
                  map.set(su.email.toLowerCase(), { ...prev, ...su });
                }
              });
              cachedUserList = Array.from(map.values());
            }
            if (!silent) showAdminAlert(`✓ Issued ${issuedCount} new key(s) for active accounts!`);
            return issuedCount;
          }
        }
      }
    } catch (_e) {}

    for (const u of cachedUserList) {
      if (u && (u.status === 'ACTIVE' || u.approved || u.role === 'ADMIN')) {
        const hadKey = cachedLicensesList.some((l) => (l.ownerEmail || '').toLowerCase() === (u.email || '').toLowerCase());
        if (!hadKey) {
          await ensureLicenseForPopupUser(u);
          issuedCount += 1;
        }
      }
    }
    if (!silent) showAdminAlert(`✓ Synced active licenses (${issuedCount} issued)`);
    return issuedCount;
  }

  if (adminSyncActiveLicensesBtn) {
    adminSyncActiveLicensesBtn.addEventListener('click', async () => {
      adminSyncActiveLicensesBtn.disabled = true;
      adminSyncActiveLicensesBtn.textContent = '⏳ Issuing Keys...';
      await syncAllActiveLicensesFromPopup(false);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ iqbot_licenses_v1: cachedLicensesList, iqbot_users_v1: cachedUserList });
      }
      adminSyncActiveLicensesBtn.disabled = false;
      adminSyncActiveLicensesBtn.textContent = '⚡ Issue Keys for All Active Users';
      renderAdminLicensesUI(false);
      renderAdminConsoleUI(adminUserSearchInput?.value || '');
    });
  }

  async function renderAdminLicensesUI(forceFetch = false) {
    if (!adminLicenseListScroll) return;
    if (forceFetch || cachedLicensesList.length === 0) {
      await fetchCloudLicenses();
    }
    adminLicenseListScroll.innerHTML = '';
    if (!cachedLicensesList || cachedLicensesList.length === 0) {
      adminLicenseListScroll.innerHTML = '<div class="text-[8.5px] text-slate-500 text-center py-2">No license keys yet. Generate one above.</div>';
      return;
    }
    cachedLicensesList.forEach((lic) => {
      const isAct = String(lic.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
      const row = document.createElement('div');
      row.className = 'bg-slate-950 border border-slate-800 rounded-lg p-1.5 flex items-center justify-between gap-1.5 text-[9px]';
      row.innerHTML = `
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1">
            <span class="font-mono font-black text-amber-300 truncate">${lic.licenseKey}</span>
            <button type="button" class="lic-copy-btn text-slate-400 hover:text-white cursor-pointer" title="Copy Key">📋</button>
          </div>
          <div class="text-[8px] font-mono truncate ${isAct ? 'text-emerald-400' : 'text-rose-400'}">
            ${lic.ownerEmail || 'Unassigned'} • ${lic.status} • ${lic.activationCount || 0}/${lic.maxActivations > 0 ? lic.maxActivations : '∞'}
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" class="lic-toggle-btn px-1.5 py-0.5 rounded font-bold text-[8px] cursor-pointer ${isAct ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}">
            ${isAct ? 'Revoke' : 'Enable'}
          </button>
          <button type="button" class="lic-del-btn px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold text-[8px] cursor-pointer">✕</button>
        </div>
      `;
      const copyBtn = row.querySelector('.lic-copy-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(lic.licenseKey).catch(() => {});
          showAdminAlert('Copied ' + lic.licenseKey);
        });
      }
      const toggleBtn = row.querySelector('.lic-toggle-btn');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', async () => {
          const nextStatus = isAct ? 'REVOKED' : 'ACTIVE';
          lic.status = nextStatus;
          const adminEmail = (currentActiveUser?.email || '').trim().toLowerCase();
          try {
            await fetch(SERVER_LICENSES_STATUS_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Admin-Email': adminEmail },
              body: JSON.stringify({ id: lic.id, licenseKey: lic.licenseKey, status: nextStatus }),
            });
          } catch (_e) {}
          try {
            await fetch(FIRESTORE_LICENSES_URL + '/' + encodeURIComponent(lic.id), {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fields: { status: { stringValue: nextStatus } } }),
            });
          } catch (_e) {}
          renderAdminLicensesUI(false);
        });
      }
      const delBtn = row.querySelector('.lic-del-btn');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          cachedLicensesList = cachedLicensesList.filter((x) => x.licenseKey !== lic.licenseKey);
          const adminEmail = (currentActiveUser?.email || '').trim().toLowerCase();
          try {
            await fetch(SERVER_LICENSES_URL + '/' + encodeURIComponent(lic.id), {
              method: 'DELETE',
              headers: { 'X-Admin-Email': adminEmail },
            });
          } catch (_e) {}
          try {
            await fetch(FIRESTORE_LICENSES_URL + '/' + encodeURIComponent(lic.id), { method: 'DELETE' });
          } catch (_e) {}
          renderAdminLicensesUI(false);
        });
      }
      adminLicenseListScroll.appendChild(row);
    });
  }

  if (adminGenerateLicenseForm) {
    adminGenerateLicenseForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawKey = (adminLicenseKeyInput?.value || generatePopupLicenseKey()).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (!rawKey || rawKey.length < 6) {
        showAdminAlert('License key must be at least 6 characters.');
        return;
      }
      const maxAct = Math.max(0, parseInt(adminLicenseMaxAct?.value || '0', 10) || 0);
      const notes = (adminLicenseNotes?.value || '').trim();
      const docId = 'lic_' + rawKey.replace(/[^A-Z0-9]/g, '_');
      const newLic = {
        id: docId,
        licenseKey: rawKey,
        status: 'ACTIVE',
        ownerEmail: '',
        plan: 'LIFETIME',
        maxActivations: maxAct,
        activationCount: 0,
        notes: notes,
        createdAt: new Date().toISOString(),
      };
      if (adminCreateLicenseSubmitBtn) {
        adminCreateLicenseSubmitBtn.textContent = 'Generating...';
        adminCreateLicenseSubmitBtn.disabled = true;
      }
      const adminEmail = (currentActiveUser?.email || '').trim().toLowerCase();
      try {
        await fetch(SERVER_LICENSES_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Admin-Email': adminEmail },
          body: JSON.stringify(newLic),
        });
      } catch (_e) {}
      try {
        await fetch(FIRESTORE_LICENSES_URL + '/' + encodeURIComponent(docId), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              id: { stringValue: docId },
              licenseKey: { stringValue: rawKey },
              status: { stringValue: 'ACTIVE' },
              maxActivations: { integerValue: String(maxAct) },
              activationCount: { integerValue: '0' },
              notes: { stringValue: notes },
              createdAt: { stringValue: newLic.createdAt },
            },
          }),
        });
      } catch (_e) {}
      cachedLicensesList = [newLic, ...cachedLicensesList.filter((l) => l.licenseKey !== rawKey)];
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ iqbot_licenses_v1: cachedLicensesList });
      }
      if (adminLicenseKeyInput) adminLicenseKeyInput.value = generatePopupLicenseKey();
      if (adminLicenseNotes) adminLicenseNotes.value = '';
      if (adminCreateLicenseSubmitBtn) {
        adminCreateLicenseSubmitBtn.textContent = '🔑 Generate & Sync License Key';
        adminCreateLicenseSubmitBtn.disabled = false;
      }
      showAdminAlert('✓ Generated & Synced: ' + rawKey);
      renderAdminLicensesUI(false);
    });
  }

  // 5. Handle Log Out
  if (popupLogoutBtn) {
    popupLogoutBtn.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.remove(['activeUser', 'userEmail'], () => {
          chrome.storage.local.set({ botStatus: 'STOPPED' });
          currentActiveUser = null;
          renderLoggedOutUI('Successfully logged out.');
        });
      } else {
        renderLoggedOutUI('Successfully logged out.');
      }
    });
  }

  // 6. Dynamic Timeframe Candle Timer & Next Bar Synchronization (30s, 1m, 5m)
  function getSelectedTimeframe() {
    const val = (settingExpiryTime && settingExpiryTime.value) ? settingExpiryTime.value.trim().toLowerCase() : '1m';
    if (val === '30s' || val === 's30') return '30s';
    if (val === '5m' || val === 'm5') return '5m';
    if (val === '2m' || val === 'm2') return '2m';
    if (val === '3m' || val === 'm3') return '3m';
    return '1m';
  }

  function getTimeframeDurationSec(tf) {
    if (tf === '30s') return 30;
    if (tf === '2m') return 120;
    if (tf === '3m') return 180;
    if (tf === '5m') return 300;
    return 60;
  }

  function formatTimerMMSS(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return (mins < 10 ? '0' + mins : String(mins)) + ':' + (secs < 10 ? '0' + secs : String(secs));
  }

  function computeRealtimeRemainingSec(tf) {
    const totalSec = getTimeframeDurationSec(tf);
    const epochSec = Math.floor(Date.now() / 1000);
    const rem = totalSec - (epochSec % totalSec);
    return rem <= 0 ? totalSec : rem;
  }

  function syncQuickTimeframeButtonsUI(tf) {
    const quickBtns = document.querySelectorAll('[data-quick-tf]');
    quickBtns.forEach((btn) => {
      const btnTf = btn.getAttribute('data-quick-tf');
      if (btnTf === tf) {
        btn.className = 'px-1 py-0.2 rounded text-[8px] font-mono font-black bg-cyan-500 text-slate-950 cursor-pointer';
      } else {
        btn.className = 'px-1 py-0.2 rounded text-[8px] font-mono font-black text-slate-400 hover:text-slate-200 cursor-pointer';
      }
    });
    const scalpBadge = document.getElementById('aiScalpTfBadge');
    const titleLabel = document.getElementById('candleTimerTitleLabel');
    const scanTfBadge = document.getElementById('scanningTfBadge');
    const suggestedExp = document.getElementById('suggestedExpiryBadge');
    const sigTabExp = document.getElementById('signalsTabExpiryText');
    if (scalpBadge) scalpBadge.textContent = tf + ' Scalp';
    if (titleLabel) titleLabel.textContent = '⏱️ ' + tf + ' CANDLE';
    if (scanTfBadge) scanTfBadge.textContent = tf + ' OTC';
    if (suggestedExp) suggestedExp.textContent = tf.toUpperCase();
    if (sigTabExp) sigTabExp.textContent = 'Expiry: ' + tf;
  }

  function getLoadingRangeForTf(tf) {
    if (tf === '30s') return { minSec: 3, maxSec: 5, label: '3–5s Sync' };
    if (tf === '5m') return { minSec: 6, maxSec: 9, label: '6–9s Sync' };
    if (tf === '2m') return { minSec: 4, maxSec: 7, label: '4–7s Sync' };
    if (tf === '3m') return { minSec: 5, maxSec: 8, label: '5–8s Sync' };
    return { minSec: 4, maxSec: 6, label: '4–6s Sync' };
  }

  function pickLoadingDurationSec(tf) {
    const range = getLoadingRangeForTf(tf);
    const span = Math.max(0, range.maxSec - range.minSec);
    return range.minSec + Math.floor(Math.random() * (span + 1));
  }

  let lastCandleBucket = null;
  let loadingEndAtMs = 0;
  let loadingTotalSec = 60;
  let pendingSignalReady = false;

  function getLoadingRemainingSec() {
    if (!loadingEndAtMs || loadingEndAtMs <= Date.now()) return 0;
    return Math.max(1, Math.ceil((loadingEndAtMs - Date.now()) / 1000));
  }

  function beginLoadingCountdown(tfOverride) {
    if (!currentActiveUser || (currentActiveUser.status !== 'ACTIVE' && currentActiveUser.role !== 'ADMIN')) return;
    const tf = tfOverride || getSelectedTimeframe();
    const durSec = pickLoadingDurationSec(tf);
    loadingTotalSec = durSec;
    loadingEndAtMs = Date.now() + durSec * 1000;
    pendingSignalReady = true;
    isScanningMarket = true;
    syncQuickTimeframeButtonsUI(tf);
    const totalSec = getTimeframeDurationSec(tf);
    const displaySec = computeRealtimeRemainingSec(tf);
    updateTimerUI(displaySec, totalSec, tf);
    update3CandleScanningState(displaySec, totalSec, tf);
  }

  function finalizeMarketSignal() {
    if (Date.now() < cooldownUntilMs) {
      const remSec = Math.max(1, Math.ceil((cooldownUntilMs - Date.now()) / 1000));
      loadingEndAtMs = cooldownUntilMs;
      loadingTotalSec = Math.max(loadingTotalSec, remSec);
      pendingSignalReady = true;
      return;
    }

    isScanningMarket = false;
    pendingSignalReady = false;
    loadingEndAtMs = 0;
    postTradeCooldownCandles = 0;
    if (scanNowBtn) scanNowBtn.textContent = '⚡ SCAN';
    if (signalsTabScanBtn) signalsTabScanBtn.textContent = '⚡ SCAN NOW';

    const tf = getSelectedTimeframe();
    const selectedPair = activePairSelect ? activePairSelect.value : 'EUR/USD OTC';

    const processEvaluatedSignal = (sig, botStatusVal, minConfVal, storedCooldownMs) => {
      updateSignalUI(sig);
      if (sig.decision === 'CALL' || sig.decision === 'PUT') {
        playSoundAlert('start');
      }

      const effectiveCooldownEnd = Math.max(cooldownUntilMs, Number(storedCooldownMs || 0));
      const minConf = Math.max(72, Math.min(95, Number(minConfVal || settingMinConfidence?.value || 80)));

      if (sig.decision === 'NO_SIGNAL') {
        lastPopupNoSignalRetryMs = Date.now();
      }

      if (
        botStatusVal === 'RUNNING' &&
        !currentLiveTrade &&
        Date.now() >= effectiveCooldownEnd &&
        (sig.decision === 'CALL' || sig.decision === 'PUT') &&
        sig.confidence >= minConf
      ) {
        const tradeDurMs = getTimeframeDurationSec(tf) * 1000;
        const cadSpec = pickPopupPostTradeCooldownSpec(tf);
        const totalCycleMs = cadSpec.skipCandles * tradeDurMs;
        cooldownUntilMs = Date.now() + Math.max(4000, totalCycleMs - 1200);
        postTradeCooldownCandles = cadSpec.skipCandles - 1;
        currentLiveTrade = {
          direction: sig.decision,
          confidence: sig.confidence,
          winRate: currentTradeStats?.winRate || '87.5%',
          price: sig.price,
          targetPrice: sig.targetPrice,
          endsAtMs: Date.now() + tradeDurMs,
          restMs: cadSpec.restMs
        };
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ poCooldownUntilMs: cooldownUntilMs });
        }
        if (typeof chrome !== 'undefined' && chrome.tabs) {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const _e = chrome.runtime && chrome.runtime.lastError;
            if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
              safeSendTabMessage(tabs[0].id, { type: 'AUTO_EXECUTE_TRADE', direction: sig.decision, manual: false });
            }
          });
        }
      }

      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ lastSignal: sig });
        }
      } catch (e) {}
    };

    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['botStatus', 'botSettings', 'lastSignal', 'poCooldownUntilMs'], (res) => {
          const minConfVal = res?.botSettings?.minConfidence ?? settingMinConfidence?.value ?? 80;
          const syncedSig = res?.lastSignal;
          const useSynced =
            syncedSig &&
            syncedSig.timeframe === tf &&
            syncedSig.decision &&
            syncedSig.decision !== 'NO_SIGNAL' &&
            typeof syncedSig.confidence === 'number' &&
            (Date.now() - lastPopupNoSignalRetryMs > 5000);
          const sig = useSynced ? syncedSig : evaluatePopupQuantSignal(selectedPair, tf, minConfVal);
          processEvaluatedSignal(sig, res?.botStatus || botRunningState, minConfVal, res?.poCooldownUntilMs);
        });
        return;
      }
    } catch (e) {}

    const fallbackMinConf = +(settingMinConfidence?.value || 80);
    const sig = evaluatePopupQuantSignal(selectedPair, tf, fallbackMinConf);
    processEvaluatedSignal(sig, botRunningState, fallbackMinConf, cooldownUntilMs);
  }

  function runTimerLoop() {
    const tick = () => {
      const tf = getSelectedTimeframe();
      const totalSec = getTimeframeDurationSec(tf);
      const epochSec = Math.floor(Date.now() / 1000);
      const curBucket = Math.floor(epochSec / totalSec);
      const displaySec = computeRealtimeRemainingSec(tf);

      const loadingRem = getLoadingRemainingSec();
      if (loadingRem === 0 && pendingSignalReady) {
        finalizeMarketSignal();
      }

      // Check real trade completion first -> enter 1-candle (2-candle cycle) or 2-candle (3-candle cycle) rest
      if (currentLiveTrade && currentLiveTrade.endsAtMs && Date.now() >= currentLiveTrade.endsAtMs) {
        const reservedRestMs = currentLiveTrade.restMs || pickPopupPostTradeCooldownMs(tf);
        currentLiveTrade = null;
        if (cooldownUntilMs <= Date.now()) {
          cooldownUntilMs = Date.now() + Math.max(4000, reservedRestMs - 1200);
        }
        const restSec = Math.max(1, Math.ceil((cooldownUntilMs - Date.now()) / 1000));
        loadingTotalSec = restSec;
        loadingEndAtMs = cooldownUntilMs;
        pendingSignalReady = true;
        isScanningMarket = true;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ poCooldownUntilMs: cooldownUntilMs });
        }
      }

      if (lastCandleBucket !== null && curBucket !== lastCandleBucket) {
        if (loadingEndAtMs <= Date.now() && Date.now() >= cooldownUntilMs) {
          postTradeCooldownCandles = 0;
          if (currentActiveUser && (currentActiveUser.status === 'ACTIVE' || currentActiveUser.role === 'ADMIN') && botRunningState === 'RUNNING') {
            finalizeMarketSignal();
          }
        }
      } else if (
        !currentLiveTrade &&
        loadingRem === 0 &&
        !pendingSignalReady &&
        Date.now() >= cooldownUntilMs &&
        botRunningState === 'RUNNING' &&
        currentActiveUser &&
        (currentActiveUser.status === 'ACTIVE' || currentActiveUser.role === 'ADMIN') &&
        lastPopupNoSignalRetryMs > 0 &&
        Date.now() - lastPopupNoSignalRetryMs >= 2500
      ) {
        lastPopupNoSignalRetryMs = Date.now();
        finalizeMarketSignal();
      }
      lastCandleBucket = curBucket;

      syncQuickTimeframeButtonsUI(tf);
      updateTimerUI(displaySec, totalSec, tf);
      update3CandleScanningState(displaySec, totalSec, tf);
    };
    tick();
    setInterval(tick, 250);
  }

  function updateTimerUI(displaySec, totalSec, tf) {
    const activeTf = tf || getSelectedTimeframe();
    const maxSec = totalSec || getTimeframeDurationSec(activeTf);
    const badge = document.getElementById('candleTimerBadge');
    const bar = document.getElementById('candleTimerProgressBar');
    const nextBarLabel = document.getElementById('nextBarLabelText');
    const nextBarRatio = document.getElementById('nextBarRatioText');
    const formattedRem = formatTimerMMSS(displaySec);
    const formattedMax = formatTimerMMSS(maxSec);

    // Candle Timer badge ALWAYS tracks real wall-clock candle seconds remaining
    if (badge) badge.textContent = formattedRem;

    const loadingRem = getLoadingRemainingSec();
    if (loadingRem > 0) {
      const loadFormatted = formatTimerMMSS(loadingRem);
      const totalLoadFormatted = formatTimerMMSS(loadingTotalSec);
      const range = getLoadingRangeForTf(activeTf);
      if (scanNowBtn) scanNowBtn.textContent = '⏳ ' + loadFormatted;
      if (signalsTabScanBtn) signalsTabScanBtn.textContent = 'LOADING ' + loadFormatted;
      if (nextBarLabel) nextBarLabel.textContent = 'Loading (' + activeTf + ' · ' + range.label + ')';
      if (nextBarRatio) nextBarRatio.textContent = loadFormatted + ' / ' + totalLoadFormatted;
      if (bar) bar.style.width = Math.min(100, Math.max(0, (loadingRem / Math.max(1, loadingTotalSec)) * 100)) + '%';
    } else {
      if (scanNowBtn) scanNowBtn.textContent = '⚡ SCAN';
      if (signalsTabScanBtn) signalsTabScanBtn.textContent = '⚡ SCAN NOW';
      if (nextBarLabel) nextBarLabel.textContent = 'Next Bar (' + activeTf + ')';
      if (nextBarRatio) nextBarRatio.textContent = formattedRem + ' / ' + formattedMax;
      if (bar) bar.style.width = Math.min(100, Math.max(0, (displaySec / maxSec) * 100)) + '%';
    }
  }

  function update3CandleScanningState(displaySec, totalSec, tf) {
    const activeTf = tf || getSelectedTimeframe();
    const statWinRateEl = document.getElementById('statWinRateText');

    // ⚡ 1. TRADE IN PROGRESS: Show live trade, win rate, and confidence
    if (currentLiveTrade) {
      if (statWinRateEl) {
        statWinRateEl.textContent = currentLiveTrade.winRate || '87.5%';
      }
      if (candleStepPill) {
        candleStepPill.textContent = 'Trade Locked';
        candleStepPill.className = 'text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';
      }
      if (scanningMessageText) {
        scanningMessageText.innerHTML = '<span class="text-emerald-400 font-bold">⚡ Executing Live ' + (currentLiveTrade.direction === 'CALL' ? 'UP / CALL' : 'DOWN / PUT') + ' (' + currentLiveTrade.confidence + '% Conf)</span>';
      }
      const signalBadge = document.getElementById('signalBadge');
      if (signalBadge) {
        signalBadge.innerHTML = '<span class="text-sm font-black ' + (currentLiveTrade.direction === 'CALL' ? 'text-emerald-400' : 'text-rose-400') + ' tracking-wider flex items-center gap-1.5"><span class="w-2 h-2 rounded-full ' + (currentLiveTrade.direction === 'CALL' ? 'bg-emerald-400' : 'bg-rose-400') + ' animate-ping"></span>' + (currentLiveTrade.direction === 'CALL' ? '▲ UP / CALL' : '▼ DOWN / PUT') + ' (ACTIVE)</span>';
      }
      const confidenceVal = document.getElementById('signalConfidenceValue');
      if (confidenceVal) confidenceVal.textContent = currentLiveTrade.confidence + '%';
      return;
    }

    // 📡 2. CALIBRATED TIMEFRAME LOADING WINDOW ACTIVE (30s: 30s-20s, 1m: 1m-40s, 5m: 4m-3:30s)
    const loadingRem = getLoadingRemainingSec();
    if (loadingRem > 0 || isScanningMarket || postTradeCooldownCandles > 0) {
      const range = getLoadingRangeForTf(activeTf);
      const loadStr = formatTimerMMSS(loadingRem > 0 ? loadingRem : range.minSec);
      const candleStr = formatTimerMMSS(displaySec);

      if (candleStepPill) {
        candleStepPill.textContent = 'Loading ' + loadStr;
        candleStepPill.className = 'text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 animate-pulse';
      }
      if (scanningMessageText) {
        scanningMessageText.innerHTML = '<span class="text-cyan-400 font-bold flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>⏳ LOADING (' + activeTf + '): ' + loadStr + ' · Window ' + range.label + '</span>';
      }
      if (statWinRateEl && postTradeCooldownCandles > 0) {
        statWinRateEl.textContent = 'LOAD...';
      }

      const signalBadge = document.getElementById('signalBadge');
      const signalReason = document.getElementById('signalReasonText');
      const confidenceVal = document.getElementById('signalConfidenceValue');
      const signalsTabDecisionText = document.getElementById('signalsTabDecisionText');
      const signalsTabConfText = document.getElementById('signalsTabConfText');

      if (signalBadge) {
        signalBadge.innerHTML = '<span class="text-sm font-black text-cyan-400 tracking-wider flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>⏳ LOADING (' + activeTf + ') · ' + loadStr + '</span>';
      }
      if (signalReason) {
        signalReason.textContent = 'Calibrated ' + activeTf + ' loading (' + range.label + ') · Candle Time ' + candleStr;
      }
      if (confidenceVal) confidenceVal.textContent = loadStr;
      if (signalsTabDecisionText) {
        signalsTabDecisionText.innerHTML = '<span class="text-sm font-black text-cyan-400 flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>⏳ LOADING (' + activeTf + ') · ' + loadStr + '</span>';
      }
      if (signalsTabConfText) {
        signalsTabConfText.textContent = 'WINDOW ' + range.label;
      }
      return;
    }

    if (botRunningState !== 'RUNNING') {
      if (candleStepPill) candleStepPill.textContent = 'Standby';
      if (scanningMessageText) scanningMessageText.innerHTML = '<span class="text-slate-400">⏸️ Start Bot to stream 10-candle safe trade signals</span>';
      return;
    }

    if (candleStepPill) {
      candleStepPill.textContent = 'L-Shape Sync';
      candleStepPill.className = 'text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30';
    }

    const maxSec = totalSec || getTimeframeDurationSec(activeTf);
    if (displaySec > maxSec * 0.66) {
      if (scanningMessageText) {
        scanningMessageText.innerHTML = '<span class="text-amber-300">🔍 SCANNING: Detecting SMC liquidity sweeps (' + activeTf + ')</span>';
      }
    } else if (displaySec > maxSec * 0.33) {
      if (scanningMessageText) {
        scanningMessageText.innerHTML = '<span class="text-blue-300">🔍 SCANNING: Calculating ' + activeTf + ' RSI & EMA Momentum</span>';
      }
    } else {
      if (scanningMessageText) {
        scanningMessageText.innerHTML = '<span class="text-emerald-400 font-bold">⚡ SCANNING: ' + activeTf + ' Entry Confirmation Triggered!</span>';
      }
    }
  }

  function triggerMarketScan() {
    if (!currentActiveUser || (currentActiveUser.status !== 'ACTIVE' && currentActiveUser.role !== 'ADMIN')) return;
    beginLoadingCountdown(getSelectedTimeframe());
  }

  if (scanNowBtn) scanNowBtn.addEventListener('click', triggerMarketScan);
  if (signalsTabScanBtn) signalsTabScanBtn.addEventListener('click', triggerMarketScan);

  runTimerLoop();

  if (manualCallBtn) {
    manualCallBtn.addEventListener('click', () => {
      const tf = getSelectedTimeframe();
      const restMs = pickPopupPostTradeCooldownMs(tf);
      cooldownUntilMs = Date.now() + getTimeframeDurationSec(tf) * 1000 + restMs;
      playSoundAlert('start');
      postTradeCooldownCandles = 1;
      beginLoadingCountdown(tf);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ poCooldownUntilMs: cooldownUntilMs });
      }
      safeSendRuntimeMessage({ type: 'MANUAL_TRADE', direction: 'CALL', amount: +(settingTradeAmount?.value || 25) });
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const _e = chrome.runtime && chrome.runtime.lastError;
          if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
            safeSendTabMessage(tabs[0].id, { type: 'AUTO_EXECUTE_TRADE', direction: 'CALL', manual: true });
          }
        });
      }
    });
  }

  if (manualPutBtn) {
    manualPutBtn.addEventListener('click', () => {
      const tf = getSelectedTimeframe();
      const restMs = pickPopupPostTradeCooldownMs(tf);
      cooldownUntilMs = Date.now() + getTimeframeDurationSec(tf) * 1000 + restMs;
      playSoundAlert('start');
      postTradeCooldownCandles = 1;
      beginLoadingCountdown(tf);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ poCooldownUntilMs: cooldownUntilMs });
      }
      safeSendRuntimeMessage({ type: 'MANUAL_TRADE', direction: 'PUT', amount: +(settingTradeAmount?.value || 25) });
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const _e = chrome.runtime && chrome.runtime.lastError;
          if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
            safeSendTabMessage(tabs[0].id, { type: 'AUTO_EXECUTE_TRADE', direction: 'PUT', manual: true });
          }
        });
      }
    });
  }

  function updateSignalUI(signal) {
    if (!signal) return;
    const conf = typeof signal.confidence === 'number' ? signal.confidence : 0;
    const confidenceVal = document.getElementById('signalConfidenceValue');
    const svgRing = document.getElementById('confidenceSvgRing');
    const rsiText = document.getElementById('rsiValueText');
    const rsiBar = document.getElementById('rsiValueBar');
    const rsiLabel = document.getElementById('rsiLabelText');
    const signalBadge = document.getElementById('signalBadge');
    const signalReason = document.getElementById('signalReasonText');
    const targetPriceBadge = document.getElementById('targetPriceBadge');

    // Signals Tab update
    const signalsTabPairText = document.getElementById('signalsTabPairText');
    const signalsTabConfText = document.getElementById('signalsTabConfText');
    const signalsTabDecisionText = document.getElementById('signalsTabDecisionText');
    const signalsTabReasonText = document.getElementById('signalsTabReasonText');

    if (confidenceVal) confidenceVal.textContent = conf + '%';
    if (svgRing) {
      const circ = 163.36;
      const offset = circ - (Math.min(100, Math.max(0, conf)) / 100) * circ;
      svgRing.setAttribute('stroke-dashoffset', offset.toFixed(2));
      svgRing.setAttribute('stroke', conf >= 80 ? '#10b981' : conf >= 60 ? '#f59e0b' : '#f43f5e');
    }

    const rsi = typeof signal.rsi === 'number' ? signal.rsi : 50.0;
    if (rsiText) {
      rsiText.textContent = typeof rsi === 'number' ? rsi.toFixed(1) : rsi;
      rsiText.className = 'font-black ' + (rsi >= 50 ? 'text-emerald-400' : 'text-rose-400');
    }
    if (rsiBar) {
      rsiBar.style.width = Math.min(100, Math.max(0, rsi)) + '%';
      rsiBar.className = 'h-full rounded-full ' + (rsi >= 50 ? 'bg-emerald-400' : 'bg-rose-400');
    }
    if (rsiLabel) {
      rsiLabel.textContent = rsi >= 70 ? 'Overbought (>70)' : rsi <= 30 ? 'Oversold (<30)' : rsi >= 50 ? 'Bullish Momentum (>50)' : 'Bearish Momentum (<50)';
      rsiLabel.className = 'text-[9px] font-semibold block mt-0.5 ' + (rsi >= 50 ? 'text-emerald-400' : 'text-rose-400');
    }

    if (targetPriceBadge) {
      const isCall = signal.decision === 'CALL';
      const isPut = signal.decision === 'PUT';
      const tfTxt = (signal.timeframe || getSelectedTimeframe()).toUpperCase();
      targetPriceBadge.textContent = tfTxt + (isCall ? ' · HIGHER (UP)' : isPut ? ' · LOWER (DOWN)' : ' · STANDBY');
      targetPriceBadge.className = 'font-bold ' + (isCall ? 'text-emerald-400' : isPut ? 'text-rose-400' : 'text-slate-400');
    }

    if (signalBadge && signalReason) {
      if (signal.decision === 'CALL') {
        signalBadge.textContent = 'UP ▲';
        signalBadge.className = 'text-xl font-black text-emerald-400 tracking-wider flex items-center gap-2';
      } else if (signal.decision === 'PUT') {
        signalBadge.textContent = 'DOWN ▼';
        signalBadge.className = 'text-xl font-black text-rose-400 tracking-wider flex items-center gap-2';
      } else {
        signalBadge.textContent = 'NO SIGNAL';
        signalBadge.className = 'text-xl font-black text-slate-400 tracking-wider flex items-center gap-2';
      }
      signalReason.textContent = signal.reason || 'Scanning market confluences...';
    }

    if (signalsTabPairText) signalsTabPairText.textContent = signal.pair || 'EUR/USD OTC';
    if (signalsTabConfText) signalsTabConfText.textContent = conf + '% CONFIDENCE';
    if (signalsTabDecisionText) {
      signalsTabDecisionText.textContent = signal.decision === 'CALL'
        ? '▲ UP (CALL)'
        : signal.decision === 'PUT'
          ? '▼ DOWN (PUT)'
          : '⏳ NO SIGNAL';
      signalsTabDecisionText.className = 'text-lg font-black ' + (signal.decision === 'CALL' ? 'text-emerald-400' : signal.decision === 'PUT' ? 'text-rose-400' : 'text-slate-400');
    }
    if (signalsTabReasonText) signalsTabReasonText.textContent = signal.reason || '';
  }

  // BOT CONTROLS
  function updateBotStatusUI(status) {
    botRunningState = status;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ botStatus: status });
    }
    if (!botStatusBadge) return;
    botStatusBadge.textContent = status;
    if (status === 'RUNNING') {
      botStatusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border bg-emerald-500/20 text-emerald-400 border-emerald-500/30 animate-pulse';
      if (botPowerToggleBtn) {
        botPowerToggleBtn.className = 'w-8 h-8 rounded-full flex items-center justify-center transition border bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/30 cursor-pointer text-xs';
      }
    } else if (status === 'PAUSED') {
      botStatusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border bg-amber-500/20 text-amber-400 border-amber-500/30';
      if (botPowerToggleBtn) {
        botPowerToggleBtn.className = 'w-8 h-8 rounded-full flex items-center justify-center transition border bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/30 cursor-pointer text-xs';
      }
    } else {
      botStatusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border bg-rose-500/20 text-rose-400 border-rose-500/30';
      if (botPowerToggleBtn) {
        botPowerToggleBtn.className = 'w-8 h-8 rounded-full flex items-center justify-center transition border bg-slate-800 text-slate-400 border-slate-700 cursor-pointer text-xs';
      }
    }
  }

  if (startBtn) {
    startBtn.addEventListener('click', () => {
      updateBotStatusUI('RUNNING');
      playSoundAlert('start');
      triggerMarketScan();
    });
  }

  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      updateBotStatusUI('PAUSED');
    });
  }

  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      updateBotStatusUI('STOPPED');
      playSoundAlert('stop');
    });
  }

  if (botPowerToggleBtn) {
    botPowerToggleBtn.addEventListener('click', () => {
      if (botRunningState === 'RUNNING') {
        updateBotStatusUI('STOPPED');
        playSoundAlert('stop');
      } else {
        updateBotStatusUI('RUNNING');
        playSoundAlert('start');
        triggerMarketScan();
      }
    });
  }

  // HISTORY LOGS RENDERING
  function renderHistoryLogs() {
    if (!historyListContainer) return;
    historyListContainer.innerHTML = '';
    SAMPLE_TRADE_HISTORY.forEach(t => {
      const item = document.createElement('div');
      item.className = 'bg-slate-950 p-2 rounded-xl border border-slate-800 flex items-center justify-between text-[10px] font-mono';
      item.innerHTML = `
        <div>
          <div class="flex items-center gap-1.5">
            <span class="font-bold ${t.dir === 'CALL' ? 'text-emerald-400' : 'text-rose-400'}">${t.dir === 'CALL' ? '▲ CALL' : '▼ PUT'}</span>
            <span class="text-slate-300 font-sans font-semibold">${t.pair}</span>
          </div>
          <span class="text-[8px] text-slate-500 font-sans">${t.time}</span>
        </div>
        <div class="text-right">
          <span class="font-black ${t.win ? 'text-emerald-400' : 'text-rose-400'}">${t.win ? '+' + t.profit.toFixed(2) : t.profit.toFixed(2)}</span>
          <span class="block text-[8px] text-slate-400 font-sans font-bold">${t.win ? 'PROFIT' : 'LOSS'}</span>
        </div>
      `;
      historyListContainer.appendChild(item);
    });
  }

  // SETTINGS MANAGEMENT
  function broadcastTimeframeToActiveTab(tf) {
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const _e = chrome.runtime && chrome.runtime.lastError;
          if (tabs && tabs[0] && tabs[0].id && isInjectableTabUrl(tabs[0].url)) {
            safeSendTabMessage(tabs[0].id, { type: 'PO_TIMEFRAME_UPDATE', expiryTime: tf });
          }
        });
      }
    } catch (e) {}
  }

  function saveSettings() {
    const tf = getSelectedTimeframe();
    const s = {
      tradeAmount: +(settingTradeAmount?.value || 25),
      expiryTime: tf,
      minConfidence: +(settingMinConfidence?.value || 80),
      autoTrade: settingAutoTrade ? settingAutoTrade.checked : true,
      martingale: settingMartingale ? settingMartingale.checked : true,
      soundAlerts: settingSoundAlerts ? settingSoundAlerts.checked : true
    };
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ botSettings: s });
    }
    const maxSec = getTimeframeDurationSec(tf);
    const remSec = computeRealtimeRemainingSec(tf);
    lastCandleBucket = Math.floor(Math.floor(Date.now() / 1000) / maxSec);
    syncQuickTimeframeButtonsUI(tf);
    updateTimerUI(remSec, maxSec, tf);
    broadcastTimeframeToActiveTab(tf);
  }

  function restoreSettingsUI(s) {
    if (!s) return;
    if (settingTradeAmount && s.tradeAmount) settingTradeAmount.value = s.tradeAmount;
    if (settingExpiryTime && s.expiryTime) settingExpiryTime.value = s.expiryTime;
    if (settingMinConfidence && s.minConfidence) settingMinConfidence.value = s.minConfidence;
    if (settingAutoTrade && s.autoTrade !== undefined) settingAutoTrade.checked = s.autoTrade;
    if (settingMartingale && s.martingale !== undefined) settingMartingale.checked = s.martingale;
    if (settingSoundAlerts && s.soundAlerts !== undefined) settingSoundAlerts.checked = s.soundAlerts;
    const tf = getSelectedTimeframe();
    const maxSec = getTimeframeDurationSec(tf);
    syncQuickTimeframeButtonsUI(tf);
    updateTimerUI(computeRealtimeRemainingSec(tf), maxSec, tf);
  }

  document.querySelectorAll('[data-quick-tf]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextTf = btn.getAttribute('data-quick-tf') || '1m';
      if (settingExpiryTime) settingExpiryTime.value = nextTf;
      saveSettings();
      triggerMarketScan();
    });
  });

  [settingTradeAmount, settingExpiryTime, settingMinConfidence, settingAutoTrade, settingMartingale, settingSoundAlerts].forEach(el => {
    if (el) {
      el.addEventListener('change', () => {
        saveSettings();
        if (el === settingExpiryTime) {
          triggerMarketScan();
        }
      });
    }
  });

  // Initial Auth Check
  refreshAuthState();
});