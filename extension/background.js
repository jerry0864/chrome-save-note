chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'SAVE_NOTE') return false;

  const port = chrome.runtime.connectNative('com.savenote.host');
  let responded = false;

  function reply(data) {
    if (responded) return;
    responded = true;
    sendResponse(data);
    try { port.disconnect(); } catch (_) {}
  }

  port.onMessage.addListener((response) => {
    reply(response);
  });

  port.onDisconnect.addListener(() => {
    const err = chrome.runtime.lastError;
    reply({ success: false, error: err ? err.message : '本地程序已断开' });
  });

  port.postMessage(message.data);
  return true;
});
