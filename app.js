/* Эконом — трекер доходов и расходов (PWA)
   Данные хранятся в localStorage и НЕ удаляются при обновлении кода приложения. */
(function () {
  'use strict';

  var STORAGE_KEY = 'econom-app-data';
  var SCHEMA_VERSION = 2;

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
      settings: { currency: 'Br' }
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

    // Миграция со схемы без версии (v1)
    if (!data.version || data.version < 2) {
      data = migrateV1(data);
    }
    // Гарантируем целостность структуры
    var def = defaultData();
    data.version = SCHEMA_VERSION;
    if (!Array.isArray(data.transactions)) data.transactions = [];
    if (!data.categories || typeof data.categories !== 'object') data.categories = def.categories;
    if (!Array.isArray(data.categories.income)) data.categories.income = def.categories.income.slice();
    if (!Array.isArray(data.categories.expense)) data.categories.expense = def.categories.expense.slice();
    if (!Array.isArray(data.places)) data.places = def.places.slice();
    if (!data.settings) data.settings = { currency: 'Br' };
    if (!data.settings.currency) data.settings.currency = 'Br';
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

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      toast('Не удалось сохранить данные');
    }
  }

  /* ---------- Утилиты ---------- */
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function todayISO() {
    var d = new Date();
    return isoOf(d);
  }
  function isoOf(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function currency() { return (state.settings && state.settings.currency) || 'Br'; }
  function fmtMoney(n) {
    var v = Number(n) || 0;
    return v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + currency();
  }
  function parseAmount(str) {
    if (str == null) return NaN;
    var s = String(str).replace(/\s+/g, '').replace(',', '.');
    var v = parseFloat(s);
    return isNaN(v) ? NaN : Math.round(v * 100) / 100;
  }
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  function fmtDateHuman(iso) {
    var p = iso.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    var today = todayISO();
    if (iso === today) return 'Сегодня, ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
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

  /* ---------- Период ---------- */
  var period = 'month';
  function periodRange() {
    var now = new Date();
    var from, to;
    if (period === 'all') return { from: null, to: null };
    if (period === 'year') {
      from = new Date(now.getFullYear(), 0, 1);
      to = new Date(now.getFullYear(), 11, 31);
    } else if (period === 'prev') {
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 0);
    } else {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    }
    return { from: isoOf(from), to: isoOf(to) };
  }
  function inRange(iso, r) {
    if (!r.from) return true;
    return iso >= r.from && iso <= r.to;
  }

  /* ---------- DOM ---------- */
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Инициализация ---------- */
  document.addEventListener('DOMContentLoaded', init);

  function init() {
    bindGlobal();
    renderAll();
    registerServiceWorker();
  }

  function bindGlobal() {
    // Табы
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (btn) {
      btn.addEventListener('click', function () { switchView(btn.getAttribute('data-view')); });
    });
    // Период
    $('period-select').addEventListener('change', function (e) {
      period = e.target.value;
      renderAll();
    });
    // Поиск
    $('search-input').addEventListener('input', renderTransactions);
    // Экспорт
    $('btn-export').addEventListener('click', exportData);
    // FAB
    $('fab-add').addEventListener('click', function () { openTxSheet(null); });

    // Модалка операции
    $('tx-cancel').addEventListener('click', closeTxSheet);
    $('tx-backdrop').addEventListener('click', closeTxSheet);
    $('tx-save').addEventListener('click', saveTx);
    $('tx-delete').addEventListener('click', deleteTx);
    Array.prototype.forEach.call($('tx-type').querySelectorAll('.seg'), function (b) {
      b.addEventListener('click', function () { setTxType(b.getAttribute('data-type')); });
    });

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
    $('confirm-ok').addEventListener('click', function () {
      if (confirmCallback) confirmCallback();
      closeConfirm();
    });

    // Import
    $('import-file').addEventListener('change', handleImportFile);
  }

  /* ---------- Навигация ---------- */
  function switchView(view) {
    ['transactions', 'stats', 'settings'].forEach(function (v) {
      $('view-' + v).classList.toggle('hidden', v !== view);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });
    if (view === 'stats') renderStats();
    if (view === 'settings') renderSettings();
  }

  /* ---------- Рендер всего ---------- */
  function renderAll() {
    renderSummary();
    renderTransactions();
    renderStats();
    renderSettings();
  }

  function filteredTransactions() {
    var r = periodRange();
    var q = ($('search-input').value || '').trim().toLowerCase();
    return state.transactions.filter(function (t) {
      if (!inRange(t.date, r)) return false;
      if (q) {
        var hay = (t.category + ' ' + t.place + ' ' + (t.note || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderSummary() {
    var r = periodRange();
    var inc = 0, exp = 0;
    state.transactions.forEach(function (t) {
      if (!inRange(t.date, r)) return;
      if (t.type === 'income') inc += t.amount; else exp += t.amount;
    });
    $('income-value').textContent = fmtMoney(inc);
    $('expense-value').textContent = fmtMoney(exp);
    var bal = inc - exp;
    $('balance-value').textContent = (bal < 0 ? '−' : '') + fmtMoney(Math.abs(bal));
  }

  function renderTransactions() {
    var list = $('transactions-list');
    var items = filteredTransactions().slice().sort(function (a, b) {
      if (a.date === b.date) return (b.createdAt || 0) - (a.createdAt || 0);
      return a.date < b.date ? 1 : -1;
    });

    $('empty-state').classList.toggle('hidden', items.length !== 0);
    list.innerHTML = '';

    // Группировка по дате
    var groups = [];
    var map = {};
    items.forEach(function (t) {
      if (!map[t.date]) { map[t.date] = { date: t.date, items: [], sum: 0 }; groups.push(map[t.date]); }
      map[t.date].items.push(t);
      map[t.date].sum += (t.type === 'income' ? t.amount : -t.amount);
    });

    groups.forEach(function (g) {
      var wrap = document.createElement('div');

      var head = document.createElement('div');
      head.className = 'tx-day-head';
      var sumCls = g.sum >= 0 ? 'income' : 'expense';
      head.innerHTML = '<span class="d">' + fmtDateHuman(g.date) + '</span>' +
        '<span class="s ' + sumCls + '" style="color:var(--' + sumCls + ')">' + (g.sum < 0 ? '−' : '+') + fmtMoney(Math.abs(g.sum)) + '</span>';

      var box = document.createElement('div');
      box.className = 'tx-group';

      g.items.forEach(function (t) {
        var btn = document.createElement('button');
        btn.className = 'tx-item';
        btn.type = 'button';
        var sub = [];
        if (t.place) sub.push(t.place);
        if (t.note) sub.push(t.note);
        var sign = t.type === 'income' ? '+' : '−';
        btn.innerHTML =
          '<span class="tx-icon" style="background:' + colorFor(t.category) + '">' + firstLetter(t.category) + '</span>' +
          '<span class="tx-main">' +
            '<span class="tx-cat">' + escapeHtml(t.category) + '</span>' +
            '<span class="tx-sub">' + escapeHtml(sub.join(' • ') || 'Без места') + '</span>' +
          '</span>' +
          '<span class="tx-amt ' + t.type + '">' + sign + fmtMoney(t.amount) + '</span>';
        btn.addEventListener('click', function () { openTxSheet(t.id); });
        box.appendChild(btn);
      });

      wrap.appendChild(head);
      wrap.appendChild(box);
      list.appendChild(wrap);
    });
  }

  /* ---------- Статистика ---------- */
  function renderStats() {
    var box = $('stats-content');
    var items = filteredTransactions();
    var expTotal = 0, incTotal = 0;
    var byCatExp = {}, byCatInc = {}, byPlaceExp = {};
    items.forEach(function (t) {
      if (t.type === 'expense') {
        expTotal += t.amount;
        byCatExp[t.category] = (byCatExp[t.category] || 0) + t.amount;
        var p = t.place || 'Без места';
        byPlaceExp[p] = (byPlaceExp[p] || 0) + t.amount;
      } else {
        incTotal += t.amount;
        byCatInc[t.category] = (byCatInc[t.category] || 0) + t.amount;
      }
    });

    box.innerHTML = '';
    if (!items.length) {
      box.innerHTML = '<div class="empty"><div class="empty-emoji">📊</div><p>Нет данных за период</p></div>';
      return;
    }

    box.appendChild(statBlock('Расходы по категориям', byCatExp, expTotal, 'expense'));
    box.appendChild(statBlock('Расходы по местам', byPlaceExp, expTotal, 'expense'));
    box.appendChild(statBlock('Доходы по категориям', byCatInc, incTotal, 'income'));
  }

  function statBlock(title, map, total, kind) {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    var entries = Object.keys(map).map(function (k) { return { name: k, val: map[k] }; })
      .sort(function (a, b) { return b.val - a.val; });

    var html = '<h3>' + title + '</h3>';
    var max = entries.length ? entries[0].val : 1;
    entries.forEach(function (e) {
      var pct = total > 0 ? Math.round(e.val / total * 100) : 0;
      var w = max > 0 ? Math.round(e.val / max * 100) : 0;
      var col = kind === 'income' ? 'var(--income)' : colorFor(e.name);
      html += '<div class="stat-row">' +
        '<span class="stat-dot" style="background:' + col + '"></span>' +
        '<span class="stat-name">' + escapeHtml(e.name) + '</span>' +
        '<span class="stat-bar"><span style="width:' + w + '%;background:' + col + '"></span></span>' +
        '<span class="stat-val">' + fmtMoney(e.val) + ' <span class="muted">' + pct + '%</span></span>' +
        '</div>';
    });
    html += '<div class="stat-total"><span>Итого</span><span>' + fmtMoney(total) + '</span></div>';
    card.innerHTML = html;
    return card;
  }

  /* ---------- Настройки ---------- */
  function renderSettings() {
    var box = $('settings-content');
    box.innerHTML = '';

    box.appendChild(categoryCard('Категории расходов', 'expense'));
    box.appendChild(categoryCard('Категории доходов', 'income'));
    box.appendChild(placesCard());
    box.appendChild(dataCard());
    box.appendChild(aboutCard());
  }

  function categoryCard(title, type) {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    card.innerHTML = '<h3>' + title + '</h3><div class="chips"></div>';
    var chips = card.querySelector('.chips');
    state.categories[type].forEach(function (name) {
      chips.appendChild(makeChip(name, function () {
        confirmDialog('Удалить категорию?', 'Категория «' + name + '» будет удалена из списка. Существующие операции сохранятся.', function () {
          state.categories[type] = state.categories[type].filter(function (x) { return x !== name; });
          save(); renderSettings();
        });
      }));
    });
    var add = document.createElement('button');
    add.className = 'chip add';
    add.type = 'button';
    add.textContent = '+ Добавить';
    add.addEventListener('click', function () {
      openPrompt('Новая категория', 'Название категории', function (val) {
        if (state.categories[type].indexOf(val) === -1) { state.categories[type].push(val); save(); renderSettings(); }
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
        confirmDialog('Удалить место?', 'Место «' + name + '» будет удалено из списка. Существующие операции сохранятся.', function () {
          state.places = state.places.filter(function (x) { return x !== name; });
          save(); renderSettings();
        });
      }));
    });
    var add = document.createElement('button');
    add.className = 'chip add';
    add.type = 'button';
    add.textContent = '+ Добавить';
    add.addEventListener('click', function () {
      openPrompt('Новое место', 'Название места', function (val) {
        if (state.places.indexOf(val) === -1) { state.places.push(val); save(); renderSettings(); }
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
    x.className = 'x';
    x.type = 'button';
    x.setAttribute('aria-label', 'Удалить');
    x.textContent = '✕';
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
        '<button class="btn ghost" id="set-export">Экспорт (файл)</button>' +
        '<button class="btn ghost" id="set-copy">Копировать в буфер</button>' +
        '<button class="btn ghost" id="set-import">Импорт</button>' +
        '<button class="btn danger" id="set-clear">Очистить всё</button>' +
      '</div>';
    card.querySelector('#set-export').addEventListener('click', exportData);
    card.querySelector('#set-copy').addEventListener('click', copyData);
    card.querySelector('#set-import').addEventListener('click', function () { $('import-file').click(); });
    card.querySelector('#set-clear').addEventListener('click', function () {
      confirmDialog('Очистить все данные?', 'Все операции, категории и места будут удалены. Это действие нельзя отменить.', function () {
        state = defaultData(); save(); renderAll(); switchView('settings'); toast('Данные очищены');
      });
    });
    return card;
  }

  function aboutCard() {
    var card = document.createElement('div');
    card.className = 'card setting-card';
    card.innerHTML =
      '<h3>О приложении</h3>' +
      '<p class="muted small" style="margin:0">Эконом — офлайн-трекер доходов и расходов. ' +
      'Установите его на iPhone: Safari → «Поделиться» → «На экран Домой». ' +
      'После установки работает без интернета.</p>';
    return card;
  }

  /* ---------- Модалка операции ---------- */
  var editingId = null;
  var txType = 'expense';
  var txCategory = '';
  var txPlace = '';

  function openTxSheet(id) {
    editingId = id || null;
    var t = id ? state.transactions.filter(function (x) { return x.id === id; })[0] : null;

    $('tx-title').textContent = t ? 'Операция' : 'Новая операция';
    $('tx-delete').classList.toggle('hidden', !t);

    txType = t ? t.type : 'expense';
    setTxType(txType, true);

    $('tx-amount').value = t ? String(t.amount).replace('.', ',') : '';
    $('tx-date').value = t ? t.date : todayISO();
    $('tx-note').value = t ? (t.note || '') : '';
    txCategory = t ? t.category : (state.categories[txType][0] || 'Другое');
    txPlace = t ? (t.place || '') : '';

    renderTxCategories();
    renderTxPlaces();
    showSheet('tx-sheet', 'tx-backdrop');
    setTimeout(function () { $('tx-amount').focus(); }, 250);
  }

  function closeTxSheet() {
    hideSheet('tx-sheet', 'tx-backdrop');
  }

  function setTxType(type, silent) {
    txType = type === 'income' ? 'income' : 'expense';
    Array.prototype.forEach.call($('tx-type').querySelectorAll('.seg'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-type') === txType);
    });
    if (!silent) {
      // при смене типа выбираем первую категорию, если текущая не подходит
      if (state.categories[txType].indexOf(txCategory) === -1) {
        txCategory = state.categories[txType][0] || 'Другое';
      }
      renderTxCategories();
    }
  }

  function renderTxCategories() {
    var box = $('tx-categories');
    box.innerHTML = '';
    state.categories[txType].forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (name === txCategory ? ' active' : '');
      b.textContent = name;
      b.addEventListener('click', function () { txCategory = name; renderTxCategories(); });
      box.appendChild(b);
    });
    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'chip add';
    add.textContent = '+ Новая';
    add.addEventListener('click', function () {
      openPrompt('Новая категория', 'Название категории', function (val) {
        if (state.categories[txType].indexOf(val) === -1) state.categories[txType].push(val);
        txCategory = val; save(); renderTxCategories(); renderSettings();
      });
    });
    box.appendChild(add);
  }

  function renderTxPlaces() {
    var box = $('tx-places');
    box.innerHTML = '';
    state.places.forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (name === txPlace ? ' active' : '');
      b.textContent = name;
      b.addEventListener('click', function () {
        txPlace = (txPlace === name) ? '' : name;
        renderTxPlaces();
      });
      box.appendChild(b);
    });
    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'chip add';
    add.textContent = '+ Новое';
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
    if (!txCategory) { toast('Выберите категорию'); return; }
    var date = $('tx-date').value || todayISO();
    var note = $('tx-note').value.trim();

    if (editingId) {
      var t = state.transactions.filter(function (x) { return x.id === editingId; })[0];
      if (t) {
        t.type = txType; t.amount = amount; t.category = txCategory;
        t.place = txPlace; t.date = date; t.note = note;
      }
      toast('Операция обновлена');
    } else {
      state.transactions.push({
        id: uid(), type: txType, amount: amount, category: txCategory,
        place: txPlace, date: date, note: note, createdAt: Date.now()
      });
      toast('Операция добавлена');
    }
    save();
    closeTxSheet();
    renderAll();
  }

  function deleteTx() {
    if (!editingId) return;
    confirmDialog('Удалить операцию?', 'Операция будет удалена без возможности восстановления.', function () {
      state.transactions = state.transactions.filter(function (x) { return x.id !== editingId; });
      save(); closeTxSheet(); renderAll(); toast('Удалено');
    });
  }

  /* ---------- Prompt ---------- */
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

  /* ---------- Confirm ---------- */
  var confirmCallback = null;
  function confirmDialog(title, text, cb) {
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    confirmCallback = cb;
    showSheet('confirm-sheet', 'confirm-backdrop');
  }
  function closeConfirm() { hideSheet('confirm-sheet', 'confirm-backdrop'); }

  /* ---------- Sheet helpers ---------- */
  function showSheet(sheetId, backId) {
    $(backId).classList.remove('hidden');
    $(sheetId).classList.remove('hidden');
  }
  function hideSheet(sheetId, backId) {
    $(sheetId).classList.add('hidden');
    $(backId).classList.add('hidden');
  }

  /* ---------- Экспорт / импорт ---------- */
  function exportData() {
    var payload = JSON.stringify(state, null, 2);
    var blob = new Blob([payload], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'econom-backup-' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Файл резервной копии сохранён');
  }

  function copyData() {
    var payload = JSON.stringify(state);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(function () { toast('Скопировано в буфер'); }, function () { toast('Не удалось скопировать'); });
    } else {
      toast('Копирование недоступно');
    }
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
          // нормализуем через миграцию/валидацию
          var tmp = localStorage.getItem(STORAGE_KEY);
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (er) {}
          state = load();
          save(); renderAll(); switchView('settings');
          toast('Данные импортированы');
        });
      } catch (err) {
        toast('Некорректный файл');
      }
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

  /* ---------- Misc ---------- */
  function escapeHtml(s) {
    var amp = '&' + 'amp;';
    var lt = '&' + 'lt;';
    var gt = '&' + 'gt;';
    var quot = '&' + 'quot;';
    var apos = '&' + '#39;';
    return String(s == null ? '' : s)
      .replace(/&/g, amp).replace(/</g, lt).replace(/>/g, gt)
      .replace(/"/g, quot).replace(/'/g, apos);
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
