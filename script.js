const TODO_KEY = 'class-todo-items-v1';
const NOTIFY_ENABLED_KEY = 'class-todo-notify-enabled-v1';
const NOTIFIED_LOG_KEY = 'class-todo-notified-log-v1';

function loadLocalData(key, fallback = []) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored !== null ? stored : fallback;
  } catch {
    return fallback;
  }
}

let todos = loadLocalData(TODO_KEY, []);

// =========================================================
// 日付計算ヘルパー
// =========================================================
function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysUntilDue(dueDateStr) {
  if (!dueDateStr) return null;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dueDateStr.split('-').map(Number);
  const dueMidnight = new Date(y, m - 1, d);
  return Math.round((dueMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
}

// =========================================================
// 締切リマインダー＆ブラウザ通知機能
// =========================================================
const notifyToggleBtn = document.getElementById('notify-toggle-btn');
const deadlineBanner = document.getElementById('deadline-banner');

function isNotifyEnabled() {
  return (
    'Notification' in window &&
    Notification.permission === 'granted' &&
    localStorage.getItem(NOTIFY_ENABLED_KEY) === 'true'
  );
}

function updateNotifyButtonUI() {
  if (!('Notification' in window)) {
    notifyToggleBtn.hidden = true;
    return;
  }
  if (isNotifyEnabled()) {
    notifyToggleBtn.textContent = '🔔 通知オン';
    notifyToggleBtn.classList.add('enabled');
  } else {
    notifyToggleBtn.textContent = '🔕 通知オフ';
    notifyToggleBtn.classList.remove('enabled');
  }
}

updateNotifyButtonUI();
notifyToggleBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) {
    alert('お使いのブラウザは通知機能に対応していません。');
    return;
  }

  if (isNotifyEnabled()) {
    localStorage.setItem(NOTIFY_ENABLED_KEY, 'false');
    updateNotifyButtonUI();
    return;
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission === 'granted') {
    localStorage.setItem(NOTIFY_ENABLED_KEY, 'true');
    updateNotifyButtonUI();
    new Notification('学習＆ToDo管理', {
      body: '締切1日前のリマインダー通知がオンになりました！'
    });
    checkAndSendTomorrowNotifications();
  } else {
    alert('ブラウザの設定で通知がブロックされています。URLバー左側のアイコン等から通知を許可してください。');
  }
});

function checkAndSendTomorrowNotifications() {
  if (!isNotifyEnabled()) return;

  const todayStr = getTodayDateString();
  const notifiedLog = loadLocalData(NOTIFIED_LOG_KEY, {});
  const targets = todos.filter((todo) => {
    if (todo.completed || !todo.dueDate) return false;
    const diff = getDaysUntilDue(todo.dueDate);
    return diff !== null && diff <= 1;
  });

  const newTargets = targets.filter((todo) => {
    const key = `${todo.id}_${todo.dueDate}_${todayStr}`;
    return !notifiedLog[key];
  });

  if (newTargets.length === 0) return;

  for (const todo of newTargets) {
    const diff = getDaysUntilDue(todo.dueDate);
    let prefix = '【締切1日前】';
    if (diff === 0) prefix = '【今日が締切】';
    if (diff < 0) prefix = '【期限切れ】';

    new Notification(`${prefix} ${todo.text}`, {
      body: `締切日: ${todo.dueDate}`
    });

    const key = `${todo.id}_${todo.dueDate}_${todayStr}`;
    notifiedLog[key] = true;
  }

  localStorage.setItem(NOTIFIED_LOG_KEY, JSON.stringify(notifiedLog));
}

