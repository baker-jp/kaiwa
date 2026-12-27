'use strict';
const WS = require('ws'), dns = require('node:dns'), net = require('node:net');

const offline = '今、おうちにつながらないよ。', missing = 'それ、見つからないよ。';
const privateIP = ip => net.isIPv4(ip) && /^(?:10\.|127\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip);
function endpoint(address) {
  const u = new URL(address);
  const h = u.hostname;
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.pathname !== '/' || u.search || u.hash ||
      !(privateIP(h) || h === 'localhost' || h === '[::1]' || /^[a-z0-9.-]+\.local$/.test(h))) throw Error();
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = '/api/websocket';
  return u;
}

// One deadline covers DNS, authentication, discovery and the service call. Never follow redirects.
function session(settings, work) {
  return new Promise((resolve, reject) => {
    const ws = new WS(endpoint(settings.address), {
      family: 4, perMessageDeflate: false, maxPayload: 8 << 20, agent: false,
      lookup(host, opts, cb) {
        dns.lookup(host, { family: 4 }, (err, ip) => {
          if (err || !privateIP(ip)) return cb(Error());
          cb(null, ip, 4);
        });
      }
    });
    const pending = new Map();
    let id = 0, authed = false, finished = false;
    function finish(value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      for (const p of pending.values()) p.reject(Error());
      value === undefined ? reject(Error()) : resolve(value);
      ws.terminate();
    }
    const timer = setTimeout(() => finish(), 750);
    const request = (type, params = {}) => new Promise((resolve, reject) => {
      if (finished) return reject(Error());
      pending.set(++id, { resolve, reject });
      ws.send(JSON.stringify({ id, type, ...params }));
    });
    ws.on('error', () => finish()).on('close', () => finish()).on('message', data => {
      try {
        const m = JSON.parse(data);
        if (m.type === 'auth_required' && !authed) ws.send(JSON.stringify({ type: 'auth', access_token: settings.token }));
        if (m.type === 'auth_invalid') finish('接続の設定、確認してみて。');
        if (m.type === 'auth_ok' && !authed) {
          authed = true;
          work(request).then(finish, () => finish());
        }
        if (m.type === 'result' && pending.has(m.id)) {
          const p = pending.get(m.id);
          pending.delete(m.id);
          m.success ? p.resolve(m.result) : p.reject(Error());
        }
      } catch { finish(); }
    });
  });
}

