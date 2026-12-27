'use strict';
// Uppercase moves toward row zero. A captured piece always returns to its base type.
const promote = { P:'T', L:'M', N:'U', S:'V', R:'D', B:'H' };
const base = Object.fromEntries(Object.entries(promote).map(([a,b]) => [b,a]));
const owned = (p,s) => s === 1 ? p : p.toLowerCase();
const side = p => p === '.' ? 0 : p === p.toUpperCase() ? 1 : -1;
const diag = [[1,1],[1,-1],[-1,1],[-1,-1]], cross = [[1,0],[-1,0],[0,1],[0,-1]];
const gold = [...cross,[-1,-1],[1,-1]], slide = dirs => dirs.map(([x,y]) => [x,y,8]);
const paths = {
  P:[[0,-1]], N:[[-1,-2],[1,-2]], S:[...diag,[0,-1]], K:[...diag,...cross],
  G:gold,T:gold,M:gold,U:gold,V:gold,L:[[0,-1,8]],R:slide(cross),B:slide(diag),
  D:[...slide(cross),...diag],H:[...slide(diag),...cross]
};
const rank = (i,s) => s === 1 ? Math.floor(i/9) : 8-Math.floor(i/9);
const dead = (p,r) => p === 'N' ? r < 2 : (p === 'P' || p === 'L') && !r;
function scan(b,s,visit) {
  for (let i=0;i<81;i++) {
    if (side(b[i]) !== s) continue;
    const p=b[i].toUpperCase();
    for (const [dx,dy,n=1] of paths[p]) {
      let x=i%9, j=i;
      for (let k=0;k<n;k++) {
        x+=dx; j+=dx+dy*9*s;
        if (x<0 || x>8 || j<0 || j>=81 || side(b[j])===s) break;
        if (visit(i,j,p)) return true;
        if (b[j]!=='.') break;
      }
    }
  }
  return false;
}
function check(b,s) {
  const king=b.indexOf(owned('K',s));
  return scan(b,-s,(_,j)=>j===king);
}
function moves({b,s,hand}, first=false) {
  const out=[];
  function legal(i,j,p,drop=false) {
    const old=b[j];
    if (!drop) b[i]='.';
    b[j]=owned(p,s);
    // A pawn checks from one square away. A drop cannot interpose against it.
    const ok=!check(b,s) && !(drop && p==='P' && b[j-9*s]===owned('K',-s)
      && !moves({b,s:-s,hand:''},true).length);
    b[j]=old;
    if (!drop) b[i]=owned(p,s);
    if (!ok) return false;
    if (!drop && promote[p] && (rank(i,s)<3 || rank(j,s)<3)) out.push({i,j,p,up:promote[p]});
    if (!dead(p,rank(j,s))) out.push({i,j,p});
    return first && out.length;
  }
  if (scan(b,s,legal)) return out;
  for (const held of new Set(hand)) {
    if (side(held)!==s) continue;
    const p=held.toUpperCase(), files=new Set();
    if (p==='P') b.forEach((v,i)=>{if(v===held) files.add(i%9);});
    for (let j=0;j<81;j++) if (b[j]==='.' && !dead(p,rank(j,s)) && !files.has(j%9))
      if (legal(-1,j,p,true)) return out;
  }
  return out;
}
function advance({b,s,hand},{i,j,p,up}) {
  b=b.slice();
  if (i<0) hand=hand.replace(owned(p,s),'');
  else b[i]='.';
  if (b[j]!=='.') {
    const q=b[j].toUpperCase();
    hand=[...hand,owned(base[q]||q,s)].sort().join('');
  }
  b[j]=owned(up||p,s);
  return {b,s:-s,hand};
}
function record(g) {
  return {key:g.b.join('')+g.s+g.hand, s:g.s, check:check(g.b,g.s)};
}
function repetition(log) {
  const last=log.at(-1);
  let count=0;
  for (let i=log.length-1;i>=0;i--) if (log[i].key===last.key && ++count===4) {
    for (const s of [last.s,-last.s]) if (log.slice(i+1).every(r=>r.s!==s || r.check))
      return {winner:s,reason:'連続王手の千日手'};
    return {winner:0,reason:'千日手'};
  }
}
// Entering king declaration (27-point rule, automatically claimed).
function declaration({b,s,hand}) {
  if (rank(b.indexOf(owned('K',s)),s)>=3 || check(b,s)) return false;
  const camp=b.filter((p,i)=>side(p)===s && rank(i,s)<3 && p.toUpperCase()!=='K');
  return camp.length>=10 && camp.concat([...hand].filter(p=>side(p)===s))
    .reduce((n,p)=>n+(/[RBHD]/i.test(p)?5:1),0)>=(s===1?28:27);
}
module.exports={moves,advance,check,record,repetition,declaration,side,owned};
