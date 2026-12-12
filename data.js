'use strict';
/* Lines, stations and train types.
 *
 * LINES: each station is [name, km from the first station, size].
 *   size: 'terminal' (big city terminal) | 'major' | 'town' | 'halt' (small rural stop)
 *   env:  'valley' (Nile valley with desert cliffs) | 'delta' (flat Delta farmland to the horizon)
 * The kilometre figures are approximate and written from memory. They only set the order of
 * stations and the relative gaps; the game compresses distances so one trip stays playable.
 * To add a line or station, add an entry here. Nothing else needs to change.
 */
const LINES = [
  { id: 'giza-minya', name: 'الجيزة – المنيا', env: 'valley', stations: [
    ['الجيزة', 0, 'major'], ['الواسطى', 83, 'town'], ['بني سويف', 111, 'major'], ['المنيا', 233, 'major']] },
  { id: 'upper', name: 'القاهرة – أسوان (خط الصعيد)', env: 'valley', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['شبرا', 4, 'town'], ['بشتيل', 8, 'town'], ['الجيزة', 12, 'major'], ['البدرشين', 33, 'halt'], ['العياط', 56, 'halt'],
    ['الواسطى', 95, 'town'], ['ببا', 108, 'halt'], ['بني سويف', 123, 'major'], ['الفشن', 150, 'halt'], ['مغاغة', 190, 'town'],
    ['بني مزار', 207, 'halt'], ['سمالوط', 228, 'halt'], ['المنيا', 245, 'major'], ['ملوي', 300, 'town'], ['ديروط', 350, 'halt'],
    ['منفلوط', 362, 'halt'], ['أسيوط', 375, 'major'], ['أبو تيج', 405, 'halt'], ['طهطا', 437, 'halt'],
    ['سوهاج', 467, 'major'], ['جرجا', 500, 'town'], ['البلينا', 520, 'halt'], ['نجع حمادي', 590, 'town'], ['دشنا', 598, 'halt'], ['قنا', 604, 'major'], ['قوص', 625, 'halt'],
    ['الأقصر', 670, 'major'], ['أرمنت', 690, 'halt'], ['إسنا', 710, 'halt'], ['إدفو', 790, 'town'], ['كوم أمبو', 830, 'town'], ['السد العالي', 872, 'halt'], ['أسوان', 879, 'terminal']] },
  { id: 'alex', name: 'القاهرة – الإسكندرية', env: 'delta', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['شبرا الخيمة', 8, 'town'], ['قليوب', 14, 'halt'], ['قها', 30, 'halt'], ['بنها', 47, 'major'], ['طوخ', 65, 'halt'], ['طنطا', 93, 'major'], ['شبرا النملة', 101, 'halt', 'x'],
    ['كفر الزيات', 110, 'town'], ['إيتاي البارود', 128, 'halt'], ['دمنهور', 150, 'major'], ['أبو حمص', 163, 'halt'], ['كفر الدوار', 176, 'town'], ['سيدي جابر', 203, 'major'],
    ['محرم بك', 206, 'town'], ['الإسكندرية (مصر)', 209, 'terminal']] },
  { id: 'canal', name: 'القاهرة – بورسعيد', env: 'delta', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['عين شمس', 12, 'town'], ['المرج', 22, 'halt'], ['بلبيس', 55, 'halt'], ['أبو حماد', 68, 'halt'], ['الزقازيق', 80, 'major'], ['فاقوس', 95, 'halt'], ['أبو صوير', 105, 'halt'],
    ['التل الكبير', 115, 'halt'], ['الإسماعيلية', 128, 'major'], ['القنطرة غرب', 175, 'halt'], ['بورسعيد', 235, 'terminal']] },
  { id: 'suez', name: 'القاهرة – السويس', env: 'delta', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['شبرا', 5, 'town'], ['عين شمس', 14, 'town'], ['المرج', 22, 'halt'], ['بلبيس', 55, 'halt'], ['التل الكبير', 90, 'halt'],
    ['الإسماعيلية', 128, 'major'], ['فايد', 165, 'halt'], ['الجناين', 215, 'halt'], ['السويس', 225, 'terminal']] },
  { id: 'mansoura', name: 'القاهرة – المنصورة (الدلتا)', env: 'delta', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['بنها', 47, 'major'], ['طنطا', 93, 'major'], ['السنطة', 104, 'halt'], ['المحلة الكبرى', 118, 'major'],
    ['السنبلاوين', 138, 'halt'], ['ميت غمر', 150, 'halt'], ['المنصورة', 160, 'major'], ['طلخا', 167, 'halt']] },
  { id: 'damietta', name: 'طنطا – دمياط', env: 'delta', stations: [
    ['طنطا', 0, 'major'], ['المحلة الكبرى', 25, 'major'], ['المنصورة', 67, 'major'], ['فارسكور', 90, 'halt'], ['كفر سعد', 100, 'halt'], ['الزرقا', 110, 'halt'], ['دمياط', 122, 'terminal']] },
  { id: 'menoufia', name: 'القاهرة – شبين الكوم – منوف', env: 'delta', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['بنها', 47, 'major'], ['قويسنا', 68, 'town'], ['بركة السبع', 80, 'halt'], ['شبين الكوم', 92, 'major'], ['أشمون', 105, 'halt'], ['منوف', 112, 'town']] },
  { id: 'kafr-sheikh', name: 'طنطا – كفر الشيخ – دسوق', env: 'delta', stations: [
    ['طنطا', 0, 'major'], ['كفر الشيخ', 32, 'major'], ['بيلا', 47, 'halt'], ['دسوق', 67, 'town'], ['قلين', 82, 'halt']] },
  { id: 'fayoum', name: 'القاهرة – الفيوم', env: 'valley', stations: [
    ['القاهرة (رمسيس)', 0, 'terminal'], ['الجيزة', 12, 'major'], ['الواسطى', 95, 'town'], ['طامية', 115, 'halt'], ['الفيوم', 130, 'major'], ['سنورس', 155, 'halt']] },
  { id: 'matrouh', name: 'الإسكندرية – مرسى مطروح – السلوم', env: 'delta', stations: [
    ['الإسكندرية (مصر)', 0, 'terminal'], ['الحمام', 55, 'town'], ['العلمين', 105, 'major'], ['الضبعة', 165, 'town'],
    ['مرسى مطروح', 290, 'terminal'], ['السلوم', 510, 'terminal']] },
  { id: 'safaga', name: 'قنا – سفاجا (البحر الأحمر)', env: 'valley', stations: [
    ['قنا', 0, 'major'], ['سفاجا', 225, 'terminal']] },
  { id: 'metro1', cat: 'metro', name: '🚇 مترو الخط الأول (حلوان – المرج)', env: 'delta', stations: [
    ['حلوان', 0, 'terminal'], ['جامعة حلوان', 2.5, 'halt'], ['حدائق حلوان', 4.8, 'halt'], ['المعصرة', 6.5, 'town'], ['طره البلد', 10.5, 'halt'], ['المعادي', 13, 'town'],
    ['دار السلام', 15.8, 'halt'], ['مار جرجس', 18.2, 'halt'], ['السيدة زينب', 20.6, 'town'], ['السادات', 22.4, 'major'], ['الشهداء', 25.4, 'major'], ['غمرة', 26.8, 'halt'],
    ['كوبري القبة', 30.8, 'halt'], ['حدائق الزيتون', 34.4, 'halt'], ['المطرية', 36.6, 'town'], ['عين شمس', 37.9, 'town'], ['عزبة النخل', 39.4, 'halt'], ['المرج', 41, 'terminal']] },
  { id: 'metro2', cat: 'metro', name: '🚇 مترو الخط الثاني (المنيب – شبرا الخيمة)', env: 'delta', stations: [
    ['المنيب', 0, 'terminal'], ['أم المصريين', 2.4, 'halt'], ['الجيزة', 3.6, 'town'], ['فيصل', 5, 'halt'], ['جامعة القاهرة', 6.2, 'town'], ['الدقي', 8.6, 'halt'], ['الأوبرا', 10.3, 'town'],
    ['السادات', 11.7, 'major'], ['العتبة', 13.5, 'major'], ['الشهداء', 14.4, 'halt'], ['روض الفرج', 17.1, 'halt'], ['الخلفاوي', 19.5, 'halt'], ['كلية الزراعة', 22.5, 'halt'], ['شبرا الخيمة', 24.3, 'terminal']] },
  { id: 'metro3', cat: 'metro', name: '🚇 مترو الخط الثالث (عدلي منصور – جامعة القاهرة)', env: 'delta', stations: [
    ['عدلي منصور', 0, 'terminal'], ['الهايكستب', 1.5, 'halt'], ['قباء', 4.5, 'halt'], ['النزهة', 7.5, 'halt'], ['هليوبوليس', 12, 'town'], ['الأهرام', 14.6, 'halt'], ['الاستاد', 17.2, 'town'],
    ['العباسية', 19.8, 'halt'], ['باب الشعرية', 23.6, 'town'], ['العتبة', 25, 'major'], ['ماسبيرو', 27.4, 'halt'], ['الكيت كات', 30, 'town'], ['جامعة القاهرة', 36, 'terminal']] },
  { id: 'lrt1', cat: 'metro', name: '🚈 القطار الكهربائي الخفيف (عدلي منصور – العاشر من رمضان)', env: 'delta', stations: [
    ['عدلي منصور', 0, 'terminal'], ['مدينة العبور', 18, 'halt'], ['مدينة الشروق', 36, 'halt'], ['مدينة بدر', 52, 'halt'], ['العاشر من رمضان', 68, 'terminal']] },
  { id: 'lrt2', cat: 'metro', name: '🚈 القطار الكهربائي الخفيف (عدلي منصور – العاصمة الإدارية)', env: 'delta', stations: [
    ['عدلي منصور', 0, 'terminal'], ['القاهرة الجديدة', 22, 'halt'], ['العاصمة الإدارية', 62, 'terminal']] },
  { id: 'mono1', cat: 'metro', name: '🚝 مونوريل شرق النيل (استاد القاهرة – مدينة العدالة)', env: 'delta', stations: [
    ['استاد القاهرة', 0, 'terminal'], ['القاهرة الجديدة', 24, 'halt'], ['مدينة العدالة', 42, 'terminal']] },
  { id: 'tram1', cat: 'metro', name: '🚊 ترام الرمل (محطة الرمل – فيكتوريا)', env: 'delta', stations: [
    ['محطة الرمل', 0, 'terminal'], ['الشاطبي', 2, 'halt'], ['كامب شيزار', 3.5, 'halt'], ['سان ستيفانو', 7, 'halt'], ['سيدي بشر', 9, 'halt'], ['فيكتوريا', 14, 'terminal']] }
];

