'use strict';
/* Lists every sentence piece the game says out loud -> tools/voice-lines.json  ([{file:'<hash>.mp3', text:'...'}]).
   Then run tools/make-voice.py (on a PC with Python) to turn them into recorded voice files in audio/voice/. */
const fs = require('fs'), path = require('path'), R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const U = new Function(R('util.js') + ';return U;')();
const D = new Function(R('data.js') + ';return {LINES,TRAIN_TYPES};')();
global.window = {}; global.Settings = { remote: {}, d: {} };
const C = new Function(R('commentary.js') + ';return Commentary;')();
const out = new Map(), add = (t) => U.vpieces(t).forEach((p) => out.set(U.vhash(p), p));
C.say = (t) => add(t); C.box = {};
const names = new Set(); D.LINES.forEach((l) => l.stations.forEach((s) => names.add(s[0])));
const nos = new Set(); D.TRAIN_TYPES.forEach((t) => D.LINES.forEach((l) => nos.add(C.trainNo(t, l))));
const t0 = D.TRAIN_TYPES[0], l0 = D.LINES[0], first = [...names][0];
for (const n of names) { C.arriving({ name: n }, l0, t0, 120, n); C.depart(n, t0, l0, 10, n); add('وصلنا محطة|' + n + '.|وقفة مظبوطة!'); add('المحطة الجاية|' + n); add(n); }
for (let m = 1; m <= 9; m++) C.arriving({ name: first }, l0, t0, m * 60 + 30, first);
for (let s = 10; s <= 70; s += 5) C.arriving({ name: first }, l0, t0, s, first);
for (const n of nos) add('قطار رقم ' + n);
['وقفة مظبوطة!', 'وقفة ممتازة', 'وقفة كويسة', 'وقفت قبل العلامة', 'عديت العلامة', 'الأبواب مفتوحة، متتحركش.', 'انتبه، السرعة أعلى من المسموح. خفّف القوة.', 'السلام عليكم يا سادة الركاب.', 'نرجو التوجه إلى رصيف المحطة.'].forEach(add);
C.allLines().forEach(add);
const list = [...out].map(([h, t]) => ({ file: h + '.mp3', text: t }));
fs.writeFileSync(path.join(__dirname, 'voice-lines.json'), JSON.stringify(list, null, 1));
console.log(list.length + ' pieces -> tools/voice-lines.json');
