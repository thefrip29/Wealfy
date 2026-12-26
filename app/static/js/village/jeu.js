/* La promenade : marcher, viser, entrer.

   `avancer(dt)` fait vivre le village, `dessiner(dt)` le montre. Rien ici ne
   connaît l'intérieur des bâtiments : on appelle `App.village.entrer`. */
class JeuVillage {
  constructor(canvas, etiquettes, saison) {
    this.canvas = canvas;
    this.r = new Rendu3D(canvas);
    this.batir(saison);
    this.chatM = this.r.maillage(Monde.chat());
    this.x = 0; this.z = 8.4; this.cap = Math.PI; this.v = 0; this.pas = 0;
    this.chat = { x: 1.6, z: 9.2, cap: 2.4, v: 0, pas: 0 };
    this.lacet = 0; this.tangage = 0.47; this.zoom = 52; this.cible = [0, 1, 4]; this.plongee = 1;
    this.touches = new Set(); this.route = []; this.nuitVoulue = 0;
    this.temps = 0; this.cran = 0;
    this.habiller({});
    this.etiqueter(etiquettes);
    this.ecouter();
  }

  /* Construit le village, ou le reconstruit quand la saison change. `auto` suit
     le calendrier. */
  batir(choix) {
    const jour = new Date(); const saison = Monde.SAISONS[choix] ? choix : Monde.saisonDe(jour);
    const cle = `${saison} ${Monde.enFete(jour)}`;
    if (cle === this.decorCle) return;
    this.decorCle = cle;
    if (this.decor) this.decor.forEach((d) => this.r.liberer(d.m));
    const m = Monde.creer(saison, saison === 'hiver' && Monde.enFete(jour));
    this.obstacles = m.obstacles;
    this.r.lampes = m.lampes;
    this.decor = [{ m: this.r.maillage(m.sol) }, { m: this.r.maillage(m.eau), eau: true }];
    if (this.foule) this.foule.saison = saison; else this.foule = new Vivants(this, saison);
    this.grille();
  }

  habiller(p) {
    const cle = JSON.stringify([p.tenue, p.peau, p.cheveux]);
    if (cle === this.tenueCle) return;
    this.tenueCle = cle;
    if (this.corps) Object.values(this.corps).forEach((m) => this.r.liberer(m));
    this.corps = Object.fromEntries(Object.entries(Monde.personnage(p)).map(([k, f]) => [k, this.r.maillage(f)]));
  }

  /* ---------- collisions et chemins ---------- */
  bloque(x, z, marge = 0.38) {
    if (Math.hypot(x, z) > Monde.LIMITE) return true;
    return this.obstacles.some((o) => {
      const dx = x - o.x; const dz = z - o.z;
      if (o.r) return dx * dx + dz * dz < (o.r + marge) ** 2;
      const c = Math.cos(o.rot); const s = Math.sin(o.rot);
      return Math.abs(dx * c - dz * s) < o.l / 2 + marge && Math.abs(dx * s + dz * c) < o.p / 2 + marge;
    });
  }

  grille() {
    // Calculée une fois : une recherche visite des milliers de cases, et chacune
    // devrait sinon se comparer à tous les obstacles.
    this.N = 98; this.maille = 0.75; const d = (this.N - 1) / 2;
    this.murs = new Uint8Array(this.N * this.N);
    for (let j = 0; j < this.N; j += 1) {
      for (let i = 0; i < this.N; i += 1) {
        this.murs[j * this.N + i] = this.bloque((i - d) * this.maille, (j - d) * this.maille, 0.5) ? 1 : 0;
      }
    }
  }

