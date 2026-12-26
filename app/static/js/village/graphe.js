/* La carte des liens, à la manière d'Obsidian.

   Un canevas 2D et une simulation de ressorts : les nœuds se repoussent, les
   liens rapprochent. Elle refroidit puis s'arrête — une carte qui tremble en
   permanence fatigue, et vide une batterie pour rien. */
class CarteLiens {
  constructor(canvas, { noeuds, liens }, ouvrir) {
    this.canvas = canvas; this.ouvrir = ouvrir;
    const g = hasard3D(11);
    const rang = new Map(noeuds.map((n) => [n.id, 0]));
    for (const l of liens) { rang.set(l.de, rang.get(l.de) + 1); rang.set(l.vers, rang.get(l.vers) + 1); }
    this.noeuds = noeuds.map((n, i) => {
      const a = i * 2.399; const r = 22 * Math.sqrt(i + 1);
      return { ...n, x: Math.cos(a) * r + g(), y: Math.sin(a) * r + g(), vx: 0, vy: 0, liens: rang.get(n.id), r: n.genre === 'annee' ? 18 : n.genre === 'support' ? 5 : n.genre === 'document' ? 7 : 7 + Math.min(9, rang.get(n.id) * 1.6) };
    });
    const par = new Map(this.noeuds.map((n) => [n.id, n]));
    this.rayonner(par);
    this.liens = liens.map((l) => ({ a: par.get(l.de), b: par.get(l.vers) }));
    this.voisins = new Map(this.noeuds.map((n) => [n, new Set([n])]));
    for (const l of this.liens) { this.voisins.get(l.a).add(l.b); this.voisins.get(l.b).add(l.a); }
    this.chaleur = 1; this.vue = { x: 0, y: 0, e: 1 };
    // Refroidie d'avance : la carte s'ouvre posée, au lieu d'exploser à l'écran.
    for (let i = 0; i < 260; i += 1) this.pas();
    this.cadrer(); this.ecouter();
    this.taille = new ResizeObserver(() => { this.cadrer(); this.demander(); });
    this.taille.observe(canvas);
    this.demander();
  }

  /* Des nœuds qui ont un `parent` partent en étoile autour de lui, chaque
     branche dans son secteur : lâchés au hasard, les ressorts ne démêlent pas
     deux semestres croisés. */
  rayonner(par) {
    const enfants = new Map();
    for (const n of this.noeuds) if (par.has(n.parent)) enfants.set(n.parent, [...(enfants.get(n.parent) || []), n]);
    if (!enfants.size) return;
    const poids = (n) => (enfants.get(n.id) || []).reduce((t, f) => t + poids(f), 0) || 1;
    const poser = (n, x, y, de, a, rayon) => {
      n.x = x + Math.cos((de + a) / 2) * rayon; n.y = y + Math.sin((de + a) / 2) * rayon;
      const siens = enfants.get(n.id) || []; const total = siens.reduce((t, f) => t + poids(f), 0); let debut = de;
      siens.forEach((f, i) => { const fin = debut + ((a - de) * poids(f)) / total; poser(f, x, y, debut, fin, rayon + 95 + (i % 2) * 24); debut = fin; });
    };
    let x = 0;
    for (const n of this.noeuds.filter((q) => !par.has(q.parent) && enfants.has(q.id))) { const large = 260 + 16 * poids(n); poser(n, x + large / 2, 0, -Math.PI, Math.PI, 0); x += large; }
    for (const n of this.noeuds) if (par.has(n.parent) || enfants.has(n.id)) n.x -= x / 2;
  }

  fermer() { this.taille.disconnect(); this.ferme = true; }

  pas() {
    const { noeuds: N, chaleur: c } = this;
    for (let i = 0; i < N.length; i += 1) {
      const a = N[i];
      a.vx -= a.x * 0.006 * c; a.vy -= a.y * 0.016 * c;
      for (let j = i + 1; j < N.length; j += 1) {
        const b = N[j]; const dx = a.x - b.x || 0.1; const dy = a.y - b.y || 0.1; const d2 = dx * dx + dy * dy + 60;
        if (d2 > 160000) continue;
        const f = (2600 * c) / d2 / Math.sqrt(d2);
        a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      }
    }
    for (const { a, b } of this.liens) {
      const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; const f = ((d - 92) / d) * 0.07 * c;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const n of N) {
      if (n !== this.tenu) { n.x += n.vx; n.y += n.vy; }
      n.vx *= 0.78; n.vy *= 0.78;
    }
    this.chaleur = Math.max(0, this.chaleur * 0.99 - 0.0004);
  }

  cadrer() {
    const l = this.canvas.clientWidth; const h = this.canvas.clientHeight;
    if (!l || !this.noeuds.length) return;
    const xs = this.noeuds.map((n) => n.x); const ys = this.noeuds.map((n) => n.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    this.vue = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, e: Math.min(1.6, (l - 190) / (x1 - x0 + 1), (h - 90) / (y1 - y0 + 1)) };
  }

  demander() {
    if (this.prevu || this.ferme) return;
    this.prevu = requestAnimationFrame(() => {
      this.prevu = null;
      const anime = document.documentElement.dataset.anim !== 'econome';
      if (this.chaleur > 0.02) { for (let i = 0; i < (anime ? 1 : 60); i += 1) this.pas(); this.demander(); }
      this.dessiner();
    });
  }

  monde(e) {
    const r = this.canvas.getBoundingClientRect();
    return [(e.clientX - r.left - r.width / 2) / this.vue.e + this.vue.x, (e.clientY - r.top - r.height / 2) / this.vue.e + this.vue.y];
  }

  sous([x, y]) {
    let mieux = null; let d = 1e9;
    for (const n of this.noeuds) { const q = Math.hypot(n.x - x, n.y - y); if (q < n.r + 7 / this.vue.e && q < d) { d = q; mieux = n; } }
    return mieux;
  }

