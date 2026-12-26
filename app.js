import { firebaseConfig } from './firebase-config.js';

const $ = (selector) => document.querySelector(selector);
const ui = {
  authScreen: $('#auth-screen'), appShell: $('#app-shell'), authForm: $('#auth-form'), authTitle: $('#auth-title'), authSubtitle: $('#auth-subtitle'), authEyebrow: $('#auth-eyebrow'), authToggle: $('#auth-toggle'), authSwitch: $('#auth-switch'), authSubmit: $('#auth-submit'), authError: $('#auth-error'), authEmail: $('#auth-email'), authPassword: $('#auth-password'), authModeNote: $('#auth-mode-note'), taskList: $('#task-list'), emptyState: $('#empty-state'), dialog: $('#task-dialog'), taskForm: $('#task-form'), taskTitle: $('#task-title'), taskNotes: $('#task-notes'), taskPriority: $('#task-priority'), taskDue: $('#task-due'), dialogTitle: $('#dialog-title'), dialogError: $('#dialog-error'), saveTask: $('#save-task'), confirmModal: $('#confirm-modal'), toastRegion: $('#toast-region')
};

const FIREBASE_VERSION = '10.12.2';
const firebaseReady = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);
let auth = null;
let db = null;
let firebaseApi = null;
let demoUser = null;
let currentUser = null;
let tasks = [];
let filter = 'all';
let priorityFilter = 'all';
let dueFilter = 'all';
let view = 'all';
let searchTerm = '';
let sortNewestFirst = true;
let editingTaskId = null;
let deletingTaskId = null;
let isSignup = false;
let isBusy = false;
let mobileMenuOpen = false;
const DEMO_SEED = [
  { id: 'seed-1', title: 'مراجعة محاضرة الحوسبة السحابية', notes: 'تلخيص مفاهيم PaaS وقراءة ملاحظات الأسبوع.', priority: 'high', done: false, dueDate: todayIso(), createdAt: Date.now() - 120000 },
  { id: 'seed-2', title: 'تجهيز هيكل مشروع Firebase', notes: 'إنشاء مجموعة المهام والتأكد من صلاحيات الوصول.', priority: 'normal', done: false, dueDate: todayIso(), createdAt: Date.now() - 260000 },
  { id: 'seed-3', title: 'ترتيب خطة العمل للفريق', notes: 'توزيع المهام ومراجعة موعد التسليم.', priority: 'low', done: true, dueDate: '', createdAt: Date.now() - 580000 }
];

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function formatArabicNumber(value) { return new Intl.NumberFormat('ar').format(value); }
function formatDate(date) { return new Intl.DateTimeFormat('ar', { weekday: 'long', day: 'numeric', month: 'long' }).format(date); }
function safeEmailKey(email) { return encodeURIComponent(email.trim().toLowerCase()); }
function demoStorageKey(email) { return `khotwa_demo_tasks_${safeEmailKey(email)}`; }
function currentStorageKey() { return demoUser ? demoStorageKey(demoUser.email) : 'khotwa_demo_tasks_guest'; }
function getDemoTasks() {
  try {
    const saved = localStorage.getItem(currentStorageKey());
    return saved ? JSON.parse(saved) : DEMO_SEED.map((task) => ({ ...task }));
  } catch { return DEMO_SEED.map((task) => ({ ...task })); }
}
function saveDemoTasks() {
  try { localStorage.setItem(currentStorageKey(), JSON.stringify(tasks)); }
  catch { toast('تعذر حفظ البيانات محلياً. تحقق من مساحة المتصفح.', 'error'); }
}
function setBusy(busy) {
  isBusy = busy;
  ui.authSubmit.disabled = busy;
  ui.authSubmit.innerHTML = busy ? 'لحظة من فضلك…' : `${isSignup ? 'إنشاء الحساب' : 'تسجيل الدخول'} <span>←</span>`;
}
function showAuthError(message) { ui.authError.textContent = message; ui.authError.hidden = false; }
function clearAuthError() { ui.authError.textContent = ''; ui.authError.hidden = true; }
function showDialogError(message) { ui.dialogError.textContent = message; ui.dialogError.hidden = false; }
function clearDialogError() { ui.dialogError.textContent = ''; ui.dialogError.hidden = true; }
function setAuthMode(signup) {
  isSignup = signup;
  clearAuthError();
  ui.authEyebrow.textContent = signup ? 'مساحة جديدة لك' : 'مساحة عملك';
  ui.authTitle.textContent = signup ? 'ابدأ بخطوة جديدة' : 'أهلاً بعودتك';
  ui.authSubtitle.textContent = signup ? 'أنشئ حساباً بسيطاً واحفظ مهامك في مكان واحد.' : 'سجّل دخولك لتكمل من حيث توقفت.';
  ui.authSubmit.innerHTML = `${signup ? 'إنشاء الحساب' : 'تسجيل الدخول'} <span>←</span>`;
  ui.authPassword.autocomplete = signup ? 'new-password' : 'current-password';
  ui.authSwitch.innerHTML = signup ? 'لديك حساب بالفعل؟ <button type="button" class="text-button" id="auth-toggle">تسجيل الدخول</button>' : 'ليس لديك حساب؟ <button type="button" class="text-button" id="auth-toggle">أنشئ حساباً جديداً</button>';
  $('#auth-toggle').addEventListener('click', () => setAuthMode(!isSignup));
}
function initDayLabels() {
  $('#today-label').textContent = formatDate(new Date());
  $('#welcome-date').textContent = `اليوم ${formatDate(new Date())}`;
}
function updateSyncIndicator() {
  const status = $('#sync-status');
  $('#sync-icon').textContent = firebaseReady ? '☁' : '◌';
  $('#sync-title').textContent = firebaseReady ? 'مزامنة Firebase' : 'وضع المعاينة';
  $('#sync-subtitle').textContent = firebaseReady ? 'بياناتك محفوظة سحابياً' : 'البيانات محفوظة محلياً';
  status.classList.toggle('online', firebaseReady);
  ui.authModeNote.textContent = firebaseReady ? 'اتصال Firebase جاهز؛ أنشئ حساباً أو سجّل الدخول.' : 'وضع المعاينة يعمل ببيانات محلية على هذا الجهاز.';
}
function showApp(user) {
  currentUser = user;
  ui.authScreen.hidden = true;
  ui.appShell.hidden = false;
  const email = user.email || 'مستخدم خطوة';
  $('#profile-name').textContent = email.split('@')[0] || 'مستخدم';
  $('#profile-email').textContent = email;
  $('#profile-avatar').textContent = Array.from(email)[0]?.toLocaleUpperCase('ar') || 'خ';
  $('#greeting').innerHTML = `أهلاً بك، <span>${escapeHtml(email.split('@')[0] || 'يا صانع الإنجاز')}</span>`;
  initDayLabels();
  updateSyncIndicator();
  if (firebaseReady) loadFirebaseTasks();
  else { tasks = getDemoTasks(); render(); }
}
function showAuth() {
  currentUser = null; demoUser = null;
  ui.appShell.hidden = true;
  ui.authScreen.hidden = false;
  updateSyncIndicator();
  ui.authEmail.value = '';
  ui.authPassword.value = '';
  setAuthMode(false);
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function toast(message, type = '') {
  const element = document.createElement('div');
  element.className = `toast ${type}`;
  element.textContent = message;
  ui.toastRegion.append(element);
  window.setTimeout(() => element.remove(), 3100);
}
function syncLabelStatus() {
  $('#nav-all-count').textContent = formatArabicNumber(tasks.length);
  $('#nav-done-count').textContent = formatArabicNumber(tasks.filter((task) => task.done).length);
  $('#stat-total').textContent = formatArabicNumber(tasks.length);
  $('#stat-pending').textContent = formatArabicNumber(tasks.filter((task) => !task.done).length);
  $('#stat-completed').textContent = formatArabicNumber(tasks.filter((task) => task.done).length);
  $('#filter-all-count').textContent = formatArabicNumber(tasks.length);
  $('#filter-pending-count').textContent = formatArabicNumber(tasks.filter((task) => !task.done).length);
  $('#filter-completed-count').textContent = formatArabicNumber(tasks.filter((task) => task.done).length);
  const complete = tasks.length ? Math.round(tasks.filter((task) => task.done).length / tasks.length * 100) : 0;
  $('#progress-percent').textContent = `${formatArabicNumber(complete)}٪`;
  $('#progress-fill').style.width = `${complete}%`;
  $('#progress-caption').textContent = complete === 100 && tasks.length ? 'أحسنت، أنجزت كل مهامك!' : tasks.length ? `أنجزت ${formatArabicNumber(tasks.filter((task) => task.done).length)} من ${formatArabicNumber(tasks.length)} مهام` : 'ابدأ بخطوة صغيرة اليوم';
}
function visibleTasks() {
  let result = tasks.slice();
  if (view === 'today') result = result.filter((task) => task.dueDate === todayIso() && !task.done);
  if (view === 'completed') result = result.filter((task) => task.done);
  if (filter === 'pending') result = result.filter((task) => !task.done);
  if (filter === 'completed') result = result.filter((task) => task.done);
  if (priorityFilter !== 'all') result = result.filter((task) => task.priority === priorityFilter);
  if (dueFilter === 'today') result = result.filter((task) => task.dueDate === todayIso() && !task.done);
  if (dueFilter === 'overdue') result = result.filter((task) => task.dueDate && task.dueDate < todayIso() && !task.done);
  if (dueFilter === 'no-date') result = result.filter((task) => !task.dueDate);
  if (searchTerm) {
    const q = searchTerm.toLocaleLowerCase('ar');
    result = result.filter((task) => `${task.title} ${task.notes || ''}`.toLocaleLowerCase('ar').includes(q));
  }
  result.sort((a, b) => (Number(a.createdAt || 0) - Number(b.createdAt || 0)) * (sortNewestFirst ? -1 : 1));
  return result;
}
function createTaskCard(task, index) {
  const card = document.createElement('article');
  card.className = `task-card${task.done ? ' done' : ''}`;
  card.style.animationDelay = `${Math.min(index * 35, 160)}ms`;
  const check = document.createElement('button');
  check.type = 'button'; check.className = 'task-check'; check.setAttribute('aria-label', task.done ? 'إعادة فتح المهمة' : 'وضع علامة مكتملة');
  if (task.done) check.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3.1 3.1L13 4.4"/></svg>';
  check.addEventListener('click', () => toggleTask(task));
  const copy = document.createElement('div'); copy.className = 'task-copy';
  const titleRow = document.createElement('div'); titleRow.className = 'task-title-row';
  const title = document.createElement('span'); title.className = 'task-title'; title.textContent = task.title; titleRow.append(title);
  if (task.done) { const badge = document.createElement('span'); badge.className = 'priority-badge done-badge'; badge.textContent = 'مكتملة'; titleRow.append(badge); }
  copy.append(titleRow);
  if (task.notes) { const notes = document.createElement('p'); notes.className = 'task-notes'; notes.textContent = task.notes; copy.append(notes); }
  const meta = document.createElement('div'); meta.className = 'task-meta';
  if (!task.done) {
    const priorities = { high: ['priority-high', 'مهمة'], normal: ['priority-normal', 'عادية'], low: ['priority-low', 'منخفضة'] };
    const [priorityClass, priorityText] = priorities[task.priority] || priorities.normal;
    const priority = document.createElement('span'); priority.className = `priority-badge ${priorityClass}`; priority.textContent = priorityText; meta.append(priority);
  }
  if (task.dueDate) {
    const due = document.createElement('span');
    const dueDate = new Date(`${task.dueDate}T00:00:00`);
    const overdue = !task.done && task.dueDate < todayIso();
    due.className = `due-badge${overdue ? ' overdue' : ''}`;
    due.textContent = `${overdue ? 'متأخرة · ' : 'تاريخ الاستحقاق: '}${new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'long', year: 'numeric' }).format(dueDate)}`; meta.append(due);
  }
  copy.append(meta);
  const actions = document.createElement('div'); actions.className = 'task-actions';
  const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'task-action'; edit.title = 'تعديل المهمة'; edit.setAttribute('aria-label', `تعديل ${task.title}`); edit.textContent = '✎'; edit.addEventListener('click', () => openTaskDialog(task));
  const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'task-action delete'; remove.title = 'حذف المهمة'; remove.setAttribute('aria-label', `حذف ${task.title}`); remove.textContent = '⌫'; remove.addEventListener('click', () => openDeleteConfirm(task.id));
  actions.append(edit, remove); card.append(check, copy, actions);
  return card;
}
function render() {
  syncLabelStatus();
  const list = visibleTasks();
  const hasActiveFilters = Boolean(searchTerm || filter !== 'all' || priorityFilter !== 'all' || dueFilter !== 'all' || view !== 'all');
  $('#clear-filters').hidden = !hasActiveFilters;
  ui.taskList.replaceChildren(...list.map(createTaskCard));
  $('#list-count').textContent = formatArabicNumber(list.length);
  const titles = { all: 'كل المهام', today: 'أولوية اليوم', completed: 'المهام المكتملة' };
  const title = titles[view] || titles.all;
  $('#list-title').textContent = title;
  $('#breadcrumb-title').textContent = title;
  $('#list-subtitle').textContent = hasActiveFilters ? `يعرض ${formatArabicNumber(list.length)} من ${formatArabicNumber(tasks.length)} مهمة حسب اختياراتك` : view === 'today' ? 'المهام التي تستحق تركيزك اليوم' : view === 'completed' ? 'خطوات أنجزتها بالفعل' : 'مساحة لأفكارك وخطواتك القادمة';
  const noTasks = list.length === 0;
  ui.emptyState.hidden = !noTasks;
  $('#quick-add').hidden = noTasks;
  if (noTasks) {
    $('#empty-title').textContent = hasActiveFilters ? 'لا توجد مهام تطابق اختياراتك' : 'كل شيء يبدأ بخطوة';
    $('#empty-copy').textContent = hasActiveFilters ? 'عدّل البحث أو الفلاتر، أو امسحها لعرض بقية المهام.' : 'أضف أول مهمة إلى قائمتك، واترك الباقي لخطوة تلو الأخرى.';
    $('#empty-add').hidden = hasActiveFilters;
  }
}
async function loadFirebaseTasks() {
  try {
    const { collection, getDocs, query, where } = firebaseApi;
    const snapshot = await getDocs(query(collection(db, 'tasks'), where('uid', '==', currentUser.uid)));
    tasks = snapshot.docs.map((item) => {
      const data = item.data();
      return { ...data, id: item.id, createdAt: data.createdAt?.toMillis?.() ?? Date.now() };
    });
    render();
  } catch (error) {
    console.error('Firestore read failed', error);
    toast(friendlyFirebaseError(error), 'error');
  }
}
async function persistTask(task, existingId = null) {
  if (!firebaseReady) {
    if (existingId) tasks = tasks.map((item) => item.id === existingId ? { ...item, ...task, updatedAt: Date.now() } : item);
    else tasks.unshift({ ...task, id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, createdAt: Date.now(), updatedAt: Date.now() });
    saveDemoTasks(); render(); return;
  }
  const { addDoc, collection, doc, serverTimestamp, updateDoc } = firebaseApi;
  const saved = { ...task, uid: currentUser.uid, updatedAt: serverTimestamp() };
  if (existingId) await updateDoc(doc(db, 'tasks', existingId), saved);
  else await addDoc(collection(db, 'tasks'), { ...saved, createdAt: serverTimestamp() });
  await loadFirebaseTasks();
}
async function toggleTask(task) {
  try {
    if (firebaseReady) {
      await firebaseApi.updateDoc(firebaseApi.doc(db, 'tasks', task.id), { done: !task.done, updatedAt: firebaseApi.serverTimestamp() });
      await loadFirebaseTasks();
    } else {
      tasks = tasks.map((item) => item.id === task.id ? { ...item, done: !item.done, updatedAt: Date.now() } : item);
      saveDemoTasks(); render();
    }
    toast(task.done ? 'عادت المهمة إلى قائمة الإنجاز.' : 'أحسنت، خطوة أُنجزت.');
  } catch (error) { toast(friendlyFirebaseError(error), 'error'); }
}
function openTaskDialog(task = null) {
  editingTaskId = task?.id || null;
  ui.taskForm.reset(); clearDialogError();
  ui.dialogTitle.textContent = task ? 'تعديل المهمة' : 'مهمة جديدة';
  ui.saveTask.innerHTML = task ? 'حفظ التغييرات <span>←</span>' : 'حفظ المهمة <span>←</span>';
  if (task) {
    ui.taskTitle.value = task.title || ''; ui.taskNotes.value = task.notes || ''; ui.taskPriority.value = task.priority || 'normal'; ui.taskDue.value = task.dueDate || ''; updateDueDatePreview();
  }
  updateDueDatePreview();
  ui.dialog.showModal(); window.setTimeout(() => ui.taskTitle.focus(), 80);
}
function updateDueDatePreview() {
  const value = ui.taskDue.value;
  const preview = $('#task-date-preview');
  preview.textContent = value
    ? `موعد الاستحقاق: ${new Intl.DateTimeFormat('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T00:00:00`))}`
    : 'لا يوجد تاريخ محدد؛ اختر يوماً من التقويم أو اتركه فارغاً.';
}
function openDeleteConfirm(id) { deletingTaskId = id; ui.confirmModal.hidden = false; $('#confirm-delete').focus(); }
async function deleteTask() {
  if (!deletingTaskId) return;
  const id = deletingTaskId;
  try {
    if (firebaseReady) { await firebaseApi.deleteDoc(firebaseApi.doc(db, 'tasks', id)); await loadFirebaseTasks(); }
    else { tasks = tasks.filter((task) => task.id !== id); saveDemoTasks(); render(); }
    ui.confirmModal.hidden = true; deletingTaskId = null; toast('حُذفت المهمة.');
  } catch (error) { ui.confirmModal.hidden = true; toast(friendlyFirebaseError(error), 'error'); }
}
function friendlyFirebaseError(error) {
  const code = error?.code || '';
  const known = {
    'auth/invalid-email': 'تحقق من كتابة البريد الإلكتروني.', 'auth/email-already-in-use': 'هذا البريد مسجل من قبل. جرّب تسجيل الدخول.', 'auth/weak-password': 'كلمة المرور يجب أن تتكون من ٦ أحرف على الأقل.', 'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة.', 'auth/user-not-found': 'لا يوجد حساب بهذا البريد. أنشئ حساباً أولاً.', 'auth/wrong-password': 'كلمة المرور غير صحيحة.', 'auth/operation-not-allowed': 'فعّل تسجيل الدخول بالبريد وكلمة المرور من Firebase Console.', 'auth/unauthorized-domain': 'أضف نطاق الموقع إلى Authorized Domains في إعدادات Firebase Authentication.', 'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.', 'permission-denied': 'رفضت قواعد Firestore العملية. تحقق من نشر القواعد ومن تسجيل الدخول.', 'unavailable': 'تعذر الاتصال بالخدمة. تحقق من الإنترنت وحاول مرة أخرى.'
  };
  return known[code] || error?.message || 'حدث خطأ غير متوقع. حاول مرة أخرى.';
}
async function setupFirebase() {
  const appUrl = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`;
  const authUrl = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`;
  const dbUrl = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`;
  const [appSdk, authSdk, dbSdk] = await Promise.all([import(appUrl), import(authUrl), import(dbUrl)]);
  const app = appSdk.initializeApp(firebaseConfig);
  auth = authSdk.getAuth(app); db = dbSdk.getFirestore(app);
  firebaseApi = { ...authSdk, ...dbSdk };
  authSdk.onAuthStateChanged(auth, (user) => {
    if (user) showApp(user);
    else { currentUser = null; ui.appShell.hidden = true; ui.authScreen.hidden = false; updateSyncIndicator(); }
  });
}
async function deriveDemoPassword(password, saltText = '') {
  const salt = saltText ? Uint8Array.from(atob(saltText), (char) => char.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, key, 256);
  const hashBytes = new Uint8Array(bits);
  const hash = btoa(Array.from(hashBytes, (byte) => String.fromCharCode(byte)).join(''));
  return { salt: saltText || btoa(Array.from(salt, (byte) => String.fromCharCode(byte)).join('')), hash };
}
async function handleDemoAuth(email, password) {
  if (password.length < 6) { showAuthError('كلمة المرور يجب أن تتكون من ٦ أحرف على الأقل.'); return; }
  const normalizedEmail = email.trim().toLowerCase();
  const accountKey = `khotwa_demo_account_${safeEmailKey(normalizedEmail)}`;
  try {
    const existing = JSON.parse(localStorage.getItem(accountKey) || 'null');
    if (isSignup && existing) { showAuthError('هذا البريد مسجل بالفعل في المعاينة. سجّل الدخول بدلاً من ذلك.'); return; }
    if (!isSignup && !existing) { showAuthError('لا يوجد حساب معاينة بهذا البريد. أنشئ حساباً جديداً.'); return; }
    if (isSignup) {
      const credentials = await deriveDemoPassword(password);
      localStorage.setItem(accountKey, JSON.stringify(credentials));
    } else {
      const supplied = await deriveDemoPassword(password, existing.salt);
      if (supplied.hash !== existing.hash) { showAuthError('كلمة المرور غير صحيحة.'); return; }
    }
    demoUser = { email: normalizedEmail, uid: `demo-${safeEmailKey(normalizedEmail)}` };
    try { localStorage.setItem('khotwa_demo_session', normalizedEmail); } catch { /* session is still usable in memory */ }
    showApp({ ...demoUser, displayName: normalizedEmail.split('@')[0] });
  } catch (error) {
    console.warn('Local preview authentication failed', error);
    showAuthError('تعذر بدء المعاينة. استخدم متصفحاً حديثاً وفي سياق HTTPS أو localhost.');
  }
}
function wireEvents() {
  ui.authToggle.addEventListener('click', () => setAuthMode(!isSignup));
  ui.authForm.addEventListener('submit', async (event) => {
    event.preventDefault(); if (isBusy) return;
    clearAuthError(); const email = ui.authEmail.value.trim(); const password = ui.authPassword.value;
    if (!firebaseReady) { setBusy(true); try { await handleDemoAuth(email, password); } finally { setBusy(false); } return; }
    setBusy(true);
    try {
      if (isSignup) await firebaseApi.createUserWithEmailAndPassword(auth, email, password);
      else await firebaseApi.signInWithEmailAndPassword(auth, email, password);
    } catch (error) { showAuthError(friendlyFirebaseError(error)); }
    finally { setBusy(false); }
  });
  ui.taskForm.addEventListener('submit', async (event) => {
    event.preventDefault(); clearDialogError();
    const title = ui.taskTitle.value.trim();
    if (!title) { showDialogError('أدخل عنواناً للمهمة للمتابعة.'); return; }
    ui.saveTask.disabled = true;
    try {
      await persistTask({ title, notes: ui.taskNotes.value.trim(), priority: ui.taskPriority.value, dueDate: ui.taskDue.value || '', done: editingTaskId ? Boolean(tasks.find((task) => task.id === editingTaskId)?.done) : false }, editingTaskId);
      ui.dialog.close(); toast(editingTaskId ? 'تم تحديث المهمة.' : 'أُضيفت المهمة إلى قائمتك.');
    } catch (error) { showDialogError(friendlyFirebaseError(error)); }
    finally { ui.saveTask.disabled = false; }
  });
  $('#add-task-top').addEventListener('click', () => openTaskDialog());
  $('#quick-add').addEventListener('click', () => openTaskDialog());
  $('#empty-add').addEventListener('click', () => openTaskDialog());
  ui.taskDue.addEventListener('input', updateDueDatePreview);
  ui.taskDue.addEventListener('change', updateDueDatePreview);
  $('#dialog-close').addEventListener('click', () => ui.dialog.close());
  $('#dialog-cancel').addEventListener('click', () => ui.dialog.close());
  $('#confirm-cancel').addEventListener('click', () => { ui.confirmModal.hidden = true; deletingTaskId = null; });
  $('#confirm-delete').addEventListener('click', deleteTask);
  ui.confirmModal.addEventListener('click', (event) => { if (event.target === ui.confirmModal) { ui.confirmModal.hidden = true; deletingTaskId = null; } });
  $('#search-input').addEventListener('input', (event) => { searchTerm = event.target.value.trim(); render(); });
  $('#priority-filter').addEventListener('change', (event) => { priorityFilter = event.target.value; render(); });
  $('#due-filter').addEventListener('change', (event) => { dueFilter = event.target.value; render(); });
  $('#clear-filters').addEventListener('click', () => {
    searchTerm = ''; filter = 'all'; priorityFilter = 'all'; dueFilter = 'all'; view = 'all';
    $('#search-input').value = ''; $('#priority-filter').value = 'all'; $('#due-filter').value = 'all';
    document.querySelectorAll('.filter-chip').forEach((item) => { item.classList.toggle('selected', item.dataset.filter === 'all'); item.setAttribute('aria-selected', item.dataset.filter === 'all' ? 'true' : 'false'); });
    document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === 'all'));
    render();
  });
  $('#sort-button').addEventListener('click', () => { sortNewestFirst = !sortNewestFirst; $('#sort-button').innerHTML = `<span>⇅</span> ${sortNewestFirst ? 'الأحدث أولاً' : 'الأقدم أولاً'}`; render(); });
  document.querySelectorAll('.filter-chip').forEach((button) => button.addEventListener('click', () => {
    filter = button.dataset.filter;
    document.querySelectorAll('.filter-chip').forEach((item) => { item.classList.toggle('selected', item === button); item.setAttribute('aria-selected', item === button ? 'true' : 'false'); });
    render();
  }));
  document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => {
    view = button.dataset.view; filter = 'all';
    document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelectorAll('.filter-chip').forEach((item) => { item.classList.toggle('selected', item.dataset.filter === 'all'); item.setAttribute('aria-selected', item.dataset.filter === 'all' ? 'true' : 'false'); });
    if (mobileMenuOpen) { $('#sidebar').classList.remove('open'); mobileMenuOpen = false; }
    render();
  }));
  $('#logout-button').addEventListener('click', async () => {
    if (firebaseReady) { try { await firebaseApi.signOut(auth); } catch (error) { toast(friendlyFirebaseError(error), 'error'); } }
    else { try { localStorage.removeItem('khotwa_demo_session'); } catch {} showAuth(); }
  });
  $('#mobile-menu').addEventListener('click', () => { mobileMenuOpen = !mobileMenuOpen; $('#sidebar').classList.toggle('open', mobileMenuOpen); });
  $('#help-button').addEventListener('click', () => toast(firebaseReady ? 'تُخزّن مهامك في Firestore، وتُحمى وفق حسابك.' : 'هذه معاينة محلية. أضف بيانات Firebase لتمكين المزامنة السحابية.'));
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) { event.preventDefault(); $('#search-input').focus(); }
    if (event.key === 'Escape' && mobileMenuOpen) { $('#sidebar').classList.remove('open'); mobileMenuOpen = false; }
  });
}

wireEvents();
updateSyncIndicator();
if (firebaseReady) {
  try { await setupFirebase(); }
  catch (error) {
    console.error('Firebase initialization failed', error);
    ui.authScreen.hidden = false; ui.appShell.hidden = true;
    showAuthError('تعذر تحميل Firebase. تحقق من الاتصال بالإنترنت وإعدادات المشروع.');
  }
} else {
  const session = (() => { try { return localStorage.getItem('khotwa_demo_session'); } catch { return ''; } })();
  if (session) { demoUser = { email: session, uid: `demo-${safeEmailKey(session)}` }; showApp(demoUser); }
  else { ui.authScreen.hidden = false; ui.appShell.hidden = true; setAuthMode(false); }
}