/* Latin spellings for platform name boards. */
const EN_NAMES = { 'شبرا': 'Shubra', 'بشتيل': 'Bashteel', 'ببا': 'Biba', 'بني مزار': 'Beni Mazar', 'سمالوط': 'Samalut', 'منفلوط': 'Manfalut', 'أبو تيج': 'Abu Tig', 'طهطا': 'Tahta', 'البلينا': 'El Balyana', 'دشنا': 'Dishna', 'قوص': 'Qus', 'أرمنت': 'Armant', 'السد العالي': 'High Dam', 'شبرا الخيمة': 'Shubra El Kheima', 'قها': 'Qaha', 'شبرا النملة': 'Shubra El Namla', 'طوخ': 'Tukh', 'إيتاي البارود': 'Itay El Barud', 'أبو حمص': 'Abu Hommos', 'محرم بك': 'Moharram Bek', 'عين شمس': 'Ain Shams', 'المرج': 'El Marg', 'أبو حماد': 'Abu Hammad', 'فاقوس': 'Faqous', 'التل الكبير': 'Tel El Kebir', 'القنطرة غرب': 'Qantara West', 'فايد': 'Fayed', 'الجناين': 'El Genayen', 'السويس': 'Suez', 'السنطة': 'El Santa', 'المحلة الكبرى': 'El Mahalla', 'السنبلاوين': 'El Senbellawein', 'ميت غمر': 'Mit Ghamr', 'المنصورة': 'Mansoura', 'طلخا': 'Talkha', 'فارسكور': 'Faraskur', 'كفر سعد': 'Kafr Saad', 'الزرقا': 'El Zarqa', 'دمياط': 'Damietta', 'قويسنا': 'Quesna', 'بركة السبع': 'Birket El Sab', 'شبين الكوم': 'Shebin El Kom', 'أشمون': 'Ashmoun', 'منوف': 'Menouf', 'كفر الشيخ': 'Kafr El Sheikh', 'بيلا': 'Beila', 'دسوق': 'Disuq', 'قلين': 'Qallin', 'الفيوم': 'Fayoum', 'طامية': 'Tamiya', 'سنورس': 'Sinnuris', 'الحمام': 'El Hammam', 'العلمين': 'El Alamein', 'الضبعة': 'El Dabaa', 'مرسى مطروح': 'Marsa Matrouh', 'السلوم': 'Salloum', 'سفاجا': 'Safaga', 'الخارجة': 'Kharga', 'الجيزة': 'Giza', 'الواسطى': 'Wasta', 'بني سويف': 'Beni Suef', 'المنيا': 'Minya', 'القاهرة (رمسيس)': 'Ramses', 'البدرشين': 'Badrashin', 'العياط': 'Ayat', 'الفشن': 'Fashn', 'مغاغة': 'Maghagha', 'ملوي': 'Mallawi', 'ديروط': 'Dairut', 'أسيوط': 'Asyut', 'سوهاج': 'Sohag', 'جرجا': 'Girga', 'نجع حمادي': 'Nag Hammadi', 'قنا': 'Qena', 'الأقصر': 'Luxor', 'إسنا': 'Esna', 'إدفو': 'Edfu', 'كوم أمبو': 'Kom Ombo', 'أسوان': 'Aswan', 'قليوب': 'Qalyub', 'بنها': 'Banha', 'طنطا': 'Tanta', 'كفر الزيات': 'Kafr El Zayat', 'دمنهور': 'Damanhur', 'كفر الدوار': 'Kafr El Dawwar', 'سيدي جابر': 'Sidi Gaber', 'الإسكندرية (مصر)': 'Alexandria (Misr)', 'بلبيس': 'Bilbeis', 'الزقازيق': 'Zagazig', 'أبو صوير': 'Abu Suwir', 'الإسماعيلية': 'Ismailia', 'القنطرة': 'Qantara', 'بورسعيد': 'Port Said' };

/* TRAIN TYPES. Colours are approximate. loco.kind: 'ge' (sloped-nose GE diesel) | 'box' (flat-front box-cab diesel) | 'velaro' (high-speed head car) | 'dmu'.
 * 'top/low/trim' paint the locomotive (top = upper body, low = lower band, trim = stripe); 'body/band/trim' the coaches.
 * consist: 'coach' | 'old' | 'talgo' | 'vcoach' (Velaro middle car) | 'cab' (rear cab car of a DMU or Velaro) | 'tank' | 'box' | 'flat' | 'cont' | 'hopper' | 'gond'.
 * mass in tonnes per vehicle, fmax in kN, power in MW, vmax in km/h, brake in m/s2 at full service.
 * price: cost in game coins to unlock the train (0 = free from the start). Coins are earned by finishing trips (see wallet in main.js).
 * snd.horn lists the chime pitches in Hz. The GE profile is measured from a recording (five chimes); the others are estimates. */
