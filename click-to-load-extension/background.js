const BLOCK_RULE_ID = 1;
let nextAllowId = 2;

const IMAGE_BLOCK_RULE = {
  id: BLOCK_RULE_ID,
  priority: 1,
  action: { type: 'block' },
  condition: {
    resourceTypes: ['image'],
  },
};

async function enableBlocking() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: [IMAGE_BLOCK_RULE],
    removeRuleIds: [BLOCK_RULE_ID],
  });
}

async function disableBlocking() {
  // Remove block rule and all allow rules
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const ids = rules.map((r) => r.id);
  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: [],
    removeRuleIds: ids,
  });
}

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
    const ruleId = nextAllowId++;
    // Use regexFilter for exact URL matching instead of urlFilter
    chrome.declarativeNetRequest.updateDynamicRules({
      addRules: [{
        id: ruleId,
        priority: 2,
        action: { type: 'allow' },
        condition: {
          regexFilter: msg.urlPattern,
          resourceTypes: ['image'],
        },
      }],
      removeRuleIds: [ruleId],
    }).then(() => {
      sendResponse({ ok: true });
    }).catch((err) => {
      console.error('Failed to add allow rule:', err);
      sendResponse({ ok: false });
    });
    return true;
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  if (enabled) await enableBlocking();
  chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: '#666' });
});

chrome.storage.local.get('enabled').then(({ enabled = true }) => {
  if (enabled) enableBlocking();
});
