const BLOCK_RULE_ID = 1;

// Derive next allow rule ID from existing rules to survive SW restarts
let nextAllowId = null;

async function getNextAllowId() {
  if (nextAllowId !== null) return nextAllowId++;
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const maxId = rules.reduce((max, r) => Math.max(max, r.id), BLOCK_RULE_ID);
  nextAllowId = maxId + 1;
  return nextAllowId++;
}

const IMAGE_BLOCK_RULE = {
  id: BLOCK_RULE_ID,
  priority: 1,
  action: { type: 'block' },
  condition: { resourceTypes: ['image'] },
};

async function enableBlocking() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: [IMAGE_BLOCK_RULE],
    removeRuleIds: [BLOCK_RULE_ID],
  });
}

async function disableBlocking() {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const ids = rules.map((r) => r.id);
  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: [],
    removeRuleIds: ids,
  });
  nextAllowId = BLOCK_RULE_ID + 1;
}

// Remove all allow rules (keep block rule intact)
async function clearAllowRules() {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const allowIds = rules.filter((r) => r.id !== BLOCK_RULE_ID).map((r) => r.id);
  if (allowIds.length === 0) return;
  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: [],
    removeRuleIds: allowIds,
  });
  nextAllowId = BLOCK_RULE_ID + 1;
}

// Clean up allow rules on navigation (new page = old allow rules irrelevant)
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    clearAllowRules();
  }
});

// Toggle enabled state on toolbar icon click
chrome.action.onClicked.addListener(async (tab) => {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  const newState = !enabled;
  await chrome.storage.local.set({ enabled: newState });

  if (newState) {
    await enableBlocking();
  } else {
    await disableBlocking();
  }

  chrome.action.setBadgeText({ text: newState ? '' : 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: '#666' });

  chrome.tabs.sendMessage(tab.id, { type: 'toggle', enabled: newState }).catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'getState') {
    chrome.storage.local.get('enabled').then(({ enabled = true }) => {
      sendResponse({ enabled });
    });
    return true;
  }
  if (msg.type === 'allowImage') {
    (async () => {
      try {
        const ruleId = await getNextAllowId();
        const url = msg.url;

        // Build the rule — use regexFilter for short URLs, urlFilter for long ones
        let condition;
        if (url.length <= 512) {
          condition = {
            regexFilter: url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
            resourceTypes: ['image'],
          };
        } else {
          // urlFilter: use the origin + path prefix (strip query params if needed)
          // '||' means "match domain", '*' is wildcard
          condition = {
            urlFilter: url,
            resourceTypes: ['image'],
          };
        }

        await chrome.declarativeNetRequest.updateDynamicRules({
          addRules: [{ id: ruleId, priority: 2, action: { type: 'allow' }, condition }],
          removeRuleIds: [ruleId],
        });
        sendResponse({ ok: true });
      } catch (err) {
        console.error('Failed to add allow rule:', err);
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  if (enabled) await enableBlocking();
  chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: '#666' });
});

// Ensure blocking on SW wake
chrome.storage.local.get('enabled').then(({ enabled = true }) => {
  if (enabled) enableBlocking();
});
