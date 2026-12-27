'use strict';
const R=require('./rules.cjs'), V=require('./voice.cjs'), {choose}=require('./search.cjs');
const sh=require('./shogi.cjs');
const levels=['入門','ふつう','強い','かなり強い'];
const valid=k=>typeof k==='string' && Object.hasOwn(R.sizes,k);
function question(g,list) {
  if (list.length===1) return V.describe(g,list[0],true)+'、でいい？';
  if (list.length>3 && list.some(m=>m.j!==list[0].j)) return 'どこにする？';
  if (list.every(m=>m.i===list[0].i && m.j===list[0].j) && list.some(m=>m.up))
    return g.chess?'何にする？':'成る？ 成らない？';
  if (list.some(m=>m.i===-1) && list.some(m=>m.i>=0)) return '打つ？ 動かす？';
  if (list.length>3) return 'どこから？';
  const same=list.every(m=>m.j===list[0].j && m.i>=0);
  return [...new Set(list.map(m=>same?V.read(R.square(g,m.i))+'から':V.describe(g,m)))].join('？ それとも、')+'？';
}
function remark(game,score) {
  const n=game.ids.length, prev=game.score;
  if (Number.isFinite(score)) game.score=score;
  if (!game.remarks || n<5 || n-(game.spoke||0)<9) return '';
  const scale=game.kind==='gomoku'?900:game.kind==='othello'?450:270;
  const line=game.slow?'ふふ、じっくり考えたね。':
    prev>scale && score<0?'あれ、追いつかれた？':
    prev<-scale && score>0?'おっ、巻き返してきたかも。':
    score-prev>scale?'えへへ、そこ、もらっちゃうよ。':'';
  if (line) game.spoke=n;
  return line;
}
class Table {
  constructor(data={},save=()=>{}) {
    this.data=data; this.save=save; this.rev=0; this.pending=[];
    data.slots||={}; data.ratings||={};
  }
  get level() { return this.game.level==='auto'?this.game.rating:this.game.level; }
  refresh() {
    this.legal=R.moves(this.g);
    this.end=R.result(this.g,this.legal);
    this.pending=[];
    this.since=Date.now();
  }
  restore(game) {
    this.game=game;
    this.g=R.start(game.kind);
    for (const id of game.ids) {
      const m=R.moves(this.g).find(m=>R.id(this.g,m)===id);
      if (!m) throw Error('Invalid saved move');
      this.g=R.play(this.g,m);
    }
    this.refresh();
    if (game.resigned) this.end={winner:-game.user,reason:'Resignation'};
  }
  view() {
    const {game,g,end}=this;
    const view={t:'board',rev:this.rev,saved:Object.keys(this.data.slots).filter(valid)};
    if (!game) return view;
    const show=m=>({id:R.id(g,m),i:m.i,j:m.j,p:m.p,up:m.up});
    return {...view,kind:g.kind,n:g.n,b:g.b,s:g.s,user:game.user,hand:g.hand,end,level:game.level,
      strength:levels[this.level],remarks:game.remarks,last:g.last && show(g.last),count:game.ids.length,
      pass:g.pass,check:g.chess?.isCheck()||g.log.at(-1)?.check,
      legal:!end && g.s===game.user?this.legal.map(show):[],choices:this.pending.map(show)};
  }
  commit() {
    const {game,end}=this;
    if (game && game.level==='auto') this.data.ratings[game.kind]=Math.max(0,Math.min(3,game.rating+(end?.winner||0)*game.user));
    if (game) game.done=!!end;
    this.save(this.data);
    this.rev++;
  }
  get thinking() { return !!this.game && !this.end && this.g.s!==this.game.user; }
  finish() {
    return !this.end?'':!this.end.winner?'引き分けだね。':this.end.winner===this.game.user?'あー、負けちゃった！':'やった、勝った！';
  }
  place(m,her=false,score) {
    const {game,g}=this;
    if (!her) game.slow=Date.now()-this.since>45000;
    game.sides.push(g.s);
    game.ids.push(R.id(g,m));
    this.g=R.play(g,m);
    this.refresh();
    const line=her?remark(game,score):'';
    game.lastLine=V.describe(g,m,her && this.needsSource);
    this.commit();
    return (her?game.lastLine+'。':'')+(this.finish() || (this.g.pass?(her?'パスだね。':'私、パスだ。'):line));
  }
  respond() {
    if (!this.thinking) return;
    const {move,score}=choose(this.g,this.legal,this.level);
    this.needsSource=this.legal.some(m=>m.i!==move.i && m.p===move.p && m.j===move.j);
    return this.place(move,true,score);
  }
  handle({op,kind,level,user,remarks,id,spec,alt,rev}) {
    const {data,game,g}=this;
    if (op==='resume') kind=data.last;
    if (['new','open','resume'].includes(op)) {
      if (!valid(kind)) return 'まだ対局してないよ。';
      let slot=data.slots[kind];
      if (op==='new' || !slot || (op==='open' && slot.done)) {
        slot=data.slots[kind]={kind,ids:[],sides:[],user:user===-1?-1:1,level:levels[level] && Number.isInteger(level)?level:'auto',
          rating:data.ratings[kind]??1,remarks:remarks!==false};
      }
      this.restore(slot);
      data.last=kind;
      this.commit();
      return this.thinking?'':slot.ids.length?'続き、やろっか。':'先にどうぞ。';
    }
    if (!game) return;
    if (op==='pause') {
      this.game=null; this.g=null; this.pending=[]; this.rev++;
      return 'またあとでね。';
    }
    if (op==='repeat') return this.pending.length?question(g,this.pending):game.lastLine||'先にどうぞ。';
    if (op==='undo') {
      if (!game.resigned) {
        // Passes can give either player several moves in succession.
        const i=game.ids.findLastIndex((_,i)=>game.sides[i]===game.user);
        if (i<0) return 'まだ戻せないよ。';
        game.ids.length=game.sides.length=i;
      }
      game.resigned=false; game.done=false; game.score=undefined; game.spoke=0; game.lastLine='';
      this.restore(game); this.commit();
      return '戻したよ。';
    }
    if (this.end) return;
    if (op==='resign') {
      game.resigned=true; this.end={winner:-game.user,reason:'Resignation'}; this.pending=[];
      this.commit(); return 'また遊ぼうね。';
    }
    if (this.thinking) return;
    if (op==='move') {
      if (rev!==this.rev) return;
      const move=this.legal.find(m=>R.id(g,m)===id);
      if (move) return this.place(move);
    }
    if (op!=='voice') return;
    const find=q=>{
      const narrowed=this.pending.length?V.match(g,this.pending,q,true):[];
      return narrowed.length?narrowed:q.choice || (!q.to && !q.same && !q.byPiece && q.castle==null)?[]:V.match(g,this.legal,q,false);
    };
    const list=[...new Set([...find(spec),...alt?find(alt):[]])];
    if (!list.length) {
      const near=V.nearby(g,this.legal,spec);
      if (near.length) {this.pending=near;return question(g,near);}
      return 'ん？ もう一回言って？';
    }
    if (list.length===1) return this.place(list[0]);
    this.pending=list;
    return question(g,list);
  }
}
module.exports={Table,remark};
