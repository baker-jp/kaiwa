'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { randomUUID } = require('crypto');
const { Worker } = require('worker_threads'), { pipeline } = require('stream/promises');
const LIMIT = 512 * 1024 ** 2;
function worker(file,ext) {
  return new Promise((resolve,reject) => {
    const w = new Worker(require.resolve('./bring-read.cjs'), {workerData:{bring:file,ext}, resourceLimits:{maxOldGenerationSizeMb:128}});
    w.once('message',resolve);
    w.once('error',reject);
    w.once('exit',()=>resolve(null));
  });
}
async function upload(q,ext) {
  if (!['json','zip','png','jsonl','txt'].includes(ext) || Number(q.headers['content-length'])>LIMIT) return null;
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(),'kaiwa-bring-')), file = path.join(dir,'source');
  try {
    let bytes = 0;
    await pipeline(q, async function* (chunks) {
      for await (const chunk of chunks) {
        if ((bytes+=chunk.length)>LIMIT) throw Error('size');
        yield chunk;
      }
    },fs.createWriteStream(file,{mode:0o600}));
    return await worker(file,ext);
  } finally { await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:3}); }
}
const normalize = t => t.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[.。!！]+$/,'');
const key = item => item.card ? 'c:'+normalize(JSON.stringify(item.card)) : 't:'+normalize(item.t);
function library({mind,cfg,keepCfg,refresh,busy}) {
  const file = 'imports.json', target = path.join(mind.dir,file);
  let batches = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target,'utf8')) : [];
  let pending, timer, reading = false;
  const state = () => ({
    batches:batches.map(({id,date,count,cards})=>({id,date,count,cards:cards.map(c=>c.name)})),
    active:cfg.brought?.id, index:cfg.brought?.index
  });
  function distinct(items) {
    const seen = new Set([key({card:cfg.card})]);
    for (const b of batches) for (const card of b.cards) seen.add(key({card}));
    for (const l of [mind.facts,mind.diary]) for (const x of l) seen.add(key(x));
    return items.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  function clear() { pending = null; clearTimeout(timer); }
  function preview(result) {
    clear();
    const items = distinct(result.items), token = randomUUID();
    pending = {items,token};
    timer = setTimeout(clear,30*60e3).unref();
    return { ...result, duplicate:result.duplicate+result.items.length-items.length, items, token };
  }
  function restore() {
    cfg.card = cfg.brought.previous;
    delete cfg.brought;
    keepCfg();
  }
  function persist(next,facts,diary) {
    // Only append or remove tagged records. Never merge into (or replace) a learned fact.
    const changed = [];
    try {
      for (const [name,rows,old] of [['memory.json',facts,mind.facts],['diary.json',diary,mind.diary],[file,next,batches]]) {
        mind.save(name,rows);
        changed.push([name,old]);
      }
    } catch(e) {
      for (const [name,old] of changed) mind.save(name,old);
      throw e;
    }
    mind.facts = facts; mind.diary = diary; batches = next;
  }
  function change(v) {
    if (v.action === 'cancel') { if (pending?.token===v.token) clear(); return {}; }
    if (busy()) return {error:'先に電話を切ってください。'};
    const b = batches.find(b=>b.id===v.id);
    if (v.action === 'apply') {
      if (!pending || pending.token!==v.token || !Array.isArray(v.ids)) return {error:'時間が切れました。もう一度ファイルを選んでください。'};
      const ids = new Set(v.ids), rows = distinct(pending.items.filter((x,i)=>ids.has(i)));
      if (!rows.length) return {error:'一つ以上選んでください。'};
      const id = randomUUID(), date = mind.today(), cards = [], additions = [];
      const facts = mind.facts.slice(), diary = mind.diary.slice();
      for (const {kind,card,t,k,d} of rows) {
        if (kind==='card') { cards.push(card); continue; }
        const x = {t,d:d || date,batch:id,...(kind==='fact' && {n:0,k})};
        (kind==='fact'?facts:diary).push(x);
        additions.push([kind,x]);
      }
      persist([...batches,{id,date,cards,count:rows.length}],facts,diary);
      clear();
      // Yield between small groups instead of blocking a new conversation.
      function index() {
        if (!batches.some(b=>b.id===id)) return;
        for (const [kind,x] of additions.splice(0,32)) {
          if ((kind==='fact'?mind.facts:mind.diary).includes(x)) mind.see(kind,x);
        }
        if (additions.length) setImmediate(index);
      }
      index();
      refresh();
      return {...state(),added:rows.length};
    }
    if (v.action==='restore' && cfg.brought) restore();
    else if (!b) return {error:'見つかりません。'};
    else if (v.action==='use' && Number.isInteger(v.index) && b.cards[v.index]) {
      cfg.brought = {id:b.id,index:v.index,previous:cfg.brought?.previous || cfg.card};
      cfg.card = {...b.cards[v.index]};
      keepCfg();
    } else if (v.action==='undo') {
      const keep = x => x.batch!==b.id, removed = [...mind.facts,...mind.diary].filter(x=>!keep(x));
      if (cfg.brought?.id===b.id) restore();
      persist(batches.filter(x=>x!==b),mind.facts.filter(keep),mind.diary.filter(keep));
      for (const x of removed) {
        if (x.doc) x.doc.gone = true;
        mind.told.delete('fact:'+x.t); mind.told.delete('diary:'+x.t);
      }
    } else return {error:'もう一度選んでください。'};
    refresh();
    return state();
  }
  async function handle(q,send,ext) {
    const reply = o => send(200,JSON.stringify(o));
    if (q.method==='GET') return reply(state());
    if (q.method!=='POST' || !q.headers.origin || q.headers['x-kaiwa-import']!=='local') return send(403,'{}');
    try {
      if (ext) {
        if (reading) return reply({error:'まだ前のファイルを読んでいます。'});
        reading = true;
        try {
          const result = await upload(q,ext);
          return reply(result ? preview(result) : {error:'このファイルは読めませんでした。'});
        } finally { reading = false; }
      }
      let bytes = 0;
      const chunks = [];
      for await (const c of q) {
        if ((bytes+=c.length)>65536) return send(413,'{}');
        chunks.push(c);
      }
      reply(change(JSON.parse(Buffer.concat(chunks))));
    } catch { reply({error:'入れられませんでした。ファイルと、ディスクの空きを見てください。'}); }
  }
  return {handle,change,preview,state};
}
module.exports = {library,worker};
