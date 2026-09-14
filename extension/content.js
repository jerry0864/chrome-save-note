let popup = null;

// ---- 历史标签持久化（chrome.storage.local，扩展现有的唯一持久化机制）----
const TAGS_KEY = 'savenote_history_tags';

function getTags() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get(TAGS_KEY, (r) => {
        resolve(Array.isArray(r && r[TAGS_KEY]) ? r[TAGS_KEY] : []);
      });
    } catch (_) {
      resolve([]);
    }
  });
}

function setTags(arr) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set({ [TAGS_KEY]: arr }, () => resolve());
    } catch (_) {
      resolve();
    }
  });
}

// 规范化标签：已带 # 不重复添加；未带 # 自动补 #。允许只有一级（无 /）。
function normalizeTag(raw) {
  let t = (raw || '').trim();
  if (!t) return '';
  t = t.replace(/^#+/, ''); // 去掉开头的一个或多个 #
  t = t.trim();
  if (!t) return '';
  return '#' + t;
}

// ---- 划线弹窗开关（扩展图标 popup 中设置，全局共享、即时生效）----
const POPUP_ENABLED_KEY = 'savenote_popup_enabled';
let popupEnabled = true; // 未读取到配置前按默认开启

try {
  chrome.storage.local.get(POPUP_ENABLED_KEY, (r) => {
    popupEnabled = r[POPUP_ENABLED_KEY] !== false; // undefined -> 默认开启
  });
  // 开关改动后立即同步到所有已注入的页面，无需刷新或重载扩展
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[POPUP_ENABLED_KEY]) return;
    popupEnabled = changes[POPUP_ENABLED_KEY].newValue !== false;
    if (!popupEnabled) hidePopup(); // 关闭时收起已打开的弹窗
  });
} catch (_) {}

// 零尺寸固定容器，pointer-events:none 确保不阻断页面任何交互
const container = document.createElement('div');
container.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483647;';
(document.documentElement || document.body).appendChild(container);

// CSS Custom Highlight API：保留选中高亮而不修改 DOM
const _hlStyle = document.createElement('style');
_hlStyle.textContent = '::highlight(save-note-sel){background-color:rgba(74,144,226,0.35);}';
(document.head || document.documentElement).appendChild(_hlStyle);

function applySelectionHighlight(range) {
  if (!CSS.highlights) return;
  CSS.highlights.set('save-note-sel', new Highlight(range));
}

function clearSelectionHighlight() {
  if (CSS.highlights) CSS.highlights.delete('save-note-sel');
}

document.addEventListener('mouseup', (e) => {
  if (e.button !== 0) return;
  if (popup && popup.contains(e.target)) return;

  if (!popupEnabled) return;

  setTimeout(() => {
    const selection = window.getSelection();
    const text = selection ? selection.toString().trim() : '';
    if (!text) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    showPopup(rect, text, range);
  }, 30);
});

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (popup && !popup.contains(e.target)) {
    hidePopup();
  }
});

