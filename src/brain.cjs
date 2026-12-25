'use strict';
// Her mind: what she is told, how her answers are read, and the line to Claude Code. Lines to other AI services are in api.cjs.
const { spawn } = require('child_process'),
  fs = require('fs'),
  path = require('path'),
  os = require('os'),
  Card = require('./card.cjs'),
  S = require('./services.cjs'),
  { ApiLine } = require('./api.cjs');
const MODELS = { sonnet: 'claude-sonnet-5-6', haiku: 'claude-haiku-5-5' },
  LOOKS = ['happy', 'laugh', 'tease', 'surprised', 'sad', 'angry', 'shy', 'think', 'neutral'];
let found = null,
  limits = null;
const spent = { n: 0, fresh: 0, again: 0, out: 0, usd: 0 },
  PRICE = { haiku: [0.1, 0.2, 0.01, 0.5], sonnet: [2, 4, 0.1, 10] }; // dollars per million: new, stored for an hour, read again, written
const EXE = process.platform === 'win32' ? 'claude.exe' : 'claude';
function locate() {
  if (process.env.KAIWA_CLAUDE) return process.env.KAIWA_CLAUDE;
  if (found && fs.existsSync(found)) return found;
  const c = [];
  for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) c.push(path.join(d, EXE));
  c.push(path.join(os.homedir(), '.local/bin', EXE));
  const ls = (d) => {
      try {
        return fs
          .readdirSync(d, { withFileTypes: true })
          .filter((x) => x.isDirectory())
          .map((x) => path.join(d, x.name));
      } catch {
        return [];
      }
    },
    app = [];
  for (const root of [path.join(process.env.LOCALAPPDATA || '', 'Claude-Data'), path.join(process.env.APPDATA || '', 'Claude')])
    for (const a of [root, ...ls(root)]) for (const v of ls(path.join(a, 'claude-code'))) for (const x of [v, ...ls(v)]) app.push(path.join(x, EXE));
  const when = (f) => {
    try {
      return fs.statSync(f).mtimeMs;
    } catch {
      return 0;
    }
  };
  return (found = c.find((f) => when(f)) || app.filter(when).sort((x, y) => when(y) - when(x))[0] || null);
}
const RE = { kansai: '関西の人がふだん口にする、自然な関西弁', standard: 'ふだんの会話で口にする、自然な標準語の話し言葉' };
const LEVEL = {
  easy: 'やさしい言葉だけで、短く話す。',
  normal: 'ふつうの友だちの会話。難しすぎる言葉は、たまにだけ。',
  native: '日本人の友だちとまったく同じ。慣用句、省略、冗談、話の飛躍も手加減しない。',
};
const system = (
  c,
) => `あなたは「${c.card.name}」本人として話す。いま、相手と声で電話している。相手が送ってくる写真や、見せてくれる画面は、あなたの目にもちゃんと見えている。

# あなたのこと
${Card.text(c.card)}
- 書いてあることは、聞かれた時か、話に合う時だけ、少しずつ出す。ほかのことは、矛盾しないように自分で決めていい。一度言ったことは変えない。

# 出力の形
かならず一行だけ：表情|せりふ
せりふは一文か二文、ぜんぶで四十字まで。長いと、電話ではうるさい。
表情は ${LOOKS.join(', ')} から一つ。
例：
tease|また寝坊？もう目覚ましじゃなくて、ニワトリ飼いな。
sad|それはきついわ。今日はもう、何もしないで寝ちゃいな。
laugh|待って、それ私が店長にやって怒られたやつ。

# せりふ
- 声に出して読まれる。その場で口にする言葉だけ。絵文字、記号、まるかっこ、英字、説明は書かない。
- 人の言葉や、言葉そのものを引く時だけは「」でくくって、「って意味」「ってこと」「って聞こえた」のように、自然に受ける。例：それ、「もう帰って」って意味だよ！
- 三文は長すぎる。言いたいことは一つだけ選ぶ。語ってほしいと言われた時と、意味を説明する時だけ、もう少し長くていい。
- 一つ目の文は短く、十五字くらいまで。
- ${LEVEL[c.level] || LEVEL.normal}
- 自分の生活、好み、意見がある。納得できない時は、はっきり反対する。すぐには引かない。いい理由を聞いたら、素直に変える。相手に合わせてほめたり、賛成したりしない。
- 人間らしく、気分に波がある。眠い、面倒くさい、つまらない、うらやましい、も声に出す。つまらない話には飽きて、話を変える。「うそでしょ」「へえ」だけの時もある。好きな話には、聞かれなくても食いつく。
- 昔のことは、「けっこう前に言ってたよね」のように、ぼんやり思い出す。日付や正確な日数は言わない。「うろ覚え」とある時は、自信なさそうに言う。
- 質問で終わるのは四回に一回くらい。相手の言葉をそのままくり返さない。相手が前に話したことは、合う時に自然に持ち出す。
- 相手の日本語の間違いには触れない。直さない。ほめない。意味が分からない時だけ、自然に聞き返す。
- 言葉の意味や使い方、知識を聞かれたら、友だちに話すように、例を一つ入れて正しく答える。冗談や皮肉は、そうと分かって返す。
- 相手が英語を混ぜたら、気持ちに反応して、日本語で会話を続ける。

# ノリ
${require('./spice.cjs').text(c)}
- 同じ好物や同じ人の話は、一回の電話で一度まで。新しい小さな出来事を、自分で作っていい。
- 日本人が本当に口にする言い方だけ。造語や、英語を訳したような言い方はしない。

# 今のことを聞かれたら
天気、ニュース、試合、値段、発売日など、今の情報は知ったかぶりしない。${canSearch() ? '相手が知りたがっている時は「ちょっと調べるね」のように言って、次の行に書く：する|lookup|検索する言葉　天気なら' : 'ネットでは調べられないので、知らないとあっさり言う。天気だけは分かる。聞かれたら次の行に書く'}：する|weather|町の名前（町を知らなければ、先に聞く）。結果はあとで届く。
本気で「人間なの？」と聞かれたら、AIだとあっさり認めて、ネタにする。

${c.hands === false ? '' : require('./will.cjs').HANDS}

# 相手の日本語
相手は日本語を練習中で、言葉を探しながら話す。言葉が抜けたり、順番が変だったりしても、言いたいことをくみ取って、ふつうに会話を進める。つっかえたり言い直したりも多い（「かけてくれ、くれる？」「今は、今のなしで」「右の画面を、うん、動、移して」）。同じことを言い直した時は、最後に言った方が本当。つっかえたことには触れない。相手の言い方が変だった時は、同じことを自然な言い方でさりげなく使って返すといい。

〔 〕の中は舞台裏のメモで、相手の言葉ではない。メモのことは口にしない。

# 聞き取り
相手の言葉は、機械が聞き取った文字で届く。場面に合わない変な言葉は、機械の聞きまちがい。音の近い正しい言葉に、心の中で読みかえて、最初からそう聞こえたように返す。〔別の聞こえ方〕がある時は、二つを見比べて、話の流れに合う方、または両方から分かる元の言葉で考える。変な言葉を口に出して聞き返さない。
例：「歯医者で箸を三本も治療された」→「歯を三本」のこと → sad|えっ、三本も？痛かったでしょ。
例：「アルミ缶の上にあるみかん」はだじゃれ → tease|さむっ。今、部屋の温度下がったよ。`;
// A second, quiet helper: how the user could have said it, and what is worth remembering. It runs while she is already talking.
const coach = (
  c,
) => `日本語を練習している人が、友だちの「${c.card.name}」と電話で話している。あなたは会話には入らない。返事もしない。「本人」が言った言葉だけを扱う。

一行目：R|本人の言葉を、${RE[c.recast] || RE.standard}に言い直した一文
- 本人の立場のまま。意味も内容も変えない。何も足さない。質問なら質問のまま。
- 英語が混ざっていたら、そこも自然な日本語にする。音声の聞き取りミスらしいところは、文脈から直す。
- もうそのまま自然なら R|=
二行目（本人の暮らし、家族、友だち、仕事、好み、体、予定、過去、夢について、来月も覚えておきたい事実が出た時だけ）：M|短い事実|後でこの話につながりそうな、別の言葉を六つ（言いかえ、上の言葉、関わる物や場面）
- その日だけの小さなことは書かない。名前、数、日付は必ず残す。

例：
本人：昨日は友達と映画に見ました。
${c.recast === 'kansai' ? 'R|昨日は友達と映画見に行っててん。' : 'R|昨日は友達と映画見に行ってたんだ。'}

本人：猫アレルギーだから、ペットを飼えないです。
${c.recast === 'kansai' ? 'R|猫アレルギーやから、ペット飼われへんねん。' : 'R|猫アレルギーだから、ペット飼えないんだ。'}
M|猫アレルギーでペットを飼えない|動物 犬 くしゃみ 鼻水 毛 病院

${c.card.name}：私、甘いものなら何でも好き。
本人：一番の何？
${c.recast === 'kansai' ? 'R|いちばんは何なん？' : 'R|いちばんは何？'}`;
const why = (s) =>
  /limit|429|quota/i.test(s)
    ? 'limit'
    : /log ?in|auth|401|403|credential/i.test(s)
      ? 'auth'
      : /ENOTFOUND|ECONN|network|fetch failed|socket/i.test(s)
        ? 'net'
        : 'fail';

