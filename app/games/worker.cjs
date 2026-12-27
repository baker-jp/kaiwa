'use strict';
const fs=require('fs'), {Table}=require('./table.cjs');
const file=process.argv[2];
try { require('os').setPriority(0,10); } catch {}
const table=new Table(fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{}, data=>{
  fs.writeFileSync(file+'.tmp',JSON.stringify(data));
  fs.renameSync(file+'.tmp',file);
});
let timer;
process.on('disconnect',()=>process.exit());
process.on('message',({action,token})=>{
  clearTimeout(timer);
  const publish=say=>{if(process.connected) process.send({state:table.view(),say,token});};
  publish(table.handle(action));
  const reply=()=>{
    if (!table.thinking || !process.connected) return;
    publish(table.respond());
    if (table.thinking) timer=setTimeout(reply,1700);
  };
  if (table.thinking) timer=setTimeout(reply,350);
});
