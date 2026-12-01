/* ETIB PARFUM — клиентский каталог, «Зимний журнал ароматов».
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
  const cap = (s) => { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : s; };
  const SEC = { 'ЖЕНСКИЕ': 'Женские', 'МУЖСКИЕ': 'Мужские', 'УНИСЕКС': 'Унисекс', 'ПРЕМИУМ': 'Премиум' };
  const SEC_SLUG = { 'ЖЕНСКИЕ': 'w', 'МУЖСКИЕ': 'm', 'УНИСЕКС': 'u', 'ПРЕМИУМ': 'p' };
  const TIER = { top: 'Верхние ноты', heart: 'Ноты сердца', base: 'Базовые ноты', all: 'Все ноты' };
  const TIER_SUB = { top: 'Первые минуты', heart: 'Сердце аромата', base: 'Остаётся на коже', all: 'Состав' };
  const typeName = (t) => String(t || '').replace(/\s*\/\s*/g, ' и ').replace(/ и С/, ' и с');
  const groupName = (g) => String(g || '').replace(/\s*\/\s*/g, ', ').replace(/Легк/g, 'Лёгк').replace(/легк/g, 'лёгк').replace(/Зелен/g, 'Зелён').replace(/зелен/g, 'зелён');
  const COLS = ['pink', 'green', 'brown', 'yellow', 'mauve'];
  const smooth = () => (RM.matches ? 'auto' : 'smooth');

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
  const st = { q: '', sec: '', f: { new: false, fav: false, fresh: false, sweet: false }, group: '', set: null };
  let visible = [];
  let fav = new Set();
  try { fav = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { fav = new Set(); }
  const saveFav = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...fav])); } catch (e) { /* хранилище недоступно */ } };

  function lastSentence(t) {
    const parts = sentences(t);
    return parts.length ? parts[parts.length - 1] : '';
  }
  function sentences(t) { return String(t || '').trim().split(/(?<=[.!?…])\s+/).filter(Boolean); }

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
        col: COLS.indexOf(c.col) !== -1 ? c.col : 'mauve',
        isNew: c.new === true, order: j,
      };
      /* подпись плитки — ноты: три фото-ноты или начало пирамиды */
      item.line = (item.notes.length ? item.notes : String((pyr[0] || [])[1] || item.comp).split(',').map((x) => x.trim()).filter(Boolean).slice(0, 3)).join('\u00a0· ');
      /* ярус каждой фото-ноты — из пирамиды, а не по порядку фото */
      item.noteTierKey = item.notes.map((n) => {
        const k = norm(n);
        const hit = k && pyr.find((p) => (' ' + norm(p[1]) + ' ').indexOf(' ' + k + ' ') !== -1);
        return hit ? hit[0] : '';
      });
      /* «Об аромате» — только утверждённый владельцем текст (ok:true); черновики клиентам не показываем */
      item.about = c.ok === true ? (c.mkt || '') : '';
      item.codeN = no.toLowerCase();
      item.codeNum = (no.match(/\d+/) || [''])[0];
      item.noteList = item.comp.split(',').map((n) => n.trim().toLowerCase().replace(/ё/g, 'е')).filter(Boolean);
      item.hay = ' ' + norm([item.nm, item.pr, item.comp, item.notes.join(' '), item.brand, pyr.map((p) => p[1]).join(' ')].join(' ')) + ' ';
      item.fresh = /свеж/i.test(item.type);
      item.sweet = /слад/i.test(item.type);
      return item;
    });
  }

  /* ——— плитка аромата: графитовая студия, три фото нот сверху, флакон, номер ——— */
  function imgTag(src, alt, cls, eager) {
    return src ? '<img' + (cls ? ' class="' + cls + '"' : '') + ' alt="' + esc(alt) + '"' + (eager ? '' : ' loading="lazy"') + ' decoding="async" src="' + esc(src) + '">' : '';
  }
  function artHTML(it, opts) {
    opts = opts || {};
    return '<div class="art studio">' +
        '<div class="art-ph" aria-hidden="true">' + [0, 1, 2].map((i) => '<span>' + imgTag(it.ph[i], '', '', opts.eager) + '</span>').join('') + '</div>' +
        (opts.name ? '<p class="art-nm">' + esc(it.nm) + '</p>' : '') +
        '<span class="shd" aria-hidden="true"></span>' +
        '<div class="btl">' + imgTag(it.bt, 'Флакон ' + it.nm, '', opts.eager) + '</div>' +
        '<span class="code" aria-hidden="true">' + esc(it.no) + '</span>' +
        (it.isNew ? '<span class="badge-new">Новинка</span>' : '') +
      '</div>';
  }
  function wireImgs(root) {
    root.querySelectorAll('img').forEach((img) => {
      const ok = () => img.classList.add('ok');
      if (img.complete && img.naturalWidth) ok(); else img.addEventListener('load', ok, { once: true });
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
    });
  }
  /* плитка — контейнер: ссылка на карточку и отдельная кнопка «В избранное» (не вложены друг в друга) */
  function linkStar(it) {
    return '<a class="tile-link" href="#' + esc(encodeURIComponent(it.id)) + '" aria-label="' + esc(it.no + ', ' + it.nm) + '"></a>' +
      '<button class="star" type="button" aria-pressed="' + fav.has(it.id) + '" aria-label="В избранное: ' + esc(it.nm) + '"><svg><use href="#i-star"/></svg></button>';
  }
  function tileEl(it, opts) {
    const el = document.createElement('article');
    el.className = 'tile';
    el.dataset.id = it.id;
    el.innerHTML = linkStar(it) + artHTML(it, opts) +
      '<div class="meta">' +
        '<h3 class="name">' + esc(it.nm) + '</h3>' +
        (it.line ? '<p class="snd">' + esc(it.line) + '</p>' : '') +
      '</div>';
    wireImgs(el);
    return el;
  }
  /* разворот новинки: как карточка в каталоге для сотрудников, только крупнее */
  function spreadEl(it) {
    const el = document.createElement('article');
    el.className = 'tile spread c-' + it.col;
    el.dataset.id = it.id;
    const text = sentences(it.about || it.sound).slice(0, 2).join(' ');
    el.innerHTML = linkStar(it) + artHTML(it, { name: true }) +
      '<div class="sp-body">' +
        '<p class="sp-kick">' + esc(SEC[it.cat] || it.cat) + (it.dir ? ', ' + esc(it.dir.replace(/\s*·\s*/g, ', ')) : '') + '</p>' +
        (text ? '<p class="sp-tx">' + esc(text) + '</p>' : '') +
        '<span class="sp-go" aria-hidden="true">Читать об аромате</span>' +
      '</div>';
    wireImgs(el);
    return el;
  }

  /* ——— тематические главы ——— */
  const has = (re) => (it) => it.noteList.some((n) => re.test(n));
  const WORLDS = [
    { id: 'vanilla', t: 'Ваниль', w: 'с ванилью', fn: has(/ванил/), ph: /ванил/, lead: 'Тёплая, сливочная, уютная — с ней сладкие ароматы звучат мягче.' },
    { id: 'rose', t: 'Роза', w: 'с розой', fn: (it) => it.noteList.some((n) => /роз/.test(n) && !/розов/.test(n)), ph: /^(роза|дамасская роза|майская роза|чёрная роза|черная роза)$/, lead: 'Самая многоликая цветочная нота: бывает прозрачной и свежей, а бывает бархатной и тёплой.' },
    { id: 'citrus', t: 'Цитрусы', w: 'с цитрусами', fn: has(/бергамот|лимон|мандарин|апельсин(?!ов)|грейпфрут|лайм|юдзу|цитрус|цитрон|помело|клементин/), ph: /^(лимон|мандарин|апельсин|грейпфрут|красный апельсин|сицилийский апельсин|бергамот)$/, lead: 'Бергамот, лимон, мандарин, грейпфрут — яркое начало и много света.' },
    { id: 'wood', t: 'Древесные', w: 'с древесными нотами', fn: has(/кедр|сандал|ветивер|гваяк|древес|дерев|кашмеран|папирус|^уд$|\sуд$|^уд\s/), ph: /^(кедр|сандал|древесные ноты|ветивер|виргинский кедр)$/, lead: 'Кедр, сандал, ветивер: сухое тепло, глубина и спокойствие.' },
    { id: 'spice', t: 'Пряности', w: 'с пряностями', fn: has(/кориц|перец|кардамон|гвоздик|мускатн|имбир|шафран|тмин|бадьян|пряны|специ/), ph: /^(корица|кардамон|имбирь|розовый перец|перец|чёрный перец)$/, lead: 'Корица, кардамон, перец, имбирь — тепло, которое чувствуешь с первого вдоха.' },
  ];
  const THEMES = [
    { id: 'winter', t: 'Для зимних вечеров', label: 'Для зимних вечеров', more: 'Все ароматы для зимних вечеров', layout: 'photo',
      lead: 'Мороз за окном, рано темнеет — время тёплых ароматов. Эти мы советуем на зиму и прохладные вечера.',
      bridge: 'Ищете что-то теплее? Дальше — ароматы для зимних вечеров.',
      fn: (it) => /зим/i.test(it.season), ph: /ванил|корица|какао|кофе|табак|пралине|мёд|амбр/ },
    { id: 'party', t: 'На праздник', label: 'На праздник', more: 'Все ароматы на праздник', layout: 'feature',
      lead: 'Новогодняя ночь, вечеринка, важный вечер — ароматы, которые мы советуем на праздник.',
      bridge: 'А теперь — к празднику.',
      fn: (it) => /праздн/i.test(it.occ), ph: /малина|клубника|роза|пион|личи|ежевика|слива/ },
    { id: 'worlds', t: 'Миры нот', layout: 'worlds', bridge: 'Есть любимая нота? Начните с неё.', lead: 'Выберите любимую ноту — и посмотрите, в каких ароматах она звучит.' },
    { id: 'fresh', t: 'Свежие на каждый день', label: 'Свежие на каждый день', more: 'Все свежие на каждый день', layout: 'light',
      lead: 'Лёгкие, чистые, ненавязчивые — для офиса, прогулок и обычного дня.',
      bridge: 'Хочется полегче? Свежие ароматы на каждый день.',
      fn: (it) => it.fresh && /повседнев|офис/i.test(it.occ), ph: /грейпфрут|лимон|бергамот|мята|морские|зелёное яблоко|огурец/ },
  ];

  /* по разделам по очереди, чтобы лента не состояла из одного раздела */
  function interleave(list) {
    const by = {};
    list.forEach((it) => { (by[it.cat] = by[it.cat] || []).push(it); });
    const keys = Object.keys(by);
    const out = [];
    for (let i = 0; out.length < list.length; i++) keys.forEach((k) => { if (by[k][i]) out.push(by[k][i]); });
    return out;
  }
  function pickPhoto(list, re, used) {
    for (const it of list) for (let i = 0; i < it.notes.length; i++) {
      const n = String(it.notes[i] || '').toLowerCase();
      if (it.ph[i] && re.test(n) && !used.has(it.ph[i])) { used.add(it.ph[i]); return { src: it.ph[i], note: it.notes[i] }; }
    }
    for (const it of list) for (let i = 0; i < it.ph.length; i++) if (it.ph[i] && !used.has(it.ph[i])) { used.add(it.ph[i]); return { src: it.ph[i], note: it.notes[i] }; }
    return null;
  }

  function railHTML(cls) { return '<div class="rail ' + (cls || '') + '" data-rail></div>'; }
  function fillRail(rail, list, opts) {
    rail.replaceChildren(...list.map((it) => tileEl(it, opts)));
  }
  function moreBtn(id, label) {
    return '<div class="wrap ch-more"><button class="more" type="button" data-set="' + id + '">' + esc(label) + '</button></div>';
  }

  const SETS = {};
  function buildChapters() {
    const box = $('chapters');
    box.innerHTML = '';
    const shown = new Set();
    const usedPh = new Set();
    const take = (list, n) => {
      const fresh = list.filter((it) => !shown.has(it.id));
      const out = fresh.concat(list.filter((it) => shown.has(it.id))).slice(0, n);
      out.forEach((it) => shown.add(it.id));
      return out;
    };
    ITEMS.filter((it) => it.isNew).forEach((it) => shown.add(it.id));
    THEMES.forEach((T) => {
      if (T.bridge) box.insertAdjacentHTML('beforeend', '<p class="bridge wrap">' + esc(T.bridge) + '</p>');
      const sec = document.createElement('section');
      sec.className = 'ch ch-' + T.layout;
      sec.id = 'ch-' + T.id;
      sec.setAttribute('aria-labelledby', 'ch-' + T.id + '-t');
      if (T.layout === 'worlds') { buildWorlds(sec, T, usedPh, shown); box.appendChild(sec); return; }
      const all = interleave(ITEMS.filter(T.fn));
      if (!all.length) return;
      SETS[T.id] = { id: T.id, label: T.label, fn: T.fn };
      const ph = pickPhoto(all, T.ph, usedPh);
      const head = '<h2 class="ch-t" id="ch-' + T.id + '-t" data-reveal>' + esc(T.t) + '</h2><p class="ch-lead" data-reveal>' + esc(T.lead) + '</p>';
      if (T.layout === 'photo') {
        sec.innerHTML =
          '<div class="ch-hero">' +
            (ph ? '<div class="ch-ph" data-parallax><img alt="" loading="lazy" decoding="async" src="' + esc(ph.src) + '"></div>' : '') +
            '<div class="wrap ch-hero-tx">' + head + '</div>' +
          '</div>' + railHTML() + moreBtn(T.id, T.more);
        fillRail(sec.querySelector('.rail'), take(all, 12));
      } else if (T.layout === 'feature') {
        const list = take(all, 13);
        const f = list[0];
        sec.innerHTML = '<div class="wrap ch-head">' + head + '</div>' +
          '<div class="wrap"><div class="feat" id="feat-' + T.id + '"></div></div>' + railHTML() + moreBtn(T.id, T.more);
        const fe = tileEl(f, { name: true });
        fe.classList.add('feature', 'c-' + f.col);
        const sp = document.createElement('div');
        sp.className = 'feat-tx';
        sp.innerHTML = '<p class="feat-q">' + esc(sentences(f.sound).slice(-2).join(' ')) + '</p>' +
          (f.occ ? '<p class="feat-occ"><b>Повод:</b> ' + esc(f.occ) + '</p>' : '');
        fe.querySelector('.meta').appendChild(sp);
        sec.querySelector('.feat').appendChild(fe);
        fillRail(sec.querySelector('.rail'), list.slice(1));
      } else {
        sec.innerHTML = '<div class="wrap ch-head">' +
          (ph ? '<div class="ch-orb" aria-hidden="true"><img alt="" loading="lazy" decoding="async" src="' + esc(ph.src) + '"></div>' : '') +
          head + '</div>' + railHTML() + moreBtn(T.id, T.more);
        fillRail(sec.querySelector('.rail'), take(all, 12));
      }
      box.appendChild(sec);
    });
  }

  function buildWorlds(sec, T, usedPh, shown) {
    const worlds = WORLDS.map((w) => {
      const raw = interleave(ITEMS.filter(w.fn));
      /* сначала то, чего ещё не было в предыдущих главах */
      const list = raw.filter((it) => !shown.has(it.id)).concat(raw.filter((it) => shown.has(it.id)));
      list.slice(0, 12).forEach((it) => shown.add(it.id));
      SETS[w.id] = { id: w.id, label: 'Ароматы ' + w.w, fn: w.fn };
      return Object.assign({}, w, { list, photo: pickPhoto(list, w.ph, usedPh) });
    }).filter((w) => w.list.length);
    if (!worlds.length) return;
    sec.innerHTML = '<div class="wrap ch-head"><h2 class="ch-t" id="ch-worlds-t" data-reveal>' + esc(T.t) + '</h2><p class="ch-lead" data-reveal>' + esc(T.lead) + '</p></div>' +
      '<div class="doors scroller" role="tablist" aria-label="Ноты">' + worlds.map((w, i) =>
        '<button class="door" type="button" role="tab" aria-selected="' + (i === 0) + '" data-world="' + w.id + '">' +
          (w.photo ? '<img alt="" loading="lazy" decoding="async" src="' + esc(w.photo.src) + '">' : '') +
          '<span>' + esc(w.t) + '</span></button>').join('') + '</div>' +
      '<div class="wrap"><p class="world-lead" id="worldLead" aria-live="polite"></p></div>' +
      railHTML('rail-world') + '<div class="wrap ch-more"><button class="more" type="button" id="worldMore"></button></div>';
    wireImgs(sec);
    const rail = sec.querySelector('.rail');
    const show = (id, anim) => {
      const w = worlds.find((x) => x.id === id) || worlds[0];
      sec.querySelectorAll('.door').forEach((d) => d.setAttribute('aria-selected', String(d.dataset.world === w.id)));
      sec.querySelector('#worldLead').textContent = w.lead;
      const more = sec.querySelector('#worldMore');
      more.dataset.set = w.id;
      more.textContent = 'Все ароматы ' + w.w;
      fillRail(rail, w.list.slice(0, 12));
      rail.scrollLeft = 0;
      if (anim) cascade(rail);
    };
    sec.querySelector('.doors').addEventListener('click', (e) => {
      const d = e.target.closest('.door');
      if (d) { show(d.dataset.world, true); d.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: smooth() }); }
    });
    show(worlds[0].id, false);
  }

  function cascade(box) {
    if (RM.matches || !box.animate) return;
    [...box.children].slice(0, 6).forEach((el, i) => {
      el.animate([{ opacity: 0, transform: 'translateY(40px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: i * 70, easing: EASE, fill: 'backwards' });
      const b = el.querySelector('.btl img');
      if (b) b.animate([{ transform: 'translateY(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1000, delay: 120 + i * 70, easing: EASE, fill: 'backwards' });
    });
  }

  /* ——— подбор аромата ——— */
  const PICK = [
    { k: 'who', q: 'Для кого аромат?', o: [['she', 'Для неё'], ['he', 'Для него'], ['any', 'Неважно']] },
    { k: 'kind', q: 'Свежий или сладкий?', o: [['fresh', 'Свежий'], ['sweet', 'Сладкий'], ['any', 'Неважно']] },
    { k: 'when', q: 'Когда будете носить?', o: [['winter', 'Зимой'], ['summer', 'Летом'], ['party', 'На праздник'], ['day', 'Каждый день']] },
  ];
  const pk = { step: 0, a: {} };
  function pickMatch(a, strict) {
    const sexOk = (it) => a.who === 'she' ? /жен|унисекс/.test(it.sex) : a.who === 'he' ? /муж|унисекс/.test(it.sex) : true;
    const kindOk = (it) => a.kind === 'fresh' ? it.fresh : a.kind === 'sweet' ? it.sweet : true;
    const whenOk = (it) => {
      if (a.when === 'winter') return /зим|осен|прохладн|круглый/.test(it.season);
      if (a.when === 'summer') return /лет|весн|жарк|тёпл|круглый/.test(it.season);
      if (a.when === 'party') return /праздн|вечерний выход/.test(it.occ);
      if (a.when === 'day') return /повседнев|офис/.test(it.occ);
      return true;
    };
    const res = ITEMS.filter((it) => sexOk(it) && kindOk(it) && (!strict || whenOk(it)));
    const score = (it) => (a.who === 'she' && /жен/.test(it.sex) ? 4 : 0) + (a.who === 'he' && /муж/.test(it.sex) ? 4 : 0) +
      (a.kind !== 'any' && it.type.indexOf('/') === -1 ? 2 : 0) + (it.isNew ? 1 : 0) +
      (a.when === 'winter' && /зим/.test(it.season) ? 2 : 0) + (a.when === 'summer' && /лет/.test(it.season) ? 2 : 0) + (a.when === 'party' && /праздн/.test(it.occ) ? 2 : 0);
    return res.map((it) => [it, score(it)]).sort((x, y) => y[1] - x[1] || x[0].order - y[0].order).map((x) => x[0]);
  }
  function renderPick() {
    const box = $('pickSteps');
    const res = $('pickRes');
    if (pk.step < PICK.length) {
      const S = PICK[pk.step];
      box.innerHTML =
        '<div class="pk-prog" aria-hidden="true">' + PICK.map((_, i) => '<span class="' + (i < pk.step ? 'done' : i === pk.step ? 'now' : '') + '"></span>').join('') + '</div>' +
        '<p class="pk-n">Вопрос ' + (pk.step + 1) + ' из ' + PICK.length + '</p>' +
        '<h3 class="pk-q">' + S.q + '</h3>' +
        '<div class="pk-opts">' + S.o.map((o) => '<button class="pk-o" type="button" data-pk="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>' +
        (pk.step ? '<button class="pk-back" type="button" data-pk-back><svg aria-hidden="true"><use href="#i-left"/></svg>Назад</button>' : '');
      res.innerHTML = '';
      if (!RM.matches && box.animate) box.querySelectorAll('.pk-q,.pk-o').forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 55, easing: EASE, fill: 'backwards' }));
      return;
    }
    let list = pickMatch(pk.a, true);
    const relaxed = !list.length;
    if (relaxed) list = pickMatch(pk.a, false);
    const a = pk.a;
    const label = ({ fresh: 'Свежие ароматы', sweet: 'Сладкие ароматы' }[a.kind] || 'Ароматы') +
      ({ she: ' для неё', he: ' для него' }[a.who] || '') + ' — ' +
      ({ winter: 'на зиму', summer: 'на лето', party: 'на праздник', day: 'на каждый день' }[a.when] || '');
    SETS.pick = { id: 'pick', label: label, fn: (it) => list.indexOf(it) !== -1 };
    box.innerHTML =
      '<div class="pk-prog" aria-hidden="true">' + PICK.map(() => '<span class="done"></span>').join('') + '</div>' +
      '<h3 class="pk-q pk-done">' + (list.length ? 'Вам могут подойти' : 'Точных совпадений нет') + '</h3>' +
      '<p class="pk-sum">' + esc(label) + '</p>' +
      (relaxed && list.length ? '<p class="pk-sum">Точных совпадений нет — показываем самые близкие.</p>' : '') +
      (!list.length ? '<p class="pk-sum">Попробуйте изменить ответы, например выбрать «Неважно».</p>' : '');
    res.innerHTML = '<div class="rail rail-pick" data-rail></div>' +
      '<div class="pk-end">' + (list.length > 10 ? '<button class="more" type="button" data-set="pick">Показать все варианты</button>' : '') +
      '<button class="pk-again" type="button" data-pk-again>Подобрать заново</button></div>';
    const rail = res.querySelector('.rail');
    fillRail(rail, list.slice(0, 10));
    cascade(rail);
  }
  function bindPick() {
    $('picker').addEventListener('click', (e) => {
      const o = e.target.closest('[data-pk]');
      if (o) { pk.a[PICK[pk.step].k] = o.dataset.pk; pk.step++; o.classList.add('on'); setTimeout(renderPick, RM.matches ? 0 : 180); return; }
      if (e.target.closest('[data-pk-back]')) { pk.step = Math.max(0, pk.step - 1); renderPick(); return; }
      if (e.target.closest('[data-pk-again]')) { pk.step = 0; pk.a = {}; renderPick(); scrollToEl($('pick'), 0); }
    });
    renderPick();
  }

  /* ——— обложка ——— */
  let coverList = [];
  let coverAt = 0;
  let coverTimer = 0;
  function buildCover() {
    coverList = ITEMS.filter((it) => it.isNew && it.bt);
    if (!coverList.length) coverList = ITEMS.filter((it) => it.bt).slice(0, 5);
    coverList = coverList.slice(0, 6);
    $('coverBtls').innerHTML = coverList.map((it, i) => '<div class="cb' + (i === 0 ? ' on' : '') + '" data-i="' + i + '">' + imgTag(it.bt, '', '', i === 0) + '</div>').join('');
    $('coverDots').innerHTML = coverList.map((it, i) => '<button type="button" tabindex="-1" data-cov="' + i + '" class="' + (i === 0 ? 'on' : '') + '"><span></span></button>').join('');
    $('coverDots').hidden = coverList.length < 2;
    setCover(0, true);
    $('coverDots').addEventListener('click', (e) => { const b = e.target.closest('[data-cov]'); if (b) { setCover(+b.dataset.cov); restartCover(); } });
    $('coverCap').addEventListener('click', () => { const it = coverList[coverAt]; if (it) openCard(it, null); });
    return coverList.slice(0, 2).map((it) => it.bt);
  }
  function setCover(i, first) {
    coverAt = (i + coverList.length) % coverList.length;
    const it = coverList[coverAt];
    if (!it) return;
    document.querySelectorAll('#coverBtls .cb').forEach((b) => {
      const on = +b.dataset.i === coverAt;
      if (on && !b.classList.contains('on') && !first) {
        const img = b.querySelector('img');
        if (img && !img.getAttribute('src')) img.src = it.bt;
      }
      b.classList.toggle('on', on);
    });
    document.querySelectorAll('#coverDots [data-cov]').forEach((b) => b.classList.toggle('on', +b.dataset.cov === coverAt));
    $('coverName').textContent = it.nm;
    $('cover').style.setProperty('--glow', 'var(--c-' + it.col + ')');
    /* заранее грузим следующий флакон */
    const nx = document.querySelector('#coverBtls .cb[data-i="' + ((coverAt + 1) % coverList.length) + '"] img');
    if (nx && nx.loading === 'lazy') nx.loading = 'eager';
  }
  function restartCover() {
    clearInterval(coverTimer);
    if (RM.matches || coverList.length < 2) return;
    coverTimer = setInterval(() => { if (!document.hidden && coverVisible && !dtOpen) setCover(coverAt + 1); }, 6000);
  }

  /* знак на обложке — точно по ширине */
  function fitMast() {
    const w = $('mastW');
    w.style.fontSize = '';
    const avail = $('cover').clientWidth - (WIDE.matches ? 96 : 28);
    const fs = parseFloat(getComputedStyle(w).fontSize);
    const need = w.scrollWidth;
    if (need > 0) w.style.fontSize = Math.min(fs * avail / need, 300).toFixed(2) + 'px';
    $('cover').style.setProperty('--mf', w.style.fontSize);
  }

  /* небо: тёплое боке и редкий снег. Канвас рисуется, только пока обложка на экране */
  let coverVisible = true;
  function sky() {
    const cv = $('sky');
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    let W = 0, H = 0, dpr = 1, raf = 0, last = 0;
    const sprite = (rgb) => {
      const s = document.createElement('canvas');
      s.width = s.height = 128;
      const g = s.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(' + rgb + ',1)');
      gr.addColorStop(0.55, 'rgba(' + rgb + ',.55)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      return s;
    };
    const warm = sprite('242,196,126'), cool = sprite('170,196,255'), rose = sprite('246,190,200');
    let bok = [], snow = [];
    const seed = () => {
      const n = W > 900 ? 22 : 9;
      bok = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 14 + Math.random() * (W > 900 ? 70 : 44), a: 0.05 + Math.random() * 0.16, v: 0.04 + Math.random() * 0.12, p: Math.random() * 6.28, s: Math.random() < 0.62 ? warm : Math.random() < 0.5 ? cool : rose }));
      snow = Array.from({ length: W > 900 ? 90 : 44 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.5 + Math.random() * 1.7, v: 0.18 + Math.random() * 0.55, p: Math.random() * 6.28, a: 0.35 + Math.random() * 0.5 }));
    };
    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };
    const draw = (t) => {
      const dt = last ? Math.min(70, t - last) / 16.7 : 1;
      last = t;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (const b of bok) {
        b.y -= b.v * dt; b.p += 0.004 * dt;
        if (b.y < -b.r * 2) { b.y = H + b.r; b.x = Math.random() * W; }
        ctx.globalAlpha = b.a * (0.75 + 0.25 * Math.sin(b.p * 3));
        const x = b.x + Math.sin(b.p) * 18;
        ctx.drawImage(b.s, x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff';
      for (const s of snow) {
        s.y += s.v * dt; s.p += 0.012 * dt;
        if (s.y > H + 4) { s.y = -4; s.x = Math.random() * W; }
        ctx.globalAlpha = s.a;
        ctx.beginPath(); ctx.arc(s.x + Math.sin(s.p) * 10, s.y, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    /* бережём батарею: 30 кадров в секунду, пауза через 20 с без действий, на слабых устройствах — один неподвижный кадр */
    const conn = navigator.connection || {};
    const still = RM.matches || conn.saveData === true || (navigator.hardwareConcurrency || 8) <= 4;
    let lastAct = performance.now();
    const loop = (t) => {
      raf = 0;
      if (!last || t - last >= 32) draw(t);
      if (coverVisible && !document.hidden && !dtOpen && t - lastAct < 20000) raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && !still) { last = 0; raf = requestAnimationFrame(loop); } };
    const wake = () => { lastAct = performance.now(); kick(); };
    ['scroll', 'touchstart', 'pointermove', 'keydown'].forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
    size();
    draw(0);
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); draw(0); kick(); }, 150); });
    if ('IntersectionObserver' in window) new IntersectionObserver((en) => { coverVisible = en[0].isIntersecting; if (coverVisible) kick(); }).observe($('cover'));
    document.addEventListener('visibilitychange', wake);
    sky.kick = wake;
    kick();
  }

  /* ——— прокрутка: шапка, параллакс фото глав и обложки, появление заголовков ——— */
  const PAR = new Set();
  function bindScroll() {
    const top = $('top');
    const cover = $('cover');
    const stage = $('coverStage');
    const mast = $('mast');
    let raf = 0;
    const upd = () => {
      raf = 0;
      const y = window.scrollY;
      const ch = cover.offsetHeight;
      top.classList.toggle('solid', y > ch * 0.6);
      const ba = $('barAnchor').getBoundingClientRect().top;
      top.classList.toggle('away', ba < topH() && $('catalog').getBoundingClientRect().bottom > 200);
      if (!RM.matches && y < ch) {
        stage.style.transform = 'translate3d(0,' + (y * 0.28).toFixed(1) + 'px,0)';
        mast.style.transform = 'translate3d(0,' + (y * 0.45).toFixed(1) + 'px,0)';
        mast.style.opacity = String(Math.max(0, 1 - y / (ch * 0.75)).toFixed(3));
      }
      if (RM.matches) return;
      const vh = window.innerHeight;
      PAR.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const p = (r.top + r.height / 2 - vh / 2) / vh;   /* -1…1 */
        const img = el.firstElementChild;
        if (img) img.style.transform = 'translate3d(0,' + (p * -14).toFixed(2) + '%,0) scale(1.18)';
      });
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    upd();
    if (!('IntersectionObserver' in window)) { document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('in')); return; }
    const io = new IntersectionObserver((en) => en.forEach((e) => {
      if (e.target.hasAttribute('data-parallax')) { if (e.isIntersecting) PAR.add(e.target); else PAR.delete(e.target); return; }
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -12% 0px' });
    document.querySelectorAll('[data-reveal],[data-parallax]').forEach((el) => io.observe(el));
  }

  /* стрелки у лент на компьютере */
  function bindRails() {
    document.querySelectorAll('[data-rail]').forEach((r) => {
      if (r.dataset.wired) return;
      r.dataset.wired = '1';
      const wrap = document.createElement('div');
      wrap.className = 'rail-wrap';
      r.parentNode.insertBefore(wrap, r);
      wrap.appendChild(r);
      wrap.insertAdjacentHTML('beforeend', '<button class="rail-arr prev" type="button" aria-label="Прокрутить назад"><svg aria-hidden="true"><use href="#i-left"/></svg></button><button class="rail-arr next" type="button" aria-label="Прокрутить вперёд"><svg aria-hidden="true"><use href="#i-right"/></svg></button>');
      const sync = () => {
        wrap.classList.toggle('at-start', r.scrollLeft < 8);
        wrap.classList.toggle('at-end', r.scrollLeft + r.clientWidth > r.scrollWidth - 8);
      };
      r.addEventListener('scroll', sync, { passive: true });
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('.rail-arr');
        if (!b) return;
        r.scrollBy({ left: (b.classList.contains('prev') ? -1 : 1) * r.clientWidth * 0.85, behavior: smooth() });
      });
      new ResizeObserver(sync).observe(r);
      sync();
    });
  }

  /* ——— каталог: фильтрация ——— */
  function apply() {
    const { inc, exc } = parseQuery(st.q);
    visible = ITEMS.filter((it) => {
      if (st.set && !st.set.fn(it)) return false;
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
    $('grid').replaceChildren(...visible.map((it) => it.el));
    const n = visible.length;
    /* счётчик — только результата поиска/фильтра, размер каталога не показываем */
    const narrowed = !!(st.q.trim() || st.group || st.set || st.sec || Object.values(st.f).some(Boolean));
    $('count').innerHTML = narrowed && n ? 'Найдено: <b>' + n + '</b>' : '';
    $('empty').hidden = n > 0;
    const favEmpty = st.f.fav && !n && !fav.size;
    $('emptyT').textContent = favEmpty ? 'В избранном пока пусто' : 'Ничего не найдено';
    $('emptyS').textContent = favEmpty ? 'Нажмите на звёздочку у аромата — он появится здесь.' : 'Проверьте написание или уберите часть фильтров.';
    $('reset').hidden = !narrowed;
    $('catTitle').textContent = st.q.trim() ? 'Результаты поиска' : st.set ? st.set.label : st.sec ? SEC[st.sec] : (st.f.fav && !st.f.new ? 'Избранное' : 'Весь каталог');
    $('qClr').hidden = !st.q;
    $('qClr').parentNode.classList.toggle('has-q', !!st.q);
    const sc = $('setChip');
    sc.hidden = !st.set;
    if (st.set) sc.innerHTML = esc(st.set.label) + '<svg aria-hidden="true"><use href="#i-close"/></svg>';
    sc.setAttribute('aria-label', st.set ? 'Убрать фильтр: ' + st.set.label : '');
    syncNoteChips();
  }

  function resetAll() {
    st.q = ''; $('q').value = '';
    st.sec = ''; st.group = ''; st.set = null;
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
    box.innerHTML = names.map((g) => '<button class="chip" type="button" data-g="' + esc(g) + '" aria-pressed="' + (g === st.group) + '">' + esc(groupName(g)) + '</button>').join('');
    syncControls();
  }

  let NOTE_TOP = [];
  function buildNotes() {
    const cnt = {};
    ITEMS.forEach((it) => it.comp.split(',').forEach((n) => { n = n.trim().toLowerCase(); if (n && n.length < 18) cnt[n] = (cnt[n] || 0) + 1; }));
    NOTE_TOP = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 12);
    $('noteChips').innerHTML = NOTE_TOP.map((n) => '<button class="nchip" type="button" data-note="' + esc(n) + '" aria-pressed="false">' + esc(n) + '</button>').join('');
  }
  function syncNoteChips() {
    const toks = String(st.q).toLowerCase().replace(/ё/g, 'е').split(/\s+/);
    document.querySelectorAll('#noteChips .nchip').forEach((b) => {
      const n = b.dataset.note.toLowerCase().replace(/ё/g, 'е');
      b.setAttribute('aria-pressed', String(toks.indexOf(n) !== -1));
    });
  }

  const topH = () => $('top').offsetHeight;
  function scrollToEl(el, extra) {
    const y = el.getBoundingClientRect().top + window.scrollY - topH() - (extra || 0);
    window.scrollTo({ top: Math.max(0, y), behavior: smooth() });
  }
  function scrollToResults() {
    const t = $('catTitle').getBoundingClientRect().top;
    const want = topH() + 12;
    if (t < want - 10 || $('grid').getBoundingClientRect().top > window.innerHeight * 0.85) scrollToEl($('catTitle'), 12);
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
      if (b.id === 'setChip') { st.set = null; apply(); return; }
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

    /* плитки везде: главы, подбор, каталог, похожие в карточке */
    document.addEventListener('click', (e) => {
      const tile = e.target.closest('.tile');
      if (tile) {
        const it = BY_ID.get(tile.dataset.id);
        if (!it) return;
        e.preventDefault();
        const star = e.target.closest('.star');
        if (star) { toggleFav(it); return; }
        if (sheet.contains(tile)) { swapCard(it); return; }
        openCard(it, srcFromCard(tile));
        return;
      }
      const set = e.target.closest('[data-set]');
      if (set && SETS[set.dataset.set]) {
        resetAll();
        st.set = SETS[set.dataset.set];
        apply();
        scrollToEl($('catTitle'), 12);
        return;
      }
      const go = e.target.closest('[data-go],[data-home]');
      if (!go) return;
      e.preventDefault();
      if (go.hasAttribute('data-home')) { window.scrollTo({ top: 0, behavior: smooth() }); return; }
      const g = go.dataset.go;
      if (g === 'fav') { st.f.fav = !st.f.fav; syncControls(); apply(); scrollToEl($('catTitle'), 12); }
      else if (g === 'search') { scrollToEl($('barAnchor'), -2); setTimeout(() => $('q').focus({ preventScroll: true }), RM.matches ? 0 : 650); }
      else if (g === 'pick') scrollToEl($('pick'), 0);
      else if (g === 'catalog') scrollToEl($('catalog'), 0);
    });
  }

  function toggleFav(it) {
    if (fav.has(it.id)) fav.delete(it.id); else fav.add(it.id);
    saveFav();
    const on = fav.has(it.id);
    document.querySelectorAll('.tile[data-id="' + CSS.escape(it.id) + '"] .star').forEach((s) => { s.setAttribute('aria-pressed', String(on)); pop(s); });
    if (dtOpen && dtOpen.it === it) { const s = sheet.querySelector('.dt-star'); if (s) { s.setAttribute('aria-pressed', String(on)); pop(s); } }
    updateFavCount();
    if (st.f.fav && !on) apply();
  }
  const pop = (b) => { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
  function updateFavCount() {
    const n = ITEMS.filter((it) => fav.has(it.id)).length;
    document.querySelectorAll('.fav-count').forEach((c) => { c.hidden = !n; c.textContent = String(n); });
  }

  /* ——— карточка аромата: история, которую листают ——— */
  const dt = $('dt');
  const sheet = $('dtSheet');
  const backdrop = $('dtBackdrop');
  let dtOpen = null;   // { it, src, pushed }
  let busy = false;
  let lastFocus = null;
  let closeQueued = false;   /* Esc/× во время анимации — закрываем, как только она закончится */
  const settle = () => { busy = false; if (closeQueued && dtOpen) { closeQueued = false; requestClose(); } else closeQueued = false; };

  function similar(it) {
    const mine = new Set(it.noteList);
    return ITEMS.filter((x) => x !== it).map((x) => {
      let s = 0;
      x.noteList.forEach((n) => { if (mine.has(n)) s += 2; });
      if (x.cat === it.cat) s += 3;
      if (x.type === it.type) s += 1;
      x.fam.forEach((f) => { if (it.fam.indexOf(f) !== -1) s += 1; });
      return [x, s];
    }).filter((p) => p[1] > 3).sort((a, b) => b[1] - a[1] || a[0].order - b[0].order).slice(0, 10).map((p) => p[0]);
  }

  /* для каждого яруса — своя фотография ноты */
  function tierPhotos(it) {
    const used = new Set();
    const out = {};
    it.pyr.forEach((p) => {
      const i = it.noteTierKey.findIndex((t, j) => t === p[0] && it.ph[j] && !used.has(j));
      if (i !== -1) { used.add(i); out[p[0]] = i; }
    });
    /* фото без своего яруса не подставляем: подпись всегда должна совпадать с ярусом */
    return out;
  }

  function nameSize(nm) {
    const L = nm.length;
    return L > 40 ? 's4' : L > 30 ? 's3' : L > 20 ? 's2' : 's1';
  }

  function detailHTML(it, sim) {
    const tp = tierPhotos(it);
    const list = visible.indexOf(it) === -1 ? ITEMS : visible;
    const at = list.indexOf(it);
    const prev = list[(at - 1 + list.length) % list.length];
    const next = list[(at + 1) % list.length];
    const fact = (l, v) => v ? '<div><dt>' + l + '</dt><dd>' + esc(cap(v)) + '</dd></div>' : '';
    const tiers = it.pyr.map((p) => {
      const i = tp[p[0]];
      const src = i != null ? it.ph[i] : '';
      return '<section class="tier' + (src ? '' : ' noph') + '">' +
        (src ? '<figure class="tier-ph" data-tpar><img alt="' + esc(it.notes[i] || '') + '" loading="lazy" decoding="async" src="' + esc(src) + '">' +
          (it.notes[i] ? '<figcaption>' + esc(cap(it.notes[i])) + '</figcaption>' : '') + '</figure>' : '') +
        '<div class="tier-tx"><p class="tier-s">' + TIER_SUB[p[0]] + '</p><h3 class="tier-h">' + (TIER[p[0]] || 'Ноты') + '</h3>' +
        '<p class="tier-n">' + esc(cap(p[1])) + '</p></div></section>';
    }).join('');
    return '' +
      '<div class="dt-bar" aria-hidden="true">' + (it.bt ? '<img alt="" src="' + esc(it.bt) + '">' : '') + '<span>' + esc(it.no) + '</span><b>' + esc(it.nm) + '</b></div>' +
      '<div class="dt-ctrl">' +
        '<button class="dt-btn dt-star" type="button" aria-pressed="' + fav.has(it.id) + '" aria-label="В избранное: ' + esc(it.nm) + '"><svg><use href="#i-star"/></svg></button>' +
        '<button class="dt-btn dt-close" type="button" aria-label="Закрыть"><svg><use href="#i-close"/></svg></button>' +
      '</div>' +
      '<div class="dt-grid">' +
      '<div class="dt-visual studio">' +
        '<div class="dt-tri">' + [0, 1, 2].map((i) => '<figure class="dt-ph"><div class="dt-pi">' + (it.ph[i] ? '<img alt="" src="' + esc(it.ph[i]) + '" decoding="async">' : '') + '</div></figure>').join('') + '</div>' +
        '<h2 class="dt-title ' + nameSize(it.nm) + '" id="dtName">' + esc(it.nm) + '</h2>' +
        '<div class="dt-no" aria-label="Номер ' + esc(it.no) + '">' + esc(it.no) + '</div>' +
        '<div class="dt-shadow"></div>' +
        '<div class="dt-btl"><div class="dt-bp">' + (it.bt ? '<img alt="Флакон ' + esc(it.nm) + '" src="' + esc(it.bt) + '" decoding="async">' : '') + '</div></div>' +
        '<div class="dt-hint" aria-hidden="true"><svg><use href="#i-down"/></svg></div>' +
      '</div>' +
      '<div class="dt-story">' +
        '<div class="dt-intro">' +
          '<p class="dt-kick">' + (it.isNew ? '<span class="dt-new">Новинка</span>' : '') + '<span>' + esc(SEC[it.cat] || it.cat) + '</span>' + (it.type ? '<span>' + esc(typeName(it.type)) + '</span>' : '') + '</p>' +
          (it.pr ? '<p class="dt-pr">Как читается: <b>' + esc(it.pr) + '</b></p>' : '') +
          '<dl class="dt-facts">' + fact('Направление', it.dir) + fact('Производитель', it.brand) + fact('Пол', it.sex) + '</dl>' +
        '</div>' +
        (tiers ? '<div class="dt-pyr"><h3 class="dt-h">Пирамида аромата</h3>' + tiers + '</div>' : '') +
        (it.sound ? '<section class="dt-sound"><h3 class="dt-h">Как звучит</h3><p class="q">' + sentences(it.sound).map((s) => '<span>' + esc(s) + ' </span>').join('') + '</p></section>' : '') +
        (it.season || it.occ || it.style ? '<section class="dt-fit c-' + it.col + '"><h3 class="dt-h">Когда и кому подойдёт</h3>' +
          (it.bt ? '<img class="fit-btl" alt="" src="' + esc(it.bt) + '" loading="lazy" decoding="async">' : '') +
          '<dl>' + fact('Сезон', it.season) + fact('Повод', it.occ) + fact('Кому', it.style.split(';')[0].trim()) + '</dl></section>' : '') +
        (it.about ? '<section class="dt-about"><h3 class="dt-h">Об аромате</h3><p>' + esc(it.about) + '</p></section>' : '') +
        (sim.length ? '<section class="dt-sim"><h3 class="dt-h">Похожие по нотам</h3><div class="rail rail-sim" data-rail></div></section>' : '') +
        (list.length > 1 ? '<nav class="dt-nav" aria-label="Другие ароматы">' +
          '<button type="button" data-nav="' + esc(prev.id) + '"><small><svg aria-hidden="true"><use href="#i-left"/></svg>Предыдущий</small><span>' + esc(prev.nm) + '</span></button>' +
          '<button type="button" data-nav="' + esc(next.id) + '"><small>Следующий<svg aria-hidden="true"><use href="#i-right"/></svg></small><span>' + esc(next.nm) + '</span></button></nav>' : '') +
      '</div></div>';
  }

  /* «Похожие» считаем один раз и рисуем, когда карточка уже открылась — чтобы не тормозить анимацию */
  function fillDetail(it) {
    const sim = similar(it);
    sheet.innerHTML = detailHTML(it, sim);
    sheet.className = 'dt-sheet c-' + it.col;
    const r = sheet.querySelector('.rail-sim');
    if (!r) return;
    const fill = () => { if (r.isConnected && !r.children.length) { fillRail(r, sim); wireImgs(r); } };
    setTimeout(() => { if (window.requestIdleCallback) requestIdleCallback(fill, { timeout: 800 }); else fill(); }, RM.matches ? 0 : 1100);
  }

  function srcFromCard(card) {
    return card ? { rectEl: card.querySelector('.art'), btlEl: card.querySelector('.btl'), hideEl: card.querySelector('.btl img'), card } : null;
  }
  function liveSrc(o) {
    if (!o) return null;
    if (o.src && o.src.rectEl && o.src.rectEl.isConnected && inView(o.src.rectEl.getBoundingClientRect())) return o.src;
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

  /* окно морфа: прямоугольник плитки, в который на старте помещается верх «студии» карточки */
  function morphGeom(r, vis) {
    const sr = sheet.getBoundingClientRect();
    const v = vis.getBoundingClientRect();
    const lx = v.left - sr.left + Math.max(0, (v.width - r.width) / 2);
    const ly = v.top - sr.top;
    const tx = r.left - sr.left - lx, ty = r.top - sr.top - ly;
    const clip = 'inset(' + ly.toFixed(1) + 'px ' + (sr.width - lx - r.width).toFixed(1) + 'px ' + (sr.height - ly - r.height).toFixed(1) + 'px ' + lx.toFixed(1) + 'px round 18px)';
    return { clip, tx, ty, t: 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px)' };
  }
  const shiftTf = (tf, g) => tf.replace(/^translate\(([-\d.]+)px,([-\d.]+)px\)/, (m, x, y) => 'translate(' + (x - g.tx).toFixed(1) + 'px,' + (y - g.ty).toFixed(1) + 'px)');

  function introAnim(D, delay, morph) {
    sheet.querySelectorAll('.dt-ph').forEach((f, i) => {
      if (!morph) f.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1050, delay: delay + i * 110, easing: EASE_IO, fill: 'backwards' });
      const img = f.querySelector('img');
      if (img) img.animate([{ transform: 'scale(1.35) translateY(6%)' }, { transform: 'none' }], { duration: 1700, delay: delay + i * 110, easing: EASE, fill: 'backwards' });
    });
    const t = sheet.querySelector('.dt-title');
    if (t) t.animate([{ opacity: 0, transform: 'translateY(40px)', clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, transform: 'none', clipPath: 'inset(0 0 -20% 0)' }], { duration: 1100, delay: delay + 380, easing: EASE, fill: 'backwards' });
    sheet.querySelector('.dt-no').animate([{ opacity: 0, transform: 'translateX(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 1300, delay: delay + 520, easing: EASE, fill: 'backwards' });
    sheet.querySelector('.dt-shadow').animate([{ opacity: 0, transform: 'scaleX(.5)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: D * 0.6, easing: EASE, fill: 'backwards' });
    sheet.querySelector('.dt-ctrl').animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: delay + 600, easing: EASE, fill: 'backwards' });
  }

  function openCard(it, src, opts) {
    opts = opts || {};
    if (busy) return;
    if (dtOpen) { swapCard(it); return; }
    busy = true;
    lastFocus = document.activeElement;
    fillDetail(it);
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
    const done = () => { if (src && src.hideEl) src.hideEl.style.visibility = ''; settle(); };
    const vis = sheet.querySelector('.dt-visual');
    const r = src && src.rectEl ? src.rectEl.getBoundingClientRect() : null;
    if (RM.matches || !r || !inView(r) || !sheet.animate) {
      backdrop.style.opacity = '1';
      const a = sheet.animate ? sheet.animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: RM.matches ? 1 : 700, easing: EASE }) : null;
      if (!RM.matches && sheet.animate) introAnim(700, 120);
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
    introAnim(D, 140, true);
    setTimeout(() => dt.classList.add('shown'), WIDE.matches ? 380 : 520);
    main.onfinish = done;
    sheet.focus({ preventScroll: true });
  }

  function swapCard(it) {
    if (busy || !dtOpen) return;
    busy = true;
    const out = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RM.matches ? 1 : 320, easing: 'ease', fill: 'forwards' });
    out.onfinish = () => {
      dt.classList.remove('shown');
      fillDetail(it);
      sheet.scrollTop = 0;
      out.cancel();
      dtOpen.it = it;
      dtOpen.src = it.el && it.el.isConnected ? srcFromCard(it.el) : null;
      try { history.replaceState({ etib: it.id }, '', '#' + encodeURIComponent(it.id)); } catch (e) { /* ничего */ }
      bindDetail();
      sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: RM.matches ? 1 : 500, easing: 'ease' });
      if (!RM.matches) {
        introAnim(600, 0);
        const b = sheet.querySelector('.dt-btl');
        if (b) b.animate([{ opacity: 0, transform: 'translateY(60px)' }, { opacity: 1, transform: 'none' }], { duration: 1100, delay: 200, easing: EASE, fill: 'backwards' });
      }
      requestAnimationFrame(() => dt.classList.add('shown'));
      sheet.focus({ preventScroll: true });
      settle();
    };
  }

  function requestClose() {
    if (!dtOpen) return;
    if (busy) { closeQueued = true; return; }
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
      if (sky.kick) sky.kick();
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
    sheet.querySelectorAll('.dt-story,.dt-tri,.dt-no,.dt-title,.dt-ctrl,.dt-bar,.dt-shadow,.dt-hint').forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease', fill: 'forwards' }));
    const tf = flipFrom(src.btlEl, btl);
    if (tf) btl.animate([{ transform: 'none', transformOrigin: '50% 100%' }, { transform: shiftTf(tf, g), transformOrigin: '50% 100%' }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    if (src.hideEl) src.hideEl.style.visibility = 'hidden';
    const a = sheet.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'none' }, { clipPath: g.clip, transform: g.t }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    a.onfinish = finish;
  }

  let litIO = null;
  function bindDetail() {
    sheet.querySelector('.dt-close').addEventListener('click', requestClose);
    const star = sheet.querySelector('.dt-star');
    star.addEventListener('click', () => { if (dtOpen) toggleFav(dtOpen.it); });
    sheet.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => { const it = BY_ID.get(b.dataset.nav); if (it) swapCard(it); }));
    sheet.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true }));
    wireImgs(sheet);
    bindRails();
    /* «Как звучит»: фразы загораются по мере чтения */
    if (litIO) litIO.disconnect();
    const spans = sheet.querySelectorAll('.q span');
    if (RM.matches || !('IntersectionObserver' in window)) spans.forEach((s) => s.classList.add('lit'));
    else {
      litIO = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lit'); litIO.unobserve(e.target); } }), { root: sheet, rootMargin: '0px 0px -28% 0px', threshold: 1 });
      spans.forEach((s) => litIO.observe(s));
    }
    /* параллакс студии на компьютере — от курсора */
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

  /* прокрутка карточки: мини-шапка, параллакс студии и фото ярусов */
  let sRaf = 0;
  sheet.addEventListener('scroll', () => {
    if (sRaf) return;
    sRaf = requestAnimationFrame(() => {
      sRaf = 0;
      const y = sheet.scrollTop;
      const vis = sheet.querySelector('.dt-visual');
      if (!vis) return;
      sheet.classList.toggle('past', WIDE.matches ? y > 60 : y > vis.offsetHeight - 70);
      if (RM.matches) return;
      if (!WIDE.matches && y < vis.offsetHeight) {
        vis.querySelectorAll('.dt-pi').forEach((p) => { p.style.transform = 'translate3d(0,' + (y * 0.32).toFixed(1) + 'px,0)'; });
        const bp = vis.querySelector('.dt-bp');
        if (bp) bp.style.transform = 'translate3d(0,' + (y * 0.12).toFixed(1) + 'px,0) scale(' + (1 - Math.min(y, 600) * 0.00025).toFixed(4) + ')';
        const no = vis.querySelector('.dt-no');
        if (no) no.style.transform = 'translate3d(' + (-y * 0.12).toFixed(1) + 'px,0,0)';
      }
      const vh = sheet.clientHeight;
      sheet.querySelectorAll('[data-tpar]').forEach((f) => {
        const r = f.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const p = (r.top + r.height / 2 - vh / 2) / vh;
        const img = f.firstElementChild;
        if (img) img.style.transform = 'translate3d(0,' + (p * -12).toFixed(2) + '%,0) scale(1.16)';
      });
    });
  }, { passive: true });

  /* свайп вниз — закрыть (телефон) */
  let ty0 = null, tdy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (!dtOpen || busy || sheet.scrollTop > 0 || e.touches.length > 1 || e.target.closest('.rail')) { ty0 = null; return; }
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
      const f = [...sheet.querySelectorAll('button,a[href],input')].filter((b) => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
      if (!f.length) { e.preventDefault(); sheet.focus(); return; }
      const first = f[0], last = f[f.length - 1];
      const a = document.activeElement;
      if (!sheet.contains(a) || a === sheet) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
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
    if (started) return Promise.resolve();
    started = true;
    ITEMS.forEach((it) => { it.el = tileEl(it); });
    const first = buildCover();
    const news = ITEMS.filter((it) => it.isNew);
    if (news.length) { $('chNew').hidden = false; $('railNew').replaceChildren(...news.map(spreadEl)); }
    buildChapters();
    buildNotes();
    renderGroups();
    bindControls();
    bindPick();
    bindRails();
    apply();
    updateFavCount();
    fitMast();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitMast);
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fitMast, 100); });
    return preload(first, 1800);
  }

  function finishLoading() {
    const L = $('loader');
    document.body.classList.remove('is-loading');
    document.body.classList.add('ready');
    L.classList.add('done');
    setTimeout(() => { L.hidden = true; }, 1000);
    sky();
    bindScroll();
    restartCover();
    const id = idFromHash();
    if (id) {
      /* ссылка на аромат: «Назад» закрывает карточку и остаётся на сайте */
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
    msg.textContent = 'Загружаем каталог…';
    const t0 = Date.now();
    loadFeed()
      .then(start)
      .then(() => new Promise((r) => setTimeout(r, Math.max(0, (RM.matches ? 0 : 700) - (Date.now() - t0)))))
      .then(finishLoading)
      .catch((err) => {
        if (window.console) console.warn('[ETIB] каталог не загрузился:', err);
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
