'use strict';
// Single local desktop subscriber. Nothing is queued here, written to disk or sent to a phone.
const os = require('node:os'), { spawn } = require('node:child_process');
let session, gpu, tick, adapter, sequence = 0;
const safe = (value, key) => {
  let text = String(value ?? '');
  if (key) text = text.replaceAll(key, '[redacted]');
  return text.replace(/data:[^,\s]+,[a-z0-9+\/=]+/gi,'[media]')
    .replace(/(?:https?|wss?):\/\/[^\s」]+/gi,'[url]')
    .replace(/(?:bearer\s+|sk-|gh[pousr]_|eyJ)[a-z0-9._~+\/=-]+/gi,'[redacted]')
    .replace(/(?:^|[\s"{,])(?:password|authorization|cookie|token|access_token|refresh_token|api[_ -]?key|secret)["']?\s*[:=].*/gim,' [redacted]')
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,'[email]')
    .replace(/[a-z]:\\Users\\[^\\\s]+/gi,'[home]').replace(/[A-Za-z0-9_+\/=-]{48,}/g,'[redacted]')
    .replace(/〔内心：[^〕]*〕/g,'').replace(/^内心\s*[:：].*$/gm,'').replace(/<think>[\s\S]*?(?:<\/think>|$)/gi,'').slice(0,12000);
};
const active = () => !!session && session.live();
function send(data) {
  if (!active() || session.socket.bufferedAmount > 512000) return;
  session.socket.send(JSON.stringify({ t:'devMonitor', ...data }));
}
function event(group, title, info = {}, fields, key) {
  if (!active()) return;
  try {
    const detail = {};
    if (session.reveal && fields) for (const [k,v] of Object.entries(fields())) {
      if (v !== undefined && v !== null && v !== '') detail[k] = safe(v,key);
    }
    send({ row: { id: ++sequence, at: Math.round(performance.timeOrigin + performance.now()), group, title, info, detail } });
  } catch { /* observability cannot break conversation */ }
}
function payload(body,key) {
  if(!active() || !session.reveal) return '';
  // Preserve role order and message text, without binary or header content.
  return JSON.stringify(body,(k,v)=>{
    if(['image_url','source','data','audio','inline_data'].includes(k))return '[media]';
    if(/authorization|password|api.?key|access.?token|cookie|secret/i.test(k))return '[redacted]';
    return typeof v==='string'?safe(v,key):v;
  },2);
}
function error(e, where) {
  if (!active()) return;
  const code = /^(?:E[A-Z_]{2,35}|UND_ERR_[A-Z_]+)$/.test(e?.code) ? e.code : 'ERROR';
  const frames = String(e?.stack || '').split('\n').slice(1,7).map(s => /[\\/]([\w.-]+\.c?js:\d+:\d+)/.exec(s)?.[1]).filter(Boolean);
  event('errors',where,{code,frames:frames.join('  ')},()=>({message:e?.message}));
}
function request(provider,model,light,content,sys,key,turn,body) {
  if (!active()) return;
  const start=performance.now(), owner=session, request=sequence+1;
  const info={request,provider,role:light?'light':'main',turn:Number.isInteger(turn)?turn:undefined};
  if (['claude','chatgpt','home'].includes(provider) && /^[\w.:/-]{1,90}$/.test(model) && !/sk-|eyJ/i.test(model) && (!key || !model.includes(key))) info.model=model;
  event('brain','Request sent',info,()=>({model,request:content.map(c=>c.type==='text'?c.text:'[image]').join('\n'),system:sys,payload:body?payload(body,key):undefined}),key);
  return (outcome,first,usd) => {
    if (session!==owner) return;
    const status=outcome.ok?'ok':outcome.why || 'fail';
    const code=/^(HTTP [45]\d\d|TIMEOUT|E[A-Z_]+|UND_ERR_[A-Z_]+)$/.test(outcome.code)?outcome.code:undefined;
    event(outcome.ok||status==='cut'?'brain':'errors',outcome.ok?'Reply received':status==='cut'?'Request cancelled':'AI request failed',
      {...info,status,code,first,ms:Math.round(performance.now()-start),tokens:outcome.total,usd:Number.isFinite(usd)?+usd.toFixed(6):undefined},
      ()=>({response:outcome.text}),key);
  };
}
function usage() {
  const cpu = os.cpus().reduce((z,c)=>{z[0]+=c.times.idle;z[1]+=Object.values(c.times).reduce((a,b)=>a+b,0);return z},[0,0]);
  return cpu;
}
// Windows performance counters. Sum processes on the same engine and report the busiest engine.
function counters() {
  if (process.platform!=='win32' || gpu) return;
  const command=String.raw`$ErrorActionPreference='Stop'
    while(Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) {
      $memory=(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory | Measure-Object DedicatedUsage -Sum).Sum
      $load=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object UtilizationPercentage -gt 0 | Group-Object { $_.Name -replace '^pid_\d+_','' } | ForEach-Object { ($_.Group | Measure-Object UtilizationPercentage -Sum).Sum } | Measure-Object -Maximum
      [Console]::WriteLine(('{0},{1}' -f [int]$load.Maximum,[int]($memory / 1MB)))
      Start-Sleep -Milliseconds 1900
    }`;
  const worker=gpu=spawn(require('path').join(process.env.WINDIR,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,stdio:['ignore','pipe','ignore']});
  require('readline').createInterface({input:worker.stdout}).on('line',s=>{
    if(worker===gpu && /^\d+,\d+$/.test(s)) { const [load,mb]=s.split(',').map(Number); adapter={gpu:Math.min(load,100),vram:mb,at:performance.now()}; }
  });
  worker.on('error',()=>{}); worker.on('exit',()=>{if(gpu===worker) gpu=null;});
}
function close(socket) {
  if (!session || (socket && socket!==session.socket)) return;
  session=null; clearInterval(tick); gpu?.kill(); gpu=null; adapter=null;
}
function open(socket,live,read) {
  close(); session={socket,live,reveal:false};
  let prev=usage(), lastWindow='';
  function sample(){
    if (!active()) return close();
    try {
      const cpu=usage(), elapsed=cpu[1]-prev[1], d=read();
      const metrics={cpu:elapsed?Math.round(100*(1-(cpu[0]-prev[0])/elapsed)):null, ram:Math.round((os.totalmem()-os.freemem())/1048576),
        maxRam:Math.round(os.totalmem()/1048576),server:Math.round(process.memoryUsage.rss()/1048576)};
      prev=cpu;
      if(adapter && performance.now()-adapter.at<6500) Object.assign(metrics,{gpu:adapter.gpu,vram:adapter.vram});
      const {window,...state}=d;
      send({metrics,state,window:session.reveal?safe(window):''});
      if (window!==lastWindow) { lastWindow=window; event('awareness',window?'Foreground context updated':'Foreground context unavailable',{},()=>({window})); }
    } catch(e){error(e,'Sampler failed');}
  }
  event('timeline','Inspector connected'); sample(); tick=setInterval(sample,1000); tick.unref();
  try { counters(); } catch { /* unavailable is a gap, never a zero */ }
}
let testing=false;
async function command(socket,m,{live,read,parse,ears,inCall}) {
  if(m.action==='open') return open(socket,live,read);
  if(!active() || session.socket!==socket) return;
  if(m.action==='close') return close(socket);
  if(m.action==='details') { session={...session,reveal:m.on===true}; return; }
  if(m.action==='check') return send({test:{...read(),window:undefined,server:'ok',secondary:ears.hasTwo(),english:ears.hasEn()}});
  if(m.action==='sentence' && typeof m.text==='string') return send({test:parse(m.text.trim().slice(0,500))});
  if(m.action!=='audio' || typeof m.pcm!=='string') return;
  if(testing || inCall()) return send({test:{status:'busy'}});
  if(m.pcm.length>512000 || !/^[a-z0-9+/]+=*$/i.test(m.pcm)) return send({test:{status:'invalid'}});
  const owner=session, b=Buffer.from(m.pcm,'base64');
  if(!b.length || b.length%2) return send({test:{status:'invalid'}});
  testing=true;
  try {
    const data=Float32Array.from(new Int16Array(b.buffer,b.byteOffset,b.length/2),x=>x/32768);
    const [a,alt]=await Promise.all([ears.local(data),ears.second(data)]);
    if(owner===session) send({test:{status:'local',ms:Math.round(data.length/16),score:a.sure,primary:safe(a.text),secondary:safe(alt),...parse(a.text)}});
  } finally {testing=false;}
}
module.exports={active,event,request,error,command,close};