function showPopup(rect, selectedText, range) {
  hidePopup();
  applySelectionHighlight(range);

  const POPUP_W = 300;
  const POPUP_H = 200;
  const GAP = 8;

  let left = rect.left;
  let top = rect.bottom + GAP;

  if (left + POPUP_W > window.innerWidth - GAP) left = window.innerWidth - POPUP_W - GAP;
  if (left < GAP) left = GAP;
  if (top + POPUP_H > window.innerHeight - GAP) top = rect.top - POPUP_H - GAP;
  if (top < GAP) top = GAP;

  popup = document.createElement('div');
  popup.style.cssText = [
    'pointer-events:auto',
    'position:fixed',
    `left:${left}px`,
    `top:${top}px`,
    `width:${POPUP_W}px`,
    'background:#fff',
    'border:1px solid #d0d0d0',
    'border-radius:8px',
    'box-shadow:0 4px 20px rgba(0,0,0,0.15)',
    'padding:12px',
    'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    'font-size:14px',
    'box-sizing:border-box',
    'line-height:1.4',
  ].join(';');

  popup.innerHTML =
    '<div data-role="drag-handle" title="按住拖动" style="display:flex;align-items:center;gap:6px;' +
      'color:#888;font-size:12px;margin-bottom:6px;cursor:move;user-select:none;touch-action:none;">' +
      '<span style="flex:none;color:#c0c0c0;letter-spacing:1px;">⠿</span>' +
      '<span>添加评论后保存（Ctrl+Enter 快捷保存）</span>' +
    '</div>' +
    '<textarea style="width:100%;height:72px;border:1px solid #ddd;border-radius:4px;' +
      'padding:6px 8px;font-size:13px;resize:vertical;box-sizing:border-box;' +
      'outline:none;font-family:inherit;display:block;" placeholder="输入评论（可选）"></textarea>' +
    // 标签控件
    '<div data-role="tag-wrap" style="position:relative;margin-top:8px;">' +
      '<div data-role="tag-display" style="display:flex;align-items:center;justify-content:space-between;' +
        'border:1px solid #ddd;border-radius:4px;padding:6px 8px;font-size:13px;cursor:pointer;' +
        'background:#fff;box-sizing:border-box;user-select:none;">' +
        '<span data-role="tag-text" style="color:#888;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">选择标签</span>' +
        '<span data-role="tag-arrow" style="color:#888;margin-left:6px;flex:none;">▾</span>' +
      '</div>' +
      '<div data-role="tag-dropdown" style="display:none;position:absolute;left:0;right:0;top:calc(100% + 2px);' +
        'background:#fff;border:1px solid #d0d0d0;border-radius:4px;box-shadow:0 4px 12px rgba(0,0,0,0.15);' +
        'max-height:170px;overflow:auto;z-index:1;box-sizing:border-box;">' +
        '<div data-role="tag-list"></div>' +
        '<div style="display:flex;align-items:center;gap:6px;padding:6px 8px;border-top:1px solid #eee;">' +
          '<input data-role="tag-input" type="text" placeholder="新增标签" ' +
            'style="flex:1;border:1px solid #ddd;border-radius:4px;padding:4px 6px;font-size:13px;' +
            'outline:none;box-sizing:border-box;font-family:inherit;" />' +
          '<span data-role="tag-confirm" title="确认" ' +
            'style="cursor:pointer;color:#38a169;font-size:15px;flex:none;padding:0 2px;">✓</span>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;margin-top:8px;justify-content:flex-end;">' +
      '<button data-action="cancel" style="padding:5px 14px;border:1px solid #ddd;border-radius:4px;' +
        'background:#fff;cursor:pointer;font-size:13px;color:#666;">取消</button>' +
      '<button data-action="save" style="padding:5px 14px;border:none;border-radius:4px;' +
        'background:#4A90E2;color:#fff;cursor:pointer;font-size:13px;font-weight:500;">保存</button>' +
    '</div>' +
    '<div data-role="status" style="font-size:12px;margin-top:5px;text-align:center;min-height:15px;"></div>';

  container.appendChild(popup);

  const textarea = popup.querySelector('textarea');
  const saveBtn = popup.querySelector('[data-action="save"]');
  const statusEl = popup.querySelector('[data-role="status"]');

  const tagState = setupTagControl(popup);

  popup.addEventListener('mouseup', (e) => e.stopPropagation());

  makeDraggable(popup, popup.querySelector('[data-role="drag-handle"]'));

  popup.querySelector('[data-action="cancel"]').addEventListener('click', hidePopup);

  saveBtn.addEventListener('click', () => doSave(selectedText, textarea.value.trim(), tagState.getSelected(), saveBtn, statusEl));

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      doSave(selectedText, textarea.value.trim(), tagState.getSelected(), saveBtn, statusEl);
    }
  });
}

// 按住手柄拖动弹窗；位置始终夹在视口内，松手即止
function makeDraggable(el, handle) {
  if (!handle) return;

  let startX = 0, startY = 0, startLeft = 0, startTop = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();      // 避免拖动时选中文字
    e.stopPropagation();

    const rect = el.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    startLeft = rect.left;
    startTop = rect.top;

    // 拖动期间指针事件锁定在手柄上，移出弹窗甚至移出窗口也不丢失
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}

    const onMove = (ev) => {
      const maxLeft = window.innerWidth - el.offsetWidth;
      const maxTop = window.innerHeight - el.offsetHeight;
      const left = clamp(startLeft + (ev.clientX - startX), 0, Math.max(0, maxLeft));
      const top = clamp(startTop + (ev.clientY - startY), 0, Math.max(0, maxTop));
      el.style.left = left + 'px';
      el.style.top = top + 'px';
    };

    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// 标签控件的全部交互逻辑；返回 { getSelected() } 供保存时读取已选标签
