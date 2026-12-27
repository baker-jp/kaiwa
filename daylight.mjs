// Local wall time in whole minutes. No elapsed-time state, so a wake or clock
// correction costs one lookup, even across a date or daylight-saving boundary.
const ease = x => x * x * (3 - 2 * x);
const blend = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const rgb = ([r, g, b]) => Math.round(r) << 16 | Math.round(g) << 8 | Math.round(b);
const fixed = (v, tint = { night: 0xd9def2, eve: 0xffeadc }[v?.t] ?? 0xffffff) =>
  ({ from: v?.f, to: null, mix: 0, wash: [0, 0, 0, 0], tint });

// Colours are sRGB. The first three channels multiply the model, the last
// five describe a wash (RGB, alpha %, alpha % without a night picture).
const night = [217, 222, 242, 16, 27, 66, 13, 30];
const dawn = [255, 235, 226, 255, 170, 132, 12, 14];
const day = [255, 255, 255, 255, 248, 216, 0, 0];
const eve = [255, 231, 214, 246, 125, 62, 12, 14];
const dusk = [234, 221, 235, 93, 62, 112, 11, 20];

export function daylight(variants, selected, date, smooth = true) {
  const first = variants[0], pinned = variants.find(v => v.f === selected);
  if (!first || pinned) return fixed(pinned);
  const minute = date.getHours() * 60 + date.getMinutes();
  const winter = date.getMonth() > 9 || date.getMonth() < 2;
  const rise = winter ? 360 : 300, sunset = winter ? 960 : 1020;
  const file = t => variants.find(v => v.t === t);
  if (!smooth) {
    const part = minute >= rise && minute < sunset ? 'day' : minute >= 720 && minute < sunset + 120 ? 'eve' : 'night';
    return fixed(file(part) || first);
  }

  // Missing illustrations borrow the nearest available time of day.
  const morning = file('day') || file('eve') || first;
  const evening = file('eve') || morning;
  const dark = file('night') || evening;
  const before = rise - 60, after = sunset + 180;
  const stops = [
    [before, night], [rise, dawn], [rise + 90, day],
    [sunset - 60, day], [sunset + 60, eve], [sunset + 120, dusk], [after, night]
  ];
  let light = night;
  for (let i = 1; i < stops.length; i++) {
    const [a, start] = stops[i-1], [b, end] = stops[i];
    if (minute >= a && minute < b) {
      light = blend(start, end, ease((minute - a) / (b - a)));
      break;
    }
  }
  const wash = [...light.slice(3, 6).map(Math.round), Math.round(light[file('night') ? 6 : 7] * 100) / 100];
  const result = { ...fixed(dark, rgb(light)), wash };
  function fade(a, b, start, end) {
    if (minute >= end || a.f === b.f) return { ...result, from: b.f };
    if (minute <= start) return { ...result, from: a.f };
    return { ...result, from: a.f, to: b.f, mix: ease((minute - start) / (end - start)) };
  }
  if (minute < rise + 60) return fade(dark, morning, before, rise + 60);
  if (!file('eve')) return fade(morning, dark, sunset - 60, after);
  if (minute < sunset + 60) return fade(morning, evening, sunset - 60, sunset + 60);
  return fade(evening, dark, sunset + 60, after);
}
