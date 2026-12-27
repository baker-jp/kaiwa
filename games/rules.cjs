'use strict';
const {Chess}=require('chess.js'), sh=require('./shogi.cjs');
const {side,owned}=sh;
const sizes={chess:8,shogi:9,othello:8,gomoku:15};
function start(kind) {
  const n=sizes[kind], g={kind,n,s:1,b:Array(n*n).fill('.'),log:[]};
  if (kind==='chess') {
    g.chess=new Chess();
    sync(g);
  } else if (kind==='shogi') {
    g.b=[...'lnsgkgsnl.r.....b.ppppppppp'+'.'.repeat(27)+'PPPPPPPPP.B.....R.LNSGKGSNL'];
    g.hand=''; g.log=[sh.record(g)];
  } else if (kind==='othello') {
    g.b[27]=g.b[36]='x'; g.b[28]=g.b[35]='X';
  }
  return g;
}
function sync(g) {
  g.b=g.chess.board().flat().map(v=>v ? owned(v.type.toUpperCase(),v.color==='w'?1:-1) : '.');
  g.s=g.chess.turn()==='w'?1:-1;
}
function square(g,i) {
  if (i<0) return '';
  const r=Math.floor(i/g.n), f=i%g.n;
  return g.kind==='shogi' ? ''+(9-f)+(r+1) : 'abcdefghijklmno'[f]+(g.kind==='chess'?8-r:r+1);
}
const id=(g,m)=> (m.i===-1 ? m.p+'*' : m.i==null?'':square(g,m.i))+square(g,m.j)+(m.up?(g.kind==='shogi'?'+':m.up.toLowerCase()):'');
const index=a=>(8-Number(a[1]))*8+a.charCodeAt(0)-97;
const axes=[[1,0],[0,1],[1,1],[1,-1]];
const dirs=axes.concat(axes.map(([x,y])=>[-x,-y]));
function run(b,n,i,dx,dy,s) {
  let x=i%n, l=0;
  while ((x+=dx)>=0 && x<n && (i+=dx+n*dy)>=0 && i<b.length && side(b[i])===s) l++;
  return l;
}
function five({b,n},j,s) {
  return axes.some(([x,y])=>run(b,n,j,x,y,s)+run(b,n,j,-x,-y,s)>=4);
}
function discs({b,s}) {
  const out=[];
  for (let j=0;j<64;j++) if (b[j]==='.') {
    const flips=[];
    for (const [x,y] of dirs) {
      const l=run(b,8,j,x,y,-s), step=x+y*8;
      if (l && j%8+x*(l+1)>=0 && j%8+x*(l+1)<8 && b[j+step*(l+1)]===owned('X',s))
        for (let k=1;k<=l;k++) flips.push(j+step*k);
    }
    if (flips.length) out.push({j,flips});
  }
  return out;
}
function moves(g) {
  if (g.kind==='chess') return g.chess.moves({verbose:true}).map(m=>({
    i:index(m.from),j:index(m.to),p:m.piece.toUpperCase(),up:m.promotion?.toUpperCase(),san:m.san
  }));
  if (g.kind==='shogi') return sh.moves(g);
  if (g.kind==='othello') return discs(g);
  const out=[];
  g.b.forEach((p,j)=>{if(p==='.') out.push({j});});
  return out;
}
function play(g,m) {
  const next={...g,s:-g.s,last:m,pass:false};
  if (g.kind==='chess') {
    // The session keeps the full chess.js history. Undo and restore replay the move list.
    g.chess.move(m.san);
    sync(next);
  } else if (g.kind==='shogi') {
    Object.assign(next,sh.advance(g,m));
    next.log=g.log.concat(sh.record(next));
  } else {
    next.b=g.b.slice();
    for (const j of [m.j,...m.flips||[]]) next.b[j]=owned('X',g.s);
    if (g.kind==='othello' && !discs(next).length && discs({...next,s:g.s}).length) {
      next.s=g.s; next.pass=true;
    }
  }
  return next;
}
function result(g,legal) {
  if (g.kind==='chess') {
    const c=g.chess;
    if (!legal.length) return c.isCheck()?{winner:-g.s,reason:'Checkmate'}:{winner:0,reason:'Stalemate'};
    const reason=c.isInsufficientMaterial()?'駒が足りない':c.isThreefoldRepetition()?'同じ形が三回':c.isDrawByFiftyMoves()?'五十手':'';
    if (reason) return {winner:0,reason};
  } else if (g.kind==='shogi') {
    if (!legal.length) return {winner:-g.s,reason:'動かせる手がない'};
    return sh.repetition(g.log) || (sh.declaration(g)?{winner:g.s,reason:'入玉'}:null);
  } else if (g.kind==='othello') {
    if (!legal.length) return {winner:Math.sign(g.b.reduce((a,p)=>a+side(p),0)),reason:'置ける所がない'};
  } else {
    if (g.last && five(g,g.last.j,-g.s)) return {winner:-g.s,reason:'五つ並んだ'};
    if (!legal.length) return {winner:0,reason:'盤がいっぱい'};
  }
}
module.exports={start,moves,play,result,square,id,axes,run,five,sizes,discs};
