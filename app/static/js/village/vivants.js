/* Ce qui bouge : le personnage, le chat, les villageois, le moulin, la neige. */
Object.assign(Monde, {
  /* ---------- le personnage ----------
     Les membres sont des pièces séparées, articulées à l'origine. */
  TENUES: ['#2F7FD6', '#D9534F', '#3E8F5A', '#E8A13A', '#7A5BC7', '#2E3440'],
  PEAUX: ['#FBD9BE', '#EDBB94', '#C98F63', '#96613D', '#643E28'],
  CHEVEUX: ['#4A2F1D', '#1E1B1A', '#C99346', '#A8492A', '#B9B4AE', '#5B4A9E'],

  personnage({ tenue = 0, peau = 1, cheveux = 0 }) {
    const t = Monde.TENUES[tenue % 6]; const p = Monde.PEAUX[peau % 5]; const c = Monde.CHEVEUX[cheveux % 6];
    const corps = new Forme(1);
    corps.cylindre(0, 0.62, 0, 0.27, 0.22, 0.62, 9, t); corps.boule(0, 1.22, 0, 0.225, 0.1, 0.225, t, { n: 9, m: 3 });
    corps.boite(0, 0.72, -0.27, 0.36, 0.46, 0.18, Monde.C.boisClair); corps.boite(0, 0.98, -0.38, 0.3, 0.1, 0.08, Monde.C.bois);
    corps.boule(0, 1.56, 0, 0.29, 0.3, 0.28, p, { n: 10, m: 7 });
    corps.boule(0, 1.63, -0.035, 0.325, 0.31, 0.31, c, { n: 10, m: 6, bas: 0.42, bosse: 0.05 });
    corps.boite(0, 1.68, 0.2, 0.36, 0.12, 0.12, c);
    for (const s of [-0.105, 0.105]) corps.boule(s, 1.55, 0.262, 0.036, 0.05, 0.03, '#22201F', { n: 6, m: 4 });
    corps.boule(0, 1.49, 0.285, 0.035, 0.03, 0.035, p, { n: 5, m: 3 });
    const bras = new Forme(1);
    bras.cylindre(0, -0.44, 0, 0.065, 0.085, 0.46, 7, t); bras.boule(0, -0.48, 0, 0.085, 0.085, 0.085, p, { n: 7, m: 4 });
    const jambe = new Forme(1);
    jambe.cylindre(0, -0.52, 0, 0.09, 0.115, 0.56, 7, '#3D4659'); jambe.boite(0, -0.64, 0.04, 0.17, 0.14, 0.31, '#F1ECE4');
    return { corps, bras, jambe };
  },

  chat() {
    const f = new Forme(5); const r = '#E08A3C'; const b = '#FBE9D3';
    f.boule(0, 0.3, 0, 0.16, 0.16, 0.32, r, { n: 8, m: 5 }); f.boule(0, 0.45, 0.31, 0.16, 0.15, 0.14, r, { n: 8, m: 5 });
    f.boule(0, 0.4, 0.42, 0.075, 0.05, 0.05, b, { n: 6, m: 3 });
    for (const s of [-0.09, 0.09]) {
      f.cylindre(s, 0.55, 0.3, 0.055, 0, 0.13, 4, r); f.boule(s * 0.7, 0.48, 0.44, 0.02, 0.028, 0.02, '#1E1B1A', { n: 5, m: 3 });
      for (const z of [-0.18, 0.18]) f.boite(s, 0, z, 0.075, 0.24, 0.075, z > 0 ? b : r);
    }
    f.boite(0, 0.36, -0.36, 0.06, 0.42, 0.07, r); f.boule(0, 0.8, -0.36, 0.05, 0.07, 0.05, b, { n: 5, m: 3 });
    return f;
  },

  canard() {
    const f = new Forme(4); const c = '#F6F2E8';
    f.boule(0, 0.16, 0, 0.17, 0.15, 0.28, c, { n: 8, m: 5 }); f.boule(0, 0.42, 0.2, 0.11, 0.11, 0.11, '#3F7F5B', { n: 7, m: 5 });
    f.boite(0, 0.2, 0.2, 0.09, 0.2, 0.09, '#3F7F5B'); f.boite(0, 0.38, 0.34, 0.09, 0.04, 0.13, '#F2A23A');
    return f;
  },

  montgolfiere() {
    const f = new Forme(6); const tons = ['#E5533D', '#FFF3D6', '#F2A23A', '#FFF3D6']; const n = 12;
    const profil = [[0.45, 0], [1.35, 0.9], [2.05, 2.1], [2.2, 3.1], [1.75, 4.2], [0.9, 4.85], [0, 5.05]];
    for (let i = 0; i < n; i += 1) for (let j = 0; j < profil.length - 1; j += 1) {
      const P = (k, [r, y]) => { const a = (k / n) * 6.2832; return [Math.cos(a) * r, y + 1.5, Math.sin(a) * r]; };
      const q = [P(i, profil[j]), P(i + 1, profil[j]), P(i + 1, profil[j + 1])]; if (profil[j + 1][0]) q.push(P(i, profil[j + 1]));
      f.face(q, tons[i % 4], [0, 4, 0], 0.5);
    }
    f.boite(0, 0, 0, 0.85, 0.6, 0.85, Monde.BASE.bois);
    for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) f.boite(x, 0.6, z, 0.04, 0.95, 0.04, Monde.BASE.fer);
    return f;
  },

  /* Le train : une locomotive et des voitures, l'avant vers +x. */
  motrice(tete) {
    const f = new Forme(3); const c = tete ? '#C6503F' : '#2F6E8E';
    f.boite(0, 0.5, 0, 4.1, 0.3, 1.7, '#3B4048'); for (const x of [-1.35, 1.35]) for (const z of [-0.8, 0.8]) f.dans(x, 0, z, 0, () => f.medaillon(0, 0.62, -0.08, 0.34, 0.16, 10, '#22262C'));
    f.boite(0, 0.8, 0, 4.1, 1.9, 1.9, c); f.boite(0, 2.7, 0, 4.2, 0.2, 2, '#E9EEF0'); f.boite(0, 1.2, 0, 4.12, 0.12, 1.94, '#F2D06B');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i += 1) f.boite(-1.25 + i * 1.25, 1.6, s * 0.94, 0.86, 0.7, 0.06, '#FFE3A3', 0.8);
    if (tete) { f.boite(2.1, 0.8, 0, 0.5, 1.1, 1.7, c); f.boite(2.08, 1.75, 0, 0.1, 0.75, 1.5, '#BFE0F5', 0.3); for (const z of [-0.55, 0.55]) f.boite(2.36, 1.1, z, 0.06, 0.26, 0.26, '#FFF3C4', 1.6); }
    return f;
  },

  /* Aile, aiguille et roue tournent autour de x : c'est le seul axe que `pose`
     sait faire tourner après l'orientation. `Vivants.surFacade` les oriente. */
  aile() {
    const f = new Forme(2); const { BASE } = Monde;
    f.boite(0, 0, 0, 0.12, 4.6, 0.16, BASE.bois);
    for (let i = 0; i < 7; i += 1) f.boite(0, 1 + i * 0.5, 0.5, 0.06, 0.08, 1, BASE.boisClair);
    f.boite(-0.04, 1, 0.5, 0.03, 3.5, 0.94, '#FBF4E4');
    return f;
  },
  aiguille(l, e) { return new Forme(1).boite(0, -0.1, 0, 0.05, l, e, Monde.BASE.fer); },
  rouage() {
    const f = new Forme(1);
    f.dans(0, 0, 0, Math.PI / 2, () => {
      f.medaillon(0, 0, -0.1, 0.8, 0.2, 16, '#E8A13A', 0.3);
      for (let i = 0; i < 8; i += 1) { const a = (i / 8) * 6.2832; f.medaillon(Math.cos(a) * 0.86, Math.sin(a) * 0.86, -0.1, 0.2, 0.2, 4, '#E8A13A', 0.3); }
      f.medaillon(0, 0, 0.02, 0.36, 0.14, 12, Monde.BASE.fer);
    });
    return f;
  },
});

