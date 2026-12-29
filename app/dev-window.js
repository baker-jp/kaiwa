import { en, devEnglish, devJapanese } from './english.js';
// One child of the main page, never a second call socket. Closing it discards every row.
const groups = {timeline:'タイムライン',brain:'AIと記憶',hearing:'聞き取り',actions:'操作',awareness:'状況認識',performance:'パフォーマンス',errors:'エラー',tools:'テスト'};
const color={timeline:'var(--dim)',brain:'var(--pink)',hearing:'var(--green)',actions:'var(--action)',awareness:'var(--ink)',performance:'var(--perf)',errors:'var(--red)'};
const meters={cpu:['CPU','%'],ram:['RAM','GiB'],gpu:['GPU','%'],vram:['VRAM','GiB'],fps:['FPS','']};
const phases=['detect','hear','prepare','ai','voice'];
const colors=[color.timeline,color.hearing,color.actions,color.brain,color.awareness];
const clock=n=>new Date(n).toISOString().slice(11,23);
const localTime=at=>clock(at-new Date(at).getTimezoneOffset()*60e3);
const label=(key,value)=>key==='usd'?'$'+Number(value).toFixed(6):typeof value==='boolean'?String(value):
  ['ms','first','age','audioMs','total','hold'].includes(key)?value+' ms':typeof value==='number'?String(Math.round(value*1000)/1000):String(value);
