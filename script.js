const STORAGE_KEY = 'class-todo-items-v2';
const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const categorySelect = document.getElementById('todo-category');
const dateInput = document.getElementById('todo-date');
const timeInput = document.getElementById('todo-time');
const list = document.getElementById('todo-list');
const emptyMessage = document.getElementById('empty-message');
const remainingCount = document.getElementById('remaining-count');
const clearCompletedBtn = document.getElementById('clear-completed-btn');
const notifyPermissionBtn = document.getElementById('notify-permission-btn');
const deadlineBanner = document.getElementById('deadline-banner');
const categoryFilters = document.getElementById('category-filters');

// カレンダー用要素
const calendarMonthLabel = document.getElementById('calendar-month-label');
const calendarGrid = document.getElementById('calendar-grid');
const prevMonthBtn = document.getElementById('prev-month-btn');
const nextMonthBtn = document.getElementById('next-month-btn');
const selectedDateTasks = document.getElementById('selected-date-tasks');

let todos = loadTodos();
let currentFilter = 'すべて';
let calDate = new Date();
let selectedDateStr = formatDateYMD(new Date());

// 初期の日付入力欄に今日の日付をセット
dateInput.value = selectedDateStr;

updateNotifyButton();
render();

// 10秒ごとに通知と上部バナーをチェック
setInterval(() => {
  checkNotifications();
  updateDeadlineBanner();
}, 10000);

// 通知ボタン
notifyPermissionBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) {
    alert('このブラウザは通知機能に対応していません。');
    return;
  }
  if (Notification.permission === 'granted') {
    alert('現在「通知オン」です。オフにする場合はブラウザのサイト設定から通知をブロックしてください。');
    return;
  }
  const permission = await Notification.requestPermission();
  updateNotifyButton();
  if (permission === 'granted') {
    new Notification('ToDoアプリ', { body: '通知オンになりました！' });
  }
});

function updateNotifyButton() {
  if (!('Notification' in window)) {
    notifyPermissionBtn.hidden = true;
    return;
  }
  notifyPermissionBtn.classList.remove('is-on', 'is-off', 'is-denied');
  if (Notification.permission === 'granted') {
    notifyPermissionBtn.textContent = '🔔 通知オン';
    notifyPermissionBtn.classList.add('is-on');
  } else if (Notification.permission === 'denied') {
    notifyPermissionBtn.textContent = '🚫 通知ブロック中';
    notifyPermissionBtn.classList.add('is-denied');
  } else {
    notifyPermissionBtn.textContent = '🔕 通知オフ';
    notifyPermissionBtn.classList.add('is-off');
  }
}

// タスクの追加
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  todos.push({
    id: crypto.randomUUID(),
    text,
    category: categorySelect.value,
    date: dateInput.value || '',
    time: timeInput.value || '',
    notified: false,
    completed: false
  });

  input.value = '';
  timeInput.value = '';
  saveAndRender();
  input.focus();
});

// カテゴリー絞り込み
categoryFilters.addEventListener('click', (event) => {
  const btn = event.target.closest('.filter-btn');
  if (!btn) return;
  currentFilter = btn.dataset.category;
  for (const el of categoryFilters.querySelectorAll('.filter-btn')) {
    el.classList.toggle('active', el === btn);
  }
  render();
});

// 完了済み一括削除
clearCompletedBtn.addEventListener('click', () => {
  todos = todos.filter(item => !item.completed);
  saveAndRender();
});

// カレンダー月移動
prevMonthBtn.addEventListener('click', () => {
  calDate.setMonth(calDate.getMonth() - 1);
  renderCalendar();
});

nextMonthBtn.addEventListener('click', () => {
  calDate.setMonth(calDate.getMonth() + 1);
  renderCalendar();
});

// 通知チェック（日付＋時刻）
function checkNotifications() {
  const now = new Date();
  const todayYMD = formatDateYMD(now);
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  let updated = false;

  for (const todo of todos) {
    if (todo.completed || !todo.time || todo.notified) continue;
    const isDateMatch = !todo.date || todo.date === todayYMD;
    if (isDateMatch && todo.time === currentHHMM) {
      todo.notified = true;
      updated = true;
      sendNotification(`[${todo.category}] ${todo.text}`);
    }
  }

  if (updated) {
    saveAndRender();
  }
}

function sendNotification(text) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('ToDoの期限です！', { body: text });
  } else {
    alert(`⏰ 期限です：${text}`);
  }
}

