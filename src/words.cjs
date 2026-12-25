'use strict';
// The words asked about today, for 「今日の単語教えて」.
class Words {
  constructor({ load, save, now = Date.now }) {
    Object.assign(this, { save, now });
    this.book = load('words.json', []);
  }
  add(w, read) {
    this.book = [...this.book.filter((x) => x.w !== w), { w, read, at: this.now() }].slice(-300);
    this.save('words.json', this.book);
  }
  today() {
    const day = (t) => new Date(t).toDateString();
    return this.book.filter((x) => day(x.at) === day(this.now()));
  }
}
module.exports = { Words };
