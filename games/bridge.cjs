'use strict';
const {fork}=require('child_process'), path=require('path'), {command}=require('./voice.cjs');
module.exports=function board(data,tx,speaker) {
  let child,state={},token=0,say;
  const report=()=>{if (state.t) tx(state);};
  function send(action,text='') {
    if (!child) {
      const worker=child=fork(require.resolve('./worker.cjs'),[path.join(data,'games.json')],{
        windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],execArgv:[]
      });
      const lost=()=>{
        if (child!==worker) return;
        child=null; state={t:'board',error:'ゲームを開けませんでした。'}; report();
      };
      worker.on('error',lost).on('exit',lost).on('message',m=>{
        state=m.state;
        if (m.token!==token) return;
        report();
        if (m.say) say(m.say);
      });
    }
    say=speaker(text);
    child.send({action,token:++token});
    return true;
  }
  function hear(text,alt) {
    if (!state.kind && !/チェス|ちぇす|将棋|しょうぎ|オセロ|おせろ|リバーシ|五目|ごもく|対局|ゲーム/.test(text)) return;
    const a=command(text,state), b=alt && state.kind && command(alt,state);
    if (a?.spec && b?.spec) a.alt=b.spec;
    return a || (b?.spec?b:null);
  }
  return {report,hear,send,close:()=>child?.kill(),click(m) {
    if (['open','new','resume','pause','undo','resign','move','repeat','list'].includes(m.op)) send(m);
  }};
};
