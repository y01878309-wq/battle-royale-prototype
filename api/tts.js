/* /api/tts?q=... — the spoken commentary the game streams (audio.js fetches it and the service worker keeps it).
   This deployment is files-only, so the function proxies the original deployment and, if that is down, the same
   Google translate voice the client used before. Always answers with audio/mpeg. */
const https = require('https');

function get(url, hops) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'user-agent': 'Mozilla/5.0 (EgyptTrains)' } }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && hops > 0) {
        r.resume();
        const next = new URL(r.headers.location, url).toString();
        return resolve(get(next, hops - 1));
      }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error('status ' + r.statusCode)); }
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => resolve({ type: r.headers['content-type'] || 'audio/mpeg', body: Buffer.concat(chunks) }));
    });
    req.setTimeout(7000, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

module.exports = async (req, res) => {
  const q = String((req.query && req.query.q) || '').slice(0, 400).trim();
  if (!q) {   // the service worker also fetches this path as a file; answer with a harmless stub instead of an error
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.status(200).send('window.QS_TTS = window.QS_TTS || { ok: true };\n');
    return;
  }
  const enc = encodeURIComponent(q);
  const sources = [
    'https://egypt-trains.vercel.app/api/tts?q=' + enc,
    'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=' + enc
  ];
  for (const url of sources) {
    try {
      const r = await get(url, 3);
      if (!r.body || r.body.length < 400) continue;
      res.setHeader('Content-Type', /audio|mpeg|octet/.test(r.type) ? 'audio/mpeg' : r.type);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.status(200).send(r.body);
      return;
    } catch (e) { /* next source */ }
  }
  res.status(502).json({ error: 'voice unavailable' });
};
