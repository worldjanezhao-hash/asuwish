class ExtensionConnectionError extends Error {
  constructor(message = '价格扩展未连接。请启用「心愿价格记录」扩展，再刷新本页。') {
    super(message);
  }
}

// One application runs both as an extension page and as a website.
const wishApi = (() => {
  const native = location.protocol === 'chrome-extension:';
  const local = !native && typeof localExperience !== 'undefined' ? localExperience : null;
  const pending = new Map();
  let mode, opening;
  let canRenameItems = false;
  const listeners = new Set();
  const notify = () => listeners.forEach(fn => fn());

  function extensionChanged() {
    if (mode !== 'extension') return;
    // Saving a wish triggers its own render. Keep a concurrent change pending
    // only in case that save fails and the page doesn't re-read the ledger.
    for (const job of pending.values()) {
      if (job.writesLedger) {
        job.changed = true;
        return;
      }
    }
    notify();
  }

  function finish(id, response) {
    const job = pending.get(id);
    if (!job) return;
    clearTimeout(job.timeout);
    pending.delete(id);
    if (!response?.ok) {
      job.reject(Error(response?.error || '扩展请求失败'));
      if (job.changed) extensionChanged();
    }
    else job.resolve(response);
  }
  if (native) {
    chrome.storage.onChanged.addListener(extensionChanged);
  } else {
    window.addEventListener('message', event => {
      if (event.source !== window || event.origin !== location.origin) return;
      const m = event.data;
      if (m?.channel === 'wish-changed') extensionChanged();
      if (m?.channel === 'wish-response') finish(m.requestId, m.response);
    });
  }

  function requestExtension(message, probe = false) {
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const priceJob = ['runNow','addItem','renameItem','removeItem','saveSettings'].includes(message.type);
      const job = {resolve, reject, writesLedger:!priceJob && message.type !== 'readState'};
      job.timeout = setTimeout(() => {
        pending.delete(requestId);
        if (probe) return resolve(null);
        reject(message.type === 'readState' ? new ExtensionConnectionError()
          : Error('扩展尚未返回结果，请核对记录后再试。'));
        if (job.changed) extensionChanged();
      }, probe ? 850 : priceJob ? 180000 : 5000);
      pending.set(requestId, job);
      if (native) {
        chrome.runtime.sendMessage(message).then(
          response => finish(requestId, response),
          error => finish(requestId, {error:error.message})
        );
      } else {
        window.postMessage({...message,requestId,channel:'wish-request'}, location.origin);
      }
    });
  }

  function checkExtension(response) {
    if (response.protocol !== 4 || !response.data)
      throw new ExtensionConnectionError('请重新加载心愿扩展，再刷新本页。');
    canRenameItems = response.canRenameItems === true;
  }

  // Only the initial, read-only probe may choose a different store. A late
  // response, failed write or disconnect must never redirect a ledger operation.
  async function connect() {
    const read = {type:'readState'};
    const response = local && location.protocol === 'file:'
      ? null : await requestExtension(read, Boolean(local));
    if (response) checkExtension(response);
    else local.onChanged(notify);
    mode = response ? 'extension' : 'local';
    window.dispatchEvent(new CustomEvent('wish-mode', {detail:{isLocal:mode === 'local'}}));
    return response || local.sendMessage(read);
  }

  async function sendMessage(message) {
    if (!mode) {
      const initial = await (opening ||= connect());
      opening = null;
      if (message.type === 'readState') return initial;
    }
    if (mode === 'local') return local.sendMessage(message);
    const result = await requestExtension(message);
    if (message.type === 'readState') checkExtension(result);
    return result;
  }

  async function get(keys) {
    const {data} = await sendMessage({type:'readState'});
    if (keys == null) return data;
    return Object.fromEntries([keys].flat().filter(k => k in data).map(k=>[k,data[k]]));
  }
  function itemLabel(item) {
    return item.customName || item.lastResult?.title || `商品 ${item.itemId}`;
  }
  return {get, sendMessage, itemLabel, get isLocal(){return mode === 'local';},
    get canRenameItems(){return canRenameItems;}, onChanged:fn => listeners.add(fn)};
})();
