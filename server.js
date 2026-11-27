/* Serveur arbitre : il détient le paquet, applique les règles, fait jouer les bots
   et n'envoie à chaque joueur que ce qu'il a le droit de voir. */
'use strict';
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const E = require('./engine');

const PORT = process.env.PORT || 3000;
const TURN_MS = 60000;      // temps pour jouer quand on est connecté
const AWAY_MS = 8000;       // un joueur déconnecté est remplacé par un bot après ce délai
const BOT_DELAY = 800;      // petite pause avant qu'un bot joue, pour suivre la partie
const HARD_BUDGET = 400;    // temps de réflexion du bot Difficile (ms)
const ROOM_TTL = 30 * 60000;// une partie sans aucun joueur connecté est supprimée après 30 min
const LEVELS = ['easy', 'medium', 'hard'];
const BOT_NAMES = ['Bot 1', 'Bot 2', 'Bot 3', 'Bot 4'];

const app = express();
app.get('/engine.js', (req, res) => res.sendFile(path.join(__dirname, 'engine.js')));
// La page du jeu est cherchée dans le dossier public/, ou à la racine si les fichiers y ont été envoyés directement
const fs = require('fs');
const PUB = fs.existsSync(path.join(__dirname, 'public', 'index.html')) ? path.join(__dirname, 'public') : __dirname;
const PUBLIC_FILES = ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
app.get('/', (req, res) => res.sendFile(path.join(PUB, 'index.html')));
app.get('/:file', (req, res, next) => PUBLIC_FILES.includes(req.params.file) ? res.sendFile(path.join(PUB, req.params.file)) : next());
if (!fs.existsSync(path.join(PUB, 'index.html'))) console.warn('ATTENTION : index.html introuvable (ni dans public/, ni à la racine).');
app.get('/health', (req, res) => res.send('ok'));
const server = http.createServer(app);
const io = new Server(server);