  degage(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3);
    for (let i = 1; i < n; i += 1) if (this.bloque(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, 0.42)) return false;
    return true;
  }

  /* A* sur la grille, puis on tend le fil : sans cela il marche en escalier. */
  chercher(x, z, depuis = this) {
    const { N, maille, murs } = this; const d = (N - 1) / 2;
    const cle = (px, pz) => {
      const i = Math.max(0, Math.min(N - 1, Math.round(px / maille + d))); const j = Math.max(0, Math.min(N - 1, Math.round(pz / maille + d)));
      if (!murs[j * N + i]) return j * N + i;
      let mieux = -1; let dist = 1e9;
      for (let v = -8; v <= 8; v += 1) for (let u = -8; u <= 8; u += 1) {
        const a = i + u; const b = j + v;
        if (a < 0 || b < 0 || a >= N || b >= N || murs[b * N + a] || u * u + v * v >= dist) continue;
        dist = u * u + v * v; mieux = b * N + a;
      }
      return mieux;
    };
    const depart = cle(depuis.x, depuis.z); const fin = cle(x, z);
    if (depart < 0 || fin < 0) return [];
    const cout = new Float32Array(N * N).fill(1e9); const venu = new Int32Array(N * N).fill(-1); const clos = new Uint8Array(N * N);
    const h = (k) => Math.hypot((k % N) - (fin % N), Math.floor(k / N) - Math.floor(fin / N));
    const ouverts = [[h(depart), depart]]; cout[depart] = 0;
    const monter = (e) => { let i = ouverts.push(e) - 1; while (i) { const q = (i - 1) >> 1; if (ouverts[q][0] <= ouverts[i][0]) break; [ouverts[q], ouverts[i]] = [ouverts[i], ouverts[q]]; i = q; } };
    const tirer = () => {
      const t = ouverts[0]; const q = ouverts.pop();
      if (ouverts.length) { ouverts[0] = q; let i = 0; for (;;) { let m = i; for (const f of [2 * i + 1, 2 * i + 2]) if (f < ouverts.length && ouverts[f][0] < ouverts[m][0]) m = f; if (m === i) break; [ouverts[m], ouverts[i]] = [ouverts[i], ouverts[m]]; i = m; } }
      return t[1];
    };
    while (ouverts.length) {
      const k = tirer();
      if (k === fin) break;
      if (clos[k]) continue;
      clos[k] = 1;
      const i = k % N; const j = (k - i) / N;
      for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) {
        const a = i + u; const b = j + v; const q = b * N + a;
        if ((!u && !v) || a < 0 || b < 0 || a >= N || b >= N || murs[q] || (u && v && (murs[j * N + a] || murs[b * N + i]))) continue;
        const c = cout[k] + (u && v ? 1.414 : 1);
        if (c < cout[q]) { cout[q] = c; venu[q] = k; monter([c + h(q), q]); }
      }
    }
    if (fin !== depart && venu[fin] < 0) return [];
    const pts = [];
    for (let k = fin; k >= 0; k = venu[k]) pts.unshift([((k % N) - d) * maille, (Math.floor(k / N) - d) * maille]);
    if (!this.bloque(x, z, 0.42)) pts.push([x, z]);
    const route = []; let ici = [depuis.x, depuis.z]; let i = 0;
    while (i < pts.length) {
      let loin = i;
      for (let q = pts.length - 1; q > i; q -= 1) if (this.degage(ici, pts[q])) { loin = q; break; }
      route.push(pts[loin]); ici = pts[loin]; i = loin + 1;
    }
    return route;
  }

  seuil(id) {
    return Monde.porte(Monde.LIEUX.find((q) => q.id === id));
  }

  proche() {
    let mieux = null; let d = 1e9;
    for (const l of Monde.LIEUX) {
      const [x, z] = this.seuil(l.id); const q = Math.hypot(this.x - x, this.z - z);
      if (q < 2.7 && q < d) { d = q; mieux = l.id; }
    }
    return mieux;
  }

  poserDevant(id) {
    const l = Monde.LIEUX.find((q) => q.id === id);
    if (!l) return;
    [this.x, this.z] = Monde.porte(l);
    this.cap = l.rot; this.route = []; this.plongee = 0; this.vers = null; this.touches.clear();
    this.cible = [this.x, 1, this.z - 1];
    [this.chat.x, this.chat.z] = Monde.local(l, 1.6, l.p / 2 + 3); this.chat.cap = l.rot;
  }

  /* La caméra avance vers la porte avant que le voile ne tombe. */
  async approcher(id) {
    if (document.documentElement.dataset.anim === 'econome') return;
    const l = Monde.LIEUX.find((q) => q.id === id);
    const [x, z] = Monde.local(l, 0, l.p / 2);
    this.route = []; this.vers = { p: [x, 2.1, z], zoom: 9 };
    await App.pause(420);
  }

  /* ---------- étiquettes ---------- */
  etiqueter(hote) {
    this.etiquettes = Monde.LIEUX.map((l) => {
      const n = App.h('button', { class: 'v-etiquette', dataset: { id: l.id }, onclick: () => this.partirVers(l.id) },
        App.h('span', {}, l.nom), App.h('span', { class: 'v-badge', hidden: true }));
      hote.append(n);
      return { n, id: l.id, p: [l.x, l.h + 1.2, l.z] };
    });
  }

  partirVers(id) {
    const [x, z] = this.seuil(id);
    this.but = id; this.route = this.chercher(x, z);
    if (!this.route.length || this.proche() === id) { this.route = []; this.but = null; App.village.entrer(id); }
  }

  /* ---------- commandes ---------- */
  ecouter() {
    const DIR = { ArrowUp: 'h', KeyW: 'h', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'g', KeyA: 'g', ArrowRight: 'd', KeyD: 'd', ShiftLeft: 'c', ShiftRight: 'c' };
    const libre = () => this.actif && App.el('#modal-backdrop').hidden;
    // `code` et non `key` : la position de la touche. ZQSD et WASD marchent
    // donc tous les deux, quel que soit le clavier.
    window.addEventListener('keydown', (e) => {
      if (!libre() || e.ctrlKey || e.altKey || e.metaKey) return;
      if (DIR[e.code]) { this.touches.add(DIR[e.code]); if (DIR[e.code] !== 'c') { this.route = []; this.but = null; e.preventDefault(); } }
      const surBouton = document.activeElement && document.activeElement.closest('button');
      if (((e.key === 'Enter' && !surBouton) || e.code === 'KeyE') && !e.repeat && this.pres) { e.preventDefault(); App.village.entrer(this.pres); }
    });
    window.addEventListener('keyup', (e) => { if (DIR[e.code]) this.touches.delete(DIR[e.code]); });
    window.addEventListener('blur', () => this.touches.clear());

    let glisse = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      glisse = { x: e.clientX, y: e.clientY, l: this.lacet, t: this.tangage, bouge: false };
      this.canvas.setPointerCapture(e.pointerId);
      if (document.activeElement) document.activeElement.blur();
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!glisse) { this.canvas.style.cursor = this.viser(e.offsetX, e.offsetY).id ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - glisse.x; const dy = e.clientY - glisse.y;
      if (Math.hypot(dx, dy) > 5) glisse.bouge = true;
      if (glisse.bouge) {
        this.canvas.style.cursor = 'grabbing';
        this.lacet = glisse.l - dx * 0.006; this.tangage = Math.max(0.3, Math.min(1.2, glisse.t + dy * 0.004));
      }
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (glisse && !glisse.bouge) this.cliquer(e.offsetX, e.offsetY);
      glisse = null;
    });
    this.canvas.addEventListener('pointercancel', () => { glisse = null; });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(9, Math.min(58, this.zoom * Math.exp(e.deltaY * 0.001)));
    }, { passive: false });
    document.addEventListener('visibilitychange', () => { this.avant = null; });
    this.canvas.addEventListener('webglcontextlost', () => { this.arreter(); window.location.reload(); });
  }

  /* Ce qui se trouve sous le pointeur : un bâtiment, ou le sol. */
  viser(px, py) {
    if (!this.r.VP) return {};
    const { o, d } = this.r.rayon(px, py);
    let id = null; let t = d[1] < 0 ? -o[1] / d[1] : 1e9; const sol = t;
    for (const l of Monde.LIEUX) {
      const c = Math.cos(l.rot); const s = Math.sin(l.rot);
      const ox = (o[0] - l.x) * c - (o[2] - l.z) * s; const oz = (o[0] - l.x) * s + (o[2] - l.z) * c;
      const dx = d[0] * c - d[2] * s; const dz = d[0] * s + d[2] * c;
      const demi = [l.l / 2, l.h, l.p / 2];
      let a = 0; let b = 1e9;
      for (const [q, v, mini, maxi] of [[ox, dx, -demi[0], demi[0]], [o[1], d[1], 0, demi[1]], [oz, dz, -demi[2], demi[2]]]) {
        const u = (mini - q) / (v || 1e-9); const w = (maxi - q) / (v || 1e-9);
        a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w));
      }
      if (a <= b && a < t) { t = a; id = l.id; }
    }
    return { id, sol: sol < 1e8 ? [o[0] + d[0] * sol, o[2] + d[2] * sol] : null };
  }

  cliquer(px, py) {
    const { id, sol } = this.viser(px, py);
    if (id) { this.partirVers(id); return; }
    if (!sol) return;
    const n = Math.hypot(...sol); const k = n > Monde.LIMITE - 1 ? (Monde.LIMITE - 1) / n : 1;
    this.but = null; this.route = this.chercher(sol[0] * k, sol[1] * k);
    this.marque = this.route.length ? { p: this.route[this.route.length - 1], t: 0 } : null;
  }

  /* ---------- boucle ---------- */
  demarrer() {
    if (this.actif) return;
    this.actif = true; this.avant = null; this.vers = null;
    const boucle = (t) => {
      if (!this.actif) return;
      const dt = Math.min(0.05, this.avant ? (t - this.avant) / 1000 : 0.016);
      if (this.avant) this.mesurer(t - this.avant);
      this.avant = t;
      this.avancer(dt); this.dessiner(dt);
      requestAnimationFrame(boucle);
    };
    requestAnimationFrame(boucle);
  }

  /* Sans vraie carte graphique, l'image est calculée par le processeur : mieux
     vaut une image moins fine qu'un personnage qui saccade. On descend par
     crans, sans jamais remonter, pour ne pas osciller. */
  mesurer(ms) {
    if (ms > 400) return; // fenêtre masquée ou réveil : ce n'est pas la 3D
    this.releve = this.releve || [];
    if (this.releve.push(ms) < 24) return;
    const lent = this.releve.sort((a, b) => a - b)[12] > 30;
    this.releve = [];
    if (lent && this.cran < 4) this.cran += 1;
  }

  arreter() { this.actif = false; this.pres = undefined; this.touches.clear(); this.route = []; this.but = null; }

  static tourner(a, b, k) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k; }

  avancer(dt) {
    this.temps += dt;
    const T = this.touches;
    let dx = (T.has('d') ? 1 : 0) - (T.has('g') ? 1 : 0); let dz = (T.has('b') ? 1 : 0) - (T.has('h') ? 1 : 0);
    if (dx || dz) {
      const c = Math.cos(this.lacet); const s = Math.sin(this.lacet);
      [dx, dz] = [dx * c + dz * s, -dx * s + dz * c];
    } else if (this.route.length) {
      const [x, z] = this.route[0]; dx = x - this.x; dz = z - this.z;
      if (Math.hypot(dx, dz) < 0.25) {
        this.route.shift();
        if (!this.route.length && this.but) { const b = this.but; this.but = null; App.village.entrer(b); }
      }
    }
    const n = Math.hypot(dx, dz); const marche = n > 0.01;
    const loin = this.route.length > 1 || (this.route.length && n > 9);
    this.v += ((marche ? (T.has('c') || loin ? 8.6 : 5) : 0) - this.v) * Math.min(1, dt * 11);
    if (marche) {
      dx /= n; dz /= n;
      this.cap = JeuVillage.tourner(this.cap, Math.atan2(dx, dz), Math.min(1, dt * 12));
      const d = Math.min(this.v * dt, this.route.length ? Math.max(n, 0.02) : 9);
      // Chaque axe à part : contre un mur, on glisse au lieu de se figer.
      const avant = [this.x, this.z];
      if (!this.bloque(this.x + dx * d, this.z)) this.x += dx * d;
      if (!this.bloque(this.x, this.z + dz * d)) this.z += dz * d;
      const fait = Math.hypot(this.x - avant[0], this.z - avant[1]);
      this.coince = this.route.length && fait < d * 0.2 ? (this.coince || 0) + dt : 0;
      if (this.coince > 0.6) { this.route = []; this.but = null; this.coince = 0; }
    }
    this.pas += this.v * dt * 2.3;

    // Le chat suit, de loin, et s'assoit quand on s'arrête.
    const h = this.chat; const ex = this.x - h.x; const ez = this.z - h.z; const e = Math.hypot(ex, ez);
    h.v += ((e > 2.3 ? Math.min(8, 1.5 + (e - 2) * 1.9) : 0) - h.v) * Math.min(1, dt * 7);
    if (h.v > 0.1) {
      h.cap = JeuVillage.tourner(h.cap, Math.atan2(ex, ez), Math.min(1, dt * 8));
      const mx = Math.sin(h.cap) * h.v * dt; const mz = Math.cos(h.cap) * h.v * dt;
      if (!this.bloque(h.x + mx, h.z, 0.1)) h.x += mx;
      if (!this.bloque(h.x, h.z + mz, 0.1)) h.z += mz;
      if (e > 16) { h.x = this.x - (ex / e) * 9; h.z = this.z - (ez / e) * 9; }
    }
    h.pas += h.v * dt * 4;
    this.foule.avancer(dt);

    const pres = this.proche();
    if (pres !== this.pres) {
      this.pres = pres;
      const p = App.el('#v-prompt'); p.hidden = !pres;
      if (pres) {
        App.clear(p);
        p.append(App.h('kbd', {}, 'Entrée'), `Entrer : ${Monde.LIEUX.find((l) => l.id === pres).nom}`);
      }
    }
  }

  dessiner(dt) {
    const eco = document.documentElement.dataset.anim === 'econome';
    const dpr = Math.min(window.devicePixelRatio || 1, eco ? 1 : [1.75, 1.25, 1, 0.8, 0.6][this.cran]);
    const l = Math.round(this.canvas.clientWidth * dpr); const h = Math.round(this.canvas.clientHeight * dpr);
    if (!l || !h) return;
    if (this.canvas.width !== l || this.canvas.height !== h) { this.canvas.width = l; this.canvas.height = h; }
    this.r.ombres = !eco && this.cran < 4;
    this.r.nuit += (this.nuitVoulue - this.r.nuit) * Math.min(1, dt * 2.6);
    this.plongee = eco ? 0 : Math.max(0, this.plongee - dt / 2.2);

    const vise = this.vers ? this.vers.p : [this.x - Math.sin(this.lacet) * 5, 2, this.z - Math.cos(this.lacet) * 5];
    const k = Math.min(1, dt * (this.vers ? 5 : 4.5));
    this.cible = this.cible.map((c, i) => c + (vise[i] - c) * k);
    this.zoomVu = (this.zoomVu || this.zoom) + ((this.vers ? this.vers.zoom : this.zoom) - (this.zoomVu || this.zoom)) * k;
    const q = this.plongee ** 3; const D = this.zoomVu + q * 45; const t = this.tangage + q * 0.35; const la = this.lacet + q * 0.9;
    const oeil = [this.cible[0] + Math.sin(la) * Math.cos(t) * D, this.cible[1] + Math.sin(t) * D, this.cible[2] + Math.cos(la) * Math.cos(t) * D];

    this.oeil = oeil;
    this.r.image([...this.decor, ...this.vivants(eco)], { oeil, cible: this.cible, fov: 0.72, temps: eco ? 0 : this.temps, angle: la });

    for (const e of this.etiquettes) {
      const p = this.r.projeter(e.p);
      e.n.style.visibility = p ? '' : 'hidden';
      // Un bâtiment plus haut que l'écran garde son nom, sous les boutons.
      if (p) e.n.style.transform = `translate(${p[0].toFixed(1)}px, ${(p[1] > -160 ? Math.max(p[1], this.canvas.clientWidth < 860 ? 150 : 104) : p[1]).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  vivants(eco) {
    const o = this.foule.objets(eco ? 0 : this.temps, this.r.nuit, eco);
    silhouette(o, this.corps, this, eco ? 0 : Math.sin(this.temps * 2) * 0.008, true);
    const h = this.chat;
    o.push({ m: this.chatM, pose: M3.pose(h.x, Math.abs(Math.sin(h.pas)) * Math.min(1, h.v / 4) * 0.09, h.z, h.cap, 0) });
    if (this.marque && this.route.length) {
      const n = this.marque.p;
      for (let i = 0; i < 8; i += 1) {
        const g = (i / 8) * 6.2832 + this.temps * 1.5;
        o.push({ m: this.foule.m.goutte, sansOmbre: true, lueur: 1, pose: M3.pose(n[0] + Math.cos(g) * 0.5, 0.12, n[1] + Math.sin(g) * 0.5) });
      }
    }
    return o;
  }
}
