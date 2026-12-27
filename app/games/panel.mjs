const titles={chess:'チェス',shogi:'将棋',othello:'オセロ',gomoku:'五目並べ'};
const samples={chess:'「ナイトを F3 に」',shogi:'「七六歩」「五五銀打」',othello:'「D3 に置いて」',gomoku:'「H8 に置いて」'};
const kanji={K:'玉',R:'飛',B:'角',P:'歩',G:'金',S:'銀',N:'桂',L:'香',T:'と',M:'杏',U:'圭',V:'全',D:'龍',H:'馬'};
const chess={K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'};
const side=p=>p===p.toUpperCase()?1:-1;
function el(tag,text='',className='') {
  return Object.assign(document.createElement(tag),{textContent:text,className});
}
function button(label,onclick,cls='') {
  return Object.assign(el('button',label,cls),{type:'button',onclick});
}
function select(label,options) {
  const field=el('select');
  field.setAttribute('aria-label',label);
  options.forEach(t=>field.add(new Option(t,t)));
  return field;
}
export function gamePanel(send) {
  const panel=el('section'), toggle=document.querySelector('#bGame');
  panel.id='gamePanel'; panel.lang='ja'; panel.hidden=true;
  panel.setAttribute('aria-label','ゲーム'); document.body.append(panel);
  let state={}, selected=null, options=[], menu=true;
  const action=(op,extra={})=>send({t:'board',op,rev:state.rev,...extra});
  const hide=()=>{panel.hidden=true;};
  toggle.onclick=()=>{
    if (!panel.hidden) return hide();
    panel.hidden=false; menu=!state.kind; render();
    if (!state.saved) action('list');
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape') hide();});
  function setup() {
    const kind=select('ゲームの種類',Object.values(titles)), level=select('強さ',['ちょうどよく','入門','ふつう','強い','かなり強い']);
    const player=select('先に打つ人',['自分が先','相手が先']);
    const advanced=el('details'), remarks=el('input'), label=el('label',' たまに一言');
    remarks.type='checkbox'; remarks.checked=true; label.prepend(remarks);
    advanced.append(el('summary','くわしい設定'),label);
    advanced.append(el('p','「ちょうどよく」は、勝ち負けで強さが変わります。'));
    const row=el('div','','gameActions');
    const key=()=>Object.keys(titles)[kind.selectedIndex];
    kind.value=titles[state.kind]||'チェス';
    const fresh=button('始める',()=>{
      if (state.saved?.includes(key()) && !confirm('残してある'+kind.value+'を消して、新しく始めますか。')) return;
      action('new',{kind:key(),user:player.selectedIndex?-1:1,level:level.selectedIndex-1,remarks:remarks.checked});
    },'primary');
    const resume=button('続きから',()=>action('open',{kind:key()}));
    kind.onchange=()=>{resume.hidden=!state.saved?.includes(key()); fresh.textContent=resume.hidden?'始める':'新しく始める';};
    kind.onchange(); row.append(resume,fresh);
    const fields=el('div','','gameActions'); fields.append(kind,level,player);
    panel.append(fields,advanced,row,el('small','「将棋しよう」と、声でも始められます。途中でやめても残ります。'));
    if (state.kind) panel.append(button('盤に戻る',()=>{menu=false; render();}));
  }
  function render() {
    const {kind,n,s,b,user,legal,end,hand,last,choices}=state;
    const title=el('div','','gameTitle');
    title.append(el('strong',menu?'ゲーム':titles[kind]),button('とじる',hide));
    panel.replaceChildren(title);
    if (state.error) return panel.append(el('p',state.error),button('もう一度',()=>action('list')));
    if (menu || !kind) return setup();
    const sh=kind==='shogi', ch=kind==='chess', stones=!ch&&!sh;
    const file=x=>sh?9-x:'abcdefghijklmno'[x], rank=y=>ch?8-y:y+1;
    const name=i=>String(file(i%n))+rank(Math.floor(i/n));
    const turn=end?(end.winner===0?'引き分け':end.winner===user?'あなたの勝ち':'相手の勝ち')+'（'+end.reason+'）':
      (state.pass?'パス。':'')+(s===user?'あなたの番':'考え中…')+(state.check?'　王手':'');
    const status=el('div','','gameTitle'); status.setAttribute('aria-live','polite');
    const count=p=>b.filter(v=>v===p).length;
    status.append(el('b',turn),el('small',(last?.id||'')+(kind==='othello'?'   ● '+count('X')+'  ○ '+count('x'):'')));
    panel.append(status);
    function play(m) { action('move',{id:m.id}); }
    const source=m=>m.i===-1?m.p:m.i;
    function pick(v) {selected=selected===v?null:v; options=[]; render();}
    function held(owner) {
      const row=el('div','','gameHand');
      row.append(el('small',owner===user?'自分':'相手'));
      const pieces=[...hand].filter(p=>side(p)===owner);
      for (const p of new Set(pieces)) {
        const key=p.toUpperCase(), how=pieces.filter(x=>x===p).length;
        const btn=button(kanji[key]+(how>1?' ×'+how:''),()=>pick(key),owner===user&&selected===key?'primary':'');
        btn.disabled=owner!==user || !legal.some(m=>source(m)===key); row.append(btn);
      }
      panel.append(row);
    }
    if (sh) held(-user);
    const grid=el('div','','gameGrid '+kind);
    grid.style.setProperty('--n',n);
    const order=Array.from({length:n},(_,i)=>user===1?i:n-1-i);
    grid.append(el('span'));
    for (const x of order) grid.append(el('span',file(x)));
    for (const y of order) {
      grid.append(el('span',rank(y)));
      for (const x of order) {
        const i=y*n+x, p=b[i], key=p.toUpperCase();
        const fits=legal.filter(m=>m.j===i && (stones || source(m)===selected));
        const can=legal.some(m=>m.i===i);
        const btn=button('',()=>{
          if (fits.length===1) play(fits[0]);
          else if (fits.length) {options=fits; render();}
          else if (can) pick(i);
          else pick(null);
        },[(x+y)%2?'dark':'',last && (last.i===i||last.j===i)?'last':'',selected===i?'selected':'',fits.length?'target':''].join(' '));
        btn.disabled=!legal.length;
        btn.setAttribute('aria-label',name(i)+(p==='.'?'':' '+(side(p)===user?'自分の':'相手の')+(sh?kanji[key]:key)));
        if (p!=='.') {
          const piece=el('i',sh?kanji[key]:ch?chess[key]:'',side(p)===1?'first':'second');
          if (sh && side(p)!==user) piece.classList.add('down');
          if (sh && 'TMUVHD'.includes(key)) piece.classList.add('promoted');
          btn.append(piece);
        }
        grid.append(btn);
      }
    }
    panel.append(grid);
    if (sh) held(user);
    const moves=options.length?options:choices;
    if (moves.length) {
      const row=el('div','','gameActions');
      row.append(el('b','どの手？'));
      moves.forEach((m,i)=>row.append(button((i+1)+'　'+(options.length?sh?(m.up?'成る':'成らない'):({Q:'クイーン',B:'ビショップ',R:'ルーク',N:'ナイト'}[m.up]||m.id):m.id),()=>play(m))));
      panel.append(row);
    }
    const tools=el('div','','gameActions');
    tools.append(button('待った',()=>action('undo')),button('残して休む',()=>action('pause')),
      button('ほかのゲーム',()=>{menu=true;render();}));
    if (!end) tools.append(button('投了',()=>{if(confirm('投了しますか。')) action('resign');}));
    const sideName=sh?(user===1?'先手':'後手'):ch===(user===1)?'白':'黒';
    panel.append(tools,el('small',sideName+'　'+(state.level==='auto'?'ちょうどよく：':'')+state.strength+'   '+samples[kind]+'「待った」'));
  }
  return m=>{
    const open=m.kind && (!state.kind || m.kind!==state.kind || !m.count || menu);
    if (state.kind && !m.kind && !m.error) hide();
    state=m; selected=null; options=[]; menu=!m.kind;
    if (open || m.choices?.length || m.error) panel.hidden=false;
    render();
  };
}
