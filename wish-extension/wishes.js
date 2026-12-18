// Keep old storage keys readable. The active wish's top-level entries were
// historically newer than its shelf copy. Always reconcile before editing.
function wishList(data) {
  const list = [...(data.wishes || [])];
  if (data.wish) {
    const id = data.wish.id || 'original';
    const index = list.findIndex(w => w.id === id);
    const entries = data.entries ?? list[index]?.entries ?? [];
    const current = {...data.wish, id, entries};
    if (index < 0) list.push(current);
    else list[index] = current;
  }
  return list.map(w => ({
    ...w,
    entries: (w.entries || []).map((row, i) => ({
      ...row, id: row.id || 'legacy-' + i, revision: row.revision ?? 0
    }))
  }));
}

function snapshot(wishes, activeId) {
  const active = wishes.find(w => w.id === activeId);
  if (!active) throw Error('找不到当前心愿，请刷新页面');
  const {entries, ...wish} = active;
  return {wish, entries, wishes};
}

function readWishes(data) {
  const wishes = wishList(data);
  if (!data.wish) return {...data, wishes};
  return {...data, ...snapshot(wishes, data.wish.id || 'original')};
}

function plan(fields, previous = {}) {
  const {name, goal, weekly, deadline = '', extras = 0, style, cover} = fields;
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      ![goal, weekly, extras].every(Number.isSafeInteger) ||
      goal <= 0 || weekly <= 0 || extras < 0 ||
      (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline))) {
    throw Error('请填写有效的名称、日期和金额');
  }
  const result = {...previous, name:name.trim(), goal, weekly, deadline, extras,
    style:['cd','mp3','tape'].includes(style) ? style : previous.style || 'cd'};
  if (cover && cover !== previous.cover) {
    if (typeof cover !== 'string' || !/^data:image\/jpeg;base64,/.test(cover) || cover.length >= 500000)
      throw Error('封面无效或过大');
    result.cover = cover;
  }
  return result;
}

function balance(wish) {
  return wish.entries.reduce((sum, row) => {
    const next = sum + row.amount;
    if (!Number.isSafeInteger(next)) throw Error('金额超出范围');
    return next;
  }, wish.initial);
}

function recordEntry(wish, message) {
  if (wish.completedAt) throw Error('已完成的心愿不能继续记账，请先恢复');
  const {operationId, entryId, revision, amount, note} = message;
  if (typeof operationId !== 'string' || !/^[a-f0-9-]{36}$/i.test(operationId) ||
      !Number.isSafeInteger(amount) || !amount || typeof note !== 'string' || note.length > 150)
    throw Error('储蓄记录无效');

  const entries = wish.entries;
  const duplicate = entries.find(r => r.id === operationId || r.lastEdit === operationId);
  if (duplicate) {
    if (duplicate.amount !== amount || duplicate.note !== note ||
        (entryId ? duplicate.id !== entryId : duplicate.id !== operationId))
      throw Error('这笔操作已处理，请核对记录后再试');
    return;
  }
  if (entryId != null) {
    const i = entries.findIndex(row => row.id === entryId);
    if (i < 0 || entries[i].revision !== revision)
      throw Error('这笔记录已变更，请关闭后重新打开更正');
    entries[i] = {...entries[i], amount, note, revision:revision + 1, lastEdit:operationId};
  } else {
    entries.push({id:operationId, revision:0, at:new Date().toISOString(), amount, note});
  }
  if (balance(wish) < 0) throw Error('取出金额不能超过已攒金额');
}

function updateWishes(data, message) {
  const wishes = wishList(data);
  const full = wishes.filter(w => !w.completedAt).length >= 3;
  if (message.type === 'createWish') {
    const {initial} = message.wish;
    if (full) throw Error('同时最多三个进行中的心愿，完成一个后再添加');
    if (!Number.isSafeInteger(initial) || initial < 0) throw Error('初始金额无效');
    const id = crypto.randomUUID();
    wishes.push({...plan(message.wish), initial, id, createdAt:new Date().toISOString(), entries:[]});
    return snapshot(wishes, id);
  }
  if (message.type === 'switchWish') return snapshot(wishes, message.id);

  // The dialog owns its target even if a different tab changes the active wish.
  const index = wishes.findIndex(w => w.id === message.wishId);
  if (!message.wishId || index < 0) throw Error('找不到对应心愿，请刷新页面');
  const target = wishes[index];
  switch (message.type) {
    case 'recordEntry':
      recordEntry(target, message);
      break;
    case 'editWish':
      wishes[index] = plan(message.fields, target);
      break;
    case 'linkProduct':
      if (typeof message.itemId !== 'string' || !/^\d*$/.test(message.itemId))
        throw Error('商品编号无效');
      target.itemId = message.itemId;
      break;
    case 'completeWish': {
      if (target.completedAt) throw Error('这个心愿已经完成');
      const {date, spent} = message;
      if (!Number.isSafeInteger(spent) || spent <= 0) throw Error('请填写实际花费');
      if (spent > balance(target)) throw Error('实际花费超过已攒金额，请先补记存入');
      const parsed = new Date(date + 'T00:00:00');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsed) ||
          parsed.getDate() !== Number(date.slice(-2)) || parsed > new Date())
        throw Error('请选择有效的购买日期');
      Object.assign(target, {completedAt:date, spent, memory:String(message.memory || '').slice(0,500)});
      break;
    }
    case 'reopenWish':
      if (target.completedAt && full) throw Error('已有三个进行中的心愿，请先完成一个');
      delete target.completedAt;
      delete target.spent;
      delete target.memory;
      break;
    default: throw Error('不支持的操作，请刷新页面');
  }
  return snapshot(wishes, data.wish?.id || 'original');
}
