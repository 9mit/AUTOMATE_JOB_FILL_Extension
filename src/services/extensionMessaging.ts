/** Recover a missing content script in-place. Never reload an application tab. */
export async function sendToApplicationTab(tabId: number, message: { type: string; [key: string]: unknown }) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    // Only a missing receiver is safe to retry. A disconnected in-flight fill may have run.
    if (!/receiving end does not exist|could not establish connection/i.test(String(error))) throw error;
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['contentScript.js'] });
    return chrome.tabs.sendMessage(tabId, message);
  }
}
