/* ETIB PARFUM — клиентский каталог, концепция «Dopamine».
   Данные и фото берутся вживую с сайта для сотрудников (etibparfum-catalog): <base>cards.js задаёт window.CARDS.
   Для проверки можно указать другой источник: ?base=http://localhost:8801/ */
(function () {
  'use strict';

  const DEFAULT_BASE = 'https://kookiehus.github.io/etibparfum-catalog/';
  /* подпись поля с маркой аромата — владелец может поменять здесь */
  const BRAND_LABEL = 'По мотивам';
  const FAV_KEY = 'etib-client-fav-v1';
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const EASE_IO = 'cubic-bezier(.76,0,.24,1)';
  const SPRING = 'cubic-bezier(.34,1.56,.64,1)';
  const STAGE = '#7a7a7c';
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const WIDE = window.matchMedia('(min-width: 1080px)');

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = (s) => { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : s; };
  const SEC = { 'ЖЕНСКИЕ': 'Женские', 'МУЖСКИЕ': 'Мужские', 'УНИСЕКС': 'Унисекс', 'ПРЕМИУМ': 'Премиум' };
  const SEC_SLUG = { 'ЖЕНСКИЕ': 'w', 'МУЖСКИЕ': 'm', 'УНИСЕКС': 'u', 'ПРЕМИУМ': 'p' };
  const TIER = { top: 'Верхние ноты', heart: 'Ноты сердца', base: 'Базовые ноты', all: 'Все ноты' };
  const typeName = (t) => String(t || '').replace(/\s*\/\s*/g, ' и ').replace(/ и С/, ' и с');
  const groupName = (g) => String(g || '').replace(/\s*\/\s*/g, ', ').replace(/Легк/g, 'Лёгк').replace(/легк/g, 'лёгк').replace(/Зелен/g, 'Зелён').replace(/зелен/g, 'зелён');
  const commas = (s) => String(s || '').replace(/\s*·\s*/g, ', ');
  const smooth = () => (RM.matches ? 'auto' : 'smooth');

  /* ——— бережные формулировки: из текстов каталога убираем то, что магазин не обещает ——— */
  const FORBID = /(^|[^а-яё])(подар(?!ок)|дарим|бесплатн|акци[яию]|скидк|лучш|час(а|ов|ами)?(?![а-яё])|оригинал|стойк|гарант|наличи|держится|часами|на часы|выдающ|афродиз|лечеб|здоровь|идеал|незабыва|не исчезн|к обеду|интимн|обаяни|произвести впечатлени|в центре внимани)|\d+\s*[–-]\s*\d+\s*(минут|час)|\d+\s*(минут|час)/i;
  function cleanText(t) {
    let s = String(t || '');
    s = s.replace(/дарит/g, 'даёт').replace(/Дарит/g, 'Даёт');
    s = s.replace(/(^|[.!?]\s+)(через|спустя)\s+[\d\s–-]+(минут[а-яё]*|час[а-яё]*)\s*,?\s*([а-яё])/gi, (m, a, b, c, d) => a + d.toUpperCase());
    return sentences(s).filter((x) => !FORBID.test(x)).join(' ').trim();
  }
  function cleanPhrase(t) { return FORBID.test(t) ? '' : String(t || ''); }

  /* ——— источник данных ——— */
  function getBase() {
    try {
      const p = new URLSearchParams(location.search).get('base');
      if (p) {
        const u = new URL(p, location.href);
        /* чужой источник данных из ссылки не принимаем (иначе по ссылке можно подгрузить чужой скрипт); локальный — только при открытии с localhost */
        const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
        if (u.origin === new URL(DEFAULT_BASE).origin || local) return u.origin + u.pathname.replace(/\/?$/, '/');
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

  /* как клиенты пишут бренд по-русски (в том числе слитно и с ошибками) → как он записан в каталоге */
  const BRAND_ALIAS = [
    [/^(малон|малун|малоун|мэлон|мэлоун|мелон|мелоун|джомалон|джомалун|джумалон|джумалун|жомалон|жомалун|джомэлоун|джомелон|jomalon|jomalun)$/, 'malone'],
    [/^(джо|жо|джу|жу)$/, 'jo'],
  ];
  const brandAlias = (t) => { const m = BRAND_ALIAS.find((a) => a[0].test(t)); return m ? m[1] : t; };


  /* поиск «по буквам»: русский запрос превращаем в шаблон латиницы со всеми вариантами написания
     («дж» → dj/j, «ш» → sh/ch/s …) и ищем в названии аромата в любом месте, в том числе слитно: «джомалон» → Jo Malone */
  const TR = { а: 'a|o|e|u', б: 'b', в: 'v|w', г: 'g|h', д: 'd', е: 'e|ye|ie|i|a', ё: 'yo|e|io', ж: 'j|zh|g(?=[eiy])', з: 'z|s', и: 'i|y|ee|e|ie', й: 'y|j|i', к: 'k|c|ck|q|ch', л: 'l', м: 'm', н: 'n', о: 'o|a|u|au|eau|ou', п: 'p', р: 'r', с: 's|c|ss|z', т: 't|th', у: 'u|oo|ou|w', ф: 'f|ph', х: 'h|kh|x|ch', ц: 'c|ts|tz|z', ч: 'ch|c|tch', ш: 'sh|ch|s', щ: 'sch|sh|shch', ъ: '', ы: 'y|i|e', ь: '', э: 'e|a|ae', ю: 'yu|u|iu|ju|ew', я: 'ya|ia|ja|a|ea' };
  const TR2 = { 'дж': 'dj|j', 'кс': 'x|ks|cs', 'тч': 'tch|ch' };
  const trCache = {};
  function trRegex(t) {
    if (t in trCache) return trCache[t];
    let out = '';
    for (let i = 0; i < t.length; i++) {
      const two = t.slice(i, i + 2);
      let alt;
      if (TR2[two]) { alt = TR2[two]; i++; } else if (t[i] in TR) alt = TR[t[i]]; else if (/[a-z0-9]/.test(t[i])) alt = t[i]; else alt = '';
      if (!alt) continue;
      out += (out ? "[\\s'’.-]?" : '') + (/^[bdlmnprtzfv]$/.test(alt) ? alt + '{1,2}' : '(?:' + alt + ')');
    }
    return (trCache[t] = out ? new RegExp(out) : null);
  }
  const hasCyr = (t) => /[а-я]/.test(t);

  function parseQuery(q) {
    const inc = [], exc = [];
    String(q || '').toLowerCase().replace(/ё/g, 'е').split(/\s+/).forEach((raw) => {
      if (!raw) return;
      const neg = raw[0] === '-' && raw.length > 1;
      const t = norm(neg ? raw.slice(1) : raw);
      if (!t) return;
      t.split(' ').forEach((x) => (neg ? exc : inc).push(brandAlias(x)));
    });
    return { inc, exc };
  }
  function tokenHit(it, t) {
    if (/^[a-zа-я]\d{1,3}$/.test(t) && (toLatCode(t) === it.codeN || toKbdCode(t) === it.codeN)) return true;
    if (/^\d{1,3}$/.test(t) && it.codeNum === t) return true;
    /* 1–2 буквы («дж», «ж») ищем только в названии и его русском чтении, а не в нотах */
    if ((t.length <= 2 && hasCyr(t) ? it.nmR : it.hay).indexOf(t) !== -1) return true;
    if (t.length >= 2 && hasCyr(t)) { const r = trRegex(t); if (r && r.test(it.nmL)) return true; }
    return false;
  }

  /* ——— цвет аромата: сочное поле по фото нот (и цвету карточки в каталоге) ——— */
  const HUES = ['cherry', 'tangerine', 'lilac', 'lime', 'cobalt', 'bubble', 'amber'];
  const HUE_RULES = [
    ['cherry', /вишн|черешн|малин|клубник|земляник|пион|^роза|дамасская роза|питахай|франжипан|гранат|ягод|личи|ревен|смородин|ежевик|красн/],
    ['tangerine', /^апельсин$|красный апельсин|сицилийский апельсин|мандарин|грейпфрут|персик|абрикос|мёд|^мед|манго|папай|шафран|корица|кардамон|имбир|гвоздик|перец|юдзу|клементин|цитрус/],
    ['lilac', /лаванд|фиалк|ирис|слив|гелиотроп|лотос|глицин|сирен|черник|голубик|орхиде|шалфей/],
    ['lime', /яблок|бергамот|лайм|лимон|мят|^чай|зелён|зелен|огур|базилик|груш|бамбук|трав|листь|инжир|фисташ|петитгрейн|ананас/],
    ['cobalt', /морск|озон|водн|соль|^лёд|^лед|минерал|аквати|ветивер|кедр|пачул|^кожа|ладан|амброксан|мох|^уд$|можжевел|полын/],
    ['bubble', /сахарн|маршмел|сахар|пудр|мускус|жасмин|магноли|тубероз|апельсиновый цвет|цветок апельсин|флердоранж|нарцисс|ландыш|хлоп|сливк|молок|кокос|гардени|розовый/],
    ['amber', /ванил|карамел|какао|шоколад|кофе|тонка|пралине|бензоин|амбр(?!окс)|^ром$|коньяк|бренди|сандал|орех|миндал|табак|ириск|сухофрукт|финик|ладанник/],
  ];
  const COL_HUE = { pink: ['cherry', 'bubble'], green: ['lime'], brown: ['amber'], yellow: ['tangerine', 'amber'], mauve: ['lilac'] };
  function hueOf(notes, col, extra) {
    const sc = {};
    HUES.forEach((h) => { sc[h] = 0; });
    notes.forEach((n, i) => {
      const k = String(n || '').toLowerCase().trim();
      const r = HUE_RULES.find((x) => x[1].test(k));
      if (r) sc[r[0]] += i === 0 ? 4 : 3;
    });
    (extra || []).forEach((n) => {
      const r = HUE_RULES.find((x) => x[1].test(String(n).toLowerCase().trim()));
      if (r) sc[r[0]] += 1;
    });
    (COL_HUE[col] || []).forEach((h, i) => { sc[h] += i === 0 ? 2 : 1; });
    const order = HUES.slice().sort((a, b) => sc[b] - sc[a]);
    return order;
  }

  /* ——— состояние ——— */
  let ITEMS = [];
  const BY_ID = new Map();
  const st = { q: '', sec: '', f: { new: false, fav: false, fresh: false, sweet: false }, group: '', set: null };
  let visible = [];
  let fav = new Set();
  try { fav = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { fav = new Set(); }
  const saveFav = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...fav])); } catch (e) { /* хранилище недоступно */ } };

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
        season: cleanPhrase(c.season), occ: cleanPhrase(c.occ), style: cleanText(c.style), sound: cleanText(c.sound),
        ph: (c.ph || []).slice(0, 3).map(abs), bt: abs(c.bt), notes: (c.notes || []).slice(0, 3),
        col: c.col || '', isNew: c.new === true, order: j,
      };
      const tops = String((pyr[0] || [])[1] || '').split(',');
      const hs = hueOf(item.notes, item.col, tops);
      item.hue = hs[0];
      item.hue2 = hs.find((h) => h !== item.hue && h !== 'cobalt') || 'lilac';
      item.line = (item.notes.length ? item.notes : String((pyr[0] || [])[1] || item.comp).split(',').map((x) => x.trim()).filter(Boolean).slice(0, 3)).join(', ');
      /* ярус каждой фото-ноты — из пирамиды, а не по порядку фото */
      item.noteTierKey = item.notes.map((n) => {
        const k = norm(n);
        const hit = k && pyr.find((p) => (' ' + norm(p[1]) + ' ').indexOf(' ' + k + ' ') !== -1);
        return hit ? hit[0] : '';
      });
      /* «Об аромате» — только утверждённый владельцем текст (ok:true); черновики клиентам не показываем */
      item.about = c.ok === true ? cleanText(c.mkt || '') : '';
      item.codeN = no.toLowerCase();
      item.codeNum = (no.match(/\d+/) || [''])[0];
      item.noteList = item.comp.split(',').map((n) => n.trim().toLowerCase().replace(/ё/g, 'е')).filter(Boolean);
      item.hay = ' ' + norm([item.nm, item.pr, item.comp, item.notes.join(' '), item.brand, pyr.map((p) => p[1]).join(' ')].join(' ')) + ' ';
      item.nmR = ' ' + norm([item.nm, item.pr].join(' ')) + ' ';
      item.nmL = ' ' + String(item.nm || '').toLowerCase().replace(/ё/g, 'е') + ' ';
      item.fresh = /свеж/i.test(item.type);
      item.sweet = /слад/i.test(item.type);
      return item;
    });
  }

  /* имя аромата для крупного набора: без марки в начале, разбито на две строки */
  function splitName(it) {
    let n = it.nm.trim();
    const b = it.brand.trim();
    const low = n.toLowerCase();
    if (b) {
      const bl = b.toLowerCase();
      const last = bl.split(/\s+/).pop();
      if (low.indexOf(bl + ' ') === 0) n = n.slice(b.length).trim();
      else if (low.indexOf('by ' + bl + ' ') === 0) n = n.slice(b.length + 3).trim();
      else if (last.length > 2 && low.indexOf(last + ' ') === 0) n = n.slice(last.length).trim();
      else if (last.length > 2 && low.indexOf('by ' + last + ' ') === 0) n = n.slice(last.length + 3).trim();
    }
    if (!n) n = it.nm;
    const w = n.split(/\s+/);
    if (w.length === 1) return [n, ''];
    let best = 1, bd = 1e9;
    for (let i = 1; i < w.length; i++) {
      const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length);
      if (d < bd) { bd = d; best = i; }
    }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }

  /* ——— плитки ——— */
  function imgTag(src, alt, cls, eager) {
    return src ? '<img' + (cls ? ' class="' + cls + '"' : '') + ' alt="' + esc(alt) + '"' + (eager ? '' : ' loading="lazy"') + ' decoding="async" src="' + esc(src) + '">' : '';
  }
  function wireImgs(root) {
    root.querySelectorAll('img').forEach((img) => {
      const ok = () => img.classList.add('ok');
      if (img.complete && img.naturalWidth) ok(); else img.addEventListener('load', ok, { once: true });
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
    });
  }
  function linkStar(it) {
    return '<a class="tile-link" href="#' + esc(encodeURIComponent(it.id)) + '" aria-label="' + esc(it.no + ', ' + it.nm) + '"></a>' +
      '<button class="star" type="button" aria-pressed="' + fav.has(it.id) + '" aria-label="В избранное: ' + esc(it.nm) + '"><svg aria-hidden="true"><use href="#i-heart"/></svg></button>';
  }
  function artHTML(it, eager) {
    return '<div class="art stage">' +
        '<div class="btl">' + imgTag(it.bt, 'Флакон ' + it.nm, '', eager) + '</div>' +
        '<span class="stk code h-' + it.hue + '" aria-hidden="true">' + esc(it.no) + '</span>' +
        (it.isNew ? '<span class="stk stk-new" aria-hidden="true">Новинка</span>' : '') +
      '</div>';
  }
  /* плитка каталога: графитовая студия, код-наклейка, название */
  function tileEl(it) {
    const el = document.createElement('article');
    el.className = 'tile';
    el.dataset.id = it.id;
    el.innerHTML = linkStar(it) + artHTML(it) +
      '<div class="meta"><h3 class="name">' + esc(it.nm) + '</h3>' + (it.line ? '<p class="snd">' + esc(it.line) + '</p>' : '') + '</div>';
    wireImgs(el);
    return el;
  }
  /* карточка-сторис для лент: сочное поле вокруг студии */
  function storyEl(it, opts) {
    opts = opts || {};
    const el = document.createElement('article');
    el.className = 'tile tile-c h-' + it.hue + (opts.big ? ' tile-big' : '');
    el.dataset.id = it.id;
    el.innerHTML = linkStar(it) + artHTML(it) +
      '<div class="meta"><h3 class="name">' + esc(it.nm) + '</h3>' +
      (opts.big && it.ph.length ? '<div class="avs" aria-hidden="true">' + it.ph.map((p) => '<span>' + imgTag(p, '') + '</span>').join('') + '</div>' : '') +
      (it.line ? '<p class="snd">' + esc(it.line) + '</p>' : '') + '</div>';
    wireImgs(el);
    return el;
  }

  /* ——— главы ——— */
  const has = (re) => (it) => it.noteList.some((n) => re.test(n));
  const WORLDS = [
    { id: 'vanilla', t: 'Ваниль', w: 'с ванилью', hue: 'amber', fn: has(/ванил/), ph: /ванил/, lead: 'Тёплая, сливочная, уютная: с ней сладкие ароматы звучат мягче.' },
    { id: 'rose', t: 'Роза', w: 'с розой', hue: 'cherry', fn: (it) => it.noteList.some((n) => /роз/.test(n) && !/розов/.test(n)), ph: /^(роза|дамасская роза|майская роза|чёрная роза|черная роза)$/, lead: 'Многоликая цветочная нота: бывает прозрачной и свежей, а бывает бархатной и тёплой.' },
    { id: 'citrus', t: 'Цитрусы', w: 'с цитрусами', hue: 'tangerine', fn: has(/бергамот|лимон|мандарин|апельсин(?!ов)|грейпфрут|лайм|юдзу|цитрус|цитрон|помело|клементин/), ph: /^(лимон|мандарин|апельсин|грейпфрут|красный апельсин|сицилийский апельсин|бергамот)$/, lead: 'Бергамот, лимон, мандарин, грейпфрут: яркое начало и много света.' },
    { id: 'wood', t: 'Древесные', w: 'с древесными нотами', hue: 'cobalt', fn: has(/кедр|сандал|ветивер|гваяк|древес|дерев|кашмеран|папирус|^уд$|\sуд$|^уд\s/), ph: /^(кедр|сандал|древесные ноты|ветивер|виргинский кедр)$/, lead: 'Кедр, сандал, ветивер: сухое тепло, глубина и спокойствие.' },
    { id: 'spice', t: 'Пряности', w: 'с пряностями', hue: 'lilac', fn: has(/кориц|перец|кардамон|гвоздик|мускатн|имбир|шафран|тмин|бадьян|пряны|специ/), ph: /^(корица|кардамон|имбирь|розовый перец|перец|чёрный перец)$/, lead: 'Корица, кардамон, перец, имбирь: тепло, которое чувствуешь с первого вдоха.' },
  ];
  const THEMES = [
    { id: 'winter', t: 'Для зимних вечеров', label: 'Для зимних вечеров', more: 'Все ароматы для зимних вечеров', hue: 'amber',
      lead: 'Мороз за окном, рано темнеет. Эти ароматы мы советуем на зиму и прохладные вечера.',
      fn: (it) => /зим/i.test(it.season), ph: /ванил|корица|какао|кофе|табак|пралине|мёд|амбр/ },
    { id: 'party', t: 'На праздник', label: 'На праздник', more: 'Все ароматы на праздник', hue: 'cherry',
      lead: 'Новогодняя ночь, вечеринка, важный вечер: ароматы, которые мы советуем на праздник.',
      fn: (it) => /праздн/i.test(it.occ), ph: /малина|клубника|роза|пион|личи|ежевика|слива/ },
    { id: 'worlds', t: 'Миры нот', worlds: true, lead: 'Выберите любимую ноту и посмотрите, в каких ароматах она звучит.' },
    { id: 'fresh', t: 'Свежие на каждый день', label: 'Свежие на каждый день', more: 'Все свежие на каждый день', hue: 'lime',
      lead: 'Лёгкие, чистые, ненавязчивые: для работы, прогулок и обычного дня.',
      fn: (it) => it.fresh && /повседнев|офис/i.test(it.occ), ph: /грейпфрут|лимон|бергамот|мята|морские|зелёное яблоко|огурец/ },
  ];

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
  function fillRail(rail, list, opts) {
    rail.replaceChildren(...list.map((it) => storyEl(it, opts)));
  }

  const SETS = {};
  const usedPh = new Set();
  function buildChapters() {
    const box = $('chapters');
    box.innerHTML = '';
    const shown = new Set();
    const take = (list, n) => {
      const fresh = list.filter((it) => !shown.has(it.id));
      const out = fresh.concat(list.filter((it) => shown.has(it.id))).slice(0, n);
      out.forEach((it) => shown.add(it.id));
      return out;
    };
    ITEMS.filter((it) => it.isNew).forEach((it) => shown.add(it.id));
    THEMES.forEach((T, ti) => {
      const sec = document.createElement('section');
      sec.className = 'ch ch-theme';
      sec.id = 'ch-' + T.id;
      sec.setAttribute('aria-labelledby', 'ch-' + T.id + '-t');
      if (T.worlds) { buildWorlds(sec, T, shown); box.appendChild(sec); return; }
      const all = interleave(ITEMS.filter(T.fn));
      if (!all.length) return;
      SETS[T.id] = { id: T.id, label: T.label, fn: T.fn };
      const ph = pickPhoto(all, T.ph, usedPh);
      const list = take(all, 12);
      const deco = list.filter((it) => it.bt).slice(0, 2);
      sec.innerHTML =
        '<div class="wrap"><div class="block h-' + T.hue + (ti % 2 ? ' flip' : '') + '">' +
          '<h2 class="block-t" id="ch-' + T.id + '-t">' + esc(T.t) + '</h2>' +
          '<p class="block-lead">' + esc(T.lead) + '</p>' +
          '<button class="link-btn" type="button" data-set="' + T.id + '">' + esc(T.more) + '</button>' +
          '<div class="block-deco" aria-hidden="true">' + deco.map((it, i) => '<div class="stage d' + i + '">' + imgTag(it.bt, '') + '</div>').join('') +
            (ph ? '<span class="ph-stk">' + imgTag(ph.src, '') + '</span>' : '') + '</div>' +
        '</div></div>' +
        '<div class="rail" data-rail></div>';
      fillRail(sec.querySelector('.rail'), list);
      wireImgs(sec);
      box.appendChild(sec);
    });
  }

  function buildWorlds(sec, T, shown) {
    const worlds = WORLDS.map((w) => {
      const raw = interleave(ITEMS.filter(w.fn));
      const list = raw.filter((it) => !shown.has(it.id)).concat(raw.filter((it) => shown.has(it.id)));
      list.slice(0, 12).forEach((it) => shown.add(it.id));
      SETS[w.id] = { id: w.id, label: 'Ароматы ' + w.w, fn: w.fn };
      return Object.assign({}, w, { list, photo: pickPhoto(list, w.ph, usedPh) });
    }).filter((w) => w.list.length);
    if (!worlds.length) return;
    sec.innerHTML = '<div class="wrap ch-head"><h2 class="giant-h" id="ch-worlds-t">' + esc(T.t) + '</h2><p class="ch-lead">' + esc(T.lead) + '</p></div>' +
      '<div class="doors scroller" role="tablist" aria-label="Ноты">' + worlds.map((w, i) =>
        '<button class="door h-' + w.hue + '" type="button" role="tab" aria-selected="' + (i === 0) + '" data-world="' + w.id + '">' +
          '<span class="door-ph">' + (w.photo ? '<img alt="" loading="lazy" decoding="async" src="' + esc(w.photo.src) + '">' : '') + '</span>' +
          '<span class="door-t">' + esc(w.t) + '</span></button>').join('') + '</div>' +
      '<div class="wrap"><p class="world-lead" id="worldLead" aria-live="polite"></p></div>' +
      '<div class="rail rail-world" data-rail></div><div class="wrap ch-more"><button class="btn btn-line" type="button" id="worldMore"></button></div>';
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
      if (d) { pop(d); show(d.dataset.world, true); d.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: smooth() }); }
    });
    show(worlds[0].id, false);
  }

  function cascade(box) {
    if (RM.matches || !box.animate) return;
    [...box.children].slice(0, 5).forEach((el, i) => {
      el.animate([{ opacity: 0, transform: 'translateX(48px) rotate(3deg)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: i * 60, easing: EASE, fill: 'backwards' });
    });
  }

  /* ——— под настроение ——— */
  function buildMoods() {
    const sweet = ITEMS.filter((it) => it.sweet), fresh = ITEMS.filter((it) => it.fresh);
    const M = [
      { t: 'Сладкие', hue: 'bubble', attr: 'data-mood="sweet"', ph: pickPhoto(sweet, /сахар|маршмел|ваниль|карамел|пралине/, usedPh) },
      { t: 'Свежие', hue: 'lime', attr: 'data-mood="fresh"', ph: pickPhoto(fresh, /яблок|бергамот|лимон|мята|грейпфрут/, usedPh) },
      SETS.winter && { t: 'Зимние вечера', hue: 'amber', attr: 'data-set="winter"', ph: pickPhoto(ITEMS.filter(SETS.winter.fn), /какао|кофе|табак|корица/, usedPh) },
      SETS.party && { t: 'Праздник', hue: 'cherry', attr: 'data-set="party"', ph: pickPhoto(ITEMS.filter(SETS.party.fn), /малин|клубник|личи|пион/, usedPh) },
      { t: 'Новинки', hue: 'cobalt', attr: 'data-mood="new"', ph: pickPhoto(ITEMS.filter((it) => it.isNew), /./, usedPh) },
    ].filter(Boolean);
    $('moods').innerHTML = M.map((m) => '<button class="mood h-' + m.hue + '" type="button" ' + m.attr + '>' +
      (m.ph ? '<span class="mood-ph">' + imgTag(m.ph.src, '') + '</span>' : '') + '<span class="mood-t">' + esc(m.t) + '</span></button>').join('');
    wireImgs($('moods'));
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
  function pickBars(n) {
    return '<div class="bars bars-pick" aria-hidden="true">' + PICK.map((_, i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '</div>';
  }
  function renderPick() {
    const box = $('pickSteps');
    const res = $('pickRes');
    if (pk.step < PICK.length) {
      const S = PICK[pk.step];
      box.innerHTML = pickBars(pk.step) +
        '<p class="pk-n">Вопрос ' + (pk.step + 1) + ' из ' + PICK.length + '</p>' +
        '<h3 class="pk-q">' + S.q + '</h3>' +
        '<div class="pk-opts">' + S.o.map((o, i) => '<button class="pk-o" type="button" data-pk="' + o[0] + '" style="--r:' + [-2.5, 2, -1.5, 2.5][i] + 'deg">' + o[1] + '</button>').join('') + '</div>' +
        (pk.step ? '<button class="pk-back" type="button" data-pk-back><svg aria-hidden="true"><use href="#i-left"/></svg>Назад</button>' : '');
      res.innerHTML = '';
      if (!RM.matches && box.animate) box.querySelectorAll('.pk-q,.pk-o').forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateX(40px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: i * 50, easing: EASE, fill: 'backwards' }));
      return;
    }
    let list = pickMatch(pk.a, true);
    const relaxed = !list.length;
    if (relaxed) list = pickMatch(pk.a, false);
    const a = pk.a;
    const label = ({ fresh: 'Свежие ароматы', sweet: 'Сладкие ароматы' }[a.kind] || 'Ароматы') +
      ({ she: ' для неё', he: ' для него' }[a.who] || '') + ' ' +
      ({ winter: 'на зиму', summer: 'на лето', party: 'на праздник', day: 'на каждый день' }[a.when] || '');
    SETS.pick = { id: 'pick', label: label, fn: (it) => list.indexOf(it) !== -1 };
    box.innerHTML = pickBars(3) +
      '<h3 class="pk-q">' + (list.length ? 'Вам могут подойти' : 'Точных совпадений нет') + '</h3>' +
      '<p class="pk-sum">' + esc(label) + '</p>' +
      (relaxed && list.length ? '<p class="pk-sum">Точных совпадений нет, показываем самые близкие.</p>' : '') +
      (!list.length ? '<p class="pk-sum">Попробуйте изменить ответы, например выбрать «Неважно».</p>' : '') +
      '<div class="pk-end">' + (list.length > 10 ? '<button class="btn" type="button" data-set="pick">Показать все варианты</button>' : '') +
      '<button class="btn btn-line" type="button" data-pk-again>Подобрать заново</button></div>';
    res.innerHTML = '<div class="rail rail-pick" data-rail></div>';
    const rail = res.querySelector('.rail');
    fillRail(rail, list.slice(0, 10));
    bindRails();
    cascade(rail);
  }
  function bindPick() {
    $('picker').addEventListener('click', (e) => {
      const o = e.target.closest('[data-pk]');
      if (o) { pk.a[PICK[pk.step].k] = o.dataset.pk; pk.step++; o.classList.add('on'); pop(o); setTimeout(renderPick, RM.matches ? 0 : 260); return; }
      if (e.target.closest('[data-pk-back]')) { pk.step = Math.max(0, pk.step - 1); renderPick(); return; }
      if (e.target.closest('[data-pk-again]')) { pk.step = 0; pk.a = {}; renderPick(); scrollToEl($('pick'), 0); }
    });
    renderPick();
  }

  /* ——— первый экран: новинки как сторис ——— */
  let heroList = [];
  let heroAt = 0;
  let heroVisible = true;
  function buildHero() {
    heroList = ITEMS.filter((it) => it.isNew && it.bt);
    const allNew = heroList.length > 0;
    if (!heroList.length) heroList = ITEMS.filter((it) => it.bt).slice(0, 5);
    heroList = heroList.slice(0, 6);
    document.querySelector('.hero-burst').hidden = !allNew;
    $('heroBars').innerHTML = heroList.map(() => '<i><b></b></i>').join('');
    $('heroBars').hidden = heroList.length < 2;
    $('heroSlides').innerHTML = heroList.map((it, i) =>
      '<div class="slide h-' + it.hue + '" data-i="' + i + '" aria-hidden="' + (i !== 0) + '">' +
        '<div class="slide-stage stage">' + imgTag(it.bt, 'Флакон ' + it.nm, 'slide-btl', i === 0) + '</div>' +
        '<span class="stk code slide-code" aria-hidden="true">' + esc(it.no) + '</span>' +
        '<div class="slide-meta">' +
          '<div class="slide-notes" aria-hidden="true">' + it.ph.map((p) => '<span>' + imgTag(p, '', '', i === 0) + '</span>').join('') +
            (it.line ? '<em>' + esc(it.line) + '</em>' : '') + '</div>' +
          '<p class="slide-nm"><b>' + esc(it.nm) + '</b><small>' + esc(SEC[it.cat] || it.cat) + '</small></p>' +
          '<button class="btn btn-on" type="button" data-open="' + esc(it.id) + '"' + (i ? ' tabindex="-1"' : '') + ' aria-label="Смотреть аромат ' + esc(it.nm) + '"><span>Смотреть<span class="xs-hide"> аромат</span></span></button>' +
        '</div>' +
      '</div>').join('');
    wireImgs($('heroSlides'));
    $('heroPrev').addEventListener('click', () => setHero(heroAt - 1, true));
    $('heroNext').addEventListener('click', () => setHero(heroAt + 1, true));
    $('heroBars').addEventListener('animationend', (e) => { if (e.animationName === 'fill' && heroRunning()) setHero(heroAt + 1); });
    /* свайп по первому экрану */
    let x0 = null, y0 = 0;
    const fr = $('heroFrame');
    fr.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    fr.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) setHero(heroAt + (dx < 0 ? 1 : -1), true);
    }, { passive: true });
    if ('IntersectionObserver' in window) new IntersectionObserver((en) => { heroVisible = en[0].isIntersecting; syncHeroRun(); }, { threshold: 0.35 }).observe(fr);
    document.addEventListener('visibilitychange', syncHeroRun);
    setHero(0, false, true);
    /* высота подписи (ноты, название, кнопка) — по самой высокой из сторис, чтобы студия не наезжала на текст */
    const measure = () => {
      const h = Math.max(...[...document.querySelectorAll('#heroSlides .slide-meta')].map((m) => m.offsetHeight));
      if (h > 0) fr.style.setProperty('--mh', h + 'px');
    };
    measure();
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    return heroList.slice(0, 2).map((it) => it.bt);
  }
  const heroRunning = () => !RM.matches && heroVisible && !document.hidden && !dtOpen && heroList.length > 1;
  function syncHeroRun() { $('heroFrame').classList.toggle('run', heroRunning()); }
  function setHero(i, user, first) {
    const n = heroList.length;
    if (!n) return;
    const prevAt = heroAt;
    heroAt = (i + n) % n;
    const it = heroList[heroAt];
    const fr = $('heroFrame');
    HUES.forEach((h) => fr.classList.remove('h-' + h));
    fr.classList.add('h-' + it.hue);
    document.querySelectorAll('#heroBars i').forEach((b, j) => {
      b.className = j < heroAt ? 'done' : j === heroAt ? 'now' : '';
      const fill = b.firstChild;
      if (j === heroAt) { fill.style.animation = 'none'; void fill.offsetWidth; fill.style.animation = ''; }
    });
    document.querySelectorAll('#heroSlides .slide').forEach((s) => {
      const on = +s.dataset.i === heroAt;
      s.classList.toggle('on', on);
      s.setAttribute('aria-hidden', String(!on));
      const b = s.querySelector('[data-open]');
      if (b) b.tabIndex = on ? 0 : -1;
      if (on) s.querySelectorAll('img[loading="lazy"]').forEach((im) => { im.loading = 'eager'; });
    });
    const nx = document.querySelector('#heroSlides .slide[data-i="' + ((heroAt + 1) % n) + '"]');
    if (nx) nx.querySelectorAll('img[loading="lazy"]').forEach((im) => { im.loading = 'eager'; });
    if (!first && !RM.matches) {
      const s = document.querySelector('#heroSlides .slide.on');
      const dir = (heroAt > prevAt || (prevAt === n - 1 && heroAt === 0)) ? 1 : -1;
      const st0 = s.querySelector('.slide-stage');
      st0.animate([{ transform: 'translateX(' + (dir * 60) + '%) rotate(' + (dir * 14) + 'deg)', opacity: 0 }, { transform: 'rotate(5deg)', opacity: 1 }], { duration: 720, easing: EASE });
      s.querySelectorAll('.slide-notes span').forEach((p, k) => p.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 520, delay: 160 + k * 70, easing: SPRING, fill: 'backwards' }));
      const code = s.querySelector('.slide-code');
      code.animate([{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'rotate(-6deg)' }], { duration: 560, delay: 320, easing: SPRING, fill: 'backwards' });
      s.querySelector('.slide-meta').animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 120, easing: EASE, fill: 'backwards' });
    }
    if (user) syncHeroRun();
  }

  /* ——— прокрутка: шапка, активный пункт нижней навигации ——— */
  function bindScroll() {
    const top = $('top');
    let raf = 0;
    const upd = () => {
      raf = 0;
      const y = window.scrollY;
      top.classList.toggle('solid', y > 8);
      const ba = $('barAnchor').getBoundingClientRect().top;
      top.classList.toggle('away', ba < top.offsetHeight && $('catalog').getBoundingClientRect().bottom > 200);
      const vh = window.innerHeight;
      const cat = $('catalog').getBoundingClientRect();
      const pick = $('pick').getBoundingClientRect();
      let cur = 'home';
      if (cat.top < vh * 0.5) cur = st.f.fav ? 'fav' : 'catalog';
      else if (pick.top < vh * 0.5 && pick.bottom > vh * 0.3) cur = 'pick';
      document.querySelectorAll('#dock [data-dock]').forEach((a) => { if (a.dataset.dock === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    };
    bindScroll.upd = upd;
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    upd();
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
      if (window.ResizeObserver) new ResizeObserver(sync).observe(r);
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
    $('emptyS').textContent = favEmpty ? 'Нажмите на сердечко у аромата, и он появится здесь.' : 'Проверьте написание или уберите часть фильтров.';
    $('reset').hidden = !narrowed;
    const onlyF = Object.keys(st.f).filter((k) => st.f[k]);
    const fTitle = onlyF.length === 1 ? { fav: 'Избранное', new: 'Новинки', sweet: 'Сладкие ароматы', fresh: 'Свежие ароматы' }[onlyF[0]] : '';
    $('catTitle').textContent = st.q.trim() ? 'Поиск' : st.set ? st.set.label : st.sec ? SEC[st.sec] : (fTitle || 'Каталог');
    $('catTitle').classList.toggle('long', $('catTitle').textContent.length > 12);
    $('qClr').hidden = !st.q;
    $('qClr').parentNode.classList.toggle('has-q', !!st.q);
    const sc = $('setChip');
    sc.hidden = !st.set;
    if (st.set) sc.innerHTML = esc(st.set.label) + '<svg aria-hidden="true"><use href="#i-close"/></svg>';
    sc.setAttribute('aria-label', st.set ? 'Убрать фильтр: ' + st.set.label : '');
    syncNoteChips();
    if (bindScroll.upd) bindScroll.upd();
  }

  function resetAll() {
    st.q = ''; $('q').value = '';
    st.sec = ''; st.group = ''; st.set = null;
    Object.keys(st.f).forEach((k) => { st.f[k] = false; });
    $('groupsBtn').setAttribute('aria-expanded', 'false');
    $('groups').hidden = true;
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

  function buildNotes() {
    const cnt = {};
    ITEMS.forEach((it) => it.comp.split(',').forEach((n) => { n = n.trim().toLowerCase(); if (n && n.length < 18) cnt[n] = (cnt[n] || 0) + 1; }));
    const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 12);
    $('noteChips').innerHTML = top.map((n) => '<button class="nchip" type="button" data-note="' + esc(n) + '" aria-pressed="false">' + esc(n) + '</button>').join('');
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
    if (t < topH() + 2 || $('grid').getBoundingClientRect().top > window.innerHeight * 0.85) scrollToEl($('catTitle'), 12);
  }

  function bindControls() {
    const q = $('q');
    let tmr = 0;
    q.addEventListener('input', () => {
      clearTimeout(tmr);
      tmr = setTimeout(() => { st.q = q.value; apply(); }, 140);
    });
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') q.blur(); });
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
      pop(b);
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
      pop(b);
      st.group = st.group === b.dataset.g ? '' : b.dataset.g;
      document.querySelectorAll('#groups [data-g]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.g === st.group)));
      syncControls();
      apply();
    });
    $('noteChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-note]');
      if (!b) return;
      pop(b);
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
      const op = e.target.closest('[data-open]');
      if (op) {
        const it = BY_ID.get(op.dataset.open);
        const slide = op.closest('.slide');
        if (it) openCard(it, slide ? { rectEl: slide.querySelector('.slide-stage'), btlEl: slide.querySelector('.slide-btl'), hideEl: slide.querySelector('.slide-btl') } : null);
        return;
      }
      const mood = e.target.closest('[data-mood]');
      if (mood) {
        pop(mood);
        resetAll();
        st.f[mood.dataset.mood] = true;
        syncControls();
        apply();
        scrollToEl($('catTitle'), 12);
        return;
      }
      const set = e.target.closest('[data-set]');
      if (set && SETS[set.dataset.set]) {
        pop(set);
        resetAll();
        st.set = SETS[set.dataset.set];
        apply();
        scrollToEl($('catTitle'), 12);
        return;
      }
      const go = e.target.closest('[data-go],[data-home]');
      if (!go) return;
      e.preventDefault();
      if (go.closest('#dock')) pop(go);
      if (go.hasAttribute('data-home')) { window.scrollTo({ top: 0, behavior: smooth() }); return; }
      const g = go.dataset.go;
      if (g === 'fav') { resetAll(); st.f.fav = true; syncControls(); apply(); scrollToEl($('catTitle'), 12); }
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
    if (dtOpen && dtOpen.it === it) sheet.querySelectorAll('.dt-fav').forEach((s) => { s.setAttribute('aria-pressed', String(on)); pop(s); });
    updateFavCount();
    if (st.f.fav && !on) apply();
  }
  /* наклейка «подпрыгивает» при нажатии */
  function pop(b) {
    if (RM.matches || !b || !b.animate) return;
    b.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9) rotate(-3deg)', offset: 0.35 }, { transform: 'scale(1.06) rotate(1.5deg)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out', composite: 'add' });
  }
  function updateFavCount() {
    const n = ITEMS.filter((it) => fav.has(it.id)).length;
    document.querySelectorAll('.fav-count').forEach((c) => { c.hidden = !n; c.textContent = String(n); });
  }

  let toastT = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, 2400);
  }

  /* ——— карточка аромата ——— */
  const dt = $('dt');
  const sheet = $('dtSheet');
  const backdrop = $('dtBackdrop');
  let dtOpen = null;   // { it, src, pushed }
  let busy = false;
  let lastFocus = null;
  let closeQueued = false;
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

  /* для каждого яруса — своя фотография ноты; фото без своего яруса не подставляем */
  function tierPhotos(it) {
    const used = new Set();
    const out = {};
    it.pyr.forEach((p) => {
      const i = it.noteTierKey.findIndex((t, j) => t === p[0] && it.ph[j] && !used.has(j));
      if (i !== -1) { used.add(i); out[p[0]] = i; }
    });
    return out;
  }

  /* «Когда» и «Куда»: понятные подписи вместо служебных значений каталога */
  const OCC_MAP = { 'повседневный': 'на каждый день', 'выходной': 'выходные', 'расслабленное настроение': 'отдых', 'вечер': 'вечером' };
  const TO_SEASON = /^(холодная погода)$/;
  const TO_OCC = /^(отпуск)$/;
  function fitTags(it) {
    const s0 = String(it.season || '').split(/,\s*/).map((x) => x.trim()).filter(Boolean);
    const o0 = String(it.occ || '').split(/,\s*/).map((x) => x.trim()).filter(Boolean);
    const season = s0.filter((x) => !TO_OCC.test(x)).concat(o0.filter((x) => TO_SEASON.test(x)));
    const occ = o0.filter((x) => !TO_SEASON.test(x)).concat(s0.filter((x) => TO_OCC.test(x))).map((x) => OCC_MAP[x] || x);
    const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
    return { season: uniq(season), occ: uniq(occ) };
  }
  function stickers(list, cls) {
    return list.filter(Boolean).map((x, i) => '<span class="stk ' + (cls || '') + '" style="--r:' + ((i % 2 ? 1.5 : -2) + (i % 3 === 2 ? 1 : 0)) + 'deg">' + esc(x) + '</span>').join('');
  }

  function detailHTML(it, sim) {
    const tp = tierPhotos(it);
    const list = visible.indexOf(it) === -1 ? ITEMS : visible;
    const at = list.indexOf(it);
    const prev = list[(at - 1 + list.length) % list.length];
    const next = list[(at + 1) % list.length];
    const [l1, l2] = splitName(it);
    const fact = (l, v) => v ? '<div><dt>' + l + '</dt><dd>' + esc(cap(v)) + '</dd></div>' : '';
    const tiers = it.pyr.map((p) => {
      const i = tp[p[0]];
      const src = i != null ? it.ph[i] : '';
      const h = hueOf(String(p[1]).split(','), '')[0];
      return '<div class="tier h-' + h + '">' +
        (src ? '<figure class="tier-ph"><img alt="" loading="lazy" decoding="async" src="' + esc(src) + '"><figcaption>' + esc(cap(it.notes[i] || '')) + '</figcaption></figure>' : '') +
        '<div class="tier-tx"><h4>' + (TIER[p[0]] || 'Ноты') + '</h4><p>' + esc(cap(p[1])) + '</p></div></div>';
    }).join('');
    /* «Как звучит»: образ в кавычках — крупно, остальное — обычным текстом */
    const snd = sentences(it.sound);
    const qm = it.sound.match(/^«([^»]{3,60})»\s*[—–-]\s*([\s\S]+)$/);
    const sq = qm ? '«' + qm[1] + '»' : (snd[0] || '');
    const stx = qm ? cap(qm[2]) : snd.slice(1).join(' ');
    const { season, occ } = fitTags(it);
    const notesStk = [0, 1, 2].map((i) => it.ph[i] ? '<figure class="nst n' + i + '"><span>' + imgTag(it.ph[i], '', '', true) + '</span>' + (it.notes[i] ? '<figcaption>' + esc(it.notes[i]) + '</figcaption>' : '') + '</figure>' : '').join('');
    return '' +
      '<div class="dt-top">' +
        '<button class="rbtn dt-close" type="button" aria-label="Закрыть"><svg aria-hidden="true"><use href="#i-close"/></svg></button>' +
        '<div class="dt-mini" aria-hidden="true"><span class="stk code h-' + it.hue + '">' + esc(it.no) + '</span><b>' + esc(it.nm) + '</b></div>' +
        '<button class="rbtn dt-share" type="button" aria-label="Поделиться ссылкой на аромат"><svg aria-hidden="true"><use href="#i-share"/></svg></button>' +
      '</div>' +
      '<div class="bars dt-bars" aria-hidden="true"><i><b></b></i><i><b></b></i><i><b></b></i></div>' +
      '<div class="dt-grid">' +
        '<div class="dt-visual h-' + it.hue + '">' +
          '<p class="dt-g g1" aria-hidden="true"><span class="gl">' + esc(l1) + '</span></p>' +
          '<div class="dt-stage stage"></div>' +
          '<div class="dt-btl">' + (it.bt ? '<img alt="Флакон ' + esc(it.nm) + '" src="' + esc(it.bt) + '" decoding="async">' : '') + '</div>' +
          notesStk +
          (l2 ? '<p class="dt-g g2" aria-hidden="true"><span class="gl">' + esc(l2) + '</span></p>' : '') +
        '</div>' +
        '<div class="dt-story">' +
          '<div class="dt-intro">' +
            '<div class="dt-stks">' + (it.isNew ? '<span class="stk stk-new" style="--r:-3deg">Новинка</span>' : '') +
              '<span class="stk h-' + it.hue2 + '" style="--r:2deg">' + esc(SEC[it.cat] || it.cat) + '</span>' +
              '<span class="stk code stk-ink" style="--r:-1.5deg">' + esc(it.no) + '</span></div>' +
            '<h2 class="dt-name" id="dtName">' + esc(it.nm) + '</h2>' +
            (it.pr ? '<p class="dt-pr">Как читается: <b>' + esc(it.pr) + '</b></p>' : '') +
            (it.dir ? '<div class="pills">' + commas(it.dir).split(', ').map((d) => '<span class="pill">' + esc(d) + '</span>').join('') + '</div>' : '') +
            '<dl class="facts">' + fact(BRAND_LABEL, it.brand) + fact('Пол', it.sex) + fact('Тип', typeName(it.type)) + '</dl>' +
          '</div>' +
          (tiers ? '<section class="dt-sec dt-pyr" data-part="1"><h3 class="dt-h">Пирамида</h3>' + tiers + '</section>' : '') +
          (sq ? '<section class="dt-sec" data-part="2"><h3 class="dt-h">Как звучит</h3><div class="sound h-' + it.hue2 + '">' +
            '<p class="sound-q' + (sq.length > 80 ? ' long' : '') + '">' + esc(sq) + '</p>' + (stx ? '<p class="sound-tx">' + esc(stx) + '</p>' : '') + '</div></section>' : '') +
          (season.length || occ.length || it.style ? '<section class="dt-sec dt-fit" data-part="2"><h3 class="dt-h">Когда и кому подойдёт</h3>' +
            (season.length ? '<p class="fit-l">Когда</p><div class="stks">' + stickers(season, 'stk-w') + '</div>' : '') +
            (occ.length ? '<p class="fit-l">Куда</p><div class="stks">' + stickers(occ, 'h-' + it.hue) + '</div>' : '') +
            (it.style ? '<p class="fit-l">Кому</p><p class="fit-who">' + esc(cap(it.style.split(';')[0].trim())) + '</p>' : '') +
          '</section>' : '') +
          (it.about ? '<section class="dt-sec dt-about" data-part="2"><h3 class="dt-h">Об аромате</h3><p>' + esc(it.about) + '</p></section>' : '') +
          (sim.length ? '<section class="dt-sec dt-sim" data-part="2"><h3 class="dt-h">Похожие по нотам</h3><div class="rail rail-sim" data-rail></div></section>' : '') +
          (list.length > 1 ? '<nav class="dt-nav" aria-label="Другие ароматы">' +
            '<button type="button" data-nav="' + esc(prev.id) + '"><small><svg aria-hidden="true"><use href="#i-left"/></svg>Предыдущий</small><span>' + esc(prev.nm) + '</span></button>' +
            '<button type="button" data-nav="' + esc(next.id) + '"><small>Следующий<svg aria-hidden="true"><use href="#i-right"/></svg></small><span>' + esc(next.nm) + '</span></button></nav>' : '') +
          '<div class="dt-cta">' +
            '<button class="btn btn-show" type="button" data-show>Показать консультанту</button>' +
            '<button class="rbtn dt-fav" type="button" aria-pressed="' + fav.has(it.id) + '" aria-label="В избранное: ' + esc(it.nm) + '"><svg aria-hidden="true"><use href="#i-heart"/></svg></button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* крупные строки имени — точно по ширине поля */
  function fitGiant(refit) {
    const vis = sheet.querySelector('.dt-visual');
    if (!vis) return;
    const max = WIDE.matches ? 150 : 96;
    const g = [...vis.querySelectorAll('.dt-g')];
    /* каждая строка — своим размером, по реальной ширине набора */
    const sizes = g.map((el) => fitLine(el, el.clientWidth, max, 18));
    g.forEach((el, i) => { el.style.fontSize = sizes[i] + 'px'; });
    vis.style.setProperty('--gs', (sizes[0] || 80) + 'px');
    vis.style.setProperty('--gs2', (sizes[1] || sizes[0] || 80) + 'px');
    /* латиница шрифта может догрузиться позже кириллицы — после загрузки меряем ещё раз */
    if (!refit && document.fonts && document.fonts.load) {
      document.fonts.load('900 100px Unbounded', g.map((el) => el.textContent).join(' ')).then(() => { if (vis.isConnected) fitGiant(true); }, () => {});
    }
  }
  function fitLine(el, avail, max, min) {
    const span = el.querySelector('.gl') || el;
    el.style.transition = 'none';
    el.style.fontSize = '100px';
    const w = span.offsetWidth;   /* без учёта анимаций transform */
    if (!w || !avail) return max;
    /* запас на выступ последней буквы при отрицательном трекинге */
    return Math.max(min, Math.min(max, Math.floor(avail * 100 / w * 0.96)));
  }
  window.addEventListener('resize', () => { if (dtOpen) fitGiant(); if (showOpen) fitShow(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (dtOpen) fitGiant(); });

  function fillDetail(it) {
    const sim = similar(it);
    sheet.innerHTML = detailHTML(it, sim);
    sheet.className = 'dt-sheet';
    fitGiant();
    const r = sheet.querySelector('.rail-sim');
    if (!r) return;
    const fill = () => { if (r.isConnected && !r.children.length) { fillRail(r, sim); wireImgs(r); } };
    setTimeout(() => { if (window.requestIdleCallback) requestIdleCallback(fill, { timeout: 800 }); else fill(); }, RM.matches ? 0 : 900);
  }

  function srcFromCard(card) {
    return card ? { rectEl: card.querySelector('.art'), btlEl: card.querySelector('.btl img'), hideEl: card.querySelector('.btl img'), card } : null;
  }
  function liveSrc(o) {
    if (!o) return null;
    if (o.src && o.src.rectEl && o.src.rectEl.isConnected && inView(o.src.rectEl.getBoundingClientRect())) return o.src;
    if (o.it.el && o.it.el.isConnected) return srcFromCard(o.it.el);
    return null;
  }
  const inView = (r) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

  /* перенос элемента из прямоугольника a в его место b: translate + scale */
  function flip(a, b, uniform) {
    if (!a.height || !b.height) return null;
    const sx = a.width / b.width, sy = a.height / b.height;
    const s = uniform ? sy : null;
    const dx = (a.left + a.width / 2) - (b.left + b.width / 2);
    const dy = (a.top + a.height / 2) - (b.top + b.height / 2);
    return 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) ' + (uniform ? 'scale(' + s.toFixed(4) + ')' : 'scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')');
  }
  function clipOf(r) {
    const sr = sheet.getBoundingClientRect();
    return 'inset(' + (r.top - sr.top).toFixed(1) + 'px ' + (sr.right - r.right).toFixed(1) + 'px ' + (sr.bottom - r.bottom).toFixed(1) + 'px ' + (r.left - sr.left).toFixed(1) + 'px round 24px)';
  }

  /* появление: строки имени выезжают с боков, наклейки нот «приклеиваются» */
  function introAnim(delay) {
    const g = sheet.querySelectorAll('.dt-g');
    g.forEach((el, i) => el.animate([{ transform: 'translateX(' + (i ? 40 : -40) + '%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 760, delay: delay + i * 90, easing: EASE, fill: 'backwards' }));
    sheet.querySelectorAll('.nst').forEach((el, i) => el.animate([{ transform: 'scale(0) rotate(-25deg)' }, { transform: 'none' }], { duration: 620, delay: delay + 260 + i * 90, easing: SPRING, fill: 'backwards' }));
    sheet.querySelectorAll('.dt-stks .stk').forEach((el, i) => el.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 520, delay: delay + 380 + i * 70, easing: SPRING, fill: 'backwards' }));
    sheet.querySelectorAll('.dt-top .rbtn,.dt-cta').forEach((el) => el.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: delay + 320, easing: EASE, fill: 'backwards' }));
  }

  function openCard(it, src, opts) {
    opts = opts || {};
    if (busy) return;
    if (dtOpen) { swapCard(it); return; }
    busy = true;
    lastFocus = document.activeElement;
    dt.hidden = false;
    dt.classList.remove('shown', 'closing');
    fillDetail(it);
    sheet.style.transform = '';
    document.body.classList.add('is-locked');
    sheet.scrollTop = 0;
    dtOpen = { it, src, pushed: false };
    syncHeroRun();
    if (opts.push !== false) {
      try { history.pushState({ etib: it.id }, '', '#' + encodeURIComponent(it.id)); dtOpen.pushed = true; } catch (e) { /* без истории */ }
    }
    bindDetail();
    const done = () => { if (src && src.hideEl) src.hideEl.style.visibility = ''; settle(); };
    const r = src && src.rectEl ? src.rectEl.getBoundingClientRect() : null;
    if (RM.matches || !r || !inView(r) || !sheet.animate) {
      const a = sheet.animate ? sheet.animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: RM.matches ? 1 : 560, easing: EASE }) : null;
      if (!RM.matches && sheet.animate) introAnim(120);
      requestAnimationFrame(() => dt.classList.add('shown'));
      if (a) a.onfinish = done; else done();
      sheet.focus({ preventScroll: true });
      return;
    }
    /* морф из плитки: сочное поле раскрывается из её прямоугольника, серая студия и флакон перелетают на место */
    const D = 820;
    const stage = sheet.querySelector('.dt-stage');
    const btl = sheet.querySelector('.dt-btl img');
    const stf = flip(r, stage.getBoundingClientRect(), false);
    const btf = src.btlEl && btl ? flip(src.btlEl.getBoundingClientRect(), btl.getBoundingClientRect(), true) : null;
    sheet.animate([{ clipPath: clipOf(r) }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], { duration: D, easing: EASE_IO });
    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: D * 0.6, easing: 'ease' });
    const vis = sheet.querySelector('.dt-visual');
    const fc = getComputedStyle(vis).backgroundColor;
    vis.animate([{ backgroundColor: STAGE }, { backgroundColor: STAGE, offset: 0.18 }, { backgroundColor: fc }], { duration: D * 0.8, easing: 'ease' });
    if (stf) stage.animate([{ transform: stf + ' rotate(0deg)', borderRadius: '22px' }, { transform: 'rotate(-3deg)' }], { duration: D, easing: EASE_IO });
    if (btf) btl.animate([{ transform: btf }, { transform: 'none' }], { duration: D, easing: EASE_IO });
    sheet.querySelectorAll('.dt-story,.dt-bars').forEach((el) => el.animate([{ opacity: 0, transform: 'translateY(60px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: D * 0.45, easing: EASE, fill: 'backwards' }));
    if (src.hideEl) src.hideEl.style.visibility = 'hidden';
    introAnim(D * 0.4);
    setTimeout(() => dt.classList.add('shown'), D * 0.5);
    setTimeout(done, D + 20);
    sheet.focus({ preventScroll: true });
  }

  function swapCard(it) {
    if (busy || !dtOpen) return;
    busy = true;
    if (showOpen) closeShow(true);
    const out = sheet.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-30px)' }], { duration: RM.matches ? 1 : 260, easing: 'ease', fill: 'forwards' });
    out.onfinish = () => {
      fillDetail(it);
      sheet.scrollTop = 0;
      out.cancel();
      dtOpen.it = it;
      dtOpen.src = it.el && it.el.isConnected ? srcFromCard(it.el) : null;
      try { history.replaceState({ etib: it.id }, '', '#' + encodeURIComponent(it.id)); } catch (e) { /* ничего */ }
      bindDetail();
      sheet.animate([{ opacity: 0, transform: 'translateX(30px)' }, { opacity: 1, transform: 'none' }], { duration: RM.matches ? 1 : 420, easing: EASE });
      if (!RM.matches) {
        introAnim(60);
        const b = sheet.querySelector('.dt-btl img');
        if (b) b.animate([{ opacity: 0, transform: 'translateY(50px) rotate(8deg)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: 80, easing: EASE, fill: 'backwards' });
      }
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
    if (showOpen) closeShow(true);
    const src = liveSrc(o);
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
      syncHeroRun();
      if (lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    if (RM.matches || !sheet.animate) { finish(); return; }
    dt.classList.add('closing');
    const r = src && src.rectEl ? src.rectEl.getBoundingClientRect() : null;
    const stage = sheet.querySelector('.dt-stage');
    const canMorph = mode !== 'swipe' && r && inView(r) && stage && sheet.scrollTop < 4;
    if (!canMorph) {
      const cur = sheet.style.transform || 'translateY(0px)';
      const a = sheet.animate([{ transform: cur, opacity: 1 }, { transform: 'translateY(' + (mode === 'swipe' ? window.innerHeight : 60) + 'px)', opacity: mode === 'swipe' ? 1 : 0 }], { duration: mode === 'swipe' ? 380 : 400, easing: EASE_IO, fill: 'forwards' });
      a.onfinish = finish;
      return;
    }
    const D = 640;
    const btl = sheet.querySelector('.dt-btl img');
    sheet.querySelectorAll('.dt-story,.dt-g,.nst,.dt-top,.dt-bars').forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease', fill: 'forwards' }));
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: D, easing: 'ease', fill: 'forwards' });
    const stf = flip(r, stage.getBoundingClientRect(), false);
    if (stf) stage.animate([{ transform: 'rotate(-3deg)' }, { transform: stf + ' rotate(0deg)', borderRadius: '22px' }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    if (btl && src.btlEl) {
      const btf = flip(src.btlEl.getBoundingClientRect(), btl.getBoundingClientRect(), true);
      if (btf) btl.animate([{ transform: 'none' }, { transform: btf }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    }
    const vis = sheet.querySelector('.dt-visual');
    vis.animate([{ backgroundColor: getComputedStyle(vis).backgroundColor }, { backgroundColor: STAGE }], { duration: D * 0.7, delay: D * 0.3, easing: 'ease', fill: 'forwards' });
    if (src.hideEl) src.hideEl.style.visibility = 'hidden';
    const a = sheet.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: clipOf(r) }], { duration: D, easing: EASE_IO, fill: 'forwards' });
    a.onfinish = finish;
  }

  function bindDetail() {
    sheet.querySelector('.dt-close').addEventListener('click', requestClose);
    sheet.querySelectorAll('.dt-fav').forEach((s) => s.addEventListener('click', () => { if (dtOpen) toggleFav(dtOpen.it); }));
    sheet.querySelector('[data-show]').addEventListener('click', () => { if (dtOpen) openShow(dtOpen.it); });
    sheet.querySelector('.dt-share').addEventListener('click', shareCard);
    sheet.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => { const it = BY_ID.get(b.dataset.nav); if (it) swapCard(it); }));
    wireImgs(sheet);
    bindRails();
    syncBars();
  }

  function shareCard() {
    if (!dtOpen) return;
    const it = dtOpen.it;
    const url = location.origin + location.pathname + '#' + encodeURIComponent(it.id);
    if (navigator.share) { navigator.share({ title: it.nm + ' — ETIB PARFUM', url: url }).catch(() => {}); return; }
    const ok = () => toast('Ссылка скопирована');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, () => toast(url));
    else toast(url);
  }

  /* полоски вверху карточки: флакон, ноты, характер */
  function syncBars() {
    const bars = sheet.querySelectorAll('.dt-bars i b');
    if (!bars.length) return;
    const vh = sheet.clientHeight;
    const vis = sheet.querySelector('.dt-visual');
    const p1 = sheet.querySelector('[data-part="1"]');
    const p2 = sheet.querySelector('[data-part="2"]');
    const y = sheet.scrollTop;
    const stops = [0, p1 ? p1.offsetTop - vh * 0.5 : vis.offsetHeight, p2 ? p2.offsetTop - vh * 0.5 : vis.offsetHeight * 2, sheet.scrollHeight - vh];
    bars.forEach((b, i) => {
      const a = stops[i], z = Math.max(stops[i + 1], a + 1);
      const f = Math.max(0, Math.min(1, (y - a) / (z - a)));
      b.style.transform = 'scaleX(' + (i === 0 ? Math.max(f, 0.15) : f).toFixed(3) + ')';
    });
  }
  let sRaf = 0;
  sheet.addEventListener('scroll', () => {
    if (sRaf) return;
    sRaf = requestAnimationFrame(() => {
      sRaf = 0;
      const vis = sheet.querySelector('.dt-visual');
      if (!vis) return;
      const y = sheet.scrollTop;
      sheet.classList.toggle('past', WIDE.matches ? y > 80 : y > vis.offsetHeight - 80);
      syncBars();
      if (RM.matches || WIDE.matches || y > vis.offsetHeight) return;
      const b = vis.querySelector('.dt-btl');
      if (b) b.style.transform = 'translate3d(0,' + (y * 0.18).toFixed(1) + 'px,0)';
      vis.querySelectorAll('.dt-g').forEach((g, i) => { g.style.transform = 'translate3d(' + ((i ? 1 : -1) * y * 0.15).toFixed(1) + 'px,0,0)'; });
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
      if (sheet.animate && cur) sheet.animate([{ transform: cur }, { transform: 'none' }], { duration: 400, easing: EASE });
    }
    tdy = 0;
  });

  /* ——— экран для консультанта: крупный номер, название и флакон ——— */
  const show = $('show');
  let showOpen = null;   // { it, pushed, lock }
  function openShow(it) {
    if (showOpen) return;
    show.className = 'show h-' + it.hue;
    show.innerHTML =
      '<button class="rbtn show-close" type="button" aria-label="Закрыть"><svg aria-hidden="true"><use href="#i-close"/></svg></button>' +
      '<p class="show-hint">Покажите этот экран консультанту</p>' +
      '<p class="show-code" id="showCode"><span class="sr">Номер аромата </span><span class="gl">' + esc(it.no) + '</span></p>' +
      '<p class="stk show-tag">' + (it.id !== it.no ? esc(it.no) + ' · ' : '') + esc(SEC[it.cat] || it.cat) + '</p>' +
      '<div class="show-art"><div class="stage"></div>' + imgTag(it.bt, 'Флакон ' + it.nm, 'show-btl', true) + '</div>' +
      '<p class="show-nm">' + esc(it.nm) + '</p>' +
      (it.brand ? '<p class="show-sec">' + esc(BRAND_LABEL) + ' ' + esc(it.brand) + '</p>' : '');
    show.hidden = false;
    showOpen = { it, pushed: false, lock: null };
    try { history.pushState({ etib: it.id, show: true }, '', location.hash || ('#' + encodeURIComponent(it.id))); showOpen.pushed = true; } catch (e) { /* без истории */ }
    show.querySelector('.show-close').addEventListener('click', requestCloseShow);
    const code = show.querySelector('.show-code');
    fitShow();
    if (!RM.matches && show.animate) {
      show.animate([{ clipPath: 'circle(0% at 50% 100%)' }, { clipPath: 'circle(150% at 50% 100%)' }], { duration: 620, easing: EASE_IO });
      code.animate([{ transform: 'scale(.4) rotate(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 640, delay: 180, easing: SPRING, fill: 'backwards' });
    }
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (showOpen) showOpen.lock = l; else l.release(); }).catch(() => {}); } catch (e) { /* экран может погаснуть */ }
    show.focus({ preventScroll: true });
  }
  function fitShow(refit) {
    const code = show.querySelector('.show-code');
    if (!code) return;
    code.style.fontSize = fitLine(code, (Math.min(show.clientWidth, 760) - 40) * 0.94, Math.min(WIDE.matches ? 300 : 220, Math.round(window.innerHeight * 0.26)), 60) + 'px';
    if (!refit && document.fonts && document.fonts.load) document.fonts.load('900 100px Unbounded', code.textContent).then(() => { if (code.isConnected) fitShow(true); }, () => {});
  }
  function requestCloseShow() {
    if (!showOpen) return;
    if (showOpen.pushed) history.back(); else closeShow();
  }
  function closeShow(instant) {
    if (!showOpen) return;
    const o = showOpen;
    showOpen = null;
    try { if (o.lock) o.lock.release(); } catch (e) { /* ничего */ }
    const end = () => { show.hidden = true; show.innerHTML = ''; const b = sheet.querySelector('[data-show]'); if (b && !instant) b.focus({ preventScroll: true }); };
    if (instant || RM.matches || !show.animate) { end(); return; }
    show.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(40px)' }], { duration: 300, easing: 'ease', fill: 'forwards' }).onfinish = end;
  }

  backdrop.addEventListener('click', requestClose);
  document.addEventListener('keydown', (e) => {
    if (showOpen && e.key === 'Escape') { e.preventDefault(); requestCloseShow(); return; }
    if (!dtOpen) return;
    const box = showOpen ? show : sheet;
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); }
    else if (e.key === 'Tab') {
      const f = [...box.querySelectorAll('button,a[href],input')].filter((b) => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
      if (!f.length) { e.preventDefault(); box.focus(); return; }
      const first = f[0], last = f[f.length - 1];
      const a = document.activeElement;
      if (!box.contains(a) || a === box) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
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
  window.addEventListener('popstate', (e) => {
    const stt = e.state || {};
    if (showOpen && !stt.show) closeShow();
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
    const first = buildHero();
    const news = ITEMS.filter((it) => it.isNew);
    if (news.length) { $('chNew').hidden = false; $('railNew').replaceChildren(...news.map((it) => storyEl(it, { big: true }))); }
    buildChapters();
    buildMoods();
    buildNotes();
    renderGroups();
    bindControls();
    bindPick();
    bindRails();
    apply();
    updateFavCount();
    return preload(first, 1800);
  }

  function finishLoading() {
    const L = $('loader');
    document.body.classList.remove('is-loading');
    document.body.classList.add('ready');
    L.classList.add('done');
    setTimeout(() => { L.hidden = true; }, 700);
    bindScroll();
    syncHeroRun();
    const id = idFromHash();
    if (id) {
      /* ссылка на аромат: «Назад» закрывает карточку и остаётся на сайте */
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ничего */ }
      const it = BY_ID.get(id);
      setTimeout(() => openCard(it, null), RM.matches ? 0 : 300);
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
      .then(() => (document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]) : null))
      .then(() => new Promise((r) => setTimeout(r, Math.max(0, (RM.matches ? 0 : 500) - (Date.now() - t0)))))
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