const rooms = new Map();
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode() { let c; do { c = Array.from({ length: 5 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); } while (rooms.has(c)); return c; }
const newToken = () => crypto.randomBytes(16).toString('hex');
const cleanName = n => String(n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16) || 'Joueur';
const humans = r => r.seats.map((s, i) => [s, i]).filter(([s]) => s && s.type === 'human');

function winnerOf(r) {
  const mx = Math.max(...r.scores); if (mx < 21) return -1;
  const w = r.scores.map((s, i) => s === mx ? i : -1).filter(i => i >= 0);
  return w.length === 1 ? w[0] : -1;
}
// qui peut lancer la partie / la manche suivante : l'hôte, ou n'importe quel joueur connecté si l'hôte est parti
function isLeader(r, seat) {
  const s = r.seats[seat]; if (!s || s.type !== 'human') return false;
  if (s.token === r.host) return true;
  const host = r.seats.find(x => x && x.token === r.host);
  return !host || !host.connected;
}

function view(r, i) {
  const g = r.ST;
  return {
    code: r.code, you: i, leader: isLeader(r, i), started: r.started, level: r.level, free: r.free,
    round: r.round, scores: r.scores, winner: winnerOf(r), left: r.deadline ? Math.max(0, r.deadline - Date.now()) : null,
    seats: r.seats.map((s, q) => s ? {
      name: s.name, type: s.type, connected: s.type === 'bot' || s.connected,
      count: g ? g.hands[q].length : 0, status: g ? g.status[q] : '', drawn: g ? !!g.drawn[q] : false,
      place: g ? g.fin.indexOf(q) : -1,
    } : null),
    game: g ? {
      hand: g.hands[i],
      table: g.table ? { cards: g.table.cards, taken: g.table.taken, by: g.table.by } : null,
      rev: g.rev, turn: g.turn, need3: !!g.need3, log: g.log.slice(-15), ended: g.ended,
      fin: g.fin, gain: g.gain || null, mal: g.mal || 0, instant: g.instant,
      canDraw: !g.ended && g.turn === i && E.canDraw(g, i), drawWhy: g.ended ? '' : E.drawWhy(g, i),
    } : null,
  };
}
function broadcast(r) {
  for (const [s, i] of humans(r)) if (s.connected && s.sid) io.to(s.sid).emit('state', view(r, i));
}

function newRound(r) {
  r.round++;
  r.ST = E.newRound(r.starter, r.free, r.seats.map(s => s.name));
  const g = r.ST;
  if (g.instant != null) { r.scores[g.instant] += 5; r.starter = g.instant; }
  else E.lg(g, `Manche ${r.round} : ${g.names[g.turn]} commence${g.need3 ? ' avec le 3♠' : ''}.`);
  schedule(r); broadcast(r);
}
function doAct(r, p, a) {
  const g = r.ST;
  E.act(g, p, a);
  if (g.ended) {
    g.fin.forEach((q, k) => r.scores[q] += g.gain[k]);
    r.starter = g.fin[0];
    E.lg(g, `Manche terminée. ${g.names[g.fin[3]]} est dernier${g.mal ? ` et perd ${g.mal} point${g.mal > 1 ? 's' : ''}` : ''}.`);
  }
  schedule(r); broadcast(r);
}
function schedule(r) {
  clearTimeout(r.timer); r.deadline = null;
  const g = r.ST; if (!r.started || !g || g.ended) return;
  const p = g.turn, s = r.seats[p];
  if (s.type === 'bot') {
    r.timer = setTimeout(() => { if (r.ST === g && !g.ended && g.turn === p) doAct(r, p, E.botAction(g, p, r.level, HARD_BUDGET)); }, BOT_DELAY);
    return;
  }
  const ms = s.connected ? TURN_MS : AWAY_MS;
  r.deadline = Date.now() + ms;
  r.timer = setTimeout(() => {
    if (r.ST !== g || g.ended || g.turn !== p) return;
    E.lg(g, `${s.name} : temps écoulé, le coup est joué automatiquement.`);
    doAct(r, p, E.policyMedium(g, p, false));
  }, ms);
}
function checkEmpty(r) {
  clearTimeout(r.ttl);
  if (humans(r).some(([s]) => s.connected)) return;
  r.ttl = setTimeout(() => { clearTimeout(r.timer); rooms.delete(r.code); }, ROOM_TTL);
}

// Transforme une demande du client en coup légal, ou renvoie un message d'erreur
function parseAction(g, p, d) {
  if (!d || typeof d !== 'object') return 'Action invalide.';
  if (d.k === 'pass') return g.table ? { k: 'pass' } : 'Tu dois ouvrir le pli.';
  if (d.k === 'draw') {
    const c = d.c; if (!Number.isInteger(c)) return 'Carte invalide.';
    if (!E.canDraw(g, p)) return E.drawWhy(g, p);
    return E.drawable(g).includes(c) ? { k: 'draw', c } : 'Cette carte ne peut pas être piochée.';
  }
  if (d.k === 'play') {
    const cards = Array.isArray(d.cards) ? d.cards : [];
    if (!cards.length || cards.length > 13 || new Set(cards).size !== cards.length || !cards.every(c => Number.isInteger(c) && g.hands[p].includes(c))) return 'Ces cartes ne sont pas dans ta main.';
    const combo = E.classify(cards);
    if (!combo) return 'Combinaison invalide.';
    if (!E.okFirst(g, cards)) return 'Ton premier coup doit contenir le 3♠.';
    if (!E.beats(g, combo, E.tc(g))) return 'Cette combinaison ne bat pas la table.';
    return { k: 'play', combo };
  }
  return 'Action inconnue.';
}

io.on('connection', socket => {
  const here = () => { const d = socket.data; const r = d && rooms.get(d.code); return r ? [r, d.seat] : [null, -1]; };
  const bind = (r, i) => { socket.data = { code: r.code, seat: i }; socket.join(r.code); };
  const reply = (cb, x) => { if (typeof cb === 'function') cb(x); };

  socket.on('create', (d = {}, cb) => {
    const r = {
      code: newCode(), seats: [null, null, null, null], started: false, round: 0, starter: null, ST: null,
      scores: [0, 0, 0, 0], level: LEVELS.includes(d.level) ? d.level : 'medium', free: !!d.free, timer: null, ttl: null, deadline: null,
    };
    const s = { type: 'human', name: cleanName(d.name), token: newToken(), sid: socket.id, connected: true };
    r.seats[0] = s; r.host = s.token; rooms.set(r.code, r);
    bind(r, 0); reply(cb, { ok: true, code: r.code, token: s.token }); broadcast(r);
  });

  socket.on('join', (d = {}, cb) => {
    const r = rooms.get(String(d.code || '').toUpperCase().trim());
    if (!r) return reply(cb, { ok: false, err: 'Partie introuvable. Vérifie le code.' });
    if (d.token) {
      const i = r.seats.findIndex(s => s && s.token === d.token);
      if (i < 0) return reply(cb, { ok: false, err: 'Ta place dans cette partie n\'existe plus.' });
      const s = r.seats[i];
      if (s.sid && s.sid !== socket.id) io.to(s.sid).emit('kicked', 'Tu as ouvert la partie dans une autre fenêtre.');
      s.sid = socket.id; s.connected = true; bind(r, i); checkEmpty(r);
      reply(cb, { ok: true, code: r.code, token: s.token });
      if (r.ST && !r.ST.ended && r.ST.turn === i) schedule(r);
      return broadcast(r);
    }
    if (r.started) return reply(cb, { ok: false, err: 'Cette partie a déjà commencé.' });
    const i = r.seats.findIndex(s => !s);
    if (i < 0) return reply(cb, { ok: false, err: 'La table est complète.' });
    const s = { type: 'human', name: cleanName(d.name), token: newToken(), sid: socket.id, connected: true };
    r.seats[i] = s; bind(r, i); checkEmpty(r);
    reply(cb, { ok: true, code: r.code, token: s.token }); broadcast(r);
  });

  socket.on('settings', (d = {}) => {
    const [r, i] = here(); if (!r || r.started || !isLeader(r, i)) return;
    if (LEVELS.includes(d.level)) r.level = d.level;
    if (typeof d.free === 'boolean') r.free = d.free;
    broadcast(r);
  });

  socket.on('start', () => {
    const [r, i] = here(); if (!r || r.started || !isLeader(r, i)) return;
    let b = 0;
    r.seats = r.seats.map(s => s || { type: 'bot', name: BOT_NAMES[b++] });
    r.started = true; newRound(r);
  });

  socket.on('action', (d, cb) => {
    const [r, i] = here(); const g = r && r.ST;
    if (!g || g.ended) return reply(cb, { ok: false, err: 'La manche n\'est pas en cours.' });
    if (g.turn !== i) return reply(cb, { ok: false, err: 'Ce n\'est pas ton tour.' });
    const a = parseAction(g, i, d);
    if (typeof a === 'string') return reply(cb, { ok: false, err: a });
    reply(cb, { ok: true }); doAct(r, i, a);
  });

  socket.on('hint', (d, cb) => {
    const [r, i] = here(); const g = r && r.ST;
    if (!g || g.ended || g.turn !== i) return reply(cb, null);
    const a = E.policyMedium(g, i, false);
    reply(cb, a.k === 'play' ? { k: 'play', cards: a.combo.cards } : a);
  });

  socket.on('next', () => {
    const [r, i] = here(); if (!r || !r.ST || !r.ST.ended || !isLeader(r, i)) return;
    if (winnerOf(r) >= 0) { r.scores = [0, 0, 0, 0]; r.round = 0; r.starter = null; }
    newRound(r);
  });

  socket.on('leave', () => {
    const [r, i] = here(); if (!r) return;
    socket.leave(r.code); socket.data = null;
    if (!r.started) {
      const wasHost = r.seats[i].token === r.host; r.seats[i] = null;
      const left = r.seats.filter(Boolean);
      if (!left.length) { clearTimeout(r.ttl); rooms.delete(r.code); return; }
      if (wasHost) r.host = left[0].token;
    }
    else { const s = r.seats[i]; s.connected = false; s.sid = null; if (r.ST && r.ST.turn === i) schedule(r); }
    checkEmpty(r); broadcast(r);
  });

  socket.on('disconnect', () => {
    const [r, i] = here(); if (!r) return;
    const s = r.seats[i]; if (!s || s.sid !== socket.id) return;
    s.connected = false;
    if (r.ST && !r.ST.ended && r.ST.turn === i) schedule(r);
    checkEmpty(r); broadcast(r);
  });
});

server.listen(PORT, () => console.log(`Serveur prêt sur http://localhost:${PORT}`));
