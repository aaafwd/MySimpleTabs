(function() {

console.log("MySimpleTabs!");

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
      console.log("Updating selected tab from:",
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
    console.log("updateSelectedTabsForWindow SUCCESS:", [...lastSelectedTabs.values()].map(v => ({...v})));
  });
}

function updateSelectedTabsForAllWindows(stackTrace = []) {
  stackTrace.push("updateSelectedTabsForAllWindows");
  chrome.tabs.query({ active: true }, (tabs) => {
    for (let tab of tabs) updateSelectedTab(tab, stackTrace);
    console.log("updateSelectedTabsForAllWindows SUCCESS:", [...lastSelectedTabs.values()].map(v => ({...v})));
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
        console.error("Failed to move tab %s to index %s (attempt: %s):", tabId, index, attempt, error);
      }
    } else {
      console.log("Successful moveTab:", tabId, "index:", index, "attempt:", attempt);
      updateSelectedTabById(tabId, stackTrace);
    }
  });
}

chrome.tabs.onActivated.addListener((activeInfo) => {
  console.log("chrome.tabs.onActivated:", activeInfo.tabId);
  updateSelectedTabById(activeInfo.tabId, ["chrome.tabs.onActivated"]);
});

// chrome.tabs.onAttached.addListener((tabId, attachInfo) => {
  // console.log("chrome.tabs.onAttached:", tabId);
  // updateSelectedTabById(tabId);
// });

chrome.tabs.onCreated.addListener((tab) => {
  if (isInOnCreateCooldown(tab.windowId)) {
    console.log("chrome.tabs.onCreated:", tab.id, "IGNORING due to cooldown!");
    return;
  } else {
    console.log("chrome.tabs.onCreated:", tab.id);
  }
  let lastSelectedTab = lastSelectedTabs.get(tab.windowId);
  if (lastSelectedTab && tab.id != lastSelectedTab.id) {
    moveTab(tab.id, lastSelectedTab.index + 1, ["chrome.tabs.onCreated"]);
  } else {
    if (!lastSelectedTab) {
      console.warn("No last selected tab was found:", {...tab}, lastSelectedTabs);
    } else {
      console.warn("Newly open tab is already last selected! Fallback to openerTabId: " + tab.openerTabId, {...tab});
    }
    if (tab.openerTabId) {
      chrome.tabs.get(tab.openerTabId, (openerTab) => {
        moveTab(tab.id, openerTab.index + 1, ["chrome.tabs.onCreated"]);
      });
    } else {
      console.error("Failed to move new tab since there was no opener tabId:", tab);
    }
  }
});

// chrome.tabs.onDetached.addListener((tabId, detachInfo) => {
  // console.log("chrome.tabs.onDetached:", tabId, "oldWindowId:", detachInfo.oldWindowId);
  // updateSelectedTabsForWindow(detachInfo.oldWindowId);
// });

chrome.tabs.onHighlighted.addListener((highlightInfo) => {
  console.log("chrome.tabs.onHighlighted:", highlightInfo.tabIds);
  for (let tabId of highlightInfo.tabIds) {
    updateSelectedTabById(tabId, ["chrome.tabs.onHighlighted"]);
  }
});

// chrome.tabs.onMoved.addListener((tabId, moveInfo) => {
  // console.log("chrome.tabs.onMoved:", tabId);
  // updateSelectedTabById(tabId);
// });

// chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  // console.log("chrome.tabs.onRemoved:", tabId, "windowId:", removeInfo.windowId);
  // updateSelectedTabsForWindow(removeInfo.windowId);
// });

// chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
  // console.log("chrome.tabs.onReplaced:", addedTabId, "removedTabId:", removedTabId);
  // updateSelectedTabById(addedTabId);
// });

// chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // console.log("chrome.tabs.onUpdated:", tabId, changeInfo, tab);
  // updateSelectedTab(tab);
// });

chrome.windows.onFocusChanged.addListener((windowId) => {
  console.log("chrome.windows.onFocusChanged:", windowId);
})

chrome.windows.onCreated.addListener((window) => {
  console.log("chrome.windows.onCreated:", {...window});
  windowOnCreateTimes.set(window.id, Date.now());
})

chrome.runtime.onInstalled.addListener(() => {
  console.log("chrome.runtime.onInstalled");
  updateSelectedTabsForAllWindows(["chrome.runtime.onInstalled"]);
});

updateSelectedTabsForAllWindows(["#root"]);
console.log("Initialized!", [...lastSelectedTabs.values()].map(v => ({...v})));

})();
