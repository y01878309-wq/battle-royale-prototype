'use strict';
/* وضع المراحل (story mode): a compact railway journey map. Each stage is a short run cut out of a real line
 * (a slice of stations, so the 3D world, the limits and the physics are the game's own). Finishing a
 * stage earns stars from the time against the game's own timetable, and points; the best result for a
 * stage is kept, and the next stage opens once a stage has at least one star.
 * Free mode stays where it was: the hub's own screens (workshop, lines, shop, online, awards). */

const STAGES = [
  { id: 's1', line: 'giza-minya', a: 0, b: 2, train: 'vip', art: 'pyramids', title: 'بوابة الصعيد', titleEn: 'Upper Egypt Gateway',
    note: 'أول رحلة ليك. الصعيد قدامك والنيل على شمالك.', noteEn: 'Your first run. Upper Egypt ahead, the Nile on your left.' },
  { id: 's2', line: 'damietta', a: 0, b: 2, train: 'third', art: 'delta', title: 'دلتا النيل', titleEn: 'Nile Delta',
    note: 'غيطان الدلتا وأرض خضرا لآخر النظر.', noteEn: 'Delta fields, green to the horizon.' },
  { id: 's3', line: 'safaga', a: 0, b: 1, train: 'third', art: 'redsea', title: 'طريق البحر الأحمر', titleEn: 'Red Sea Route',
    note: 'سكة الجبل ناحية البحر الأحمر.', noteEn: 'The mountain line down to the Red Sea.' },
  { id: 's4', line: 'canal', a: 0, b: 3, train: 'vip', art: 'east', title: 'خط الشرق', titleEn: 'Eastern Line',
    note: 'طلعة من رمسيس على خط الشرق.', noteEn: 'Out of Ramses on the eastern line.' },
  { id: 's5', line: 'kafr-sheikh', a: 0, b: 3, train: 'third', art: 'village', title: 'ريف كفر الشيخ', titleEn: 'Kafr El Sheikh Countryside',
    note: 'قرى كفر الشيخ وقناطر على الترعة.', noteEn: 'Kafr El Sheikh villages and the canal bridges.' },
  { id: 's6', line: 'metro1', a: 0, b: 3, train: 'waratah', art: 'metro', title: 'مترو القاهرة', titleEn: 'Cairo Metro',
    note: 'مترو تحت الأرض، وقفات قصيرة وسريعة.', noteEn: 'Underground, short and quick stops.' },
  { id: 's7', line: 'fayoum', a: 0, b: 4, train: 'vip', art: 'fayoum', title: 'واحة الفيوم', titleEn: 'Fayoum Oasis',
    note: 'بحيرة وطواحين مية ونخيل.', noteEn: 'A lake, water wheels and palms.' },
  { id: 's8', line: 'suez', a: 0, b: 6, train: 'vip', art: 'ships', title: 'قناة السويس', titleEn: 'Suez Canal',
    note: 'قناة السويس والمراكب جانبك على الطريق.', noteEn: 'The Canal, with the ships alongside.' },
  { id: 's9', line: 'matrouh', a: 0, b: 4, train: 'vip', art: 'coast', title: 'ساحل مطروح', titleEn: 'Matrouh Coast',
    note: 'الساحل الشمالي كله على البحر.', noteEn: 'The whole north coast along the sea.' },
  { id: 's10', line: 'upper', a: 27, b: 33, train: 'vip', art: 'luxor', title: 'رحلة الجنوب', titleEn: 'Southern Journey',
    note: 'آخر المشوار: معابد ونيل وسد عالي.', noteEn: 'The last run: temples, the Nile and the High Dam.' }
];