/* Une silhouette articulée : le personnage et les villageois partagent le même
   pas. `etre` : { x, z, cap, v, pas }. */
function silhouette(sortie, corps, etre, souffle, fantome) {
  const elan = Math.min(1, etre.v / 5); const a = Math.sin(etre.pas) * elan * 0.8;
  const y = Math.abs(Math.cos(etre.pas)) * elan * 0.07 + souffle;
  const c = Math.cos(etre.cap); const s = Math.sin(etre.cap);
  const membre = (m, x, h, rx) => sortie.push({ m, pose: M3.pose(etre.x + x * c, h + y, etre.z - x * s, etre.cap, rx), fantome });
  sortie.push({ m: corps.corps, pose: M3.pose(etre.x, y, etre.z, etre.cap, Math.min(0.12, etre.v * 0.012)), fantome });
  membre(corps.bras, -0.31, 1.2, a); membre(corps.bras, 0.31, 1.2, -a);
  membre(corps.jambe, -0.12, 0.64, -a); membre(corps.jambe, 0.12, 0.64, a);
}

class Vivants {
  constructor(jeu, saison) {
    this.jeu = jeu; this.saison = saison; const { r } = jeu;
    this.m = Object.fromEntries(Object.entries({
      goutte: new Forme(2).boule(0, 0, 0, 0.06, 0.06, 0.06, '#FFFFFF', { n: 5, m: 3 }),
      bouffee: new Forme(3).boule(0, 0, 0, 0.5, 0.46, 0.5, '#FFFFFF', { n: 7, m: 5, bosse: 0.2 }),
      petale: new Forme(4).boite(0, 0, 0, 0.16, 0.02, 0.12, '#FFFFFF'),
      canard: Monde.canard(), ballon: Monde.montgolfiere(), aile: Monde.aile(), rouage: Monde.rouage(), motrice: Monde.motrice(true), voiture: Monde.motrice(false),
      heures: Monde.aiguille(0.62, 0.11), minutes: Monde.aiguille(0.88, 0.07),
    }).map(([k, f]) => [k, r.maillage(f)]));
    // Trois passants, chacun son allure. Ils vont d'une porte à l'autre.
    this.passants = [{ tenue: 3, peau: 2, cheveux: 1 }, { tenue: 4, peau: 0, cheveux: 3 }, { tenue: 2, peau: 3, cheveux: 4 }].map((p, i) => ({
      corps: Object.fromEntries(Object.entries(Monde.personnage(p)).map(([k, f]) => [k, r.maillage(f)])),
      x: [-6, 7, 3][i], z: [3, 5, 12][i], cap: i * 2, v: 0, pas: i, route: [], attente: 1 + i * 2, allure: 1.7 + i * 0.25,
    }));
  }

