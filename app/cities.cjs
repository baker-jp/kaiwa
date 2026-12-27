'use strict';
// City centres deliberately rounded to tenths of a degree. No location lookup.
const cities = [
  ['tokyo','Tokyo','東京','Asia/Tokyo',35.7,139.7],
  ['sapporo','Sapporo','札幌','Asia/Tokyo',43.1,141.4],
  ['sendai','Sendai','仙台','Asia/Tokyo',38.3,140.9],
  ['niigata','Niigata','新潟','Asia/Tokyo',37.9,139.0],
  ['yokohama','Yokohama','横浜','Asia/Tokyo',35.4,139.6],
  ['nagoya','Nagoya','名古屋','Asia/Tokyo',35.2,136.9],
  ['kyoto','Kyoto','京都','Asia/Tokyo',35.0,135.8],
  ['osaka','Osaka','大阪','Asia/Tokyo',34.7,135.5],
  ['hiroshima','Hiroshima','広島','Asia/Tokyo',34.4,132.5],
  ['fukuoka','Fukuoka','福岡','Asia/Tokyo',33.6,130.4],
  ['naha','Naha','那覇','Asia/Tokyo',26.2,127.7],
  ['seoul','Seoul','ソウル','Asia/Seoul',37.6,127.0],
  ['taipei','Taipei','台北','Asia/Taipei',25.0,121.6],
  ['singapore','Singapore','シンガポール','Asia/Singapore',1.3,103.8],
  ['delhi','New Delhi','ニューデリー','Asia/Kolkata',28.6,77.2],
  ['sydney','Sydney','シドニー','Australia/Sydney',-33.9,151.2],
  ['london','London','ロンドン','Europe/London',51.5,-0.1],
  ['paris','Paris','パリ','Europe/Paris',48.9,2.4],
  ['berlin','Berlin','ベルリン','Europe/Berlin',52.5,13.4],
  ['madrid','Madrid','マドリード','Europe/Madrid',40.4,-3.7],
  ['cairo','Cairo','カイロ','Africa/Cairo',30.0,31.2],
  ['nyc','New York','ニューヨーク','America/New_York',40.7,-74.0],
  ['chicago','Chicago','シカゴ','America/Chicago',41.9,-87.6],
  ['la','Los Angeles','ロサンゼルス','America/Los_Angeles',34.1,-118.2],
  ['mexico','Mexico City','メキシコシティ','America/Mexico_City',19.4,-99.1],
  ['sao','São Paulo','サンパウロ','America/Sao_Paulo',-23.6,-46.6]
].map(([id,name,ja,zone,lat,lon]) => ({id,name,ja,zone,lat,lon}));
const lookup = new Map(cities.map(c => [c.id,c]));
const city = id => lookup.get(id);
const formats = new Map();
function local(id, date, fallbackZone) {
  const timeZone = city(id)?.zone || fallbackZone;
  if (!timeZone) return date;
  if (!formats.has(timeZone)) formats.set(timeZone, new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
  }));
  // A Date constructed in the PC zone can silently skip a city hour at DST.
  const p = Object.fromEntries(formats.get(timeZone).formatToParts(date).map(x => [x.type,x.value]));
  return { getMonth: () => +p.month - 1, getDate: () => +p.day, getHours: () => +p.hour,
    getMinutes: () => +p.minute, time: p.hour + ':' + p.minute };
}
const labels = { clear:'晴れ', clouds:'曇り', rain:'雨', snow:'雪', thunder:'雷雨' };
module.exports = { cities, city, local, labels };
