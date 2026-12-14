const STORAGE_KEY = 'class-todo-items-v1';
const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const timeInput = document.getElementById('todo-time');
const list = document.getElementById('todo-list');
const emptyMessage = document.getElementById('empty-message');
const remainingCount = document.getElementById('remaining-count');
const clearCompletedBtn = document.getElementById('clear-completed-btn');
const notifyPermissionBtn = document.getElementById('notify-permission-btn');

let todos = loadTodos();
updateNotifyButton();
render();

// 10秒ごとに通知時刻をチェック
setInterval(checkNotifications, 10000);

// 通知許可リクエスト
notifyPermissionBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) {
    alert('このブラウザは通知機能に対応していません。');
    return;
  }
  const permission = await Notification.requestPermission();
  updateNotifyButton();
  if (permission === 'granted') {
    new Notification('ToDoアプリ', { body: '通知が有効になりました！' });
  }
});

function updateNotifyButton() {
  if (!('Notification' in window)) {
    notifyPermissionBtn.hidden = true;
    return;
  }
  if (Notification.permission === 'granted') {
    notifyPermissionBtn.textContent = '🔔 通知オン';
    notifyPermissionBtn.classList.add('active');
  } else if (Notification.permission === 'denied') {
    notifyPermissionBtn.textContent = '🔕 通知ブロック中';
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
    time: timeInput.value || '',
    notified: false,
    completed: false
  });

  input.value = '';
  timeInput.value = '';
  saveAndRender();
  input.focus();
});

// 完了済みタスクの一括削除
clearCompletedBtn.addEventListener('click', () => {
  todos = todos.filter(item => !item.completed);
  saveAndRender();
});

// 時刻による通知チェック
function checkNotifications() {
  const now = new Date();
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  let updated = false;

  for (const todo of todos) {
    if (!todo.completed && todo.time === currentHHMM && !todo.notified) {
      todo.notified = true;
      updated = true;
      sendNotification(todo.text);
    }
  }

  if (updated) {
    saveAndRender();
  }
}

function sendNotification(text) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('ToDoの時間です！', { body: text });
  } else {
    alert(`⏰ 時間です：${text}`);
  }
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

  for (const todo of todos) {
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

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = todo.text;
    content.append(text);

    if (todo.time) {
      const timeBadge = document.createElement('span');
      timeBadge.className = 'todo-time';
      timeBadge.textContent = `⏰ ${todo.time}`;
      content.append(timeBadge);
    }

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

  // 残り件数とボタン表示の更新
  const remaining = todos.filter(t => !t.completed).length;
  const completedCount = todos.length - remaining;
  remainingCount.textContent = `残り ${remaining} 件`;
  clearCompletedBtn.hidden = completedCount === 0;
  emptyMessage.hidden = todos.length > 0;
}