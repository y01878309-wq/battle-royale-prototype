/* /api/push.js — the game lists this in its precache set. Sending real push notifications needs VAPID keys,
   which this deployment does not have yet, so the endpoint answers with an empty client stub instead of a 404. */
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.status(200).send('window.QS_PUSH = window.QS_PUSH || { ok: false };\n');
};