function renderDeadlineBanner() {
  const upcoming = todos
    .filter((todo) => {
      if (todo.completed || !todo.dueDate) return false;
      const diff = getDaysUntilDue(todo.dueDate);
      return diff !== null && diff <= 7;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  if (upcoming.length === 0) {
    deadlineBanner.hidden = true;
    deadlineBanner.replaceChildren();
    return;
  }

  const hasUrgent = upcoming.some((t) => getDaysUntilDue(t.dueDate) <= 1);
  deadlineBanner.className = 'deadline-banner' + (hasUrgent ? ' urgent' : '');
  deadlineBanner.hidden = false;
  deadlineBanner.replaceChildren();

  const header = document.createElement('div');
  header.className = 'deadline-banner-header';
  header.textContent = `⏰ 締切が近いタスク（1週間以内）が ${upcoming.length}件 あります`;

  const list = document.createElement('ul');
  list.className = 'deadline-banner-list';

  for (const todo of upcoming) {
    const diff = getDaysUntilDue(todo.dueDate);
    const li = document.createElement('li');
    li.className = 'deadline-banner-item';

    const subjPrefix = todo.subject ? `[${todo.subject}] ` : '';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = `・${subjPrefix}${todo.text}（${todo.dueDate}）`;

    const tag = document.createElement('span');
    if (diff < 0) {
      tag.className = 'deadline-tag overdue';
      tag.textContent = `${Math.abs(diff)}日オーバー`;
    } else if (diff === 0) {
      tag.className = 'deadline-tag overdue';
      tag.textContent = '今日まで！';
    } else if (diff === 1) {
      tag.className = 'deadline-tag tomorrow';
      tag.textContent = 'あと1日（明日）';
    } else {
      tag.className = 'deadline-tag week';
      tag.textContent = `あと${diff}日`;
    }

    li.append(nameSpan, tag);
    list.append(li);
  }

  deadlineBanner.append(header, list);
}

// =========================================================
// ToDoリスト機能（教科・優先度・締切日・編集・並び替え）
// =========================================================
const todoForm = document.getElementById('todo-form');
const todoInput = document.getElementById('todo-input');
const subjectInput = document.getElementById('todo-subject');
const priorityInput = document.getElementById('todo-priority');
const dateInput = document.getElementById('todo-date');
const todoList = document.getElementById('todo-list');
const emptyMessage = document.getElementById('empty-message');
const taskCount = document.getElementById('task-count');
const subjectFilterSelect = document.getElementById('subject-filter-select');
const sortSelect = document.getElementById('sort-select');
const filterButtons = document.querySelectorAll('.filter-btn');
const clearCompletedBtn = document.getElementById('clear-completed-btn');

// カレンダー用要素
const calendarMonthLabel = document.getElementById('calendar-month-label');
const calendarGrid = document.getElementById('calendar-grid');
const prevMonthBtn = document.getElementById('prev-month-btn');
const nextMonthBtn = document.getElementById('next-month-btn');
const selectedDateTasks = document.getElementById('selected-date-tasks');

let currentFilter = 'all';
let currentSubjectFilter = 'all';
let currentSort = 'newest';
let calDate = new Date();
let selectedDateStr = getTodayDateString();

const PRIORITY_LABELS = { high: '高', medium: '中', low: '低' };
const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };

function saveAndRender() {
  localStorage.setItem(TODO_KEY, JSON.stringify(todos));
  renderTodos();
}

todoForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = todoInput.value.trim();
  if (!text) return;

  todos.unshift({
    id: crypto.randomUUID(),
    text,
    subject: subjectInput.value || '',
    priority: priorityInput.value || 'medium',
    dueDate: dateInput.value || '',
    completed: false
  });

  todoInput.value = '';
  subjectInput.value = '';
  priorityInput.value = 'medium';
  dateInput.value = '';
  saveAndRender();
  todoInput.focus();
});

filterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTodos();
  });
});

subjectFilterSelect.addEventListener('change', () => {
  currentSubjectFilter = subjectFilterSelect.value;
  renderTodos();
});

sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  renderTodos();
});

clearCompletedBtn.addEventListener('click', () => {
  const count = todos.filter(t => t.completed).length;
  if (count > 0 && confirm(`完了済みのタスク（${count}件）をすべて削除しますか？`)) {
    todos = todos.filter(t => !t.completed);
    saveAndRender();
  }
});

function startEditing(todo, contentElement, textElement) {
  const editInput = document.createElement('input');
  editInput.type = 'text';
  editInput.className = 'edit-input';
  editInput.value = todo.text;
  editInput.maxLength = 100;

  let finished = false;
  const finishEdit = (save) => {
    if (finished) return;
    finished = true;
    const newText = editInput.value.trim();
    if (save && newText) {
      todo.text = newText;
      saveAndRender();
    } else {
      renderTodos();
    }
  };

  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finishEdit(true);
    if (e.key === 'Escape') finishEdit(false);
  });
  editInput.addEventListener('blur', () => finishEdit(true));

  contentElement.replaceChild(editInput, textElement);
  editInput.focus();
  editInput.select();
}

