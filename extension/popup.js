// 与 content.js 共用同一个 storage key，默认（未设置时）视为开启
const POPUP_ENABLED_KEY = 'savenote_popup_enabled';

const checkbox = document.getElementById('popup-enabled');
const hintEl = document.getElementById('hint');

function renderHint(enabled) {
  hintEl.textContent = enabled
    ? '选中网页文字后会弹出评论窗。'
    : '已关闭：选中文字不再弹窗，划线不受影响。';
}

chrome.storage.local.get(POPUP_ENABLED_KEY, (r) => {
  const enabled = r[POPUP_ENABLED_KEY] !== false; // undefined -> 默认开启
  checkbox.checked = enabled;
  renderHint(enabled);
});

checkbox.addEventListener('change', () => {
  const enabled = checkbox.checked;
  chrome.storage.local.set({ [POPUP_ENABLED_KEY]: enabled });
  renderHint(enabled);
});
