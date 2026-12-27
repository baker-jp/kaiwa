import catalog from './cities.cjs';
import { weatherLayer } from './sky.mjs';

export function placePanel(stage) {
  const sky = weatherLayer(stage);
  let status, id, snapshot, expiry;
  function refresh() {
    const place = catalog.city(id);
    const w = snapshot?.id === id && snapshot.weather;
    const age = w ? Date.now() - w.at : Infinity;
    const valid = age >= 0 && age < 3 * 3600000;
    sky.show(valid ? w.kind : null);
    clearTimeout(expiry);
    if (valid) expiry = setTimeout(refresh, 3 * 3600000 - age);
    if (!status) return;
    if (!place) { status.textContent = 'パソコンの時刻に合わせます。'; return; }
    const weather = valid ? catalog.labels[w.kind] + '・' + w.temp + '度' + (age >= 3600000 ? '（前の天気）' : '') :
      snapshot?.id === id && snapshot.next > Date.now() ? '次の更新まで天気はわかりません' : '天気を調べています…';
    status.textContent = place.ja + ' · ' + catalog.local(id, new Date()).time + ' · ' + weather;
  }
  return {
    refresh,
    visibility: sky.visibility,
    update(message) { snapshot = message; refresh(); },
    select(value) { if (value !== id) { id = value; refresh(); } },
    controls(el, div, put) {
      status = el('small');
      refresh();
      return div('彼女の街', el('select', { ariaLabel: '彼女の街', onchange(e) {
        id = e.target.value;
        refresh();
        put({ herCity:id });
      } }, ...[{id:'', ja:'選ばない'}, ...catalog.cities].map(c =>
        el('option', { value:c.id, textContent:c.ja, selected:c.id === id }))),
        status, el('small', { textContent: '彼女が話す時刻と天気が、その街のものになります。雨や雪の日は、後ろにも降ります。' }), el('small', {}, '天気を調べるため、選んだ街のおおよその位置だけを',
          el('a', {href:'https://open-meteo.com/', target:'_blank', rel:'noreferrer', textContent:'Open-Meteo'}),
          'に送ります。街を変えても一時間に一度まで。今いる場所は使いません。'));
    }
  };
}
