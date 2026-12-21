const TODO_KEY = 'class-todo-items-v1';
const STUDY_KEY = 'class-study-logs-v1';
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
let studyLogs = loadLocalData(STUDY_KEY, []);

// =========================================================
// メインタブ切り替え
// =========================================================
const mainTabs = document.querySelectorAll('.main-tab');
const tabPanels = document.querySelectorAll('.tab-panel');
const navTodoBadge = document.getElementById('nav-todo-badge');

mainTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    mainTabs.forEach((t) => {
      const isSelected = t === tab;
      t.classList.toggle('active', isSelected);
      t.setAttribute('aria-selected', String(isSelected));
    });
    tabPanels.forEach((panel) => {
      const isTarget = panel.id === `tab-${target}`;
      panel.classList.toggle('active', isTarget);
      panel.hidden = !isTarget;
    });
    if (target === 'study') {
      renderStudyView();
    }
  });
});

// =========================================================
// 日付計算ヘルパー
// =========================================================
function formatDateYMD(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayDateString() {
  return formatDateYMD(new Date());
}

function getDaysUntilDue(dueDateStr) {
  if (!dueDateStr) return null;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dueDateStr.split('-').map(Number);
  const dueMidnight = new Date(y, m - 1, d);
  return Math.round((dueMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
}

// 指定日が含まれる週の「月曜日」を返す
function getMonday(dateObj) {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const day = d.getDay(); // 0(日)〜6(土)
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatMinutes(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0 && m === 0) return '0分';
  if (h === 0) return `${m}分`;
  return `${h}時間${m}分`;
}

// グラフ上の数値用（スマホ幅では短く表示して重なりを防ぐ）
function formatMinutesCompact(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}m`;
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

  for (const todo of targets) {
    const key = `${todo.id}_${todo.dueDate}_${todayStr}`;
    if (notifiedLog[key]) continue;
    const diff = getDaysUntilDue(todo.dueDate);
    let prefix = '【締切1日前】';
    if (diff === 0) prefix = '【今日が締切】';
    if (diff < 0) prefix = '【期限切れ】';
    new Notification(`${prefix} ${todo.text}`, { body: `締切日: ${todo.dueDate}` });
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
// タブ1：ToDoリスト＆右側カレンダー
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

function saveAndRenderTodos() {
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
  saveAndRenderTodos();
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
    saveAndRenderTodos();
  }
});

function startEditing(todo, contentElement, textElement) {
  const editInput = document.createElement('input');
  editInput.type = 'text';
  editInput.className = 'edit-input';
  editInput.value = todo.text;
  editInput.maxLength = 100;
  editInput.setAttribute('autocomplete', 'off');

  let finished = false;
  const finishEdit = (save) => {
    if (finished) return;
    finished = true;
    const newText = editInput.value.trim();
    if (save && newText) {
      todo.text = newText;
      saveAndRenderTodos();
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
  navTodoBadge.textContent = String(remainingCount);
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
    check.addEventListener('change', () => {
      todo.completed = check.checked;
      saveAndRenderTodos();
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
        saveAndRenderTodos();
      }
    });

    actions.append(editButton, deleteButton);
    item.append(content, actions);
    todoList.append(item);
  }

  emptyMessage.hidden = displayTodos.length > 0;
  renderCalendar();
}

// カレンダー描画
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

// =========================================================
// タブ2：勉強時間の記録＆週別グラフ（複数選択削除＆時間編集）
// =========================================================
const studyForm = document.getElementById('study-form');
const studyDateInput = document.getElementById('study-date');
const studySubjectInput = document.getElementById('study-subject');
const studyHoursInput = document.getElementById('study-hours');
const studyMinutesInput = document.getElementById('study-minutes');
const studyMemoInput = document.getElementById('study-memo');

const prevWeekBtn = document.getElementById('prev-week-btn');
const nextWeekBtn = document.getElementById('next-week-btn');
const thisWeekBtn = document.getElementById('this-week-btn');
const weekRangeLabel = document.getElementById('week-range-label');
const weekTotalText = document.getElementById('week-total-text');
const prevWeekTotalText = document.getElementById('prev-week-total-text');
const studyLegend = document.getElementById('study-legend');
const studyChart = document.getElementById('study-chart');
const studyTableBody = document.getElementById('study-table-body');
const studyTableFoot = document.getElementById('study-table-foot');
const studyLogsList = document.getElementById('study-logs-list');
const studyEmptyMessage = document.getElementById('study-empty-message');
const studyBulkBar = document.getElementById('study-bulk-bar');
const studySelectAll = document.getElementById('study-select-all');
const deleteSelectedStudyBtn = document.getElementById('delete-selected-study-btn');

// 初期日付は今日
studyDateInput.value = getTodayDateString();
let currentWeekMonday = getMonday(new Date());
let selectedStudyIds = new Set();
let editingStudyId = null;

const CHART_GROUPS = [
  { key: '国語', label: '国語', color: '#ef4444' },
  { key: '数学', label: '数学', color: '#3b82f6' },
  { key: '英語', label: '英語', color: '#f59e0b' },
  { key: 'その他', label: 'その他', color: '#10b981' }
];

function getChartGroupKey(subject) {
  if (subject === '国語' || subject === '数学' || subject === '英語') {
    return subject;
  }
  return 'その他';
}

function saveAndRenderStudy() {
  localStorage.setItem(STUDY_KEY, JSON.stringify(studyLogs));
  renderStudyView();
}

function updateStudyBulkControls(weekLogIds) {
  const checkedInWeek = weekLogIds.filter(id => selectedStudyIds.has(id));
  const count = checkedInWeek.length;

  studySelectAll.checked = weekLogIds.length > 0 && count === weekLogIds.length;
  studySelectAll.indeterminate = count > 0 && count < weekLogIds.length;

  deleteSelectedStudyBtn.disabled = count === 0;
  deleteSelectedStudyBtn.textContent = count > 0
    ? `選択した${count}件を削除`
    : '選択した記録を削除';
}

studySelectAll.addEventListener('change', () => {
  const checkboxes = studyLogsList.querySelectorAll('.study-log-check');
  checkboxes.forEach((cb) => {
    cb.checked = studySelectAll.checked;
    if (studySelectAll.checked) {
      selectedStudyIds.add(cb.dataset.id);
    } else {
      selectedStudyIds.delete(cb.dataset.id);
    }
  });
  const weekLogIds = Array.from(checkboxes).map(cb => cb.dataset.id);
  updateStudyBulkControls(weekLogIds);
});

deleteSelectedStudyBtn.addEventListener('click', () => {
  const count = selectedStudyIds.size;
  if (count === 0) return;
  if (confirm(`選択した勉強記録（${count}件）をまとめて削除しますか？`)) {
    studyLogs = studyLogs.filter(l => !selectedStudyIds.has(l.id));
    selectedStudyIds.clear();
    editingStudyId = null;
    saveAndRenderStudy();
  }
});

studyForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const date = studyDateInput.value;
  const subject = studySubjectInput.value;
  const hours = Number(studyHoursInput.value) || 0;
  const minutes = Number(studyMinutesInput.value) || 0;
  const totalMinutes = hours * 60 + minutes;

  if (!date || totalMinutes <= 0) {
    alert('1分以上の勉強時間を入力してください。');
    return;
  }

  studyLogs.unshift({
    id: crypto.randomUUID(),
    date,
    subject,
    minutes: totalMinutes,
    memo: studyMemoInput.value.trim()
  });

  studyHoursInput.value = '0';
  studyMinutesInput.value = '30';
  studyMemoInput.value = '';
  saveAndRenderStudy();
});

prevWeekBtn.addEventListener('click', () => {
  currentWeekMonday.setDate(currentWeekMonday.getDate() - 7);
  selectedStudyIds.clear();
  editingStudyId = null;
  renderStudyView();
});

nextWeekBtn.addEventListener('click', () => {
  currentWeekMonday.setDate(currentWeekMonday.getDate() + 7);
  selectedStudyIds.clear();
  editingStudyId = null;
  renderStudyView();
});

thisWeekBtn.addEventListener('click', () => {
  currentWeekMonday = getMonday(new Date());
  selectedStudyIds.clear();
  editingStudyId = null;
  renderStudyView();
});

function renderStudyView() {
  // 凡例の描画
  studyLegend.replaceChildren();
  for (const g of CHART_GROUPS) {
    const item = document.createElement('span');
    item.className = 'legend-item';
    const box = document.createElement('span');
    box.className = 'legend-color';
    box.style.backgroundColor = g.color;
    item.append(box, document.createTextNode(g.label));
    studyLegend.append(item);
  }

  // 表示中の週の7日間（月〜日）を作成
  const dayNames = ['月', '火', '水', '木', '金', '土', '日'];
  const weekDays = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(currentWeekMonday);
    d.setDate(currentWeekMonday.getDate() + i);
    weekDays.push({
      dateStr: formatDateYMD(d),
      shortDate: `${d.getMonth() + 1}/${d.getDate()}`,
      dayName: dayNames[i],
      groups: { '国語': 0, '数学': 0, '英語': 0, 'その他': 0 },
      total: 0
    });
  }

  const startStr = weekDays[0].dateStr;
  const endStr = weekDays[6].dateStr;
  weekRangeLabel.textContent = `${startStr.replace(/-/g, '/')} 〜 ${weekDays[6].shortDate}`;

  // 前の週の範囲
  const prevMon = new Date(currentWeekMonday);
  prevMon.setDate(prevMon.getDate() - 7);
  const prevSun = new Date(prevMon);
  prevSun.setDate(prevSun.getDate() + 6);
  const prevStartStr = formatDateYMD(prevMon);
  const prevEndStr = formatDateYMD(prevSun);

  let weekTotal = 0;
  let prevWeekTotal = 0;
  const groupTotals = { '国語': 0, '数学': 0, '英語': 0, 'その他': 0 };
  const thisWeekLogs = [];

  for (const log of studyLogs) {
    if (log.date >= prevStartStr && log.date <= prevEndStr) {
      prevWeekTotal += log.minutes;
    }
    if (log.date >= startStr && log.date <= endStr) {
      thisWeekLogs.push(log);
      weekTotal += log.minutes;
      const gKey = getChartGroupKey(log.subject);
      groupTotals[gKey] += log.minutes;
      const dayObj = weekDays.find(d => d.dateStr === log.date);
      if (dayObj) {
        dayObj.groups[gKey] += log.minutes;
        dayObj.total += log.minutes;
      }
    }
  }

  weekTotalText.textContent = formatMinutes(weekTotal);
  prevWeekTotalText.textContent = formatMinutes(prevWeekTotal);

  // 積み上げ棒グラフの描画
  studyChart.replaceChildren();
  const maxMinutes = Math.max(60, ...weekDays.map(d => d.total));
  const isCompactScreen = window.innerWidth <= 640;

  for (const day of weekDays) {
    const col = document.createElement('div');
    col.className = 'chart-col';

    const val = document.createElement('div');
    val.className = 'chart-value';
    if (day.total > 0) {
      val.textContent = isCompactScreen
        ? formatMinutesCompact(day.total)
        : formatMinutes(day.total);
    }

    const track = document.createElement('div');
    track.className = 'chart-bar-track';

    for (const g of CHART_GROUPS) {
      const m = day.groups[g.key];
      if (m <= 0) continue;
      const seg = document.createElement('div');
      seg.className = 'chart-segment';
      seg.style.height = `${(m / maxMinutes) * 100}%`;
      seg.style.backgroundColor = g.color;
      seg.title = `${day.dayName}曜日 ${g.key}: ${formatMinutes(m)}`;
      track.append(seg);
    }

    const label = document.createElement('div');
    label.className = 'chart-day-label';
    label.innerHTML = `${day.dayName}<span>${day.shortDate}</span>`;

    col.append(val, track, label);
    studyChart.append(col);
  }

  // 曜日・教科ごとの内訳テーブル
  studyTableBody.replaceChildren();
  for (const day of weekDays) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${day.dayName}</strong> (${day.shortDate})</td>
      <td>${formatMinutes(day.groups['国語'])}</td>
      <td>${formatMinutes(day.groups['数学'])}</td>
      <td>${formatMinutes(day.groups['英語'])}</td>
      <td>${formatMinutes(day.groups['その他'])}</td>
      <td><strong>${formatMinutes(day.total)}</strong></td>
    `;
    studyTableBody.append(tr);
  }

  studyTableFoot.innerHTML = `
    <tr>
      <td>週間合計</td>
      <td>${formatMinutes(groupTotals['国語'])}</td>
      <td>${formatMinutes(groupTotals['数学'])}</td>
      <td>${formatMinutes(groupTotals['英語'])}</td>
      <td>${formatMinutes(groupTotals['その他'])}</td>
      <td>${formatMinutes(weekTotal)}</td>
    </tr>
  `;

  // この週の記録一覧（複数選択削除＆時間編集）
  studyLogsList.replaceChildren();
  thisWeekLogs.sort((a, b) => b.date.localeCompare(a.date));
  const weekLogIds = thisWeekLogs.map(l => l.id);

  for (const log of thisWeekLogs) {
    const li = document.createElement('li');
    li.className = 'study-log-item';

    const info = document.createElement('div');
    info.className = 'study-log-info';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'study-log-check';
    check.dataset.id = log.id;
    check.checked = selectedStudyIds.has(log.id);
    check.addEventListener('change', () => {
      if (check.checked) {
        selectedStudyIds.add(log.id);
      } else {
        selectedStudyIds.delete(log.id);
      }
      updateStudyBulkControls(weekLogIds);
    });

    const dateSpan = document.createElement('span');
    dateSpan.textContent = log.date;

    const subjTag = document.createElement('span');
    subjTag.className = 'subject-tag';
    subjTag.textContent = log.subject;

    info.append(check, dateSpan, subjTag);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    if (editingStudyId === log.id) {
      const hVal = Math.floor(log.minutes / 60);
      const mVal = log.minutes % 60;

      const editWrap = document.createElement('span');
      editWrap.className = 'inline-time-edit';

      const hInput = document.createElement('input');
      hInput.type = 'number';
      hInput.min = '0';
      hInput.max = '24';
      hInput.value = String(hVal);

      const mInput = document.createElement('input');
      mInput.type = 'number';
      mInput.min = '0';
      mInput.max = '59';
      mInput.value = String(mVal);

      editWrap.append(hInput, document.createTextNode('時間'), mInput, document.createTextNode('分'));
      info.append(editWrap);

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'save-button';
      saveBtn.textContent = '保存';
      saveBtn.addEventListener('click', () => {
        const newTotal = (Number(hInput.value) || 0) * 60 + (Number(mInput.value) || 0);
        if (newTotal <= 0) {
          alert('1分以上の勉強時間を入力してください。');
          return;
        }
        log.minutes = newTotal;
        editingStudyId = null;
        saveAndRenderStudy();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'cancel-button';
      cancelBtn.textContent = '取消';
      cancelBtn.addEventListener('click', () => {
        editingStudyId = null;
        renderStudyView();
      });

      actions.append(saveBtn, cancelBtn);
    } else {
      const timeSpan = document.createElement('span');
      timeSpan.className = 'study-log-time';
      timeSpan.textContent = formatMinutes(log.minutes);
      info.append(timeSpan);

      if (log.memo) {
        const memoSpan = document.createElement('span');
        memoSpan.style.color = 'var(--text-muted)';
        memoSpan.textContent = `（${log.memo}）`;
        info.append(memoSpan);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'edit-button';
      editBtn.textContent = '編集';
      editBtn.addEventListener('click', () => {
        editingStudyId = log.id;
        renderStudyView();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'delete-button';
      delBtn.textContent = '削除';
      delBtn.addEventListener('click', () => {
        if (confirm('この勉強記録を削除しますか？')) {
          studyLogs = studyLogs.filter(l => l.id !== log.id);
          selectedStudyIds.delete(log.id);
          saveAndRenderStudy();
        }
      });

      actions.append(editBtn, delBtn);
    }

    li.append(info, actions);
    studyLogsList.append(li);
  }

  studyBulkBar.hidden = thisWeekLogs.length === 0;
  studyEmptyMessage.hidden = thisWeekLogs.length > 0;
  updateStudyBulkControls(weekLogIds);
}

// 画面幅が変わったときにグラフの数字表記を更新
window.addEventListener('resize', () => {
  if (document.getElementById('tab-study').classList.contains('active')) {
    renderStudyView();
  }
});

renderTodos();
renderStudyView();

setInterval(() => {
  renderDeadlineBanner();
  checkAndSendTomorrowNotifications();
}, 60 * 60 * 1000);