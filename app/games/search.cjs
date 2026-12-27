'use strict';
const R=require('./rules.cjs'), sh=require('./shogi.cjs');
const value={K:20000,Q:930,R:510,B:330,N:320,P:100};
const worth={K:20000,R:1000,D:1290,B:860,H:1150,G:550,S:470,N:330,L:290,P:100,T:530,M:520,U:510,V:540};
const mate=1e7;
function chessEval(c) {
  let score=0;
  for (let i=0;i<120;i++) {
    if (i&8) {i+=7; continue;}
    const p=c._board[i];
    if (!p) continue;
    const s=p.color==='w'?1:-1, r=s>0?7-(i>>4):i>>4;
    const mid=7-Math.abs((i&7)-3.5)-Math.abs(r-3.5);
    const bonus=p.type==='p'?r*r*3+mid*4:p.type==='k'? -mid*10+(r===0 && [2,6].includes(i&7)?40:0):
      p.type==='n'||p.type==='b'?mid*9+(r?12:0):mid*2;
    score+=s*(value[p.type.toUpperCase()]+bonus);
  }
  return score;
}
function shogiEval(g) {
  let score=0;
  for (let i=0;i<81;i++) {
    const p=g.b[i].toUpperCase(), s=sh.side(g.b[i]);
    if (!s) continue;
    const r=s>0?8-Math.floor(i/9):Math.floor(i/9);
    score+=s*(worth[p]+(p==='K'?-10*r:4*r));
    if ('GS'.includes(p)) {
      const k=g.b.indexOf(sh.owned('K',s));
      if (Math.abs(i%9-k%9)<=1 && Math.abs(i-k)<=10) score+=s*30;
    }
  }
  for (const p of g.hand) score+=sh.side(p)*worth[p.toUpperCase()]*1.08;
  return score;
}
function othelloEval(g,moves) {
  let score=0, empty=0;
  g.b.forEach((p,i)=>{
    if (p==='.') {empty++; return;}
    const x=i%8,y=i>>3, a=Math.min(x,7-x), b=Math.min(y,7-y);
    const close=a<=1 && b<=1 && g.b[(x<4?0:7)+(y<4?0:56)]==='.';
    score+=sh.side(p)*(a+b===0?900:close?(a*b?-330:-140):!a||!b?45:5);
  });
  if (empty<12) score+=g.b.reduce((a,p)=>a+sh.side(p)*20,0);
  return score+g.s*36*(moves.length-R.discs({...g,s:-g.s}).length);
}
// Score a possible placement in both colours. Keep forced replies ahead of the width cutoff.
function threat(b,j,s) {
  let score=0;
  for (const [x,y] of R.axes) {
    const a=R.run(b,15,j,x,y,s), d=R.run(b,15,j,-x,-y,s);
    if (a+d>=4) return 1e6;
    const open=t=>j%15+t*x>=0 && j%15+t*x<15 && b[j+t*(x+15*y)]==='.';
    const ends=Number(open(a+1))+Number(open(-d-1));
    score+=(!ends?0:ends===2?[2,40,800,40000]:[0,5,70,3500])[a+d];
  }
  return score;
}
function candidates(g) {
  const out=[];
  g.b.forEach((p,j)=>{
    if (p!=='.') return;
    const a=threat(g.b,j,g.s), d=threat(g.b,j,-g.s);
    if (a+d>16 || j===112) out.push({j,a,d,priority:a*1.1+d});
  });
  out.sort((a,b)=>b.priority-a.priority);
  if (out[0]?.a>=1e6) return out.slice(0,1);
  if (out.some(m=>m.d>=1e6)) return out.filter(m=>m.d>=1e6);
  return out.slice(0,12);
}
function evaluate(g,moves) {
  if (g.chess) return chessEval(g.chess);
  if (g.kind==='shogi') return shogiEval(g);
  if (g.kind==='othello') return othelloEval(g,moves);
  return g.s*(Math.max(0,...moves.map(m=>m.a))*1.2-Math.max(0,...moves.map(m=>m.d)));
}
function priority(g,m) {
  if (g.chess) return (m.promotion?900:0)+(m.captured?10*value[m.captured.toUpperCase()]-value[m.piece.toUpperCase()]/10:0);
  if (g.kind==='shogi') return (m.up?worth[m.up]-worth[m.p]:0)+(worth[g.b[m.j].toUpperCase()]||0)*2;
  return [0,7,56,63].includes(m.j)?500:m.flips.length;
}
function choose(g,legal,level,ms=[0,120,490,1450][level]) {
  const pick=l=>l[Math.floor(Math.random()*l.length)];
  if (level===0 || legal.length===1) return {move:pick(legal)};
  const deadline=Date.now()+ms, timeout={}, c=g.chess;
  let best,score,root,principal,nodes=0;
  function search(pos,depth,alpha,beta,ply) {
    if ((++nodes&15)===0 && Date.now()>=deadline) throw timeout;
    const s=pos.s;
    let list;
    if (c) {
      // Pinned chess.js 1.4.0. Skip SAN/FEN construction inside the tree only.
      list=c._moves();
      if (!list.length) return c.isCheck()?ply-mate:0;
      if (c.isThreefoldRepetition() || c.isDrawByFiftyMoves() || c.isInsufficientMaterial()) return 0;
    } else {
      list=pos.kind==='gomoku'?candidates(pos):R.moves(pos);
      const end=R.result(pos,list);
      if (end) return s*end.winner*(mate-ply);
    }
    let high=-Infinity;
    if (depth<=0) {
      high=s*evaluate(pos,list);
      if (depth<=-3 || level<2 || (!c && pos.kind!=='shogi')) return high;
      const check=c?c.isCheck():pos.log.at(-1).check;
      if (check) high=-Infinity;
      else {
        if (high>=beta) return high;
        alpha=Math.max(alpha,high);
        list=list.filter(m=>c?m.captured||m.promotion:pos.b[m.j]!=='.'||m.up);
      }
    }
    if (pos.kind!=='gomoku') list.sort((a,b)=>priority(pos,b)-priority(pos,a));
    if (!ply && principal) {
      const i=list.findIndex(m=>c?m.from===principal.from && m.to===principal.to && m.promotion===principal.promotion:
        m.i===principal.i && m.j===principal.j && m.p===principal.p && m.up===principal.up);
      if (i>0) list.unshift(...list.splice(i,1));
    }
    for (const m of list) {
      let v;
      if (c) {
        c._makeMove(m); c._incPositionCount();
        try { v=-search({s:-s,chess:c},depth-1,-beta,-alpha,ply+1); }
        finally { c._decPositionCount(c._hash); c._undoMove(); }
      } else {
        const next=R.play(pos,m);
        v=next.s===s?search(next,depth-1,alpha,beta,ply+1):-search(next,depth-1,-beta,-alpha,ply+1);
      }
      if (v>high) {high=v; if (!ply) root=m;}
      alpha=Math.max(alpha,v);
      if (alpha>=beta) break;
    }
    return high;
  }
  try {
    for (let depth=1;depth<=[0,1,4,16][level];depth++) {
      score=search(g,depth,-Infinity,Infinity,0);
      principal=root;
      const idx=x=>(x>>4)*8+(x&7);
      best=legal.find(m=>c?m.i===idx(root.from) && m.j===idx(root.to) && m.up===root.promotion?.toUpperCase():
        m.i===root.i && m.j===root.j && m.up===root.up && m.p===root.p);
      if (Math.abs(score)>mate-100 || Date.now()>=deadline) break;
    }
  } catch(e) { if (e!==timeout) throw e; }
  return {move:best||pick(legal),score};
}
module.exports={choose,threat};
