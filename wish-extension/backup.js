// Independent of chrome.storage.local quota. Never overwrite the pre-upgrade copy.
const stateKeys = ['wish','entries','wishes','watchItems','observations','settings'];
let firstBackup;
function ensureBackup() {
  if (!firstBackup) firstBackup = backupOnce().catch(error => {
    firstBackup = null;
    throw Error('升级前备份失败，已停止写入。' + error.message);
  });
  return firstBackup;
}

async function backupOnce() {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('asuwish-backups', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('snapshots');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    const key = 'before-0.9.0';
    const exists = await new Promise((resolve, reject) => {
      const req = db.transaction('snapshots').objectStore('snapshots').count(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (exists) return;
    const data = await chrome.storage.local.get(stateKeys);
    await new Promise((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || Error('写入中断'));
      tx.objectStore('snapshots').add({schemaVersion:3, exportedAt:new Date().toISOString(), ...data}, key);
    });
  } finally {
    db.close();
  }
}
