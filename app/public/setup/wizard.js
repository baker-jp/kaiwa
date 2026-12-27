// The first start, one thing per step. It lies over the app and uses its colours. The text here is Japanese; its English is in english.js (block SETUP).
import { making } from './make.js'; import { trainer } from './train.js';
export function h(tag, a = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list' && k !== 'translate') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat(9).filter((x) => x != null && x !== false)); return e; }
export const own = (tag, a, ...kids) => h(tag, { ...a, translate: 'no' }, ...kids); // names and what an AI wrote: never translated
export const post = async (u, b, signal) => { const r = await fetch('/setupapi/' + u, b && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), signal }); if (!r.ok) throw Error(r.status); return r.json(); };
const KEY = 'kaiwa-setup', fresh = () => ({ at: 'lang', trail: [], like: [], dislike: [], yes: '', no: '', basics: { sex: 'woman', name: '' }, seed: Math.floor(Math.random() * 997), model: 'sonnet', result: null, paste: '', made: '' });
let DOTS = [['lang', '言語'], ['get', '準備'], ['ai', 'AI'], ['see', '画面'], ['mic', 'マイク'], ['voice', '声'], ['who', 'キャラクター'], ['done', '完了']], OF = { aid: 'lang', pick: 'who', why: 'who', make: 'who', meet: 'who' };
let W = null;
const styled = () => new Promise((r) => { if (document.querySelector('#su-css')) return r(); document.head.append(h('link', { id: 'su-css', rel: 'stylesheet', href: '/setup/style.css', onload: r, onerror: r })); });