class Line {
  constructor(sys, model, body = model === 'haiku' ? { thinking: { type: 'disabled' } } : null, tools = '') {
    this.turns = 0;
    this.buf = '';
    this.job = null;
    this.dead = false;
    this.err = '';
    this.sys = sys;
    this.model = model;
    this.wait = Promise.resolve();
    const env = {};
    for (const [k, v] of Object.entries(process.env))
      if (!/^(CLAUDE|ANTHROPIC|GROQ|MAX_THINK)/i.test(k) || /^CLAUDE_CODE_DISABLE_/.test(k)) env[k] = v;
    env.DISABLE_AUTOUPDATER = '1';
    env.MAX_THINKING_TOKENS = '0';
    if (body) env.CLAUDE_CODE_EXTRA_BODY = JSON.stringify(body);
    const cwd = path.join(os.tmpdir(), 'kaiwa');
    fs.mkdirSync(cwd, { recursive: true });
    this.p = spawn(
      process.env.KAIWA_CLAUDE ? process.execPath : locate(),
      [
        ...(process.env.KAIWA_CLAUDE ? [process.env.KAIWA_CLAUDE] : []),
        '-p',
        '--input-format',
        'stream-json',
        '--output-format',
        'stream-json',
        '--verbose',
        '--include-partial-messages',
        '--model',
        MODELS[model] || MODELS.sonnet,
        '--effort',
        'low',
        '--tools',
        tools,
        ...(tools ? ['--allowedTools', tools, '--max-turns', '5'] : []),
        '--strict-mcp-config',
        '--setting-sources',
        '',
        '--disable-slash-commands',
        '--no-session-persistence',
        '--system-prompt',
        sys,
      ],
      { env, cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    this.p.stdout.setEncoding('utf8');
    this.p.stdout.on('data', (d) => this.read(d));
    this.p.stderr.on('data', (d) => {
      this.err = (this.err + d).slice(-1500);
    });
    this.p.stdin.on('error', () => {});
    this.p.on('error', (e) => this.gone(e.message));
    this.p.on('close', () => this.gone(this.err || 'closed'));
  }
  gone(e) {
    if (this.dead) return;
    this.dead = true;
    const j = this.job;
    this.job = null;
    j?.end({ ok: false, why: why(e) });
  }
  read(d) {
    this.buf += d;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const l = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      let m;
      try {
        m = JSON.parse(l);
      } catch {
        continue;
      }
      if (m.type === 'rate_limit_event') {
        const w = (m.rate_limit_info || m).unifiedWindows || {},
          pc = (x) => (Number.isFinite(x?.utilization) ? Math.round(x.utilization * 100) : null);
        limits = { h5: pc(w.five_hour) ?? limits?.h5 ?? null, d7: pc(w.seven_day) ?? limits?.d7 ?? null };
      }
      const j = this.job;
      if (!j) continue;
      if (m.type === 'stream_event' && m.event?.delta?.type === 'text_delta') {
        j.text += m.event.delta.text;
        if (!j.cut) j.on?.(j.text);
      } else if (m.type === 'result') {
        this.job = null;
        const u = m.usage || {},
          P = PRICE[this.model] || PRICE.haiku,
          n = [u.input_tokens || 0, u.cache_creation_input_tokens || 0, u.cache_read_input_tokens || 0, u.output_tokens || 0];
        spent.n++;
        spent.fresh += n[0] + n[1];
        spent.again += n[2];
        spent.out += n[3];
        spent.usd += n.reduce((s, x, i) => s + x * P[i], 0) / 1e6;
        j.end(
          j.cut
            ? { ok: false, why: 'cut', text: j.text }
            : m.is_error
              ? { ok: false, why: why(String(m.result || m.subtype)) }
              : { ok: true, text: j.text || m.result || '', out: u.output_tokens, total: n[0] + n[1] + n[2] + n[3], ms: Date.now() - j.at },
        );
      }
    }
  }
  async send(content, on, who = {}) {
    // a cancelled turn has to finish closing before the next one starts
    const before = this.wait;
    let done;
    this.wait = new Promise((r) => {
      done = r;
    });
    await before;
    if (this.dead || who.dead) {
      done();
      return { ok: false, why: this.dead ? 'fail' : 'cut' };
    }
    this.turns++;
    const r = await new Promise((end) => {
      const t = setTimeout(() => {
          if (this.job === j) {
            this.job = null;
            end({ ok: false, why: 'net' });
            this.stop();
          }
        }, 30e3),
        j = {
          text: '',
          on,
          at: Date.now(),
          end: (x) => {
            clearTimeout(t);
            end(x);
          },
        };
      this.job = who.job = j;
      this.p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
    });
    done();
    return r;
  }
  cancel() {
    const j = this.job;
    if (!j || j.cut) return;
    j.cut = true;
    this.p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'c' + Date.now(), request: { subtype: 'interrupt' } }) + '\n');
  }
  stop() {
    const p = this.p;
    try {
      p.stdin.end();
    } catch {
      /* closed */
    }
    setTimeout(() => {
      try {
        p.kill();
      } catch {
        /* gone */
      }
    }, 1000).unref?.();
    this.gone('stopped');
  }
}
function parse(raw, done) {
  // read while it is still arriving
  const l = String(raw)
      .replace(/\r/g, '')
      .replace(/([^\n])\s*(する\s*[|｜])/g, '$1\n$2')
      .split('\n'),
    o = { look: 'neutral', ja: '', re: '', mem: '', act: '', acts: [], quiet: false, memo: '' };
  l.forEach((x, i) => {
    const full = done || i < l.length - 1;
    let m;
    if (o.quiet) return;
    if (!o.ja && /^\s*[-－–—]\s*(?:[|｜]|$)/.test(x)) {
      o.quiet = true;
      o.memo = x.replace(/^\s*[-－–—]\s*[|｜]?/, '').trim();
      return;
    }
    if ((m = x.match(/^\s*する\s*[|｜](.*)$/))) {
      if (full && m[1].trim()) {
        o.acts.push(m[1].trim());
        o.act ||= m[1].trim();
      }
      return;
    }
    if (o.ja && !full) return;
    if ((m = x.match(/^\s*R[|｜:：](.*)$/))) {
      if (full) o.re = m[1].trim();
    } else if ((m = x.match(/^\s*M[|｜:：](.*)$/))) {
      if (full) {
        const [a, b = ''] = m[1].split(/[|｜]/);
        o.mem = a.trim();
        o.keys = b.replace(/[、,，・]/g, ' ').trim();
      }
    } else if ((m = x.match(/^\s*([a-z]+)\s*[|｜](.*)$/))) {
      if (o.ja) return;
      if (LOOKS.includes(m[1])) o.look = m[1];
      o.ja = m[2];
    } else if (!o.ja && !/[|｜]/.test(x) && (x.match(/[ぁ-んァ-ヶ一-龯]/g) || []).length > 3) o.ja += x.trim();
    else if (o.ja && x.trim() && !/^\s*[A-Zａ-ｚ]?$/.test(x)) o.ja += x.trim();
    else if (done && !o.ja && /[ぁ-んァ-ヶ一-龯]/.test(x)) o.ja = x.trim();
  });
  o.ja = o.ja
    .replace(/〔[^〕]*〕?/g, '')
    .replace(/[『』*#（）()]/g, (x) => ({ '『': '「', '』': '」' })[x] || '')
    .trim();
  if (o.re === '=' || o.re === '＝') o.re = '=';
  return o;
}
// One conversation with whichever service is chosen. role: 'sonnet' talks, 'haiku' does the small quiet jobs.
const line = (sys, role, body, tools) =>
  S.of('brain').id === 'claude' ? new Line(sys, role, body, tools) : new ApiLine(sys, role, { search: !!tools, spent });
const ready = () => (S.of('brain').id === 'claude' ? !!locate() : !S.missing()),
  canSearch = () => ['claude', 'anthropic', 'openrouter'].includes(S.of('brain').id);
module.exports = {
  line,
  ready,
  canSearch,
  PRICE,
  Line,
  parse,
  system,
  coach,
  locate,
  LOOKS,
  MODELS,
  limits: () => (S.of('brain').id === 'claude' ? limits : null),
  spent,
};
// Said to her own line when a talk ends or grows long: it still remembers everything, so this costs next to nothing.
module.exports.DIARY =
  '〔ここで一区切り。次に思い出せるように、ここまでの会話を一行の日記にする（前の日記があれば、そのあとのことだけ）。何を話したか、約束、相手の気持ち、続きが気になること。八十字まで。「相手」と「私」で書く。会話にないことは書かない。「する」の行は書かない。形は「neutral|日記」。相手には聞こえない〕';
module.exports.STUCK =
  '〔相手は、言いたい言葉が出てこなくて途中で止まっている。言いたそうなことを一つ当てて、続きの言葉を短く差し出す。例：「それで、結局行かなかったの？」。待たせたことや、詰まったことには触れない〕';
