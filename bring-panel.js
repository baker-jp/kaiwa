'use strict';
let panel;
module.exports = function bringPanel(el) {
  if (panel) return panel;
  panel = el('div',{className:'f bring'});
  const note = textContent => el('small',{textContent});
  const button = (textContent,onclick) => el('button',{type:'button',textContent,onclick});
  const status = el('div',{role:'status'}), preview = el('div'), library = el('div');
  const picker = el('input',{type:'file',accept:'.zip,.json,.png,.jsonl,.txt',hidden:true}), open = button('ファイルを選ぶ',()=>picker.click());
  const fields = el('fieldset',{},open,picker,preview,library);
  const kinds = {card:'キャラクター',fact:'覚えること',diary:'日記'};
  panel.append(el('b',{textContent:'ほかのAIのデータを入れる'}),
    note('ChatGPT か Claude の書き出し（zip、json）、SillyTavern のカード（png、json）、設定集（json）、会話（jsonl）、メモ（txt、一行に一つ）。512 MB まで。'),
    note('読むのはこのパソコンだけで、お金はかかりません。入れるものは、次の画面で選びます。'),
    status,fields);
  async function request(data,fn,file) {
    if (fields.disabled) return;
    fields.disabled = true;
    status.textContent = file ? '読んでいます…' : '少し待ってください…';
    try {
      const path = '/bring' + (file ? '?type=' + encodeURIComponent(file.name.split('.').pop().toLowerCase()) : '');
      const r = await fetch(path,data || file ? {method:'POST',headers:{'X-Kaiwa-Import':'local'},body:file || JSON.stringify(data),redirect:'error'} : {cache:'no-store'});
      const result = await r.json();
      if (!r.ok || result.error) { status.textContent = result.error || 'うまくいきませんでした。'; return; }
      status.textContent = '';
      fn(result);
    } catch { status.textContent = 'つながりませんでした。もう一度試してください。'; }
    finally { fields.disabled = false; }
  }
  function drawLibrary({batches,active,index,added}) {
    library.replaceChildren();
    if (added) status.textContent = added + '個、入れました。' +
      (batches.at(-1)?.cards.length ? '下でキャラクターを選ぶと、その子になります。' : '');
    if (!batches.length) return;
    library.append(el('b',{textContent:'入れたもの'}));
    if (active) library.append(button('前の子に戻す',()=>request({action:'restore'},drawLibrary)));
    for (const b of batches.slice().reverse()) {
      const row = el('div',{className:'bringBatch'},note(b.date+'　'+b.count+'個'),
        button('これを取り消す',()=>{
          const extra = active===b.id ? 'キャラクターも前の子に戻ります。' : '';
          if (confirm('これで入れたものを、全部取り消しますか。'+extra)) request({action:'undo',id:b.id},v=>{
            drawLibrary(v); status.textContent='取り消しました。';
          });
        }));
      b.cards.forEach((name,i)=>{
        const use = button(name+(active===b.id && i===index?'（今この子）':' に変える'),()=>{
          if (confirm('この子に変えますか。前の子は残ります。安全のため、AIが自分で考えたパソコンの操作は止まります。'))
            request({action:'use',id:b.id,index:i},drawLibrary);
        });
        use.disabled = active===b.id && i===index;
        row.append(use);
      });
      library.append(row);
    }
  }
  function review({token,items,duplicate,skipped,limited},name) {
    const chosen = new Set(), pageSize = 30;
    let page = 0, kind = '';
    const tabs = el('div',{className:'bringActions'}), list = el('div',{className:'bringList'}), pages = el('div',{className:'bringActions'});
    const apply = button('入れる',()=>request({action:'apply',token,ids:[...chosen]},v=>{ preview.replaceChildren(); drawLibrary(v); }));
    const cancel = button('やめる',()=>request({action:'cancel',token},()=>preview.replaceChildren()));
    const count = () => { apply.disabled = !chosen.size; apply.textContent = '選んだものを入れる（'+chosen.size+'）'; };
    const groups = Object.entries(kinds).map(([id,label])=>({id,label,ids:items.flatMap((x,i)=>x.kind===id?[i]:[])})).filter(g=>g.ids.length);
    function draw() {
      const ids = groups.find(g=>g.id===kind).ids;
      const mark = checked => { for (const id of ids) checked?chosen.add(id):chosen.delete(id); draw(); };
      tabs.replaceChildren(...groups.map(g=>{
        const tab = button(g.label+'（'+g.ids.length+'）',()=>{ kind=g.id; page=0; draw(); });
        tab.setAttribute('aria-pressed',String(g.id===kind));
        return tab;
      }));
      list.replaceChildren(el('div',{className:'bringActions'},button('全部選ぶ',()=>mark(true)),button('全部外す',()=>mark(false))));
      for (const i of ids.slice(page*pageSize,(page+1)*pageSize)) {
        const x = items[i], check = el('input',{type:'checkbox',checked:chosen.has(i),onchange:()=>{ check.checked?chosen.add(i):chosen.delete(i); count(); }});
        const text = el('span',{textContent:(x.d?x.d+'　':'')+x.t});
        if (x.k) text.append(note('言葉：'+x.k));
        if (x.card) for (const [k,title] of [['life','どんな子か'],['heart','性格'],['tie','場面'],['talk','最初のあいさつ']])
          if (x.card[k]) text.append(note(title+'：'+x.card[k]));
        list.append(el('label',{},check,text));
      }
      pages.replaceChildren();
      if (page>0) pages.append(button('前へ',()=>{page--;draw();}));
      if (ids.length>pageSize) pages.append(note((page+1)+' / '+Math.ceil(ids.length/pageSize)));
      if ((page+1)*pageSize<ids.length) pages.append(button('次へ',()=>{page++;draw();}));
      list.scrollTop = 0;
      count();
    }
    preview.replaceChildren(note(name+'：新しい '+items.length+'、もうある '+duplicate+'、読めない '+skipped));
    if (limited) preview.append(note('一度に見られるのは 5,000 個までです。'));
    if (!items.length) { preview.append(note('新しく入れられるものは、ありませんでした。'),cancel); return; }
    preview.append(note('選んだものだけ入ります。30分で消えます。'),
      tabs,list,pages,el('div',{className:'bringActions'},apply,cancel));
    kind = groups[0].id;
    draw();
  }
  picker.onchange = () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    if (file.size>512*1024**2) { status.textContent='512 MB までのファイルにしてください。'; return; }
    request(null,v=>review(v,file.name),file);
  };
  request(null,drawLibrary);
  return panel;
};
