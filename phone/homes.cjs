'use strict'; // Where this PC can be reached: in the house, and over a private network like Tailscale
const os = require('os');
const homes = () => { const l = Object.entries(os.networkInterfaces()).flatMap(([n, a]) => a.filter((x) => x.family === 'IPv4' && !x.internal).map((x) => ({ n, ip: x.address }))), tail = (x) => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(x.ip), lan = (x) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.ip) && !/vEthernet|WSL|VirtualBox|VMware|Hyper-V/i.test(x.n); return [...l.filter(lan), ...l.filter(tail)].map((x) => x.ip); }; // the house first, then the private network for when he is out
module.exports = { homes };
