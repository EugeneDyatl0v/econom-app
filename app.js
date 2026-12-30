/* Эконом — трекер доходов и расходов (PWA)
   Данные хранятся в localStorage и НЕ удаляются при обновлении кода приложения. */
(function () {
  'use strict';

  var STORAGE_KEY = 'econom-app-data';
  var SCHEMA_VERSION = 3;

  var CURRENCIES = { BYN: 'BYN', USD: '$', EUR: '€', RUB: '₽', UAH: '₴', KZT: '₸', PLN: 'zł' };
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  var WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var WD_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

  /* ---------- Значения по умолчанию ---------- */
  function defaultData() {
    return {
      version: SCHEMA_VERSION,
      transactions: [],
      categories: {
        income: ['Зарплата', 'Аванс', 'Фриланс', 'Подарок', 'Проценты', 'Возврат', 'Другое'],
        expense: ['Продукты', 'Кафе', 'Транспорт', 'Жильё', 'Связь', 'Здоровье', 'Одежда', 'Развлечения', 'Дети', 'Другое']
      },
      places: ['Евроопт', 'Белтелеком', 'Green', 'Санта', 'Аптека', 'АЗС'],
      accounts: [{ id: 'acc-main', name: 'Основной', initial: 0 }],
      budgets: [],
      goals: [],
      debts: [],
      templates: [],
      settings: { currency: 'BYN', theme: 'system' }
    };
  }

  /* ---------- Хранилище + миграции ---------- */
  var state = load();

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (!raw) return defaultData();

    var data;
    try { data = JSON.parse(raw); } catch (e) { return defaultData(); }
    if (!data || typeof data !== 'object') return defaultData();

    if (!data.version || data.version < 2) data = migrateV1(data);
    if (!data.version || data.version < 3) data = migrateV2(data);

    // Целостность структуры
    var def = defaultData();
    data.version = SCHEMA_VERSION;
    if (!Array.isArray(data.transactions)) data.transactions = [];
    if (!data.categories || typeof data.categories !== 'object') data.categories = def.categories;
    if (!Array.isArray(data.categories.income)) data.categories.income = def.categories.income.slice();
    if (!Array.isArray(data.categories.expense)) data.categories.expense = def.categories.expense.slice();
    if (!Array.isArray(data.places)) data.places = def.places.slice();
    if (!Array.isArray(data.accounts) || !data.accounts.length) data.accounts = def.accounts.slice();
    if (!Array.isArray(data.budgets)) data.budgets = [];
    if (!Array.isArray(data.goals)) data.goals = [];
    if (!Array.isArray(data.debts)) data.debts = [];
    if (!Array.isArray(data.templates)) data.templates = [];
    if (!data.settings) data.settings = { currency: 'BYN', theme: 'system' };
    if (!data.settings.currency) data.settings.currency = 'BYN';
    if (!data.settings.theme) data.settings.theme = 'system';
    // у каждой операции должен быть счёт
    var fallbackAcc = data.accounts[0].id;
    data.transactions.forEach(function (t) { if (!t.accountId) t.accountId = fallbackAcc; });
    return data;
  }

  function migrateV1(data) {
    var out = defaultData();
    if (Array.isArray(data.transactions)) {
      out.transactions = data.transactions.map(function (t) {
        return {
          id: t.id || uid(),
          type: t.type === 'income' ? 'income' : 'expense',
          amount: Number(t.amount) || 0,
          category: t.category || 'Другое',
          place: t.place || '',
          date: t.date || todayISO(),
          note: t.note || '',
          createdAt: t.createdAt || Date.now()
        };
      });
    }
    if (data.categories && Array.isArray(data.categories.income)) out.categories.income = data.categories.income;
    if (data.categories && Array.isArray(data.categories.expense)) out.categories.expense = data.categories.expense;
    if (Array.isArray(data.places)) out.places = data.places;
    if (data.settings && data.settings.currency) out.settings.currency = data.settings.currency;
    return out;
  }

  function migrateV2(data) {
    data.version = 3;
    if (!Array.isArray(data.accounts) || !data.accounts.length) {
      data.accounts = [{ id: 'acc-main', name: 'Основной', initial: 0 }];
    }
    var acc = data.accounts[0].id;
    if (Array.isArray(data.transactions)) {
      data.transactions.forEach(function (t) { if (!t.accountId) t.accountId = acc; });
    }
    data.budgets = data.budgets || [];
    data.goals = data.goals || [];
    data.debts = data.debts || [];
    data.templates = data.templates || [];
    data.settings = data.settings || {};
    if (!data.settings.theme) data.settings.theme = 'system';
    if (!data.settings.currency) data.settings.currency = 'BYN';
    return data;
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { toast('Не удалось сохранить данные'); }
  }

  /* ---------- Утилиты ---------- */
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function todayISO() { return isoOf(new Date()); }
  function isoOf(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function symbol() { return CURRENCIES[state.settings.currency] || state.settings.currency; }
  function fmtMoney(n) {
    var v = Number(n) || 0;
    return v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + symbol();
  }
  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 });
  }
  function parseAmount(str) {
    if (str == null) return NaN;
    var s = String(str).replace(/\s+/g, '').replace(',', '.');
    var v = parseFloat(s);
    return isNaN(v) ? NaN : Math.round(v * 100) / 100;
  }
  function fmtDateHuman(iso) {
    var p = iso.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    if (iso === todayISO()) return 'Сегодня, ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    var y = new Date(); y.setDate(y.getDate() - 1);
    if (iso === isoOf(y)) return 'Вчера, ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    return WD[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function colorFor(str) {
    var palette = ['#6366f1', '#0ea5e9', '#14b8a6', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#10b981', '#f97316', '#3b82f6', '#84cc16', '#06b6d4'];
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 100000;
    return palette[h % palette.length];
  }
  function firstLetter(s) { return (s || '?').trim().charAt(0).toUpperCase(); }
  function escapeHtml(s) {
    var amp = '&' + 'amp;', lt = '&' + 'lt;', gt = '&' + 'gt;', quot = '&' + 'quot;', apos = '&' + '#39;';
    return String(s == null ? '' : s)
      .replace(/&/g, amp).replace(/</g, lt).replace(/>/g, gt)
      .replace(/"/g, quot).replace(/'/g, apos);
  }
  function monthRange(d) { return { from: isoOf(new Date(d.getFullYear(), d.getMonth(), 1)), to: isoOf(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }; }
  function daysInMonth(d) { return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); }

  /* ---------- Период ---------- */
  var period = 'month';
  function periodRange() {
    var now = new Date(), from, to;
    if (period === 'all') return { from: null, to: null };
    if (period === 'year') { from = new Date(now.getFullYear(), 0, 1); to = new Date(now.getFullYear(), 11, 31); }
    else if (period === 'prev') { from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 0); }
    else { from = new Date(now.getFullYear(), now.getMonth(), 1); to = new Date(now.getFullYear(), now.getMonth() + 1, 0); }
    return { from: isoOf(from), to: isoOf(to) };
  }
  function inRange(iso, r) { return !r.from || (iso >= r.from && iso <= r.to); }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }

  /* ---------- Инициализация ---------- */
  document.addEventListener('DOMContentLoaded', init);
  function init() {
    applyTheme();
    bindGlobal();
    renderAll();
    registerServiceWorker();
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.settings.theme || 'system');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#4f46e5');
  }

  function bindGlobal() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (btn) {
      btn.addEventListener('click', function () { switchView(btn.getAttribute('data-view')); });
    });
    $('period-select').addEventListener('change', function (e) { period = e.target.value; renderAll(); });
    $('search-input').addEventListener('input', renderTransactions);
    $('btn-export').addEventListener('click', exportData);
    $('fab-add').addEventListener('click', function () { openTxSheet(null); });

    Array.prototype.forEach.call($('type-filter').querySelectorAll('.tf'), function (b) {
      b.addEventListener('click', function () {
        typeFilter = b.getAttribute('data-type');
        Array.prototype.forEach.call($('type-filter').querySelectorAll('.tf'), function (x) { x.classList.toggle('active', x === b); });
        renderTransactions();
      });
    });

    // Tx modal
    $('tx-cancel').addEventListener('click', closeTxSheet);
    $('tx-backdrop').addEventListener('click', closeTxSheet);
    $('tx-save').addEventListener('click', saveTx);
    $('tx-delete').addEventListener('click', deleteTx);
    $('tx-favorite').addEventListener('click', saveAsTemplate);
    Array.prototype.forEach.call($('tx-type').querySelectorAll('.seg'), function (b) {
      b.addEventListener('click', function () { setTxType(b.getAttribute('data-type')); });
    });

    // Form modal
    $('form-cancel').addEventListener('click', closeForm);
    $('form-backdrop').addEventListener('click', closeForm);
    $('form-ok').addEventListener('click', submitForm);
    $('form-delete').addEventListener('click', function () { if (formOnDelete) formOnDelete(); });

    // Prompt
    $('prompt-cancel').addEventListener('click', closePrompt);
    $('prompt-backdrop').addEventListener('click', closePrompt);
    $('prompt-ok').addEventListener('click', function () {
      var val = $('prompt-input').value.trim();
      if (!val) { toast('Введите название'); return; }
      if (promptCallback) promptCallback(val);
      closePrompt();
    });

    // Confirm
    $('confirm-cancel').addEventListener('click', closeConfirm);
    $('confirm-backdrop').addEventListener('click', closeConfirm);
    $('confirm-ok').addEventListener('click', function () { if (confirmCallback) confirmCallback(); closeConfirm(); });

    $('import-file').addEventListener('change', handleImportFile);
  }

  function switchView(view) {
    ['transactions', 'plans', 'stats', 'settings'].forEach(function (v) {
      $('view-' + v).classList.toggle('hidden', v !== view);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });
    if (view === 'plans') renderPlans();
    if (view === 'stats') renderStats();
    if (view === 'settings') renderSettings();
  }

  /* ---------- Рендер ---------- */
  function renderAll() {
    renderSummary();
    renderTemplates();
    renderTransactions();
    renderPlans();
    renderStats();
    renderSettings();
  }

  var typeFilter = 'all';
  function filteredTransactions() {
    var r = periodRange();
    var q = ($('search-input').value || '').trim().toLowerCase();
    return state.transactions.filter(function (t) {
      if (!inRange(t.date, r)) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (q) {
        var hay = (t.category + ' ' + t.place + ' ' + (t.note || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderSummary() {
    var r = periodRange(), inc = 0, exp = 0;
    state.transactions.forEach(function (t) {
      if (t.type === 'transfer' || !inRange(t.date, r)) return;
      if (t.type === 'income') inc += t.amount; else exp += t.amount;
    });
    $('income-value').textContent = fmtMoney(inc);
    $('expense-value').textContent = fmtMoney(exp);
    var bal = inc - exp;
    $('balance-value').textContent = (bal < 0 ? '−' : '') + fmtMoney(Math.abs(bal));
  }

  /* ---------- Быстрые шаблоны ---------- */
  function renderTemplates() {
    var box = $('quick-templates');
    box.innerHTML = '';
    state.templates.forEach(function (tpl) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qchip';
      b.innerHTML = '<span class="star">⭐</span><span>' + escapeHtml(tpl.name) + '</span>';
      b.addEventListener('click', function () { openTxSheet(null, tpl); });
      box.appendChild(b);
    });
    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'qchip add';
    add.textContent = '+ Шаблон';
    add.addEventListener('click', function () { newTemplateForm(); });
    box.appendChild(add);
  }

  /* ---------- Список операций ---------- */
  function renderTransactions() {
    var list = $('transactions-list');
    var items = filteredTransactions().slice().sort(function (a, b) {
      if (a.date === b.date) return (b.createdAt || 0) - (a.createdAt || 0);
      return a.date < b.date ? 1 : -1;
    });
    $('empty-state').classList.toggle('hidden', items.length !== 0);
    list.innerHTML = '';

    var groups = [], map = {};
    items.forEach(function (t) {
      if (!map[t.date]) { map[t.date] = { date: t.date, items: [], sum: 0 }; groups.push(map[t.date]); }
      map[t.date].items.push(t);
      if (t.type === 'income') map[t.date].sum += t.amount;
      else if (t.type === 'expense') map[t.date].sum -= t.amount;
    });

    groups.forEach(function (g) {
      var wrap = document.createElement('div');
      var head = document.createElement('div');
      head.className = 'tx-day-head';
      var cls = g.sum >= 0 ? 'income' : 'expense';
      head.innerHTML = '<span class="d">' + fmtDateHuman(g.date) + '</span>' +
        '<span class="s" style="color:var(--' + cls + ')">' + (g.sum < 0 ? '−' : '+') + fmtMoney(Math.abs(g.sum)) + '</span>';

      var box = document.createElement('div');
      box.className = 'tx-group';
      g.items.forEach(function (t) {
        var btn = document.createElement('button');
        btn.className = 'tx-item';
        btn.type = 'button';
        var cat, sub, iconBg, amtCls, sign;
        if (t.type === 'transfer') {
          var from = accName(t.accountId), to = accName(t.toAccountId);
          cat = 'Перевод';
          sub = from + ' → ' + to;
          iconBg = '#64748b';
          amtCls = 'transfer';
          sign = '⇄ ';
        } else {
          cat = t.category;
          sub = [t.place, t.note].filter(Boolean).join(' • ') || '—';
          iconBg = colorFor(t.category);
          amtCls = t.type;
          sign = t.type === 'income' ? '+' : '−';
        }
        btn.innerHTML =
          '<span class="tx-icon" style="background:' + iconBg + '">' + (t.type === 'transfer' ? '⇄' : firstLetter(cat)) + '</span>' +
          '<span class="tx-main"><span class="tx-cat">' + escapeHtml(cat) + '</span><span class="tx-sub">' + escapeHtml(sub) + '</span></span>' +
          '<span class="tx-amt ' + amtCls + '">' + sign + fmtMoney(t.amount) + '</span>';
        btn.addEventListener('click', function () { openTxSheet(t.id); });
        box.appendChild(btn);
      });
      wrap.appendChild(head);
      wrap.appendChild(box);
      list.appendChild(wrap);
    });
  }

  /* ---------- Планы (бюджеты, цели, долги, итоги) ---------- */
  function accName(id) {
    var a = state.accounts.filter(function (x) { return x.id === id; })[0];
    return a ? a.name : '—';
  }
  function accountBalance(acc) {
    var b = Number(acc.initial) || 0;
    state.transactions.forEach(function (t) {
      if (t.type === 'income' && t.accountId === acc.id) b += t.amount;
      else if (t.type === 'expense' && t.accountId === acc.id) b -= t.amount;
      else if (t.type === 'transfer') {
        if (t.accountId === acc.id) b -= t.amount;
        if (t.toAccountId === acc.id) b += t.amount;
      }
    });
    return b;
  }
  function monthTotals(d) {
    var r = monthRange(d), inc = 0, exp = 0, byCat = {};
    state.transactions.forEach(function (t) {
      if (t.type === 'transfer' || !inRange(t.date, r)) return;
      if (t.type === 'income') inc += t.amount;
      else { exp += t.amount; byCat[t.category] = (byCat[t.category] || 0) + t.amount; }
    });
    return { inc: inc, exp: exp, byCat: byCat };
  }
  function budgetSpent(cat, d) {
    var r = monthRange(d || new Date()), s = 0;
    state.transactions.forEach(function (t) {
      if (t.type === 'expense' && t.category === cat && inRange(t.date, r)) s += t.amount;
    });
    return s;
  }

  function renderPlans() {
    var box = $('plans-content');
    box.innerHTML = '';

    box.appendChild(monthSummaryCard());
    box.appendChild(sectionTitle('Бюджеты на месяц'));
    if (!state.budgets.length) box.appendChild(emptyHint('Нет бюджетов. Задайте лимит по категории.'));
    state.budgets.forEach(function (b) { box.appendChild(budgetCard(b)); });
    var addB = document.createElement('button');
    addB.className = 'btn ghost block';
    addB.textContent = '+ Добавить бюджет';
    addB.addEventListener('click', function () { budgetForm(null); });
    box.appendChild(addB);

    box.appendChild(sectionTitle('Цели накоплений'));
    if (!state.goals.length) box.appendChild(emptyHint('Нет целей. Добавьте цель и копите на неё.'));
    state.goals.forEach(function (g) { box.appendChild(goalCard(g)); });
    var addG = document.createElement('button');
    addG.className = 'btn ghost block';
    addG.textContent = '+ Добавить цель';
    addG.addEventListener('click', function () { goalForm(null); });
    box.appendChild(addG);

    box.appendChild(sectionTitle('Долги'));
    if (!state.debts.length) box.appendChild(emptyHint('Нет долгов.'));
    var dcard = document.createElement('div');
    dcard.className = 'card';
    state.debts.forEach(function (d) { dcard.appendChild(debtRow(d)); });
    if (state.debts.length) box.appendChild(dcard);
    var addD = document.createElement('button');
    addD.className = 'btn ghost block';
    addD.textContent = '+ Добавить долг';
    addD.style.marginTop = '10px';
    addD.addEventListener('click', function () { debtForm(null); });
    box.appendChild(addD);
  }

  function sectionTitle(text) {
    var el = document.createElement('div');
    el.className = 'section-title';
    el.textContent = text;
    return el;
  }
  function emptyHint(text) {
    var el = document.createElement('div');
    el.className = 'card';
    el.innerHTML = '<p class="muted small" style="margin:0">' + escapeHtml(text) + '</p>';
    el.style.marginBottom = '10px';
    return el;
  }

  function monthSummaryCard() {
    var now = new Date();
    var cur = monthTotals(now);
    var prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    var prev = monthTotals(prevDate);
    var card = document.createElement('div');
    card.className = 'card';

    var bal = cur.inc - cur.exp;
    var expDelta = prev.exp > 0 ? Math.round((cur.exp - prev.exp) / prev.exp * 100) : null;

    var top = Object.keys(cur.byCat).map(function (k) { return { name: k, val: cur.byCat[k] }; })
      .sort(function (a, b) { return b.val - a.val; }).slice(0, 3);

    var html = '<h3>Итоги месяца</h3>' +
      '<div class="kpi-grid">' +
        '<div class="kpi"><div class="l">Доходы</div><div class="v pos">' + fmtMoney(cur.inc) + '</div></div>' +
        '<div class="kpi"><div class="l">Расходы</div><div class="v neg">' + fmtMoney(cur.exp) + '</div></div>' +
        '<div class="kpi"><div class="l">Баланс</div><div class="v ' + (bal >= 0 ? 'pos' : 'neg') + '">' + (bal < 0 ? '−' : '') + fmtMoney(Math.abs(bal)) + '</div></div>' +
        '<div class="kpi"><div class="l">Расходы к прошлому</div><div class="v">' + (expDelta === null ? '—' : (expDelta > 0 ? '+' : '') + expDelta + '%') + '</div></div>' +
      '</div>';
    if (top.length) {
      html += '<div style="margin-top:14px"><div class="l muted small" style="margin-bottom:8px">Топ расходов</div>';
      top.forEach(function (t) {
        var pct = cur.exp > 0 ? Math.round(t.val / cur.exp * 100) : 0;
        html += '<div class="stat-row"><span class="legend-dot" style="background:' + colorFor(t.name) + '"></span>' +
          '<span class="stat-name">' + escapeHtml(t.name) + '</span>' +
          '<span class="stat-bar"><span style="width:' + pct + '%;background:' + colorFor(t.name) + '"></span></span>' +
          '<span class="stat-val">' + fmtMoney(t.val) + '</span></div>';
      });
      html += '</div>';
    }
    card.innerHTML = html;
    return card;
  }

  function budgetCard(b) {
    var spent = budgetSpent(b.category);
    var pct = b.amount > 0 ? Math.round(spent / b.amount * 100) : 0;
    var cls = pct >= 100 ? 'over' : (pct >= 80 ? 'warn' : '');
    var card = document.createElement('div');
    card.className = 'card plan-card';
    var left = b.amount - spent;
    card.innerHTML =
      '<div class="plan-head"><span class="plan-name">' + escapeHtml(b.category) + '</span>' +
      '<span class="plan-vals">' + fmtMoney(spent) + ' / ' + fmtMoney(b.amount) + '</span></div>' +
      '<div class="progress ' + cls + '"><span style="width:' + Math.min(100, pct) + '%"></span></div>' +
      '<div class="plan-foot"><span class="muted">' + pct + '%</span>' +
      '<span class="' + (left < 0 ? 'neg' : 'muted') + '">' + (left < 0 ? 'Перерасход ' : 'Осталось ') + fmtMoney(Math.abs(left)) + '</span></div>';
    var actions = document.createElement('div');
    actions.className = 'goal-actions';
    actions.appendChild(miniBtn('Изменить', function () { budgetForm(b); }));
    actions.appendChild(miniBtn('Удалить', function () { confirmDelete('бюджет', function () { state.budgets = state.budgets.filter(function (x) { return x.id !== b.id; }); save(); renderPlans(); }); }, true));
    card.appendChild(actions);
    return card;
  }

  function goalCard(g) {
    var pct = g.target > 0 ? Math.round(g.saved / g.target * 100) : 0;
    var card = document.createElement('div');
    card.className = 'card plan-card';
    var left = g.target - g.saved;
    card.innerHTML =
      '<div class="goal-head"><span class="plan-name">' + escapeHtml(g.name) + '</span>' +
      '<span class="plan-vals">' + fmtMoney(g.saved) + ' / ' + fmtMoney(g.target) + '</span></div>' +
      '<div class="progress income"><span style="width:' + Math.min(100, pct) + '%"></span></div>' +
      '<div class="plan-foot"><span class="muted">' + pct + '%</span>' +
      '<span class="muted">' + (left > 0 ? 'Осталось ' + fmtMoney(left) : 'Цель достигнута 🎉') + '</span></div>';
    var actions = document.createElement('div');
    actions.className = 'goal-actions';
    actions.appendChild(miniBtn('Пополнить', function () { goalAddForm(g); }));
    actions.appendChild(miniBtn('Изменить', function () { goalForm(g); }));
    actions.appendChild(miniBtn('Удалить', function () { confirmDelete('цель', function () { state.goals = state.goals.filter(function (x) { return x.id !== g.id; }); save(); renderPlans(); }); }, true));
    card.appendChild(actions);
    return card;
  }

  function debtRow(d) {
    var paid = Number(d.paid) || 0;
    var pct = d.amount > 0 ? Math.round(paid / d.amount * 100) : 0;
    var rest = Math.max(0, d.amount - paid);
    var row = document.createElement('div');
    row.className = 'debt-row';
    var dirLabel = d.direction === 'owed' ? 'Я должен' : 'Мне должны';
    row.innerHTML =
      '<span class="tx-icon" style="background:' + (d.direction === 'owed' ? 'var(--expense)' : 'var(--income)') + '">' + (d.direction === 'owed' ? '↓' : '↑') + '</span>' +
      '<span class="debt-main"><span class="debt-name">' + escapeHtml(d.counterparty) + '</span>' +
      '<span class="debt-sub">' + dirLabel + (rest > 0 ? ' • осталось ' + fmtMoney(rest) : ' • закрыт') + '</span></span>' +
      '<span class="debt-amt ' + d.direction + '">' + fmtMoney(rest) + '</span>';
    var actions = document.createElement('div');
    actions.className = 'goal-actions';
    actions.appendChild(miniBtn('Погасить', function () { debtPayForm(d); }));
    actions.appendChild(miniBtn('Изменить', function () { debtForm(d); }));
    actions.appendChild(miniBtn('Удалить', function () { confirmDelete('долг', function () { state.debts = state.debts.filter(function (x) { return x.id !== d.id; }); save(); renderPlans(); }); }, true));
    row.appendChild(actions);
    return row;
  }

  function miniBtn(text, fn, danger) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mini-btn' + (danger ? ' danger' : '');
    b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  }

  /* ---------- Статистика ---------- */
  var statsCat = '';
  var statsPlace = '';
  function renderStats() {
    var box = $('stats-content');
    box.innerHTML = '';
    if (!state.transactions.length) {
      box.innerHTML = '<div class="empty"><div class="empty-emoji">📊</div><p>Нет данных</p></div>';
      return;
    }

    // 1. Тренды 12 месяцев
    var trend = trendRows();
    var c1 = document.createElement('div');
    c1.className = 'card setting-card';
    c1.innerHTML = '<h3>Тренды за 12 месяцев</h3>' + chartBarGrouped(trend) +
      '<div class="chart-legend"><span><i style="background:var(--income)"></i>Доходы</span><span><i style="background:var(--expense)"></i>Расходы</span></div>';
    box.appendChild(c1);

    // 2. Сравнение периодов + средние + топ-3
    box.appendChild(comparisonCard());

    // 3. Фильтры
    var filters = document.createElement('div');
    filters.className = 'filters-row';
    filters.innerHTML =
      '<label>Категория<select id="stats-cat">' + catOptions() + '</select></label>' +
      '<label>Место<select id="stats-place">' + placeOptions() + '</select></label>';
    box.appendChild(filters);

    var items = statsFilteredExpenses();

    // 4. Донат по категориям
    var byCat = {}, totalExp = 0;
    items.forEach(function (t) { byCat[t.category] = (byCat[t.category] || 0) + t.amount; totalExp += t.amount; });
    var donutData = Object.keys(byCat).map(function (k) { return { name: k, val: byCat[k], color: colorFor(k) }; })
      .sort(function (a, b) { return b.val - a.val; });
    var c2 = document.createElement('div');
    c2.className = 'card setting-card';
    if (donutData.length) {
      var legend = '<div class="legend">' + donutData.slice(0, 8).map(function (d) {
        var pct = totalExp > 0 ? Math.round(d.val / totalExp * 100) : 0;
        return '<div class="legend-row"><span class="legend-dot" style="background:' + d.color + '"></span>' +
          '<span class="legend-name">' + escapeHtml(d.name) + '</span><span class="legend-val">' + pct + '%</span></div>';
      }).join('') + '</div>';
      c2.innerHTML = '<h3>Расходы по категориям</h3><div class="donut-wrap">' + chartDonut(donutData) + legend + '</div>';
    } else {
      c2.innerHTML = '<h3>Расходы по категориям</h3><p class="muted small">Нет расходов за период</p>';
    }
    box.appendChild(c2);

    // 5. Динамика расходов (линия)
    var c3 = document.createElement('div');
    c3.className = 'card setting-card';
    c3.innerHTML = '<h3>Динамика расходов</h3>' + chartLine(expenseSeries());
    box.appendChild(c3);

    // 6. Дни недели
    var c4 = document.createElement('div');
    c4.className = 'card setting-card';
    c4.innerHTML = '<h3>Расходы по дням недели</h3>' + chartBarSingle(weekdayRows(), 'var(--primary)');
    box.appendChild(c4);

    // события фильтров
    var sc = $('stats-cat'), sp = $('stats-place');
    sc.value = statsCat; sp.value = statsPlace;
    sc.addEventListener('change', function () { statsCat = sc.value; renderStats(); });
    sp.addEventListener('change', function () { statsPlace = sp.value; renderStats(); });
  }

  function catOptions() {
    var set = {};
    state.transactions.forEach(function (t) { if (t.type === 'expense') set[t.category] = 1; });
    state.categories.expense.forEach(function (c) { set[c] = 1; });
    var opts = '<option value="">Все категории</option>';
    Object.keys(set).sort().forEach(function (c) {
      opts += '<option value="' + escapeHtml(c) + '"' + (c === statsCat ? ' selected' : '') + '>' + escapeHtml(c) + '</option>';
    });
    return opts;
  }
  function placeOptions() {
    var set = {};
    state.transactions.forEach(function (t) { if (t.place) set[t.place] = 1; });
    state.places.forEach(function (c) { set[c] = 1; });
    var opts = '<option value="">Все места</option>';
    Object.keys(set).sort().forEach(function (c) {
      opts += '<option value="' + escapeHtml(c) + '"' + (c === statsPlace ? ' selected' : '') + '>' + escapeHtml(c) + '</option>';
    });
    return opts;
  }
  function statsFilteredExpenses() {
    var r = periodRange();
    return state.transactions.filter(function (t) {
      if (t.type !== 'expense') return false;
      if (!inRange(t.date, r)) return false;
      if (statsCat && t.category !== statsCat) return false;
      if (statsPlace && t.place !== statsPlace) return false;
      return true;
    });
  }

  function trendRows() {
    var rows = [];
    var now = new Date();
    for (var i = 11; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var r = monthRange(d), inc = 0, exp = 0;
      state.transactions.forEach(function (t) {
        if (t.type === 'transfer' || !inRange(t.date, r)) return;
        if (t.type === 'income') inc += t.amount; else exp += t.amount;
      });
      rows.push({ label: MONTHS_SHORT[d.getMonth()], a: inc, b: exp });
    }
    return rows;
  }

  function comparisonCard() {
    var now = new Date();
    var cur = monthTotals(now);
    var prev = monthTotals(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    var r = periodRange();
    var exp = 0, days = 1;
    state.transactions.forEach(function (t) { if (t.type === 'expense' && inRange(t.date, r)) exp += t.amount; });
    if (period === 'month') { days = Math.max(1, now.getDate()); }
    else if (period === 'prev') { days = daysInMonth(new Date(now.getFullYear(), now.getMonth() - 1, 1)); }
    else if (period === 'year') { days = 365; }
    else { days = 365; }
    var avg = exp / days;

    var expDelta = prev.exp > 0 ? Math.round((cur.exp - prev.exp) / prev.exp * 100) : null;
    var incDelta = prev.inc > 0 ? Math.round((cur.inc - prev.inc) / prev.inc * 100) : null;

    var top = Object.keys(cur.byCat).map(function (k) { return { name: k, val: cur.byCat[k] }; })
      .sort(function (a, b) { return b.val - a.val; }).slice(0, 3);

    var card = document.createElement('div');
    card.className = 'card setting-card';
    var html = '<h3>Сравнение и средние</h3><div class="kpi-grid">' +
      '<div class="kpi"><div class="l">Расходы, этот месяц</div><div class="v">' + fmtMoney(cur.exp) + '</div>' +
        '<div class="l" style="margin-top:4px">' + deltaText(expDelta) + ' к прошлому</div></div>' +
      '<div class="kpi"><div class="l">Доходы, этот месяц</div><div class="v">' + fmtMoney(cur.inc) + '</div>' +
        '<div class="l" style="margin-top:4px">' + deltaText(incDelta) + ' к прошлому</div></div>' +
      '<div class="kpi"><div class="l">Средний расход в день</div><div class="v">' + fmtMoney(avg) + '</div></div>' +
      '<div class="kpi"><div class="l">Операций за период</div><div class="v">' + filteredTransactions().length + '</div></div>' +
      '</div>';
    if (top.length) {
      html += '<div style="margin-top:14px"><div class="l muted small" style="margin-bottom:8px">Топ-3 категории (месяц)</div>';
      top.forEach(function (t) {
        var pct = cur.exp > 0 ? Math.round(t.val / cur.exp * 100) : 0;
        html += '<div class="stat-row"><span class="legend-dot" style="background:' + colorFor(t.name) + '"></span>' +
          '<span class="stat-name">' + escapeHtml(t.name) + '</span>' +
          '<span class="stat-bar"><span style="width:' + pct + '%;background:' + colorFor(t.name) + '"></span></span>' +
          '<span class="stat-val">' + fmtMoney(t.val) + '</span></div>';
      });
      html += '</div>';
    }
    card.innerHTML = html;
    return card;
  }

  function deltaText(d) {
    if (d === null) return '—';
    var cls = d > 0 ? 'neg' : (d < 0 ? 'pos' : '');
    var arrow = d > 0 ? '▲' : (d < 0 ? '▼' : '=');
    return '<span class="' + cls + '" style="color:var(--' + (d > 0 ? 'expense' : d < 0 ? 'income' : 'muted') + ')">' + arrow + ' ' + Math.abs(d) + '%</span>';
  }

  function expenseSeries() {
    var r = periodRange();
    var map = {}, order = [];
    var useMonths = false;
    if (period === 'year' || period === 'all') useMonths = true;

    state.transactions.forEach(function (t) {
      if (t.type !== 'expense') return;
      if (!inRange(t.date, r)) return;
      if (statsCat && t.category !== statsCat) return;
      if (statsPlace && t.place !== statsPlace) return;
      var key = useMonths ? t.date.slice(0, 7) : t.date;
      if (!map[key]) { map[key] = 0; order.push(key); }
      map[key] += t.amount;
    });
    order.sort();
    if (!order.length) return [{ label: '—', val: 0 }];
    return order.map(function (k) {
      var label = useMonths ? MONTHS_SHORT[Number(k.slice(5, 7)) - 1] : String(Number(k.slice(8, 10)));
      return { label: label, val: map[k] };
    });
  }

  function weekdayRows() {
    var r = periodRange();
    var sums = [0, 0, 0, 0, 0, 0, 0], counts = [0, 0, 0, 0, 0, 0, 0];
    var seen = {};
    state.transactions.forEach(function (t) {
      if (t.type !== 'expense' || !inRange(t.date, r)) return;
      if (statsCat && t.category !== statsCat) return;
      if (statsPlace && t.place !== statsPlace) return;
      var p = t.date.split('-');
      var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      sums[d.getDay()] += t.amount;
      seen[t.date] = d.getDay();
    });
    // среднее на один такой день (по числу уникальных дней)
    var dayCount = [0, 0, 0, 0, 0, 0, 0];
    Object.keys(seen).forEach(function (k) { dayCount[seen[k]]++; });
    var rows = [];
    var order = [1, 2, 3, 4, 5, 6, 0];
    order.forEach(function (i) {
      rows.push({ label: WD[i], val: dayCount[i] ? sums[i] / dayCount[i] : 0 });
    });
    return rows;
  }

  /* ---------- SVG графики ---------- */
  function chartBarGrouped(rows) {
    var W = 560, H = 230, padL = 6, padR = 6, padT = 14, padB = 30;
    var innerH = H - padT - padB, max = 1;
    rows.forEach(function (r) { max = Math.max(max, r.a, r.b); });
    var n = rows.length || 1, gw = (W - padL - padR) / n, gap = gw * 0.18, bw = (gw - gap) / 2;
    var s = '';
    rows.forEach(function (r, i) {
      var gx = padL + i * gw;
      var ha = (r.a / max) * innerH, hb = (r.b / max) * innerH;
      var xa = gx + gap / 2, xb = xa + bw + 1;
      s += '<rect x="' + xa.toFixed(1) + '" y="' + (padT + innerH - ha).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + ha.toFixed(1) + '" rx="3" fill="var(--income)"/>';
      s += '<rect x="' + xb.toFixed(1) + '" y="' + (padT + innerH - hb).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hb.toFixed(1) + '" rx="3" fill="var(--expense)"/>';
      s += '<text x="' + (gx + gw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + r.label + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart">' + s + '</svg>';
  }

  function chartBarSingle(rows, color) {
    var W = 560, H = 190, padL = 6, padR = 6, padT = 14, padB = 28;
    var innerH = H - padT - padB, max = 1;
    rows.forEach(function (r) { max = Math.max(max, r.val); });
    var n = rows.length || 1, gw = (W - padL - padR) / n, gap = gw * 0.28, bw = gw - gap;
    var s = '';
    rows.forEach(function (r, i) {
      var gx = padL + i * gw, h = (r.val / max) * innerH;
      s += '<rect x="' + (gx + gap / 2).toFixed(1) + '" y="' + (padT + innerH - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="' + color + '"/>';
      s += '<text x="' + (gx + gw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + r.label + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart">' + s + '</svg>';
  }

  function chartDonut(data) {
    var total = data.reduce(function (s, d) { return s + d.val; }, 0);
    if (total <= 0) return '';
    var size = 180, R = 80, r = 52, cx = 90, cy = 90;
    var rc = (R + r) / 2, sw = R - r, C = 2 * Math.PI * rc, off = 0, segs = '';
    data.forEach(function (d) {
      var frac = d.val / total, dash = frac * C;
      segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rc + '" fill="none" stroke="' + d.color + '" stroke-width="' + sw + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (C - dash).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      off += dash;
    });
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" class="donut">' + segs + '</svg>';
  }

  function chartLine(series) {
    var W = 560, H = 190, padL = 12, padR = 12, padT = 16, padB = 26;
    var innerW = W - padL - padR, innerH = H - padT - padB, max = 1;
    series.forEach(function (s) { max = Math.max(max, s.val); });
    var n = series.length, step = n > 1 ? innerW / (n - 1) : 0;
    var pts = series.map(function (s, i) {
      var x = padL + i * step, y = padT + innerH - (s.val / max) * innerH;
      return [x, y];
    });
    var poly = pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    var area = 'M' + padL + ',' + (padT + innerH) + ' L' + poly.split(' ').join(' L') + ' L' + (padL + step * (n - 1)).toFixed(1) + ',' + (padT + innerH) + ' Z';
    var dots = pts.map(function (p) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="var(--primary)"/>'; }).join('');
    var labels = '';
    var idxs = n > 6 ? [0, Math.floor((n - 1) / 2), n - 1] : series.map(function (_, i) { return i; });
    idxs.forEach(function (i) {
      if (i == null || i < 0 || i >= n) return;
      labels += '<text x="' + pts[i][0].toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + series[i].label + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart">' +
      '<path d="' + area + '" fill="var(--primary)" opacity="0.10"/>' +
      '<polyline points="' + poly + '" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + labels + '</svg>';
  }

  /* ---------- Настройки ---------- */
  function renderSettings() {
    var box = $('settings-content');
    box.innerHTML = '';

    // Общие
    var general = document.createElement('div');
    general.className = 'card setting-card';
    general.innerHTML = '<h3>Общие</h3>' +
      '<label class="field"><span>Валюта</span><select id="set-currency">' +
        Object.keys(CURRENCIES).map(function (c) {
          return '<option value="' + c + '"' + (c === state.settings.currency ? ' selected' : '') + '>' + c + ' (' + CURRENCIES[c] + ')</option>';
        }).join('') + '</select></label>' +
      '<label class="field"><span>Тема</span><select id="set-theme">' +
        '<option value="system"' + (state.settings.theme === 'system' ? ' selected' : '') + '>Системная</option>' +
        '<option value="light"' + (state.settings.theme === 'light' ? ' selected' : '') + '>Светлая</option>' +
        '<option value="dark"' + (state.settings.theme === 'dark' ? ' selected' : '') + '>Тёмная</option>' +
      '</select></label>';
    box.appendChild(general);

    // Счета
    box.appendChild(accountsCard());
    // Шаблоны
    box.appendChild(templatesCard());
    // Категории
    box.appendChild(categoryCard('Категории расходов', 'expense'));
    box.appendChild(categoryCard('Категории доходов', 'income'));
    // Места
    box.appendChild(placesCard());
    // Данные
    box.appendChild(dataCard());
    // О приложении
    box.appendChild(aboutCard());

    $('set-currency').addEventListener('change', function (e) { state.settings.currency = e.target.value; save(); renderAll(); });
    $('set-theme').addEventListener('change', function (e) { state.settings.theme = e.target.value; save(); applyTheme(); });
  }

  function accountsCard() {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    var html = '<h3>Счета / кошельки</h3>';
    state.accounts.forEach(function (a) {
      var bal = accountBalance(a);
      html += '<div class="list-item"><div><div class="li-name">' + escapeHtml(a.name) + '</div>' +
        '<div class="li-sub">' + fmtMoney(bal) + '</div></div><div class="li-actions" data-acc="' + a.id + '"></div></div>';
    });
    card.innerHTML = html;
    var actions = card.querySelectorAll('.li-actions');
    Array.prototype.forEach.call(actions, function (box) {
      var id = box.getAttribute('data-acc');
      var acc = state.accounts.filter(function (x) { return x.id === id; })[0];
      box.appendChild(miniBtn('Изменить', function () { accountForm(acc); }));
      if (state.accounts.length > 1) box.appendChild(miniBtn('Удалить', function () {
        confirmDelete('счёт', function () {
          state.accounts = state.accounts.filter(function (x) { return x.id !== id; });
          var fb = state.accounts[0].id;
          state.transactions.forEach(function (t) { if (t.accountId === id) t.accountId = fb; if (t.toAccountId === id) t.toAccountId = fb; });
          save(); renderAll();
        });
      }, true));
    });
    var add = document.createElement('button');
    add.className = 'btn ghost block';
    add.style.marginTop = '10px';
    add.textContent = '+ Добавить счёт';
    add.addEventListener('click', function () { accountForm(null); });
    card.appendChild(add);
    return card;
  }

  function templatesCard() {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    var html = '<h3>Шаблоны операций</h3>';
    if (!state.templates.length) html += '<p class="muted small" style="margin:0 0 10px">Нет шаблонов. Сохраните частую операцию кнопкой ⭐ в окне добавления.</p>';
    state.templates.forEach(function (t) {
      var info = (t.type === 'income' ? 'Доход' : t.type === 'transfer' ? 'Перевод' : 'Расход') +
        (t.category ? ' • ' + t.category : '') + (t.amount ? ' • ' + fmtMoney(t.amount) : '');
      html += '<div class="list-item"><div><div class="li-name">' + escapeHtml(t.name) + '</div>' +
        '<div class="li-sub">' + escapeHtml(info) + '</div></div><div class="li-actions" data-tpl="' + t.id + '"></div></div>';
    });
    card.innerHTML = html;
    Array.prototype.forEach.call(card.querySelectorAll('.li-actions'), function (box) {
      var id = box.getAttribute('data-tpl');
      box.appendChild(miniBtn('Удалить', function () {
        state.templates = state.templates.filter(function (x) { return x.id !== id; }); save(); renderAll();
      }, true));
    });
    return card;
  }

  function categoryCard(title, type) {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    card.innerHTML = '<h3>' + title + '</h3><div class="chips"></div>';
    var chips = card.querySelector('.chips');
    state.categories[type].forEach(function (name) {
      chips.appendChild(makeChip(name, function () {
        confirmDelete('категорию', function () {
          state.categories[type] = state.categories[type].filter(function (x) { return x !== name; }); save(); renderAll();
        });
      }));
    });
    var add = document.createElement('button');
    add.className = 'chip add'; add.type = 'button'; add.textContent = '+ Добавить';
    add.addEventListener('click', function () {
      openPrompt('Новая категория', 'Название категории', function (val) {
        if (state.categories[type].indexOf(val) === -1) { state.categories[type].push(val); save(); renderAll(); }
      });
    });
    chips.appendChild(add);
    return card;
  }

  function placesCard() {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    card.innerHTML = '<h3>Места трат</h3><div class="chips"></div>';
    var chips = card.querySelector('.chips');
    state.places.forEach(function (name) {
      chips.appendChild(makeChip(name, function () {
        confirmDelete('место', function () { state.places = state.places.filter(function (x) { return x !== name; }); save(); renderAll(); });
      }));
    });
    var add = document.createElement('button');
    add.className = 'chip add'; add.type = 'button'; add.textContent = '+ Добавить';
    add.addEventListener('click', function () {
      openPrompt('Новое место', 'Название места', function (val) {
        if (state.places.indexOf(val) === -1) { state.places.push(val); save(); renderAll(); }
      });
    });
    chips.appendChild(add);
    return card;
  }

  function makeChip(name, onDelete) {
    var el = document.createElement('span');
    el.className = 'chip';
    el.innerHTML = '<span>' + escapeHtml(name) + '</span>';
    var x = document.createElement('button');
    x.className = 'x'; x.type = 'button'; x.setAttribute('aria-label', 'Удалить'); x.textContent = '✕';
    x.addEventListener('click', onDelete);
    el.appendChild(x);
    return el;
  }

  function dataCard() {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    card.innerHTML =
      '<h3>Данные</h3>' +
      '<p class="muted small" style="margin:0 0 12px">Операций: <b>' + state.transactions.length + '</b>. ' +
      'Данные хранятся на устройстве и не удаляются при обновлении приложения. Делайте резервные копии.</p>' +
      '<div class="chips">' +
        '<button class="btn ghost sm" id="set-export">Экспорт (файл)</button>' +
        '<button class="btn ghost sm" id="set-copy">Копировать</button>' +
        '<button class="btn ghost sm" id="set-import">Импорт</button>' +
        '<button class="btn danger sm" id="set-clear">Очистить всё</button>' +
      '</div>';
    card.querySelector('#set-export').addEventListener('click', exportData);
    card.querySelector('#set-copy').addEventListener('click', copyData);
    card.querySelector('#set-import').addEventListener('click', function () { $('import-file').click(); });
    card.querySelector('#set-clear').addEventListener('click', function () {
      confirmDelete('все данные', function () { state = defaultData(); save(); applyTheme(); renderAll(); switchView('settings'); toast('Данные очищены'); });
    });
    return card;
  }

  function aboutCard() {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    card.innerHTML = '<h3>О приложении</h3><p class="muted small" style="margin:0">Эконом — офлайн-трекер доходов и расходов с бюджетами, целями, долгами и статистикой. ' +
      'Установите на iPhone: Safari → «Поделиться» → «На экран Домой». После установки работает без интернета.</p>';
    return card;
  }

  /* ---------- Модалка операции ---------- */
  var editingId = null, txType = 'expense', txCategory = '', txPlace = '', txAccount = '', txToAccount = '';

  function openTxSheet(id, tpl) {
    editingId = id || null;
    var t = id ? state.transactions.filter(function (x) { return x.id === id; })[0] : null;

    $('tx-title').textContent = t ? 'Операция' : 'Новая операция';
    $('tx-delete').classList.toggle('hidden', !t);

    if (t) {
      txType = t.type;
      $('tx-amount').value = String(t.amount).replace('.', ',');
      $('tx-date').value = t.date;
      $('tx-note').value = t.note || '';
      txCategory = t.category || '';
      txPlace = t.place || '';
      txAccount = t.accountId || state.accounts[0].id;
      txToAccount = t.toAccountId || state.accounts[0].id;
    } else if (tpl) {
      txType = tpl.type || 'expense';
      $('tx-amount').value = tpl.amount ? String(tpl.amount).replace('.', ',') : '';
      $('tx-date').value = todayISO();
      $('tx-note').value = tpl.note || '';
      txCategory = tpl.category || '';
      txPlace = tpl.place || '';
      txAccount = state.accounts[0].id;
      txToAccount = state.accounts[0].id;
    } else {
      txType = 'expense';
      $('tx-amount').value = '';
      $('tx-date').value = todayISO();
      $('tx-note').value = '';
      txCategory = state.categories.expense[0] || 'Другое';
      txPlace = '';
      txAccount = state.accounts[0].id;
      txToAccount = state.accounts[1] ? state.accounts[1].id : state.accounts[0].id;
    }
    setTxType(txType, true);
    showSheet('tx-sheet', 'tx-backdrop');
    setTimeout(function () { $('tx-amount').focus(); }, 250);
  }
  function closeTxSheet() { hideSheet('tx-sheet', 'tx-backdrop'); }

  function setTxType(type, silent) {
    txType = (type === 'income' || type === 'transfer') ? type : 'expense';
    Array.prototype.forEach.call($('tx-type').querySelectorAll('.seg'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-type') === txType);
    });
    var isTransfer = txType === 'transfer';
    $('tx-category-field').classList.toggle('hidden', isTransfer);
    $('tx-place-field').classList.toggle('hidden', isTransfer);
    $('tx-to-account-field').classList.toggle('hidden', !isTransfer);
    $('tx-account-label').textContent = isTransfer ? 'Со счёта' : 'Счёт';
    if (!silent) {
      if (!isTransfer && state.categories[txType].indexOf(txCategory) === -1) {
        txCategory = state.categories[txType][0] || 'Другое';
      }
    }
    renderTxAccounts();
    renderTxToAccounts();
    renderTxCategories();
    renderTxPlaces();
  }

  function renderTxAccounts() {
    var box = $('tx-accounts'); box.innerHTML = '';
    state.accounts.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (a.id === txAccount ? ' active' : '');
      b.textContent = a.name;
      b.addEventListener('click', function () { txAccount = a.id; renderTxAccounts(); });
      box.appendChild(b);
    });
  }
  function renderTxToAccounts() {
    var box = $('tx-to-accounts'); box.innerHTML = '';
    state.accounts.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (a.id === txToAccount ? ' active' : '');
      b.textContent = a.name;
      b.addEventListener('click', function () { txToAccount = a.id; renderTxToAccounts(); });
      box.appendChild(b);
    });
  }
  function renderTxCategories() {
    var box = $('tx-categories'); box.innerHTML = '';
    if (txType === 'transfer') return;
    state.categories[txType].forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (name === txCategory ? ' active' : '');
      b.textContent = name;
      b.addEventListener('click', function () { txCategory = name; renderTxCategories(); });
      box.appendChild(b);
    });
    var add = document.createElement('button');
    add.type = 'button'; add.className = 'chip add'; add.textContent = '+ Новая';
    add.addEventListener('click', function () {
      openPrompt('Новая категория', 'Название категории', function (val) {
        if (state.categories[txType].indexOf(val) === -1) state.categories[txType].push(val);
        txCategory = val; save(); renderTxCategories(); renderSettings();
      });
    });
    box.appendChild(add);
  }
  function renderTxPlaces() {
    var box = $('tx-places'); box.innerHTML = '';
    if (txType === 'transfer') return;
    state.places.forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (name === txPlace ? ' active' : '');
      b.textContent = name;
      b.addEventListener('click', function () { txPlace = (txPlace === name) ? '' : name; renderTxPlaces(); });
      box.appendChild(b);
    });
    var add = document.createElement('button');
    add.type = 'button'; add.className = 'chip add'; add.textContent = '+ Новое';
    add.addEventListener('click', function () {
      openPrompt('Новое место', 'Название места', function (val) {
        if (state.places.indexOf(val) === -1) state.places.push(val);
        txPlace = val; save(); renderTxPlaces(); renderSettings();
      });
    });
    box.appendChild(add);
  }

  function saveTx() {
    var amount = parseAmount($('tx-amount').value);
    if (!amount || amount <= 0) { toast('Введите сумму больше нуля'); $('tx-amount').focus(); return; }
    if (txType !== 'transfer' && !txCategory) { toast('Выберите категорию'); return; }
    if (txType === 'transfer' && txAccount === txToAccount) { toast('Выберите разные счета'); return; }
    var date = $('tx-date').value || todayISO();
    var note = $('tx-note').value.trim();

    var payload = {
      type: txType, amount: amount, date: date, note: note, accountId: txAccount,
      category: txType === 'transfer' ? 'Перевод' : txCategory,
      place: txType === 'transfer' ? '' : txPlace,
      toAccountId: txType === 'transfer' ? txToAccount : null
    };

    if (editingId) {
      var t = state.transactions.filter(function (x) { return x.id === editingId; })[0];
      if (t) for (var k in payload) t[k] = payload[k];
      toast('Операция обновлена');
    } else {
      payload.id = uid();
      payload.createdAt = Date.now();
      state.transactions.push(payload);
      toast('Операция добавлена');
    }
    save(); closeTxSheet(); renderAll();
  }

  function deleteTx() {
    if (!editingId) return;
    confirmDelete('операцию', function () {
      state.transactions = state.transactions.filter(function (x) { return x.id !== editingId; });
      save(); closeTxSheet(); renderAll(); toast('Удалено');
    });
  }

  function saveAsTemplate() {
    var amount = parseAmount($('tx-amount').value);
    var name = (txType === 'transfer' ? 'Перевод' : (txPlace || txCategory)) || 'Операция';
    var tpl = {
      id: uid(), name: name, type: txType,
      amount: (amount && amount > 0) ? amount : null,
      category: txType === 'transfer' ? '' : txCategory,
      place: txType === 'transfer' ? '' : txPlace,
      note: $('tx-note').value.trim()
    };
    state.templates.push(tpl);
    save(); renderTemplates(); renderSettings();
    toast('Шаблон сохранён');
  }

  /* ---------- Универсальная форма ---------- */
  var formOnSubmit = null, formOnDelete = null;
  function openForm(opts) {
    $('form-title').textContent = opts.title || 'Форма';
    $('form-ok').textContent = opts.submitLabel || 'Сохранить';
    $('form-delete').classList.toggle('hidden', !opts.onDelete);
    formOnSubmit = opts.onSubmit || null;
    formOnDelete = opts.onDelete || null;

    var box = $('form-fields');
    box.innerHTML = '';
    (opts.fields || []).forEach(function (f) {
      var label = document.createElement('label');
      label.className = 'field';
      var span = document.createElement('span');
      span.textContent = f.label;
      label.appendChild(span);
      var input;
      if (f.type === 'select') {
        input = document.createElement('select');
        (f.options || []).forEach(function (o) {
          var opt = document.createElement('option');
          opt.value = o.value; opt.textContent = o.label;
          if (String(o.value) === String(f.value)) opt.selected = true;
          input.appendChild(opt);
        });
      } else {
        input = document.createElement('input');
        input.type = f.type || 'text';
        if (f.type === 'number') { input.inputMode = 'decimal'; input.step = f.step || 'any'; }
        input.value = f.value != null ? f.value : '';
        if (f.placeholder) input.placeholder = f.placeholder;
      }
      input.setAttribute('data-key', f.key);
      label.appendChild(input);
      if (f.hint) { var h = document.createElement('span'); h.className = 'hint'; h.textContent = f.hint; label.appendChild(h); }
      box.appendChild(label);
    });
    showSheet('form-sheet', 'form-backdrop');
    setTimeout(function () { var first = box.querySelector('input,select'); if (first) first.focus(); }, 200);
  }
  function closeForm() { hideSheet('form-sheet', 'form-backdrop'); }
  function submitForm() {
    var values = {};
    Array.prototype.forEach.call($('form-fields').querySelectorAll('[data-key]'), function (el) {
      values[el.getAttribute('data-key')] = el.value;
    });
    if (formOnSubmit) formOnSubmit(values);
  }

  /* ---------- Формы: бюджет, цель, долг, счёт, шаблон ---------- */
  function budgetForm(b) {
    var opts = state.categories.expense.map(function (c) { return { value: c, label: c }; });
    openForm({
      title: b ? 'Изменить бюджет' : 'Новый бюджет',
      fields: [
        { key: 'category', label: 'Категория', type: 'select', options: opts, value: b ? b.category : (opts[0] && opts[0].value) },
        { key: 'amount', label: 'Лимит в месяц (' + symbol() + ')', type: 'number', value: b ? b.amount : '', placeholder: '500' }
      ],
      onDelete: b ? function () {
        state.budgets = state.budgets.filter(function (x) { return x.id !== b.id; }); save(); closeForm(); renderPlans();
      } : null,
      onSubmit: function (v) {
        var amount = parseAmount(v.amount);
        if (!v.category || !amount || amount <= 0) { toast('Заполните все поля'); return; }
        if (b) { b.category = v.category; b.amount = amount; }
        else state.budgets.push({ id: uid(), category: v.category, amount: amount });
        save(); closeForm(); renderPlans(); toast('Сохранено');
      }
    });
  }

  function goalForm(g) {
    openForm({
      title: g ? 'Изменить цель' : 'Новая цель',
      fields: [
        { key: 'name', label: 'Название', type: 'text', value: g ? g.name : '', placeholder: 'Отпуск' },
        { key: 'target', label: 'Цель, сумма (' + symbol() + ')', type: 'number', value: g ? g.target : '', placeholder: '3000' }
      ],
      onDelete: g ? function () { state.goals = state.goals.filter(function (x) { return x.id !== g.id; }); save(); closeForm(); renderPlans(); } : null,
      onSubmit: function (v) {
        var target = parseAmount(v.target);
        if (!v.name.trim() || !target || target <= 0) { toast('Заполните все поля'); return; }
        if (g) { g.name = v.name.trim(); g.target = target; }
        else state.goals.push({ id: uid(), name: v.name.trim(), target: target, saved: 0 });
        save(); closeForm(); renderPlans(); toast('Сохранено');
      }
    });
  }

  function goalAddForm(g) {
    openForm({
      title: 'Пополнить: ' + g.name,
      fields: [{ key: 'amount', label: 'Сумма (' + symbol() + ')', type: 'number', value: '', placeholder: '100' }],
      submitLabel: 'Пополнить',
      onSubmit: function (v) {
        var amount = parseAmount(v.amount);
        if (!amount || amount === 0) { toast('Введите сумму'); return; }
        g.saved = Math.max(0, (Number(g.saved) || 0) + amount);
        save(); closeForm(); renderPlans(); toast('Готово');
      }
    });
  }

  function debtForm(d) {
    openForm({
      title: d ? 'Изменить долг' : 'Новый долг',
      fields: [
        { key: 'direction', label: 'Тип', type: 'select', value: d ? d.direction : 'owed', options: [{ value: 'owed', label: 'Я должен' }, { value: 'lent', label: 'Мне должны' }] },
        { key: 'counterparty', label: 'Кому / кто', type: 'text', value: d ? d.counterparty : '', placeholder: 'Иван' },
        { key: 'amount', label: 'Сумма (' + symbol() + ')', type: 'number', value: d ? d.amount : '', placeholder: '100' },
        { key: 'paid', label: 'Уже погашено (' + symbol() + ')', type: 'number', value: d ? (d.paid || 0) : '', placeholder: '0' }
      ],
      onDelete: d ? function () { state.debts = state.debts.filter(function (x) { return x.id !== d.id; }); save(); closeForm(); renderPlans(); } : null,
      onSubmit: function (v) {
        var amount = parseAmount(v.amount), paid = parseAmount(v.paid) || 0;
        if (!v.counterparty.trim() || !amount || amount <= 0) { toast('Заполните все поля'); return; }
        if (d) { d.direction = v.direction; d.counterparty = v.counterparty.trim(); d.amount = amount; d.paid = Math.min(paid, amount); }
        else state.debts.push({ id: uid(), direction: v.direction, counterparty: v.counterparty.trim(), amount: amount, paid: paid, date: todayISO(), note: '' });
        save(); closeForm(); renderPlans(); toast('Сохранено');
      }
    });
  }

  function debtPayForm(d) {
    var rest = Math.max(0, d.amount - (Number(d.paid) || 0));
    openForm({
      title: 'Погасить: ' + d.counterparty,
      fields: [{ key: 'amount', label: 'Сумма платежа (' + symbol() + ')', type: 'number', value: '', placeholder: String(rest) }],
      submitLabel: 'Погасить',
      onSubmit: function (v) {
        var amount = parseAmount(v.amount);
        if (!amount || amount <= 0) { toast('Введите сумму'); return; }
        d.paid = Math.min(d.amount, (Number(d.paid) || 0) + amount);
        save(); closeForm(); renderPlans(); toast('Готово');
      }
    });
  }

  function accountForm(a) {
    openForm({
      title: a ? 'Изменить счёт' : 'Новый счёт',
      fields: [
        { key: 'name', label: 'Название', type: 'text', value: a ? a.name : '', placeholder: 'Карта' },
        { key: 'initial', label: 'Начальный остаток (' + symbol() + ')', type: 'number', value: a ? a.initial : '', placeholder: '0' }
      ],
      onDelete: (a && state.accounts.length > 1) ? function () {
        var id = a.id;
        state.accounts = state.accounts.filter(function (x) { return x.id !== id; });
        var fb = state.accounts[0].id;
        state.transactions.forEach(function (t) { if (t.accountId === id) t.accountId = fb; if (t.toAccountId === id) t.toAccountId = fb; });
        save(); closeForm(); renderAll();
      } : null,
      onSubmit: function (v) {
        if (!v.name.trim()) { toast('Введите название'); return; }
        var initial = parseAmount(v.initial) || 0;
        if (a) { a.name = v.name.trim(); a.initial = initial; }
        else state.accounts.push({ id: uid(), name: v.name.trim(), initial: initial });
        save(); closeForm(); renderAll(); toast('Сохранено');
      }
    });
  }

  function newTemplateForm() {
    var typeOpts = [{ value: 'expense', label: 'Расход' }, { value: 'income', label: 'Доход' }];
    var catOpts = state.categories.expense.concat(state.categories.income).filter(function (c, i, arr) { return arr.indexOf(c) === i; })
      .map(function (c) { return { value: c, label: c }; });
    openForm({
      title: 'Новый шаблон',
      fields: [
        { key: 'name', label: 'Название', type: 'text', value: '', placeholder: 'Евроопт' },
        { key: 'type', label: 'Тип', type: 'select', value: 'expense', options: typeOpts },
        { key: 'amount', label: 'Сумма (' + symbol() + ', необязательно)', type: 'number', value: '', placeholder: '' },
        { key: 'category', label: 'Категория', type: 'select', value: catOpts[0] && catOpts[0].value, options: catOpts }
      ],
      onSubmit: function (v) {
        if (!v.name.trim()) { toast('Введите название'); return; }
        state.templates.push({ id: uid(), name: v.name.trim(), type: v.type, amount: parseAmount(v.amount) || null, category: v.category, place: '', note: '' });
        save(); closeForm(); renderTemplates(); renderSettings(); toast('Шаблон добавлен');
      }
    });
  }

  /* ---------- Prompt / Confirm ---------- */
  var promptCallback = null;
  function openPrompt(title, label, cb) {
    $('prompt-title').textContent = title;
    $('prompt-label').textContent = label;
    $('prompt-input').value = '';
    promptCallback = cb;
    showSheet('prompt-sheet', 'prompt-backdrop');
    setTimeout(function () { $('prompt-input').focus(); }, 200);
  }
  function closePrompt() { hideSheet('prompt-sheet', 'prompt-backdrop'); }

  var confirmCallback = null;
  function confirmDialog(title, text, cb) {
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    confirmCallback = cb;
    showSheet('confirm-sheet', 'confirm-backdrop');
  }
  function closeConfirm() { hideSheet('confirm-sheet', 'confirm-backdrop'); }
  function confirmDelete(what, cb) { confirmDialog('Удалить?', 'Удалить ' + what + '? Это действие нельзя отменить.', cb); }

  /* ---------- Sheet helpers ---------- */
  function showSheet(sheetId, backId) { $(backId).classList.remove('hidden'); $(sheetId).classList.remove('hidden'); }
  function hideSheet(sheetId, backId) { $(sheetId).classList.add('hidden'); $(backId).classList.add('hidden'); }

  /* ---------- Экспорт / импорт ---------- */
  function exportData() {
    var payload = JSON.stringify(state, null, 2);
    var blob = new Blob([payload], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'econom-backup-' + todayISO() + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Файл резервной копии сохранён');
  }
  function copyData() {
    var payload = JSON.stringify(state);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(function () { toast('Скопировано в буфер'); }, function () { toast('Не удалось скопировать'); });
    } else toast('Копирование недоступно');
  }
  function handleImportFile(e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.transactions)) throw new Error('bad');
        confirmDialog('Импортировать данные?', 'Текущие данные будут заменены данными из файла (' + data.transactions.length + ' операций).', function () {
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (er) {}
          state = load(); save(); applyTheme(); renderAll(); switchView('settings');
          toast('Данные импортированы');
        });
      } catch (err) { toast('Некорректный файл'); }
    };
    reader.readAsText(file);
  }

  /* ---------- Toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2200);
  }

  /* ---------- Service Worker ---------- */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('service-worker.js').catch(function () {});
      });
    }
  }
})();