const unsafe = /lock|alarm|security|garage|door|gate|entry|entrance|opener|window|hatch|shutter|siren|鍵|錠|かぎ|カギ|ロック|警報|防犯|アラーム|セキュリティ|ガレージ|車庫|玄関|ドア|扉|門|ゲート|窓|シャッター/i;
const risky = s => unsafe.test(String(s).normalize('NFKC').replace(/(^|[^a-z])(?:indoor|outdoor)(?=[^a-z]|$)/gi, ' '));
const domains = /^(light|switch|scene|climate|cover|media_player|sensor)\.[a-z0-9_]+$/;
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[、。,.!?！？\s…]/g, '');
const list = a => Array.isArray(a) ? a : [];
const unique = a => [...new Set(a.filter(Boolean))];
async function discover(request, settings) {
  const registry = key => request('config/' + key + '_registry/list').catch(() => []);
  const [states, areas, devices, entities] = await Promise.all([request('get_states'), registry('area'), registry('device'), registry('entity')]);
  const by = (arr, key) => new Map(list(arr).map(x => [x[key], x]));
  const area = by(areas, 'area_id'), device = by(devices, 'id'), entity = by(entities, 'entity_id');
  const host = new URL(settings.address).hostname;
  const safeName = s => typeof s === 'string' && s.length <= 60 && !s.includes(settings.token) &&
    !s.toLowerCase().includes(host) && /^[\p{L}\p{M}\p{N} ー・'’()_-]+$/u.test(s.normalize('NFKC'));
  const switches = settings.switches.split(/[,、]/).map(norm).filter(Boolean);
  const all = new Map();
  for (const { entity_id: id, state, attributes: a = {} } of states) {
    const kind = domains.exec(id)?.[1];
    if (!kind) continue;
    const e = entity.get(id) || {}, d = device.get(e.device_id) || {}, room = area.get(e.area_id || d.area_id) || {};
    const raw = [e.name, a.friendly_name, ...list(e.aliases), d.name_by_user, d.name];
    if (e.hidden_by || e.disabled_by || [id, a.device_class, e.device_class, e.original_device_class, e.original_name, d.model, ...raw].some(risky)) continue;
    if (kind === 'cover' && !['blind', 'curtain', 'shade'].includes(a.device_class)) continue;
    const names = unique(raw.filter(safeName)), rooms = unique([room.name, ...list(room.aliases)].filter(safeName));
    if (!names.length) continue;
    const allowed = kind !== 'switch' || switches.includes(norm(a.friendly_name || e.name || ''));
    all.set(id, { id, kind, state, a, names, rooms, allowed, title: safeName(a.friendly_name) ? a.friendly_name : names[0] });
  }
  // No opaque vendor scenes, nested groups, unknown entities or unsafe scene members.
  for (const x of all.values()) {
    const ids = x.a.entity_id;
    if (x.kind === 'scene' || ids != null) {
      const members = list(ids).map(id => all.get(id));
      if (x.kind !== 'scene' || !members.length || members.length > 32 ||
          members.some(y => !y?.allowed || y.a.entity_id != null || ['sensor','scene'].includes(y.kind))) all.delete(x.id);
      else x.members = members;
    }
  }
  return all;
}

const kinds = {
  light: ['電気','でんき','電器','照明','明かり','あかり','ライト','らいと','light','lights','ランプ','lamp'],
  switch: ['スイッチ','switch'], scene: ['シーン','scene'],
  cover: ['カーテン','ブラインド','シェード','curtain','curtains','blind','blinds'],
  climate: ['暖房','だんぼう','暖ぼう','冷房','エアコン','ヒーター','heater','heating','ac','aircon'],
  media_player: ['テレビ','tv','スピーカー','speaker','メディアプレイヤー'],
  sensor: ['センサー','sensor','湿度','温度','室温','部屋','へや','room','temperature']
};
const verbs = {
  off: ['消して','けして','消す','消しで','消してて','切って','オフ','off','オフにして','offにして','オフして','offして','消しといて','turnoff'],
  on: ['点けて','付けて','つけて','つけで','点ける','つける','オン','on','オンにして','onにして','オンして','onして','つけといて','turnon'],
  dim: ['暗くして','くらくして','暗めにして','暗く','dim','dimmer','暗くしといて'],
  bright: ['明るくして','あかるくして','明るめにして','明るく','brighter'],
  open: ['開けて','あけて','開いて','open'], close: ['閉めて','しめて','閉じて','close'],
  play: ['再生して','再開して','play'], pause: ['止めて','一時停止して','pause'],
  scene: ['にして','実行して','起動して','に変えて','activate','シーン','シーンつけて'],
  temp: ['何度','なんど','何度なの','何度ですか','何度ある','何度か教えて','何℃','何度かな'],
  read: ['教えて','おしえて','いくつ','どれくらい','何パーセント','読んで','どうなってる','は']
};
const nounList = Object.values(kinds).flat();
const endings = unique([...Object.values(verbs).flat(), '度','度に','度で','°c','に設定して','にセットして','degrees']);
const starts = ['turnon','turnoff','open','close','dim','play','pause','消して','つけて','オフにして','オンにして'];
const bits = /(?:もう)?(?:ちょっと|少し|すこし|ちょい|ちょいと|一段|ビット)/g;
function clean(s) {
  return norm(s).replace(/^(?:ねえ|えー?っと|あの|えーと|じゃあ|please|今の?|いま|この|ちょっと)+/, '')
    .replace(/(?:でん?|電)(?=電気)|だん?(?=暖房)|しん?(?=寝室)|け(?=消して)|つ(?=[付点]けて)/g, '')
    .replace(/(電気|ライト|照明|暖房|冷房|つけて|消して|けして|を|の|つ|け|で)\1+/g, '$1')
    .replace(/(?:ください|くれる|お願い(?:します)?|ね|よ|please)+$/, '')
    .replace(/^turn(on|off)(?:the)?(.+)$/, '$2$1')
    .replace(/^(open|close|dim|play|pause)(?:the)?(.+)$/, '$2$1')
    .replace(/^(消して|つけて|オフにして|オンにして)(.+)$/, '$2$1')
    .replace(/^(.{1,5}?)\1+/, '$1').replace(bits, '');
}
function parse(text) {
  const s = clean(text);
  if (risky(text) || /ないで|しない|やめて|じゃなく|ではなく|しなく|だめ|ダメ|don't/.test(s) || /\d[.,]\d/.test(text)) return;
  const m = s.match(/^(.+?)([0-9]{1,2}|[一二三四五六七八九]?十[一二三四五六七八九]?)(?:度|°c|degrees)(?:に|で)?(?:(?:設定|セット)?して)?$/);
  if (m) {
    const [a,b] = m[2].split('十'), digit = x => '〇一二三四五六七八九'.indexOf(x);
    const temperature = b == null ? +a : (digit(a) || 1) * 10 + digit(b);
    return { op: 'set', target: m[1], temperature };
  }
  const matches = Object.entries(verbs).flatMap(([op, vs]) => vs.filter(v => s.endsWith(v)).map(v => ({ op, v })));
  const hit = matches.sort((a,b) => b.v.length - a.v.length)[0];
  if (!hit) return;
  return { op: hit.op, target: s.slice(0, -hit.v.length) };
}

const roomPairs = [['寝室','しんしつ','bedroom','ベッドルーム'], ['リビング','居間','livingroom'], ['台所','キッチン','kitchen']];
function labels(x) {
  const rooms = x.rooms.map(norm), names = x.names.map(norm);
  for (const pair of roomPairs) if (pair.some(s => rooms.includes(s))) rooms.push(...pair);
  return { rooms: unique(rooms), names };
}
const isTemp = x => x.a.device_class === 'temperature' || /^°[CF]$/.test(x.a.unit_of_measurement);
function candidates(all, { op, target }) {
  const t = target.replace(/(?:を|は|が|に|で|の|も|今|いま)+$/, '');
  const options = [];
  for (const x of all.values()) {
    const { kind, a } = x;
    if (op === 'temp' && !(kind === 'sensor' && isTemp(x) || kind === 'climate' && Number.isFinite(a.current_temperature))) continue;
    if (op === 'read' && kind !== 'sensor') continue;
    if (op === 'set' && kind !== 'climate') continue;
    if (['open','close'].includes(op) && kind !== 'cover') continue;
    if (['play','pause'].includes(op) && kind !== 'media_player') continue;
    if (['dim','bright'].includes(op) && kind !== 'light') continue;
    if (op === 'scene' && kind !== 'scene') continue;
    if (['on','off'].includes(op) && (['sensor','cover'].includes(kind) || kind === 'scene' && op === 'off')) continue;
    const { rooms, names } = labels(x);
    const generic = kinds[kind].slice();
    if (op === 'temp' && kind === 'climate') generic.push('室温','温度','部屋','へや','room');
    if (kind === 'sensor' && !isTemp(x)) generic.splice(generic.indexOf('温度'));
    if (kind === 'sensor' && a.device_class !== 'humidity' && !names.some(n => /湿度|humidity/.test(n))) generic.splice(generic.indexOf('湿度'), 1);
    let score = 0;
    for (const room of ['', ...rooms]) {
      if (!t.startsWith(room)) continue;
      const rest = room ? t.slice(room.length).replace(/^(?:の|にある|に|で|は)/, '') : t;
      const match = word => rest === word || rest.startsWith(word) && generic.includes(rest.slice(word.length).replace(/^の/, ''));
      if (generic.includes(rest) || !rest && (room || ['dim','bright','temp'].includes(op))) score = Math.max(score, room ? 3 : 2);
      else if (names.some(match) || generic.some(g => rest.startsWith(g) && names.includes(rest.slice(g.length).replace(/^の/, '')))) score = Math.max(score, room ? 5 : 4);
    }
    if (score) options.push({ x, score: score * 2 + (op === 'temp' && kind === 'sensor' ? 1 : 0) });
  }
  const top = Math.max(0, ...options.map(o => o.score));
  return options.filter(o => o.score === top).map(o => o.x);
}

function restore(x) {
  const { kind, state, a } = x;
  if (['on','off'].includes(state) && ['switch','light'].includes(kind)) {
    const params = {};
    if (kind === 'light' && state === 'on') {
      if (Number.isFinite(a.brightness)) params.brightness = a.brightness;
      if (a.color_mode === 'color_temp' && Number.isFinite(a.color_temp_kelvin)) params.color_temp_kelvin = a.color_temp_kelvin;
      else if (Array.isArray(a.hs_color) && a.hs_color.length === 2 && a.hs_color.every(Number.isFinite)) params.hs_color = a.hs_color;
    }
    return ['turn_' + state, params];
  }
  if (kind === 'cover') {
    if (Number.isFinite(a.current_position) && (a.supported_features & 4)) return ['set_cover_position', { position: a.current_position }];
    if (['open','closed'].includes(state)) return [state === 'open' ? 'open_cover' : 'close_cover'];
  }
  if (kind === 'climate' && /^(heat|cool|auto|heat_cool|dry|fan_only|off)$/.test(state))
    return Number.isFinite(a.temperature) ? ['set_temperature', { temperature: a.temperature, hvac_mode: state }] : ['set_hvac_mode', { hvac_mode: state }];
  if (kind === 'media_player') {
    if (state === 'playing') return ['media_play'];
    if (state === 'paused') return ['media_pause'];
    if (state === 'off') return ['turn_off'];
    if (['on','idle','standby'].includes(state)) return ['turn_on'];
  }
}
function action(x, { op, temperature, target }) {
  if (x.kind === 'scene') return ['turn_on'];
  if (op === 'dim' || op === 'bright') return ['turn_on', { brightness_step_pct: op === 'dim' ? -10 : 10 }];
  if (op === 'set' || x.kind === 'climate' && op === 'on') {
    const mode = /暖|だんぼう|heater|heating|ヒーター/.test(target) ? 'heat' : /冷房/.test(target) ? 'cool' : null;
    if (mode && x.a.hvac_modes && !x.a.hvac_modes.includes(mode)) return;
    if (op === 'on') return mode ? ['set_hvac_mode', { hvac_mode: mode }] : ['turn_on'];
    if (temperature < Math.max(10, x.a.min_temp ?? 10) || temperature > Math.min(32, x.a.max_temp ?? 32)) return;
    return ['set_temperature', mode ? { temperature, hvac_mode: mode } : { temperature }];
  }
  if (op === 'open' || op === 'close') return [op + '_cover'];
  if (op === 'play' || op === 'pause') return ['media_' + op];
  if (op === 'on' || op === 'off') return ['turn_' + op];
}
function reading(x) {
  const value = x.kind === 'sensor' ? x.state : x.a.current_temperature;
  if (!/^-?\d{1,9}(?:\.\d{1,6})?$/.test(value)) return '今はわからないな。';
  const unit = x.a.unit_of_measurement || '';
  return value + (isTemp(x) || x.kind === 'climate' ? unit === '°F' ? '度、華氏' : '度' :
    /^(%|W|kW|Wh|kWh|lx|ppm|hPa|V|A|mm|cm|m|km|dB|秒|分|時間)$/.test(unit) ? unit : '') + 'だよ。';
}
const call = (request, x, [service, params]) => request('call_service', {
  domain: x.kind, service, service_data: { entity_id: x.id, ...params }
});

let announce, pending, lastLight, serial = 0, catalog = new Map();
const preferences = new Map(), history = new Map();
function vocabulary(all, status) {
  catalog = all;
  const nouns = unique([...nounList, ...verbs.dim, ...verbs.bright, ...[...all.values()].flatMap(x => x.names.map(norm))]);
  const details = [status || '接続しました。' + all.size + '件見つかりました。'];
  for (const x of all.values()) details.push([({ climate:'エアコン', media_player:'再生機器' })[x.kind] || kinds[x.kind][0], x.rooms[0], x.title, !x.allowed && '使わない'].filter(Boolean).join(' · ').slice(0,80));
  announce({ nouns, endings, starts, answers: pending ? [...pending.answers.keys()] : [], details });
}
function ask(options, command) {
  const answers = new Map();
  const choices = options.slice(0, 6);
  const titles = choices.map((x, index) => {
    const { names, rooms } = labels(x);
    const title = x.rooms[0] && choices.every(y => y === x || y.rooms[0] !== x.rooms[0]) ? x.rooms[0] : x.names[0];
    const byRoom = rooms.flatMap(r => [r+'の'+kinds[x.kind][0], ...names.map(n => r+'の'+n)]);
    for (const answer of unique([...names, ...rooms, ...byRoom, (index+1)+'番', '一二三四五六'[index]+'番', index === 0 ? '最初' : index === 1 ? '二つ目' : ''])) {
      for (const suffix of ['', 'で','の方','のほう','にして','だよ']) {
        const s = answer + suffix;
        answers.set(s, answers.has(s) && answers.get(s) !== x.id ? null : x.id);
      }
    }
    return title.slice(0, 12);
  });
  pending = { answers, command, until: Date.now() + 30000 };
  return titles.join('、') + (choices.length === 2 ? '、どっち？' : '、どれ？');
}
async function execute(request, all, event) {
  if (event.type === 'undo') {
    const saved = history.get(event.handle);
    history.delete(event.handle);
    if (!saved || !saved.every(([id]) => all.get(id)?.allowed)) return 'failed';
    await Promise.all(saved.map(([id, back]) => call(request, all.get(id), back)));
    return 'ok';
  }
  const answer = event.type === 'instant' && pending && Date.now() < pending.until && pending.answers.get(norm(event.arg).replace(/(?:お願い|ね|よ)$/, ''));
  const command = answer ? pending.command : parse(event.arg);
  pending = null;
  if (!command) return missing;
  const { op, target } = command, options = candidates(all, command);
  const key = options.map(x => x.id).sort().join(',');
  const preferred = answer || (!target && ['dim','bright'].includes(op) && lastLight) || preferences.get(key);
  const x = options.find(x => x.id === preferred) || (!answer && options.length === 1 && options[0]);
  if (!x) return !answer && options.length > 1 ? ask(options, command) : missing;
  if (!x.allowed) return 'そのスイッチは設定で選んでね。';
  if (['unavailable','unknown'].includes(x.state) && x.kind !== 'scene') return '今、それ使えないみたい。';
  let result;
  if (op === 'temp' || op === 'read') result = { say: reading(x) };
  else {
    const forward = action(x, command);
    const saved = (x.members || [x]).map(y => [y.id, restore(y)]);
    if (!forward || saved.some(([,back]) => !back)) return 'それはちょっとできないな。';
    try { await call(request, x, forward); } catch { return 'うまくいかなかったよ。'; }
    if (x.kind === 'light') lastLight = x.id;
    history.set(++serial, saved);
    if (history.size > 5) history.delete(history.keys().next().value);
    result = { say: op === 'set' ? command.temperature + '度にしたよ。' : 'うん、やったよ。', undo: serial };
  }
  if (answer) {
    preferences.set(key, x.id);
    if (preferences.size > 32) preferences.delete(preferences.keys().next().value);
    result.memory = JSON.stringify([...preferences]);
  }
  return result;
}

module.exports = async event => {
  const { settings } = event;
  if (!settings.address || !settings.token) return '先におうちの設定をしてね。';
  try {
    const reply = await session(settings, async request => {
      const all = await discover(request, settings);
      const result = await execute(request, all, event);
      vocabulary(all);
      return result;
    });
    if (reply === '接続の設定、確認してみて。') vocabulary(new Map(), 'トークンを確かめてください。');
    return reply;
  } catch { vocabulary(catalog, 'つながりません。もう一度話しかけてください。'); return offline; }
};
module.exports.start = async (settings, memory, update) => {
  announce = update;
  if (!settings.address || !settings.token) return vocabulary(new Map(), '接続先とトークンを入れてください。');
  vocabulary(new Map(), 'つないでいます…');
  try {
    if (memory) for (const [key,id] of JSON.parse(memory)) preferences.set(key, id);
    const result = await session(settings, async request => {
      vocabulary(await discover(request, settings));
      return true;
    });
    if (result !== true) vocabulary(new Map(), 'トークンを確かめてください。');
  } catch { vocabulary(catalog, 'つながりません。接続先を確かめてください。'); }
};
