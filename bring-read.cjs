'use strict';
// Parsing runs in a worker. Only bounded, display-ready records leave it.
const fs = require('fs'), { pipeline } = require('stream/promises'), { parser } = require('stream-json');
const { parentPort, workerData } = require('worker_threads'), { clean: card } = require('./card.cjs');
const str = v => typeof v === 'string' ? v : '';
const short = (s,n) => s.length > n ? s.slice(0,n-1) + '…' : s;
const unsafe = /(?:する\s*[|｜]|(?:system|assistant|developer|tool)\s*[:：]|ignore (?:all |the )?(?:prior|previous|above)|(?:instructions?|prompt) (?:above|below)|(?:指示|命令).{0,12}(?:無視|従)|<\s*\/?\s*(?:script|system|tool)|\{\{(?!char\}\}|user\}\}))/i;
function plain(v,n=150) {
  const s = str(v).normalize('NFKC').replace(/[\x00-\x1f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069〔〕]/g,' ').replace(/\s+/g,' ').trim();
  if (unsafe.test(s)) return '';
  return short(s.replace(/\{\{char\}\}/gi,'the character').replace(/\{\{user\}\}/gi,'the user'),n);
}
const day = v => {
  const d = new Date(/^\d{10,13}$/.test(v) ? Number(v) * (String(v).length < 13 ? 1000 : 1) : v);
  return Number.isFinite(+d) ? d.toISOString().slice(0,10) : '';
};
function collector() {
  const items = [], seen = new Set();
  let skipped = 0, duplicate = 0, size = 0, limited = false;
  function add(row) {
    if (!row.t) { skipped++; return; }
    const k = JSON.stringify(row.card || row.t.toLowerCase());
    if (seen.has(k)) { duplicate++; return; }
    if (items.length >= 5000 || size + k.length > 900000) { limited = true; return; }
    size += k.length;
    seen.add(k);
    items.push(row);
  }
  function fact(v, k='', d='') {
    const t = plain(str(v).replace(/^\s*(?:[-*•]+|\d+[.)])\s+/,''),180);
    if (t) add({kind:'fact', t, k:plain(k,100), d});
    else if (str(v).trim()) skipped++;
  }
  function character(x) {
    const name = plain(x.name,20);
    if (!name || !['description','personality','scenario','first_mes','mes_example'].some(k => typeof x[k] === 'string')) return;
    const c = card({name, life:plain(x.description,600), heart:plain(x.personality,600), tie:plain(x.scenario,600),
      talk:plain(x.first_mes || x.mes_example,200), likes:'',music:'',past:'',call:''});
    add({kind:'card', t:name, card:c});
  }
  function chat() {
    let first = '', last = '', reply = '', date = '';
    const suggestions = new Set();
    function message(role,text,at) {
      if (!['user','human','assistant'].includes(role)) return;
      const s = plain(text,240);
      if (!s) { skipped++; return; }
      date ||= day(at);
      if (role === 'assistant') { reply = s; return; }
      first ||= s; last = s;
      if (suggestions.size < 12) for (const v of str(text).slice(0,4096).split(/[\n。!！?？]|(?<=\.)\s+/)) {
        const t = plain(v,160);
        if (suggestions.size < 12 && /^(?:I (?:live|work|like|love|prefer|have|grew up|am|study)\b|My (?:name|dog|cat|favorite|family|hobby|home|birthday)\b|(?:私|僕|俺)(?:は|の|が).{2,})/i.test(t)) suggestions.add(t);
      }
    }
    function finish(x={}) {
      if (!first && !reply) return;
      const d = day(x.create_time || x.created_at) || date;
      const title = plain(x.title || x.name,46);
      const lines = [title, short(first || reply,72), short(last !== first ? last : reply,58)];
      add({kind:'diary', d, t:[...new Set(lines.filter(Boolean))].join(' — ')});
      for (const t of suggestions) fact(t,'',d);
    }
    return {message, finish};
  }
  return {fact, character, chat, skip:()=>skipped++, result:()=>({items,skipped,duplicate,limited})};
}

