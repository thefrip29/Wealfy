/* L'intérieur des bâtiments, vu depuis la porte.

   Une pièce est une boîte : x va de -LARGE à LARGE, le mur du fond est en z =
   FOND, la caméra entre par DEVANT. Chaque fonction meuble la sienne et rend les
   points d'où vient la lumière. La page s'ouvre au milieu : ce qui doit se voir
   est donc sur les côtés, contre les murs et au plafond.

   Pour meubler un mur, `contre(f, 'gauche', ...)` retourne le repère : x le
   long du mur, z vers l'intérieur. */
const Pieces = {
  LARGE: 5.8, HAUT: 6.6, FOND: -5, DEVANT: 8,

  /* ---------- repères ---------- */
  contre(f, cote, faire) {
    const { LARGE, FOND } = Pieces;
    const [x, z, rot] = { fond: [0, FOND, 0], gauche: [-LARGE, 0, Math.PI / 2], droite: [LARGE, 0, -Math.PI / 2] }[cote];
    f.dans(x, 0, z, rot, faire);
  },
  /* Étendue d'un mur dans son propre repère. */
  etendue(cote) {
    const { LARGE, FOND, DEVANT } = Pieces;
    return { fond: [-LARGE, LARGE], gauche: [-DEVANT, -FOND], droite: [FOND, DEVANT] }[cote];
  },
  /* Sans la variation de teinte qui trahirait le découpage d'un mur. */
  uni(f, faire) { const a = f.alea; f.alea = () => 0.5; faire(); f.alea = a; },

  /* ---------- la boîte ---------- */
  /* `trous` : les fenêtres du mur, { x, y, l, h }, de gauche à droite. */
  mur(f, cote, couleur, trous = [], bas = null) {
    const { HAUT } = Pieces; const [debut, fin] = Pieces.etendue(cote);
    Pieces.uni(f, () => Pieces.contre(f, cote, () => {
      const pan = (a, b, y, h) => { if (b - a > 0.01 && h > 0.01) f.boite((a + b) / 2, y, -0.15, b - a, h, 0.3, couleur); };
      let ici = debut;
      for (const t of trous) {
        pan(ici, t.x - t.l / 2, 0, HAUT); pan(t.x - t.l / 2, t.x + t.l / 2, 0, t.y); pan(t.x - t.l / 2, t.x + t.l / 2, t.y + t.h, HAUT - t.y - t.h);
        ici = t.x + t.l / 2;
      }
      pan(ici, fin, 0, HAUT);
      if (bas) { f.boite((debut + fin) / 2, 0, 0.03, fin - debut, bas.h, 0.06, bas.couleur); f.boite((debut + fin) / 2, bas.h, 0.05, fin - debut, 0.1, 0.12, bas.lisse || bas.couleur); }
      f.boite((debut + fin) / 2, HAUT - 0.24, 0.07, fin - debut, 0.24, 0.18, bas ? bas.lisse || bas.couleur : couleur);
    }));
  },

  coque(f, { mur, fond = mur, plafond, trous = {}, bas }) {
    const { LARGE, HAUT, FOND, DEVANT } = Pieces; const long = DEVANT - FOND; const milieu = (DEVANT + FOND) / 2;
    Pieces.mur(f, 'fond', fond, trous.fond, bas); Pieces.mur(f, 'gauche', mur, trous.gauche, bas); Pieces.mur(f, 'droite', mur, trous.droite, bas);
    Pieces.uni(f, () => {
      f.boite(0, HAUT, milieu, LARGE * 2 + 0.6, 0.3, long + 0.6, plafond);
      f.boite(0, 0, DEVANT + 0.15, LARGE * 2 + 0.6, HAUT, 0.3, mur);
    });
    // Dehors : un peu de verdure, assez basse pour laisser entrer le soleil.
    for (const [x, z, r] of [[-11, -5, 1.5], [-12, -1, 1.7], [-11, 3, 1.4], [-3.4, -9, 1.6], [0.6, -10, 1.8], [3.6, -9, 1.5]]) {
      f.boule(x, 0.9, z, r * 1.3, r, r, Monde.C.feuille[Math.floor(f.alea() * 4)], { bosse: 0.25 });
    }
    f.boite(-12.5, -0.2, 0, 13, 0.18, 26, Monde.C.herbe[0]); f.boite(0, -0.2, -13, 40, 0.18, 15.5, Monde.C.herbe[1]);
  },

  fenetre(f, cote, t, couleur, [nx, ny] = [2, 3], rideau = null) {
    Pieces.contre(f, cote, () => f.dans(t.x, t.y, 0, 0, () => {
      for (const s of [-1, 1]) f.boite(s * (t.l / 2 + 0.06), -0.1, -0.02, 0.2, t.h + 0.2, 0.36, couleur);
      f.boite(0, t.h, -0.02, t.l + 0.32, 0.16, 0.38, couleur);
      f.boite(0, -0.14, 0.08, t.l + 0.5, 0.14, 0.62, couleur);
      for (let i = 1; i < nx; i += 1) f.boite(-t.l / 2 + (t.l * i) / nx, 0, -0.12, 0.07, t.h, 0.08, couleur);
      for (let i = 1; i < ny; i += 1) f.boite(0, (t.h * i) / ny, -0.12, t.l, 0.07, 0.08, couleur);
      if (!rideau) return;
      f.boite(0, t.h + 0.34, 0.24, t.l + 1.5, 0.08, 0.08, '#8A6A3C');
      // Des plis : des bandes de profondeur inégale.
      for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) f.boite(s * (t.l / 2 + 0.6 - i * 0.14), -t.y + 0.06, 0.24, 0.14, t.y + t.h + 0.26, i % 2 ? 0.1 : 0.2, rideau);
    }));
  },

  /* ---------- sols ---------- */
  dalle(f, a, b, c, d, couleur) { f.face([[a, 0, c], [b, 0, c], [b, 0, d], [a, 0, d]], couleur, [a, -1, c]); },
  parquet(f, couleurs, large = 0.42) {
    const { LARGE, FOND, DEVANT } = Pieces;
    for (let x = -LARGE; x < LARGE; x += large) {
      for (let z = FOND - f.alea() * 2; z < DEVANT;) {
        const l = 1.6 + f.alea() * 1.6;
        Pieces.dalle(f, x, Math.min(LARGE, x + large - 0.015), Math.max(FOND, z), Math.min(DEVANT, z + l - 0.015), couleurs[Math.floor(f.alea() * couleurs.length)]);
        z += l;
      }
    }
    Pieces.joint(f, '#3A2417');
  },
  carreaux(f, couleurs, t, joint) {
    const { LARGE, FOND, DEVANT } = Pieces; const n = Math.round((LARGE * 2) / t); const c = (LARGE * 2) / n;
    for (let i = 0; i < n; i += 1) for (let j = 0; FOND + j * c < DEVANT; j += 1) Pieces.dalle(f, -LARGE + i * c, -LARGE + (i + 1) * c - 0.025, FOND + j * c, FOND + (j + 1) * c - 0.025, couleurs[(i + j) % couleurs.length]);
    Pieces.joint(f, joint);
  },
  /* Ce qu'on voit entre les lames. */
  joint(f, couleur) { const { LARGE, FOND, DEVANT } = Pieces; f.boite(0, -0.06, (DEVANT + FOND) / 2, LARGE * 2, 0.05, DEVANT - FOND, couleur); },
  tapis(f, x, z, l, p, tons) { tons.forEach((c, i) => f.boite(x, 0, z, l - i * 0.32, 0.02 + i * 0.006, p - i * 0.32, c)); },

  /* ---------- mobilier ---------- */
  /* Une barre entre deux points, dans n'importe quelle direction. */
  barre(f, a, b, ep, couleur, lueur = 0) {
    const d = M3.unite([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const u = M3.unite(M3.croix(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)); const v = M3.croix(d, u);
    const c = a.map((q, i) => (q + b[i]) / 2); const e = ep / 2;
    const P = (o, s, t) => o.map((q, i) => q + (u[i] * s + v[i] * t) * e);
    const tour = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    tour.forEach(([s, t], i) => { const [q, w] = tour[(i + 1) % 4]; f.face([P(a, s, t), P(a, q, w), P(b, q, w), P(b, s, t)], couleur, c, lueur); });
    for (const o of [a, b]) f.face(tour.map(([s, t]) => P(o, s, t)), couleur, c, lueur);
  },
  table(f, x, z, l, p, h, couleur, pied = couleur) {
    f.boite(x, h - 0.1, z, l, 0.1, p, couleur);
    for (const s of [-1, 1]) for (const t of [-1, 1]) f.boite(x + s * (l / 2 - 0.1), 0, z + t * (p / 2 - 0.1), 0.1, h - 0.1, 0.1, pied);
  },
  chaise(f, x, z, rot, couleur, pied = '#4A4F57') {
    f.dans(x, 0, z, rot, () => {
      f.boite(0, 0.5, 0, 0.56, 0.07, 0.54, couleur); f.boite(0, 0.8, -0.26, 0.56, 0.42, 0.06, couleur);
      for (const s of [-1, 1]) { f.boite(s * 0.23, 0, 0.22, 0.05, 0.5, 0.05, pied); f.boite(s * 0.23, 0, -0.26, 0.05, 0.86, 0.05, pied); }
    });
  },
  fauteuil(f, x, z, rot, couleur, clair) {
    f.dans(x, 0, z, rot, () => {
      for (const s of [-1, 1]) { f.boite(s * 0.62, 0.12, 0, 0.26, 0.72, 1.15, couleur); f.boite(s * 0.62, 0.84, 0, 0.3, 0.09, 1.2, clair); }
      f.boite(0, 0.12, 0, 1.1, 0.3, 1.1, couleur); f.boite(0, 0.42, 0.06, 0.96, 0.2, 0.98, clair);
      f.boite(0, 0.12, -0.52, 1.5, 1.5, 0.26, couleur); f.boite(0, 0.62, -0.36, 0.96, 0.88, 0.14, clair);
      for (const s of [-1, 1]) for (const t of [-1, 1]) f.boite(s * 0.6, 0, t * 0.46, 0.1, 0.12, 0.1, '#4A2E1B');
    });
  },
  plante(f, x, z, e = 1, pot = '#C9744B') {
    f.dans(x, 0, z, 0, () => {
      f.cylindre(0, 0, 0, 0.26, 0.36, 0.56, 10, pot); f.cylindre(0, 0.56, 0, 0.39, 0.39, 0.08, 10, pot);
      const verts = ['#4F9450', '#5FA65A', '#3F8249'];
      for (let i = 0; i < 11; i += 1) {
        const a = i * 2.4; const r = 0.22 + (i % 4) * 0.12; const h = 0.95 + (i % 5) * 0.24;
        Pieces.barre(f, [0, 0.6, 0], [Math.cos(a) * r, h, Math.sin(a) * r], 0.035, '#5B7F45');
        f.boule(Math.cos(a) * r * 1.25, h + 0.06, Math.sin(a) * r * 1.25, 0.25, 0.13, 0.25, verts[i % 3], { n: 6, m: 3, bosse: 0.3 });
      }
    }, e);
  },
  /* Suspension : fil, abat-jour, ampoule. Rend le point lumineux. */
  suspension(f, x, y, z, couleur, r = 0.42) {
    f.boite(x, y + 0.42, z, 0.03, Pieces.HAUT - y - 0.42, 0.03, '#2F3338');
    f.cylindre(x, y, z, r, 0.1, 0.44, 12, couleur); f.boule(x, y + 0.02, z, 0.16, 0.16, 0.16, '#FFE2A0', { lueur: 1, n: 8, m: 4 });
    return [x, y - 0.25, z];
  },
  lustre(f, x, y, z, r, metal) {
    f.boite(x, y, z, 0.05, Pieces.HAUT - y, 0.05, metal); f.boule(x, y, z, 0.18, 0.2, 0.18, metal, { n: 8, m: 4 });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2; const p = [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      Pieces.barre(f, [x, y, z], p, 0.05, metal); f.cylindre(p[0], p[1], p[2], 0.09, 0.07, 0.06, 8, metal);
      f.cylindre(p[0], p[1] + 0.06, p[2], 0.045, 0.045, 0.2, 6, '#FFF4DC', 0.6); f.boule(p[0], p[1] + 0.33, p[2], 0.05, 0.09, 0.05, '#FFD27A', { lueur: 1, n: 6, m: 3 });
    }
    return [x, y + 0.1, z];
  },
  RELIURES: ['#8E3B32', '#2F5D73', '#C08A3E', '#4F6F4A', '#6B4A78', '#D8C7A3', '#A8572F', '#33475B', '#7D2F45', '#5E7F8C'],
  /* Une rangée de livres, le dos vers +z. */
  livres(f, x, y, z, l, haut) {
    let ici = x - l / 2 + 0.03;
    while (ici < x + l / 2 - 0.1) {
      if (f.alea() < 0.05) { ici += 0.12 + f.alea() * 0.2; continue; }
      const e = 0.06 + f.alea() * 0.09; const h = haut * (0.66 + f.alea() * 0.3); const c = Pieces.RELIURES[Math.floor(f.alea() * 10)];
      f.boite(ici + e / 2, y, z, e - 0.008, h, 0.26 + f.alea() * 0.06, c);
      if (f.alea() < 0.4) f.boite(ici + e / 2, y + h * 0.72, z + 0.16, e - 0.012, 0.035, 0.03, '#E3BE6A');
      ici += e;
    }
  },
  /* Bibliothèque adossée au mur ; `remplir(x, y, l, h, rang)` garnit une case. */
  etagere(f, x, l, h, n, couleur, remplir, { fond = '#4A2E1C', p = 0.46, y = 0 } = {}) {
    const pas = (h - 0.12) / n;
    f.boite(x, y, 0.03, l, h, 0.05, fond);
    for (const s of [-1, 1]) f.boite(x + s * (l / 2), y, p / 2, 0.11, h, p, couleur);
    for (let i = 0; i <= n; i += 1) f.boite(x, y + i * pas, p / 2, l, 0.07, p, couleur);
    for (let i = 0; i < n; i += 1) remplir(x, y + i * pas + 0.07, l - 0.12, pas - 0.1, i);
  },
  cadre(f, x, y, l, h, bord, fond) { f.boite(x, y, 0.05, l, h, 0.1, bord); f.boite(x, y + 0.09, 0.08, l - 0.18, h - 0.18, 0.1, fond); },
  horloge(f, x, y, r, bord) {
    f.medaillon(x, y, 0.02, r, 0.12, 20, bord); f.medaillon(x, y, 0.06, r * 0.86, 0.12, 20, '#FBF7EC');
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; f.boite(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7 - 0.02, 0.18, 0.04, 0.04, 0.02, '#3A3F47'); }
    const jour = new Date(); const m = jour.getMinutes() / 60; const t = (jour.getHours() % 12 + m) / 12;
    for (const [q, k, e] of [[t, 0.42, 0.055], [m, 0.64, 0.035]]) { const a = Math.PI / 2 - q * Math.PI * 2; Pieces.barre(f, [x, y, 0.21], [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, 0.21], e, '#23272E'); }
  },
  globe(f, x, y, z, r) {
    f.cylindre(x, y, z, r * 0.6, r * 0.45, 0.08, 10, '#7A5236'); f.boite(x, y + 0.08, z, 0.06, r * 0.5, 0.06, '#C9A24B');
    f.boule(x, y + r * 1.5, z, r, r, r, '#4C8FC7', { n: 12, m: 8 });
    for (const [a, b, q] of [[0.5, 0.3, 0.5], [2.2, -0.2, 0.42], [4, 0.45, 0.46], [5.2, -0.5, 0.34], [1.3, 0.75, 0.32]]) {
      f.boule(x + Math.cos(a) * Math.cos(b) * r * 0.72, y + r * 1.5 + Math.sin(b) * r * 0.72, z + Math.sin(a) * Math.cos(b) * r * 0.72, r * q, r * q, r * q, '#7FB55A', { n: 7, m: 4, bosse: 0.3 });
    }
  },

  /* ---------- les pièces ---------- */
  bibliotheque(f) {
    const P = Pieces; const bois = '#7A4B2A'; const lampes = [];
    const gauche = [{ x: -1.5, y: 1.15, l: 1.9, h: 3.9 }, { x: 2.3, y: 1.15, l: 1.9, h: 3.9 }]; const rond = { x: 0, y: 2.2, l: 2.4, h: 3 };
    P.coque(f, { mur: '#44695E', plafond: '#EADCC2', trous: { gauche, fond: [rond] }, bas: { h: 1.05, couleur: '#6A4025', lisse: '#8A5730' } });
    P.parquet(f, ['#A8744A', '#9C6A41', '#B27F53', '#94623A']);
    for (const t of gauche) P.fenetre(f, 'gauche', t, '#F1E8D6', [2, 4], '#A33F36');
    P.fenetre(f, 'fond', rond, '#F1E8D6', [3, 3]);
    for (let z = -4; z < 7; z += 2.2) f.boite(0, 6.28, z, 11.6, 0.32, 0.34, bois);
    const rayon = (x, y, l, h) => P.livres(f, x, y, 0.24, l, h);
    P.contre(f, 'fond', () => {
      for (const s of [-1, 1]) { P.etagere(f, s * 3.62, 4.1, 5.9, 7, bois, rayon); f.boite(s * 3.62, 5.9, 0.26, 4.4, 0.2, 0.62, '#8F5B33'); }
      P.etagere(f, 0, 2.9, 1.75, 2, bois, rayon);
      P.globe(f, -0.85, 1.8, 0.3, 0.3); f.boite(0.7, 1.8, 0.28, 0.7, 0.12, 0.34, '#8E3B32'); f.boite(0.72, 1.92, 0.28, 0.6, 0.1, 0.32, '#2F5D73');
    });
    P.contre(f, 'droite', () => {
      for (const x of [-3, 0.35, 3.7]) { P.etagere(f, x, 3.2, 5.9, 7, bois, rayon); }
      f.boite(0.4, 5.9, 0.26, 10.2, 0.2, 0.62, '#8F5B33');
      // L'échelle, appuyée sur sa tringle.
      f.boite(0.4, 4.7, 0.6, 9.8, 0.06, 0.06, '#C9A24B');
      for (const s of [-0.3, 0.3]) P.barre(f, [-1.1 + s, 0.02, 1.35], [-1.1 + s, 5, 0.6], 0.08, '#B98553');
      for (let i = 1; i < 11; i += 1) { const t = i / 11; P.barre(f, [-1.4, 5 * t, 1.35 - 0.75 * t], [-0.8, 5 * t, 1.35 - 0.75 * t], 0.055, '#B98553'); }
    });
    // La banquette, sous les fenêtres, et son chat.
    P.contre(f, 'gauche', () => {
      f.boite(0.4, 0, 0.42, 6.6, 0.55, 0.84, bois); f.boite(0.4, 0.55, 0.42, 6.5, 0.16, 0.8, '#C8A15A');
      for (const [x, c] of [[-2.6, '#A33F36'], [-1.9, '#E9DCC0'], [3.3, '#2F5D73']]) f.dans(x, 0.7, 0.2, 0.2, () => f.boite(0, 0, 0, 0.6, 0.5, 0.18, c));
      f.boule(1.1, 0.86, 0.48, 0.42, 0.19, 0.27, '#D98A3D', { n: 10, m: 6 }); f.boule(1.48, 0.92, 0.56, 0.17, 0.15, 0.16, '#D98A3D', { n: 8, m: 5 });
      for (const s of [-1, 1]) f.cylindre(1.5 + s * 0.08, 1.02, 0.55, 0.05, 0, 0.12, 4, '#B96F2B');
      P.barre(f, [0.72, 0.8, 0.56], [1.05, 0.76, 0.8], 0.08, '#B96F2B');
    });
    P.tapis(f, 0.2, 0.6, 6.4, 4.4, ['#7D2F2C', '#C8A15A', '#8E3B32', '#A64A3E']);
    // La table de lecture et sa lampe verte.
    P.table(f, -0.2, -0.6, 3.2, 1.5, 1.05, '#8A5730', '#6A4025');
    f.cylindre(0.9, 1.05, -0.8, 0.17, 0.13, 0.06, 10, '#C9A24B'); f.boite(0.9, 1.1, -0.8, 0.05, 0.5, 0.05, '#C9A24B'); f.boite(0.9, 1.56, -0.8, 0.72, 0.2, 0.28, '#2E8B63', 0.5);
    lampes.push([0.9, 1.45, -0.55]);
    for (const s of [-1, 1]) f.dans(-0.5 + s * 0.23, 1.06, -0.45, 0, () => f.boite(0, 0, 0, 0.44, 0.05, 0.6, '#FBF3DF'));
    [['#2F5D73', 0.1], ['#C08A3E', -0.2], ['#4F6F4A', 0.15]].forEach(([c, a], i) => f.dans(-1.45, 1.05 + i * 0.12, -0.75, a, () => f.boite(0, 0, 0, 0.62, 0.11, 0.46, c)));
    P.fauteuil(f, 3.5, -1.5, -0.7, '#7D3B2E', '#A35240'); P.fauteuil(f, -3.2, -2.6, 0.7, '#3F5E73', '#5B7F96');
    f.cylindre(4.4, 0, -3.2, 0.24, 0.2, 0.05, 10, '#C9A24B'); f.boite(4.4, 0, -3.2, 0.05, 2.5, 0.05, '#C9A24B'); f.cylindre(4.4, 2.3, -3.2, 0.42, 0.26, 0.5, 12, '#F3DDA8', 0.8);
    lampes.push([4.3, 2.2, -2.8]);
    P.plante(f, -4.7, -4.1, 1.25); P.plante(f, 4.6, 1.9, 1.05, '#4F6F8C');
    lampes.push(P.lustre(f, 0, 4.7, -1.4, 1.05, '#C9A24B'));
    return lampes;
  },

  hopital(f) {
    const P = Pieces; const blanc = '#F4F8F9'; const bleu = '#3E8FC9'; const lampes = [];
    const gauche = [{ x: -1.6, y: 1.5, l: 2.6, h: 3 }, { x: 2.1, y: 1.5, l: 2.6, h: 3 }];
    P.coque(f, { mur: '#DCEBEE', plafond: '#F2F6F7', trous: { gauche }, bas: { h: 1.2, couleur: '#9CCBD6', lisse: blanc } });
    P.carreaux(f, ['#E9F0F1', '#DDE8EA'], 1.16, '#C3D0D3');
    for (const t of gauche) P.fenetre(f, 'gauche', t, blanc, [2, 1]);
    // Stores à demi baissés.
    P.contre(f, 'gauche', () => { for (const t of gauche) for (let i = 0; i < 7; i += 1) f.boite(t.x, t.y + t.h - 0.12 - i * 0.15, 0.12, t.l, 0.025, 0.13, '#FFFFFF'); });
    const classeurs = ['#3E8FC9', '#5FB49C', '#E8A24A', '#D96C6C', '#8E7CC3'];
    P.contre(f, 'fond', () => {
      // Le mur d'archives : des dossiers rangés par couleur, des boîtes au-dessus.
      for (const x of [-4.1, 4.1]) {
        P.etagere(f, x, 3, 4.6, 5, blanc, (cx, y, l, h, rang) => {
          if (rang > 3) { for (const s of [-1, 0, 1]) { f.boite(cx + s * 0.92, y, 0.24, 0.8, h * 0.72, 0.36, '#E4D3B2'); f.boite(cx + s * 0.92, y + 0.16, 0.43, 0.34, 0.2, 0.02, '#FFFFFF'); } return; }
          for (let i = 0; i < 17; i += 1) { const c = classeurs[(rang + Math.floor(i / 6) + (x > 0 ? 2 : 0)) % 5]; const px = cx - l / 2 + 0.11 + i * 0.164; f.boite(px, y, 0.24, 0.145, h * 0.86, 0.34, c); f.boite(px, y + h * 0.46, 0.42, 0.08, 0.2, 0.02, '#FFFFFF'); }
        }, { fond: '#C8DBDF' });
      }
      // L'accueil.
      f.boite(0, 0, 1.5, 4.4, 1.15, 0.7, blanc); f.boite(0, 0.35, 1.87, 4.4, 0.24, 0.04, bleu); f.boite(0, 1.15, 1.5, 4.7, 0.09, 0.9, '#C99A66');
      f.boite(-0.9, 1.24, 1.4, 0.36, 0.05, 0.24, '#59636B'); f.boite(-0.9, 1.28, 1.4, 0.06, 0.24, 0.06, '#59636B'); f.boite(-0.9, 1.5, 1.4, 0.95, 0.58, 0.05, '#2B3138'); f.boite(-0.9, 1.54, 1.43, 0.87, 0.5, 0.03, '#A7DCF0', 0.6);
      f.boite(0.8, 1.24, 1.55, 0.5, 0.03, 0.66, '#C99A66'); f.boite(0.8, 1.27, 1.55, 0.42, 0.012, 0.54, '#FFFFFF');
      f.cylindre(1.7, 1.24, 1.5, 0.13, 0.16, 0.3, 8, '#5FB49C'); for (const [a, b] of [[0, 0.5], [2, 0.6], [4, 0.45]]) f.boule(1.7 + Math.cos(a) * 0.12, 1.24 + b, 1.5 + Math.sin(a) * 0.12, 0.12, 0.12, 0.12, '#F2A9C4', { n: 6, m: 4 });
      f.boite(0, 2.5, 0.05, 3.6, 2.2, 0.1, '#C6E2EC'); Monde.croix(f, 0, 3.6, 0.2, 1.5, bleu, 0.5);
    });
    P.contre(f, 'droite', () => {
      // Le lit, son rideau, son moniteur.
      f.boite(-1.6, 0.55, 1.3, 1.5, 0.16, 2.7, '#C5D2D6'); f.boite(-1.6, 0.71, 1.3, 1.4, 0.24, 2.6, '#FFFFFF'); f.boite(-1.6, 0.93, 1.75, 1.46, 0.09, 1.7, '#8FC7DB'); f.boite(-1.6, 0.95, 0.42, 1, 0.16, 0.5, '#F4F8F9');
      for (const s of [-1, 1]) for (const z of [0.2, 2.5]) f.boite(-1.6 + s * 0.65, 0, z, 0.08, 0.55, 0.08, '#8C989E');
      f.boite(-1.6, 0.6, 0.2, 1.5, 1, 0.1, '#C99A66'); f.boite(-1.6, 0.6, 2.7, 1.5, 0.6, 0.08, '#C99A66');
      f.boite(-1.6, 5.1, 3, 3.1, 0.06, 0.06, '#A9B6BB'); for (const x of [-3.1, -0.1]) f.boite(x, 5.1, 1.5, 0.06, 0.06, 3, '#A9B6BB');
      for (let i = 0; i < 9; i += 1) f.boite(-3.1, 0.35, 0.25 + i * 0.2, i % 2 ? 0.08 : 0.18, 4.75, 0.2, '#7FC0CF');
      f.boite(-0.45, 0, 0.45, 0.05, 2.9, 0.05, '#A9B6BB'); f.boite(-0.45, 2.85, 0.45, 0.5, 0.05, 0.05, '#A9B6BB'); f.boite(-0.62, 2.3, 0.45, 0.24, 0.45, 0.1, '#CDEBF4', 0.2);
      f.boite(-1.6, 2.5, 0.2, 1.1, 0.75, 0.2, '#E3EAEC'); f.boite(-1.6, 2.58, 0.26, 0.96, 0.58, 0.12, '#17323B');
      let p = [-2.04, 2.85, 0.35]; for (const [x, y] of [[-1.85, 2.85], [-1.75, 3.05], [-1.62, 2.66], [-1.5, 2.85], [-1.16, 2.85]]) { P.barre(f, p, [x, y, 0.35], 0.035, '#6FF0A8', 1); p = [x, y, 0.35]; }
      // Tableau de vue, puis des chaises d'attente.
      P.cadre(f, 1.6, 2.1, 1.2, 1.9, blanc, '#FFFFFF');
      [0.34, 0.26, 0.19, 0.14, 0.1].reduce((y, t, i) => { for (let k = 0; k <= i; k += 1) f.boite(1.6 + (k - i / 2) * t * 1.25, y - t, 0.19, t * 0.8, t, 0.02, '#2B3138'); return y - t - 0.11; }, 3.75);
      for (let i = 0; i < 3; i += 1) P.chaise(f, 0.9 + i * 0.8, 0.5, 0, '#5FB49C', '#A9B6BB');
      P.horloge(f, 3.4, 4.3, 0.46, bleu);
    });
    P.contre(f, 'gauche', () => {
      f.boite(0.25, 0, 0.4, 2.4, 1, 0.8, blanc); f.boite(0.25, 1, 0.4, 2.5, 0.07, 0.86, '#C99A66');
      for (const s of [-1, 0, 1]) { f.boite(0.25 + s * 0.78, 0.12, 0.81, 0.7, 0.76, 0.03, '#E6EFF1'); f.boite(0.25 + s * 0.78, 0.7, 0.84, 0.24, 0.04, 0.03, '#8C989E'); }
      [['#E8A24A', -0.6], ['#5FB49C', -0.3], ['#D96C6C', 0]].forEach(([c, x]) => { f.cylindre(0.25 + x, 1.07, 0.4, 0.11, 0.11, 0.3, 8, c); f.cylindre(0.25 + x, 1.37, 0.4, 0.12, 0.12, 0.07, 8, '#FFFFFF'); });
      f.boite(1, 1.07, 0.4, 0.5, 0.34, 0.34, '#FFFFFF'); f.boite(1, 1.2, 0.58, 0.2, 0.06, 0.02, '#D96C6C'); f.boite(1, 1.13, 0.58, 0.06, 0.2, 0.02, '#D96C6C');
    });
    P.plante(f, -4.7, 2.4, 1.2, '#FFFFFF'); P.plante(f, -4.9, -3.2, 1.3, '#9CCBD6');
    for (const z of [-3, 0.4]) for (const x of [-2.6, 2.6]) { f.boite(x, 6.5, z, 2.4, 0.08, 1, blanc); f.boite(x, 6.46, z, 2.2, 0.06, 0.8, '#FFFFFF', 0.7); lampes.push([x, 5.7, z]); }
    return lampes;
  },

  ecole(f) {
    const P = Pieces; const bois = '#C08B55'; const lampes = []; const lettres = ['#E5574A', '#F2A33C', '#4F9ED9', '#5FB46A', '#9B72CF'];
    const gauche = [{ x: -1.7, y: 1.55, l: 2.7, h: 3.3 }, { x: 2.1, y: 1.55, l: 2.7, h: 3.3 }];
    P.coque(f, { mur: '#F2DFB4', plafond: '#FBF3E0', trous: { gauche }, bas: { h: 1.25, couleur: '#6FA08E', lisse: '#F7EBD0' } });
    P.parquet(f, ['#CF9E68', '#C7945C', '#D8AA76', '#BF8C55'], 0.5);
    for (const t of gauche) P.fenetre(f, 'gauche', t, '#FFFFFF', [3, 3]);
    P.contre(f, 'fond', () => {
      f.boite(0, 1.75, 0.06, 7.6, 2.9, 0.12, '#9C6A3C'); f.boite(0, 1.88, 0.1, 7.34, 2.64, 0.1, '#2F5B4C'); f.boite(0, 1.68, 0.22, 7.4, 0.07, 0.24, '#9C6A3C');
      // À la craie : une maison, un soleil, des lettres.
      const craie = (pts, c = '#EDF3EA') => pts.slice(1).forEach((q, i) => P.barre(f, [...pts[i], 0.165], [...q, 0.165], 0.045, c));
      craie([[-3.2, 2.2], [-3.2, 3], [-2.6, 3.5], [-2, 3], [-2, 2.2], [-3.2, 2.2]]); craie([[-2.75, 2.2], [-2.75, 2.65], [-2.45, 2.65], [-2.45, 2.2]], '#F2C14E');
      for (let i = 0; i < 8; i += 1) { const a = (i / 8) * 6.2832; craie([[-1.2 + Math.cos(a) * 0.22, 3.8 + Math.sin(a) * 0.22], [-1.2 + Math.cos(a) * 0.38, 3.8 + Math.sin(a) * 0.38]], '#F2C14E'); }
      craie([[1.4, 3], [1.65, 3.7], [1.9, 3]]); craie([[1.5, 3.25], [1.8, 3.25]]); craie([[2.2, 3], [2.2, 3.7], [2.45, 3.55], [2.2, 3.36], [2.5, 3.18], [2.2, 3]]); craie([[3.1, 3.6], [2.85, 3.62], [2.8, 3.1], [3.1, 3.05]]);
      craie([[1.4, 2.5], [3.1, 2.5]], '#F2A9C4');
      P.horloge(f, 0, 5.5, 0.52, '#9C6A3C');

      for (let i = 0; i < 12; i += 1) if (i < 5 || i > 6) f.boite(-4.95 + i * 0.9, 5.05, 0.04, 0.62, 0.72, 0.05, lettres[i % 5]);
      for (const s of [-1, 1]) P.etagere(f, s * 4.85, 1.7, 2.9, 4, bois, (x, y, l, h) => P.livres(f, x, y, 0.22, l, h), { fond: '#9C6A3C' });
      P.globe(f, 4.85, 2.92, 0.25, 0.36);
    });
    // Le bureau du maître.
    P.table(f, -1.6, -3.1, 2.3, 1, 1.05, '#9C6A3C'); f.boite(-1.6, 0.35, -2.66, 2, 0.6, 0.05, '#AF7A47');
    f.cylindre(-0.8, 1.05, -3.1, 0.13, 0.13, 0.26, 8, '#4F9ED9'); for (const [a, c] of [[-0.05, '#F2A33C'], [0.03, '#E5574A'], [0.07, '#5FB46A']]) P.barre(f, [-0.8 + a, 1.2, -3.1], [-0.8 + a * 2.4, 1.6, -3.05], 0.035, c);
    f.boule(-2.4, 1.18, -3, 0.13, 0.13, 0.13, '#D9382F', { n: 8, m: 5 });
    [['#E5574A', 0.1], ['#4F9ED9', -0.12], ['#F2A33C', 0.05]].forEach(([c, a], i) => f.dans(-1.6, 1.05 + i * 0.1, -3.1, a, () => f.boite(0, 0, 0, 0.6, 0.09, 0.44, c)));
    P.contre(f, 'droite', () => {
      // La carte du monde.
      P.cadre(f, -1.5, 2.3, 4.4, 2.7, '#9C6A3C', '#A9D8EA');
      for (const [x, y, l, h, c] of [[-2.95, 4.15, 0.62, 0.36, 0], [-2.7, 3.8, 0.4, 0.3, 0], [-2.3, 4.55, 0.26, 0.17, 2], [-2.45, 3.1, 0.34, 0.4, 1], [-2.5, 2.8, 0.17, 0.3, 1],
        [-1.4, 4.2, 0.36, 0.26, 2], [-1.3, 3.55, 0.46, 0.34, 1], [-1.15, 3.1, 0.26, 0.42, 1], [-0.5, 4.2, 0.85, 0.4, 0], [-0.3, 3.75, 0.5, 0.3, 0], [-0.15, 3.35, 0.16, 0.22, 2], [0.25, 2.95, 0.36, 0.22, 1]]) {
        f.boule(x, y, 0.18, l, h, 0.035, ['#7DB56A', '#E9C46A', '#94C480'][c], { n: 9, m: 6, bosse: 0.35 });
      }
      // Les patères et les cartables.
      f.boite(3, 2.2, 0.06, 3, 0.16, 0.1, '#9C6A3C');
      ['#E5574A', '#4F9ED9', '#F2A33C'].forEach((c, i) => { const x = 2 + i; f.boite(x, 2.2, 0.16, 0.06, 0.06, 0.16, '#4A4F57'); f.boite(x, 1.35, 0.26, 0.6, 0.72, 0.28, c); f.boite(x, 1.42, 0.42, 0.42, 0.3, 0.08, '#FFF2D8'); P.barre(f, [x - 0.15, 2.05, 0.2], [x, 2.24, 0.2], 0.04, c); P.barre(f, [x + 0.15, 2.05, 0.2], [x, 2.24, 0.2], 0.04, c); });
      P.etagere(f, -1.5, 4.2, 1.5, 2, bois, (x, y, l, h, rang) => { if (rang) P.livres(f, x, y, 0.22, l, h); else for (let i = 0; i < 4; i += 1) f.boite(x - l / 2 + l * ((i + 0.5) / 4), y, 0.24, l / 4 - 0.14, h * 0.8, 0.36, ['#E5574A', '#4F9ED9', '#5FB46A', '#F2A33C'][i]); }, { fond: '#9C6A3C' });
    });
    P.contre(f, 'gauche', () => { f.boite(0.2, 0, 0.3, 6.8, 0.75, 0.6, bois); [-2.6, -1.8, 0.4, 2.6].forEach((x, i) => { f.cylindre(x, 0.75, 0.3, 0.13, 0.18, 0.28, 8, ['#E5574A', '#F2A33C', '#4F9ED9', '#C9744B'][i]); f.boule(x, 1.2, 0.3, 0.26, 0.24, 0.26, '#5FA65A', { bosse: 0.4, n: 7, m: 4 }); }); });
    // Les pupitres.
    for (const z of [-0.9, 1.5]) for (const x of [-3.5, -1.2, 1.2, 3.5]) {
      P.table(f, x, z, 1.5, 0.85, 0.95, '#D8AA76', '#59636B'); f.boite(x, 0.68, z, 1.3, 0.04, 0.7, '#B5814C');
      f.dans(x - 0.3, 0.95, z, 0.15, () => { f.boite(0, 0, 0, 0.5, 0.03, 0.4, ['#4F9ED9', '#E5574A', '#5FB46A'][Math.floor(f.alea() * 3)]); f.boite(0.02, 0.03, 0, 0.44, 0.02, 0.36, '#FFFFFF'); });
      P.chaise(f, x, z + 0.85, Math.PI, ['#E5574A', '#4F9ED9', '#F2A33C', '#5FB46A'][Math.floor(f.alea() * 4)]);
    }
    // Les fanions, d'un mur à l'autre.
    for (let i = 0; i < 22; i += 1) {
      const pt = (q) => [-5.7 + q * (11.4 / 22), 6.2 - Math.sin((q / 22) * Math.PI) * 0.8, 0.6]; const a = pt(i); const b = pt(i + 1);
      P.barre(f, a, b, 0.025, '#8C7A5A'); f.face([a, b, [(a[0] + b[0]) / 2, a[1] - 0.46, 0.6]], lettres[i % 5], [a[0], a[1], -0.4]);
    }
    for (const x of [-2.9, 2.9]) lampes.push(P.suspension(f, x, 4.6, -1.4, '#F7F3E8', 0.5));
    return lampes;
  },

  atelier(f) {
    const P = Pieces; const fer = '#3E454D'; const lampes = [];
    const gauche = [{ x: -1.6, y: 1.7, l: 2.8, h: 3.2 }, { x: 2.2, y: 1.7, l: 2.8, h: 3.2 }]; const verriere = { x: 0, y: 2.7, l: 6.6, h: 2.9 };
    P.coque(f, { mur: '#C9B79A', fond: '#A65A42', plafond: '#8A6A4A', trous: { gauche, fond: [verriere] } });
    P.parquet(f, ['#8D7355', '#83694C', '#977C5D', '#7A6146'], 0.62);
    for (const t of gauche) P.fenetre(f, 'gauche', t, fer, [4, 4]);
    P.fenetre(f, 'fond', verriere, fer, [7, 3]);
    P.contre(f, 'fond', () => {
      // Quelques briques plus claires ou plus sombres suffisent à dire le mur.
      for (let i = 0; i < 150; i += 1) { const r = Math.floor(f.alea() * 26); const x = -5.7 + Math.floor(f.alea() * 22) * 0.52 + (r % 2) * 0.26; const y = r * 0.25; if (!(Math.abs(x) < 3.7 && y > 2.3 && y < 5.9)) f.boite(x, y, 0.01, 0.48, 0.21, 0.04, ['#B56A50', '#96503A', '#BE7759'][i % 3]); }
      // Le grand établi.
      f.boite(0, 1.02, 0.75, 7.4, 0.16, 1.3, '#C79A63'); f.boite(0, 0.25, 0.7, 7, 0.07, 1.1, '#A67C4C');
      for (const x of [-3.5, -1.2, 1.2, 3.5]) for (const z of [0.25, 1.25]) f.boite(x, 0, z, 0.16, 1.02, 0.16, '#8A6238');
      ['#D9534F', '#4F8FC9', '#E8B33A', '#5FA068'].forEach((c, i) => { f.cylindre(-3 + i * 0.52, 0.32, 0.7, 0.2, 0.2, 0.42, 10, '#C9CFD4'); f.cylindre(-3 + i * 0.52, 0.42, 0.7, 0.208, 0.208, 0.2, 10, c); });
      f.boite(1.9, 0.32, 0.7, 1.5, 0.46, 0.7, '#B98553'); f.boite(0.2, 0.32, 0.7, 1, 0.4, 0.6, '#6B7A86');
      f.boite(3, 1.18, 1.05, 0.5, 0.34, 0.4, '#4C6A86'); f.boite(3, 1.5, 1.05, 0.56, 0.1, 0.6, '#3B5269'); P.barre(f, [2.75, 1.36, 1.4], [3.25, 1.36, 1.4], 0.05, '#C9CFD4');
      f.boite(-2.5, 1.18, 0.7, 1.1, 0.5, 0.5, '#C6402F'); f.boite(-2.5, 1.68, 0.7, 0.5, 0.05, 0.06, '#2F3338'); for (const s of [-1, 1]) f.boite(-2.5 + s * 0.22, 1.62, 0.7, 0.05, 0.1, 0.05, '#2F3338');
      // Une maquette du village, en cours.
      for (const [x, c, h] of [[0.1, '#E9DCC0', 0.4], [0.75, '#D9B98C', 0.3], [-0.5, '#D9B98C', 0.34]]) { f.boite(x, 1.18, 0.8, 0.46, h, 0.4, c); f.toit(x, 1.18 + h, 0.8, 0.54, 0.24, 0.5, '#A65A42', c); }
    });
    P.contre(f, 'droite', () => {
      // Le panneau à outils.
      f.boite(-0.9, 1.9, 0.05, 5.6, 3, 0.1, '#D8BF93'); f.boite(-0.9, 1.85, 0.08, 5.8, 0.1, 0.14, '#8A6238'); f.boite(-0.9, 4.88, 0.08, 5.8, 0.1, 0.14, '#8A6238');
      const z = 0.17; const bois = '#B5702F'; const acier = '#B9C2C9';
      const marteau = (x, y) => { P.barre(f, [x, y, z], [x, y - 1.05, z], 0.09, bois); f.boite(x + 0.04, y - 0.08, z, 0.46, 0.2, 0.16, '#59636B'); };
      const cle = (x, y, l) => { P.barre(f, [x, y, z], [x, y - l, z], 0.09, acier); f.medaillon(x, y, 0.12, 0.14, 0.09, 8, acier); f.medaillon(x, y - l, 0.12, 0.11, 0.09, 8, acier); };
      const tournevis = (x, y, c) => { f.boite(x, y - 0.4, z, 0.13, 0.42, 0.13, c); P.barre(f, [x, y - 0.4, z], [x, y - 0.95, z], 0.045, acier); };
      marteau(-3.2, 4.6); marteau(-2.6, 4.6); [0.95, 0.82, 0.7, 0.58].forEach((l, i) => cle(-1.95 + i * 0.36, 4.55, l)); ['#D9534F', '#4F8FC9', '#E8B33A', '#5FA068'].forEach((c, i) => tournevis(-0.35 + i * 0.3, 4.6, c));
      // La scie, l'équerre, le mètre.
      f.face([[-3.3, 2.9, z], [-1.5, 2.55, z], [-1.5, 2.45, z], [-3.3, 2.3, z]], acier, [-2.4, 2.6, 0]); f.boite(-3.42, 2.2, z, 0.34, 0.75, 0.1, bois);
      P.barre(f, [-0.9, 3.2, z], [-0.9, 2.2, z], 0.12, bois); P.barre(f, [-0.9, 2.22, z], [0, 2.22, z], 0.1, acier); f.medaillon(0.75, 2.7, 0.1, 0.27, 0.16, 12, '#E8B33A'); f.medaillon(1.4, 4.1, 0.1, 0.36, 0.1, 16, '#59636B'); f.medaillon(1.4, 4.1, 0.14, 0.25, 0.1, 16, '#D8BF93');
      f.boite(-0.9, 0, 0.45, 5.6, 1, 0.9, '#8A6238'); f.boite(-0.9, 1, 0.45, 5.8, 0.12, 1, '#C79A63');
      for (let i = 0; i < 5; i += 1) for (const y of [0.1, 0.55]) { f.boite(-3.1 + i * 1.1, y, 0.92, 0.98, 0.38, 0.04, '#A67C4C'); f.boite(-3.1 + i * 1.1, y + 0.16, 0.96, 0.26, 0.05, 0.04, fer); }
      f.boite(-2.6, 1.12, 0.45, 1.2, 0.07, 0.3, '#E2C08F'); f.boite(-0.6, 1.12, 0.5, 0.7, 0.34, 0.3, '#4F8FC9');
      f.cylindre(0.7, 1.12, 0.45, 0.14, 0.14, 0.3, 8, '#C9CFD4'); for (const [a, c] of [[-0.06, bois], [0.02, '#5FA068'], [0.08, bois]]) P.barre(f, [0.7 + a, 1.3, 0.45], [0.7 + a * 2.5, 1.8, 0.45], 0.05, c);
      // Un vélo en réparation, contre le mur.
      f.dans(4.1, 0, 0.7, 0, () => {
        for (const s of [-0.85, 0.85]) { f.medaillon(s, 0.62, -0.03, 0.62, 0.06, 18, '#2F3338'); f.medaillon(s, 0.62, -0.05, 0.53, 0.1, 18, '#C9B79A'); f.medaillon(s, 0.62, -0.07, 0.07, 0.14, 8, acier); }
        const [A, B, C, D, E] = [[-0.85, 0.62, 0], [-0.1, 0.6, 0], [-0.32, 1.3, 0], [0.6, 1.32, 0], [0.85, 0.62, 0]];
        for (const [p, q] of [[A, B], [A, C], [B, C], [C, D], [B, D], [D, E]]) P.barre(f, p, q, 0.07, '#2E9E83');
        f.boite(-0.36, 1.36, 0, 0.42, 0.08, 0.2, '#2F3338'); P.barre(f, D, [0.55, 1.58, 0], 0.05, acier); P.barre(f, [0.55, 1.58, -0.3], [0.55, 1.58, 0.3], 0.05, '#2F3338');
      });
    });
    P.contre(f, 'gauche', () => {
      // Les planches, debout dans leur râtelier.
      ['#D9B27A', '#C79A63', '#E2C08F', '#B5814C', '#D2A56C'].forEach((c, i) => P.barre(f, [3.75 + i * 0.2, 0, 0.75], [3.85 + i * 0.2, 3.9 + (i % 3) * 0.5, 0.14], 0.15, c));
      f.boite(0.3, 0, 0.45, 5.6, 0.95, 0.9, '#7D8A94'); f.boite(0.3, 0.95, 0.45, 5.8, 0.1, 1, '#C79A63'); for (const x of [-1.6, 0.3, 2.2]) { f.boite(x, 0.1, 0.92, 1.7, 0.72, 0.03, '#8E9BA5'); f.boite(x, 0.66, 0.95, 0.5, 0.05, 0.04, fer); }
      f.boite(-1.4, 1.05, 0.45, 0.9, 0.4, 0.6, '#E8B33A'); f.boite(-1.4, 1.45, 0.4, 0.36, 0.3, 0.36, '#3B4048'); f.boite(1.4, 1.05, 0.45, 1.3, 0.05, 0.7, '#6FA8D6'); f.boite(1.4, 1.1, 0.45, 1.1, 0.012, 0.56, '#A8CFEA');
    });
    // Un voilier sur ses tréteaux.
    f.dans(2.1, 0, -0.2, -0.35, () => {
      for (const x of [-0.9, 0.9]) { f.boite(x, 0.76, 0, 0.12, 0.1, 1, '#A67C4C'); for (const s of [-1, 1]) P.barre(f, [x, 0.78, s * 0.3], [x, 0, s * 0.5], 0.08, '#A67C4C'); }
      const c = [0, 1.15, 0]; const pont = [[-1.4, 1.4, 0.34], [0.5, 1.4, 0.42], [1.7, 1.48, 0], [0.5, 1.4, -0.42], [-1.4, 1.4, -0.34]]; const quille = [[-1.2, 0.88, 0.1], [0.4, 0.86, 0.12], [1.2, 0.98, 0], [0.4, 0.86, -0.12], [-1.2, 0.88, -0.1]];
      pont.forEach((q, i) => { const j = (i + 1) % 5; f.face([q, pont[j], quille[j], quille[i]], i % 2 ? '#D9B27A' : '#C99A5E', c); }); f.face(pont, '#E2C08F', c); f.face(quille, '#A67C4C', c);
      f.boite(0.1, 1.4, 0, 0.07, 2.3, 0.07, '#8A6238'); f.face([[0.02, 3.6, 0], [0.02, 1.65, 0], [-1.2, 1.7, 0.1]], '#FBF3DF', [0, 2, -1]); f.face([[0.2, 3.4, 0], [0.2, 1.7, 0], [1.4, 1.6, 0.06]], '#E9775F', [0, 2, -1]);
    });
    f.cylindre(-1.7, 0.72, 0.2, 0.32, 0.32, 0.09, 12, '#C6402F'); for (const [x, z] of [[-0.22, -0.2], [0.22, -0.2], [0, 0.26]]) P.barre(f, [-1.7 + x * 0.6, 0.72, 0.2 + z * 0.6], [-1.7 + x * 1.5, 0, 0.2 + z * 1.5], 0.06, fer);
    for (let i = 0; i < 40; i += 1) f.dans(0.4 + f.alea() * 3.6, 0.005, -1.3 + f.alea() * 2.6, f.alea() * 6, () => f.boite(0, 0, 0, 0.13, 0.02, 0.05, '#E8CB97'));
    // La charpente.
    for (const z of [-3.6, -0.2, 3.2]) { f.boite(0, 5.75, z, 11.6, 0.3, 0.3, '#6A4A2E'); f.boite(0, 6.05, z, 0.26, 0.55, 0.26, '#6A4A2E'); for (const s of [-1, 1]) P.barre(f, [s * 5.7, 4.7, z], [s * 4.6, 5.8, z], 0.2, '#6A4A2E'); }
    for (const [x, z] of [[-3.1, -2.4], [0, -2.4], [3.1, -2.4], [3.4, 0.9]]) lampes.push(P.suspension(f, x, 4.35, z, '#2E6E62', 0.46));
    return lampes;
  },

  gare(f) {
    const P = Pieces; const fer = '#2F5D62'; const bois = '#8A5B34'; const laiton = '#D3A648'; const lampes = [];
    const gauche = [{ x: -1.7, y: 1.5, l: 2.5, h: 3.7 }, { x: 2.1, y: 1.5, l: 2.5, h: 3.7 }]; const fond = [{ x: -3.7, y: 1.2, l: 3, h: 3.5 }, { x: 3.7, y: 1.2, l: 3, h: 3.5 }];
    P.coque(f, { mur: '#EBDDBE', plafond: '#C9DADA', trous: { gauche, fond }, bas: { h: 1, couleur: '#3E7C7F', lisse: '#D9C48F' } });
    P.carreaux(f, ['#EFE6D3', '#B9CBC6'], 0.97, '#9AA8A2');
    for (const t of gauche) P.fenetre(f, 'gauche', t, fer, [3, 4]);
    for (const t of fond) P.fenetre(f, 'fond', t, fer, [3, 4]);
    // Le train attend derrière les vitres.
    f.boite(0, 0, -7.6, 26, 0.5, 2.6, '#B9B2A4');
    for (const [x, c] of [[-5.6, '#2F6E8E'], [1, '#2F6E8E'], [7.6, '#C6503F']]) {
      f.boite(x, 0.8, -8.6, 6.2, 3, 2, c); f.boite(x, 3.8, -8.6, 6.3, 0.24, 2.1, '#E9EEF0'); f.boite(x, 1.55, -7.58, 6.2, 0.16, 0.05, '#F2D06B');
      for (let i = 0; i < 5; i += 1) f.boite(x - 2.4 + i * 1.2, 2.1, -7.58, 0.85, 1.05, 0.06, '#FFE3A3', 0.75);
    }
    P.contre(f, 'fond', () => {
      // Le tableau des départs, ses lignes à palettes.
      f.boite(0, 1.7, 0.14, 3.5, 2.7, 0.28, '#22303A'); f.boite(0, 4.4, 0.16, 3.7, 0.12, 0.36, laiton); f.boite(0, 1.62, 0.16, 3.7, 0.1, 0.36, laiton);
      for (let i = 0; i < 7; i += 1) {
        const y = 4 - i * 0.35; f.boite(-1.4, y, 0.3, 0.42, 0.2, 0.03, '#F2C14E', 0.35); f.boite(-0.2 - (i % 3) * 0.12, y, 0.3, 1.5 - (i % 3) * 0.24, 0.2, 0.03, '#EAF0F2', 0.25); f.boite(1.35, y, 0.3, 0.36, 0.2, 0.03, i === 1 ? '#7FD18A' : '#EAF0F2', 0.3);
      }
      f.boite(0, 6.1, 0.3, 0.1, 0.5, 0.1, fer); P.horloge(f, 0, 5.45, 0.62, fer);
    });
    P.contre(f, 'droite', () => {
      // Les guichets.
      f.boite(-1.7, 0, 0.55, 5.4, 1.15, 1.1, bois); f.boite(-1.7, 1.15, 0.55, 5.6, 0.12, 1.3, '#EFE6D3'); f.boite(-1.7, 1.27, 0.2, 5.4, 3, 0.4, bois); f.boite(-1.7, 4.27, 0.3, 5.7, 0.2, 0.8, '#6E4526');
      for (const x of [-3.4, -1.7, 0]) {
        f.boite(x, 0.18, 1.12, 1.4, 0.8, 0.04, '#A06C40'); f.boite(x, 1.5, 0.42, 1.3, 1.9, 0.06, '#FFE0A0', 0.6);
        for (let i = 0; i < 6; i += 1) f.boite(x - 0.55 + i * 0.22, 1.9, 0.48, 0.035, 1.5, 0.035, laiton); f.boite(x, 1.86, 0.48, 1.3, 0.05, 0.05, laiton); f.boite(x, 3.55, 0.44, 1.2, 0.36, 0.06, fer); f.boite(x, 3.67, 0.48, 0.8, 0.12, 0.04, '#F7F3E8');
      }
      lampes.push([4.9, 2.6, -2.6]);
      // Une affiche de voyage : la mer, un cap, un soleil.
      P.cadre(f, 3.1, 1.9, 2, 2.9, laiton, '#F6C98A');
      f.boite(3.1, 1.9, 0.12, 1.96, 1.1, 0.06, '#3B8FB0'); f.medaillon(3.5, 3.9, 0.13, 0.36, 0.06, 18, '#E9604A'); f.face([[2.12, 3, 0.2], [3.2, 3, 0.2], [2.12, 4.1, 0.2]], '#3E7C5A', [2.5, 3.3, 0]); f.face([[2.9, 2.35, 0.21], [3.5, 2.35, 0.21], [3.2, 3.1, 0.21]], '#FFF6E0', [3.2, 2.6, 0]);
    });
    P.contre(f, 'gauche', () => {
      // La banquette et les bagages.
      for (const x of [-1.7, 2.1]) { f.boite(x, 0.42, 0.55, 2.8, 0.12, 0.8, '#A8713F'); f.boite(x, 0.56, 0.2, 2.8, 0.75, 0.1, '#A8713F'); for (const s of [-1.3, 1.3]) { f.boite(x + s, 0, 0.55, 0.1, 0.85, 0.75, fer); } }
      f.boite(0.2, 0, 0.7, 0.8, 1, 0.5, '#C6503F'); f.boite(0.2, 1, 0.7, 0.3, 0.12, 0.1, '#2F3338'); f.boite(2.3, 0.54, 0.6, 0.8, 0.5, 0.36, '#D8A24A');
    });
    // Le chariot du porteur, chargé.
    f.dans(-3.2, 0, -0.9, 0.5, () => {
      f.boite(0, 0.34, 0, 2, 0.1, 1.1, laiton); for (const x of [-0.7, 0.7]) for (const z of [-0.4, 0.4]) f.boule(x, 0.17, z, 0.17, 0.17, 0.07, '#2F3338', { n: 8, m: 5 });
      for (const s of [-0.95, 0.95]) for (const z of [-0.5, 0.5]) f.boite(s, 0.44, z, 0.06, 1.9, 0.06, laiton); for (const z of [-0.5, 0.5]) f.boite(0, 2.3, z, 1.96, 0.06, 0.06, laiton);
      const malle = (x, y, l, h, p, c) => { f.boite(x, y, 0, l, h, p, c); for (const s of [-0.3, 0.3]) f.boite(x + s * l, y, 0, 0.08, h + 0.02, p + 0.03, '#E9D9B0'); f.boite(x, y + h * 0.4, p / 2 + 0.02, 0.16, 0.14, 0.05, laiton); };
      malle(-0.05, 0.44, 1.7, 0.62, 0.86, '#7A4B2B'); malle(-0.25, 1.06, 1.1, 0.44, 0.7, '#3E7C7F'); malle(0.1, 1.5, 0.8, 0.36, 0.56, '#D07A45');
    });
    f.dans(3, 0, 0.4, -0.35, () => { f.boite(0, 0.12, 0, 0.9, 1.3, 0.5, '#E0B04A'); f.boite(0, 1.42, -0.1, 0.42, 0.5, 0.05, '#59636B'); for (const s of [-0.3, 0.3]) f.boite(s, 0.12, 0.27, 0.06, 1.3, 0.04, '#B9862F'); for (const s of [-0.36, 0.36]) f.boite(s, 0, 0, 0.1, 0.12, 0.3, '#2F3338'); f.boite(0.55, 0, 0.5, 0.6, 0.8, 0.36, '#4C6A86'); });
    P.plante(f, -4.8, -4, 1.25, fer); P.plante(f, 4.8, -4, 1.25, fer);
    // La charpente de fer, sous la verrière.
    for (const z of [-3.8, -1, 1.8, 4.6]) {
      f.boite(0, 6.2, z, 11.6, 0.14, 0.14, fer);
      let avant = null; for (let i = 0; i <= 10; i += 1) { const a = Math.PI - (i / 10) * Math.PI; const q = [Math.cos(a) * 5.82, 4.9 + Math.sin(a) * 1.25, z]; if (avant) P.barre(f, avant, q, 0.13, fer); if (i > 0 && i < 10) P.barre(f, q, [q[0], 6.2, z], 0.05, fer); avant = q; }
    }
    lampes.push(P.suspension(f, -2.7, 4.3, 0.2, fer, 0.5), P.suspension(f, 2.7, 4.3, 0.2, fer, 0.5));
    return lampes;
  },

  banque(f) {
    const P = Pieces; const marbre = '#EFE8DA'; const or = '#D9A93F'; const lampes = [];
    const gauche = [{ x: -1.8, y: 1.6, l: 1.7, h: 3.7 }, { x: 2.1, y: 1.6, l: 1.7, h: 3.7 }];
    P.coque(f, { mur: '#E6DCC8', plafond: '#F6F0E2', trous: { gauche }, bas: { h: 1.1, couleur: '#2F5148', lisse: '#D9C48F' } });
    P.carreaux(f, ['#F0E9DB', '#3A5A52'], 1.16, '#B9A675');
    for (const t of gauche) P.fenetre(f, 'gauche', t, '#D9C48F', [2, 5]);
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) { const x = -4.35 + i * 2.9; const z = -3.5 + j * 3; f.boite(x, 6.42, z, 2.5, 0.18, 2.6, '#E3D3AC'); f.boite(x, 6.38, z, 2, 0.14, 2.1, '#F6F0E2'); }
    P.contre(f, 'fond', () => {
      // La porte du coffre.
      f.boite(0, 0, 0.12, 4.9, 5.3, 0.24, '#D3C6A8'); f.medaillon(0, 2.75, 0.2, 2.2, 0.22, 28, '#6F7A82'); f.medaillon(0, 2.75, 0.38, 1.94, 0.24, 28, '#A9B3BA'); f.medaillon(0, 2.75, 0.58, 1.5, 0.12, 28, '#8D989F');
      for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2; f.medaillon(Math.cos(a) * 1.72, 2.75 + Math.sin(a) * 1.72, 0.6, 0.1, 0.08, 8, or); }
      f.medaillon(0, 2.75, 0.68, 0.5, 0.14, 16, or); for (let i = 0; i < 5; i += 1) { const a = (i / 5) * Math.PI * 2 + 0.3; const q = [Math.cos(a) * 1.05, 2.75 + Math.sin(a) * 1.05, 0.95]; P.barre(f, [0, 2.75, 0.9], q, 0.1, or); f.boule(...q, 0.14, 0.14, 0.14, '#F1CB6A', { n: 8, m: 5 }); }
      f.medaillon(0, 2.75, 0.84, 0.22, 0.16, 12, '#F1CB6A');
      // Les guichets, de part et d'autre.
      for (const s of [-1, 1]) f.dans(s * 4.1, 0, 0, 0, () => {
        f.boite(0, 0, 1.3, 3, 1.25, 0.7, '#5A3A24'); f.boite(0, 1.25, 1.3, 3.2, 0.12, 0.95, marbre); for (const x of [-0.95, 0, 0.95]) f.boite(x, 0.2, 1.67, 0.8, 0.85, 0.04, '#74492C');
        f.boite(0, 3.1, 1.25, 3.1, 0.3, 0.3, '#5A3A24'); f.boite(0, 3.4, 1.25, 3.3, 0.12, 0.44, or); for (const x of [-1.45, 0, 1.45]) f.boite(x, 1.37, 1.25, 0.13, 1.75, 0.13, or);
        for (let i = 1; i < 14; i += 1) if (i !== 7) f.boite(-1.45 + i * (2.9 / 14), 1.9, 1.25, 0.035, 1.2, 0.035, or); f.boite(0, 1.88, 1.25, 2.9, 0.05, 0.06, or);
        f.boite(s * 0.72, 1.37, 1.4, 0.05, 0.4, 0.05, or); f.boite(s * 0.72, 1.74, 1.45, 0.5, 0.15, 0.24, '#2E8B63', 0.5);
      });
      for (const s of [-1, 1]) lampes.push([s * 4.4, 1.9, -3.3]);
    });
    // Les colonnes.
    const colonne = (x, z) => { f.boite(x, 0, z, 1, 0.28, 1, '#D9C48F'); f.cylindre(x, 0.28, z, 0.42, 0.36, 5.3, 14, marbre); f.cylindre(x, 5.5, z, 0.38, 0.5, 0.24, 14, or); f.boite(x, 5.74, z, 1.1, 0.86, 1.1, marbre); };
    for (const s of [-1, 1]) for (const z of [-2, 1.4]) colonne(s * 4.75, z);
    P.contre(f, 'droite', () => {
      P.cadre(f, 0.1, 2.1, 2.2, 2.9, or, '#35564D'); f.boule(0.1, 3.75, 0.16, 0.36, 0.44, 0.08, '#E9C39B', { n: 10, m: 6 }); f.boite(0.1, 2.3, 0.16, 1.15, 1, 0.08, '#2B3138'); f.boite(0.1, 2.75, 0.2, 0.2, 0.55, 0.06, '#FFFFFF');
      f.boite(0.1, 0, 0.42, 2, 0.6, 0.8, '#5A3A24'); f.boite(0.1, 0.6, 0.42, 1.96, 0.16, 0.8, '#2F6B58'); f.boite(0.1, 0.6, 0.1, 1.96, 0.9, 0.16, '#2F6B58');
    });
    // Des lingots, des pièces.
    const lingot = (x, y, z) => { const c = [x, y + 0.08, z]; const p = (e, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [x + i * 0.3 * e, y + h, z + k * 0.14 * e]); const [b, t] = [p(1, 0), p(0.8, 0.17)]; f.face(t, '#F3CF63', c); b.forEach((q, i) => f.face([q, b[(i + 1) % 4], t[(i + 1) % 4], t[i]], '#E0AE3C', c)); };
    P.table(f, -2.9, -1.4, 1.9, 1, 0.72, '#5A3A24'); for (let y = 0; y < 3; y += 1) for (let i = 0; i < 3 - y; i += 1) for (const k of [0, 1]) lingot(-2.9 - (2 - y) * 0.32 + i * 0.64, 0.72 + y * 0.175, -1.55 + k * 0.32);
    P.table(f, 2.9, -1.4, 1.9, 1, 0.72, '#5A3A24'); [[2.3, 5], [2.65, 8], [3, 4], [3.35, 10], [2.5, 3], [3.2, 6]].forEach(([x, n], i) => { for (let k = 0; k < n; k += 1) f.cylindre(x, 0.72 + k * 0.055, -1.6 + (i > 3 ? 0.4 : 0), 0.15, 0.15, 0.046, 12, k % 2 ? or : '#EBC25A'); });
    P.tapis(f, 0, 1.4, 2.6, 11, ['#7D2A2F', or, '#97343A']);
    for (const s of [-1, 1]) { [-1.6, 0.4, 2.4].forEach((z, i, t) => { f.cylindre(s * 1.75, 0, z, 0.2, 0.16, 0.05, 10, or); f.boite(s * 1.75, 0, z, 0.06, 1, 0.06, or); f.boule(s * 1.75, 1.04, z, 0.09, 0.09, 0.09, or, { n: 8, m: 4 }); if (i) for (let k = 0; k < 6; k += 1) { const q = (j) => [s * 1.75, 0.92 - Math.sin((j / 6) * Math.PI) * 0.3, t[i - 1] + (2 * j) / 6]; P.barre(f, q(k), q(k + 1), 0.07, '#97343A'); } }); P.plante(f, s * 4.6, -0.4, 1.1, '#D9C48F'); }
    lampes.push(P.lustre(f, 0, 4.9, -0.8, 1.25, or));
    return lampes;
  },
};
