{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const synth = window.speechSynthesis;
const KEY = 'voice-buttons-v2', OLD = 'voice-buttons-v1';

const LANGS = { ja: ['日本語', 'ja-JP'], en: ['英語', 'en-US'], zh: ['中国語', 'zh-CN'], ko: ['韓国語', 'ko-KR'] };
// 気持ち: [名前, 高さの倍率, 速さの倍率, 音量の倍率]
const FEELS = { normal: ['ふつう', 1, 1, 1], happy: ['うれしい', 1.18, 1.08, 1], urgent: ['急ぎ', 1.12, 1.35, 1], calm: ['落ち着き', .88, .88, 1], sorry: ['申し訳ない', .85, .9, .85], whisper: ['ひそひそ', .92, .9, .35] };
const VOICES = [['かわいい', 1.6, 1.1], ['標準', 1, 1], ['低め', .7, .9], ['早口', 1.3, 1.6]];
const HINTS = { あいさつ: ['ありがとうございます！', 'はじめまして、{名前}です', 'いいですね！'], 返事: ['ありがとうございます！', '任せてください！', 'もう一度お願いします'], お願い: ['ありがとうございます！', '大丈夫ですか？', '了解です！'], '移動・買い物': ['カードで払えますか？', '袋はいりません', 'ありがとうございます！'], 食事: ['これ、おいしいです！', 'お会計をお願いします', 'ごちそうさまでした！'], 困ったとき: ['助けてください！', '声が出せないので、これで話します', 'ありがとうございます！'], 自分用: ['了解です！', 'ありがとうございます！', 'ちょっと待ってください'] };
const NG = '声が出ないときは、消音モードと音量を確認してください。それでも出なければ、SafariやChromeで開いてください。';

/* ---------- 保存データ ---------- */
const str = (v, n = 300) => typeof v === 'string' ? v.slice(0, n) : '';
const num = (v, lo, hi, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const arr = v => Array.isArray(v) ? v : [];
const newId = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const builtins = () => PHRASES.map(([cat, feel, ja, en, zh, ko, read], i) => ({ id: 'b' + i, cat, feel, ja, en, zh, ko, read: read || '', fav: false, n: 0 }));
const mine = ja => ({ id: newId(), cat: '自分用', feel: 'normal', ja, en: '', zh: '', ko: '', read: '', fav: false, n: 0 });

// 保存データや復元データは壊れている可能性があるので、必ずここで形を整える
function clean(raw) {
  const r = obj(raw), seen = new Set();
  const items = Array.isArray(r.items) ? r.items.map(obj).filter(p => str(p.ja).trim()).slice(0, 500).map(p => {
    let id = str(p.id, 40); if (!id || seen.has(id)) id = newId(); seen.add(id);
    return { id, cat: CATS.includes(p.cat) ? p.cat : '自分用', feel: Object.hasOwn(FEELS, p.feel) ? p.feel : 'normal', ja: str(p.ja), en: str(p.en), zh: str(p.zh), ko: str(p.ko), read: str(p.read), fav: !!p.fav, n: num(p.n, 0, 1e6, 0) };
  }) : builtins();
  const next = {};
  for (const [a, m] of Object.entries(obj(r.next))) if (seen.has(a) || !r.items) next[a] = Object.fromEntries(Object.entries(obj(m)).map(([b, c]) => [b, num(c, 0, 1e6, 0)]));
  const fills = {};
  for (const [k, v] of Object.entries(obj(r.fills))) fills[k] = arr(v).map(x => str(x, 60)).filter(Boolean).slice(0, 6);
  return {
    items, next, fills,
    lang: Object.hasOwn(LANGS, r.lang) ? r.lang : 'ja', feel: Object.hasOwn(FEELS, r.feel) ? r.feel : 'auto',
    tab: str(r.tab, 20) || 'すべて', pitch: num(r.pitch, .1, 2, 1.6), rate: num(r.rate, .5, 2, 1.1), volume: num(r.volume, .1, 1, 1),
    voice: Object.fromEntries(Object.keys(LANGS).map(l => [l, str(obj(r.voice)[l])])),
    voices: arr(r.voices).map(obj).filter(v => str(v.name)).slice(0, 12).map(v => ({ name: str(v.name, 12), pitch: num(v.pitch, .1, 2, 1), rate: num(v.rate, .5, 2, 1), uri: str(v.uri) })),
    hist: arr(r.hist).map(obj).filter(h => str(h.text, 1000)).slice(0, 30).map(h => ({ text: str(h.text, 1000), read: str(h.read, 1000), lang: Object.hasOwn(LANGS, h.lang) ? h.lang : 'ja', feel: Object.hasOwn(FEELS, h.feel) ? h.feel : 'normal', at: num(h.at, 0, 8e15, 0) })),
    draft: str(r.draft, 1000),
  };
}
function loadState() {
  try {
    const v2 = localStorage.getItem(KEY); if (v2) return clean(JSON.parse(v2));
    // 旧版のデータを引き継ぐ
    const v1 = obj(JSON.parse(localStorage.getItem(OLD) || '{}')), s = clean({ pitch: v1.pitch, rate: v1.rate, draft: v1.draft, voice: { ja: v1.voice } });
    const bare = t => t.replace(/[！!。]/g, ''), known = new Set(s.items.map(p => bare(p.ja)));
    s.items.push(...arr(v1.list).map(t => str(t)).filter(t => t.trim() && !known.has(bare(t))).map(mine));
    return s;
  } catch { return clean({}); }
}
let st = loadState();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

/* ---------- お知らせ ---------- */
let undoFn = null, noteTimer = 0;
function note(text, undo) {
  $('msg').firstElementChild.textContent = text; $('msg').hidden = !text;
  undoFn = undo || null; $('undo').hidden = !undo;
  clearTimeout(noteTimer); if (text) noteTimer = setTimeout(() => note(''), 3500 + text.length * 90);
}
$('undo').onclick = () => { const f = undoFn; note(''); f?.(); };

/* ---------- 音声 ---------- */
let voices = [], run = 0, watch = 0, lastPlay = null, prevId = '', live = null;
const voicesFor = l => voices.filter(v => v.lang.toLowerCase().startsWith(l));

function caption(text, a = -1, b = -1) {
  const s = el('span');
  if (a < 0) s.append(text); else s.append(text.slice(0, a), el('b', {}, text.slice(a, b)), text.slice(b));
  $('say').replaceChildren(s); $('say').classList.toggle('long', text.length > 22);
}
function mark(id) { for (const b of document.querySelectorAll('.p')) b.classList.toggle('now', !!id && b.dataset.id === id); }
function idle() { clearTimeout(watch); $('stage').classList.remove('on'); mark(''); }
function halt() { run++; live = null; synth?.cancel(); idle(); }

// 長い文は途中で止まるブラウザがあるので、文の区切りで分ける
function split(text) {
  const out = []; let at = 0;
  for (const m of text.match(/[^。！？!?\n]*[。！？!?\n]+|[^。！？!?\n]+$/g) || [text]) {
    for (let i = 0; i < m.length; i += 150) { const s = m.slice(i, i + 150); if (/[\p{L}\p{N}]/u.test(s)) out.push({ s, at: at + i }); }
    at += m.length;
  }
  return out.length ? out : [{ s: text, at: 0 }];
}

function play(list) {
  list = list.filter(x => x.text.trim()); if (!list.length) return;
  note(''); lastPlay = list;
  const busy = synth && (synth.speaking || synth.pending);
  halt(); const me = run; caption(list[0].text);
  if (!synth) return note('この画面では音声を使えません。SafariやChromeで開いてください。');
  const segs = list.flatMap(x => split(x.read || x.text).map(p => ({ ...x, ...p })));
  let i = 0, shown = null;
  const step = () => {
    if (me !== run) return;
    if (i >= segs.length) { live = null; caption(list.at(-1).text); return idle(); }
    const g = segs[i++], f = FEELS[g.feel], own = voicesFor(g.lang), u = live = new SpeechSynthesisUtterance(g.s);
    const v = own.find(v => v.voiceURI === st.voice[g.lang]) || own[0];
    u.lang = LANGS[g.lang][1]; if (v) u.voice = v;
    u.pitch = num(st.pitch * f[1], 0, 2, 1); u.rate = num(st.rate * f[2], .5, 2.5, 1); u.volume = num(st.volume * f[3], 0, 1, 1);
    if (shown !== g.key) { shown = g.key; caption(g.text); mark(g.id); }
    u.onstart = () => { if (me !== run) return; clearTimeout(watch); $('stage').classList.add('on'); };
    u.onboundary = e => { if (me === run && !g.read && e.charLength) caption(g.text, g.at + e.charIndex, g.at + e.charIndex + e.charLength); };
    u.onend = step;
    u.onerror = e => { if (me !== run || /cancel|interrupt/.test(e.error)) return; halt(); note(NG); };
    clearTimeout(watch); watch = setTimeout(() => { if (me === run) { halt(); note(NG); } }, 4000);
    synth.speak(u);
  };
  list.forEach((x, k) => x.key = k);
  if (voices.length && list.some(x => !voicesFor(x.lang).length)) note('この端末には、選んだ言語の声が入っていないようです。端末の設定で音声を追加してください。');
  synth.resume(); busy ? setTimeout(step, 80) : step();
}

/* ---------- 言葉の組み立て ---------- */
const HOLE = /\{([^{}]+)\}/g;
const holesOf = t => [...new Set([...t.matchAll(HOLE)].map(m => m[1]))];
const show = t => t.replace(HOLE, '［$1］');
const put = (t, v) => t.replace(HOLE, (m, k) => v[k] ?? m);
const DEFAULTS = { 分: ['5', '10', '15', '30'], 人数: ['1', '2', '3', '4'], 場所: ['駅', '空港', 'ホテル', '病院'] };

function askHoles(keys) {
  return new Promise(done => {
    $('holes').replaceChildren(...keys.flatMap((k, i) => {
      const past = [...new Set([...(st.fills[k] || []), ...(DEFAULTS[k] || [])])].slice(0, 8);
      const inp = el('input', { id: 'hole' + i, maxLength: 60, required: true, value: past[0] || '', autocomplete: 'off' });
      return [el('label', { htmlFor: inp.id }, k), inp, el('div', { className: 'row' }, ...past.map(t => el('button', { type: 'button', onclick: () => { inp.value = t; } }, t)))];
    }));
    const d = $('fill'); d.returnValue = 'no';
    d.onclose = () => {
      if (d.returnValue !== 'ok') return done(null);
      const v = {};
      keys.forEach((k, i) => { v[k] = $('hole' + i).value.trim(); st.fills[k] = [v[k], ...(st.fills[k] || []).filter(x => x !== v[k])].slice(0, 6); });
      save(); done(v);
    };
    d.showModal();
  });
}
async function build(p) {
  const lang = p[st.lang] ? st.lang : 'ja', src = p[lang], keys = holesOf(src);
  const v = keys.length ? await askHoles(keys) : {};
  if (!v) return null;
  return { id: p.id, text: put(src, v), read: lang === 'ja' && p.read ? put(p.read, v) : '', lang, feel: st.feel === 'auto' ? p.feel : st.feel, fell: lang !== st.lang };
}
function record(list) {
  for (const x of list) {
    const p = st.items.find(p => p.id === x.id);
    if (p) { p.n++; if (prevId && prevId !== p.id) { const m = st.next[prevId] ||= {}; m[p.id] = (m[p.id] || 0) + 1; } prevId = p.id; }
    st.hist.unshift({ text: x.text, read: x.read || '', lang: x.lang, feel: x.feel, at: Date.now() });
  }
  st.hist.length = Math.min(st.hist.length, 30); save(); drawNext(); drawHist();
}
let chain = [], chaining = false, editing = false;
async function press(p) {
  navigator.vibrate?.(8);
  if (editing) return openEditor(p);
  const x = await build(p); if (!x) return;
  if (chaining) { chain.push(x); return drawChain(); }
  play([x]); record([x]);
  if (x.fell) note('このボタンには選んだ言語の言い方がないため、日本語で話しました。「編集」から追加できます。');
}

/* ---------- 画面 ---------- */
const phraseButton = p => {
  const sub = st.lang !== 'ja' && p[st.lang];
  const b = el('button', { className: 'p ' + p.feel, onclick: () => press(p) }, show(p.ja), ...(sub ? [el('small', { lang: LANGS[st.lang][1] }, show(sub))] : []));
  b.dataset.id = p.id; return b;
};
function visible() {
  const q = $('find').value.trim().toLowerCase();
  if (q) return st.items.filter(p => [p.ja, p.read, p.en, p.zh, p.ko].join('\n').toLowerCase().includes(q));
  if (st.tab === 'お気に入り') return st.items.filter(p => p.fav);
  if (st.tab === 'よく使う') return st.items.filter(p => p.n).sort((a, b) => b.n - a.n).slice(0, 12);
  return st.tab === 'すべて' ? st.items : st.items.filter(p => p.cat === st.tab);
}
function drawList() {
  $('edit').textContent = editing ? '編集を終える' : 'ボタンを編集';
  const v = visible();
  $('list').className = editing ? 'editing' : '';
  $('list').replaceChildren(...(v.length ? v.map(phraseButton) : [el('p', {}, $('find').value.trim() ? '見つかりませんでした。「入力」の画面なら、そのまま話せます。' : 'まだボタンがありません。')]));
}
const pick = (box, list, now, fn) => $(box).replaceChildren(...list.map(([k, t]) => { const b = el('button', { onclick: () => fn(k) }, t); b.setAttribute('aria-pressed', k === now); return b; }));
function drawTabs(from) {
  const tabs = ['すべて', 'お気に入り', 'よく使う', ...CATS]; if (!tabs.includes(st.tab)) st.tab = 'すべて';
  pick('tabs', tabs.map(t => [t, t]), st.tab, t => { st.tab = t; finder(false); save(); const x = $('tabs').scrollLeft; drawTabs(x); drawList(); });
  const box = $('tabs'), on = box.querySelector('[aria-pressed=true]');
  if (from !== undefined) box.scrollLeft = from;
  box.scrollTo({ left: on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: from === undefined ? 'auto' : 'smooth' });
}
function drawModes() {
  $('langb').firstElementChild.textContent = LANGS[st.lang][0]; $('langb').setAttribute('aria-label', '話す言語：' + LANGS[st.lang][0]);
  pick('langs', Object.entries(LANGS).map(([k, v]) => [k, v[0]]), st.lang, k => { st.lang = k; $('langd').close(); save(); drawModes(); drawList(); drawVoices(); });
  pick('feels', [['auto', 'おまかせ'], ...Object.entries(FEELS).map(([k, v]) => [k, v[0]])], st.feel, k => { st.feel = k; save(); drawModes(); });
}
function drawNext() {
  const prev = st.items.find(p => p.id === prevId), byText = t => st.items.find(p => p.ja === t), h = new Date().getHours();
  const learned = Object.entries(st.next[prevId] || {}).sort((a, b) => b[1] - a[1]).map(([id]) => st.items.find(p => p.id === id));
  const hello = h < 4 || h >= 18 ? 'こんばんは' : h < 11 ? 'おはようございます！' : 'こんにちは！';
  const rest = prev ? HINTS[prev.cat].map(byText) : [byText(hello), ...['はじめまして、{名前}です', '声が出せないので、これで話します', '了解です！'].map(byText)];
  const out = [...new Set([...learned, ...rest])].filter(p => p && p.id !== prevId).slice(0, 5);
  $('nextbox').hidden = !out.length;
  $('next').replaceChildren(...out.map(p => el('button', { onclick: () => press(p) }, show(p.ja))));
}
function drawChain() {
  $('chainbox').hidden = !chaining; $('chain').setAttribute('aria-pressed', chaining);
  $('chips').replaceChildren(...(chain.length ? chain.map(x => el('span', {}, x.text)) : ['話す順にボタンを押してください']));
}
function drawHist() {
  $('hclear').hidden = !st.hist.length;
  $('hist').replaceChildren(...(st.hist.length ? st.hist.map(h => el('button', { className: 'cell', onclick: () => play([{ ...h }]) }, el('time', {}, new Date(h.at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })), h.text)) : [el('p', { className: 'cell hint' }, '話した言葉がここに残ります。押すともう一度話します。')]));
}
function drawTune() { for (const k of ['pitch', 'rate', 'volume']) { $(k).value = st[k]; $(k + '_o').textContent = st[k].toFixed(1); } }
function drawVoices() {
  const own = voicesFor(st.lang); $('vl').textContent = LANGS[st.lang][0];
  $('voice').replaceChildren(...(own.length ? own.map(v => new Option(v.name, v.voiceURI)) : [new Option('端末の標準の声', '')]));
  if (own.some(v => v.voiceURI === st.voice[st.lang])) $('voice').value = st.voice[st.lang];
}
const sample = () => play(lastPlay || [{ text: 'こんにちは！', lang: 'ja', feel: 'normal' }]);
function drawPresets() {
  const use = v => { st.pitch = v.pitch; st.rate = v.rate; if (v.uri) st.voice.ja = v.uri; save(); drawTune(); drawVoices(); sample(); };
  $('pre').replaceChildren(...[...VOICES.map(([name, pitch, rate]) => ({ name, pitch, rate })), ...st.voices].map(v => el('button', { onclick: () => use(v) }, v.name)));
  if (st.voices.length) $('pre').append(el('button', { className: 'bad', onclick: () => { const old = st.voices; st.voices = old.slice(0, -1); save(); drawPresets(); note('最後に保存した声を消しました。', () => { st.voices = old; save(); drawPresets(); }); } }, '最後の声を消す'));
}
function drawAll() { drawModes(); drawTabs(); drawList(); drawNext(); drawChain(); drawHist(); drawTune(); drawVoices(); drawPresets(); $('txt').value = st.draft; }

/* ---------- ボタンの編集 ---------- */
let target = null;
const FORM = ['ja', 'read', 'cat', 'feel', 'en', 'zh', 'ko'];
$('f_cat').append(...CATS.map(c => new Option(c, c)));
$('f_feel').append(...Object.entries(FEELS).map(([k, v]) => new Option(v[0], k)));
function openEditor(p, isNew = false) {
  target = isNew ? null : p.id;
  for (const k of FORM) $('f_' + k).value = p[k];
  $('f_fav').checked = p.fav; $('ed_t').textContent = isNew ? 'ボタンを追加' : 'ボタンを編集'; $('edmore').hidden = isNew;
  $('ed').returnValue = 'no'; $('ed').showModal();
}
const readForm = () => ({ ...Object.fromEntries(FORM.map(k => [k, $('f_' + k).value.trim()])), fav: $('f_fav').checked });
$('ed').onclose = () => {
  if ($('ed').returnValue !== 'ok') return;
  const f = readForm(); if (!f.ja) return note('言葉が空だったので、保存しませんでした。');
  const p = st.items.find(p => p.id === target);
  if (p) Object.assign(p, f); else { st.items.push({ ...mine(f.ja), ...f }); st.tab = f.cat; go('talk'); $('txt').value = st.draft = ''; }
  save(); drawTabs(); drawList(); drawNext(); note(p ? '保存しました。' : 'ボタンを追加しました。');
};
$('del').onclick = () => {
  const i = st.items.findIndex(p => p.id === target); if (i < 0) return;
  const [p] = st.items.splice(i, 1); $('ed').close('no'); save(); drawList(); drawNext();
  note(`「${p.ja}」を削除しました。`, () => { st.items.splice(i, 0, p); save(); drawList(); drawNext(); });
};
function move(d) {
  const v = visible(), a = v.findIndex(p => p.id === target), b = v[a + d]; if (a < 0 || !b) return;
  const i = st.items.findIndex(p => p.id === target), j = st.items.indexOf(b), [p] = st.items.splice(i, 1);
  st.items.splice(j, 0, p); save(); drawList();
}
$('up').onclick = () => move(-1);
$('down').onclick = () => move(1);

/* ---------- 操作 ---------- */
$('wave').append(...Array.from({ length: 48 }, (_, i) => { const e = el('i'); e.style.animationDelay = `-${(i * 37 % 45) / 100}s`; e.style.setProperty('--h', .3 + (i * 29 % 70) / 100); return e; }));
$('again').onclick = sample;
$('stop').onclick = halt;
$('flip').onclick = e => e.currentTarget.setAttribute('aria-pressed', $('say').classList.toggle('flip'));
const big = on => { document.body.classList.toggle('big', on); $('big').setAttribute('aria-pressed', on); $('big').setAttribute('aria-label', on ? '字幕を元の大きさに戻す' : '字幕を拡大'); };
$('big').onclick = () => big(!document.body.classList.contains('big'));
$('edit').onclick = e => { editing = !editing; e.currentTarget.setAttribute('aria-pressed', editing); if (editing) note('直したいボタンを押してください。'); else note(''); drawList(); };
$('chain').onclick = () => { chaining = !chaining; drawChain(); };
$('endchain').onclick = () => { chaining = false; chain = []; drawChain(); };
$('playchain').onclick = () => { if (chain.length) { play(chain.map(x => ({ ...x }))); record(chain); } };
$('backchain').onclick = () => { chain.pop(); drawChain(); };
$('clearchain').onclick = () => { chain = []; drawChain(); };
$('find').oninput = drawList;
function finder(on) { $('find').hidden = !on; $('findb').setAttribute('aria-pressed', on); if (!on) $('find').value = ''; }
$('findb').onclick = () => { const on = $('find').hidden; finder(on); if (on) $('find').focus(); drawList(); };
$('langb').onclick = () => $('langd').showModal();
$('test').onclick = sample;
// 下から出る画面は、外側を押すと閉じる
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => {
  const b = d.getBoundingClientRect(); if (e.target === d && e.clientY < b.top) d.close('no');
});

