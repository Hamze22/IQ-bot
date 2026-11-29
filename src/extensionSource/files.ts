import { ExtensionFile } from '../types';
import manifestJsonRaw from '../../manifest.json?raw';
import contentCssRaw from '../../content.css?raw';
import popupHtmlRaw from '../../popup.html?raw';
import popupCssRaw from '../../popup.css?raw';
import popupJsRaw from '../../popup.js?raw';
import backgroundJsRaw from '../../background.js?raw';
import contentJsRaw from '../../content.js?raw';
import strategyJsRaw from '../../strategy.js?raw';
import riskManagerJsRaw from '../../riskManager.js?raw';
import storageJsRaw from '../../storage.js?raw';
import utilsJsRaw from '../../utils.js?raw';

export const EXTENSION_FILES: ExtensionFile[] = [
  {
    name: 'manifest.json',
    description: 'Chrome Extension Manifest V3 configuration (v3.7.0)',
    type: 'json',
    content: manifestJsonRaw,
  },
  {
    name: 'content.css',
    description: 'Pocket Option Web page overlay styles & zero-lag full-viewport dynamic 10-candle L-Shape scanner layer',
    type: 'css',
    content: contentCssRaw,
  },
  {
    name: 'popup.html',
    description: 'Extension popup interface with signals, martingale, and $50 Lifetime VIP admin controls',
    type: 'html',
    content: popupHtmlRaw,
  },
  {
    name: 'popup.css',
    description: 'Popup dark/warm-light theme styling and animations',
    type: 'css',
    content: popupCssRaw,
  },
  {
    name: 'popup.js',
    description: 'Popup UI controller, account status sync, promo management, and live tab overlay injector',
    type: 'js',
    content: popupJsRaw,
  },
  {
    name: 'background.js',
    description: 'Service worker handling alarms, active tab overlay injection, and background strategy loop',
    type: 'js',
    content: backgroundJsRaw,
  },
  {
    name: 'content.js',
    description: 'Pocket Option DOM overlay widget & 60fps zero-lag 10-candle trend-morphing L-Shape scanner',
    type: 'js',
    content: contentJsRaw,
  },
  {
    name: 'strategy.js',
    description: '30s / 1m / 5m Multi-Timeframe Quantitative Binary Options Strategy Engine',
    type: 'js',
    content: strategyJsRaw,
  },
  {
    name: 'riskManager.js',
    description: 'Daily Stop-Loss, Take-Profit, and Consecutive Loss Risk Safeguard module',
    type: 'js',
    content: riskManagerJsRaw,
  },
  {
    name: 'storage.js',
    description: 'Unified Chrome local storage & fallback helper',
    type: 'js',
    content: storageJsRaw,
  },
  {
    name: 'utils.js',
    description: 'Audio alert synthesizer and Telegram signal dispatcher',
    type: 'js',
    content: utilsJsRaw,
  },
];
