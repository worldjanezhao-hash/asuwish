// Home pages only. Use the extension's ledger rules without accessing its storage.
const localExperience = (() => {
  const key = 'asuwish:local:v1';
  const actions = new Set(['createWish','switchWish','editWish','completeWish','reopenWish','recordEntry']);

  function read() {
    let raw;
    try {
      raw = localStorage.getItem(key);
    } catch {
      throw Error('无法读取本地心愿，请允许此网站在浏览器中保存数据。');
    }
    if (raw === null) return {wishes:[]};
    try {
      const {wishes, activeId} = JSON.parse(raw);
      if (!wishes.every(w => w.id && Array.isArray(w.entries))) throw Error();
      return snapshot(wishes, activeId);
    } catch {
      throw Error('本地心愿数据无法读取，已停止写入以保留原记录。');
    }
  }

  function write(message) {
    const {wish, wishes} = updateWishes(read(), message);
    // Keep only one copy of each cover and entry. Rebuild the active view on read.
    try {
      localStorage.setItem(key, JSON.stringify({activeId:wish.id, wishes}));
    } catch (error) {
      throw Error(error.name === 'QuotaExceededError'
        ? '本地空间不足，未保存本次修改。请先备份心愿，或换用更小的封面。'
        : '本次修改未保存，请允许此网站在浏览器中保存数据。');
    }
    return {ok:true};
  }

  async function sendMessage(message) {
    if (message.type === 'readState') return {ok:true, data:read()};
    if (!actions.has(message.type)) throw Error('本地体验仅支持心愿记账，价格监测需要启用扩展。');
    // Read inside the lock so a second tab never edits a stale in-memory copy.
    if (globalThis.navigator?.locks) return navigator.locks.request(key, () => write(message));
    return write(message);
  }

  function onChanged(notify) {
    // Storage events only fire in other tabs. The writing page renders after save.
    window.addEventListener('storage', event => {
      if (event.storageArea === localStorage && (event.key === key || event.key === null)) notify();
    });
  }
  return {sendMessage, onChanged};
})();