function renderTodos() {
  renderDeadlineBanner();
  checkAndSendTomorrowNotifications();

  todoList.replaceChildren();

  const remainingCount = todos.filter(t => !t.completed).length;
  const completedCount = todos.length - remainingCount;
  taskCount.textContent = `残り ${remainingCount}件 / 全 ${todos.length}件`;
  clearCompletedBtn.hidden = completedCount === 0;

  let displayTodos = todos.filter((todo) => {
    if (currentFilter === 'active' && todo.completed) return false;
    if (currentFilter === 'completed' && !todo.completed) return false;
    if (currentSubjectFilter !== 'all' && (todo.subject || '') !== currentSubjectFilter) return false;
    return true;
  });

  if (currentSort === 'due') {
    displayTodos = [...displayTodos].sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  } else if (currentSort === 'priority') {
    displayTodos = [...displayTodos].sort((a, b) => {
      return PRIORITY_WEIGHT[b.priority || 'medium'] - PRIORITY_WEIGHT[a.priority || 'medium'];
    });
  }

  for (const todo of displayTodos) {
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

    const priorityKey = todo.priority || 'medium';
    const badge = document.createElement('span');
    badge.className = `priority-badge priority-${priorityKey}`;
    badge.textContent = PRIORITY_LABELS[priorityKey];

    item.append(check, badge);

    if (todo.subject) {
      const subjTag = document.createElement('span');
      subjTag.className = 'subject-tag';
      subjTag.textContent = todo.subject;
      item.append(subjTag);
    }

    const content = document.createElement('div');
    content.className = 'todo-content';

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = todo.text;
    text.title = 'ダブルクリックで編集';
    text.addEventListener('dblclick', () => startEditing(todo, content, text));
    content.append(text);

    if (todo.dueDate) {
      const due = document.createElement('span');
      const diff = getDaysUntilDue(todo.dueDate);
      const overdue = !todo.completed && diff !== null && diff < 0;
      const soon = !todo.completed && diff !== null && diff >= 0 && diff <= 7;

      due.className = 'todo-due' + (overdue ? ' overdue' : (soon ? ' soon' : ''));
      let suffix = '';
      if (overdue) suffix = '（期限切れ）';
      else if (!todo.completed && diff === 0) suffix = '（今日まで）';
      else if (!todo.completed && diff === 1) suffix = '（明日まで）';
      else if (soon) suffix = `（あと${diff}日）`;

      due.textContent = `期限: ${todo.dueDate}${suffix}`;
      content.append(due);
    }

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-button';
    editButton.textContent = '編集';
    editButton.addEventListener('click', () => startEditing(todo, content, text));

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-button';
    deleteButton.textContent = '削除';
    deleteButton.addEventListener('click', () => {
      if (confirm(`「${todo.text}」を削除しますか？`)) {
        todos = todos.filter(t => t.id !== todo.id);
        saveAndRender();
      }
    });

    actions.append(editButton, deleteButton);
    item.append(content, actions);
    todoList.append(item);
  }

  emptyMessage.hidden = displayTodos.length > 0;
  renderCalendar();
}

// =========================================================
// 右側：カレンダー描画機能
// =========================================================
prevMonthBtn.addEventListener('click', () => {
  calDate.setMonth(calDate.getMonth() - 1);
  renderCalendar();
});

nextMonthBtn.addEventListener('click', () => {
  calDate.setMonth(calDate.getMonth() + 1);
  renderCalendar();
});

function renderCalendar() {
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  calendarMonthLabel.textContent = `${year}年 ${month + 1}月`;

  calendarGrid.replaceChildren();

  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const todayStr = getTodayDateString();

  for (let i = 0; i < firstDay; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.className = 'cal-day is-empty';
    calendarGrid.append(emptyCell);
  }

  for (let day = 1; day <= lastDate; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const hasTask = todos.some(t => !t.completed && t.dueDate === dateStr);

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
  title.textContent = `${Number(m)}月${Number(d)}日の締切タスク`;
  selectedDateTasks.append(title);

  const dayTodos = todos.filter(t => t.dueDate === selectedDateStr);
  if (dayTodos.length === 0) {
    const none = document.createElement('p');
    none.style.margin = '0';
    none.style.color = 'var(--text-muted)';
    none.textContent = 'この日のタスクはありません';
    selectedDateTasks.append(none);
    return;
  }

  const ul = document.createElement('ul');
  ul.className = 'selected-task-list';
  for (const t of dayTodos) {
    const li = document.createElement('li');
    const subj = t.subject ? `[${t.subject}] ` : '';
    li.textContent = `${subj}${t.text}${t.completed ? ' (完了)' : ''}`;
    ul.append(li);
  }
  selectedDateTasks.append(ul);
}

renderTodos();

setInterval(() => {
  renderDeadlineBanner();
  checkAndSendTomorrowNotifications();
}, 60 * 60 * 1000);