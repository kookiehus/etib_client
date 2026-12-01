/* ETIB PARFUM — клиентский каталог.
   Данные и фото берутся вживую с сайта для сотрудников (etibparfum-catalog): <base>cards.js задаёт window.CARDS.
   Для проверки можно указать другой источник: ?base=http://localhost:8801/ */
(function () {
  'use strict';

  const DEFAULT_BASE = 'https://kookiehus.github.io/etibparfum-catalog/';
  const FAV_KEY = 'etib-client-fav-v1';
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const EASE_IO = 'cubic-bezier(.76,0,.24,1)';
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)');
  const WIDE = window.matchMedia('(min-width: 1080px)');

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SEC = { 'ЖЕНСКИЕ': 'Женские', 'МУЖСКИЕ': 'Мужские', 'УНИСЕКС': 'Унисекс', 'ПРЕМИУМ': 'Премиум' };
  const SEC_SLUG = { 'ЖЕНСКИЕ': 'w', 'МУЖСКИЕ': 'm', 'УНИСЕКС': 'u', 'ПРЕМИУМ': 'p' };
  const TIER = { top: 'Верхние ноты', heart: 'Средние ноты', base: 'Базовые ноты', all: 'Ноты' };
  const PH_TIER = { top: 'Верхняя нота', heart: 'Средняя нота', base: 'Базовая нота' };

  /* ——— источник данных ——— */
  function getBase() {
    try {
      const p = new URLSearchParams(location.search).get('base');
      if (p) {
        const u = new URL(p, location.href);
        if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin + u.pathname.replace(/\/?$/, '/');
      }
    } catch (e) { /* неверный адрес — берём основной */ }
    return DEFAULT_BASE;
  }
  const BASE = getBase();
  const abs = (p) => { if (!p) return ''; try { return new URL(p, BASE).href; } catch (e) { return ''; } };

  function loadFeed() {
    return new Promise((resolve, reject) => {
      const old = document.getElementById('feed');
      if (old) old.remove();
      try { delete window.CARDS; } catch (e) { window.CARDS = undefined; }
      const s = document.createElement('script');
      s.id = 'feed';
      s.async = true;
      /* метка времени — чтобы не получить устаревший каталог из кеша */
      s.src = BASE + 'cards.js?t=' + Math.floor(Date.now() / 60000);
      const timer = setTimeout(() => reject(new Error('timeout')), 20000);
      s.onload = () => {
        clearTimeout(timer);
        const c = window.CARDS;
        if (c && typeof c === 'object' && Object.keys(c).length) resolve(c); else reject(new Error('empty'));
      };
      s.onerror = () => { clearTimeout(timer); reject(new Error('network')); };
      document.head.appendChild(s);
    });
  }

  /* ——— поиск ——— */
  const LAT = { 'а': 'a', 'в': 'b', 'с': 'c', 'е': 'e', 'н': 'h', 'к': 'k', 'м': 'm', 'о': 'o', 'р': 'p', 'т': 't', 'х': 'x', 'у': 'y' };
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-я]+/gi, ' ').trim();
  const toLatCode = (t) => t.replace(/[а-я]/g, (ch) => LAT[ch] || ch);
  /* та же клавиша в русской раскладке: «о5» → j5 */
  const KBD = 'йqцwуeкrеtнyгuшiщoзpфaыsвdаfпgрhоjлkдlяzчxсcмvиbтnьm';
  const KB = {}; for (let i = 0; i < KBD.length; i += 2) KB[KBD[i]] = KBD[i + 1];
  const toKbdCode = (t) => t.replace(/[а-я]/g, (ch) => KB[ch] || ch);

  function parseQuery(q) {
    const inc = [], exc = [];
    String(q || '').toLowerCase().replace(/ё/g, 'е').split(/\s+/).forEach((raw) => {
      if (!raw) return;
      const neg = raw[0] === '-' && raw.length > 1;
      const t = norm(neg ? raw.slice(1) : raw);
      if (!t) return;
      t.split(' ').forEach((x) => (neg ? exc : inc).push(x));
    });
    return { inc, exc };
  }
  function tokenHit(it, t) {
    if (/^[a-zа-я]\d{1,3}$/.test(t) && (toLatCode(t) === it.codeN || toKbdCode(t) === it.codeN)) return true;
    if (/^\d{1,3}$/.test(t) && it.codeNum === t) return true;
    return it.hay.indexOf(t) !== -1;
  }

  /* ——— состояние ——— */
  let ITEMS = [];
  const BY_ID = new Map();
  const st = { q: '', sec: '', f: { new: false, fav: false, fresh: false, sweet: false }, group: '' };
  let visible = [];
  let fav = new Set();
  try { fav = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { fav = new Set(); }
  const saveFav = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...fav])); } catch (e) { /* хранилище недоступно */ } };

  function buildItems(cards) {
    const list = Object.keys(cards).map((key, i) => ({ key, c: cards[key] || {}, i })).filter((x) => x.c.no || x.c.nm);
    const codeCount = {};
    list.forEach(({ c }) => { codeCount[c.no] = (codeCount[c.no] || 0) + 1; });
    const firstAt = {};
    return list.map(({ key, c }, j) => {
      const cat = c.cat || String(key).split('|')[0] || '';
      const no = String(c.no || '');
      if (!(no in firstAt)) firstAt[no] = j;
      const id = codeCount[no] > 1 && firstAt[no] !== j ? no + '-' + (SEC_SLUG[cat] || 'x') : no;
      const fam = (Array.isArray(c.fam) ? c.fam : String(c.fam || '').split(/;/)).map((f) => String(f).split('|').pop().trim()).filter(Boolean);
      const pyr = Array.isArray(c.pyr) ? c.pyr.filter((p) => Array.isArray(p) && p[1]) : [];
      const item = {
        id, key, no, cat, nm: c.nm || '', pr: c.pr || '', type: c.type || '', fam,
        comp: c.comp || '', pyr, dir: c.dir || '', brand: c.brand || '', sex: c.sex || '',
        season: c.season || '', occ: c.occ || '', style: c.style || '', sound: c.sound || '',
        ph: (c.ph || []).slice(0, 3).map(abs), bt: abs(c.bt), notes: (c.notes || []).slice(0, 3),
        isNew: c.new === true,
      };
      item.line = lastSentence(item.sound);
      /* подпись к фото ноты — ярус берём из пирамиды, а не по порядку фото */
      item.noteTier = item.notes.map((n) => {
        const k = norm(n);
        const hit = k && pyr.find((p) => (' ' + norm(p[1]) + ' ').indexOf(' ' + k + ' ') !== -1);
        return hit && PH_TIER[hit[0]] ? PH_TIER[hit[0]] : 'Нота';
      });
      /* «Об аромате» — только утверждённый владельцем текст (ok:true); черновики клиентам не показываем */
      item.about = c.ok === true ? (c.mkt || '') : '';
      item.codeN = no.toLowerCase();
      item.codeNum = (no.match(/\d+/) || [''])[0];
      item.hay = ' ' + norm([item.nm, item.pr, item.comp, item.notes.join(' '), item.brand, pyr.map((p) => p[1]).join(' ')].join(' ')) + ' ';
      item.fresh = /свеж/i.test(item.type);
      item.sweet = /слад/i.test(item.type);
      return item;
    });
  }

  /* ——— карточки списка ——— */
  /* в списке — самая характерная фраза «Как звучит»: последнее предложение */
  function lastSentence(t) {
    const parts = String(t || '').trim().split(/(?<=[.!?…])\s+/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }

  function cardEl(it) {
    const el = document.createElement('article');
    el.className = 'card';
    el.dataset.id = it.id;
    el.innerHTML =
      '<div class="art studio">' +
        '<span class="shd"></span>' +
        '<div class="btl">' + (it.bt ? '<img alt="Флакон ' + esc(it.nm) + '" loading="lazy" decoding="async" src="' + esc(it.bt) + '">' : '') + '</div>' +
        '<span class="code">' + esc(it.no) + '</span>' +
        (it.isNew ? '<span class="badge-new">Новинка</span>' : '') +
        '<button class="star" type="button" aria-pressed="' + fav.has(it.id) + '" aria-label="В избранное: ' + esc(it.nm) + '"><svg><use href="#i-star"/></svg></button>' +
      '</div>' +
      '<div class="meta">' +
        '<h3 class="name">' + esc(it.nm) + '</h3>' +
        (it.line ? '<p class="snd">' + esc(it.line) + '</p>' : '') +
      '</div>';
    el.tabIndex = 0;
    el.setAttribute('role', 'link');
    el.setAttribute('aria-label', it.no + ' ' + it.nm);
    el.querySelectorAll('img').forEach((img) => {
      const ok = () => img.classList.add('ok');
      if (img.complete && img.naturalWidth) ok(); else img.addEventListener('load', ok, { once: true });
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
    });
    return el;
  }

  /* ——— фильтрация ——— */
  function apply(opts) {
    const { inc, exc } = parseQuery(st.q);
    visible = ITEMS.filter((it) => {
      if (st.sec && it.cat !== st.sec) return false;
      if (st.f.new && !it.isNew) return false;
      if (st.f.fav && !fav.has(it.id)) return false;
      if (st.f.fresh && !st.f.sweet && !it.fresh) return false;
      if (st.f.sweet && !st.f.fresh && !it.sweet) return false;
      if (st.f.fresh && st.f.sweet && !(it.fresh && it.sweet)) return false;
      if (st.group && it.fam.indexOf(st.group) === -1) return false;
      for (const t of inc) if (!tokenHit(it, t)) return false;
      for (const t of exc) if (tokenHit(it, t)) return false;
      return true;
    });
    const grid = $('grid');
    const els = visible.map((it) => it.el);
    grid.replaceChildren(...els);
    void opts;
    const n = visible.length;
    /* счётчик — только результата поиска/фильтра, размер каталога не показываем */
    const narrowed = !!(st.q.trim() || st.group || Object.values(st.f).some(Boolean));
    $('count').innerHTML = narrowed && n ? 'Найдено: <b>' + n + '</b>' : '';
    $('empty').hidden = n > 0;
    const dirty = st.q || st.sec || st.group || Object.values(st.f).some(Boolean);
    $('reset').hidden = !dirty;
    $('novel').hidden = !!dirty || !$('rail').children.length;
    $('catTitle').textContent = st.q.trim() ? 'Результаты поиска' : (st.sec ? SEC[st.sec] : (st.f.fav && !st.f.new ? 'Избранное' : 'Все ароматы'));
    $('qClr').hidden = !st.q;
    $('qClr').parentNode.classList.toggle('has-q', !!st.q);
    syncNoteChips();
  }

  function resetAll() {
    st.q = ''; $('q').value = '';
    st.sec = ''; st.group = '';
    Object.keys(st.f).forEach((k) => { st.f[k] = false; });
    syncControls();
    renderGroups();
    apply();
  }

  function syncControls() {
    document.querySelectorAll('#tabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.sec === st.sec)));
    document.querySelectorAll('#chips [data-f]').forEach((b) => b.setAttribute('aria-pressed', String(!!st.f[b.dataset.f])));
    const gn = $('groupN');
    gn.hidden = !st.group;
    gn.textContent = st.group ? '1' : '';
  }

  function renderGroups() {
    const box = $('groups');
    const cnt = {};
    ITEMS.forEach((it) => { if (!st.sec || it.cat === st.sec) it.fam.forEach((g) => { cnt[g] = (cnt[g] || 0) + 1; }); });
    if (st.group && !cnt[st.group]) st.group = '';
    const names = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b, 'ru'));
    box.innerHTML = names.map((g) => '<button class="chip" type="button" data-g="' + esc(g) + '" aria-pressed="' + (g === st.group) + '">' + esc(g) + '</button>').join('');
    syncControls();
  }

  let NOTE_TOP = [];
  function renderNoteChips() {
    $('noteChips').innerHTML = NOTE_TOP.map((n) => '<button class="nchip" type="button" data-note="' + esc(n) + '" aria-pressed="false">' + esc(n) + '</button>').join('');
  }
  function syncNoteChips() {
    const toks = String(st.q).toLowerCase().replace(/ё/g, 'е').split(/\s+/);
    document.querySelectorAll('#noteChips .nchip').forEach((b) => {
      const n = b.dataset.note.toLowerCase().replace(/ё/g, 'е');
      b.setAttribute('aria-pressed', String(toks.indexOf(n) !== -1));
    });
  }

  function bindControls() {
    const q = $('q');
    let tmr = 0;
    q.addEventListener('input', () => {
      clearTimeout(tmr);
      tmr = setTimeout(() => { st.q = q.value; apply(); }, 140);
    });
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { q.blur(); } });
    $('qClr').addEventListener('click', () => { q.value = ''; st.q = ''; apply(); q.focus(); });
    $('tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[role=tab]');
      if (!b) return;
      st.sec = b.dataset.sec;
      b.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      renderGroups();
      apply();
      scrollToResults();
    });
    $('chips').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'groupsBtn') {
        const open = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', String(open));
        $('groups').hidden = !open;
        return;
      }
      const f = b.dataset.f;
      st.f[f] = !st.f[f];
      syncControls();
      apply();
    });
    $('groups').addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      st.group = st.group === b.dataset.g ? '' : b.dataset.g;
      document.querySelectorAll('#groups [data-g]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.g === st.group)));
      syncControls();
      apply();
    });
    $('noteChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-note]');
      if (!b) return;
      const n = b.dataset.note;
      const nn = n.toLowerCase().replace(/ё/g, 'е');
      let toks = q.value.split(/\s+/).filter(Boolean);
      const had = toks.some((t) => t.toLowerCase().replace(/ё/g, 'е') === nn);
      toks = had ? toks.filter((t) => t.toLowerCase().replace(/ё/g, 'е') !== nn) : toks.concat(n);
      q.value = toks.join(' ');
      st.q = q.value;
      apply();
    });
    $('reset').addEventListener('click', resetAll);
    document.querySelector('[data-reset]').addEventListener('click', resetAll);

    const onCards = (box) => box.addEventListener('click', (e) => {
      const card = e.target.closest('.card');
      if (!card) return;
      const it = BY_ID.get(card.dataset.id);
      if (!it) return;
      const star = e.target.closest('.star');
      if (star) { toggleFav(it, star); return; }
      openCard(it, srcFromCard(card));
    });
    onCards($('grid'));
    onCards($('rail'));
    const onKeys = (box) => box.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.card');
      if (!card || e.target !== card) return;
      e.preventDefault();
      const it = BY_ID.get(card.dataset.id);
      if (it) openCard(it, srcFromCard(card));
    });
    onKeys($('grid'));
    onKeys($('rail'));

    document.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go],[data-home]');
      if (!go) return;
      e.preventDefault();
      if (go.hasAttribute('data-home')) { window.scrollTo({ top: 0, behavior: RM.matches ? 'auto' : 'smooth' }); return; }
      const g = go.dataset.go;
      if (g === 'fav') { st.f.fav = !st.f.fav; syncControls(); apply(); scrollToResults(); }
      else if (g === 'search') { scrollToBar(() => $('q').focus({ preventScroll: true })); }
      else scrollToBar();
    });
  }

  function scrollToBar(done) {
    const y = $('barAnchor').getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: y, behavior: RM.matches ? 'auto' : 'smooth' });
    if (done) setTimeout(done, RM.matches ? 0 : 650);
  }
  function scrollToResults() {
    const bar = $('bar');
    const grid = $('grid');
    const t = $('catTitle').getBoundingClientRect().top;
    const want = bar.offsetHeight + 16;
    if (t < want - 10 || grid.getBoundingClientRect().top > window.innerHeight * 0.85) {
      window.scrollTo({ top: Math.max(0, window.scrollY + t - want), behavior: RM.matches ? 'auto' : 'smooth' });
    }
  }

  function toggleFav(it, btn) {
    if (fav.has(it.id)) fav.delete(it.id); else fav.add(it.id);
    saveFav();
    const on = fav.has(it.id);
    document.querySelectorAll('.card .star').forEach((s) => {
      if (s.closest('.card').dataset.id === it.id) { s.setAttribute('aria-pressed', String(on)); pop(s); }
    });
    if (btn && !btn.closest('.card')) { btn.setAttribute('aria-pressed', String(on)); pop(btn); }
    updateFavCount();
    if (st.f.fav && !on) apply({ quiet: true });
  }
  const pop = (b) => { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
  function updateFavCount() {
    const n = ITEMS.filter((it) => fav.has(it.id)).length;
    const c = $('favCount');
    c.hidden = !n;
    c.textContent = String(n);
  }

  /* ——— новинки: лента карточек ——— */
  function buildRail() {
    let feat = ITEMS.filter((it) => it.isNew && it.bt);
    if (!feat.length) feat = ITEMS.filter((it) => it.bt).slice(0, 6);
    $('rail').replaceChildren(...feat.slice(0, 12).map(cardEl));
    $('novelTitle').textContent = feat.some((it) => it.isNew) ? 'Новинки' : 'Ароматы';
    return feat.slice(0, 3).map((it) => it.bt);
  }

  /* популярные ноты — по частоте в составах */
  function buildNotes() {
    const cnt = {};
    ITEMS.forEach((it) => it.comp.split(',').forEach((n) => { n = n.trim().toLowerCase(); if (n && n.length < 18) cnt[n] = (cnt[n] || 0) + 1; }));
    NOTE_TOP = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 12);
  }

  /* ——— карточка аромата ——— */
  const dt = $('dt');
  const sheet = $('dtSheet');
  const backdrop = $('dtBackdrop');
  let dtOpen = null;   // { it, src, pushed }
  let busy = false;
  let lastFocus = null;

  /* пирамида: закрашенный ярус треугольника */
  const TRI = {
    top: '<svg viewBox="0 0 28 28"><path d="M14 3L25 25H3Z"/><path data-f d="M14 3l3.67 7.33h-7.34Z"/><path d="M10.33 10.33h7.34M6.67 17.67h14.66"/></svg>',
    heart: '<svg viewBox="0 0 28 28"><path d="M14 3L25 25H3Z"/><path data-f d="M10.33 10.33h7.34l3.66 7.34H6.67Z"/></svg>',
    base: '<svg viewBox="0 0 28 28"><path d="M14 3L25 25H3Z"/><path data-f d="M6.67 17.67h14.66L25 25H3Z"/><path d="M10.33 10.33h7.34"/></svg>',
    all: '<svg viewBox="0 0 28 28"><path data-f d="M14 3L25 25H3Z"/></svg>',
  };

  function detailHTML(it) {
    let k = 0;
    const s = () => ' dt-st" style="--sd:' + (0.05 + 0.06 * k++).toFixed(2) + 's';
    const fact = (l, v) => v ? '<div class="dt-fact"><dt>' + l + '</dt><dd>' + esc(v) + '</dd></div>' : '';
    const fit = (l, v) => v ? '<div><dt>' + l + '</dt><dd>' + esc(v) + '</dd></div>' : '';
    const pyr = it.pyr.map((p) => '<li><span class="pyr-ic" aria-hidden="true">' + (TRI[p[0]] || TRI.all) + '</span><div><span class="pyr-l">' + (TIER[p[0]] || 'Ноты') + '</span><span class="pyr-n">' + esc(p[1]) + '</span></div></li>').join('');
    const idx = visible.indexOf(it);
    const list = idx === -1 ? ITEMS : visible;
    const at = list.indexOf(it);
    const prev = list[(at - 1 + list.length) % list.length];
    const next = list[(at + 1) % list.length];
    return '' +
      '<div class="dt-bar" aria-hidden="true"><span>' + esc(it.no) + '</span><b>' + esc(it.nm) + '</b></div>' +
      '<div class="dt-ctrl">' +
        '<button class="dt-btn dt-star" type="button" aria-pressed="' + fav.has(it.id) + '" aria-label="В избранное"><svg><use href="#i-star"/></svg></button>' +
        '<button class="dt-btn dt-close" type="button" aria-label="Закрыть"><svg><use href="#i-close"/></svg></button>' +
      '</div>' +
      '<div class="dt-visual studio">' +
        '<div class="dt-tri">' + [0, 1, 2].map((i) => it.ph[i] ?
          '<figure class="dt-ph"><div class="dt-pi"><img alt="' + esc(it.notes[i] || '') + '" src="' + esc(it.ph[i]) + '" decoding="async"></div>' +
          '<figcaption><small>' + it.noteTier[i] + '</small><span>' + esc(it.notes[i] || '') + '</span></figcaption></figure>' : '<figure class="dt-ph"></figure>').join('') + '</div>' +
        '<div class="dt-no"><small>Артикул</small>' + esc(it.no) + '</div>' +
        '<div class="dt-shadow"></div>' +
        '<div class="dt-btl"><div class="dt-bp">' + (it.bt ? '<img alt="Флакон ' + esc(it.nm) + '" src="' + esc(it.bt) + '" decoding="async">' : '') + '</div></div>' +
      '</div>' +
      '<div class="dt-body">' +
        '<p class="dt-kick' + s() + '">' + (it.isNew ? '<span class="dt-new">Новинка</span>' : '') + '<span>' + esc(SEC[it.cat] || it.cat) + '</span>' + (it.type ? '<span>' + esc(it.type) + '</span>' : '') + '</p>' +
        '<h2 class="dt-name' + s() + '" id="dtName">' + esc(it.nm) + '</h2>' +
        (it.pr ? '<p class="dt-pr' + s() + '"><b>Читается:</b> ' + esc(it.pr) + '</p>' : '') +
        '<dl class="dt-facts' + s() + '">' + fact('Направление', it.dir) + fact('Производитель', it.brand) + fact('Пол', it.sex) + '</dl>' +
        (pyr ? '<h3 class="dt-h' + s() + '">Пирамида аромата</h3><ul class="pyr' + s() + '">' + pyr + '</ul>' : '') +
        (it.season || it.occ || it.style ? '<h3 class="dt-h' + s() + '">Кому подойдёт</h3><dl class="dt-fit' + s() + '">' + fit('Сезон', it.season) + fit('Случай', it.occ) + fit('Стиль', it.style) + '</dl>' : '') +
        (it.sound ? '<h3 class="dt-h' + s() + '">Как звучит</h3><p class="dt-sound' + s() + '">' + esc(it.sound) + '</p>' : '') +
        (it.about ? '<h3 class="dt-h' + s() + '">Об аромате</h3><p class="dt-about' + s() + '">' + esc(it.about) + '</p>' : '') +
        (list.length > 1 ? '<nav class="dt-nav' + s() + '" aria-label="Другие ароматы">' +
          '<button type="button" data-nav="' + esc(prev.id) + '"><small><svg aria-hidden="true"><use href="#i-left"/></svg>Предыдущий</small><span>' + esc(prev.nm) + '</span></button>' +
          '<button type="button" data-nav="' + esc(next.id) + '"><small>Следующий<svg aria-hidden="true"><use href="#i-right"/></svg></small><span>' + esc(next.nm) + '</span></button></nav>' : '') +
      '</div>';
  }

  function srcFromCard(card) {
    return card ? { rectEl: card.querySelector('.art'), btlEl: card.querySelector('.btl'), hideEl: card.querySelector('.btl img'), card } : null;
  }
  function liveSrc(o) {
    if (!o) return null;
    if (o.src && o.src.rectEl && o.src.rectEl.isConnected) return o.src;
    if (o.it.el && o.it.el.isConnected) return srcFromCard(o.it.el);
    return null;
  }
  const inView = (r) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

  function flipFrom(fromEl, toEl) {
    const a = fromEl.getBoundingClientRect();
    const b = toEl.getBoundingClientRect();
    if (!a.height || !b.height) return null;
    const s = a.height / b.height;
    const dx = (a.left + a.width / 2) - (b.left + b.width / 2);
    const dy = a.bottom - b.bottom;
    return 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
  }

  /* окно морфа: прямоугольник карточки, в который на старте помещается верх «студии» карточки.
     Лист сдвигается так, чтобы под окном был графитовый фон, а не текст. */
  function morphGeom(r, vis) {
    const sr = sheet.getBoundingClientRect();
    const v = vis.getBoundingClientRect();
    const lx = v.left - sr.left + Math.max(0, (v.width - r.width) / 2);
    const ly = v.top - sr.top;
    const tx = r.left - sr.left - lx, ty = r.top - sr.top - ly;
    const clip = 'inset(' + ly.toFixed(1) + 'px ' + (sr.width - lx - r.width).toFixed(1) + 'px ' + (sr.height - ly - r.height).toFixed(1) + 'px ' + lx.toFixed(1) + 'px round 14px)';
    return { clip, tx, ty, t: 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px)' };
  }
  const shiftTf = (tf, g) => tf.replace(/^translate\(([-\d.]+)px,([-\d.]+)px\)/, (m, x, y) => 'translate(' + (x - g.tx).toFixed(1) + 'px,' + (y - g.ty).toFixed(1) + 'px)');

  function openCard(it, src, opts) {
    opts = opts || {};
    if (busy) return;
    if (dtOpen) { swapCard(it); return; }
    busy = true;
    lastFocus = document.activeElement;
    sheet.innerHTML = detailHTML(it);
    sheet.className = 'dt-sheet';
    sheet.style.transform = '';
    dt.hidden = false;
    dt.classList.remove('shown', 'closing');
    document.body.classList.add('is-locked');
    sheet.scrollTop = 0;
    dtOpen = { it, src, pushed: false };
    if (opts.push !== false) {
      try { history.pushState({ etib: it.id }, '', '#' + encodeURIComponent(it.id)); dtOpen.pushed = true; } catch (e) { /* без истории */ }
    }
    bindDetail();
    const done = () => { busy = false; if (src && src.hideEl) src.hideEl.style.visibility = ''; };
    const vis = sheet.querySelector('.dt-visual');
    const r = src && src.rectEl ? src.rectEl.getBoundingClientRect() : null;
    if (RM.matches || !r || !inView(r) || !sheet.animate) {
      backdrop.style.opacity = '1';
      const a = sheet.animate ? sheet.animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: RM.matches ? 1 : 650, easing: EASE }) : null;
      requestAnimationFrame(() => dt.classList.add('shown'));
      if (a) a.onfinish = done; else done();
      sheet.focus({ preventScroll: true });
      return;
    }
    const g = morphGeom(r, vis);
    const D = 980;
    const btl = sheet.querySelector('.dt-btl');
    const tf = src.btlEl && btl ? flipFrom(src.btlEl, btl) : null;   /* замер до сдвига листа */
    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards', easing: 'ease' });
    const main = sheet.animate([{ clipPath: g.clip, transform: g.t }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'none' }], { duration: D, easing: EASE_IO });
    if (src.hideEl) src.hideEl.style.visibility = 'hidden';
    if (tf) btl.animate([{ transform: shiftTf(tf, g), transformOrigin: '50% 100%' }, { transform: 'none', transformOrigin: '50% 100%' }], { duration: D, easing: EASE_IO });
    sheet.querySelector('.dt-shadow').animate([{ opacity: 0, transform: 'scaleX(.5)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: D * 0.6, easing: EASE, fill: 'backwards' });
    sheet.querySelectorAll('.dt-ph').forEach((f, i) => {
      f.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1050, delay: 140 + i * 110, easing: EASE_IO, fill: 'backwards' });
      const img = f.querySelector('img');
      if (img) img.animate([{ transform: 'scale(1.35) translateY(6%)' }, { transform: 'none' }], { duration: 1700, delay: 140 + i * 110, easing: EASE, fill: 'backwards' });
      const cap = f.querySelector('figcaption');
      if (cap) cap.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 820 + i * 120, easing: EASE, fill: 'backwards' });
    });
    sheet.querySelector('.dt-no').animate([{ opacity: 0, transform: 'translateY(30%)' }, { opacity: 1, transform: 'none' }], { duration: 1400, delay: 420, easing: EASE, fill: 'backwards' });
    sheet.querySelector('.dt-ctrl').animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 600, easing: EASE, fill: 'backwards' });
    setTimeout(() => dt.classList.add('shown'), WIDE.matches ? 380 : 520);
    main.onfinish = done;
    sheet.focus({ preventScroll: true });
  }

  function swapCard(it) {
    if (busy || !dtOpen) return;
    busy = true;
    const body = sheet.querySelector('.dt-body');
    const vis = sheet.querySelector('.dt-visual');
    const out = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RM.matches ? 1 : 320, easing: 'ease', fill: 'forwards' });
    out.onfinish = () => {
      dt.classList.remove('shown');
      sheet.innerHTML = detailHTML(it);
      sheet.scrollTop = 0;
      out.cancel();
      dtOpen.it = it;
      dtOpen.src = it.el ? srcFromCard(it.el) : null;
      try { history.replaceState({ etib: it.id }, '', '#' + encodeURIComponent(it.id)); } catch (e) { /* ничего */ }
      bindDetail();
      sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: RM.matches ? 1 : 500, easing: 'ease' });
      sheet.querySelectorAll('.dt-ph').forEach((f, i) => f.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: RM.matches ? 1 : 1000, delay: i * 110, easing: EASE_IO, fill: 'backwards' }));
      const b = sheet.querySelector('.dt-btl');
      if (b) b.animate([{ opacity: 0, transform: 'translateY(60px)' }, { opacity: 1, transform: 'none' }], { duration: RM.matches ? 1 : 1100, delay: 200, easing: EASE, fill: 'backwards' });
      requestAnimationFrame(() => dt.classList.add('shown'));
      busy = false;
      void body; void vis;
    };
  }

  function requestClose() {
    if (!dtOpen || busy) return;
    if (dtOpen.pushed) { history.back(); return; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ничего */ }
    closeCard();
  }

  function closeCard(mode) {
    if (!dtOpen) return;
    const o = dtOpen;
    busy = true;
    const finish = () => {
      dt.hidden = true;
      dt.classList.remove('shown', 'closing');
      sheet.innerHTML = '';
      sheet.style.transform = '';
      if (dt.getAnimations) dt.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      backdrop.style.opacity = '';
      document.body.classList.remove('is-locked');
      if (src && src.hideEl) src.hideEl.style.visibility = '';
      dtOpen = null;
      busy = false;
      if (lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    const src = liveSrc(o);
    if (RM.matches || !sheet.animate) { finish(); return; }
    dt.classList.add('closing');
    const btl = sheet.querySelector('.dt-btl');
    const r = src && src.rectEl ? src.rectEl.getBoundingClientRect() : null;
    const br = btl ? btl.getBoundingClientRect() : null;
    const canMorph = mode !== 'swipe' && r && inView(r) && br && sheet.scrollTop < 4 && br.top < window.innerHeight;
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease', fill: 'forwards' });
    if (!canMorph) {
      const cur = sheet.style.transform || 'translateY(0px)';
      const a = sheet.animate([{ transform: cur, opacity: 1 }, { transform: 'translateY(' + (mode === 'swipe' ? window.innerHeight : 60) + 'px)', opacity: mode === 'swipe' ? 1 : 0 }], { duration: mode === 'swipe' ? 420 : 450, easing: EASE_IO, fill: 'forwards' });
      a.onfinish = finish;
      return;
    }
    const g = morphGeom(r, sheet.querySelector('.dt-visual'));
    const D = 760;
    sheet.querySelectorAll('.dt-body,.dt-tri,.dt-no,.dt-ctrl,.dt-bar,.dt-shadow').forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease', fill: 'forwards' }));
    const tf = flipFrom(src.btlEl, btl);
    if (tf) btl.animate([{ transform: 'none', transformOrigin: '50% 100%' }, { transform: shiftTf(tf, g), transformOrigin: '50% 100%' }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    if (src.hideEl) src.hideEl.style.visibility = 'hidden';
    const a = sheet.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'none' }, { clipPath: g.clip, transform: g.t }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    a.onfinish = finish;
  }

  function bindDetail() {
    sheet.querySelector('.dt-close').addEventListener('click', requestClose);
    const star = sheet.querySelector('.dt-star');
    star.addEventListener('click', () => { if (dtOpen) toggleFav(dtOpen.it, star); });
    sheet.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => { const it = BY_ID.get(b.dataset.nav); if (it) swapCard(it); }));
    sheet.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true }));
    /* параллакс на десктопе — от курсора */
    const vis = sheet.querySelector('.dt-visual');
    if (FINE.matches && !RM.matches && vis) {
      const pis = vis.querySelectorAll('.dt-pi');
      const bp = vis.querySelector('.dt-bp');
      let raf = 0;
      vis.addEventListener('pointermove', (e) => {
        const r = vis.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          pis.forEach((p) => { p.style.transform = 'translate3d(' + (-x * 14).toFixed(1) + 'px,' + (-y * 12).toFixed(1) + 'px,0)'; });
          if (bp) bp.style.transform = 'translate3d(' + (x * 18).toFixed(1) + 'px,' + (y * 8).toFixed(1) + 'px,0) rotate(' + (x * 2).toFixed(2) + 'deg)';
        });
      });
    }
  }

  /* параллакс при прокрутке карточки (телефон) */
  let sRaf = 0;
  sheet.addEventListener('scroll', () => {
    const vEl = sheet.querySelector('.dt-visual');
    if (vEl) sheet.classList.toggle('past', sheet.scrollTop > (WIDE.matches ? 90 : vEl.offsetHeight - 70));
    if (WIDE.matches || RM.matches || sRaf) return;
    sRaf = requestAnimationFrame(() => {
      sRaf = 0;
      const y = sheet.scrollTop;
      const vis = sheet.querySelector('.dt-visual');
      if (!vis || y > vis.offsetHeight) return;
      vis.querySelectorAll('.dt-pi').forEach((p) => { p.style.transform = 'translate3d(0,' + (y * 0.32).toFixed(1) + 'px,0)'; });
      const bp = vis.querySelector('.dt-bp');
      if (bp) bp.style.transform = 'translate3d(0,' + (y * 0.12).toFixed(1) + 'px,0) scale(' + (1 - Math.min(y, 600) * 0.00025).toFixed(4) + ')';
      const no = vis.querySelector('.dt-no');
      if (no) no.style.transform = 'translate3d(' + (-y * 0.12).toFixed(1) + 'px,0,0)';
    });
  }, { passive: true });

  /* свайп вниз — закрыть (телефон) */
  let ty0 = null, tdy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (!dtOpen || busy || sheet.scrollTop > 0 || e.touches.length > 1) { ty0 = null; return; }
    ty0 = e.touches[0].clientY; tdy = 0;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (ty0 == null) return;
    tdy = e.touches[0].clientY - ty0;
    if (tdy <= 0 || sheet.scrollTop > 0) { if (tdy < 0) ty0 = null; sheet.style.transform = ''; return; }
    if (e.cancelable) e.preventDefault();
    sheet.style.transform = 'translateY(' + (tdy * 0.6).toFixed(1) + 'px)';
    backdrop.style.opacity = String(Math.max(0, 1 - tdy / 500));
  }, { passive: false });
  sheet.addEventListener('touchend', () => {
    if (ty0 == null) return;
    ty0 = null;
    if (tdy > 110) {
      if (dtOpen && dtOpen.pushed) { dtOpen.swipe = true; history.back(); }
      else { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ничего */ } closeCard('swipe'); }
    } else if (tdy > 0) {
      const cur = sheet.style.transform;
      sheet.style.transform = '';
      backdrop.style.opacity = '';
      if (sheet.animate && cur) sheet.animate([{ transform: cur }, { transform: 'none' }], { duration: 450, easing: EASE });
    }
    tdy = 0;
  });

  backdrop.addEventListener('click', requestClose);
  document.addEventListener('keydown', (e) => {
    if (!dtOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); }
    else if (e.key === 'Tab') {
      const f = [...sheet.querySelectorAll('button')].filter((b) => b.offsetParent !== null || b.closest('.dt-ctrl'));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  function idFromHash() {
    const h = decodeURIComponent(location.hash.replace(/^#/, '')).trim();
    if (!h) return null;
    if (BY_ID.has(h)) return h;
    const u = h.toUpperCase();
    for (const id of BY_ID.keys()) if (id.toUpperCase() === u) return id;
    return null;
  }
  window.addEventListener('popstate', () => {
    const id = idFromHash();
    if (id) {
      const it = BY_ID.get(id);
      if (dtOpen) { if (dtOpen.it !== it) swapCard(it); }
      else openCard(it, it.el && it.el.isConnected ? srcFromCard(it.el) : null, { push: false });
      return;
    }
    if (dtOpen) {
      const swipe = dtOpen.swipe;
      dtOpen.pushed = false;
      if (busy) { setTimeout(() => closeCard(swipe ? 'swipe' : undefined), 400); return; }
      closeCard(swipe ? 'swipe' : undefined);
    }
  });

  /* знак бренда — точно по ширине колонки */
  function fitWord() {
    const w = $('word');
    w.style.fontSize = '';
    const avail = w.parentElement.clientWidth - parseFloat(getComputedStyle(w.parentElement).paddingLeft) * 2;
    const fs = parseFloat(getComputedStyle(w).fontSize);
    const need = w.scrollWidth;
    if (need > 0) w.style.fontSize = Math.min(fs * avail / need, 168).toFixed(2) + 'px';
  }

  /* ——— строка поиска: тень, когда прилипла ——— */
  function bindHeader() {
    const bar = $('bar');
    const anchor = $('barAnchor');
    let raf = 0;
    const upd = () => { raf = 0; bar.classList.toggle('stuck', anchor.getBoundingClientRect().top < 0); };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    upd();
    fitWord();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitWord);
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fitWord, 100); });
  }

  /* ——— загрузка ——— */
  function preload(urls, ms) {
    return Promise.race([
      Promise.all(urls.map((u) => new Promise((res) => { const i = new Image(); i.onload = i.onerror = res; i.src = u; }))),
      new Promise((res) => setTimeout(res, ms)),
    ]);
  }

  let started = false;
  function start(cards) {
    ITEMS = buildItems(cards);
    BY_ID.clear();
    ITEMS.forEach((it) => BY_ID.set(it.id, it));
    if (!started) {
      started = true;
      ITEMS.forEach((it) => { it.el = cardEl(it); });
      buildNotes();
      renderNoteChips();
      const first = buildRail();
      renderGroups();
      bindControls();
      bindHeader();
      apply();
      updateFavCount();
      return preload(first, 1800);
    }
    return Promise.resolve();
  }

  function finishLoading() {
    const L = $('loader');
    document.body.classList.remove('is-loading');
    document.body.classList.add('ready');
    L.classList.add('done');
    setTimeout(() => { L.hidden = true; }, 1000);
    const id = idFromHash();
    if (id) {
      /* ссылка на аромат: Назад закрывает карточку и остаётся на сайте */
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ничего */ }
      const it = BY_ID.get(id);
      setTimeout(() => openCard(it, null), RM.matches ? 0 : 350);
    }
  }

  function boot() {
    const L = $('loader');
    const msg = $('loaderMsg');
    const retry = $('retry');
    L.classList.remove('err');
    retry.hidden = true;
    msg.textContent = 'Загружаем каталог';
    const t0 = Date.now();
    loadFeed()
      .then(start)
      .then(() => new Promise((r) => setTimeout(r, Math.max(0, (RM.matches ? 0 : 800) - (Date.now() - t0)))))
      .then(finishLoading)
      .catch(() => {
        L.classList.add('err');
        msg.textContent = 'Не удалось загрузить каталог. Проверьте подключение к интернету и попробуйте снова.';
        retry.hidden = false;
      });
  }
  $('retry').addEventListener('click', boot);
  boot();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
