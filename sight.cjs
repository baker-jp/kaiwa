'use strict';
// May pictures go to the AI? Every line to an AI passes through here, so with the switch off (Settings, Computer) no picture leaves this PC, wherever in the program it comes from.
let on = true;
module.exports = { get on() { return on; }, set(v) { on = v !== false; }, clean: (content) => (on ? content : content.filter((x) => x.type !== 'image')) };
