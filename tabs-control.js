(function() {

function durationToString(timeMs) {
  timeMs /= 1000;
  let hours = Math.floor(timeMs / 3600);
  timeMs -= hours * 3600;
  let minutes = Math.floor(timeMs / 60);
  timeMs -= minutes * 60;
  let seconds = Math.floor(timeMs);
  return [String(hours).padStart(2, '0'),
          String(minutes).padStart(2, '0'),
          String(seconds).padStart(2, '0')].join(':');
}

const START_TIME = Date.now();
function log() {
  let delta = durationToString(Date.now() - START_TIME);
  console.log.apply(console, [`[${delta}]`, ...arguments]);
}
function warn() {
  let delta = durationToString(Date.now() - START_TIME);
  console.warn.apply(console, [`[${delta}]`, ...arguments]);
}
function error() {
  let delta = durationToString(Date.now() - START_TIME);
  console.error.apply(console, [`[${delta}]`, ...arguments]);
}

log("MySimpleTabs!");

// windowId: number => chrome.Tab
let lastSelectedTabs = new Map();

// windowId: number => timestamp in msec: number
let windowOnCreateTimes = new Map();
const WINDOW_ON_CREATE_COOLDOWN_TIME_MS = 100;

function isInOnCreateCooldown(windowId) {
  let time = windowOnCreateTimes.get(windowId) || 0;
  return (Date.now() - time) < WINDOW_ON_CREATE_COOLDOWN_TIME_MS;
}

function updateSelectedTab(tab, stackTrace = []) {
  stackTrace.push("updateSelectedTab: " + tab.id);
  if (tab && tab.highlighted) {
    if (lastSelectedTabs.get(tab.windowId)?.id != tab.id) {
      log("Updating selected tab from:",
              {...lastSelectedTabs.get(tab.windowId)},
              "to:", {...tab},
              "Trace:", [...stackTrace].reverse());
    }
    lastSelectedTabs.set(tab.windowId, tab);
  }
}

function updateSelectedTabById(tabId, stackTrace = []) {
  stackTrace.push("updateSelectedTabById: tabId=" + tabId);
  chrome.tabs.get(tabId, (tab) => updateSelectedTab(tab, stackTrace));
}

function updateSelectedTabsForWindow(windowId, stackTrace = []) {
  stackTrace.push("updateSelectedTabsForWindow: windowId=" + windowId);
  if (windowId < 0) return;
  chrome.tabs.query({ active: true, windowId }, (tabs) => {
    for (let tab of tabs) updateSelectedTab(tab, stackTrace);
    log("updateSelectedTabsForWindow SUCCESS:", [...lastSelectedTabs.values()].map(v => ({...v})));
  });
}

function updateSelectedTabsForAllWindows(stackTrace = []) {
  stackTrace.push("updateSelectedTabsForAllWindows");
  chrome.tabs.query({ active: true }, (tabs) => {
    for (let tab of tabs) updateSelectedTab(tab, stackTrace);
    log("updateSelectedTabsForAllWindows SUCCESS:", [...lastSelectedTabs.values()].map(v => ({...v})));
  });
}

function moveTab(tabId, index, stackTrace = [], attempt = 0) {
  stackTrace.push("moveTab: tabId=" + tabId + " to index=" + index);
  chrome.tabs.move(tabId, { index }, () => {
    if (chrome.runtime.lastError) {
      const error = chrome.runtime.lastError.message;
      if (attempt < 5 && error == "Tabs cannot be edited right now (user may be dragging a tab).") {
        setTimeout(() => moveTab(tabId, index, stackTrace, attempt + 1), 50);
      } else {
        error("Failed to move tab %s to index %s (attempt: %s):", tabId, index, attempt, error);
      }
    } else {
      log("Successful moveTab:", tabId, "index:", index, "attempt:", attempt);
      updateSelectedTabById(tabId, stackTrace);
    }
  });
}

chrome.tabs.onActivated.addListener((activeInfo) => {
  log("chrome.tabs.onActivated:", activeInfo.tabId);
  updateSelectedTabById(activeInfo.tabId, ["chrome.tabs.onActivated"]);
});

// chrome.tabs.onAttached.addListener((tabId, attachInfo) => {
  // log("chrome.tabs.onAttached:", tabId);
  // updateSelectedTabById(tabId);
// });

chrome.tabs.onCreated.addListener((tab) => {
  if (isInOnCreateCooldown(tab.windowId)) {
    log("chrome.tabs.onCreated:", tab.id, "IGNORING due to cooldown!");
    windowOnCreateTimes.set(tab.windowId, Date.now());
    return;
  } else {
    log("chrome.tabs.onCreated:", tab.id);
  }
  let lastSelectedTab = lastSelectedTabs.get(tab.windowId);
  if (lastSelectedTab && tab.id != lastSelectedTab.id) {
    moveTab(tab.id, lastSelectedTab.index + 1, ["chrome.tabs.onCreated"]);
  } else {
    if (!lastSelectedTab) {
      warn("No last selected tab was found:", {...tab}, lastSelectedTabs);
    } else {
      warn("Newly open tab is already last selected! Fallback to openerTabId: " + tab.openerTabId, {...tab});
    }
    if (tab.openerTabId) {
      chrome.tabs.get(tab.openerTabId, (openerTab) => {
        moveTab(tab.id, openerTab.index + 1, ["chrome.tabs.onCreated"]);
      });
    } else {
      error("Failed to move new tab since there was no opener tabId:", tab);
    }
  }
});

// chrome.tabs.onDetached.addListener((tabId, detachInfo) => {
  // log("chrome.tabs.onDetached:", tabId, "oldWindowId:", detachInfo.oldWindowId);
  // updateSelectedTabsForWindow(detachInfo.oldWindowId);
// });

chrome.tabs.onHighlighted.addListener((highlightInfo) => {
  log("chrome.tabs.onHighlighted:", highlightInfo.tabIds);
  for (let tabId of highlightInfo.tabIds) {
    updateSelectedTabById(tabId, ["chrome.tabs.onHighlighted"]);
  }
});

// chrome.tabs.onMoved.addListener((tabId, moveInfo) => {
  // log("chrome.tabs.onMoved:", tabId);
  // updateSelectedTabById(tabId);
// });

// chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  // log("chrome.tabs.onRemoved:", tabId, "windowId:", removeInfo.windowId);
  // updateSelectedTabsForWindow(removeInfo.windowId);
// });

// chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
  // log("chrome.tabs.onReplaced:", addedTabId, "removedTabId:", removedTabId);
  // updateSelectedTabById(addedTabId);
// });

// chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // log("chrome.tabs.onUpdated:", tabId, changeInfo, tab);
  // updateSelectedTab(tab);
// });

chrome.windows.onFocusChanged.addListener((windowId) => {
  log("chrome.windows.onFocusChanged:", windowId);
})

chrome.windows.onCreated.addListener((window) => {
  log("chrome.windows.onCreated:", {...window});
  windowOnCreateTimes.set(window.id, Date.now());
})

chrome.runtime.onInstalled.addListener(() => {
  log("chrome.runtime.onInstalled");
  updateSelectedTabsForAllWindows(["chrome.runtime.onInstalled"]);
});

updateSelectedTabsForAllWindows(["#root"]);
log("Initialized!", [...lastSelectedTabs.values()].map(v => ({...v})));

})();
