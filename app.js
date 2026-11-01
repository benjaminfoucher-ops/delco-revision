/* DELCO Révision : lit les QR texte des cours DELCO et les affiche en fiches. Aucun envoi réseau. */
(function () {
  'use strict';
  var view = document.getElementById('view');
  var KEY = 'delco-fiches-v1';
  var SEP = /^━+$/;
  var KEYCAPS = ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟'];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function toast(m) { var t = document.getElementById('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(function () { t.style.display = 'none'; }, 2500); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }

  /* ---------- Lecture du texte d'un QR ---------- */
  function parse(text) {
    var lines = text.replace(/\r/g, '').split('\n');
    var m = /COURS\s+(\d+)/.exec(lines[0] || '');
    var card = { raw: text, num: m ? +m[1] : null, title: '', kind: 'raw' };
    if (lines[1]) card.title = lines[1].replace(/^\S+\s/, '').trim();
    if (/CARTE MENTALE/.test(text)) card.kind = 'memo';
    else if (/QUESTIONS/.test(text)) card.kind = 'quiz';
    if (card.num === null) card.kind = 'raw';
    // corps entre le 1er et le dernier séparateur
    var seps = []; lines.forEach(function (l, i) { if (SEP.test(l.trim())) seps.push(i); });
    var body = lines.slice((seps[0] || 1) + 1);
    if (card.kind === 'memo') {
      var end = seps.length > 1 ? seps[seps.length - 1] - seps[0] - 1 : body.length;
      body = body.slice(0, end);
      card.blocks = []; card.alerts = [];
      var cur = null;
      body.forEach(function (l) {
        l = l.trim();
        if (!l) { cur = null; return; }
        if (/CARTE MENTALE/.test(l)) return;
        if (/^⚠/.test(l)) { card.alerts.push(l.replace(/^⚠️?\s*/, '')); cur = null; return; }
        if (/^▪/.test(l)) { if (cur) cur.items.push(l.replace(/^▪️?\s*/, '')); return; }
        var sp = l.indexOf(' ');
        cur = { emoji: sp > 0 ? l.slice(0, sp) : '•', name: sp > 0 ? l.slice(sp + 1) : l, items: [] };
        card.blocks.push(cur);
      });
    } else if (card.kind === 'quiz') {
      card.qs = []; var answers = {}; var inAns = false;
      body.forEach(function (l) {
        l = l.trim(); if (!l || SEP.test(l)) return;
        if (/^✅/.test(l)) { inAns = true; return; }
        if (inAns) { var a = /^(\d+)\)\s*(.*)$/.exec(l); if (a) answers[+a[1]] = a[2]; return; }
        for (var k = 0; k < KEYCAPS.length; k++) {
          if (l.indexOf(KEYCAPS[k]) === 0) { card.qs.push({ n: k + 1, q: l.slice(KEYCAPS[k].length).trim() }); return; }
        }
        var d = /^(\d+)[.)]\s+(.*)$/.exec(l); if (d) card.qs.push({ n: +d[1], q: d[2] });
      });
      card.qs.forEach(function (q) { q.a = answers[q.n] || '—'; });
      if (!card.qs.length) card.kind = 'raw';
    }
    card.id = (card.num || 0) + '-' + card.kind + '-' + text.length;
    return card;
  }

  /* ---------- Affichage ---------- */
  function hero(card, label) {
    return '<div class="hero"><div class="k">DELCO · COURS ' + card.num + '/7</div><h2>' + esc(card.title) + '</h2><span class="pill">' + label + '</span></div>';
  }
  function showCard(card) {
    var h = '';
    if (card.kind === 'memo') {
      h += hero(card, '🗺️ CARTE MENTALE');
      card.alerts.forEach(function (a) { h += '<div class="alert">⚠️ ' + esc(a) + '</div>'; });
      h += '<div class="grid" style="margin-top:12px">';
      card.blocks.forEach(function (b) {
        var short = b.items.length > 2 && b.items.every(function (i) { return i.length <= 14; });
        h += '<div class="box' + (short ? ' chips' : '') + '"><h3><span class="e">' + esc(b.emoji) + '</span>' + esc(b.name) + '</h3><ul>';
        b.items.forEach(function (i) { h += '<li>' + esc(i) + '</li>'; });
        h += '</ul></div>';
      });
      h += '</div>';
    } else if (card.kind === 'quiz') {
      h += hero(card, '❓ QUESTIONS DE RÉVISION');
      h += '<p style="color:var(--muted);margin:0 0 12px">Réfléchis d\'abord, puis touche « Voir la réponse » et note-toi.</p>';
      card.qs.forEach(function (q, i) {
        h += '<div class="q" data-i="' + i + '"><div class="txt"><span class="n">' + q.n + '</span><span>' + esc(q.q) + '</span></div>' +
             '<button type="button" class="reveal">Voir la réponse</button><div class="ans">✅ ' + esc(q.a) +
             '<div class="score"><button type="button" data-r="ok">👍 Je savais</button><button type="button" data-r="ko">👎 À revoir</button></div></div></div>';
      });
      h += '<div id="result" class="foot" style="font-size:15px"></div>';
    } else {
      h += '<div class="raw">' + esc(card.raw) + '</div>';
    }
    h += '<div class="row"><button class="btn ghost" id="back">⬅ Mes fiches</button></div>';
    h += '<div class="foot">3e RIMa · NON PROTÉGÉ · lu sans réseau</div>';
    view.innerHTML = h; window.scrollTo(0, 0);
    document.getElementById('back').onclick = function () { location.hash = ''; showHome(); };
    if (card.kind === 'quiz') {
      var res = {};
      view.querySelectorAll('.q').forEach(function (el) {
        el.querySelector('.reveal').onclick = function () { el.classList.add('open'); };
        el.querySelectorAll('[data-r]').forEach(function (b) {
          b.onclick = function () {
            el.classList.remove('ok', 'ko'); el.classList.add(b.dataset.r); res[el.dataset.i] = b.dataset.r;
            var keys = Object.keys(res), ok = keys.filter(function (k) { return res[k] === 'ok'; }).length;
            document.getElementById('result').textContent = 'Score : ' + ok + ' / ' + card.qs.length + (keys.length < card.qs.length ? ' (en cours)' : (ok === card.qs.length ? ' 🎖️ Parfait !' : ''));
          };
        });
      });
    }
  }
  function showHome() {
    var list = load();
    var h = '';
    if (!list.length) {
      h += '<div class="empty"><div style="font-size:54px">📷</div><p><b>Aucune fiche pour l\'instant.</b></p>' +
           '<p>Scanne le QR « Carte mentale » ou « Questions » affiché à la fin de chaque cours DELCO. La fiche reste enregistrée sur ton téléphone, même sans réseau.</p></div>';
    } else {
      list.sort(function (a, b) { return (a.num - b.num) || (a.kind < b.kind ? -1 : 1); });
      h += '<h2 class="sec">Mes fiches</h2><div class="list">';
      list.forEach(function (c, i) {
        var memo = c.kind === 'memo';
        h += '<a href="#" data-i="' + i + '"><span class="tag">' + (memo ? '🗺️' : '❓') + '</span><span><span class="t">Cours ' + c.num + ' · ' + esc(c.title) + '</span><br><span class="s">' + (memo ? 'Carte mentale' : 'Questions de révision') + '</span></span></a>';
      });
      h += '</div>';
    }
    h += '<div class="row"><button class="btn ghost" id="photoBtn">🖼️ Lire depuis une photo</button><button class="btn ghost" id="pasteBtn">📋 Coller un texte</button></div>';
    if (list.length) h += '<div class="row"><button class="btn ghost" id="clearBtn" style="color:var(--red)">🗑️ Effacer mes fiches</button></div>';
    if (getPw()) h += '<div class="row"><button class="btn ghost" id="pwBtn">🔑 Oublier le mot de passe</button></div>';
    h += '<div class="foot">Appli hors ligne : rien n\'est envoyé sur Internet.<br>Astuce : menu du navigateur › « Ajouter à l\'écran d\'accueil ».</div>';
    view.innerHTML = h;
    view.querySelectorAll('.list a').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); showCard(list[+a.dataset.i]); }; });
    document.getElementById('photoBtn').onclick = function () { document.getElementById('photo').click(); };
    document.getElementById('pasteBtn').onclick = showPaste;
    var pb = document.getElementById('pwBtn');
    if (pb) pb.onclick = function () { setPw(null); toast('Mot de passe oublié'); showHome(); };
    var cb = document.getElementById('clearBtn');
    if (cb) cb.onclick = function () { if (confirm('Effacer toutes les fiches enregistrées ?')) { save([]); showHome(); } };
  }
  function showPaste() {
    view.innerHTML = '<h2 class="sec">Coller le texte d\'un QR</h2><textarea id="ta" placeholder="Colle ici le texte lu par une autre appli"></textarea>' +
      '<div class="row"><button class="btn ghost" id="cancel">Annuler</button><button class="btn primary" id="ok">Afficher</button></div>';
    document.getElementById('cancel').onclick = showHome;
    document.getElementById('ok').onclick = function () { var t = document.getElementById('ta').value.trim(); if (t) handle(t); };
  }
  function store(card) {
    if (card.kind !== 'raw') {
      var list = load().filter(function (c) { return !(c.num === card.num && c.kind === card.kind); });
      list.push(card); save(list);
      toast('Fiche enregistrée ✔');
    }
    showCard(card);
  }

  /* ---------- Déchiffrement (QR « DELCO1: » = AES-GCM + PBKDF2, texte compressé) ---------- */
  var PWKEY = 'delco-mdp-v1', ITER = 150000;
  function getPw() { try { return localStorage.getItem(PWKEY); } catch (e) { return null; } }
  function setPw(v) { try { if (v) localStorage.setItem(PWKEY, v); else localStorage.removeItem(PWKEY); } catch (e) {} }
  function b64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function decrypt(payload, pw) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('nocrypto'));
    var u = b64(payload.slice(7).trim()), salt = u.slice(0, 16), iv = u.slice(16, 28), ct = u.slice(28);
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey'])
      .then(function (k) { return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); })
      .then(function (key) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct); })
      .then(function (raw) {
        var ds = new DecompressionStream('deflate-raw');
        return new Response(new Blob([raw]).stream().pipeThrough(ds)).text();
      });
  }
  function askPw(payload, err) {
    view.innerHTML = '<div class="hero"><div class="k">QR PROTÉGÉ</div><h2>🔒 Mot de passe</h2><span class="pill">DONNÉ PAR TON INSTRUCTEUR</span></div>' +
      (err ? '<div class="alert">' + err + '</div>' : '') +
      '<input id="pw" type="password" autocomplete="current-password" placeholder="Mot de passe du stage" style="width:100%;margin-top:12px;padding:14px;font-size:17px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--text)">' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;color:var(--muted)"><input type="checkbox" id="rem" checked> Retenir sur ce téléphone</label>' +
      '<div class="row"><button class="btn ghost" id="cancel">Annuler</button><button class="btn primary" id="ok">Déverrouiller</button></div>';
    var inp = document.getElementById('pw'); inp.focus();
    document.getElementById('cancel').onclick = showHome;
    var go = function () {
      var v = inp.value.trim(); if (!v) return;
      decrypt(payload, v).then(function (t) {
        if (document.getElementById('rem').checked) setPw(v);
        store(parse(t));
      }).catch(function (e) {
        askPw(payload, e && e.message === 'nocrypto' ? 'Ouvre l\'appli depuis son adresse https (ou l\'icône installée).' : 'Mot de passe incorrect.');
      });
    };
    document.getElementById('ok').onclick = go;
    inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }
  function handle(text) {
    if (/^DELCO1:/.test(text)) {
      var pw = getPw();
      if (!pw) return askPw(text);
      decrypt(text, pw).then(function (t) { store(parse(t)); })
        .catch(function () { setPw(null); askPw(text, 'Mot de passe enregistré refusé : saisis le nouveau.'); });
      return;
    }
    store(parse(text));
  }

  /* ---------- Scan ---------- */
  var video = document.getElementById('video'), scanner = document.getElementById('scanner');
  var cv = document.getElementById('cv'), ctx = cv.getContext('2d', { willReadFrequently: true });
  var stream = null, running = false, detector = null;
  try { if ('BarcodeDetector' in window) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }

  function decodeBytes(r) {
    try { if (r.binaryData && r.binaryData.length) return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(r.binaryData)); } catch (e) {}
    return r.data;
  }
  function jsqrFrom(source, w, h) {
    var scale = Math.min(1, 1000 / Math.max(w, h));
    cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
    ctx.drawImage(source, 0, 0, cv.width, cv.height);
    var img = ctx.getImageData(0, 0, cv.width, cv.height);
    var r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
    return r ? decodeBytes(r) : null;
  }
  function stop() {
    running = false; scanner.style.display = 'none';
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  }
  function found(text) { stop(); if (navigator.vibrate) navigator.vibrate(80); handle(text); }
  function tick() {
    if (!running) return;
    if (video.readyState >= 2 && video.videoWidth) {
      if (detector) {
        detector.detect(video).then(function (codes) {
          if (codes.length && running) found(codes[0].rawValue); else requestAnimationFrame(tick);
        }).catch(function () { detector = null; requestAnimationFrame(tick); });
        return;
      }
      var t = jsqrFrom(video, video.videoWidth, video.videoHeight);
      if (t) return found(t);
    }
    requestAnimationFrame(tick);
  }
  document.getElementById('scanBtn').onclick = function () {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Caméra indisponible : utilise « Lire depuis une photo ».'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(function (s) { stream = s; video.srcObject = s; scanner.style.display = 'flex'; running = true; return video.play(); })
      .then(function () { requestAnimationFrame(tick); })
      .catch(function () { stop(); toast('Accès caméra refusé : autorise-le dans les réglages, ou lis depuis une photo.'); });
  };
  document.getElementById('stopBtn').onclick = stop;
  document.getElementById('photo').onchange = function (e) {
    var f = e.target.files[0]; if (!f) return;
    var img = new Image();
    img.onload = function () {
      var t = jsqrFrom(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(img.src);
      if (t) handle(t); else toast('Aucun QR code trouvé sur la photo.');
    };
    img.src = URL.createObjectURL(f); e.target.value = '';
  };

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  window.DELCO = { parse: parse, handle: handle };
  showHome();
})();