/* ---------- 画面の切り替え ---------- */
let view = 'talk';
function go(v) {
  view = $('v_' + v) ? v : 'talk';
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== 'v_' + view;
  for (const b of document.querySelectorAll('#nav button')) b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  document.body.classList.toggle('noStage', view === 'set');
}
$('nav').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v === view) $('v_' + view).scrollTo({ top: 0, behavior: 'smooth' }); else go(b.dataset.v); };
$('txt').oninput = e => { st.draft = e.target.value; save(); };
$('go').onclick = () => {
  const text = $('txt').value.trim(); if (!text) return note('しゃべらせたい言葉を入力してください。');
  const x = { text, read: '', lang: st.lang, feel: st.feel === 'auto' ? 'normal' : st.feel };
  if (chaining) { chain.push(x); return drawChain(); }
  play([x]); record([x]);
};
$('add').onclick = () => { const t = $('txt').value.trim(); if (!t) return note('追加したい言葉を入力してください。'); openEditor({ ...mine(t.slice(0, 300)), feel: st.feel === 'auto' ? 'normal' : st.feel }, true); };
for (const k of ['pitch', 'rate', 'volume']) $(k).oninput = e => { st[k] = +e.target.value; drawTune(); save(); };
$('voice').onchange = e => { st.voice[st.lang] = e.target.value; save(); sample(); };
$('vsave').onclick = () => {
  const name = $('vname').value.trim(); if (!name) return note('声の名前を入力してください。');
  st.voices = [...st.voices.filter(v => v.name !== name), { name, pitch: st.pitch, rate: st.rate, uri: st.voice.ja }].slice(-12);
  $('vname').value = ''; save(); drawPresets(); note(`「${name}」を保存しました。`);
};
$('hclear').onclick = () => { const old = st.hist; st.hist = []; save(); drawHist(); note('履歴を消しました。', () => { st.hist = old; save(); drawHist(); }); };
$('backup').onclick = () => { $('bktxt').value = JSON.stringify(st); $('bkmsg').textContent = ''; $('bk').showModal(); };
$('bkcopy').onclick = async () => { try { await navigator.clipboard.writeText($('bktxt').value); $('bkmsg').textContent = 'コピーしました。'; } catch { $('bktxt').select(); $('bkmsg').textContent = '自動でコピーできませんでした。選択された文字を手でコピーしてください。'; } };
$('bkload').onclick = () => {
  let d; try { d = JSON.parse($('bktxt').value); } catch {}
  if (!Array.isArray(d?.items)) { $('bkmsg').textContent = 'バックアップの文字として読めませんでした。全体を貼り付けてください。'; return; }
  const old = st; st = clean(d); prevId = ''; save(); drawAll(); $('bk').close('no');
  note('復元しました。', () => { st = old; save(); drawAll(); });
};
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.isComposing) return;
  if (e.key === 'Escape') { halt(); return big(false); }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (view === 'talk' && /^[1-9]$/.test(e.key)) { const p = visible()[e.key - 1]; if (p) press(p); }
});

function loadVoices() { voices = synth ? synth.getVoices().map(v => v) : []; drawVoices(); }
go('talk'); drawAll(); loadVoices();
synth?.addEventListener?.('voiceschanged', loadVoices);

/* ---------- アプリとして使う ---------- */
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('inst').hidden = true;
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { $('inst').hidden = true; });
$('install').onclick = async () => { const i = installer; installer = null; $('install').hidden = true; await i?.prompt(); };
if (window === window.top && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

// Claudeの画面で新しい版に切り替わったとき、編集中の内容を戻す
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ form: $('ed').open ? { ...readForm(), id: target } : null, chain, chaining, view }));
hot?.ready?.(d => {
  if (d?.view) go(d.view);
  if (Array.isArray(d?.chain)) { chain = d.chain; chaining = !!d.chaining; drawChain(); }
  if (d?.form) openEditor(d.form, !st.items.some(p => p.id === d.form.id));
});
}