/* Flat destination illustrations in the game's own palette (GE red, signage yellow, Nile teal, sand and cream). */
const ART = {
  pyramids: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#cfe1e8"/><circle cx="252" cy="38" r="17" fill="#f7d97a"/><path d="M0 150V104h320v46z" fill="#e3c48f"/><path d="M0 104h320v10H0z" fill="#d3ab6c"/><path d="M40 104 96 34l56 70z" fill="#e8cf9e" stroke="#b08a56" stroke-width="2" stroke-linejoin="round"/><path d="M96 34 84 104h24z" fill="#c9a97a" opacity=".55"/><path d="M126 104 176 52l50 52z" fill="#dfc091" stroke="#b08a56" stroke-width="2" stroke-linejoin="round"/><path d="M176 52l-8 52h16z" fill="#c19f6f" opacity=".5"/><path d="M0 118h320" stroke="#9d7c4c" stroke-width="2"/><path d="M0 132h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="150" y="112" width="46" height="16" rx="3"/><rect x="196" y="116" width="30" height="12" rx="3"/></g><rect x="154" y="116" width="34" height="4" fill="#f2c230"/><circle cx="162" cy="130" r="3.4" fill="#26262a"/><circle cx="212" cy="130" r="3.4" fill="#26262a"/><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M270 128V96"/><path d="M270 98c-10-6-18-6-24-2M270 98c10-6 18-6 24-2M270 96c-6-8-4-14 0-18M270 96c6-8 4-14 0-18"/></g></svg>`,
  delta: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#d6e6ea"/><path d="M0 88h320v62H0z" fill="#8fb35f"/><g stroke="#6d9446" stroke-width="2"><path d="M0 100h320M0 114h320M0 128h320M0 142h320"/></g><path d="M0 88h320v6H0z" fill="#5d8438"/><path d="M186 88c14-6 30-6 44 0l-6 8h-32z" fill="#2f7f97"/><g fill="#f6efdd" stroke="#b8a98c" stroke-width="1.6"><rect x="36" y="60" width="34" height="24" rx="2"/><rect x="74" y="66" width="26" height="18" rx="2"/></g><path d="M34 60h38l-6-8H40z" fill="#b5523a"/><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M136 88V56"/><path d="M136 58c-9-6-16-6-22-2M136 58c9-6 16-6 22-2M136 56c-5-8-3-13 0-17"/></g><path d="M0 78h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="206" y="64" width="42" height="14" rx="3"/><rect x="248" y="67" width="26" height="11" rx="3"/></g><rect x="210" y="67" width="30" height="3.5" fill="#c8102e"/><circle cx="218" cy="80" r="3" fill="#26262a"/><circle cx="260" cy="80" r="3" fill="#26262a"/></svg>`,
  redsea: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#f0d9b4"/><circle cx="70" cy="42" r="15" fill="#f2b21b" opacity=".85"/><path d="M0 96 54 46l40 34 34-24 52 40 44-30 46 34 50-22v66H0z" fill="#a5795a"/><path d="M0 96 54 46l40 34-14 16z" fill="#8d6449" opacity=".6"/><path d="M0 108h320v42H0z" fill="#1d7f97"/><g stroke="#4fb3c9" stroke-width="2" opacity=".8"><path d="M18 118h44M92 126h52M196 116h48M262 130h40"/></g><path d="M0 104h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="130" y="88" width="40" height="14" rx="3"/><rect x="170" y="91" width="24" height="11" rx="3"/></g><rect x="134" y="91" width="28" height="3.5" fill="#f2c230"/><circle cx="142" cy="104" r="3" fill="#26262a"/><circle cx="182" cy="104" r="3" fill="#26262a"/></svg>`,
  east: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#dfe7e4"/><path d="M0 150V92h320v58z" fill="#d9bd8c"/><path d="M0 92h320v8H0z" fill="#c2a271"/><path d="M0 122h320v6H0z" fill="#8fb35f"/><g stroke="#9d8a63" stroke-width="2"><path d="M52 92V52M116 92V52M180 92V52M244 92V52"/><path d="M52 56h64M116 56h64M180 56h64"/></g><g fill="#f6efdd" stroke="#b8a98c" stroke-width="1.6"><rect x="196" y="64" width="40" height="28" rx="2"/></g><path d="M194 64h44l-8-10h-28z" fill="#b5523a"/><rect x="208" y="74" width="8" height="18" fill="#8d7c5e"/><path d="M0 100h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="86" y="86" width="44" height="14" rx="3"/><rect x="130" y="89" width="26" height="11" rx="3"/></g><rect x="90" y="89" width="32" height="3.5" fill="#c8102e"/><circle cx="96" cy="102" r="3" fill="#26262a"/><circle cx="142" cy="102" r="3" fill="#26262a"/><path d="M30 92V70" stroke="#4a7a3e" stroke-width="2.4"/><path d="M30 72c-8-5-14-5-19-2M30 72c8-5 14-5 19-2" stroke="#4a7a3e" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`,
  village: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#dbe7e6"/><path d="M0 150V96h320v54z" fill="#93b262"/><path d="M0 118h320v14H0z" fill="#2f7f97" opacity=".75"/><g fill="#e6d3ac" stroke="#a99268" stroke-width="1.6"><rect x="34" y="66" width="40" height="30" rx="2"/><rect x="82" y="72" width="30" height="24" rx="2"/><rect x="200" y="64" width="44" height="32" rx="2"/></g><path d="M32 66h44l-8-9H40z" fill="#b5523a"/><path d="M198 64h48l-9-10h-30z" fill="#b5523a"/><path d="M212 64a14 14 0 0 1 28 0z" fill="#2f8f5b"/><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M150 96V58"/><path d="M150 60c-10-6-17-6-23-2M150 60c10-6 17-6 23-2M150 58c-6-9-4-15 0-19"/><path d="M266 96V66"/><path d="M266 68c-8-5-14-5-19-2M266 68c8-5 14-5 19-2"/></g><path d="M0 88h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="118" y="74" width="40" height="14" rx="3"/><rect x="158" y="77" width="24" height="11" rx="3"/></g><rect x="122" y="77" width="28" height="3.5" fill="#f2c230"/><circle cx="130" cy="90" r="3" fill="#26262a"/><circle cx="170" cy="90" r="3" fill="#26262a"/></svg>`,
  metro: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#1b2129"/><path d="M40 150V70a120 70 0 0 1 240 0v80z" fill="#2b333d"/><path d="M60 150V72a100 60 0 0 1 200 0v78z" fill="#3a444f"/><g fill="#f2b21b" opacity=".9"><rect x="66" y="58" width="26" height="6" rx="3"/><rect x="228" y="58" width="26" height="6" rx="3"/></g><path d="M0 132h320" stroke="#5c6773" stroke-width="4"/><g stroke="#7c8794" stroke-width="3"><path d="M96 150V128M224 150V128"/></g><g><rect x="112" y="60" width="96" height="74" rx="12" fill="#e9edf0" stroke="#b9c2cb" stroke-width="2"/><rect x="112" y="88" width="96" height="10" fill="#c8102e"/><rect x="122" y="68" width="30" height="16" rx="4" fill="#28323d"/><rect x="168" y="68" width="30" height="16" rx="4" fill="#28323d"/><circle cx="128" cy="118" r="6" fill="#f2b21b"/><circle cx="192" cy="118" r="6" fill="#f2b21b"/><rect x="124" y="128" width="72" height="6" rx="3" fill="#28323d"/></g><g fill="#0e7f97" opacity=".8"><rect x="20" y="20" width="14" height="4" rx="2"/><rect x="286" y="20" width="14" height="4" rx="2"/></g></svg>`,
  fayoum: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#d8e8e8"/><path d="M0 150V100h320v50z" fill="#93b262"/><path d="M0 112h320v38H0z" fill="#2f7f97"/><g stroke="#63b3c6" stroke-width="2" opacity=".85"><path d="M20 122h46M96 130h54M186 120h44M252 132h44"/></g><circle cx="70" cy="60" r="34" fill="none" stroke="#8d6b3a" stroke-width="4"/><g stroke="#8d6b3a" stroke-width="3"><path d="M70 26v68M36 60h68M46 36l48 48M94 36 46 84"/></g><circle cx="70" cy="60" r="7" fill="#c8102e"/><path d="M70 60h40v40" stroke="#8d6b3a" stroke-width="4" fill="none"/><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M210 112V74"/><path d="M210 76c-10-6-17-6-23-2M210 76c10-6 17-6 23-2M210 74c-6-9-4-15 0-19"/><path d="M266 112V86"/><path d="M266 88c-8-5-14-5-19-2M266 88c8-5 14-5 19-2"/></g><g stroke="#6d9446" stroke-width="2.4" fill="none"><path d="M150 112v-14M156 112v-20M162 112v-12"/></g><path d="M0 92h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="128" y="78" width="40" height="14" rx="3"/><rect x="168" y="81" width="24" height="11" rx="3"/></g><rect x="132" y="81" width="28" height="3.5" fill="#c8102e"/><circle cx="140" cy="94" r="3" fill="#26262a"/><circle cx="180" cy="94" r="3" fill="#26262a"/></svg>`,
  ships: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#e7dfc8"/><circle cx="48" cy="34" r="13" fill="#f2b21b" opacity=".8"/><path d="M0 150V96h320v54z" fill="#2f7f97"/><g stroke="#63b3c6" stroke-width="2" opacity=".8"><path d="M14 116h50M84 126h58M168 114h48M240 128h52M60 140h60"/></g><path d="M0 96h320v7H0z" fill="#d9bd8c"/><g fill="#b5523a"><rect x="104" y="70" width="112" height="26" rx="3"/></g><g fill="#e8dcc0"><rect x="112" y="58" width="22" height="12" rx="2"/><rect x="140" y="58" width="22" height="12" rx="2"/><rect x="168" y="58" width="22" height="12" rx="2"/></g><g fill="#2f8f5b"><rect x="196" y="50" width="14" height="20" rx="2"/></g><path d="M104 96h112l-10 8H114z" fill="#8d0b20"/><g stroke="#8d6b3a" stroke-width="3"><path d="M40 96V44M40 46h30M70 46v50"/></g><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M268 96V62"/><path d="M268 64c-9-6-16-6-22-2M268 64c9-6 16-6 22-2M268 62c-5-8-3-14 0-18"/></g></svg>`,
  coast: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#cfe4ee"/><circle cx="256" cy="34" r="15" fill="#f7d97a"/><path d="M0 150V86h320v64z" fill="#2a8fb0"/><g stroke="#79c6d8" stroke-width="2" opacity=".85"><path d="M16 100h48M92 112h56M180 98h44M244 118h56M40 130h64"/></g><path d="M0 82h320v6H0z" fill="#e8dcc0"/><g fill="#f6efdd" stroke="#b8c4c9" stroke-width="1.6"><rect x="30" y="48" width="44" height="34" rx="3"/><rect x="82" y="56" width="34" height="26" rx="3"/><rect x="124" y="44" width="50" height="38" rx="3"/></g><g fill="#2a78a8"><path d="M26 48h52l-8-10H34z"/><path d="M78 56h42l-7-9H85z"/><path d="M120 44h58l-9-11h-40z"/></g><g fill="#2a78a8" opacity=".9"><rect x="42" y="58" width="8" height="10"/><rect x="58" y="58" width="8" height="10"/><rect x="136" y="54" width="9" height="11"/><rect x="152" y="54" width="9" height="11"/></g><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M216 82V48"/><path d="M216 50c-10-6-17-6-23-2M216 50c10-6 17-6 23-2M216 48c-6-9-4-15 0-19"/></g><path d="M0 92h320" stroke="#3a3a36" stroke-width="3"/><g fill="#1f3a5f"><rect x="176" y="76" width="40" height="14" rx="3"/><rect x="216" y="79" width="24" height="11" rx="3"/></g><rect x="180" y="79" width="28" height="3.5" fill="#c8102e"/><circle cx="188" cy="92" r="3" fill="#26262a"/><circle cx="228" cy="92" r="3" fill="#26262a"/></svg>`,
  luxor: `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="150" fill="#f2dcb8"/><circle cx="264" cy="40" r="16" fill="#f2b21b" opacity=".8"/><path d="M0 150V104h320v46z" fill="#2f7f97"/><g stroke="#63b3c6" stroke-width="2" opacity=".8"><path d="M18 116h50M92 126h56M180 114h44M244 128h50"/></g><path d="M0 104h320v6H0z" fill="#e3c48f"/><g fill="#d8b98a" stroke="#b08a56" stroke-width="2" stroke-linejoin="round"><path d="M40 104V56h44v48z"/><path d="M96 104V56h44v48z"/></g><path d="M36 56h52l-6-8H42zM92 56h52l-6-8H98z" fill="#c9a97a"/><g fill="#8d6b3a" opacity=".45"><rect x="48" y="64" width="6" height="34"/><rect x="70" y="64" width="6" height="34"/><rect x="104" y="64" width="6" height="34"/><rect x="126" y="64" width="6" height="34"/></g><path d="M168 104V52l10-14 10 14v52z" fill="#d8b98a" stroke="#b08a56" stroke-width="2"/><g stroke="#8d6b3a" stroke-width="2.4"><path d="M176 62h4M176 72h4M176 82h4"/></g><g stroke="#4a7a3e" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M228 104V66"/><path d="M228 68c-10-6-17-6-23-2M228 68c10-6 17-6 23-2M228 66c-6-9-4-15 0-19"/><path d="M288 104V74"/><path d="M288 76c-8-5-14-5-19-2M288 76c8-5 14-5 19-2"/></g><path d="M212 104c0-10 8-18 16-18s16 8 16 18z" fill="#f6efdd" stroke="#b8a98c" stroke-width="2"/><path d="M228 86V70" stroke="#8d6b3a" stroke-width="2.4"/></svg>`
};

