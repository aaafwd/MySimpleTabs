(function() {

console.log("MySimpleTabs!");

// windowId: number => chrome.Tab
let lastSelectedTabs = {};

function updateSelectedTab(tab) {
  if (tab && tab.highlighted) {
    lastSelectedTabs[tab.windowId] = tab;
  }
}

function updateSelectedTabById(tabId) {
  chrome.tabs.get(tabId, updateSelectedTab);
}

function updateSelectedTabsForWindow(windowId) {
  chrome.tabs.query({ active: true, windowId }, (tabs) => {
    for (let tab of tabs) updateSelectedTab(tab);
  });
}

function updateSelectedTabsForAllWindows() {
  chrome.tabs.query({ active: true }, (tabs) => {
    for (let tab of tabs) updateSelectedTab(tab);
  });
}

function moveTab(tabId, index, attempt = 0) {
  chrome.tabs.move(tabId, { index }, () => {
    if (chrome.runtime.lastError) {
      const error = chrome.runtime.lastError;
      if (attempt < 5 && error == "Error: Tabs cannot be edited right now (user may be dragging a tab).") {
        setTimeout(() => moveTab(tabId, index, attempt + 1), 50);
      } else {
        console.error("Failed to move tab %s to index %s (attempt: %s)", tabId, index, attempt);
      }
    } else {
      updateSelectedTabById(tabId);
    }
  });
}

chrome.tabs.onActivated.addListener((activeInfo) => {
  updateSelectedTabById(activeInfo.tabId);
});

chrome.tabs.onAttached.addListener((tabId, attachInfo) => {
  updateSelectedTabById(tabId);
});

chrome.tabs.onCreated.addListener((tab) => {
  let lastSelectedTab = lastSelectedTabs[tab.windowId];
  if (!lastSelectedTab) {
    console.error("Failed to move new tab since there was no last selected:", tab);
    return;
  }
  moveTab(tab.id, lastSelectedTab.index + 1)
});

chrome.tabs.onDetached.addListener((tabId, detachInfo) => {
  updateSelectedTabsForWindow(detachInfo.oldWindowId);
});

chrome.tabs.onHighlighted.addListener((highlightInfo) => {
  for (let tabId of highlightInfo.tabIds) {
    updateSelectedTabById(tabId);
  }
});

chrome.tabs.onMoved.addListener((tabId, moveInfo) => {
  updateSelectedTabById(tabId);
});

chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  updateSelectedTabsForWindow(removeInfo.windowId);
});

chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
  updateSelectedTabById(addedTabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  updateSelectedTab(tab);
});

updateSelectedTabsForAllWindows();
console.log("Initialized!");

})();