// 上部の期限お知らせバナー
function updateDeadlineBanner() {
  const now = new Date();
  const nowKey = `${formatDateYMD(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const datedTodos = todos
    .filter(t => !t.completed && (t.date || t.time))
    .map(t => {
      const d = t.date || formatDateYMD(now);
      const tm = t.time || '23:59';
      return { ...t, sortKey: `${d} ${tm}` };
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  if (datedTodos.length === 0) {
    deadlineBanner.hidden = true;
    return;
  }

  const overdue = datedTodos.find(t => t.sortKey < nowKey);
  if (overdue) {
    deadlineBanner.hidden = false;
    deadlineBanner.classList.add('is-overdue');
    deadlineBanner.textContent = `⚠️ 期限過ぎ：${formatDisplayDateTime(overdue.date, overdue.time)}「${overdue.text}」`;
    return;
  }

  const nextTodo = datedTodos[0];
  deadlineBanner.hidden = false;
  deadlineBanner.classList.remove('is-overdue');
  deadlineBanner.textContent = `⏰ 次の期限：${formatDisplayDateTime(nextTodo.date, nextTodo.time)}「${nextTodo.text}」`;
}

// 日付フォーマット用ヘルパー
function formatDateYMD(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDateTime(dateStr, timeStr) {
  let result = '';
  if (dateStr) {
    const [, m, d] = dateStr.split('-');
    result += `${Number(m)}月${Number(d)}日`;
  }
  if (timeStr) {
    result += (result ? ' ' : '') + timeStr;
  }
  return result;
}

function loadTodos() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function saveAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  render();
}

function render() {
  list.replaceChildren();

  const filteredTodos = currentFilter === 'すべて'
    ? todos
    : todos.filter(t => t.category === currentFilter);

  for (const todo of filteredTodos) {
    const item = document.createElement('li');
    item.className = 'todo-item' + (todo.completed ? ' completed' : '');

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = Boolean(todo.completed);
    check.setAttribute('aria-label', todo.text + 'を完了にする');
    check.addEventListener('change', () => {
      todo.completed = check.checked;
      saveAndRender();
    });

    const content = document.createElement('div');
    content.className = 'todo-content';

    const meta = document.createElement('div');
    meta.className = 'todo-meta';

    const catTag = document.createElement('span');
    catTag.className = 'cat-tag';
    catTag.dataset.cat = todo.category || 'その他';
    catTag.textContent = todo.category || 'その他';
    meta.append(catTag);

    if (todo.date || todo.time) {
      const timeBadge = document.createElement('span');
      timeBadge.className = 'todo-time';
      timeBadge.textContent = `📅 ${formatDisplayDateTime(todo.date, todo.time)}`;
      meta.append(timeBadge);
    }

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = todo.text;

    content.append(meta, text);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-button';
    deleteButton.textContent = '削除';
    deleteButton.setAttribute('aria-label', todo.text + 'を削除');
    deleteButton.addEventListener('click', () => {
      todos = todos.filter(t => t.id !== todo.id);
      saveAndRender();
    });

    item.append(check, content, deleteButton);
    list.append(item);
  }

  const remaining = todos.filter(t => !t.completed).length;
  const completedCount = todos.length - remaining;
  remainingCount.textContent = `残り ${remaining} 件`;
  clearCompletedBtn.hidden = completedCount === 0;
  emptyMessage.hidden = filteredTodos.length > 0;
  emptyMessage.textContent = todos.length === 0
    ? 'ToDoはありません。'
    : `「${currentFilter}」のToDoはありません。`;

  updateDeadlineBanner();
  renderCalendar();
}

// カレンダー描画
function renderCalendar() {
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  calendarMonthLabel.textContent = `${year}年 ${month + 1}月`;

  calendarGrid.replaceChildren();

  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const todayStr = formatDateYMD(new Date());

  // 空白セル
  for (let i = 0; i < firstDay; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.className = 'cal-day is-empty';
    calendarGrid.append(emptyCell);
  }

  // 日付セル
  for (let day = 1; day <= lastDate; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const hasTask = todos.some(t => !t.completed && t.date === dateStr);

    const dayBtn = document.createElement('button');
    dayBtn.type = 'button';
    dayBtn.className = 'cal-day';
    if (dateStr === todayStr) dayBtn.classList.add('is-today');
    if (dateStr === selectedDateStr) dayBtn.classList.add('is-selected');

    const numSpan = document.createElement('span');
    numSpan.textContent = day;
    dayBtn.append(numSpan);

    if (hasTask) {
      const dot = document.createElement('span');
      dot.className = 'cal-dot';
      dayBtn.append(dot);
    }

    dayBtn.addEventListener('click', () => {
      selectedDateStr = dateStr;
      dateInput.value = dateStr;
      renderCalendar();
    });

    calendarGrid.append(dayBtn);
  }

  renderSelectedDateTasks();
}

function renderSelectedDateTasks() {
  selectedDateTasks.replaceChildren();

  const [, m, d] = selectedDateStr.split('-');
  const title = document.createElement('p');
  title.className = 'selected-date-title';
  title.textContent = `${Number(m)}月${Number(d)}日の予定`;
  selectedDateTasks.append(title);

  const dayTodos = todos.filter(t => t.date === selectedDateStr);
  if (dayTodos.length === 0) {
    const none = document.createElement('p');
    none.style.margin = '0';
    none.style.color = 'var(--text-muted)';
    none.textContent = 'この日の予定はありません';
    selectedDateTasks.append(none);
    return;
  }

  const ul = document.createElement('ul');
  ul.className = 'selected-task-list';
  for (const t of dayTodos) {
    const li = document.createElement('li');
    const timePart = t.time ? `${t.time} ` : '';
    li.textContent = `${timePart}[${t.category}] ${t.text}${t.completed ? ' (完了)' : ''}`;
    ul.append(li);
  }
  selectedDateTasks.append(ul);
}