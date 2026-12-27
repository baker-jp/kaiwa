'use strict';
// How she says a line, beyond the mood: little sounds and ways of speaking that she writes into it herself, as [giggle] or [whisper]. In the line each one becomes a single invisible character, so what is shown, kept and searched stays plain; the voice turns them into the engine's own tags.
const SOUND = { giggle: 'soft breathy giggle', laugh: 'laughing', sigh: 'long breathy sigh', gasp: 'sharp gasp', pause: 'pause', breath: 'soft inhalation', hum: 'drawn-out thinking hum', yawn: 'long breathy yawn', sniff: 'sniffle', scoff: 'breathy scoff', groan: 'exasperated groan' };
const WAY = { // [words in front, tag around]. They hold until the end of the answer or the next one
  whisper: ['hushed, breathy', 'whisper'], gentle: ['gentle, reassuring, tender', 'soft'], excited: ['excited, energetic, high-pitched', 'fast'], sleepy: ['sleepy, drowsy, mumbled', 'slow'], pout: ['pouting, playfully whiny'], smug: ['playfully smug, teasing'], flustered: ['flustered, defensive, stammering'], cry: ['tearful, trembling'], shout: ['shouting, animated', 'forceful'], panic: ['panicked, breathless', 'fast'], deadpan: ['deadpan, dry, flat'], sweet: ['coaxing, affectionate, sweet'], slow: ['', 'slow'], fast: ['', 'fast'], normal: null };
const ALL = [...Object.keys(SOUND), ...Object.keys(WAY)], AT = 0xE100, IN = '\uE180', OUT = '\uE181', ch = (k) => String.fromCharCode(AT + ALL.indexOf(k)), of = (c) => ALL[c.charCodeAt(0) - AT], ANY = /[\uE100-\uE1FF]/g;
const bare = (t) => String(t).replace(ANY, '');
const mark = (t) => String(t).replace(/[（(](?:笑|笑い|くすくす)[）)]/g, ch('laugh')).replace(/[（(]ため息[）)]/g, ch('sigh')).replace(/\[\s*\/[^\]]*\]/g, ch('normal')).replace(/\[\s*([a-z]+)[^\]]*\]/gi, (_, k) => (ALL.includes(k = k.toLowerCase()) ? ch(k) : '')).replace(/\[[^\[\]]*\]/g, '').replace(/\[[^\]]*$/, '').replace(/[*＊]([^*＊]{1,14})[*＊]/g, IN + '$1' + OUT);
function split(t) { let ja = ''; const marks = []; for (const c of String(t)) if (/[\uE100-\uE1FF]/.test(c)) marks.push([ja.length, c]); else ja += c; return { ja, marks }; }
// the piece p of the line that starts at a, with its marks back in place; end: nothing comes after it
function weave(p, a, marks, end) { if (!marks?.length) return p; let o = '', i = 0; const b = a + p.length; for (const [n, c] of marks) { if (n < a || n > b || (n === b && !end && c !== OUT) || (n === a && a && c === OUT)) continue; o += p.slice(i, n - a) + c; i = n - a; } return o + p.slice(i); }
const wayAt = (a, marks) => { let w = null; for (const [n, c] of marks || []) if (n < a) { const k = of(c); if (k in WAY) w = k === 'normal' ? null : k; } return w; };
/* mood: words for her look; way: what is still going on from the phrase before; go: this phrase continues one with the same mood, which need not be said again */
function tags(t, mood, way, go) {
  let o = '', w = way, said = false, open = '', first; const start = () => { const x = w && WAY[w]; if (x?.[1]) { o += `<${x[1]}>`; open = `</${x[1]}>`; } if (!go || w !== way) o += `[${x?.[0] || mood}]`; said = true; if (first === undefined) first = w; }, shut = () => { o += open; open = ''; };
  for (const c of String(t)) { const k = c >= '\uE100' && c < '\uE180' ? of(c) : null; if (c === IN) { if (!said) start(); o += '<emphasis>'; } else if (c === OUT) o += (o.match(/<emphasis>/g) || []).length > (o.match(/<\/emphasis>/g) || []).length ? '</emphasis>' : ''; else if (k in SOUND) o += `[${SOUND[k]}]`; else if (k in WAY) { const n = k === 'normal' ? null : k; if (n !== w) { const n1 = (o.match(/<emphasis>/g) || []).length - (o.match(/<\/emphasis>/g) || []).length; if (n1 > 0) o += '</emphasis>'; shut(); w = n; said = false; go = false; } } else { if (!said) start(); o += c; } }
  shut(); const e = (o.match(/<emphasis>/g) || []).length - (o.match(/<\/emphasis>/g) || []).length; if (e > 0) o += '</emphasis>'; return { text: e < 0 ? o.replace('</emphasis>', '') : o, way: w, first: first === undefined ? way : first };
}
const HOW = `
# 声の演技
せりふの中に、下の英語のしるしを書くと、声がその通りになる（画面には出ない。「英字や記号は書かない」の例外はこれだけ）。
その場所で出る音：[giggle] くすっ、[laugh] 笑い、[sigh] ため息、[gasp] 息をのむ、[pause] 間、[breath] 息つぎ、[hum] 考える声、[yawn] あくび、[sniff] 鼻をすする、[scoff] 鼻で笑う、[groan] うめく
そこから先の話し方：[whisper] ひそひそ、[gentle] やさしく、[excited] 興奮、[sleepy] 眠そう、[pout] すねる、[smug] 得意げ、[flustered] しどろもどろ、[cry] 泣きそう、[shout] 叫ぶ、[panic] あせる、[deadpan] 棒読み、[sweet] 甘える、[normal] で元に戻る
強く言う言葉は *絶対* のように囲む。
- 気持ちが本当に動いた時に、一つか二つ。何もない返事の方が多い。同じ物を続けて使わない。
- 声で遊ぶ：秘密は [whisper]、もったいぶる時は [pause]、わざと [deadpan] でボケる。
例：tease|[giggle]それ、*三回目*だよ？
例：shy|[whisper]あのね、[pause]実は私も同じことした。
`;
module.exports = { SOUND, WAY, HOW, mark, split, weave, wayAt, tags, bare, ch };