function setupTagControl(root) {
  const displayEl = root.querySelector('[data-role="tag-display"]');
  const textEl = root.querySelector('[data-role="tag-text"]');
  const arrowEl = root.querySelector('[data-role="tag-arrow"]');
  const dropdownEl = root.querySelector('[data-role="tag-dropdown"]');
  const listEl = root.querySelector('[data-role="tag-list"]');
  const inputEl = root.querySelector('[data-role="tag-input"]');
  const confirmEl = root.querySelector('[data-role="tag-confirm"]');

  let history = [];           // 历史标签库（已规范化的字符串数组）
  let selected = [];          // 已提交、显示在文本控件上的标签（保存时使用）
  let working = new Set();     // 下拉打开期间的临时勾选集合
  let open = false;

  getTags().then((tags) => { history = tags; });

  function renderDisplay() {
    if (selected.length === 0) {
      textEl.textContent = '选择标签';
      textEl.style.color = '#888';
    } else {
      textEl.textContent = selected.join(' ');
      textEl.style.color = '#333';
    }
  }

  function renderList() {
    listEl.textContent = '';
    if (history.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:8px;font-size:12px;color:#aaa;text-align:center;';
      empty.textContent = '暂无历史标签';
      listEl.appendChild(empty);
      return;
    }
    history.forEach((tag) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 8px;font-size:13px;cursor:pointer;';

      const check = document.createElement('span');
      check.style.cssText = 'flex:none;width:16px;';
      check.textContent = working.has(tag) ? '☑' : '☐';

      const label = document.createElement('span');
      label.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      label.textContent = tag;

      const del = document.createElement('span');
      del.title = '从历史中删除';
      del.style.cssText = 'flex:none;cursor:pointer;color:#bbb;padding:0 2px;';
      del.textContent = '🗑';

      // 点击行（勾选区域）切换选中
      const toggle = () => {
        if (working.has(tag)) working.delete(tag);
        else working.add(tag);
        check.textContent = working.has(tag) ? '☑' : '☐';
      };
      check.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
      label.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });

      // 删除：从历史库永久移除，并同步移出当前选择
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        history = history.filter((t) => t !== tag);
        working.delete(tag);
        selected = selected.filter((t) => t !== tag);
        await setTags(history);
        renderList();
        renderDisplay();
      });

      row.appendChild(check);
      row.appendChild(label);
      row.appendChild(del);
      listEl.appendChild(row);
    });
  }

  function openDropdown() {
    open = true;
    working = new Set(selected);
    dropdownEl.style.display = 'block';
    arrowEl.textContent = '▴';
    renderList();
  }

  function closeDropdown() {
    open = false;
    dropdownEl.style.display = 'none';
    arrowEl.textContent = '▾';
  }

  // 提交：把输入框新标签 + 已勾选标签回填到文本控件并收起
  async function commit() {
    const fresh = normalizeTag(inputEl.value);
    if (fresh) {
      if (!history.includes(fresh)) {
        history.push(fresh);
        await setTags(history);
      }
      working.add(fresh);
      inputEl.value = '';
    }
    selected = history.filter((t) => working.has(t));
    renderDisplay();
    closeDropdown();
  }

  displayEl.addEventListener('click', () => {
    if (open) closeDropdown();
    else openDropdown();
  });

  confirmEl.addEventListener('click', commit);

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commit();
    }
  });

  renderDisplay();

  return {
    getSelected: () => selected.slice(),
  };
}

function hidePopup() {
  if (popup) {
    popup.remove();
    popup = null;
  }
  clearSelectionHighlight();
}

function doSave(selectedText, comment, tags, saveBtn, statusEl) {
  saveBtn.disabled = true;
  saveBtn.textContent = '保存中...';

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    setStatus(statusEl, '保存失败：本地程序无响应', true);
    saveBtn.disabled = false;
    saveBtn.textContent = '保存';
  }, 120000);

  chrome.runtime.sendMessage(
    {
      type: 'SAVE_NOTE',
      data: {
        selectedText,
        comment,
        tags: tags || [],
        url: window.location.href,
        title: document.title,
        time: (() => { const n = new Date(), p = v => String(v).padStart(2,'0'); return `${n.getFullYear()}-${p(n.getMonth()+1)}-${p(n.getDate())} ${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}`; })(),
      },
    },
    (response) => {
      clearTimeout(timer);
      if (timedOut) return;
      if (chrome.runtime.lastError) {
        setStatus(statusEl, '保存失败：' + chrome.runtime.lastError.message, true);
        saveBtn.disabled = false;
        saveBtn.textContent = '保存';
        return;
      }
      if (response && response.cancelled) {
        hidePopup();
        return;
      }
      if (response && response.success) {
        setStatus(statusEl, '已保存 ✓', false);
        setTimeout(hidePopup, 700);
      } else {
        setStatus(statusEl, '保存失败：' + ((response && response.error) || '未知错误'), true);
        saveBtn.disabled = false;
        saveBtn.textContent = '保存';
      }
    }
  );
}

function setStatus(el, msg, isError) {
  el.textContent = msg;
  el.style.color = isError ? '#e53e3e' : '#38a169';
}