  avancer(dt) {
    for (const p of this.passants) {
      if (!p.route.length) {
        p.v = 0; p.attente -= dt;
        if (p.attente < 0) {
          const [x, z] = this.jeu.seuil(Monde.LIEUX[Math.floor(Math.random() * Monde.LIEUX.length)].id);
          p.route = this.jeu.chercher(x + Math.random() * 3 - 1.5, z + Math.random() * 2, p); p.attente = 3 + Math.random() * 7;
        }
        continue;
      }
      const dx = p.route[0][0] - p.x; const dz = p.route[0][1] - p.z; const n = Math.hypot(dx, dz);
      if (n < 0.2) { p.route.shift(); continue; }
      // Il s'arrête pour laisser passer le joueur, sans jamais bloquer le chemin.
      const gene = Math.hypot(this.jeu.x - p.x, this.jeu.z - p.z) < 1.1;
      p.v += ((gene ? 0 : p.allure) - p.v) * Math.min(1, dt * 6);
      p.cap = JeuVillage.tourner(p.cap, Math.atan2(dx, dz), Math.min(1, dt * 6));
      p.x += (dx / n) * p.v * dt; p.z += (dz / n) * p.v * dt; p.pas += p.v * dt * 3;
    }
  }

  /* Où se trouve la locomotive, `t` secondes après sa sortie du tunnel. */
  static train(t) {
    const { nord, sud } = Monde.VOIE; const quai = 7; const u = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    return nord - 2 + (quai - nord + 2) * (1 - (1 - u(4, 20)) ** 2) + (sud + 22 - quai) * u(30, 42) ** 2;
  }