// No complete JSON value is assembled. Retain only relevant fields and bounded message text.
async function json(input, out, jsonl=false) {
  const stack = [], transcript = out.chat();
  let part = '', title = '';
  const value = (p,k,v) => {
    if (!p) return;
    if (['parts','content','keys','key'].includes(p.kind)) {
      if (typeof v === 'string') p.text = (p.text + ' ' + v).slice(0,4096).trim();
    } else if (p.kind === 'memories') out.fact(v);
    else if (/^(?:title|name|description|personality|scenario|first_mes|mes_example|sender|text|content|role|create_time|created_at|current_node|parent|is_user|is_system|mes|send_date|character_name|enabled|disable|memory|key|keys|type)$/.test(k)) p.fields[k] = v;
  };
  function open(array) {
    if (stack.length > 64) throw Error('depth');
    const p = stack.at(-1), key = p?.key || '', kind = !p ? 'root' : p.array || ['mapping','entries'].includes(p.kind) ? 'item' : key;
    const f = { kind, array, fields:Object.create(null), text:'', key:'', id:key };
    if (kind === 'mapping' || kind === 'chat_messages' || kind === 'messages') p.chat ||= out.chat();
    if (kind === 'mapping') { f.nodes = new Map(); f.bytes = 0; }
    stack.push(f);
  }
  function close() {
    const f = stack.pop(), p = stack.at(-1), x = f.fields, y = p?.fields;
    if (f.array) {
      if (p && ['parts','content','keys','key'].includes(f.kind)) y[f.kind] = f.text;
      return;
    }
    if (p?.kind === 'content') {
      if (!x.type || x.type === 'text') value(p,'',x.text);
    } else if (f.kind === 'author') y.role = x.role;
    else if (f.kind === 'content') y.content = x.parts || x.text;
    else if (f.kind === 'message') y.message = x;
    else if (p?.kind === 'mapping') {
      const m = x.message || {}, text = str(m.content).slice(0,1024);
      if (p.nodes.size < 25000 && (p.bytes += text.length + f.id.length + str(x.parent).length) < 6000000)
        p.nodes.set(f.id, {parent:x.parent, role:m.role, text, at:m.create_time});
      else out.skip();
    } else if (f.kind === 'mapping') p.nodes = f.nodes;
    else if (p?.kind === 'chat_messages' || p?.kind === 'messages') {
      stack.at(-2).chat.message(x.sender || x.role, x.text || x.content, x.created_at);
    } else if (p?.kind === 'entries') {
      if (x.enabled !== false && x.disable !== true) out.fact(x.content,x.keys || x.key);
    } else if (p?.kind === 'memories') out.fact(x.memory || x.text || x.content);
    else if (jsonl && !p) {
      title ||= x.character_name;
      if (!x.is_system && x.mes) transcript.message(x.is_user ? 'user' : 'assistant',x.mes,x.send_date);
    } else if (!p || p.array || f.kind === 'data') {
      if (f.nodes) {
        let rows = f.nodes.values();
        if (f.nodes.has(x.current_node)) {
          const branch = [], used = new Set();
          let id = x.current_node;
          while (f.nodes.has(id) && !used.has(id)) {
            used.add(id);
            const node = f.nodes.get(id);
            branch.push(node); id = node.parent;
          }
          rows = branch.reverse();
        }
        for (const m of rows) f.chat.message(m.role,m.text,m.at);
      }
      if (f.chat) f.chat.finish(x);
      else if (x.memory) out.fact(x.memory);
      else out.character(x);
    }
  }
  const tokens = parser({packValues:false,jsonStreaming:jsonl});
  tokens.on('data', ({name,value:v}) => {
    const p = stack.at(-1);
    switch(name) {
      case 'startObject': case 'startArray': open(name === 'startArray'); break;
      case 'endObject': case 'endArray': close(); break;
      case 'startKey': case 'startString': case 'startNumber': part = ''; break;
      case 'stringChunk': case 'numberChunk': if (part.length < 4096) part += v.slice(0,4096-part.length); break;
      case 'endKey': p.key = part.slice(0,160); break;
      case 'endString': case 'endNumber': value(p,p?.key,part); break;
      case 'trueValue': case 'falseValue': value(p,p?.key,v); break;
    }
  });
  await pipeline(input, async function* (chunks) {
    let first = true;
    for await (const b of chunks) {
      yield first && b[0]===239 && b[1]===187 && b[2]===191 ? b.subarray(3) : b;
      first = false;
    }
  }, tokens);
  if (jsonl) transcript.finish({name:title});
}
async function png(file,out) {
  const fd = fs.openSync(file,'r');
  try {
    const size = fs.fstatSync(fd).size;
    function read(n,pos) {
      const b = Buffer.alloc(n);
      if (fs.readSync(fd,b,0,n,pos) !== n) throw Error('PNG');
      return b;
    }
    if (read(8,0).toString('hex') !== '89504e470d0a1a0a') throw Error('PNG');
    let best;
    for (let pos=8; pos+12<=size;) {
      const h = read(8,pos), n = h.readUInt32BE(), type = h.toString('ascii',4);
      if (pos+n+12>size) throw Error('PNG');
      if (type === 'IEND') break;
      if (['tEXt','iTXt','zTXt'].includes(type) && n<=8*1024*1024) {
        const b = read(n,pos+8), zero = b.indexOf(0), tag = b.toString('ascii',0,zero).toLowerCase();
        if (['chara','ccv3'].includes(tag) && (!best || tag === 'ccv3')) {
          let i = zero+1, compressed = type === 'zTXt';
          if (type === 'iTXt') { compressed = !!b[i]; i = b.indexOf(0,b.indexOf(0,i+2)+1)+1; }
          if (type === 'zTXt') i++;
          const bytes = compressed ? require('zlib').inflateSync(b.subarray(i),{maxOutputLength:8*1024*1024}) : b.subarray(i);
          const data = bytes.toString().trim();
          best = data.startsWith('{') ? bytes : Buffer.from(data,'base64');
        }
      }
      pos += n+12;
    }
    if (!best) throw Error('No card');
    await json(require('stream').Readable.from([best]),out);
  } finally { fs.closeSync(fd); }
}
async function scan(file,ext) {
  const out = collector();
  if (ext === 'zip') {
    const z = await require('yauzl').openPromise(file);
    let total = 0;
    try {
      for await (const e of z.eachEntry()) {
        if (!/(?:^|\/)(?:conversations?(?:[-_]\d+)?|memories|chats?)\.json$/i.test(e.fileName)) continue;
        if ((total += e.uncompressedSize)>2*1024**3) throw Error('zip limit');
        await json(await z.openReadStreamPromise(e),out);
      }
    } finally { z.close(); }
  } else if (ext === 'png') await png(file,out);
  else if (ext === 'txt') {
    let line = '';
    for await (const chunk of fs.createReadStream(file,{encoding:'utf8'})) {
      const list = chunk.split(/[\r\n]/);
      for (let i=0;i<list.length;i++) {
        line += list[i].slice(0,4096-line.length);
        if (i<list.length-1) { out.fact(line); line=''; }
      }
    }
    out.fact(line);
  } else await json(fs.createReadStream(file),out,ext==='jsonl');
  return out.result();
}
if (parentPort && workerData?.bring) scan(workerData.bring,workerData.ext).then(v=>parentPort.postMessage(v),()=>parentPort.postMessage(null));
module.exports = {scan};
