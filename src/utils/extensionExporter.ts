import JSZip from 'jszip';
import { EXTENSION_FILES } from '../extensionSource/files';
import { authService } from '../services/authService';

// Valid 32x32 PNG base64 representation for Chrome Extension Icons
const ICON_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAACNSURBVFhH7ZYxDsAgDAM5e/9D+YBCRylS24mJmS1is44pAtXagS3pXk33ap7E34vE+eI3C2ABx3A2ADawDxE8G3ACeIADXAK+fA6wAJ5A8GzACeABDrAJ+PI5wAIs4BjOBsAG/iGCZwNOAA9wgE3Al88BFmABx3A2ADbwDxE8G3ACeIADbAK+3B821AL1uSAn4AAAAABJRU5ErkJggg==';

export async function downloadExtensionZip() {
  const zip = new JSZip();

  // Ensure every active user has a license key before packaging
  try {
    authService.ensureLicensesForAllActiveUsers(false);
  } catch (_e) {}

  const seedOrigins: string[] = [];
  try {
    if (typeof window !== 'undefined' && window.location?.origin?.startsWith('https://')) {
      seedOrigins.push(window.location.origin);
    }
  } catch (_e) {}

  const seedLicenses = authService.getLicenses().map((l) => ({
    id: l.id,
    licenseKey: l.licenseKey,
    status: l.status,
    ownerEmail: l.ownerEmail || '',
    plan: l.plan || 'LIFETIME',
    maxActivations: l.maxActivations || 0,
    activationCount: l.activationCount || 0,
    expiresAt: l.expiresAt || '',
  }));

  const seedUsers = authService
    .getUsers()
    .filter((u) => u && u.email && (u.status === 'ACTIVE' || u.approved || u.active || u.role === 'ADMIN'))
    .map((u) => ({
      id: u.id,
      uid: u.uid,
      email: u.email,
      role: u.role,
      status: u.status,
      approved: !!u.approved,
      active: !!u.active,
      plan: u.plan || 'LIFETIME',
      licenseKey: u.licenseKey || '',
      expiresAt: u.expiresAt || '',
    }));

  // Add all source files (with active licenses/users snapshot embedded into content.js & popup.js)
  EXTENSION_FILES.forEach((file) => {
    let content = file.content;
    if (file.name === 'content.js' || file.name === 'popup.js') {
      content = content
        .replace(
          '/*__PO_SEED_API_ORIGINS__*/[]/*__END_PO_SEED_API_ORIGINS__*/',
          JSON.stringify(seedOrigins)
        )
        .replace(
          '/*__PO_SEED_LICENSES__*/[]/*__END_PO_SEED_LICENSES__*/',
          JSON.stringify(seedLicenses)
        )
        .replace(
          '/*__PO_SEED_USERS__*/[]/*__END_PO_SEED_USERS__*/',
          JSON.stringify(seedUsers)
        );
    }
    zip.file(file.name, content);
  });

  // Create icons folder with valid PNG icon files
  const iconsFolder = zip.folder('icons');
  if (iconsFolder) {
    iconsFolder.file('icon16.png', ICON_BASE64, { base64: true });
    iconsFolder.file('icon48.png', ICON_BASE64, { base64: true });
    iconsFolder.file('icon128.png', ICON_BASE64, { base64: true });
  }

  zip.file(
    'README.txt',
    `Pocket Option AI Trading Assistant Pro Chrome Extension v3.7.0 (Latest Pro Build)\n` +
      `Updated: ${new Date().toLocaleString()}\n\n` +
      `What's Fixed & Updated in v3.7.0:\n` +
      `- Continuous Last-10-Candle L-Shape Scanner: Anchors directly onto the rightmost live candle bar so it never stops in the middle of the chart, morphing cleanly around the last 10 candles with clean SCANNING display\n` +
      `- Upgraded 30s / 1m / 5m Multi-Timeframe Strategies: Dedicated EMA, RSI, Bollinger Bands, and spike/squeeze protection calibrated per timeframe\n` +
      `- PC | Mobile Overlay Switcher: Toggle between full PC Extension Overlay and ultra-compact Mobile Extension Overlay\n` +
      `- Calibrated Timeframe Loading Windows: 30s TF loads 30s–20s, 1m TF loads 1m–40s, and 5m TF loads 4m–3:30s\n` +
      `- Live Balance & Account Sync + Silent Audio Mode across Popup & PO Overlay\n\n` +
      `Installation / Update Steps:\n` +
      `1. Unzip this package folder.\n` +
      `2. Open Google Chrome and go to chrome://extensions\n` +
      `3. Enable "Developer mode" (toggle switch in the top right corner).\n` +
      `4. Remove any older version of the extension first.\n` +
      `5. Click "Load unpacked" -> Select this unzipped folder.\n` +
      `6. Open Pocket Option (or click the Extension icon -> "SHOW PO AI OVERLAY ON TAB") to display the PO AI Overlay & Dynamic 10-Candle L-Shape Scanner immediately!`
  );

  const content = await zip.generateAsync({ type: 'blob' });

  // Trigger download with date tag to ensure fresh download
  const dateStr = new Date().toISOString().slice(0, 10);
  const timeStr = Date.now().toString().slice(-4);
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pocket-option-ai-extension-v3.7.0-PRO-LATEST-${dateStr}-${timeStr}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