const GE_HORN = [320, 382, 439, 498, 643];
/* tag helpers: a train is free (no price), bought with game coins (price) or only with gems (gems, topped up by the owner) */
/* cat: 'train' (default, shown in the store's trains tab) or 'metro' (metro, light rail, monorail, tram) */
const isFree = (t) => !t.price && !t.gems;
const priceTag = (t) => (t.gems ? '💎 ' + t.gems : '🪙 ' + t.price);
const TRAIN_TYPES = [
  { id: 'vip', price: 0, name: 'الجنرال GE (ركاب مكيّف)', desc: 'جرار GE أزرق بهوية ركاب السكة الحديد، مع سبع عربيات مكيّفة. سريع ومريح.',
    loco: { kind: 'ge', len: 19.9, top: 0x1d4f8f, low: 0xdfe3e6, trim: 0xf2c230, num: '٢٦١٢' },
    coach: { style: 'std', body: 0xdfe3e6, band: 0x1d4f8f, trim: 0x23262a }, consist: Array(7).fill('coach'),
    locoMass: 95, vehMass: 48, fmax: 300, power: 2.9, vmax: 120, brake: 1.15,
    snd: { base: 28, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'raw', price: 0, name: 'قطر خام (لوّنه بنفسك)', desc: 'قطر أبيض من غير دهان. تختار لونه وإنت شايفه قدامك، واللون يفضل معاك في اللعب.',
    loco: { kind: 'ge', len: 19.9, top: 14277853, low: 12830665, trim: 10133668, num: '٠٠٠٠',
      pal: { base: '#d9dcdd', red: '#c3c7c9', redHex: 12830665, hullHex: 14277853, roofHex: 10133668, cabHex: 14277853, noseBase: '#d9dcdd', noseStripe: '#aab0b4', num: '٠٠٠٠', numBg: '#9aa0a4', numZ: 0.5, stripe: 'ends', flat: true, twinLamp: true, nodim: true } },
    coach: { style: 'std', body: 14277853, band: 12830665, trim: 10133668 }, consist: Array(6).fill('coach'),
    locoMass: 95, vehMass: 46, fmax: 280, power: 2.6, vmax: 105, brake: 1.15,
    snd: { base: 28, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'orange', price: 40, name: 'الجنرال GE الأحمر (ركاب)', desc: 'جرار أحمر بخط رمادي للبضاعة، وعربيات فاتحة. اللي بتشوفه في رمسيس.',
    loco: { kind: 'ge', len: 19.9, top: 0xb3131a, low: 0x16181b, trim: 0xd8dde0, num: '١٠١٢' },
    coach: { style: 'std', body: 0x6a6f73, band: 0xb3131a, trim: 0x8a8d90 }, consist: Array(8).fill('coach'),
    locoMass: 95, vehMass: 46, fmax: 300, power: 2.9, vmax: 110, brake: 1.1,
    snd: { base: 28, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'hitachi', price: 60, name: 'هيتاشي (الأخضر بالشريط الكريمي)', desc: 'جرار ياباني أخضر بمقدمة مسطحة وعربيات زرقا. ثقيل وثابت.',
    loco: { kind: 'box', len: 17.6, top: 0x2f6a3e, low: 0x2f6a3e, trim: 0xe9dfb8, num: '٢٠٩٥' },
    coach: { style: 'std', body: 0x3c5a9a, band: 0xe9dfb8, trim: 0xf0ece0 }, consist: Array(8).fill('coach'),
    locoMass: 110, vehMass: 46, fmax: 320, power: 2.4, vmax: 100, brake: 1.0,
    snd: { base: 26, span: 18, horn: [262, 330, 392, 523], turbo: 0.05 } },
  { id: 'velaro', gems: 50, name: 'فيلارو مصر (القطار السريع)', desc: 'قطار كهربائي أبيض سريع جدًا. فرامله قوية لكن يحتاج تركيز.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'velaro', len: 26, top: 0xf1f1ee, low: 0xf1f1ee, trim: 0xb3222a, num: '٣٠٠١' },
    coach: { style: 'velaro', body: 0xf1f1ee, band: 0x59606a, trim: 0xb3222a }, consist: ['vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'cab'],
    locoMass: 60, vehMass: 52, fmax: 360, power: 8.0, vmax: 230, brake: 1.3,
    snd: { base: 40, span: 22, horn: [415, 523], turbo: 0.1 } },
  { id: 'waratah', price: 0, name: 'القطار الكهربائي الواقعي (وارتا)', desc: 'قطار كهربائي واقعي بثماني عربيات. شكل حقيقي وحجم كبير.',
    real: { head: 'wh', mid: ['wm', 'wn'] },
    loco: { kind: 'velaro', len: 20.4, top: 0xd8dadc, low: 0xd8dadc, trim: 0xe8a21c, num: '٤٠٠١' },
    coach: { style: 'velaro', body: 0xd8dadc, band: 0x59606a, trim: 0xe8a21c }, consist: ['vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'cab'],
    locoMass: 60, vehMass: 48, fmax: 330, power: 7.0, vmax: 160, brake: 1.2,
    snd: { base: 40, span: 22, horn: [415, 523], turbo: 0.1 } },
  { id: 'talgo', price: 60, name: 'تالجو', desc: 'عربيات منخفضة وطويلة. أسرع قطر ديزل وأهدى سواقة.',
    loco: { kind: 'ge', len: 19.9, top: 0xeef1f3, low: 0xeef1f3, trim: 0xc8102e, num: '٢٧٠٣' },
    coach: { style: 'talgo', body: 0xf2f4f6, band: 0xc8102e, trim: 0xc8873a }, consist: Array(10).fill('talgo'),
    locoMass: 90, vehMass: 38, fmax: 280, power: 3.2, vmax: 140, brake: 1.2,
    snd: { base: 28, span: 17, horn: [277, 349, 415, 523], turbo: 0.08 } },
  { id: 'sleeper', price: 40, name: 'قطر النوم', desc: 'عربيات نوم زرقا. تقيل وبطيء في الفرملة.',
    loco: { kind: 'ge', len: 19.9, top: 0x1d3f73, low: 0xd7d2c2, trim: 0xd9a63a, num: '٢٦٠٥' },
    coach: { style: 'std', body: 0x274d8a, band: 0xd9a63a, trim: 0xe9e4d6 }, consist: Array(8).fill('coach'),
    locoMass: 95, vehMass: 52, fmax: 300, power: 2.9, vmax: 110, brake: 1.05,
    snd: { base: 27, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'tahsin', price: 40, name: 'القطر المحسّن', desc: 'قطر ركاب عادي أحسن. تسع عربيات.',
    loco: { kind: 'ge', len: 19.9, top: 0x2c5b46, low: 0xd8d0b5, trim: 0xe2c14a, num: '٢٢٤٠' },
    coach: { style: 'std', body: 0xd8d0b5, band: 0x2c5b46, trim: 0xe2c14a }, consist: Array(9).fill('coach'),
    locoMass: 90, vehMass: 44, fmax: 290, power: 2.6, vmax: 110, brake: 1.1,
    snd: { base: 26, span: 18, horn: [247, 311, 370, 466], turbo: 0.05 } },
  { id: 'third', price: 0, name: 'القطر العادي (ثالثة)', desc: 'عربيات قديمة بشبابيك صغيرة. بطيء ويقف في كل محطة.',
    loco: { kind: 'box', len: 17.6, top: 0x3f4a2c, low: 0x9a8f72, trim: 0xb8452a, num: '٤٠٨٨' },
    coach: { style: 'old', body: 0x8d6b3a, band: 0x3f4a2c, trim: 0xd6c38a }, consist: Array(10).fill('old'),
    locoMass: 88, vehMass: 40, fmax: 270, power: 2.3, vmax: 100, brake: 1.0,
    snd: { base: 24, span: 18, horn: [196, 247, 294, 370], turbo: 0.04 } },
  { id: 'dmu', price: 0, name: 'قطر الضواحي (ديزل)', desc: 'وحدة ديزل بكابينة من الطرفين.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'dmu', len: 26, top: 0xe4a321, low: 0xe9e6dc, trim: 0x2a4f86, num: '٧١٠٢' },
    coach: { style: 'std', body: 0xe9e6dc, band: 0xe4a321, trim: 0x2a4f86 }, consist: ['coach', 'coach', 'coach', 'coach', 'cab'],
    locoMass: 50, vehMass: 42, fmax: 190, power: 1.6, vmax: 110, brake: 1.2,
    snd: { base: 32, span: 20, horn: [330, 392, 494], turbo: 0.1 } },
  { id: 'bluecom', price: 80, name: 'ضواحي أزرق (عربيات مرتفعة)', desc: 'قاطرة زرقاء وست عربيات سماوية. ركاب كتير وتسارع هادي.',
    loco: { kind: 'ge', len: 19.9, top: 0x2455b5, low: 0xe9ecef, trim: 0x59b3e6, num: '٨٢٤' },
    coach: { style: 'std', body: 0x8fc8ee, band: 0x2455b5, trim: 0x59b3e6 }, consist: ['coach', 'coach', 'coach', 'coach', 'coach', 'coach'],
    locoMass: 118, vehMass: 48, fmax: 300, power: 2.9, vmax: 130, brake: 1.15,
    snd: { base: 40, span: 24, horn: [320, 382, 439, 498, 643], turbo: 0.2 } },
  { id: 'emuyellow', price: 50, name: 'قطر كهربائي أصفر', desc: 'وحدة كهربائية صفراء بكابينة من الطرفين، سريعة وخفيفة.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'dmu', len: 26, top: 0xf2c01a, low: 0xe9e6dc, trim: 0x1f3a5f, num: '٣٦٥' },
    coach: { style: 'std', body: 0xe9e6dc, band: 0xf2c01a, trim: 0x1f3a5f }, consist: ['coach', 'coach', 'coach', 'coach', 'coach', 'coach', 'cab'],
    locoMass: 50, vehMass: 40, fmax: 190, power: 1.8, vmax: 120, brake: 1.2,
    snd: { base: 36, span: 20, horn: [415, 523], turbo: 0.1 } },
  { id: 'freight', price: 60, name: 'شحن: بترول وبضاعة مختلطة', desc: 'قاطرة وأربع عشرة عربية (صهاريج وصناديق وحاويات). تقيل وفرامله ضعيفة.',
    loco: { kind: 'ge', len: 19.9, top: 0xc8571a, low: 0x2e2e2c, trim: 0xe8c43a, num: '٢٨١٠' },
    coach: { style: 'std', body: 0x6b4a35, band: 0x3a3a38, trim: 0xe8c43a },
    consist: ['tank', 'box', 'cont', 'gond', 'tank', 'hopper', 'cont', 'tank', 'box', 'hopper', 'cont', 'tank', 'gond', 'cont'],
    locoMass: 110, vehMass: 70, fmax: 320, power: 2.6, vmax: 80, brake: 0.6,
    snd: { base: 26, span: 18, horn: [147, 185, 220, 277], turbo: 0.05 } },
  { id: 'cargo-cont', price: 80, name: 'شحن: حاويات (ميناء)', desc: 'عربيات حاويات ملونة. ثقيل ومناسب لخطوط الدلتا.',
    loco: { kind: 'ge', len: 19.9, top: 0x1d3f73, low: 0x2e2e2c, trim: 0xe8c43a, num: '٢٩٠٣' },
    coach: { style: 'std', body: 0x6b4a35, band: 0x3a3a38, trim: 0xe8c43a }, consist: Array(16).fill('cont'),
    locoMass: 110, vehMass: 58, fmax: 330, power: 2.7, vmax: 90, brake: 0.65,
    snd: { base: 26, span: 18, horn: GE_HORN, turbo: 0.05 } },
  { id: 'gold-ge', gems: 30, name: '💎 الجنرال الذهبي (VIP)', desc: 'جرار GE أسود بخطوط ذهبية وست عربيات فاخرة. أسرع جرار ديزل في اللعبة. بالماس فقط.',
    loco: { kind: 'ge', len: 19.9, top: 0x16161a, low: 0xc9a227, trim: 0xf0d77a, num: '٩٠١' },
    coach: { style: 'std', body: 0xf0ecdf, band: 0xc9a227, trim: 0x16161a }, consist: Array(7).fill('coach'),
    locoMass: 92, vehMass: 44, fmax: 380, power: 4.4, vmax: 170, brake: 1.3,
    snd: { base: 30, span: 18, horn: [262, 330, 392, 523, 659], turbo: 0.08 } },
  { id: 'black-velaro', gems: 60, name: '💎 فيلارو الأسود (إكسبرس)', desc: 'قطار كهربائي أسود لامع بخطوط حمرا. الأسرع في اللعبة. بالماس فقط.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'velaro', len: 26, top: 0x1b1d22, low: 0x1b1d22, trim: 0xd22a2a, num: '٣٠٠٩' },
    coach: { style: 'velaro', body: 0x1b1d22, band: 0xd22a2a, trim: 0xd22a2a }, consist: ['vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'cab'],
    locoMass: 60, vehMass: 50, fmax: 420, power: 10, vmax: 280, brake: 1.5,
    snd: { base: 42, span: 24, horn: [415, 523], turbo: 0.12 } },
  { id: 'royal', gems: 50, name: '💎 القطر الملكي', desc: 'أخضر داكن بذهبي مع عربيات سلون فاخرة. بالماس فقط.',
    loco: { kind: 'ge', len: 19.9, top: 0x0f4a33, low: 0xd7c07a, trim: 0xe2c14a, num: '١' },
    coach: { style: 'std', body: 0x0f4a33, band: 0xe2c14a, trim: 0xd7c07a }, consist: Array(8).fill('coach'),
    locoMass: 95, vehMass: 46, fmax: 360, power: 4.0, vmax: 160, brake: 1.25,
    snd: { base: 28, span: 17, horn: [220, 277, 330, 415, 523], turbo: 0.07 } },
  { id: 'silver-emu', gems: 40, name: '💎 الفضي الكهربائي (ضواحي سريع)', desc: 'وحدة كهربائية فضية بخط أزرق، تسارع قوي. بالماس فقط.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'dmu', len: 26, top: 0xc9ccd0, low: 0xe9e6dc, trim: 0x1f6fd0, num: '٥٠٠' },
    coach: { style: 'std', body: 0xdfe2e4, band: 0x1f6fd0, trim: 0xc9ccd0 }, consist: ['coach', 'coach', 'coach', 'coach', 'coach', 'coach', 'cab'],
    locoMass: 48, vehMass: 38, fmax: 300, power: 3.2, vmax: 170, brake: 1.35,
    snd: { base: 38, span: 22, horn: [392, 494, 587], turbo: 0.1 } },
  { id: 'heavy-gold', gems: 35, name: '💎 شحن ثقيل (الجنرال الأسود)', desc: 'قاطرة سوداء وعشرين حاوية. قوة سحب كبيرة وسرعة أعلى من الشحن العادي. بالماس فقط.',
    loco: { kind: 'ge', len: 19.9, top: 0x1c1c1e, low: 0x2e2e2c, trim: 0xc9a227, num: '٣٠٠٠' },
    coach: { style: 'std', body: 0x6b4a35, band: 0x3a3a38, trim: 0xe8c43a }, consist: Array(20).fill('cont'),
    locoMass: 120, vehMass: 55, fmax: 420, power: 4.6, vmax: 110, brake: 0.8,
    snd: { base: 25, span: 18, horn: [147, 185, 220, 277], turbo: 0.05 } },
  { id: 'cargo-phos', price: 80, name: 'قطر الفوسفات (أبو طرطور)', desc: 'عربيات مفتوحة من فوق (هوبر) للفوسفات والحبوب. ثقيلة جدًا.',
    loco: { kind: 'box', len: 17.6, top: 0x2f6a3e, low: 0x2f6a3e, trim: 0xe9dfb8, num: '٢٠٩٨' },
    coach: { style: 'std', body: 0x6b4a35, band: 0x3a3a38, trim: 0xe8c43a }, consist: Array(18).fill('hopper'),
    locoMass: 110, vehMass: 82, fmax: 340, power: 2.4, vmax: 70, brake: 0.55,
    snd: { base: 25, span: 18, horn: [262, 330, 392, 523], turbo: 0.05 } },
  /* ---- new in the store: foreign and special locomotives, metro and monorail ---- */
  { id: 'g22', price: 50, cat: 'train', name: 'الجرار الكندي الأزرق (G22)', desc: 'جرار كندي قديم بمقدمة طويلة منخفضة وكابينة عالية في الآخر. أزرق بشريط أبيض.',
    loco: { kind: 'hood', len: 16.8, top: 0x1f4aa8, low: 0x173a86, trim: 0xe9ebee, num: '٣٣٢' },
    coach: { style: 'std', body: 0xd9dde2, band: 0x1f4aa8, trim: 0xe9ebee }, consist: Array(7).fill('coach'),
    locoMass: 100, vehMass: 44, fmax: 280, power: 2.2, vmax: 100, brake: 1.05,
    snd: { base: 23, span: 16, horn: [196, 247, 311, 392], turbo: 0.04 } },
  { id: 'alstom', price: 60, cat: 'train', name: 'الجرار الفرنسي ألستوم (الأزرق بالشريط الأصفر)', desc: 'جرار فرنسي بمقدمة مسطحة، أزرق وأصفر. قوي وثابت.',
    loco: { kind: 'box', len: 18.4, top: 0x1c4ea6, low: 0x1c4ea6, trim: 0xf2c01a, num: '٤٢٠١' },
    coach: { style: 'std', body: 0xe4e6e8, band: 0x1c4ea6, trim: 0xf2c01a }, consist: Array(8).fill('coach'),
    locoMass: 108, vehMass: 45, fmax: 320, power: 3.0, vmax: 120, brake: 1.1,
    snd: { base: 27, span: 17, horn: [262, 330, 392, 523], turbo: 0.06 } },
  { id: 'es40-white', price: 50, cat: 'train', name: 'الجنرال GE بضاعة (ES40ACi الأبيض)', desc: 'جرار GE أبيض ورمادي بخط أحمر. يسحب ركاب أو بضاعة.',
    loco: { kind: 'ge', len: 19.9, top: 0xf1f1ee, low: 0xaeb4ba, trim: 0xc4161c, num: '٦٠٥١' },
    coach: { style: 'std', body: 0xeeeeea, band: 0xc4161c, trim: 0x8a8d90 }, consist: Array(8).fill('coach'),
    locoMass: 100, vehMass: 46, fmax: 310, power: 3.0, vmax: 120, brake: 1.1,
    snd: { base: 28, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'es40-royal', price: 60, cat: 'train', name: 'جرار وابتك الأزرق الملكي (ES40ACi)', desc: 'GE أزرق ملكي بخط ذهبي، عربيات زرقا.',
    loco: { kind: 'ge', len: 19.9, top: 0x16389a, low: 0xcfd4dc, trim: 0xe5c44a, num: '٦٠٣٣' },
    coach: { style: 'std', body: 0x2b4fa8, band: 0xe5c44a, trim: 0xe9e4d6 }, consist: Array(8).fill('coach'),
    locoMass: 100, vehMass: 48, fmax: 310, power: 3.0, vmax: 125, brake: 1.1,
    snd: { base: 28, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'es40-redwhite', price: 50, cat: 'train', name: 'الجنرال GE بضاعة (ES40ACi أحمر وأبيض)', desc: 'GE أحمر بجانب أبيض لقطارات البضاعة المختلطة.',
    loco: { kind: 'ge', len: 19.9, top: 0xc4161c, low: 0xf0efe8, trim: 0x23232a, num: '٦٠٨٨' },
    coach: { style: 'std', body: 0x6b4a35, band: 0x3a3a38, trim: 0xe8c43a }, consist: ['tank', 'box', 'cont', 'gond', 'tank', 'hopper', 'cont', 'tank', 'box', 'cont'],
    locoMass: 100, vehMass: 66, fmax: 330, power: 2.8, vmax: 85, brake: 0.65,
    snd: { base: 27, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'marlboro', price: 50, cat: 'train', name: 'المارلبورو (جرار GE الأحمر والأبيض)', desc: 'الجرار الأحمر القديم بخطوط بيضا. عربيات ركاب.',
    loco: { kind: 'ge', len: 19.9, top: 0xd3141b, low: 0xf6f4ee, trim: 0xf6f4ee, num: '٢٠٠٨' },
    coach: { style: 'std', body: 0xf1efe8, band: 0xd3141b, trim: 0x23232a }, consist: Array(8).fill('coach'),
    locoMass: 95, vehMass: 44, fmax: 300, power: 2.7, vmax: 110, brake: 1.1,
    snd: { base: 27, span: 17, horn: GE_HORN, turbo: 0.06 } },
  { id: 'turbine', gems: 35, cat: 'train', name: 'القطار التوربيني (أحمر وأبيض)', desc: 'قطار توربيني بمقدمة مدببة من الطرفين، أحمر وأبيض. سريع جدًا.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'dmu', len: 26, top: 0xc4161c, low: 0xf3f2ee, trim: 0x23232a, num: '١٥' },
    coach: { style: 'std', body: 0xf3f2ee, band: 0xc4161c, trim: 0x23232a }, consist: ['coach', 'coach', 'coach', 'coach', 'coach', 'coach', 'coach', 'cab'],
    locoMass: 55, vehMass: 40, fmax: 250, power: 3.4, vmax: 160, brake: 1.25,
    snd: { base: 44, span: 26, horn: [392, 494, 587], turbo: 0.18 } },
  { id: 'de2550', price: 40, cat: 'train', name: 'جرار أدترانز الألماني (الخنافس - DE2550)', desc: 'جرار ألماني أبيض بأزرق وأصفر في المقدمة.',
    loco: { kind: 'box', len: 17.6, top: 0xf2f2f0, low: 0x2a5ba8, trim: 0xf2c01a, num: '٣١٠٤' },
    coach: { style: 'std', body: 0xe7e9ec, band: 0x2a5ba8, trim: 0xf2c01a }, consist: Array(7).fill('coach'),
    locoMass: 92, vehMass: 44, fmax: 290, power: 2.5, vmax: 110, brake: 1.1,
    snd: { base: 29, span: 17, horn: [262, 311, 392, 466], turbo: 0.06 } },
  { id: 'abara', price: 70, cat: 'train', name: 'قطر العبارة (الأسود بالمقدمة الحمرا - ٢٤٧٦)', desc: 'جرار على طراز الجنرال: جسم أسود، مقدمة حمرا، ومثلث أبيض على الجنب. قوي وسريع.',
    loco: { kind: 'ge', len: 19.4, top: 0x15181d, low: 0xc8141a, trim: 0xf4f4f2, num: '٢٤٧٦',
      pal: { base: '#15171b', red: '#e3141a', redHex: 0xe3141a, hullHex: 0x15171b, roofHex: 0x15171b, cabHex: 0xe3141a, noseBase: '#e3141a', noseStripe: '#e3141a', num: '٢٤٧٦', wedge: true, noBand: true, ends: false, stripe: 'ends', flat: true, numBg: '#e3141a', numZ: 0.5, twinLamp: true, redBuf: true, doorLine: true, visorHex: 0xe3141a, glassHex: 0xb30f16, nodim: true } },
    coach: { style: 'std', body: 0xe7e9ec, band: 0xc8141a, trim: 0x15181d }, consist: Array(8).fill('coach'),
    locoMass: 118, vehMass: 45, fmax: 330, power: 3.1, vmax: 125, brake: 1.1,
    snd: { base: 28, span: 17, horn: [262, 330, 392, 494], turbo: 0.06 } },
  { id: 'egy2476', price: 90, cat: 'train', name: 'جرار ٢٤٧٦ المصري (مجسم واقعي - الأسود بالمقدمة الحمرا)', desc: 'جرار بمجسم ثلاثي الأبعاد: مقدمة وكابينة حمرا، جسم أسود، مثلث أبيض على الجنب ورقم ٢٤٧٦. يسحب عربيات الركاب البيضا بخط أحمر.',
    loco: { kind: 'ge', model: 'egf59', len: 17.5, top: 0xde161e, low: 0x15181d, trim: 0xf4f4f2, num: '٢٤٧٦',
      pal: { base: '#15171b', red: '#e3141a', redHex: 0xe3141a, hullHex: 0x15171b, roofHex: 0x15171b, cabHex: 0xe3141a, noseBase: '#e3141a', noseStripe: '#e3141a', num: '٢٤٧٦', wedge: true, noBand: true, ends: false, stripe: 'ends', flat: true, numBg: '#e3141a', numZ: 0.5, twinLamp: true, redBuf: true, doorLine: true, visorHex: 0xe3141a, glassHex: 0x2a3a48, nodim: true } },
    coach: { style: 'std', body: 0xe7e9ec, band: 0xc8141a, trim: 0x15181d }, consist: Array(8).fill('coach'),
    locoMass: 118, vehMass: 45, fmax: 330, power: 3.1, vmax: 125, brake: 1.1,
    snd: { base: 28, span: 17, horn: [262, 330, 392, 494], turbo: 0.06 } },
  { id: 'henschel3002', price: 100, cat: 'train', name: 'جرار هنشل المصري ٣٠٠٢', desc: 'جرار الهنشل بمجسم تفصيلي: كابينتين، وبوجيات ٦ عجلات، ومراوح السقف. يسحب عربيات الركاب.',
    loco: { kind: 'ge', model: 'henschel', len: 19.04, top: 0xd22a2c, low: 0xb9bcc0, trim: 0xf4f4f2, num: '٣٠٠٢',
      pal: { base: '#b9bcc0', red: '#d22a2c', redHex: 0xd22a2c, hullHex: 0xb9bcc0, roofHex: 0xd22a2c, cabHex: 0xb9bcc0, noseBase: '#d22a2c', noseStripe: '#d22a2c', num: '٣٠٠٢', flat: true, nodim: true } },
    cab: 'ge', coach: { style: 'std', body: 0xe7e9ec, band: 0xc8141a, trim: 0x15181d }, consist: Array(8).fill('coach'),
    locoMass: 115, vehMass: 45, fmax: 320, power: 3.0, vmax: 120, brake: 1.1,
    snd: { base: 28, span: 17, horn: [262, 330, 392, 494], turbo: 0.06 } },
  { id: 'wabtec2525', price: 120, cat: 'train', name: 'جرار الوابتك المصري ٢٥٢٥ (بكابينته الكاملة)', desc: 'جرار الوابتك بمجسم تفصيلي وكابينة سواق داخلية كاملة: كونسول وشاشات وكراسي. يسحب عربيات الركاب البيضا بخط أحمر.',
    loco: { kind: 'ge', model: 'wabtec', len: 19.65, top: 0xd22a2c, low: 0xb9bcc0, trim: 0xf4f4f2, num: '٢٥٢٥',
      pal: { base: '#b9bcc0', red: '#d22a2c', redHex: 0xd22a2c, hullHex: 0xb9bcc0, roofHex: 0xd22a2c, cabHex: 0xb9bcc0, noseBase: '#d22a2c', noseStripe: '#d22a2c', num: '٢٥٢٥', flat: true, nodim: true } },
    cab: 'wabtec', coach: { style: 'std', body: 0xe7e9ec, band: 0xc8141a, trim: 0x15181d }, consist: Array(8).fill('coach'),
    locoMass: 120, vehMass: 45, fmax: 340, power: 3.2, vmax: 130, brake: 1.1,
    snd: { base: 28, span: 17, horn: [262, 330, 392, 494], turbo: 0.06 } },
  { id: 'class66', price: 80, cat: 'train', name: 'قطر الكلاس 66 (الفضي بالسقف الأحمر - ٤٠٠١)', desc: 'قاطرة طويلة بجسم فضي وسقف أحمر وشبك تهوية أسود، وعربيات ركاب بيضا بخط أحمر وباب أحمر، وكراسي رمادي بمساند حمرا.',
    loco: { kind: 'ge', len: 18.6, top: 0xf2f4f6, low: 0xd9121a, trim: 0xd9121a, num: '٤٠٠١',
      pal: { base: '#eef0f2', red: '#e0181c', redHex: 0xe0181c, hullHex: 0xe0181c, roofHex: 0xe0181c, cabHex: 0xd2d6db, noseBase: '#d2d6db', noseStripe: '#d2d6db', num: 'ج/4001', wedge: false, ends: false, stripe: 'dark', ribs: true, cabRoof: true, mesh: 'class66', sideTex: 'textures/c66_side.jpg', flat: true, roofLight: true, refFront: true, noseDark: true, hood: true, winCab: true, grime: true, bandH: 120, tanks: true, wide: true, cabLow: true, pipes: true, skylight: true, visorHex: 0xd2d6db, glassHex: 0x2f6b78, sy: 0.93, nodim: true } },
    coach: { style: 'std', body: 0xeceef0, band: 0xd9121a, trim: 0x23262a, tex: 'textures/c66_coach.jpg', seat: 'red' }, consist: Array(9).fill('coach'),
    locoMass: 124, vehMass: 45, fmax: 345, power: 3.2, vmax: 120, brake: 1.1,
    snd: { base: 26, span: 17, horn: [262, 330, 392, 494], turbo: 0.06 } },
  { id: 'es30-tmh', price: 70, cat: 'train', name: 'إكسبريس الصعيد المكيّف (جرار ES30ACi + عربات TMH)', desc: 'جرار GE Evolution (فئة ES30ACi) بمجسم واقعي، بيسحب ٧ عربيات مكيفة وعربة كابينة زي قطارات القاهرة – الأقصر – أسوان. على الألوان الأبيض والأحمر لقطارات الركاب.',
    loco: { kind: 'ge', model: 'es4e', len: 19.6, top: 0xc4161c, low: 0xf1f1ee, trim: 0x7a7e84, num: '٢٥٢٦',
      pal: { base: '#f1f1ee', red: '#c4161c', redHex: 0xc4161c, hullHex: 0xc4161c, roofHex: 0xf1f1ee, cabHex: 0xf1f1ee, noseBase: '#f1f1ee', noseStripe: '#c4161c', num: '٢٥٢٦', wedge: false, noBand: false, ends: false, stripe: 'ends', flat: true, numBg: '#c4161c', numZ: 0.5, twinLamp: true, doorLine: true, visorHex: 0x8f0f14, glassHex: 0x2a3a48, nodim: true } },
    coach: { style: 'std', body: 0xf1f1ee, band: 0xc4161c, trim: 0x7a7e84 }, consist: ['coach', 'coach', 'coach', 'coach', 'coach', 'coach', 'coach', 'cab'],
    locoMass: 112, vehMass: 44, fmax: 330, power: 3.2, vmax: 130, brake: 1.15,
    snd: { base: 28, span: 17, horn: [294, 370, 440, 554], turbo: 0.07 } },
  { id: 'talgo-prl', gems: 40, cat: 'train', name: 'قطار تالجو الفاخر (جرار PRL الأمريكي)', desc: 'جرار فضي بخطوط ذهبية يسحب عربيات تالجو فاخرة. هادي وسريع.',
    loco: { kind: 'ge', len: 19.9, top: 0xc3c7cd, low: 0x8a8f96, trim: 0xb8923c, num: '١٠١٠' },
    coach: { style: 'talgo', body: 0xd9dbe0, band: 0xb8923c, trim: 0x2a2f36 }, consist: Array(11).fill('talgo'),
    locoMass: 92, vehMass: 36, fmax: 300, power: 3.6, vmax: 150, brake: 1.25,
    snd: { base: 29, span: 17, horn: [277, 349, 415, 523], turbo: 0.08 } },
  { id: 'metro-red', price: 40, cat: 'metro', name: 'مترو الأنفاق (الأبيض بالأحمر)', desc: 'عربيات مترو بيضاء بخط أحمر وبنفسجي. أبواب كتير ووقفات قصيرة.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'metro', len: 26, top: 0xc4161c, low: 0xf1f1ef, trim: 0x6a3fa0, num: '٣' },
    coach: { style: 'std', body: 0xf1f1ef, band: 0xc4161c, trim: 0x6a3fa0 }, consist: ['mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'cab'],
    locoMass: 45, vehMass: 36, fmax: 220, power: 2.6, vmax: 90, brake: 1.4,
    snd: { base: 46, span: 22, horn: [494, 587], turbo: 0.2 } },
  { id: 'metro-line3', price: 40, cat: 'metro', name: 'مترو الخط الثالث (عدلي منصور)', desc: 'مترو حديث أبيض ورمادي بخط أخضر.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'metro', len: 26, top: 0x1f9a8f, low: 0xe6e9ea, trim: 0xf2c21b, num: '٣٠٣' },
    coach: { style: 'std', body: 0xe6e9ea, band: 0x1f9a8f, trim: 0xf2c21b }, consist: ['mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'cab'],
    locoMass: 45, vehMass: 36, fmax: 230, power: 2.8, vmax: 100, brake: 1.4,
    snd: { base: 46, span: 22, horn: [494, 587], turbo: 0.2 } },
  { id: 'lrt', price: 50, cat: 'metro', name: 'القطار الكهربائي الخفيف (LRT)', desc: 'قطار خفيف أبيض بأزرق، تسارع سريع بين المدن الجديدة.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'metro', len: 26, top: 0x2a6bd0, low: 0xf6f7f8, trim: 0x23b5d3, num: '٥٠١' },
    coach: { style: 'std', body: 0xf6f7f8, band: 0x2a6bd0, trim: 0x23b5d3 }, consist: ['mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'mcoach', 'cab'],
    locoMass: 48, vehMass: 38, fmax: 240, power: 3.0, vmax: 120, brake: 1.35,
    snd: { base: 44, span: 22, horn: [440, 554], turbo: 0.2 } },
  { id: 'monorail', gems: 30, cat: 'metro', name: 'مونوريل القاهرة', desc: 'قطار مونوريل أبيض انسيابي بخط أزرق. هادي وسريع التسارع.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'velaro', len: 26, top: 0xf4f6f8, low: 0xf4f6f8, trim: 0x1c6bd0, num: '٧' },
    coach: { style: 'velaro', body: 0xf4f6f8, band: 0x59606a, trim: 0x1c6bd0 }, consist: ['vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'vcoach', 'cab'],
    locoMass: 50, vehMass: 40, fmax: 260, power: 3.4, vmax: 80, brake: 1.3,
    snd: { base: 44, span: 22, horn: [523, 659], turbo: 0.15 } },
  { id: 'tram-victoria', price: 40, cat: 'metro', name: 'ترام الرمل (فيكتوريا)', desc: 'ترام إسكندراني أصفر وكريمي، بطيء ويقف كتير.',
    real: { head: 'tgh', mid: ['tgm'] },
    loco: { kind: 'dmu', len: 26, top: 0xe9b92b, low: 0xf1e8c6, trim: 0x8a2b2b, num: '٢٢' },
    coach: { style: 'old', body: 0xf1e8c6, band: 0xe9b92b, trim: 0x8a2b2b }, consist: ['old', 'old', 'old', 'cab'],
    locoMass: 30, vehMass: 28, fmax: 150, power: 1.2, vmax: 60, brake: 1.4,
    snd: { base: 38, span: 18, horn: [330, 392], turbo: 0.1 } }
];


/* CABS: driver's-cab interiors. 'ge' is free (tan walls, slanted barred windscreen); 'terra' (terracotta) is gems-only. The metro always uses its own cab. */
const CABS = [
  { id: 'ge', item: 'cab', price: 0, gems: 30, emoji: '🟫', name: 'كابينة الجنرال إلكتريك', desc: 'الكابينة العادية: جدران بيج وإزاز مائل بأسياخ وشاشتين' },
  { id: 'desiro', item: 'cab', price: 0, gems: 60, emoji: '🩶', name: 'كابينة القطار الحديث', desc: 'كونسول رمادي منحني بثلاث شاشات وأزرار وكرسي سواق' },
  { id: 'lux', item: 'cab', price: 0, gems: 90, emoji: '👑', name: 'الكابينة المصرية الفخمة', desc: 'كونسول جوز متدرج وشاشات وكل الأزرار والدراعات شغالة وكرسي كحلي ومروحة' },
  { id: 'terra', item: 'cab', price: 0, emoji: '🟧', name: 'كابينة الطوب الأحمر (الأساسية)', desc: 'كابينة بنية محمرة بسقف مخرّم وشبابيك مدورة وشاشة وأزرار' }
];

/* STICKERS: cosmetic badges bought in the store; the chosen one shows next to the player's name. */
const STICKERS = [
  { id: 'star', item: 'sticker', price: 20, emoji: '⭐', name: 'نجمة', desc: 'نجمة جنب اسمك' },
  { id: 'train', item: 'sticker', price: 25, emoji: '🚂', name: 'سواق قطر', desc: 'قطر جنب اسمك' },
  { id: 'crown', item: 'sticker', price: 60, emoji: '👑', name: 'تاج', desc: 'للأساطير' },
  { id: 'flag', item: 'sticker', price: 30, emoji: '🇪🇬', name: 'علم مصر', desc: 'علم مصر جنب اسمك' },
  { id: 'fire', item: 'sticker', price: 40, emoji: '🔥', name: 'نار', desc: 'للسواقين السريعين' },
  { id: 'palm', item: 'sticker', price: 25, emoji: '🌴', name: 'نخلة', desc: 'ريحة الصعيد' },
  { id: 'diamond', item: 'sticker', price: 90, emoji: '💎', name: 'ألماسة', desc: 'ستايل VIP' },
  { id: 'rocket', item: 'sticker', price: 50, emoji: '🚀', name: 'صاروخ', desc: 'سرعة وتركيز' }
];

/* DAILY MISSIONS (progress resets every day) and ACHIEVEMENTS (lifetime). 'stat' names a counter kept in main.js
 * (see tripStats): trips, stops, perfect (stops with accuracy 85+), ontime (arrived on time), clean (trip without speeding fines or derailing), freight.
 * Rewards are game coins. After changing prices or rewards run `node tools/make-catalog.js` so the server knows them. */
const MISSIONS = [
  { id: 'd_trip', name: 'رحلة النهارده', desc: 'خلّص رحلة واحدة', stat: 'trips', goal: 1, reward: 15 },
  { id: 'd_stops', name: 'خدّم 10 محطات', desc: 'وقّف في 10 محطات النهارده', stat: 'stops', goal: 10, reward: 40 },
  { id: 'd_perfect', name: 'وقفة مظبوطة × 3', desc: 'وقّف بدقة 85+ عند علامة القف 3 مرات', stat: 'perfect', goal: 3, reward: 25 },
  { id: 'd_ontime', name: 'في الميعاد × 3', desc: 'وصّل في ميعاده في 3 محطات', stat: 'ontime', goal: 3, reward: 25 },
  { id: 'd_clean', name: 'رحلة نضيفة', desc: 'خلّص رحلة من غير غرامة سرعة ومن غير انقلاب', stat: 'clean', goal: 1, reward: 30 },
  { id: 'd_freight', name: 'رحلة شحن', desc: 'خلّص رحلة بقطر شحن', stat: 'freight', goal: 1, reward: 35 }
];
const ACHIEVEMENTS = [
  { id: 'a_first', name: 'أول مشوار', desc: 'خلّص أول رحلة', stat: 'trips', goal: 1, reward: 20 },
  { id: 'a_trips10', name: '10 رحلات', desc: 'خلّص 10 رحلات', stat: 'trips', goal: 10, reward: 100 },
  { id: 'a_trips50', name: '50 رحلة', desc: 'خلّص 50 رحلة', stat: 'trips', goal: 50, reward: 400 },
  { id: 'a_stops100', name: 'خدمة 100 محطة', desc: 'وقّف في 100 محطة', stat: 'stops', goal: 100, reward: 200 },
  { id: 'a_perfect50', name: 'وقّاف محترف', desc: '50 وقفة بدقة 85+', stat: 'perfect', goal: 50, reward: 150 },
  { id: 'a_ontime50', name: 'ما بيتأخرش', desc: 'وصّل في الميعاد في 50 محطة', stat: 'ontime', goal: 50, reward: 150 },
  { id: 'a_clean10', name: '10 رحلات نضيفة', desc: 'من غير غرامات ولا انقلاب', stat: 'clean', goal: 10, reward: 150 },
  { id: 'a_freight10', name: 'سواق شحن', desc: '10 رحلات شحن', stat: 'freight', goal: 10, reward: 150 }
];
/* COMPENSATION CAMPAIGN: 7 one-time rewards claimed in order, at most one per real (Cairo) calendar day.
 * Turned on/off and named from admin.html (config/game: compOn, compTitle); each day's amount comes from
 * catalog().rewards just like missions/achievements, so the admin price editor can change it per day. */
const COMP_DAYS = [
  { id: 'comp_d1', name: 'حملة تعويض - اليوم 1', reward: 100 },
  { id: 'comp_d2', name: 'حملة تعويض - اليوم 2', reward: 100 },
  { id: 'comp_d3', name: 'حملة تعويض - اليوم 3', reward: 100 },
  { id: 'comp_d4', name: 'حملة تعويض - اليوم 4', reward: 100 },
  { id: 'comp_d5', name: 'حملة تعويض - اليوم 5', reward: 100 },
  { id: 'comp_d6', name: 'حملة تعويض - اليوم 6', reward: 100 },
  { id: 'comp_d7', name: 'حملة تعويض - اليوم 7', reward: 100 }
];
const LEVEL_TITLES = [[1, 'سواق جديد'], [3, 'سواق'], [6, 'سواق محترف'], [10, 'سواق خبير'], [15, 'أسطى القطر']];
/* Level from experience: level n needs 50 * n experience points to reach n + 1. Returns { level, into, need, title }. */
function levelOf(xp) {
  let lvl = 1, need = 50; xp = Math.max(0, Math.floor(xp));
  while (xp >= need) { xp -= need; lvl++; need = 50 * lvl; }
  let title = LEVEL_TITLES[0][1]; for (const [l, t] of LEVEL_TITLES) if (lvl >= l) title = t;
  return { level: lvl, into: xp, need, title };
}

/* Region of a station, from its name. It decides the look of the station and the houses around it (see stations.js STYLES).
 * 'cairo' Cairo and Giza, 'delta' Delta towns, 'alex' Alexandria, 'canal' Suez Canal cities, 'middle' Beni Suef to Dairut,
 * 'upper' Asyut to Qena, 'luxor' Luxor and Esna, 'aswan' Edfu to Aswan (Nubian colours). */
const METRO_NAMES = new Set(LINES.filter((l) => l.cat === 'metro').flatMap((l) => l.stations.map((x) => x[0])));
function regionOf(name) {
  const n = String(name || '');
  if (METRO_NAMES.has(n) && !/^(الجيزة|القاهرة|عين شمس)$/.test(n)) return 'cairo';
  if (/مطروح|العلمين|الضبعة|الحمام|السلوم/.test(n)) return 'matrouh';
  if (/سفاجا/.test(n)) return 'redsea';
  if (/الخارجة/.test(n)) return 'newvalley';
  if (/الإسكندرية|سيدي جابر|محرم بك/.test(n)) return 'alex';
  if (/بورسعيد|الإسماعيلية|القنطرة|أبو صوير|السويس|فايد|التل الكبير|الجناين/.test(n)) return 'canal';
  if (/أسوان|إدفو|كوم أمبو|السد العالي/.test(n)) return 'aswan';
  if (/الأقصر|إسنا|أرمنت/.test(n)) return 'luxor';
  if (/أسيوط|سوهاج|جرجا|نجع حمادي|قنا|منفلوط|أبو تيج|طهطا|البلينا|دشنا|قوص/.test(n)) return 'upper';
  if (/البدرشين|العياط|الواسطى|بني سويف|الفشن|مغاغة|المنيا|ملوي|ديروط|ببا|بني مزار|سمالوط|الفيوم|سنورس|طامية/.test(n)) return 'middle';
  if (/القاهرة|الجيزة|شبرا|بشتيل|عين شمس|المرج/.test(n)) return 'cairo';
  return 'delta';
}

/* WORKSHOP UPGRADES: bought per train with game coins (stored in the account like any other item as 'up:<trainId>.<id>'). Levels are bought in order. */
const UPGRADES = [
  { id: 'e1', item: 'up', price: 400, name: 'محرك مطوّر ١', desc: 'قوة أكبر وتسارع أسرع', power: 1.08, vmax: 1.02 },
  { id: 'e2', item: 'up', price: 900, name: 'محرك مطوّر ٢', desc: 'قوة وسرعة قصوى أعلى', power: 1.16, vmax: 1.04 },
  { id: 'e3', item: 'up', price: 1800, name: 'محرك رياضي', desc: 'أقوى محرك للقطر', power: 1.26, vmax: 1.06 },
  { id: 'b1', item: 'up', price: 350, name: 'فرامل أقوى ١', desc: 'مسافة وقوف أقصر', brake: 1.08 },
  { id: 'b2', item: 'up', price: 800, name: 'فرامل أقوى ٢', desc: 'فرملة أحسن وأمان أكتر', brake: 1.18 }
];
