import { sendToApplicationTab } from '../services/extensionMessaging';
import {
  deleteDuplicateApplications,
  getUniqueAppliesCount,
  STORAGE_KEYS,
} from '../services/db';
/**
 * AutoFillBot Chrome Extension Background Service Worker (Manifest V3)
 * Production-ready message router & tab lifecycle manager
 */

function safeBadgeCall(invoke: () => unknown): Promise<void> {
  try {
    return Promise.resolve(invoke())
      .then(() => undefined)
      .catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

async function safeSetBadgeText(details: chrome.action.BadgeTextDetails): Promise<void> {
  if (!chrome.action?.setBadgeText) return;
  if (details.tabId !== undefined && (typeof details.tabId !== 'number' || details.tabId < 0)) return;
  await safeBadgeCall(() => chrome.action.setBadgeText(details));
}

async function safeSetBadgeBackgroundColor(details: chrome.action.BadgeColorDetails): Promise<void> {
  if (!chrome.action?.setBadgeBackgroundColor) return;
  if (details.tabId !== undefined && (typeof details.tabId !== 'number' || details.tabId < 0)) return;
  await safeBadgeCall(() => chrome.action.setBadgeBackgroundColor(details));
}

async function safeSetTabBadge(tabId: number | undefined, text: string, color?: string): Promise<void> {
  if (typeof tabId !== 'number' || tabId < 0) return;
  if (chrome.tabs?.get) {
    try {
      await chrome.tabs.get(tabId);
    } catch {
      return; // Tab was closed before badge update ran
    }
  }
  await safeSetBadgeText({ text, tabId });
  if (color) {
    await safeSetBadgeBackgroundColor({ color, tabId });
  }
}

function safeCreateTab(url: string): void {
  try {
    Promise.resolve(chrome.tabs.create({ url })).catch(() => {});
  } catch {
    // Ignore tab creation errors if browser window is unavailable
  }
}

async function syncAppliesBadge(): Promise<number> {
  try {
    const count = await getUniqueAppliesCount();
    await safeSetBadgeText({ text: count > 0 ? String(count) : '' });
    if (count > 0) {
      await safeSetBadgeBackgroundColor({ color: '#0f766e' });
    }
    return count;
  } catch {
    return 0;
  }
}

void syncAppliesBadge();

if (chrome.runtime?.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    void deleteDuplicateApplications().finally(() => {
      void syncAppliesBadge();
    });
  });
}

if (chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes[STORAGE_KEYS.SUBMISSIONS] || changes[STORAGE_KEYS.DRAFTS])) {
      void syncAppliesBadge();
    }
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  void deleteDuplicateApplications().finally(() => {
    void syncAppliesBadge();
  });
  if (details.reason === chrome.runtime.OnInstalledReason.INSTALL) {
    safeCreateTab(chrome.runtime.getURL('dashboard.html?tab=onboarding'));
  }

  // Register Context Menus
  if (chrome.contextMenus) {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create(
        {
          id: 'autofillbot_fill_form',
          title: 'AutoFill Form with AutoFillBot',
          contexts: ['page', 'editable'],
        },
        () => {
          if (chrome.runtime?.lastError) {
            // Ignore duplicate ID warnings during background reloads
          }
        }
      );
      chrome.contextMenus.create(
        {
          id: 'autofillbot_open_dashboard',
          title: 'Open AutoFillBot Dashboard',
          contexts: ['action'],
        },
        () => {
          if (chrome.runtime?.lastError) {
            // Ignore duplicate ID warnings
          }
        }
      );
    });
  }
});

// Handle Context Menu clicks
if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'autofillbot_fill_form' && tab?.id) {
      sendToApplicationTab(tab.id, { type: 'AUTOFILLBOT_TRIGGER_FAST_AUTOFILL' }).catch(() => {});
    } else if (info.menuItemId === 'autofillbot_open_dashboard') {
      safeCreateTab(chrome.runtime.getURL('dashboard.html'));
    }
  });
}

// Handle Keyboard Shortcuts (Commands)
if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;

      if (command === 'trigger_autofill') {
        sendToApplicationTab(tab.id, { type: 'AUTOFILLBOT_TRIGGER_FAST_AUTOFILL' }).catch(() => {});
      } else if (command === 'toggle_assistant') {
        sendToApplicationTab(tab.id, { type: 'AUTOFILLBOT_TOGGLE_WIDGET' }).catch(() => {});
      }
    } catch (err) {
      console.error('AutoFillBot: Error handling shortcut command:', err);
    }
  });
}

// Manage communication between Content Scripts, Popup and Dashboard
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  switch (message.type) {
    case 'AUTOFILLBOT_SESSION_EXPIRED':
    case 'APPLYMATE_SESSION_EXPIRED': {
      void safeSetTabBadge(sender.tab?.id, '!', '#ef4444');
      sendResponse({ acknowledged: true });
      return false;
    }

    case 'AUTOFILLBOT_CLEAR_EXPIRED_BADGE':
    case 'APPLYMATE_CLEAR_EXPIRED_BADGE': {
      void safeSetTabBadge(sender.tab?.id, '');
      sendResponse({ acknowledged: true });
      return false;
    }

    case 'AUTOFILLBOT_SUBMISSION_RECORDED': {
      void syncAppliesBadge();
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number' && tabId >= 0) {
        void safeSetTabBadge(tabId, 'DONE', '#10b981');
        setTimeout(() => {
          void safeSetTabBadge(tabId, '').finally(() => {
            void syncAppliesBadge();
          });
        }, 5000);
      }
      sendResponse({ acknowledged: true });
      return false;
    }

    case 'AUTOFILLBOT_SYNC_BADGE': {
      syncAppliesBadge()
        .then(count => sendResponse({ acknowledged: true, count }))
        .catch(() => {});
      return true;
    }

    case 'AUTOFILLBOT_OPEN_DASHBOARD':
    case 'APPLYMATE_OPEN_DASHBOARD': {
      const query = message.tab ? `?tab=${encodeURIComponent(message.tab)}` : '';
      safeCreateTab(chrome.runtime.getURL(`dashboard.html${query}`));
      sendResponse({ acknowledged: true });
      return false;
    }

    case 'AUTOFILLBOT_PING':
    case 'APPLYMATE_PING': {
      sendResponse({ pong: true, time: Date.now(), version: '1.0.1' });
      return false;
    }

    case 'AUTOFILLBOT_PROXY_FETCH': {
      const { url, options } = message.payload || {};
      if (!url) {
        sendResponse({ success: false, error: 'Missing target URL for proxy fetch' });
        return false;
      }
      fetch(url, options)
        .then(async (res) => {
          const body = await res.text();
          const headers: Record<string, string> = {};
          res.headers.forEach((v, k) => {
            headers[k] = v;
          });
          sendResponse({
            success: true,
            status: res.status,
            statusText: res.statusText,
            ok: res.ok,
            headers,
            body,
          });
        })
        .catch((err) => {
          sendResponse({
            success: false,
            error: err?.message || 'Network request failed in background worker',
          });
        });
      return true; // Keep message channel open for async response
    }

    default:
      return false;
  }
});