const Levels = {
  KEY: 'qs-story',
  st: null,          // the stage being played right now (null in free mode)

  L(a, e) { return Settings.L(a, e); },
  esc(s) { return Menu.esc(s); },

  load() { try { const d = JSON.parse(localStorage.getItem(this.KEY) || 'null'); if (d && d.s && typeof d.s === 'object') return d; } catch (e) { /* */ } return { s: {} }; },
  save(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch (e) { /* no storage */ } },
  stars(id) { const r = this.load().s[id]; return (r && r.stars) || 0; },
  points() { const d = this.load(), k = Object.keys(d.s); let n = 0; for (const id of k) n += (d.s[id] && d.s[id].pts) || 0; return n; },
  unlocked(i) { return i === 0 || this.stars(STAGES[i - 1].id) > 0; },
  byId(id) { return STAGES.find((s) => s.id === id) || null; },
  idx(id) { return STAGES.findIndex((s) => s.id === id); },
  /* the stage the player has reached: the first one still without a star */
  current() { for (let i = 0; i < STAGES.length; i++) if (!this.stars(STAGES[i].id)) return i; return STAGES.length; },

  /* A stage is a slice of a real line: the stations keep their order and their real spacing. */
  lineFor(st) {
    const src = LINES.find((l) => l.id === st.line);
    if (!src) return null;
    const cut = src.stations.slice(st.a, st.b + 1).map((x) => x.slice());
    const k0 = cut[0][1];
    cut.forEach((x) => { x[1] = Math.round((x[1] - k0) * 10) / 10; });
    return { id: 'lv-' + st.id, name: cut[0][0] + ' – ' + cut[cut.length - 1][0], env: src.env, cat: src.cat, stations: cut, stage: true, src: src.id };
  },

  /* The stage's own train when the player owns it; otherwise whatever they have that fits (a train for a train
     stage, a metro unit for a metro stage), so a stage is never locked behind the shop. */
  catOf(id) { const t = TRAIN_TYPES.find((x) => x.id === id); return (t && t.cat) || 'train'; },
  owns(id) { const t = TRAIN_TYPES.find((x) => x.id === id); return !!(t && Account.d && Account.owns(t)); },
  trainFor(st) {
    let cur = ''; try { cur = (Hub.api && Hub.api.trainId && Hub.api.trainId()) || ''; } catch (e) { /* */ }
    const cat = this.catOf(st.train);
    if (cur && this.owns(cur) && this.catOf(cur) === cat) return cur;
    if (this.owns(st.train)) return st.train;
    for (const id of ['vip', 'third', 'dmu', 'waratah', 'raw']) if (this.owns(id) && this.catOf(id) === cat) return id;
    return st.train;
  },

  /* ---------- screens ---------- */
  html() {
    const L = (a, e) => this.L(a, e), d = this.load(), pts = this.points(), cur = this.current();
    const done = Object.keys(d.s).filter((k) => (d.s[k].stars || 0) > 0).length;
    const progress = Math.round((done / STAGES.length) * 100);
    const cards = STAGES.map((s, i) => {
      const st = this.stars(s.id), open = this.unlocked(i), now = open && i === cur;
      const legs = s.b - s.a, best = (d.s[s.id] && d.s[s.id].pts) || 0;
      const stars = [0, 1, 2].map((k) => `<i class="${k < st ? 'on' : ''}"></i>`).join('');
      const state = !open ? L('مقفولة', 'Locked') : st ? L('مكتملة', 'Completed') : L('ابدأ هنا', 'Start here');
      const art = (ART[s.art] || '').replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ');
      const title = this.esc(L(s.title || s.from, s.titleEn || s.title || s.from));
      const route = `${this.esc(s.from)} <i></i> ${this.esc(s.to)}`;
      const note = this.esc(L(s.note, s.noteEn || s.note));
      return `<article class="lv-card${open ? '' : ' locked'}${now ? ' now' : ''}${st ? ' done' : ''}" style="--lv-index:${i}">
        <div class="lv-art">
          ${art}
          <span class="lv-index">${this.fmt(i + 1)}</span>
          <span class="lv-state ${!open ? 'is-locked' : st ? 'is-done' : 'is-next'}">${!open ? this.ico('lock') : st ? '✓' : this.ico('flag')}<b>${state}</b></span>
          ${now ? `<span class="lv-current">${L('المحطة التالية', 'Next stop')}</span>` : ''}
          ${!open ? `<span class="lv-lock-shade" aria-hidden="true"></span>` : ''}
        </div>
        <div class="lv-card-body">
          <div class="lv-card-top">
            <div class="lv-name-wrap"><b class="lv-name">${title}</b><span class="lv-route">${route}</span></div>
            <div class="lv-stars" aria-label="${this.fmt(st)} / 3">${stars}</div>
          </div>
          <p class="lv-note">${note}</p>
          <div class="lv-meta">
            <span>${this.stops(legs)}</span>
            <span>${this.fmt(s.km)} ${L('كم', 'km')}</span>
            <span>${L('حتى ', 'Up to ') + this.fmt(s.base) + L(' نقطة', ' pts')}</span>
            ${best ? `<span class="lv-best">${L('أفضل ', 'Best ') + this.fmt(best)}</span>` : ''}
          </div>
        </div>
        <button class="lv-open" data-lv="go:${s.id}" data-open="${open ? '1' : '0'}" aria-label="${this.esc(L('المرحلة ', 'Stage ') + this.fmt(i + 1) + ': ' + s.from + ' - ' + s.to)}"></button>
      </article>`;
    }).join('');
    return `<div class="lv-wrap"><div class="lv-board">
      <header class="lv-head">
        <button class="lv-back" data-lv="home" aria-label="${L('رجوع', 'Back')}" title="${L('القائمة الرئيسية', 'Main menu')}">‹</button>
        <div class="lv-heading">
          <span class="lv-mark">${this.ico('train')}</span>
          <span><b>${L('خريطة المراحل', 'Journey map')}</b><small>${L('اختار خطوتك الجاية على سكة مصر', 'Choose your next ride across Egypt')}</small></span>
        </div>
        <div class="lv-progress">
          <div class="lv-progress-label"><b>${L('تقدم الرحلة', 'Journey progress')}</b><small>${this.fmt(done)} / ${this.fmt(STAGES.length)} ${L('مراحل', 'stages')}</small></div>
          <div class="lv-progress-track"><i style="width:${progress}%"></i></div>
        </div>
        <div class="lv-pts"><i></i><span><b>${this.fmt(pts)}</b><small>${L('نقاطك', 'Points')}</small></span></div>
      </header>
      <div class="lv-section-bar"><span><i></i>${L('رحلات مصر', 'Egypt routes')}</span><small>${L('افتح المراحل بالترتيب واجمع النجوم', 'Unlock each route in order and collect stars')}</small></div>
      <div class="lv-scroll">
        <div class="lv-grid">${cards}</div>
        <button class="lv-free" data-lv="free">
          <span class="lv-free-icon">${this.ico('train')}</span>
          <span class="lv-free-copy"><b>${L('الوضع الحر', 'Free mode')}</b><small>${L('اختار أي خط وأي قطر والعب من غير ترتيب مراحل', 'Choose any line and train, with no stage order')}</small></span>
          <span class="lv-free-arrow">${Settings.lang === 'en' ? '→' : '←'}</span>
        </button>
      </div>
      <div class="lv-foot"><span>${L('قطارات مصر', 'Egypt Trains')}</span><i></i><small>${L('كل محطة حكاية، وكل رحلة إنجاز', 'Every station has a story. Every ride is a win.')}</small></div>
    </div><div class="lv-toast" role="status" aria-live="polite"></div></div>`;
  },

  wire(root) {
    root.querySelectorAll('[data-lv]').forEach((b) => {
      b.onclick = () => {
        const v = b.dataset.lv;
        if (v === 'home') return Hub.show('home');
        if (v === 'free') return Hub.show('free');
        if (v.startsWith('go:')) {
          if (b.dataset.open !== '1') {
            const toast = root.querySelector('.lv-toast');
            if (toast) {
              toast.textContent = this.L('كمّل المرحلة اللي قبلها بنجمة واحدة على الأقل عشان تفتح دي.', 'Earn at least one star in the previous stage to unlock this route.');
              toast.classList.add('show');
              clearTimeout(this.toastTimer);
              this.toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
            }
            return;
          }
          return this.start(v.slice(3));
        }
      };
    });
  },

  ico(n) {
    const p = {
      lock: '<rect x="5" y="10.6" width="14" height="10.4" rx="2.6"/><path d="M8.2 10.6V7.8a3.8 3.8 0 0 1 7.6 0v2.8"/>',
      train: '<rect x="4.8" y="3" width="14.4" height="13" rx="3.2"/><path d="M4.8 10.4h14.4"/><path d="M9 16.2 7.2 21M15 16.2 16.8 21"/>',
      flag: '<path d="M6 3.6v17"/><path d="M6 4.6h11l-2.4 3.6L17 11.8H6"/>'
    }[n] || '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  },
  fmt(n) { return Math.round(n).toLocaleString(Settings.lang === 'en' ? 'en-US' : 'ar-EG'); },
  stops(n) { return this.L(n === 1 ? 'محطة واحدة' : n === 2 ? 'محطتين' : this.fmt(n) + ' محطات', n === 1 ? '1 stop' : this.fmt(n) + ' stops'); },

  /* ---------- running a stage ---------- */
  start(id) {
    const st = this.byId(id);
    if (!st) return;
    try { localStorage.setItem('qs-stage', id); } catch (e) { /* */ }
    location.reload();   // a fresh page per stage: the 3D scene and the account start clean
  },
  begin(st) {
    if (!st || !Hub.api || !Hub.api.stage) return false;
    const lv = this.lineFor(st);
    if (!lv) return false;
    this.st = st;
    Hub.api.stage(lv, this.trainFor(st));
    return true;
  },

  /* The time to beat: every leg at half the train's top speed (about 60 km/h for a 120 km/h train, which is what
     the 90 and 60 limits near the stations actually allow) plus 22 s standing at each stop. A clean run lands at or
     just under it. The game's own on-time timetable assumes 21% of top speed, so it stays what it always was: the
     bonus for arriving on time, not the measure for the stars. */
  par(game, type) {
    const vms = Math.max(8, ((type && type.vmax) || 100) / 3.6), L = game.L;
    let total = 0;
    for (let i = 1; i < game.st.length; i++) {
      const gap = ((game.st[i].stopS - game.st[i - 1].stopS) % L + L) % L;
      total += gap / (0.5 * vms) + 22;
    }
    return Math.round(total);
  },

  finish(game, type) {
    const st = this.st;
    if (!st) return null;
    const planned = this.par(game, type);
    const t = Math.round(game.t || 0);
    const ok = !game.derailed && !!game.finished;
    const ratio = planned > 0 ? t / planned : 1;
    const stars = ok ? (ratio <= 1 ? 3 : ratio <= 1.18 ? 2 : 1) : 0;
    const pts = stars ? Math.round(st.base * (stars === 3 ? 1 : stars === 2 ? 0.6 : 0.3)) : 0;
    const d = this.load(), prev = d.s[st.id] || { stars: 0, pts: 0, best: 0 };
    d.s[st.id] = { stars: Math.max(prev.stars || 0, stars), pts: Math.max(prev.pts || 0, pts), best: Math.max(prev.best || 0, Math.round(game.score || 0)), at: Date.now() };
    this.save(d);
    return { stage: st, i: this.idx(st.id), stars, best: d.s[st.id].stars, pts, t, planned: Math.round(planned), ok, score: Math.round(game.score || 0), total: this.points() };
  },

  clock(sec) { const m = Math.floor(sec / 60), s = Math.round(sec % 60); return this.fmt(m) + ':' + (s < 10 ? '٠' : '') + this.fmt(s); },

  showResult(res, rows) {
    if (!res) return;
    const L = (a, e) => this.L(a, e), st = res.stage;
    const next = STAGES[res.i + 1], prev = STAGES[res.i - 1];
    const canNext = next && res.best > 0;
    const title = res.ok ? L('وصلنا!', 'Arrived!') : L('الرحلة وقفت', 'The run stopped');
    const sub = st.from + ' → ' + st.to;
    let el = document.getElementById('lvRes');
    if (!el) { el = document.createElement('div'); el.id = 'lvRes'; document.body.appendChild(el); }
    el.hidden = false;
    el.innerHTML = `<div class="lv-res">
      <div class="lv-res-h">
        <small>${L('مرحلة ', 'STAGE ') + this.fmt(res.i + 1)}</small>
        <h2>${this.esc(title)}</h2>
        <p>${this.esc(sub)}</p>
      </div>
      <div class="lv-res-stars">${[0, 1, 2].map((k) => `<i class="${k < res.stars ? 'on' : ''}"></i>`).join('')}</div>
      <div class="lv-res-big">
        <div><small>${L('الوقت', 'Time')}</small><b>${this.clock(res.t)}</b></div>
        <div><small>${L('الميعاد', 'Schedule')}</small><b>${this.clock(res.planned)}</b></div>
        <div><small>${L('النقاط', 'Points')}</small><b>${res.pts ? '+' + this.fmt(res.pts) : '0'}</b></div>
      </div>
      <div class="lv-res-rows"><div><span>${L('نتيجة السواقة', 'Driving score')}</span><b>${this.fmt(res.score)}</b></div>${(rows || []).map((r) => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join('')}
        <div class="sum"><span>${L('مجموع نقاطك', 'Your points')}</span><b>${this.fmt(res.total)}</b></div></div>
      <div class="lv-res-btns">
        ${res.ok
          ? (canNext
            ? `<button class="next" data-r="next">${L('المرحلة الجاية', 'Next stage')} · ${this.esc(next.from + ' → ' + next.to)}</button>`
            : `<button class="next" data-r="stages">${L('كل المراحل', 'All stages')}</button>`)
          : `<button class="next" data-r="again">${L('جرّب المرحلة تاني', 'Try the stage again')}</button>`}
        <button class="row2" type="button"><span data-r="prev">${prev ? L('المرحلة اللي فاتت', 'Previous stage') : L('دفتر المراحل', 'The stages')}</span><span data-r="home">${L('القائمة الرئيسية', 'Main menu')}</span></button>
      </div>
      <p class="lv-res-note">${!res.ok
        ? L('المرحلة محتاجة توصّل لآخر محطة. جرّب تاني.', 'The stage needs you to reach the last station. Try again.')
        : res.stars === 3 ? L('تلات نجوم: وصلت في الميعاد أو أسرع منه.', 'Three stars: on the time or faster.')
        : res.stars === 2 ? L('نجمتين: وصلت، بس أبطأ من الميعاد شوية. لو أسرع، بتاخد تلاتة.', 'Two stars: arrived, a little slower than the time. Faster earns three.')
        : L('نجمة واحدة: وصلت متأخر عن الميعاد. جرّب أسرع.', 'One star: later than the time. Try to be faster.')}</p>
    </div>`;
    const go = (k) => {
      if (k === 'next' && next) return this.start(next.id);
      if (k === 'again') return this.start(st.id);
      if (k === 'stages') { try { localStorage.removeItem('qs-stage'); } catch (e) { /* */ } return location.reload(); }
      if (k === 'prev' && prev) return this.start(prev.id);
      try { localStorage.removeItem('qs-stage'); } catch (e) { /* */ }
      location.reload();
    };
    el.querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => go(b.dataset.r); });
  }
};

/* Fill in the ends, the distance, the leg count and the base points from the real line data.
   Base points are a function of the work in the stage: 50, plus 30 for every stop the driver has to make,
   plus half a point per kilometre of the real line. Three stars pay the whole base, two stars 60%, one star 30%. */
STAGES.forEach((s) => {
  const l = LINES.find((x) => x.id === s.line);
  if (!l || !l.stations[s.b]) return;
  s.from = l.stations[s.a][0]; s.to = l.stations[s.b][0];
  s.km = Math.round(l.stations[s.b][1] - l.stations[s.a][1]);
  s.base = Math.round((50 + 30 * (s.b - s.a) + s.km * 0.5) / 5) * 5;
});
