/* Le monde : ce qui est posé où, et ce qui empêche de passer.

   `LIEUX` est la table à modifier pour agrandir le village. Un lieu a une position, une rotation (sa façade regarde vers z une
   fois tourné), une emprise au sol et une fonction qui le construit. Le reste
   (porte, chemin, collisions, étiquette) s'en déduit. */
const Monde = {
  LIMITE: 36,

  LIEUX: [
    { id: 'banque', nom: 'Banque', x: 0, z: -18, rot: 0, l: 13, p: 9, h: 9.6, construire: 'banque' },
    { id: 'bibliotheque', nom: 'Bibliothèque', x: -21, z: -14.5, rot: 0.95, l: 12, p: 8.5, h: 10.4, construire: 'bibliotheque' },
    { id: 'hopital', nom: 'Hôpital', x: 21, z: -15, rot: -0.95, l: 13, p: 8.5, h: 9, construire: 'hopital' },
    { id: 'ecole', nom: 'École', x: -22, z: 7, rot: 1.35, l: 14, p: 8.5, h: 12.2, construire: 'ecole' },
    { id: 'atelier', nom: 'Atelier', x: 21.5, z: 7, rot: -1.35, l: 13, p: 8.5, h: 7.4, construire: 'atelier' },
    { id: 'gare', nom: 'Gare', x: 26, z: 28, rot: -1.5, l: 14, p: 8.6, h: 9.2, construire: 'gare' },
  ],

  LAMPADAIRES: [[-6.2, -6.2], [6.2, -6.2], [-6.2, 6.2], [6.2, 6.2], [-13, -3.6], [13, -3.6], [-11, 10.3], [11, 10.3], [-5.8, 14], [5.8, 14]],

  ETANG: { x: -33, z: -19, r: 5.6 },

  /* Les saisons ne changent que des couleurs, et ce qui tombe du ciel. */
  SAISONS: {
    ete: {},
    printemps: { herbe: ['#86C160', '#7CB857', '#92CB68', '#89C361'], feuille: ['#F2A9C4', '#F7C3D6', '#8CC765', '#A5D478'] },
    automne: { herbe: ['#A3A857', '#9BA04F', '#AEB05F', '#A6A153'], feuille: ['#D9772B', '#E59A33', '#C4502E', '#E0B53C'], haie: '#8A9A4A', petales: ['#E59A33', '#C4502E', '#F2D06B'] },
    hiver: {
      herbe: ['#C6D5E2', '#BFCFDD', '#CDDAE5', '#C3D2E0'], feuille: ['#B4C9CB', '#A5BFBF', '#C3D3D6', '#9DB9B2'], sable: '#BFAE92',
      sapin: '#4C8469', sapin2: '#C9D9DF', haie: '#6E9A7E', petales: ['#F3F6F8', '#D9534F', '#E4EDF1'], roche: '#A3AEB6', zinc: '#CBD7E0',
    },
  },
  saisonDe(jour) { return ['hiver', 'hiver', 'printemps', 'printemps', 'printemps', 'ete', 'ete', 'ete', 'automne', 'automne', 'automne', 'hiver'][jour.getMonth()]; },
  enFete(jour) { return jour.getMonth() === 11 || (jour.getMonth() === 0 && jour.getDate() <= 6); },

  BASE: {
    herbe: ['#7FB55A', '#77AE54', '#88BC60', '#80B85F'], sable: '#D9C49A', pave: '#C9BDA6', pave2: '#B9AC94',
    pierre: '#E6DCC6', pierre2: '#CFC3A9', toitGris: '#5B6B7F', or: '#E8B33A', bois: '#8A5A36', boisClair: '#B98553',
    brique: '#B4573F', brique2: '#9A4632', toitVert: '#3F6F64', blanc: '#F3F5F4', bleu: '#2F7FD6', bleuClair: '#BFE0F5',
    vitre: '#FFD98A', vitreJour: '#9CC7E0', tronc: '#7A5236', sapin: '#3E7F4F', sapin2: '#4B8F57',
    ardoise: '#4B6F92', zinc: '#5F7480', haie: '#4F9450', neige: '#D9E5EE', petales: ['#F26D85', '#F7C948', '#FFFFFF', '#A98BE0', '#FF9F6B'],
    feuille: ['#5FA047', '#6FB04F', '#8BBB4C', '#4F9450'], roche: '#9A9C98', fer: '#3B4048',
  },

  /* Point du monde d'un point donné dans le repère d'un lieu. */
  local(l, x, z) {
    const c = Math.cos(l.rot); const s = Math.sin(l.rot);
    return [l.x + x * c + z * s, l.z - x * s + z * c];
  },

  porte(l) { return Monde.local(l, 0, l.p / 2 + 1.9); },

  /* Ce qui dépasse des bâtiments et arrête la marche : [x, z, rayon], dans le
     repère de chacun. */
  DEVANTURES: {
    banque: [], bibliotheque: [[-6.1, -2.6, 2], [4.7, 6, 0.7]], hopital: [[7.3, 4.8, 1.8]],
    ecole: [[5.8, 6.7, 0.9]], atelier: [[5.5, 5.1, 1.2], [-4.2, 5, 0.7], [-6.2, 5.4, 1.2]],
    gare: [[4.8, 5, 1], [-3.2, 4.95, 0.3], [3.2, 4.95, 0.3]],
  },
  MOBILIER: [{ x: -10.6, z: 1.6, r: 1.5 }, { x: -7.9, z: -9.7, r: 1.5 }, { x: 11, z: 1.4, r: 1.7 }, { x: 8.2, z: -9.8, r: 0.8 }, { x: 35, z: -22, r: 2.8 }],

  /* Des pierres le long des chemins, hors de la place. */
  bordure(f, pts, large) {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [a, b] = [pts[i], pts[i + 1]]; const n = Math.hypot(b[0] - a[0], b[1] - a[1]); const rot = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k < n; k += 0.62) for (const s of [-1, 1]) {
        const x = a[0] + ((b[0] - a[0]) * k) / n + Math.cos(rot) * s * (large / 2 + 0.05); const z = a[1] + ((b[1] - a[1]) * k) / n - Math.sin(rot) * s * (large / 2 + 0.05);
        if (Math.hypot(x, z) > 8.6) f.dans(x, 0, z, rot + (f.alea() - 0.5) * 0.3, () => f.boite(0, 0, 0, 0.19, 0.08 + f.alea() * 0.07, 0.34 + f.alea() * 0.2, Monde.C.pierre2));
      }
    }
  },

  /* Distance à l'axe de la voie, infinie au-delà des tunnels. */
  versVoie(x, z) {
    const l = Monde.LIEUX.find((q) => q.id === 'gare'); const c = Math.cos(l.rot); const s = Math.sin(l.rot); const { VOIE } = Monde;
    const lx = (x - l.x) * c - (z - l.z) * s; const lz = (x - l.x) * s + (z - l.z) * c;
    return lx < VOIE.nord - 13 || lx > VOIE.sud + 13 ? Infinity : Math.abs(lz - VOIE.z);
  },

  relief(x, z) {
    const r = Math.hypot(x, z);
    const t = Math.max(0, Math.min(1, (r - 42) / 36));
    const s = t * t * (3 - 2 * t);
    return s * (5.5 + 4 * Math.sin(x * 0.075 + 1) * Math.cos(z * 0.082) + 2.2 * Math.sin((x + z) * 0.16));
  },

  libre(x, z, marge) {
    if (Monde.versVoie(x, z) < 4.2) return false;
    if (Math.hypot(x, z) < 10 + marge || (z > 0 && Math.abs(x) < 4.5)) return false;   // et rien devant la caméra
    for (const l of Monde.LIEUX) {
      const d = Math.hypot(x - l.x, z - l.z);
      if (d < 9.6 + marge) return false;
      // Le couloir entre un lieu et la place reste dégagé : c'est le chemin.
      const [px, pz] = Monde.porte(l); const n = Math.hypot(px, pz);
      const le = (x * px + z * pz) / n;
      if (le > 0 && le < n + 2 && Math.abs(x * pz - z * px) / n < 2.6 + marge) return false;
    }
    return Math.hypot(x - Monde.ETANG.x, z - Monde.ETANG.z) > Monde.ETANG.r + 1 + marge
      && Monde.MOBILIER.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + 1 + marge);
  },

  creer(saison, fete) {
    const C = { ...Monde.BASE, ...Monde.SAISONS[saison] };
    Monde.C = C; Monde.neige = saison === 'hiver';
    const f = new Forme(7);
    const obstacles = [];                          // { x, z, r } ou { x, z, l, p, rot }

    // Sol : une grille de facettes, plate au centre, vallonnée au loin.
    const pas = 5;
    for (let i = -20; i < 20; i += 1) {
      for (let j = -20; j < 20; j += 1) {
        const P = (a, b) => [a * pas, Monde.relief(a * pas, b * pas), b * pas];
        const k = [i * pas, -30, j * pas];
        const c = () => C.herbe[Math.floor(f.alea() * 4)];
        f.face([P(i, j), P(i + 1, j), P(i + 1, j + 1)], c(), k);
        f.face([P(i, j), P(i + 1, j + 1), P(i, j + 1)], c(), k);
      }
    }

    // Place et chemins.
    for (const l of Monde.LIEUX) {
      const [px, pz] = Monde.porte(l);
      const pts = [];
      for (let i = 0; i <= 8; i += 1) {
        const t = i / 8; const onde = Math.sin(t * Math.PI) * (l.x === 0 ? 0 : Math.sign(l.x) * 0.9);
        pts.push([px * t + onde * 0.4, pz * t + onde]);
      }
      const large = 3.2;
      f.chemin(pts, large, 0.03, C.sable);
      Monde.bordure(f, pts, large);
      f.dans(px, 0, pz, l.rot, () => f.boite(0, 0, 0, 4.4, 0.05, 2.6, C.pave));
    }
    f.disque(0, 0.06, 0, 8.4, 28, C.pave, C.pave2, 6.6);
    f.disque(0, 0.07, 0, 6.6, 28, C.pave2, C.pave, 3.4);
    f.disque(0, 0.06, 0, 3.4, 14, C.sable);

    // Fontaine.
    f.cylindre(0, 0, 0, 2.6, 2.5, 0.65, 14, C.pierre);
    f.cylindre(0, 0.6, 0, 0.42, 0.3, 1.5, 8, C.pierre2);
    f.cylindre(0, 2, 0, 0.35, 1.15, 0.35, 12, C.pierre);
    f.cylindre(0, 2.35, 0, 0.2, 0.12, 0.5, 8, C.pierre2);
    obstacles.push({ x: 0, z: 0, r: 2.7 });

    for (const l of Monde.LIEUX) {
      f.dans(l.x, 0, l.z, l.rot, () => Monde[l.construire](f));
      obstacles.push({ x: l.x, z: l.z, l: l.l, p: l.p + 0.6, rot: l.rot });
      for (const [lx, lz, r] of Monde.DEVANTURES[l.id]) { const [x, z] = Monde.local(l, lx, lz); obstacles.push({ x, z, r }); }
    }
    // La voie passe derrière la gare ; on ne la traverse pas.
    const g = Monde.LIEUX.find((l) => l.id === 'gare'); const { VOIE } = Monde;
    f.dans(g.x, 0, g.z, g.rot, () => Monde.voie(f));
    const [vx, vz] = Monde.local(g, (VOIE.nord + VOIE.sud) / 2, VOIE.z); obstacles.push({ x: vx, z: vz, l: VOIE.sud - VOIE.nord, p: 2.6, rot: g.rot });

    const lampes = Monde.LAMPADAIRES.map(([x, z]) => {
      f.cylindre(x, 0, z, 0.2, 0.14, 0.3, 6, C.fer); f.cylindre(x, 0.3, z, 0.07, 0.06, 2.9, 6, C.fer);
      f.cylindre(x, 3.2, z, 0.16, 0.26, 0.45, 6, '#FFE2A0', 1.3); f.cylindre(x, 3.65, z, 0.36, 0, 0.28, 6, C.fer);
      obstacles.push({ x, z, r: 0.3 });
      return [x, 3.3, z];
    });
    for (const a of [0.45, 1.12, 2.02, 2.69]) {
      const x = Math.cos(a) * 7.4; const z = Math.sin(a) * 7.4;
      Monde.banc(f, x, z, Math.atan2(-x, -z)); obstacles.push({ x, z, r: 0.85 });
    }

    // La place : deux étals, le moulin au loin, et la fête quand c'est la saison.
    Monde.etal(f, -10.6, 1.6, 1.42, '#D9534F'); Monde.etal(f, -7.9, -9.7, 0.68, '#3E8F7A');
    const mo = Monde.MOULIN;
    f.dans(mo.x, 0, mo.z, mo.rot, () => Monde.moulin(f));
    if (fete) {
      Monde.sapinFete(f, 11, 1.4);
      const L = Monde.LAMPADAIRES;
      for (const [i, j] of [[0, 1], [0, 2], [1, 3], [2, 8], [3, 9], [0, 4], [1, 5]]) Monde.guirlande(f, L[i], L[j]);
    } else Monde.arbre(f, 11, 1.4, 2, 1.5);
    if (Monde.neige) Monde.bonhomme(f, 8.2, -9.8);
    obstacles.push(...Monde.MOBILIER);

    // L'étang : sa berge ici, son eau à part, parce qu'elle bouge.
    const e = Monde.ETANG;
    f.disque(e.x, 0.05, e.z, e.r + 0.9, 14, '#D8C79B');
    for (let i = 0; i < 9; i += 1) {
      const a = f.alea() * 6.28;
      f.boule(e.x + Math.cos(a) * (e.r + 0.4), 0.1, e.z + Math.sin(a) * (e.r + 0.4), 0.3 + f.alea() * 0.4, 0.3, 0.35, C.roche, { n: 6, m: 3, bosse: 0.3 });
    }
    obstacles.push({ x: e.x, z: e.z, r: e.r + 0.2 });
    const eau = new Forme(3);
    for (let i = 0; i < 14; i += 1) {
      const P = (k, r) => { const a = (k / 14) * 6.2832; return [e.x + Math.cos(a) * r, 0.1, e.z + Math.sin(a) * r]; };
      for (let j = 0; j < 4; j += 1) eau.face([P(i, j * 1.4), P(i + 1, j * 1.4), P(i + 1, (j + 1) * 1.4), P(i, (j + 1) * 1.4)], '#3E9CC4', [e.x, -5, e.z], 0, 1);
    }
    eau.disque(0, 0.52, 0, 2.3, 14, '#4FB0D6'); eau.disque(0, 2.3, 0, 1, 12, '#6CC3E3');

    // Arbres : quelques-uns dans le village, une forêt autour.
    for (let i = 0, poses = 0; i < 900 && poses < 46; i += 1) {
      const a = f.alea() * 6.2832; const r = 11 + f.alea() * 26;
      const x = Math.cos(a) * r; const z = Math.sin(a) * r;
      if (!Monde.libre(x, z, 1) || obstacles.some((o) => o.arbre && Math.hypot(o.x - x, o.z - z) < 2.6)) continue;
      Monde.arbre(f, x, z, Math.floor(f.alea() * 3), 0.85 + f.alea() * 0.5);
      obstacles.push({ x, z, r: 0.45, arbre: true }); poses += 1;
    }
    for (let i = 0; i < 230; i += 1) {
      const a = f.alea() * 6.2832; const r = 39 + f.alea() ** 0.8 * 42;
      const x = Math.cos(a) * r; const z = Math.sin(a) * r;
      if (Math.hypot(x - e.x, z - e.z) < e.r + 2 || Math.hypot(x - mo.x, z - mo.z) < 6 || Monde.versVoie(x, z) < 3.4) continue;
      Monde.arbre(f, x, z, f.alea() < 0.55 ? 0 : 1, 1.1 + f.alea() * 0.9, Monde.relief(x, z) - 0.2);
    }
    // Fleurs, buissons, pierres.
    for (let i = 0; i < 260; i += 1) {
      const a = f.alea() * 6.2832; const r = 9.5 + f.alea() * 28;
      const x = Math.cos(a) * r; const z = Math.sin(a) * r;
      if (!Monde.libre(x, z, -0.8)) continue;
      const q = f.alea();
      if (q < 0.72) {
        if (Monde.neige) continue;
        const c = C.petales[Math.floor(f.alea() * C.petales.length)];
        for (let k = 0; k < 3; k += 1) {
          const u = x + (f.alea() - 0.5) * 1.3; const w = z + (f.alea() - 0.5) * 1.3;
          f.boite(u, 0, w, 0.05, 0.26, 0.05, C.sapin2); f.boule(u, 0.34, w, 0.13, 0.1, 0.13, c, { n: 5, m: 2 });
        }
      } else if (q < 0.9) f.boule(x, 0.25, z, 0.6, 0.5, 0.6, C.feuille[Math.floor(f.alea() * 4)], { n: 7, m: 4, bosse: 0.25 });
      else f.boule(x, 0.1, z, 0.45, 0.32, 0.38, C.roche, { n: 6, m: 3, bosse: 0.35 });
    }
    return { sol: f, eau, obstacles, lampes };
  },
};
