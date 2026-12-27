module.exports = ({ type, settings: { target, noon } }) => {
  const now = new Date();
  if (type === 'minute' && (!noon || now.getHours() !== 12 || now.getMinutes() !== 0 || !target)) return;
  if (!target) return 'いつにする？';
  // Compare calendar dates independent of daylight saving time.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = (Date.parse(target) - today) / 86400000;
  if (days < 0) return type === 'instant' ? 'もう過ぎたよ。' : undefined;
  return days ? `あと${days}日だよ。` : 'いよいよ今日だね！';
};
