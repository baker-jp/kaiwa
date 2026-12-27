'use strict';
const names={チェス:'chess',ちぇす:'chess',将棋:'shogi',しょうぎ:'shogi',オセロ:'othello',おせろ:'othello',リバーシ:'othello',五目並べ:'gomoku',五目ならべ:'gomoku',ごもくならべ:'gomoku',五目:'gomoku'};
const labels={chess:{P:'ポーン',R:'ルーク',N:'ナイト',B:'ビショップ',K:'キング',Q:'クイーン'},
  shogi:{P:'歩',R:'飛車',B:'角',G:'金',S:'銀',N:'桂',L:'香',K:'玉',T:'と金',M:'成香',U:'成桂',V:'成銀',D:'龍',H:'馬'}};
const letters=['エー','ビー','シー','ディー','イー','エフ','ジー','エイチ','アイ','ジェイ','ケー','エル','エム','エヌ','オー'];
const nums=['','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'];
const clean=t=>t.normalize('NFKC').replace(/[\s、。,.!?・…「」\-]/g,'').replace(/^(?:えっと|じゃあ|じゃ|次は|それじゃ|うーん)+/,'').replace(/(?:お願いします|お願い|ください|ちょうだい|だよ|かな|だね|です|でいいよ|ね|(?<!し)よ)$/,'');
function command(text,state={}) {
  if (typeof text!=='string'||text.length>80) return;
  const t=clean(text);
  const start=t.match(/^(?:一緒に|今から|また|ちょっと|ねえ|もう一度)*(.+?)(?:を|で)?(しようか?|しよっか|やろうか?|やる|やろっか|始めて|指そう|やろ|しよ|しない|やらない|の続き(?:やろう|から)?|再開(?:して)?|続けよう|もう一局|最初から|やり直し)?$/);
  if (start && Object.hasOwn(names,start[1])) return {op:/最初から|やり直し|もう一局/.test(t)?'new':'open',kind:names[start[1]]};
  if (/^(?:対局|ゲーム)(?:を|の)?(?:続き|再開して?|再開|続けて|続けよう|戻って)$/.test(t)) return {op:'resume'};
  if (!state.kind) return;
  if (/^(?:待った|まった|待って戻して|一手戻して|一手戻す|今のなし|今の無し|今の取り消し|やり直させて|戻して)$/.test(t)) return {op:'undo'};
  if (/^(?:もう一局|もう一回やろう|最初からやろう)$/.test(t)) return {op:'new',kind:state.kind};
  if (state.end) return;
  if (/^(?:投了(?:する|します)?|参りました|負けました|降参(?:する)?|ギブアップ)$/.test(t)) return {op:'resign'};
  if (/^(?:対局|ゲーム|棋譜)?(?:を)?(?:保存|セーブ|中断|一旦やめ)(?:しよう|して|する|といて|よう)?$|^続きは(?:また|あとで|後で|明日)$/.test(t)) return {op:'pause'};
  if (/^(?:もう一度|もう一回)(?:言って|教えて)$|^今の手は$/.test(t)) return {op:'repeat'};
  const spec=parse(t,state.kind,!!state.choices?.length);
  if (spec) return {op:'voice',spec};
}
function parse(t,kind,pending) {
  const sh=kind==='shogi', chess=kind==='chess', q={};
  if (pending && /^(?:はい|うん|そう|それ|それで|そうそう)$/.test(t)) return {confirm:true};
  if (pending && /^(?:動かす|動かして|盤上の駒|盤上)$/.test(t)) return {board:true};
  if (pending && /^(?:最初|前の|前者|ひとつめ|一つ目)$/.test(t)) return {choice:1};
  if (pending && /^(?:後の|後者|ふたつめ|二つ目)$/.test(t)) return {choice:2};
  if (pending && /^[一二三四五六七八九1-9]番(?:目)?(?:の方|で)?$/.test(t)) return {choice:Number(t[0])||'〇一二三四五六七八九'.indexOf(t[0])};
  if (chess && /^(?:キング側|クイーン側|ショート|ロング)?キャッ?スリング(?:する|して)?$|^O{2,3}$/i.test(t))
    return {castle:/ロング|クイーン|^ooo$/i.test(t)?'c':/キング|ショート|^oo$/i.test(t)?'g':''};
  if (chess && /^[KQRBN][a-h][1-8]$/.test(t)) {q.p=t[0]; t=t.slice(1);}
  const byPiece=/動かして|進めて|突いて|突く|ついて|を打って|を置いて/.test(t);
  if (sh && /打って|打つ/.test(t)) q.drop=true;
  t=t.replace(/(?:に|へ|を)?(?:置いて|置く|打って|打つ|動かして|動かす|進めて|進める|持ってって|持っていって|と指して|行って|いく|行く|取る|取って|お願い|指して|にする|突いて|突く|ついて|にして|でいこう|にしよう|で)$/,'');
  if (sh) {
    if (/打|うつ|うち|持ち駒|手駒/.test(t)) {q.drop=true;t=t.replace(/打ち?|うつ|うち|持ち駒|手駒/g,'');}
    if (/不成|ならず|成らず|成らない|ならない|成りなし/.test(t)) {q.promote=false;t=t.replace(/不成|ならず|成らず|成らない|ならない|成りなし/,'');}
    else if (/成(?:り|る|って)?$|なり$|なる$/.test(t)) {q.promote=true;t=t.replace(/成(?:り|る|って)?$|なり$|なる$/,'');}
    t=t.replace(/にい/g,'2').replace(/ひしゃ|飛(?!車)/g,'飛車').replace(/かく|角行/g,'角').replace(/ぎん|銀将/g,'銀').replace(/きん|金将/g,'金').replace(/けいま?|桂馬/g,'桂').replace(/きょうしゃ|香車/g,'香').replace(/ふ|フ|歩兵|付$|布$/g,'歩').replace(/王将?|玉将/g,'玉').replace(/竜王?|龍王/g,'龍').replace(/同じところ|どう/,'同');
    if (t.includes('同')) {q.same=true;t=t.replace('同','');}
  } else if (chess) t=t.replace(/ないと|内藤/g,'ナイト').replace(/ぽーん|ポン/g,'ポーン').replace(/くいーん|クイーンに昇格/g,'クイーン').replace(/るーく/g,'ルーク');
  for (const [p,name] of Object.entries(labels[kind]||{}).sort((a,b)=>b[1].length-a[1].length)) {
    if (!t.includes(name)) continue;
    if (chess && 'QRBN'.includes(p) && (t.indexOf(name)>0 && /[18一八]/.test(t.slice(0,t.indexOf(name))) || pending && t===name)) q.up=p;
    else q.p=p;
    t=t.replace(name,'');
  }
  const dir=t.match(/右|左|直|寄|上が?る?|引く?/);
  if (dir) {q.dir=dir[0][0];t=t.replace(dir[0],'');}
  if (!sh) {
    ['ワン','ツー','スリー','フォー','ファイブ','シックス','セブン','エイト','ナイン'].forEach((v,i)=>{t=t.replaceAll(v,String(i+1));});
    t=t.replace(/えー|エイ(?!チ)/g,'a').replace(/びー/g,'b').replace(/しー/g,'c').replace(/でぃー|ディ(?!ー)|デー/g,'d').replace(/いー|いい/g,'e').replace(/えふ/g,'f').replace(/じー/g,'g').replace(/エッチ|えいち/g,'h');
    letters.forEach((v,i)=>{t=t.replaceAll(v,String.fromCharCode(97+i));});
  }
  t=t.replace(/イチ|ニ|サン|ヨン|ゴ|ロク|ナナ|ハチ|キュウ/g,x=>String(['','イチ','ニ','サン','ヨン','ゴ','ロク','ナナ','ハチ','キュウ'].indexOf(x)));
  if (sh) t=t.replace(/十|じゅう/g,'');
  t=t.replace(/じゅうに|十二/g,'12').replace(/じゅう|十/g,'@').replace(/[一二三四五六七八九]/g,x=>'〇一二三四五六七八九'.indexOf(x));
  nums.forEach((v,i)=>{if(i && i!==2)t=t.replaceAll(v,String(i));});
  t=t.replace(/しち/g,'7').replace(/@([1-5]?)/g,(_,x)=>'1'+(x||'0')).toLowerCase();
  if (sh) t=t.replace(/^に/,'2').replace(/^([1-9])に(?=$|[^1-9])/,'$12').replace(/^([1-9])の([1-9])/,'$1$2');
  else t=t.replace(/([a-o])(?:の)?に/g,'$12');
  t=t.replace(/から|まで|の方|のやつ|の|を|に|へ|で|番|マス|ます|列|段|目|筋|でしょ/g,'');
  if (chess && /[18]=?[qrbn]$/.test(t)) {q.up=t.at(-1).toUpperCase();t=t.replace(/=?[qrbn]$/,'');}
  const coords=t.match(sh?/[1-9][1-9]/g:/[a-o](?:1[0-5]|[1-9])/g)||[];
  if (coords.join('')!==t || coords.length>2) return;
  if (coords.length===2) q.from=coords.shift();
  if (coords.length) q.to=coords[0];
  if (byPiece && q.p && !q.to) q.byPiece=true;
  if (!q.to && !q.same && !(byPiece && q.p) && (!pending || !Object.keys(q).length)) return;
  return q;
}
function match(g,list,q,pending) {
  const {square}=require('./rules.cjs');
  if (q.confirm) return list.length===1?list:[];
  if (q.choice) return list[q.choice-1]?[list[q.choice-1]]:[];
  const origin=m=>m.i>=0?square(g,m.i):'';
  const source=pending && !q.from && q.to && list.some(m=>origin(m)===q.to) && !list.some(m=>square(g,m.j)===q.to);
  let out=list.filter(m=>{
    const to=square(g,m.j);
    if (q.castle!=null && (!m.san?.startsWith('O') || !to.startsWith(q.castle))) return false;
    if (q.same && m.j!==g.last?.j || q.to && (source?origin(m):to)!==q.to || q.from && origin(m)!==q.from) return false;
    if (q.board && m.i===-1 || q.p && m.p!==q.p || q.drop && m.i!==-1 || q.promote!=null && !!m.up!==q.promote || q.up && m.up!==q.up) return false;
    if (q.dir) {
      if (!(m.i>=0)) return false;
      const dy=g.s*(Math.floor(m.i/g.n)-Math.floor(m.j/g.n));
      if (q.dir==='直' && m.i%g.n!==m.j%g.n || q.dir==='寄' && dy || q.dir==='上' && dy<=0 || q.dir==='引' && dy>=0) return false;
    }
    return true;
  });
  if (q.dir==='右'||q.dir==='左') {
    const col=m=>m.i%g.n*g.s*(q.dir==='右'?1:-1), best=Math.max(...out.map(col));
    out=out.filter(m=>col(m)===best);
  }
  return out;
}
function read(a) {
  return /^[1-9]/.test(a)?nums[a[0]]+'、'+nums[a[1]]:letters[a.charCodeAt(0)-97]+'、'+a.slice(1);
}
// Suggest only plausible corrections. A near match always needs confirmation.
function nearby(g,legal,q) {
  if (!q.to || q.from || q.same || g.kind==='gomoku') return [];
  const {square}=require('./rules.cjs');
  const at=match(g,legal,{to:q.to},false);
  if (at.length && q.p) return at.length<=3?at:[];
  const near=match(g,legal,{...q,to:undefined},false).filter(m=>{
    const a=square(g,m.j);
    return a.length===q.to.length && [...a].filter((c,i)=>c!==q.to[i]).length===1;
  });
  return near.length<=3?near:[];
}
function describe(g,m,full=false) {
  const {square}=require('./rules.cjs'), names=labels[g.kind];
  const from=full && m.i>=0?read(square(g,m.i))+'から、':'';
  const piece=g.kind==='shogi'?({P:'ふ',N:'けい',L:'きょう',K:'ぎょく',B:'かく',T:'ときん',M:'なりきょう',U:'なりけい',V:'なりぎん'}[m.p]||names[m.p]):names?.[m.p];
  return from+read(square(g,m.j))+(piece?'、'+piece:'')+(m.i===-1?'打ち':m.up?g.kind==='shogi'?'成り':'、'+names[m.up]:'');
}
module.exports={command,match,describe,read,nearby};