export async function open(app, first) {
  if (W) return; W = {}; await styled();
  let S = fresh(); try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit */ }
  if (!first) { S.at = 'lang'; S.trail = []; } // asked for from the settings: from the start; a first start that was broken off goes on where it was
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full */ } };
  const info = await post('state').catch(() => ({ ai: false, fields: [], looks: [] })), part = (id) => info.parts?.parts.find((p) => p.id === id), missing = !!info.parts && (!part('ears').have || !part('mao').have && !app.bodies());
  DOTS = DOTS.filter(([k]) => k !== 'get' || missing); if (S.at === 'get' && !missing) S.at = 'ai';
  const top = h('div', { class: 'su-top' }), load = h('div', { class: 'su-load', role: 'status', hidden: true }), page = h('div', { class: 'su-page' }), scroll = h('div', { class: 'su-body' }, page), foot = h('div', { class: 'su-bottom' }), note = h('div', { class: 'su-toast', role: 'alert', hidden: true });
  const box = h('div', { id: 'setup', role: 'dialog', 'aria-modal': 'true', 'aria-label': '最初の設定' }, top, load, scroll, foot, note);
  let leave = [], tt, shut = false; const was = document.activeElement, under = [...document.body.children].filter((x) => !x.inert && x.tagName !== 'SCRIPT');
  const toast = (s) => { note.textContent = s; note.hidden = false; clearTimeout(tt); tt = setTimeout(() => { note.hidden = true; }, 4500); };
  const tidy = () => { for (const f of leave) f(); leave = []; };
  const close = () => { if (shut) return; shut = true; stopEye(); tidy(); make.stop(); box.remove(); for (const x of under) x.inert = false; W = null; S.at = 'lang'; S.trail = []; save(); post('done', {}).catch(() => {}); was?.focus?.(); };
  const go = (at) => { if (at !== S.at) S.trail = [...S.trail, S.at].slice(-12); S.at = at; save(); draw(true); };
  const back = () => { S.at = S.trail.pop() || 'lang'; save(); draw(true); };
  const ctx = { app, info, S: () => S, save, go, back, toast, draw: (top_) => draw(top_), at: () => S.at, leave: (f) => leave.push(f), foot: (o) => bottom(o) };
  const make = making(ctx); let known = Promise.resolve(); // the AI in use, asked again after its settings were open

  function bottom({ next = '次へ', on, off = false, hint = '', noBack = false, extra = null } = {}) {
    const i = DOTS.findIndex(([k]) => k === S.at);
    foot.replaceChildren(S.trail.length && !noBack ? h('button', { class: 'su-quiet', 'data-k': 'back', onclick: back }, '戻る') : h('span', {}), h('p', { class: 'su-hint', role: 'status' }, hint), extra || '',
      next ? h('button', { class: 'su-main', 'data-k': 'next', disabled: off, onclick: on || (() => go(DOTS[i + 1][0])) }, next) : '');
  }
  const heading = (t, lead) => [h('h1', { tabIndex: -1 }, t), lead ? h('p', { class: 'su-lead' }, lead) : ''];
  const choice = (title, sub, on, a = {}) => h('button', { class: 'su-choice' + (a.on ? ' on' : ''), 'data-k': a.k, onclick: on }, h('b', a.plain ? { translate: 'no' } : {}, title), sub ? h('small', a.plain ? { translate: 'no' } : {}, sub) : '');

  // ---- the steps
  const steps = {
    lang() {
      const set = (ui) => { app.set({ ui }); go(DOTS[1][0]); };
      page.append(...heading('メニューの言葉', '話す言葉は、どちらを選んでも日本語です。'), h('div', { class: 'su-two' }, choice('日本語', 'メニューは日本語', () => set('ja'), { plain: true, k: 'ja', on: app.cfg().ui !== 'en' }), choice('English', 'Menus in English', () => set('en'), { plain: true, k: 'en', on: app.cfg().ui === 'en' })));
      if (info.guide) {
        page.append(h('div', { class: 'su-hand' }, choice('AIに設定してもらう', 'Claude Code や Codex をお使いなら、文をひとつ渡すだけで、残りは全部やってくれます。', () => go('aid'), { k: 'aid' })));
        const t = setInterval(async () => { const r = await post('all', {}).catch(() => null); if (r?.first && r.aid.at > Date.now() - 6e5 && S.at === 'lang') go('aid'); }, 2500); ctx.leave(() => clearInterval(t)); // it has begun already: show what it does
      }
      bottom({ next: '', extra: missing ? null : h('button', { class: 'su-quiet', 'data-k': 'all', onclick: close }, 'ぜんぶ飛ばす') });
    },
    get() { // what she needs, fetched once. It goes on by itself while the other steps are done
      const card = info.pc?.card || 0, mb = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB'), fits = (p) => !p.card || card >= p.card;
      const MODEL = { ears: ['Kanaria', 'プロセッサ。話した時だけ、少し。'], more: ['ReazonSpeech k2 · NVIDIA Parakeet 110M · 3D-Speaker CAM++', 'プロセッサ。話した時だけ、少し。'], voice: ['Irodori-TTS v5', 'グラフィックボード。メモリを約4GB使います。ゲームと同時だと、重くなることがあります。'], deep: ['Cohere Transcribe 2.0', 'グラフィックボード。6GB以上のもの向け。声と一緒に使うなら、8GB以上がおすすめです。'], mao: ['Live2D', 'グラフィックボード。少しだけ。'] };
      const WHAT = { ears: ['耳', '日本語を聞き取ります。これだけは必ず要ります。'], mao: ['見本の姿「Mao」', '話す時に動く姿です。なくても話せますが、画面には何も出ません。あとで好きな Live2D に変えられます。'], voice: ['声', 'このパソコンの中で作る、自然な声です。'], more: ['もっと聞き取る耳', '英語まじりの文と、聞き取りにくい文に強くなります。あなたの声も覚えます。'], deep: ['いちばんいい耳', 'まわりがうるさくても聞き取ります。'] };
      const l = ['ears', 'mao', 'voice', 'more', 'deep'].map(part).filter(Boolean); S.want ||= Object.fromEntries(l.map((p) => [p.id, p.need || (p.id === 'deep' ? card >= 8 : !p.terms && fits(p))]));
      const sum = h('p', { class: 'su-lead', role: 'status' }), all = () => l.filter((p) => !p.have && S.want[p.id]), draw_ = () => { const n = all().reduce((a, p) => a + p.size, 0), small = info.free && info.free < n * 1.15 + 3e8; sum.textContent = small ? `空きが足りません。あと${mb(n * 1.15 + 3e8 - info.free)}空けるか、いくつか外してください。` : n ? `合わせて${mb(n)}。ダウンロードの間に、次へ進めます。` : ''; bottom({ next: n ? 'ダウンロードして次へ' : '次へ', off: !!small, on: start }); };
      const start = async () => { save(); const ids = all().map((p) => p.id); if (ids.length) { const r = await post('get', { ids, live2d: !!S.want.mao }).catch(() => ({ why: 'net' })); if (r.parts) info.parts = r; watch(); } go('ai'); };
      page.append(...heading('必要なものをダウンロードします', '一度だけです。声も耳も、このパソコンの中だけで動きます。'), h('div', { class: 'su-parts' }, l.map((p) => { const ok = fits(p), box = h('input', { type: 'checkbox', checked: p.have || (ok && S.want[p.id]), disabled: p.have || p.need || !ok, 'data-k': 'p-' + p.id, onchange: (e) => { S.want[p.id] = e.target.checked; save(); draw_(); } });
        return h('label', { class: 'su-part' + (ok ? '' : ' off') }, box, h('span', {}, h('b', {}, WHAT[p.id][0]), h('small', {}, WHAT[p.id][1]), h('small', { class: 'su-model' }, own('em', {}, MODEL[p.id][0]), h('span', {}, MODEL[p.id][1])), ok ? '' : h('small', { class: 'su-no' }, `グラフィックボードのメモリが${p.card}GB以上要ります（今は${card}GB）。${p.id === 'voice' ? 'AivisSpeech の声が使えます。' : ''}`), p.terms && !p.have ? h('small', {}, 'チェックすると、Live2D の条件に同意したことになります：', ' ', h('a', { href: p.terms[0], target: '_blank', rel: 'noreferrer' }, '素材'), ' · ', h('a', { href: p.terms[1], target: '_blank', rel: 'noreferrer' }, 'Cubism Core')) : ''), h('i', {}, p.have ? 'あります' : mb(p.size))); })), sum, info.home ? h('p', { class: 'su-small' }, h('span', {}, '保存する場所'), ' ', own('code', {}, info.home)) : '');
      draw_();
    },
    aid() { // his own AI does all of this; the page only shows what it is doing
      const text = `Set up Kaiwa on this computer for me. Read ${info.guide} first and follow it. Ask me in plain words whenever a choice is mine.`, area = own('pre', { class: 'su-code' }, text), say = h('p', { class: 'su-lead', role: 'status' }, 'まだ始まっていません。');
      page.append(...heading('AIに設定してもらう', 'Claude Code、Codex、Gemini CLI など、このパソコンで動くAIにこの文を渡してください。質問に答えるだけで終わります。'), area, h('button', { class: 'su-side', 'data-k': 'copy', onclick: async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'コピーしました'; } catch { getSelection().selectAllChildren(area); toast('文を選びました。Ctrl+C でコピーしてください。'); } } }, 'コピー'), h('h2', {}, '今の様子'), say);
      const look = async () => { const r = await post('all', {}).catch(() => null); if (!r || !say.isConnected) return; info.parts = r.parts; if (r.parts.on) watch(); if (r.aid.at) { say.replaceChildren(own('span', {}, r.aid.text || '…')); } if (!r.first) { S.at = 'done'; save(); if (needs2d()) return location.reload(); draw(true); } }; look(); const t = setInterval(look, 1500); ctx.leave(() => clearInterval(t));
      bottom({ next: '' });
    },
    ai() { // Claude by the plan he has, a key of another service, or one that runs on this computer
      const how = S.brain ||= !info.use || info.use === 'claude' ? 'claude' : 'other', pick = (k) => { S.brain = k; save(); draw(); };
      page.append(...heading('どのAIで考えますか', '相手の頭になるAIです。あとで設定から変えられます。'), h('div', { class: 'su-two' }, choice('Claude のプランで', 'Claude Pro や Max の月額だけで話せます。キーは要りません。', () => pick('claude'), { k: 'claude', on: how === 'claude' }), choice('ほかのAIで', 'ChatGPT のプラン、OpenAI、Gemini、OpenRouter などのキー。または、このパソコンの中で動く無料のAI。', () => pick('other'), { k: 'other', on: how === 'other' })));
      if (how === 'other') { page.append(h('div', { class: 'su-panel su-brain' }, app.brain())); ctx.leave(() => { known = post('state').then((r) => { info.ai = r.ai; info.use = r.use; }, () => {}); }); return bottom({ hint: '「これにする」を押してから、次へ進んでください。' }); }
      const say = h('div', { class: 'su-state', role: 'status' }), WHY = { none: 'Claude Code がまだありません。Claude のプランで話すための、公式の小さなプログラムです。', auth: 'Claude にサインインしていません。', net: '返事がありません。インターネットを確かめてから、もう一度試してください。', limit: '使える量を使い切っています。時間をおいてから、もう一度試してください。', fail: 'AIから返事がありませんでした。もう一度試してください。' }; let turn = 0;
      const check = async (quiet) => { const my = ++turn;
        if (!quiet) { say.className = 'su-state wait'; say.replaceChildren(h('p', {}, '確かめています…')); }
        await known; if (info.use && info.use !== 'claude') { await app.claude(); info.use = 'claude'; } let r; try { r = await post('check', {}); } catch { r = { why: 'fail' }; }
        if (!say.isConnected || my !== turn) return; info.ai = r.ok || r.why === 'limit'; if (quiet && r.why === quiet) return wait(quiet);
        const act = { none: ['install', 'Claude Code を入れる'], auth: ['login', 'サインインする'] }[r.why];
        say.className = 'su-state ' + (r.ok ? 'ok' : 'no'); say.replaceChildren(h('p', {}, r.ok ? 'つながっています。' : WHY[r.why] || WHY.fail), r.ok ? '' : h('div', { class: 'su-ln' }, act ? h('button', { class: 'su-side', 'data-k': act[0], onclick: async () => { const x = await post('claude', { do: act[0] }).catch(() => ({})); if (!x.ok) return toast('開けませんでした。claude.com/claude-code から入れてください。'); say.querySelector('p').textContent = act[0] === 'install' ? '黒い窓が開きました。終わったら、ここが自動で変わります。' : 'ブラウザでサインインしてください。終わったら、ここが自動で変わります。'; wait(r.why); } }, act[1]) : '', h('button', { class: 'su-side', 'data-k': 'again', onclick: () => check() }, 'もう一度確かめる')));
      };
      const wait = (why) => { clearTimeout(ctx.t); ctx.t = setTimeout(async () => { if (!say.isConnected) return; if (why === 'none' && !(await post('state').catch(() => ({}))).ai) return wait(why); check(why); }, 4000); }; ctx.leave(() => clearTimeout(ctx.t));
      page.append(say); bottom(); check();
    },
    see() { // nothing is sent before this is answered: a fresh program starts with "no"
      const on = app.cfg().sight === true, pick = (v) => { app.set({ sight: v }); S.saw = true; save(); draw(); };
      page.append(...heading('画面を見てもいいですか', '選ぶのは今だけではありません。設定の「パソコン」で、いつでも変えられます。'), h('div', { class: 'su-two' },
        choice('見ないで、話すだけ', '写真は一枚もAIに送りません。声の指示は、そのまま使えます。', () => pick(false), { k: 'blind', on: S.saw && !on }), choice('見てもいい', '「これ見て」と言えば、一緒に見られます。', () => pick(true), { k: 'sight', on })),
        h('div', { class: 'su-panel' }, h('b', {}, '何が送られますか'), h('p', {}, '見てもいい時は、「これ見て」と言った時、画面を見せている間、パソコンの作業を頼んだ時に、写真を撮ってAIに送ることがあります。写っている物は全部送られます。'), h('p', {}, 'どちらでも、話した言葉は文字になってAIに届きます。「パソコンの操作」や「していることに気づく」を使う間は、窓の名前や文字も届くことがあります。どちらも設定で切れます。'), h('p', {}, '声の録音は、このパソコンから出ません。')));
      bottom({ next: '次へ', hint: S.saw ? '' : '選ばなければ、見ません。' });
    },
    mic() {
      const sel = h('select', { 'aria-label': 'マイク', onchange: (e) => { try { localStorage.setItem('in', e.target.value); } catch { /* kept for now */ } listen(); app.remic(); } }, h('option', { value: '' }, '自動で選ぶ'));
      const bar = h('i'), meter = h('div', { class: 'su-meter', role: 'meter', 'aria-label': '声の大きさ', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, bar), say = h('p', { class: 'su-lead', role: 'status' });
      let stop = null, turn = 0, peak = 0, filled = false;
      const fill = async () => { const l = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audioinput' && d.deviceId && d.label && !/^(?:default|communications)$/.test(d.deviceId)); if (filled || !l.length) return; filled = true; for (const d of l) sel.append(own('option', { value: d.deviceId, selected: d.deviceId === localStorage.getItem('in') }, d.label)); };
      const listen = async () => {
        const my = ++turn; stop?.(); stop = null; say.textContent = '話してみてください。線が動けば大丈夫です。';
        try {
          const close_ = await app.capture((data) => { const a = new Int16Array(data); let s = 0; for (let i = 0; i < a.length; i += 2) s += a[i] * a[i]; const v = Math.min(100, Math.round(Math.sqrt(s / (a.length / 2)) / 45)); bar.style.width = v + '%'; meter.setAttribute('aria-valuenow', v); if (v > 12 && ++peak === 4) say.textContent = '聞こえています。'; });
          if (my !== turn) return close_(); stop = close_; peak = 0; fill();
        } catch (e) { if (my !== turn) return; say.textContent = e.name === 'NotFoundError' ? 'マイクが見つかりません。つないでから、もう一度この画面を開いてください。文字だけでも話せます。' : 'マイクが使えません。Windows の設定で、マイクを許可してください。文字だけでも話せます。'; }
      };
      ctx.leave(() => { turn++; stop?.(); stop = null; });
      page.append(...heading('マイク'), sel, meter, say); bottom(); listen();
    },
    voice() {
      const more_ = h('div', { class: 'su-voices', role: 'group' }), others = h('details', { hidden: true }, h('summary', {}, 'ほかの声のエンジン（AivisSpeech）'), h('p', { class: 'su-small' }, 'グラフィックボードが弱いパソコン向けです。'), more_);
      const list = h('div', { class: 'su-voices', role: 'group', 'aria-label': '声' }), say = h('p', { class: 'su-lead', role: 'status' }, '押すと、ひとこと聞けます。'); let chosen = null, drawn = '';
      const paint = () => {
        const v = app.voices(); if (!v) return;
        const at = chosen ?? v.now, key = JSON.stringify([v.list.length, at]); if (key !== drawn) { drawn = key; const focused = document.activeElement?.dataset?.v;
          const iro = v.list.filter((p) => p.iro), rest = v.list.filter((p) => !p.iro), say_ = (p) => { const id = (p.styles.find((s) => s.id === at) || p.styles[0]).id, on = p.styles.some((s) => s.id === at); return own('button', { class: 'su-say' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-v': String(id), onclick: () => pick(id) }, p.name); }; list.replaceChildren(...(iro.length ? iro : rest).map(say_)); others.hidden = !iro.length || !rest.length; more_.replaceChildren(...rest.map(say_));
          if (focused) page.querySelector(`[data-v="${CSS.escape(focused)}"]`)?.focus(); }
        if (!v.list.length && info.parts?.on && info.parts.l.includes('voice')) say.textContent = '声をダウンロードしています。終わると、ここに並びます。先に進んでも大丈夫です。'; else if (!v.list.length && !part('voice')?.have) say.replaceChildren('声がまだありません。', h('a', { href: 'https://aivis-project.com/', target: '_blank', rel: 'noreferrer' }, 'AivisSpeech'), ' は無料で、ふつうのパソコンでも動きます。入れてから Kaiwa を開き直すと、ここに並びます。'); else say.textContent = !v.list.length ? '声がまだありません。あとで設定から選べます。' : app.st().voice === 'loading' ? '声を準備中です。少し待ってください。' : '押すと、ひとこと聞けます。';
      };
      const pick = (id) => { app.audio(); const same = id === (chosen ?? app.voices()?.now); chosen = id; if (same) post('hear', {}).catch(() => {}); else app.set({ voice: id }); paint(); };
      const mine = h('details', {}, h('summary', {}, '自分の声を作る'), trainer((id) => { chosen = id; app.set({ voice: id }); app.send({ t: 'voices' }); paint(); })); page.append(...heading('声'), say, list, mine, others); bottom(); if (!app.voices()) say.textContent = '声を読みこんでいます…'; app.send({ t: 'voices' }); paint(); const t = setInterval(paint, 400), again = setInterval(() => { if (!app.voices()?.list.length) app.send({ t: 'voices' }); }, 5000); ctx.leave(() => { clearInterval(t); clearInterval(again); });
    },
    who() {
      const name = app.cfg().card?.name || 'ハル', hers = name === 'ハル';
      page.append(...heading('話す相手'), h('div', { class: 'su-two' }, choice(hers ? 'ハルのままにする' : '今のキャラクターのままにする', hers ? 'まじめな声で、変なことを言う' : name, () => { S.made = ''; go('done'); }, { k: 'keep' }), choice('キャラクターを作る', '好きな人、苦手な人を選ぶと、AIが新しい一人を作ります', () => go('pick'), { k: 'make' })));
      if (S.result) page.append(h('button', { class: 'su-link', 'data-k': 'last', onclick: () => go('meet') }, '前に作った人を見る'));
      bottom({ next: '飛ばす', on: () => { S.made = ''; go('done'); } });
    },
    done() {
      if (info.parts?.on && !part('ears').have) { page.append(...heading('もう少しです', '耳のダウンロードが終わると、電話できます。')); bottom({ next: '' }); const t = setInterval(() => { if (part('ears').have || !info.parts.on) draw(); }, 500); return ctx.leave(() => clearInterval(t)); }
      page.append(...heading('準備ができました', S.made ? '新しい人と話せます。' : 'いつでも話しかけてください。'), S.made ? own('p', { class: 'su-name' }, S.made) : '', h('p', { class: 'su-lead' }, 'この設定は、「設定」の「AIと使用量」からもう一度開けます。'));
      bottom({ next: '電話する', off: !!info.parts && !part('ears').have, hint: info.parts && !part('ears').have ? '耳がまだありません。文字なら話せます。' : '', on: () => { app.audio(); close(); app.call(); }, extra: h('button', { class: 'su-side', 'data-k': 'close', onclick: close }, 'とじる') });
    },
    ...make.steps,
  };

  /* The bar on top while things are being fetched. The character needs a fresh page once: it opens where he was. */
  const PART = { ears: '耳', more: '耳', deep: '耳', voice: '声', mao: '姿' }, needs2d = () => !!part('mao')?.have && !!window.Live2DCubismCore?.none; let eye = null;
  function watch() { if (eye || shut) return; const one = async () => { const p = await post('parts', {}).catch(() => null); if (shut) return stopEye(); if (!p) return; info.parts = p; load.hidden = !p.on && !p.why; const n = p.all ? Math.min(100, Math.floor(p.got / p.all * 100)) : 0;
    if (p.why && !p.on) { load.className = 'su-load bad'; load.replaceChildren(h('span', {}, { full: 'ディスクの空きが足りません。', net: 'インターネットが切れました。続きからやり直せます。' }[p.why] || 'ダウンロードが止まりました。続きからやり直せます。'), h('button', { class: 'su-side', 'data-k': 'more', onclick: async () => { const ids = p.parts.filter((x) => !x.have && S.want?.[x.id]).map((x) => x.id); load.hidden = true; info.parts = await post('get', { ids, live2d: !!S.want?.mao }).catch(() => p); watch(); } }, '続ける')); return stopEye(); }
    load.className = 'su-load'; load.replaceChildren(h('span', {}, `ダウンロード中：${PART[p.now] || ''}`), h('i', {}, h('b', { style: `width:${n}%` })), h('span', { translate: 'no' }, n + '%')); if (needs2d() && S.at !== 'get' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { save(); location.reload(); } if (!p.on) stopEye(); }; eye = setInterval(one, 700); one(); }
  const stopEye = () => { clearInterval(eye); eye = null; }; if (info.parts?.on || info.parts?.why) watch(); else if (missing && S.want && S.at !== 'lang' && S.at !== 'get') { const ids = info.parts.parts.filter((x) => !x.have && S.want[x.id]).map((x) => x.id); /* it was closed in the middle */ if (ids.length) post('get', { ids, live2d: !!S.want.mao }).then(() => watch()).catch(() => {}); }

  let shown = '';
  function draw(moved) {
    if (shut) return; const y = scroll.scrollTop; tidy(); page.replaceChildren(); page.className = 'su-page su-' + S.at; if (!steps[S.at] || (S.at === 'meet' && !S.result)) S.at = 'who';
    const i = DOTS.findIndex(([k]) => k === (OF[S.at] || S.at));
    top.replaceChildren(h('ol', { class: 'su-dots', 'aria-label': '最初の設定' }, DOTS.map(([, t], n) => h('li', { class: n === i ? 'on' : n < i ? 'was' : '', 'aria-current': n === i ? 'step' : null }, h('span', {}, t)))), h('button', { class: 'su-quiet', 'data-k': 'later', onclick: close }, S.at === 'done' ? 'とじる' : 'あとで'));
    steps[S.at](); scroll.scrollTop = moved ? 0 : y; if (moved || shown !== S.at) page.querySelector('h1')?.focus({ preventScroll: true }); shown = S.at;
  }
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) close(); });
  for (const x of under) x.inert = true; document.body.append(box); draw(true);
}