  ecouter() {
    const c = this.canvas; let depart = null;
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); depart = { x: e.clientX, y: e.clientY, v: { ...this.vue }, n: this.sous(this.monde(e)), bouge: false }; });
    c.addEventListener('pointermove', (e) => {
      if (!depart) {
        const n = this.sous(this.monde(e));
        if (n !== this.survol) { this.survol = n; c.style.cursor = n ? 'pointer' : 'grab'; this.demander(); }
        return;
      }
      const dx = e.clientX - depart.x; const dy = e.clientY - depart.y;
      if (Math.hypot(dx, dy) > 4) depart.bouge = true;
      if (!depart.bouge) return;
      if (depart.n) { this.tenu = depart.n; [depart.n.x, depart.n.y] = this.monde(e); this.chaleur = Math.max(this.chaleur, 0.3); } else {
        this.vue.x = depart.v.x - dx / this.vue.e; this.vue.y = depart.v.y - dy / this.vue.e;
      }
      this.demander();
    });
    c.addEventListener('pointerup', () => { if (depart && !depart.bouge && depart.n) this.ouvrir(depart.n); depart = null; this.tenu = null; });
    c.addEventListener('pointerleave', () => { if (!depart && this.survol) { this.survol = null; this.demander(); } });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const avant = this.monde(e); this.vue.e = Math.max(0.2, Math.min(4, this.vue.e * Math.exp(-e.deltaY * 0.0012)));
      const apres = this.monde(e); this.vue.x += avant[0] - apres[0]; this.vue.y += avant[1] - apres[1]; this.demander();
    }, { passive: false });
  }

  dessiner() {
    const c = this.canvas; const dpr = window.devicePixelRatio || 1; const l = c.clientWidth; const h = c.clientHeight;
    if (!l) return;
    if (c.width !== Math.round(l * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(l * dpr); c.height = Math.round(h * dpr); }
    const x = c.getContext('2d'); const css = getComputedStyle(document.documentElement);
    const v = (n) => css.getPropertyValue(n).trim();
    const { e } = this.vue; const pris = this.survol && this.voisins.get(this.survol);
    x.setTransform(dpr * e, 0, 0, dpr * e, dpr * (l / 2 - this.vue.x * e), dpr * (h / 2 - this.vue.y * e));
    x.clearRect(this.vue.x - l / e, this.vue.y - h / e, (2 * l) / e, (2 * h) / e);
    for (const { a, b } of this.liens) {
      const vif = this.survol && (a === this.survol || b === this.survol);
      x.globalAlpha = pris && !vif ? 0.25 : 1; x.strokeStyle = v(vif ? '--action' : '--border-strong'); x.lineWidth = (vif ? 2 : 1.2) / e;
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
    }
    const surface = v('--bg-surface');
    x.textAlign = 'center'; x.textBaseline = 'top';
    // Une étiquette ne s'écrit que là où il y a la place : les plus reliés
    // d'abord, le nœud survolé et ses voisins avant tous les autres.
    const prises = [];
    const ordre = [...this.noeuds].sort((a, b) => (pris ? pris.has(b) - pris.has(a) : 0) || b.liens - a.liens);
    for (const n of this.noeuds) {
      x.globalAlpha = pris && !pris.has(n) ? 0.25 : 1;
      x.fillStyle = v(CarteLiens.COULEURS[n.genre]); x.strokeStyle = surface; x.lineWidth = 2 / e;
      CarteLiens.trace(x, n); x.fill(); x.stroke();
    }
    const corps = 12 / e; x.font = `${corps}px ${v('--font-sans')}`;
    for (const n of ordre) {
      const texte = n.libelle.length > 34 ? `${n.libelle.slice(0, 32)}…` : n.libelle;
      const w = x.measureText(texte).width; const b = [n.x - w / 2, n.y + n.r + 3 / e, n.x + w / 2, n.y + n.r + 3 / e + corps * 1.2];
      if (!(pris && pris.has(n)) && prises.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])) continue;
      prises.push(b);
      x.globalAlpha = pris && !pris.has(n) ? 0.2 : 1;
      x.strokeStyle = surface; x.lineWidth = 3 / e; x.lineJoin = 'round'; x.strokeText(texte, n.x, b[1]);
      x.fillStyle = v(n.genre === 'document' || n.genre === 'support' ? '--text-secondary' : '--text-primary'); x.fillText(texte, n.x, b[1]);
    }
    x.globalAlpha = 1;
  }

  /* La forme redit ce que dit la couleur : on lit la carte sans distinguer les
     teintes. */
  static trace(x, { genre, x: a, y: b, r }) {
    x.beginPath();
    if (genre === 'document' || genre === 'support') x.roundRect(a - r * 0.8, b - r, r * 1.6, r * 2, 2.5);
    else if (genre === 'lieu' || genre === 'semestre') x.roundRect(a - r * 0.9, b - r * 0.9, r * 1.8, r * 1.8, 2);
    else if (genre === 'theme') { x.moveTo(a, b - r * 1.2); x.lineTo(a + r * 1.2, b); x.lineTo(a, b + r * 1.2); x.lineTo(a - r * 1.2, b); x.closePath(); } else x.arc(a, b, r, 0, 6.2832);
  }
}
CarteLiens.COULEURS = { document: '--actif-1', personne: '--actif-2', lieu: '--actif-3', theme: '--actif-4', note: '--actif-9', annee: '--actif-2', semestre: '--actif-3', support: '--actif-7' };
CarteLiens.GENRES = { document: 'Document', personne: 'Praticien ou organisme', lieu: 'Lieu', theme: 'Thème', note: 'Cité dans une note' };