  /* Pose une pièce tournante sur la façade d'un lieu, à (x, y, z) de son
     centre. Un angle positif va dans le sens des aiguilles. */
  static surFacade(l, x, y, z, angle, e = 1) {
    const [px, pz] = Monde.local(l, x, z);
    return M3.pose(px, y, pz, l.rot - Math.PI / 2, -angle, e);
  }

  objets(temps, nuit, eco) {
    const o = []; const { m } = this; const lieu = (id) => Monde.LIEUX.find((l) => l.id === id);
    const poser = (piece, pose, options) => o.push({ m: m[piece], pose, ...options });

    // L'horloge de l'école donne l'heure.
    const h = new Date(); const ecole = lieu('ecole'); const minutes = h.getMinutes() + h.getSeconds() / 60;
    poser('heures', Vivants.surFacade(ecole, 0, 7.5, 3.58, ((h.getHours() % 12) + minutes / 60) * (Math.PI / 6)), { sansOmbre: true });
    poser('minutes', Vivants.surFacade(ecole, 0, 7.5, 3.62, minutes * (Math.PI / 30)), { sansOmbre: true });

    const gare = lieu('gare');
    poser('heures', Vivants.surFacade(gare, 0, 7.25, 3.58, ((h.getHours() % 12) + minutes / 60) * (Math.PI / 6), 0.8), { sansOmbre: true });
    poser('minutes', Vivants.surFacade(gare, 0, 7.25, 3.62, minutes * (Math.PI / 30), 0.8), { sansOmbre: true });
    // Un train toutes les minutes : il entre, s'arrête à quai, repart.
    const { VOIE } = Monde; const tete = Vivants.train(temps % 60);
    for (let i = 0; i < 4; i += 1) {
      const x = tete - i * 4.5;
      if (x < VOIE.nord - 1.5 || x > VOIE.sud + 1.5) continue;
      const [px, pz] = Monde.local(gare, x, VOIE.z);
      poser(i ? 'voiture' : 'motrice', M3.pose(px, 0, pz, gare.rot));
    }

    const atelier = lieu('atelier'); const mo = Monde.MOULIN;
    poser('rouage', Vivants.surFacade(atelier, 0, 4.85, 3.42, temps * 0.4, 1.15));
    poser('rouage', Vivants.surFacade(atelier, 1.42, 5.62, 3.42, -temps * 0.64 + 0.2, 0.72));
    for (let i = 0; i < 4; i += 1) poser('aile', Vivants.surFacade(mo, 0, mo.moyeu, mo.avant, temps * 0.45 + (i * Math.PI) / 2));
    for (let i = 0; i < 3; i += 1) {
      const a = temps * 0.16 + i * 0.42; const r = 2.5 + (i % 2) * 0.7;
      poser('canard', M3.pose(Monde.ETANG.x + Math.cos(a) * r, 0.06, Monde.ETANG.z + Math.sin(a) * r, -a, Math.sin(temps * 2 + i) * 0.04));
    }
    for (const p of nuit > 0.6 ? this.passants.slice(0, 1) : this.passants) silhouette(o, p.corps, p, 0, false);
    const vol = temps * 0.022 + 0.9;
    poser('ballon', M3.pose(Math.sin(vol) * 30, 9 + Math.sin(temps * 0.25) * 0.8, -33 + Math.cos(vol) * 4, vol, 0), { sansOmbre: true, lueur: nuit * 0.5 });
    if (eco) return o;

    // Fumée : le feu de l'atelier et celui de la bibliothèque.
    for (const [l, x, y, z] of [[atelier, -4.7, 8.3, -2.6], [lieu('bibliotheque'), 3.4, 10.2, -1.8]]) {
      const [px, pz] = Monde.local(l, x, z);
      for (let i = 0; i < 7; i += 1) {
        const t = (temps * 0.13 + i / 7) % 1;
        poser('bouffee', M3.pose(px + t * t * 2.6, y + t * 3.6, pz + Math.sin(t * 5 + i) * 0.2, i, 0, 0.2 + Math.sin(Math.PI * t) * 0.95), { sansOmbre: true, teinte: [0.86, 0.87, 0.9] });
      }
    }
    // Le jet de la fontaine, qui gèle l'hiver.
    if (this.saison !== 'hiver') {
      for (let i = 0; i < 42; i += 1) {
        const t = (temps * 0.75 + (i / 42) * 5) % 1; const g = i * 2.399;
        poser('goutte', M3.pose(Math.cos(g) * t * 1.75, 2.75 + t * 2.5 - t * t * 4.6, Math.sin(g) * t * 1.75), { sansOmbre: true, teinte: [0.75, 0.92, 1], lueur: 0.25 });
      }
    }
    this.ciel(poser, temps);
    if (nuit > 0.4 && this.saison !== 'hiver') {
      for (let i = 0; i < 26; i += 1) {
        const g = i * 2.399; const r = 9 + (i * 7.3) % 21; const t = temps * 0.35 + i;
        poser('goutte', M3.pose(Math.cos(g) * r + Math.sin(t) * 1.6, 1 + Math.sin(t * 1.7) * 0.5, Math.sin(g) * r + Math.cos(t * 0.8) * 1.6),
          { sansOmbre: true, teinte: [1, 0.92, 0.35], lueur: 3.2 * Math.max(0, Math.sin(t * 2.3 + i)) * nuit });
      }
    }
    return o;
  }