function chart(canvas,values,top,tint,wave=false){
  if(!canvas || !canvas.clientWidth)return;
  const scale=canvas.ownerDocument.defaultView.devicePixelRatio||1,w=canvas.clientWidth,h=canvas.clientHeight;
  const width=Math.round(w*scale),height=Math.round(h*scale);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const ctx=canvas.getContext('2d');ctx.setTransform(width/w,0,0,height/h,0,0);ctx.clearRect(0,0,w,h);
  ctx.lineWidth=1;ctx.strokeStyle=canvas.ownerDocument.documentElement.style.getPropertyValue('--line');
  ctx.beginPath();ctx.moveTo(0,wave?h/2:h-1);ctx.lineTo(w,wave?h/2:h-1);ctx.stroke();
  ctx.beginPath();ctx.strokeStyle=tint;ctx.lineWidth=1.7;
  let gap=true;
  values.forEach((n,i)=>{
    if(!Number.isFinite(n)){gap=true;return;}
    const x=i*w/(values.length-1),y=wave?h*(.5-.47*n):h-2-(h-4)*Math.min(1,n/top);
    if(gap){ctx.moveTo(x,y);ctx.lineTo(x+1,y);}else ctx.lineTo(x,y);gap=false;
  });ctx.stroke();
}
export function inspector({themeKeys,enabled,send,status,english,toast}){
  let view;
  function close(){
    const old=view;view=null;old?.destroy();
  }
  function open(){
    if(!enabled())return;
    if(view && !view.win.closed){view.win.focus();return;}
    const win=window.open('about:blank','kaiwaDeveloper','popup=yes,width=1140,height=780,resizable=yes');
    if(!win)return toast('開発者ウィンドウを開けません。');
    const doc=win.document, t=s=>english()?devEnglish[s]||en(s)||s:devJapanese[s]||s;
    const make=(tag,props={},...kids)=>{const node=Object.assign(doc.createElement(tag),props);node.append(...kids);return node;};
    const txt=(tag,s,cls='')=>make(tag,{textContent:s,className:cls});
    const btn=(s,fn,cls='')=>make('button',{type:'button',textContent:t(s),onclick:fn,className:cls});
    const $=id=>doc.getElementById(id);
    const command=(action,extra={})=>send({t:'devMonitor',action,...extra});
    doc.title='Kaiwa · '+t('開発者モード');doc.documentElement.lang=english()?'en':'ja';
    const root=doc.documentElement, palette={};
    function syncTheme(){
      const src=document.documentElement, style=getComputedStyle(src);
      root.dataset.theme=src.dataset.theme;
      root.style.colorScheme=style.colorScheme;
      root.style.fontFamily=getComputedStyle(document.body).fontFamily;
      for(const key of themeKeys){
        palette[key]=style.getPropertyValue(key).trim();
        root.style.setProperty(key,palette[key]);
      }
      root.style.backgroundColor=palette['--bg'];
    }
    syncTheme();
    doc.body.style.visibility='hidden';
    const sheet=make('link',{rel:'stylesheet',href:location.origin+'/dev.css'});
    sheet.onload=sheet.onerror=()=>{doc.body.style.visibility='';refresh();drawWave();};
    doc.head.append(make('link',{rel:'icon',href:location.origin+'/icon.png'}),sheet);
    const box=(cls,...kids)=>make('div',{className:cls},...kids);
    const note=s=>txt('p',t(s));
    const nav=make('nav',{'ariaLabel':t('開発者モード')});
    const live=txt('span',t('受信中'),'lamp'), notice=make('span',{id:'notice',role:'status'});
    const priv=make('input',{type:'checkbox',id:'reveal'});
    const pause=btn('一時停止',()=>{paused=!paused;pause.textContent=t(paused?'再開':'一時停止');pause.setAttribute('aria-pressed',paused);refresh();});
    const badges=make('section',{id:'meters'});
    const content=make('main',{id:'content'});
    const mark=make('img',{src:location.origin+'/icon.png',width:36,height:36,alt:'',draggable:false});
    const footer=make('footer',{},make('label',{},priv,t('これからの会話の内容を表示')),notice,txt('span',t('メモリ内のみ · 最大300件'),'push'));
    const exp=btn('レポートをコピー',copy);
    doc.body.replaceChildren(make('header',{},mark,txt('h1','Kaiwa · '+t('開発者モード'),'ts-title'),live,txt('span','','push'),pause,btn('履歴をクリア',clear),exp),nav,badges,content,footer);
    let page='timeline', rows=[], samples=[], latest={}, last=performance.now(), selected, paused=false, query='', filter='all', wave=[], lastMic=0, serial=0;
    let stream,detail,search,count,events,tools, result, stale=false;
    // Weak keys let evicted events and their optional private previews be collected together.
    const nodes=new WeakMap(), searchText=new WeakMap();
    let drawn=[],activeButton,detailKey, waveDirty=false;
    for(const [key,name] of Object.entries(groups)) nav.append(btn(name,()=>{page=key;filter='all';query='';selected=null;build();}));
    for(const [key,[name]] of Object.entries(meters)){
      const fig=make('figure',{},make('figcaption',{},name,make('strong',{id:key,textContent:'—'})),make('canvas',{id:key+'Plot'}));
      fig.title=t('過去60秒。空白は未取得です。');badges.append(fig);
    }
    function flash(msg){notice.textContent=t(msg);const i=++serial;setTimeout(()=>{if(i===serial)notice.textContent='';},3600);}
    function clear(){
      rows=[];samples=[];latest={};wave=[];selected=null;waveDirty=true;drawWave();
      if(result)result.textContent=''; if(page==='tools')build();
      query='';if(search)search.value='';drawEvents();refresh();flash('履歴を消去しました。');
    }
    priv.onchange=()=>{
      command('details',{on:priv.checked});
      if(!priv.checked){clear();}else flash('次のイベントから表示します。');
    };
    function matches(r){
      if(!query)return true;
      if(!searchText.has(r))searchText.set(r,(r.title+' '+t(r.title)+' '+JSON.stringify(r.info)+' '+JSON.stringify(r.detail)).toLowerCase());
      return searchText.get(r).includes(query);
    }
    function list(){return rows.filter(r=>(page==='timeline'||page===r.group) && (filter==='all'||r.group===filter) && matches(r));}
    async function copy(){
      // Deliberately construct a new report. Do not serialize a row, the search, state, tools or preview.
      const keep=new Set('ms request first tokens usd count turn total audioMs hold detect hear prepare ai voice candidates selected attempt'.split(' '));
      const report=list().map(r=>{
        const data={};
        for(const [k,v] of Object.entries(r.info)){
          if(keep.has(k)&&Number.isFinite(v))data[k]=v;
          if(k==='code' && /^(HTTP [45]\d\d|TIMEOUT|E[A-Z_]+|UND_ERR_[A-Z_]+)$/.test(v))data.code=v;
          if(k==='stage' && /^(start|state|authorize|declined|code|account|network|timeout|grant|exchange|response|library|expired|keys|verify|identity|storage|activate|unknown|consent|ready|signout)$/.test(v))data.stage=v;
        }
        return {time:localTime(r.at),group:r.group,event:r.title,...data};
      });
      const text=JSON.stringify({app:'Kaiwa',samples:samples.map(s=>[s.cpu,s.ram,s.gpu,s.vram,s.fps]),units:['CPU %','RAM MiB','GPU %','VRAM MiB','FPS'],events:report},null,2);
      try {await win.navigator.clipboard.writeText(text);flash('個人情報を除いたレポートをコピーしました。');}
      catch {const area=make('textarea',{readOnly:true,value:text});const dialog=make('dialog',{},area,btn('とじる',()=>dialog.remove()));doc.body.append(dialog);dialog.showModal();area.select();}
    }
    function fields(obj){
      const el=box('fields');
      for(const [k,v] of Object.entries(obj))if(v!==undefined && v!==null && v!=='' && !['detect','hear','prepare','ai','voice'].some(p=>p===k && obj.total!=null)){
        el.append(txt('span',k),txt('b',label(k,v)));
      }
      return el;
    }
    function latency(data){
      const el=box(''),bar=box('latency');el.append(txt('h2',t('発話まで')+' · '+data.total+' ms'),bar);
      phases.forEach((k,i)=>{
        const n=data[k],part=box(''),dot=make('i');
        part.style.flex=String(Math.max(0,n));part.style.background=dot.style.background=colors[i];bar.append(part);
        el.append(box('legend',dot,txt('span',t(['無音の検出（推定）','音声認識','準備','最初の言葉','音声の準備'][i])),Math.round(n)+' ms'));
      });return el;
    }
    function describe(r){
      if(!r)return;
      const {info}=r;
      detail.append(txt('h2',t(r.title)),txt('p',localTime(r.at)+'  /  '+t(groups[r.group])));
      if(r.group==='performance' && info.total!=null)detail.append(latency(info));
      detail.append(fields(info));
      for(const [k,value] of Object.entries(r.detail)){
        detail.append(make('details',{open:k!=='system'&&k!=='payload'},txt('summary',k),txt('pre',value)));
      }
      if(r.title==='Memory ranked')detail.append(note('関連度3は会話に使用可能、2は返事の参考です。実際に送った内容は状況認識で確認できます。'));
      if(!priv.checked && ['brain','hearing','awareness','timeline','actions'].includes(r.group))detail.append(note('会話の内容は非表示です。下のチェックを入れると、次のイベントから表示します。'));
    }
    // Only invalidate a summary for fields that actually appear in that panel.
    const statusFields={
      awareness:'activity busy foreground age window screenAllowed screen hands guest task focus quietCount',
      hearing:'mic voice speech secondary deep',
      performance:'server maxRam',
      overview:'provider model phase voice mic mode limit'
    };
    function showDetails(){
      if(!detail)return;
      const r=selected && drawn.find(x=>x.id===selected);
      if(r && detail.dataset.row===String(r.id))return;
      const fieldsToShow=statusFields[page]||statusFields.overview;
      const state=Object.fromEntries(fieldsToShow.split(' ').map(k=>[k,latest[k]]));
      const key=r?String(r.id):JSON.stringify([state,rows[0]?.id,rows.length]);
      if(detailKey===key)return;
      detailKey=key;
      detail.dataset.row=r?String(r.id):'';detail.replaceChildren();
      if(r){describe(r);detail.scrollTop=0;return;}
      if(page==='awareness')detail.append(txt('h2',t('今の状況')),fields(state),note('既存の情報だけを使います。画面やウィンドウを新しく取得しません。'));
      else if(page==='performance'){
        const lastTurn=rows.find(r=>r.group==='performance'&&r.info.total!=null);
        if(lastTurn)detail.append(latency(lastTurn.info));
        const times=rows.filter(x=>x.group==='performance'&&Number.isFinite(x.info.total)).map(x=>x.info.total).sort((a,b)=>a-b);
        if(times.length)detail.append(fields({turns:times.length,medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.ceil(times.length*.95)-1]}));
        detail.append(fields({serverMiB:latest.server,systemMiB:latest.maxRam}),note('CPUとメモリはPC全体、GPUは最も忙しいエンジン、VRAMは専用メモリの合計です。'));
      } else if(page==='hearing')detail.append(txt('h2',t('マイク')),fields(state),note('スコアは認識器の値です。確率ではありません。'));
      else {
        detail.append(txt('h2',t('現在の状態')),fields(state));
        const requests=rows.filter(r=>r.group==='brain'&&r.title==='Reply received');
        const known=requests.filter(r=>Number.isFinite(r.info.usd));
        if(requests.length)detail.append(txt('h2',t('直近のAI使用量')),fields({requests:requests.length,tokens:requests.reduce((n,r)=>n+(r.info.tokens||0),0),usd:known.length?known.reduce((n,r)=>n+r.info.usd,0):undefined,priced:known.length}));
        detail.append(note('イベントを選ぶと詳細が表示されます。'));
      }
    }
    function rowButton(r){
        const dot=make('i');dot.style.background=color[r.group];
        const v=r.info, suffix=v.code||v.intent||v.stage||(v.total!=null?v.total+' ms':v.ms!=null?v.ms+' ms':v.provider||v.via||'');
        const item=make('button',{className:'row',title:t(groups[r.group]),onclick:()=>{selected=selected===r.id?null:r.id;select();showDetails();}},txt('time',localTime(r.at)),dot,txt('span',t(r.title),'summary'),txt('small',String(suffix)));
        item.dataset.id=r.id;
        const preview=r.detail.request||r.detail.response||Object.values(r.detail)[0];
        if(preview)item.append(txt('span',preview.slice(0,100),'preview'));
        return item;
    }
    function drawEvents(){
      if(!stream)return;
      const shown=list(),keep=new Set(shown);
      count.textContent=shown.length+' / '+rows.length;
      if(selected && !shown.some(r=>r.id===selected))selected=null;
      // Insert only new events. Keep focus, the reader's scroll position and expanded details.
      const anchor=stream.scrollTop>2 && keep.has(drawn[0])?nodes.get(drawn[0]):null;
      const offset=anchor?.offsetTop;
      for(const row of drawn)if(!keep.has(row))nodes.get(row).remove();
      if(!drawn.length)events.replaceChildren();
      let next=events.firstElementChild;
      for(const row of shown){
        if(!nodes.has(row))nodes.set(row,rowButton(row));
        const button=nodes.get(row);
        if(next===button)next=next.nextElementSibling;
        else events.insertBefore(button,next);
      }
      if(!shown.length)events.append(box('empty',txt('h2',t(query?'一致するイベントはありません。':page==='errors'?'エラーはありません。':'イベントを待っています。')),note(query?'検索や絞り込みを変更してください。':page==='performance'?'通話で話すと、返事までの時間を表示します。':'通話や入力、テストをすると、ここに記録されます。')));
      if(anchor)stream.scrollTop+=anchor.offsetTop-offset;
      drawn=shown;select();showDetails();
    }
    function select(){
      const current=selected?nodes.get(drawn.find(r=>r.id===selected)):null;
      if(activeButton===current)return;
      activeButton?.removeAttribute('aria-current');
      activeButton=current;
      current?.setAttribute('aria-current','true');
    }
    async function audio(file){
      if(!file)return;
      if(file.size>12e6)return flash('12 MB以下の音声を選んでください。');
      const ctx=new OfflineAudioContext(1,1,16000);
      try{
        const decoded=await ctx.decodeAudioData(await file.arrayBuffer());
        const mono=decoded.getChannelData(0).subarray(0,16000*12), pcm=new Int16Array(mono.length);
        for(let i=0;i<mono.length;i++)pcm[i]=Math.round(Math.max(-1,Math.min(1,mono[i]))*32767);
        const bytes=new Uint8Array(pcm.buffer);let binary='';
        for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        if(!win.closed && enabled() && page==='tools'){result.textContent=t('聞き取り中…');command('audio',{pcm:btoa(binary)});}
      }catch{flash('音声を読み込めませんでした。');}
    }
    function tests(){
      const input=make('input',{type:'text',placeholder:t('例：今何時？'),maxLength:500});
      const parse=()=>{if(input.value.trim())command('sentence',{text:input.value});};
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)parse();};
      const file=make('input',{type:'file',accept:'audio/*',onchange:()=>{audio(file.files[0]);file.value='';}});
      const ai=btn('選択中のAIを試す',async()=>{
        if(!win.confirm(t('短い文とテスト画像を選択中のAIに送ります。使用量がかかることがあります。続けますか？')))return;
        ai.disabled=true;result.textContent=t('接続を確認中…');
        try{
          const r=await fetch('/brain-service',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'devProbe'}),signal:AbortSignal.timeout(92000)});
          const data=await r.json();result.textContent=t(data.message||'テストに失敗しました。');
        }catch{result.textContent=t('テストに失敗しました。');}finally{ai.disabled=false;}
      });
      result=txt('pre',t('テスト結果はここに表示されます。')); result.id='testResult';result.setAttribute('role','status');
      tools=box('pane',box('tools',make('section',{},txt('h2',t('文を試す')),note('操作を実行せずに判定だけを確認します。会話や記憶には追加しません。'),
        box('inline',input,btn('判定する',parse,'primary')),txt('h2',t('マイク入力を再現')),note('音声の最初の12秒をPC内の認識器で試します。通話中は使えません。'),
        box('inline',make('label',{className:'file'},t('音声を選ぶ'),file)),txt('h2',t('接続テスト')),note('状態の確認はPC内だけで行います。AIのテストは確認後に送信します。'),
        box('inline',btn('状態を確認',()=>command('check')),ai)),make('section',{},txt('h2',t('結果')),result)));
      content.append(tools);
    }
    function build(){
      for(const [i,key] of Object.keys(groups).entries())nav.children[i].setAttribute('aria-current',page===key?'page':'false');
      activeButton?.removeAttribute('aria-current');activeButton=detailKey=null;drawn=[];
      content.replaceChildren();stream=detail=result=events=search=null;exp.disabled=page==='tools';
      if(page==='tools'){tests();return;}
      if(page==='hearing')content.append(box('inline',txt('small',t('マイクの波形')),make('canvas',{id:'wave'})));
      search=make('input',{type:'search',placeholder:t('イベントを検索'),value:query,oninput:()=>{query=search.value.toLowerCase();drawEvents();}});
      const bar=box('bar',search);
      if(page==='timeline'){
        const select=make('select',{ariaLabel:t('絞り込み')},make('option',{value:'all',textContent:t('すべて')}),
          ...Object.entries(groups).filter(([k])=>k!=='tools').map(([k,v])=>make('option',{value:k,textContent:t(v)})));
        select.onchange=()=>{filter=select.value;drawEvents();};bar.append(select);
      }
      count=txt('small','','push');bar.append(count);
      events=box('');stream=box('stream',box('sidehead',txt('b',t(groups[page])),txt('small',t('新しい順'),'push')),events);
      detail=box('detail');content.append(bar,box('split',stream,detail));drawEvents();drawWave();
    }
    function refresh(){
      stale=performance.now()-last>4500;
      live.textContent=t(paused?'停止中':stale?'更新待ち':'受信中'); live.className='lamp'+(paused||stale?' warn':'');
      for(const [k,[name,unit]] of Object.entries(meters)){
        const values=samples.map(s=>s[k]),n=values.at(-1);
        const num=Number.isFinite(n)&&(!stale||paused)?(unit==='GiB'?(n/1024).toFixed(1):n)+(unit?' '+unit:''):'—';
        $(k).textContent=num;
        $(k).parentElement.parentElement.title=name+' · '+t('過去60秒。空白は未取得です。')+' '+values.map(v=>v??'—').join(' ');
        chart($(k+'Plot'),Array(60-values.length).fill(null).concat(values),unit==='%'?100:k==='ram'?latest.maxRam||1:Math.max(1,...values.filter(Number.isFinite)),palette[stale&&!paused?'--dim':k==='fps'?'--green':'--pink']);
      }
      showDetails();
    }
    let pending, closed=false;
    function add(row){
      rows.unshift(row);if(rows.length>300)rows.pop();
      if(!pending)pending=setTimeout(()=>{pending=null;drawEvents();},16);
    }
    function receive(m){
      if(m.test && result){result.textContent=JSON.stringify(m.test,null,2);return;}
      if(paused)return;
      if(m.row){
        if(!priv.checked)m.row.detail={};
        add(m.row);
      }
      if(m.metrics){
        last=performance.now();
        const s=status();
        latest={...m.state,...m.metrics,...s,window:priv.checked?m.window:''};
        samples.push({...m.metrics,fps:s.fps});if(samples.length>60)samples.shift();
        refresh();
      }
    }
    function mic(data){
      if(paused||page!=='hearing')return;
      const a=new Int16Array(data);
      for(let i=0;i<a.length;i+=32){
        let peak=0;for(let j=i;j<i+32&&j<a.length;j++)if(Math.abs(a[j])>Math.abs(peak))peak=a[j];
        wave.push(peak/32768);
      }
      wave=wave.slice(-960);lastMic=performance.now();waveDirty=true;
    }
    function drawWave(){
      if(page!=='hearing')return;
      chart($('wave'),Array(960-wave.length).fill(0).concat(wave),1,palette['--pink'],true);
      waveDirty=false;
    }
    const timer=setInterval(()=>{
      if(win.closed||!enabled()){close();return;}
      if(!paused && performance.now()-last>4500 && !stale)refresh();
      if(page==='hearing'&&!paused){
        if(wave.length && performance.now()-lastMic>300){wave=[];waveDirty=true;}
        if(waveDirty)drawWave();
      }
    },120);
    const onError=e=>{if(!paused)add({id:-(++serial),at:Date.now(),group:'errors',title:'Page error',info:{line:e.lineno,column:e.colno},detail:{}});};
    window.addEventListener('error',onError);
    const themes=new MutationObserver(()=>{if(!closed&&!win.closed){syncTheme();refresh();drawWave();}});
    themes.observe(document.documentElement,{attributes:true,attributeFilter:['style','data-theme']});
    function destroy(){
      if(closed)return;closed=true;themes.disconnect();clearInterval(timer);clearTimeout(pending);window.removeEventListener('error',onError);
      rows=[];samples=[];wave=[];latest={};command('close');if(!win.closed)win.close();
    }
    view={win,receive,mic,destroy};
    win.addEventListener('pagehide',()=>{if(view?.win===win)close();},{once:true});
    win.addEventListener('resize',()=>{refresh();drawWave();});
    win.addEventListener('keydown',e=>{if(e.key==='Escape'&&doc.activeElement?.tagName!=='INPUT')close();});
    build();refresh();command('open');
  }
  window.addEventListener('keydown',e=>{if(enabled() && e.ctrlKey&&e.shiftKey&&!e.altKey&&e.code==='KeyD'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)open();}},true);
  window.addEventListener('pagehide',close);
  return {open,close,receive:m=>view?.receive(m),mic:data=>view?.mic(data)};
}