  /* Neige, pétales ou feuilles, autour de ce que l'on regarde ; papillons l'été. */
  ciel(poser, temps) {
    const [cx, , cz] = this.jeu.cible; const n = { hiver: 150, automne: 40, printemps: 40, ete: 10 }[this.saison];
    const [ox, oy, oz] = this.jeu.oeil;
    const mod = (a, b) => ((a % b) + b) % b;
    for (let i = 0; i < n; i += 1) {
      const a = i * 12.9898; const vent = temps * 0.5;
      if (this.saison === 'ete') {
        const t = temps * 0.5 + i * 3; const g = i * 2.4; const r = 10 + (i * 5.7) % 16;
        poser('petale', M3.pose(Math.cos(g) * r + Math.sin(t) * 2, 0.9 + Math.sin(t * 2.3) * 0.4, Math.sin(g) * r + Math.cos(t * 0.7) * 2, t * 2, Math.sin(temps * 16 + i) * 1.1), { sansOmbre: true, teinte: [[1, 0.75, 0.2], [0.95, 0.95, 1], [0.6, 0.75, 1]][i % 3] });
        continue;
      }
      // Une boîte de 56 m qui suit la vue : la chute paraît sans fin.
      const x = cx - 28 + mod(a * 37.7 + vent + Math.sin(temps * 0.8 + i) * 0.8 - cx, 56); const z = cz - 28 + mod(a * 71.3 + Math.cos(temps * 0.6 + i) * 0.6 - cz, 56);
      const y = 18 - mod(a * 17.1 + temps * (this.saison === 'hiver' ? 1.5 + (i % 5) * 0.2 : 1), 18);
      // Un flocon contre l'objectif aurait la taille d'un rocher.
      if (Math.hypot(x - ox, y - oy, z - oz) < 14) continue;
      if (this.saison === 'hiver') poser('goutte', M3.pose(x, y, z, 0, 0, 1.1 + (i % 3) * 0.35), { sansOmbre: true, lueur: 0.25 });
      else poser('petale', M3.pose(x, y, z, temps + i, temps * 1.7 + i, 1.3), { sansOmbre: true, teinte: this.saison === 'automne' ? [[0.85, 0.3, 0.06], [0.9, 0.5, 0.08]][i % 2] : [1, 0.62, 0.76] });
    }
  }
}
