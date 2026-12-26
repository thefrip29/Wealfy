/* Ce qui est bâti : les lieux, les parcelles, les arbres et le mobilier.

   Chaque fonction dessine autour de l'origine, façade vers +z ; `monde.js` pose
   le résultat à sa place. Agrandir le village, c'est ajouter ici une fonction
   et une ligne dans `Monde.LIEUX`. */
Object.assign(Monde, {
  /* ---------- bâtiments (façade vers +z, centrés) ---------- */
  fenetre(f, x, y, z, l, h) {
    const { C } = Monde;
    f.boite(x, y - 0.12, z, l + 0.3, h + 0.24, 0.16, C.blanc);
    f.boite(x, y, z + 0.04, l, h, 0.16, C.vitre, 1);
    f.boite(x, y, z + 0.08, 0.08, h, 0.14, C.blanc);
  },

  banque(f) {
    const { C } = Monde;
    for (let i = 0; i < 3; i += 1) f.boite(0, i * 0.22, 0.5 - i * 0.12, 13.4 - i * 0.5, 0.22, 10 - i * 0.5, C.pierre2);
    f.boite(0, 0.66, -0.9, 11.4, 5, 6.4, C.pierre);
    f.boite(0, 0.66, 2.32, 2.3, 3.5, 0.2, C.or);
    f.boite(0, 0.66, 2.42, 1.9, 3.2, 0.16, C.bois);
    f.boite(0, 0.66, 2.48, 0.06, 3.2, 0.16, C.or);
    for (const x of [-3.9, 3.9]) Monde.fenetre(f, x, 1.8, 2.34, 1.5, 2.4);
    for (const x of [-5.1, -3.05, -1.75, 1.75, 3.05, 5.1]) {
      f.boite(x, 0.66, 3.75, 1, 0.3, 1, C.pierre2);
      f.cylindre(x, 0.96, 3.75, 0.4, 0.33, 4.35, 10, C.blanc);
      f.boite(x, 5.3, 3.75, 0.95, 0.35, 0.95, C.pierre2);
    }
    f.boite(0, 5.65, 0.15, 12.4, 0.9, 8.9, C.pierre);
    f.boite(0, 6.5, 0.15, 12.9, 0.25, 9.3, C.pierre2);
    // Fronton : un toit dont le faîte part vers le fond, d'où le quart de tour.
    f.dans(0, 6.75, 0.15, Math.PI / 2, () => Monde.toit(f, 0, 0, 0, 9.1, 2.5, 12.7, C.toitGris, C.pierre));
    f.medaillon(0, 7.75, 4.65, 0.95, 0.24, 16, C.or, 0.25);
    f.medaillon(0, 7.75, 4.8, 0.68, 0.16, 16, '#F6CF63', 0.25);
    f.boite(0, 7.42, 4.93, 0.18, 0.66, 0.1, C.bois);
    for (const x of [-4.1, 4.1]) Monde.parterre(f, x, 5.9, 3.2);
    // Deux piles de pièces, de chaque côté des marches.
    for (const [x, n] of [[-6.1, 5], [6.1, 3]]) for (let i = 0; i < n; i += 1) f.cylindre(x, 0.16 * i, 5.3, 0.42, 0.42, 0.14, 12, C.or);
  },

  bibliotheque(f) {
    const { C } = Monde;
    f.boite(0, 0, 0, 12, 0.5, 8.5, C.pierre2);
    f.boite(0, 0.5, -0.2, 11.2, 5.2, 7.4, C.brique);
    for (const x of [-5.5, 5.5]) f.boite(x, 0.5, 3.35, 0.7, 5.2, 0.6, C.pierre);
    f.boite(0, 3.15, 3.5, 11.3, 0.22, 0.2, C.pierre);
    f.boite(0, 5.6, -0.2, 11.9, 0.35, 8.1, C.pierre);
    Monde.toit(f, 0, 5.95, -0.2, 12.1, 3.7, 8.5, C.toitVert, C.brique2);
    for (const x of [-4, -2.35, 2.35, 4]) {
      Monde.fenetre(f, x, 1.1, 3.55, 1, 1.55);
      f.medaillon(x, 2.64, 3.5, 0.5, 0.17, 12, C.vitre, 1);
      Monde.fenetre(f, x, 3.65, 3.55, 1, 1.3);
    }
    f.boite(0, 0.5, 3.72, 2.5, 3.1, 0.55, C.pierre);
    f.boite(0, 0.5, 3.95, 1.7, 2.6, 0.2, C.bois);
    f.boite(0, 0.5, 4.02, 0.06, 2.6, 0.16, C.pierre2);
    f.boite(0, 0.25, 4.7, 3, 0.25, 1, C.pierre2);
    f.boite(0, 0, 5, 3.6, 0.25, 1.4, C.pierre2);
    // L'enseigne : un livre ouvert, posé sur la corniche.
    f.dans(0, 3.75, 4.05, 0, () => {
      for (const s of [-1, 1]) {
        f.dans(s * 0.78, 0, 0, -s * 0.38, () => {
          f.boite(0, 0, -0.06, 1.66, 1.6, 0.14, C.bleu);
          f.boite(0, 0.12, 0.08, 1.5, 1.4, 0.16, '#FFF6E0', 0.18);
          for (let i = 0; i < 4; i += 1) f.boite(0, 0.36 + i * 0.27, 0.17, 1.1, 0.07, 0.03, '#A79C86');
        });
      }
    });
    for (const x of [-3.9, 3.9]) Monde.parterre(f, x, 4.8, 2.9);
    // La tour, et sa pointe.
    f.cylindre(-6.1, 0, -2.6, 1.9, 1.8, 7.8, 10, C.brique2);
    f.cylindre(-6.1, 7.8, -2.6, 2.1, 2.1, 0.3, 10, C.pierre);
    Monde.fleche(f, -6.1, 8.1, -2.6, 2.3, 3.2, 10, C.toitVert);
    f.boite(-6.1, 5.3, -0.95, 0.7, 1.4, 0.2, C.vitre, 1);
    f.boite(3.4, 7.2, -1.8, 0.9, 2.9, 0.9, C.brique2);
    const livres = ['#D9534F', '#4F8FD9', '#E8B33A', '#5FA047'];
    for (let i = 0; i < 4; i += 1) f.dans(4.7, i * 0.24, 6, (i % 2 ? 0.25 : -0.12), () => f.boite(0, 0, 0, 1.2, 0.22, 0.85, livres[i]));
  },

  croix(f, x, y, z, t, couleur, lueur) {
    f.boite(x, y - t / 2, z, t / 3, t, 0.22, couleur, lueur);
    f.boite(x, y - t / 6, z, t, t / 3, 0.22, couleur, lueur);
  },

  hopital(f) {
    const { C } = Monde;
    f.boite(0, 0, 0, 13, 0.35, 8.5, C.pierre2);
    f.boite(0, 0.35, -0.3, 12.2, 6.2, 7, C.blanc);
    f.boite(0, 3.35, -0.3, 12.36, 0.3, 7.16, C.bleu);
    f.boite(0, 6.55, -0.3, 12.6, 0.45, 7.4, '#DCE6EA');
    f.boite(0, 7, -0.3, 11.6, 0.06, 6.4, '#8D989E');
    for (const y of [1.2, 4.3]) for (const x of [-4.9, -3.4, 3.4, 4.9]) Monde.fenetre(f, x, y, 3.24, 1.05, 1.5);
    for (const x of [-1.5, 0, 1.5]) Monde.fenetre(f, x, 4.3, 3.24, 1.05, 1.5);
    // L'entrée vitrée, sous son auvent.
    f.boite(0, 0.35, 3.45, 3.6, 2.7, 0.5, '#DCE6EA');
    f.boite(0, 0.35, 3.66, 2.9, 2.35, 0.14, C.bleuClair, 0.7);
    f.boite(0, 0.35, 3.72, 0.08, 2.35, 0.14, C.blanc);
    f.boite(0, 3, 4.5, 4.6, 0.26, 2.6, C.bleu);
    for (const x of [-2, 2]) f.cylindre(x, 0, 5.5, 0.12, 0.12, 3, 6, C.blanc);
    f.boite(0, 7, 2.9, 3.4, 2.5, 0.4, C.blanc);
    Monde.croix(f, 0, 8.25, 3.14, 1.9, C.bleu, 0.9);
    // Toit : une piste d'hélicoptère.
    f.cylindre(-3.4, 7.05, -1.2, 1.9, 1.9, 0.12, 16, '#6E7B83');
    f.boite(-3.95, 7.17, -1.2, 0.26, 0.05, 1.7, C.blanc); f.boite(-2.85, 7.17, -1.2, 0.26, 0.05, 1.7, C.blanc);
    f.boite(-3.4, 7.17, -1.2, 1.1, 0.05, 0.26, C.blanc);
    f.boite(3.7, 7, -1.6, 2, 1, 1.6, '#C8D2D6');
    // L'ambulance, garée devant.
    f.dans(7.3, 0, 4.6, -0.25, () => {
      f.boite(0, 0.4, -0.5, 1.7, 1.75, 2.7, C.blanc);
      f.boite(0, 0.4, 1.35, 1.7, 1.1, 1.1, C.blanc);
      f.boite(0, 1.5, 1.1, 1.55, 0.6, 0.6, C.vitreJour);
      f.boite(0, 0.95, -0.4, 1.76, 0.28, 3, C.bleu);
      f.boite(0, 2.15, 0.4, 0.9, 0.2, 0.3, '#4FA8FF', 0.9);
      for (const z of [-1.1, 1.1]) for (const s of [-1, 1]) {
        f.dans(s * 0.8, 0.42, z, Math.PI / 2, () => f.medaillon(0, 0, -0.12, 0.4, 0.24, 10, C.fer));
      }
    });
  },

  /* Un toit. L'hiver, la neige en couvre le haut et laisse voir la rive. */
  toit(f, x, y, z, l, h, p, couleur, pignon) {
    f.toit(x, y, z, l, h, p, couleur, pignon);
    if (Monde.neige) f.toit(x, y + h * 0.24, z, l + 0.06, h * 0.8, p * 0.8, Monde.C.neige);
  },

  fleche(f, x, y, z, r, h, n, couleur) {
    f.cylindre(x, y, z, r, 0, h, n, couleur);
    if (Monde.neige) f.cylindre(x, y + h * 0.3, z, r * 0.74, 0, h * 0.76, n, Monde.C.neige);
  },

  /* Haie fleurie au pied d'une façade. */
  parterre(f, x, z, l) {
    const { C } = Monde;
    f.boite(x, 0, z, l, 0.22, 0.9, C.pierre2); f.boite(x, 0.1, z, l - 0.2, 0.34, 0.66, C.haie);
    for (let i = 0; i < l * 2.4; i += 1) {
      f.boule(x + (f.alea() - 0.5) * (l - 0.5), 0.5, z + (f.alea() - 0.5) * 0.5, 0.15, 0.13, 0.15, C.petales[Math.floor(f.alea() * C.petales.length)], { n: 5, m: 3 });
    }
  },

  ecole(f) {
    const { C } = Monde; const mur = '#F1D193'; const bas = '#C98A5B';
    f.boite(0, 0, 0, 14, 0.4, 8.5, C.pierre2);
    f.boite(0, 0.4, -0.4, 12.8, 3.9, 6.6, mur);
    f.boite(0, 0.4, -0.4, 12.96, 0.7, 6.76, bas);
    f.boite(0, 4.3, -0.4, 13.2, 0.25, 7, C.blanc);
    Monde.toit(f, 0, 4.55, -0.4, 13.6, 2.7, 7.7, C.ardoise, mur);
    for (const x of [-5.2, -3.2, 3.2, 5.2]) Monde.fenetre(f, x, 1.5, 2.94, 1.35, 2);
    for (const s of [-1, 1]) f.dans(s * 6.44, 0, -0.4, s * Math.PI / 2, () => { for (const x of [-1.7, 1.7]) Monde.fenetre(f, x, 1.5, 0, 1.4, 2); });
    // Le corps central, et la tour de l'horloge.
    f.boite(0, 0.4, 2.3, 3.6, 5.1, 2.4, mur);
    for (const x of [-1.72, 1.72]) f.boite(x, 0.4, 3.44, 0.34, 5.1, 0.24, C.blanc);
    f.boite(0, 5.5, 2.3, 4, 0.28, 2.8, C.blanc);
    f.boite(0, 5.78, 2.1, 2.7, 3.2, 2.5, mur);
    f.boite(0, 8.98, 2.1, 3.1, 0.24, 2.9, C.blanc);
    Monde.fleche(f, 0, 9.22, 2.1, 2.15, 2.5, 4, C.ardoise);
    f.cylindre(0, 11.6, 2.1, 0.07, 0.05, 0.8, 6, C.or); f.boule(0, 12.45, 2.1, 0.16, 0.16, 0.16, C.or, { n: 7, m: 5 });
    f.medaillon(0, 7.5, 3.32, 1.08, 0.12, 24, C.ardoise); f.medaillon(0, 7.5, 3.4, 0.92, 0.1, 24, '#FFF8E6', 0.7);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2; const t = i % 3 ? 0.07 : 0.13;
      f.boite(Math.sin(a) * 0.76, 7.5 + Math.cos(a) * 0.76 - t / 2, 3.51, t, t, 0.03, C.fer);
    }
    // La porte et ses marches.
    f.medaillon(0, 3.05, 3.44, 1.12, 0.14, 16, C.blanc); f.medaillon(0, 3.05, 3.52, 0.94, 0.12, 16, C.vitre, 1);
    f.boite(0, 0.4, 3.52, 2.2, 2.65, 0.14, C.blanc); f.boite(0, 0.4, 3.6, 1.86, 2.6, 0.12, '#3F7F6B'); f.boite(0, 0.4, 3.64, 0.06, 2.6, 0.12, C.blanc);
    for (const x of [-0.2, 0.2]) f.boule(x, 1.6, 3.76, 0.07, 0.07, 0.07, C.or, { n: 6, m: 4 });
    f.boite(0, 0, 4.7, 3.6, 0.22, 1.3, C.pierre2);
    for (const x of [-4.2, 4.2]) Monde.parterre(f, x, 4.8, 3.6);
    // La cour : une marelle, trois cubes, un tableau noir.
    const pas = [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3], [-0.5, 4], [0.5, 4]]; const tons = ['#F26D85', '#F7C948', '#6CC3E3', '#8BBB4C'];
    pas.forEach(([x, z], i) => f.dans(-5.6, 0.05, 6.4, 0.2, () => f.boite(x * 0.84, 0, z * 0.84, 0.78, 0.03, 0.78, tons[i % 4])));
    f.dans(5.4, 0, 6.7, -0.3, () => {
      f.boite(0, 0, 0, 0.75, 0.75, 0.75, '#E5675C'); f.boite(0.85, 0, 0.1, 0.75, 0.75, 0.75, '#4F8FD9'); f.boite(0.4, 0.75, 0.05, 0.75, 0.75, 0.75, '#F7C948');
    });
  },

  atelier(f) {
    const { C } = Monde; const planche = '#C08050'; const joint = '#A2663B'; const volet = '#2F7478';
    f.boite(0, 0, 0, 13, 0.3, 8.5, C.pierre2);
    f.boite(0, 0.3, -0.4, 12, 3.6, 6.8, planche);
    for (let i = 0; i < 12; i += 1) { f.boite(-5.5 + i, 0.3, 3, 0.07, 3.6, 0.05, joint); f.boite(-5.5 + i, 0.3, -3.8, 0.07, 3.6, 0.05, joint); }
    for (let i = 0; i < 6; i += 1) for (const s of [-1, 1]) f.boite(s * 6, 0.3, -3.3 + i * 1.15, 0.05, 3.6, 0.07, joint);
    for (const x of [-6, 6]) for (const z of [-3.8, 3]) f.boite(x, 0.3, z, 0.36, 3.7, 0.36, C.fer);
    f.boite(0, 3.8, -0.4, 12.4, 0.24, 7.2, C.fer);
    // Le toit en dents de scie : chaque dent laisse entrer le jour par un côté.
    for (let i = 0; i < 4; i += 1) {
      const g = -6.1 + i * 3.05; const d = g + 3.05; const [z0, z1] = [-3.9, 3.1]; const c = [g + 2, 4.5, -0.4];
      f.face([[g, 4.04, z0], [g, 4.04, z1], [d, 6.1, z1], [d, 6.1, z0]], C.zinc, c);
      f.face([[d, 4.04, z0], [d, 4.04, z1], [d, 6.1, z1], [d, 6.1, z0]], C.vitre, c, 1);
      for (const z of [z0, z1]) f.face([[g, 4.04, z], [d, 4.04, z], [d, 6.1, z]], planche, c);
      for (let k = 0; k <= 4; k += 1) f.boite(d + 0.03, 4.04, z0 + ((z1 - z0) * k) / 4, 0.1, 2.06, 0.1, C.fer);
      f.boite(d, 6.04, -0.4, 0.16, 0.12, 7.1, C.fer);
    }
    // La grande porte, ouverte sur l'établi.
    f.boite(0, 0.3, 3.02, 4.2, 3.1, 0.06, '#FFC978', 0.85);
    f.boite(0, 1.1, 3.12, 2.5, 0.16, 0.14, C.bois); for (const x of [-1, 1]) f.boite(x, 0.3, 3.12, 0.14, 0.8, 0.12, C.bois);
    f.boite(-0.6, 1.26, 3.12, 0.55, 0.34, 0.1, '#D9534F'); f.boite(0.5, 1.26, 3.12, 0.12, 0.6, 0.1, C.bois); f.boite(0.5, 1.72, 3.12, 0.46, 0.2, 0.12, C.fer);
    for (const s of [-1, 1]) {
      f.boite(s * 3.05, 0.3, 3.2, 1.9, 3.1, 0.16, volet);
      for (const y of [0.4, 1.75, 3.1]) f.boite(s * 3.05, y, 3.3, 1.8, 0.16, 0.08, C.blanc);
      for (const x of [2.2, 3.9]) f.boite(s * x, 0.4, 3.3, 0.14, 2.8, 0.08, C.blanc);
    }
    f.boite(0, 3.42, 3.22, 8.4, 0.14, 0.24, C.fer);
    for (const s of [-1, 1]) f.dans(s * 6.04, 0, -0.4, s * Math.PI / 2, () => { for (const x of [-1.6, 1.6]) Monde.fenetre(f, x, 1.4, 0, 1.7, 1.4); });
    f.boite(-4.7, 3.6, -2.6, 1.15, 4.3, 1.15, C.brique); f.boite(-4.7, 7.9, -2.6, 1.4, 0.26, 1.4, C.pierre);
    // Dehors : du bois, des pots de peinture, une planche sur ses tréteaux.
    for (const [x, y] of [[0, 0.3], [0.62, 0.3], [1.24, 0.3], [0.31, 0.84], [0.93, 0.84], [0.62, 1.38]]) f.medaillon(4.9 + x, y, 4.2, 0.3, 1.9, 9, C.boisClair);
    for (const [x, z, c] of [[-4.2, 4.6, '#F26D85'], [-3.7, 5.1, '#4F8FD9'], [-4.6, 5.2, '#F7C948']]) { f.cylindre(x, 0, z, 0.24, 0.24, 0.44, 9, '#D8DDE0'); f.cylindre(x, 0.44, z, 0.2, 0.2, 0.03, 9, c); }
    f.dans(-6.2, 0, 5.4, 0.5, () => { f.boite(0, 0.8, 0, 2.6, 0.1, 0.5, C.boisClair); for (const x of [-0.9, 0.9]) for (const z of [-0.2, 0.2]) f.boite(x, 0, z, 0.1, 0.8, 0.1, C.bois); });
  },

  /* La gare regarde la place ; derrière elle passe la voie. */
  gare(f) {
    const { C } = Monde; const mur = '#EAD7B0'; const pierre = C.pierre; const fer = '#2F5D62';
    f.boite(0, 0, 0, 14, 0.3, 8.6, C.pierre2);
    // Le hall au milieu, une aile de chaque côté.
    f.boite(0, 0.3, -0.4, 6, 5.4, 7.2, mur);
    for (const s of [-1, 1]) {
      f.boite(s * 4.8, 0.3, -0.6, 3.8, 3.3, 6, mur); f.boite(s * 4.8, 3.6, -0.6, 4.1, 0.26, 6.4, pierre);
      Monde.toit(f, s * 4.8, 3.86, -0.6, 4.2, 1.5, 6.5, C.ardoise, mur);
      for (const x of [-0.95, 0.95]) Monde.fenetre(f, s * 4.8 + x, 1.2, 2.44, 0.95, 1.6);
      f.dans(s * 6.72, 0, -0.6, s * Math.PI / 2, () => { for (const x of [-1.5, 1.5]) Monde.fenetre(f, x, 1.2, 0, 1, 1.6); });
      f.boite(s * 2.95, 0.3, 3.2, 0.5, 5.4, 0.4, pierre);
    }
    f.boite(0, 5.7, -0.4, 6.5, 0.3, 7.7, pierre);
    // La grande verrière en demi-lune, et son horloge.
    f.medaillon(0, 3.75, 3.2, 1.95, 0.16, 24, pierre); f.medaillon(0, 3.75, 3.3, 1.68, 0.14, 24, C.vitre, 1);
    for (let i = 0; i <= 6; i += 1) { const a = (i / 6) * Math.PI; f.dans(0, 0, 0, 0, () => Pieces.barre(f, [0, 3.75, 3.46], [Math.cos(a) * 1.68, 3.75 + Math.sin(a) * 1.68, 3.46], 0.07, fer)); }
    f.boite(0, 1.5, 3.3, 4, 2.25, 0.32, mur); f.boite(0, 3.66, 3.46, 4, 0.14, 0.2, pierre);
    for (const x of [-1.25, 0, 1.25]) { f.boite(x, 0.3, 3.44, 1.02, 2.5, 0.12, C.blanc); f.boite(x, 0.3, 3.5, 0.84, 2.36, 0.1, C.vitre, 0.9); f.boite(x, 0.3, 3.54, 0.07, 2.36, 0.1, fer); }
    // La marquise de fer et de verre.
    f.face([[-3.4, 3.2, 3.4], [3.4, 3.2, 3.4], [3.4, 2.86, 5.1], [-3.4, 2.86, 5.1]], '#BFE0E6', [0, 2, 4], 0.15);
    f.boite(0, 2.78, 5.1, 6.9, 0.16, 0.1, fer);
    for (let i = 0; i <= 6; i += 1) { const x = -3.4 + i * (6.8 / 6); Pieces.barre(f, [x, 3.24, 3.4], [x, 2.9, 5.1], 0.07, fer); f.face([[x - 0.3, 2.78, 5.14], [x + 0.3, 2.78, 5.14], [x, 2.48, 5.14]], fer, [x, 2.7, 4]); }
    for (const s of [-1, 1]) { f.cylindre(s * 3.2, 0.3, 4.95, 0.1, 0.07, 2.5, 8, fer); f.cylindre(s * 3.2, 0, 4.95, 0.2, 0.16, 0.34, 8, C.pierre2); }
    // Le fronton et l'horloge, que `vivants.js` fait tourner.
    f.dans(0, 6, -0.4, Math.PI / 2, () => Monde.toit(f, 0, 0, 0, 7.6, 2.3, 6.4, C.ardoise, mur));
    f.boite(0, 6.1, 2.95, 2.3, 2.3, 0.8, pierre); f.boite(0, 8.4, 2.95, 2.6, 0.22, 1, C.ardoise);
    f.medaillon(0, 7.25, 3.34, 0.98, 0.14, 22, fer); f.medaillon(0, 7.25, 3.42, 0.84, 0.12, 22, '#FBF6E6', 0.7);
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * 6.2832; f.medaillon(Math.cos(a) * 0.68, 7.25 + Math.sin(a) * 0.68, 3.5, i % 3 ? 0.035 : 0.065, 0.06, 6, C.fer); }
    f.cylindre(0, 8.62, 2.95, 0.06, 0.04, 1, 6, C.fer); f.boite(0.36, 9.2, 2.95, 0.66, 0.36, 0.05, '#D9534F');
    // Des malles, prêtes à partir.
    for (const [x, y, l, h, c] of [[4.4, 0, 1.1, 0.6, '#8E5A34'], [4.3, 0.6, 0.8, 0.44, '#3E7C86'], [5.35, 0, 0.6, 0.85, '#C6563F']]) { f.boite(x, y, 5, l, h, 0.55, c); f.boite(x - l * 0.28, y, 5, 0.08, h + 0.02, 0.58, C.or); f.boite(x + l * 0.28, y, 5, 0.08, h + 0.02, 0.58, C.or); }
    Monde.parterre(f, -5, 5, 2.4);
  },

  /* La voie, dans le repère de la gare : une ligne droite, un quai, un tunnel à
     chaque bout où le train disparaît. */
  VOIE: { z: -8, nord: -62, sud: 13 },
  voie(f) {
    const { C, VOIE } = Monde; const { z, nord, sud } = VOIE; const long = sud - nord; const milieu = (nord + sud) / 2;
    f.boite(milieu, 0, z, long, 0.14, 2.5, '#A79C8B');
    for (let x = nord; x < sud; x += 0.85) f.boite(x, 0.14, z, 0.3, 0.08, 2, C.bois);
    for (const s of [-0.62, 0.62]) f.boite(milieu, 0.22, z + s, long, 0.12, 0.1, '#8D969D');
    // Le quai et son abri.
    f.boite(0, 0, z + 2.35, 17, 0.55, 2, C.pierre2); f.boite(0, 0.55, z + 1.5, 17, 0.03, 0.22, '#F2D06B');
    for (const x of [-6, -2, 2, 6]) { f.cylindre(x, 0.55, z + 2.6, 0.08, 0.06, 2.6, 7, '#2F5D62'); }
    f.boite(0, 3.15, z + 2.4, 14.5, 0.12, 1.9, C.ardoise); f.boite(0, 3, z + 1.45, 14.5, 0.22, 0.08, '#2F5D62');
    // Les tunnels, chacun sous sa butte.
    for (const [x, s] of [[nord, -1], [sud, 1]]) {
      f.boule(x + s * 6, 0, z, 6.6, 5.2, 5.4, C.herbe[0], { n: 12, m: 6, bosse: 0.1 });
      f.boite(x + s * 0.9, 0, z - 1.75, 1.3, 3.3, 0.7, C.pierre); f.boite(x + s * 0.9, 0, z + 1.75, 1.3, 3.3, 0.7, C.pierre); f.boite(x + s * 0.9, 3.1, z, 1.3, 0.8, 4.2, C.pierre);
      f.boite(x + s * 1.2, 0.1, z, 0.9, 3, 2.9, '#1B1F24');
    }
  },

  /* ---------- végétation et mobilier ---------- */
  /* Un étal de marché, sous son auvent rayé. */
  etal(f, x, z, rot, ton) {
    const { C } = Monde;
    f.dans(x, 0, z, rot, () => {
      f.boite(0, 0, 0, 2.8, 0.85, 1.1, C.boisClair); f.boite(0, 0.85, 0, 3, 0.1, 1.3, C.bois);
      for (const a of [-1.4, 1.4]) for (const b of [-0.6, 0.6]) f.boite(a, 0, b, 0.1, 2.3, 0.1, C.bois);
      for (let i = 0; i < 7; i += 1) {
        const g = -1.68 + i * 0.48; const c = [g, 1.8, 0];
        f.face([[g, 2.7, -0.7], [g + 0.48, 2.7, -0.7], [g + 0.48, 2.15, 1.1], [g, 2.15, 1.1]], i % 2 ? C.blanc : ton, c);
        f.face([[g, 2.15, 1.1], [g + 0.48, 2.15, 1.1], [g + 0.48, 1.93, 1.1], [g, 1.93, 1.1]], i % 2 ? C.blanc : ton, c);
      }
      const fruits = ['#E5533D', '#F7A93B', '#8BBB4C', '#F7C948'];
      for (let i = 0; i < 4; i += 1) {
        f.boite(-1.05 + i * 0.7, 0.95, 0.1, 0.6, 0.12, 0.8, C.boisClair);
        for (let k = 0; k < 6; k += 1) f.boule(-1.2 + i * 0.7 + (k % 2) * 0.28, 1.12, -0.14 + Math.floor(k / 2) * 0.24, 0.12, 0.12, 0.12, fruits[i], { n: 6, m: 4 });
      }
    });
  },

  /* Le moulin, au bord du village. Ses ailes sont à part : elles tournent. */
  MOULIN: { x: 35, z: -22, rot: -0.75, r: 2.7, moyeu: 7.6, avant: 2.05 },
  moulin(f) {
    const { C } = Monde;
    f.cylindre(0, 0, 0, 2.7, 2.5, 0.8, 10, C.pierre2); f.cylindre(0, 0.8, 0, 2.4, 1.55, 6, 10, C.pierre);
    f.cylindre(0, 6.8, 0, 1.8, 1.8, 0.24, 10, C.bois); Monde.fleche(f, 0, 7.04, 0, 1.75, 1.9, 10, C.brique2);
    f.boite(0, 0, 2.2, 1.1, 2.2, 0.5, C.bois); Monde.fenetre(f, 0, 4.2, 1.9, 0.7, 0.9);
    f.dans(0, 7.45, 1, 0, () => f.boite(0, 0, 0, 0.36, 0.36, 1.8, C.bois));
  },

  /* Le sapin de la place, en décembre. */
  sapinFete(f, x, z) {
    const { C } = Monde; const boules = ['#E5533D', '#F7C948', '#6CC3E3', '#F3F5F4', '#C86BD9'];
    f.dans(x, 0, z, 0.3, () => {
      f.cylindre(0, 0, 0, 0.9, 0.75, 0.5, 10, C.brique2); f.cylindre(0, 0.4, 0, 0.3, 0.26, 0.8, 7, C.tronc);
      for (let i = 0; i < 5; i += 1) {
        const r = 2.3 - i * 0.42; const y = 1 + i * 1.05;
        f.cylindre(0, y, 0, r, i === 4 ? 0 : r * 0.42, 1.55, 11, i % 2 ? '#2F7A4C' : '#28694A');
        for (let k = 0; k < 9 - i; k += 1) {
          const a = (k / (9 - i)) * 6.2832 + i * 0.7; const c = boules[(k + i) % 5];
          f.boule(Math.cos(a) * r * 0.93, y + 0.1, Math.sin(a) * r * 0.93, 0.15, 0.15, 0.15, c, { n: 6, m: 4, lueur: 1.5 });
        }
      }
      f.boule(0, 6.95, 0, 0.3, 0.38, 0.3, '#FFE08A', { n: 5, m: 3, lueur: 1.6 });
      const cadeaux = [[1.9, 1.3, '#D9534F', '#FFF6E0'], [-1.5, 1.9, '#4F8FD9', '#F7C948'], [0.3, 2.4, '#5FA047', '#FFF6E0'], [-2.3, 0.4, '#C86BD9', '#FFF6E0']];
      for (const [a, b, c, r] of cadeaux) { f.boite(a, 0, b, 0.62, 0.55, 0.62, c); f.boite(a, 0, b, 0.14, 0.58, 0.65, r); f.boite(a, 0, b, 0.65, 0.58, 0.14, r); }
    });
  },

  bonhomme(f, x, z) {
    f.dans(x, 0, z, 0.2, () => {
      f.boule(0, 0.6, 0, 0.72, 0.68, 0.72, '#F7FAFB', { n: 10, m: 7 }); f.boule(0, 1.55, 0, 0.5, 0.48, 0.5, '#F7FAFB', { n: 10, m: 7 }); f.boule(0, 2.25, 0, 0.35, 0.34, 0.35, '#F7FAFB', { n: 10, m: 7 });
      f.boite(0, 1.88, 0, 0.72, 0.16, 0.72, '#D9534F'); f.boite(0.2, 1.4, 0.45, 0.18, 0.5, 0.1, '#D9534F');
      f.cylindre(0, 2.5, 0, 0.4, 0.4, 0.05, 10, '#2B2F36'); f.cylindre(0, 2.55, 0, 0.27, 0.27, 0.42, 10, '#2B2F36');
      for (const s of [-0.12, 0.12]) f.boule(s, 2.32, 0.31, 0.045, 0.045, 0.04, '#22201F', { n: 5, m: 3 });
      f.boite(0, 2.2, 0.45, 0.07, 0.07, 0.3, '#F08A32');
    });
  },

  /* Ampoules sur un fil, entre deux lampadaires. */
  guirlande(f, [x0, z0], [x1, z1]) {
    const tons = ['#FFD98A', '#FF9F8A', '#9FE0B0', '#9CCBFF']; const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.62);
    for (let i = 1; i < n; i += 1) {
      const t = i / n; const y = 3.35 - Math.sin(t * Math.PI) * 0.75;
      f.boule(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.1, 0.13, 0.1, tons[i % 4], { n: 5, m: 3, lueur: 1.4 });
    }
  },

  arbre(f, x, z, type, e, y = 0) {
    const { C } = Monde;
    f.dans(x, y, z, f.alea() * 6.28, () => {
      if (type === 0) {
        f.cylindre(0, 0, 0, 0.24, 0.17, 1.1, 6, C.tronc);
        for (let i = 0; i < 3; i += 1) f.cylindre(0, 0.8 + i * 1.05, 0, 1.5 - i * 0.38, i === 2 ? 0 : 0.45 - i * 0.1, 1.6, 7, i % 2 ? C.sapin2 : C.sapin);
        if (Monde.neige) f.cylindre(0, 3.25, 0, 0.5, 0, 1.3, 7, C.neige);
      } else {
        const c = C.feuille[Math.floor(f.alea() * 4)];
        f.cylindre(0, 0, 0, 0.26, 0.17, 1.9, 6, C.tronc);
        f.boule(0, 2.7, 0, 1.35, 1.25, 1.35, c, { n: 7, m: 4, bosse: 0.2 });
        if (type === 2) f.boule(0.75, 2.1, 0.3, 0.8, 0.72, 0.8, c, { n: 6, m: 4, bosse: 0.2 });
      }
    }, e);
  },

  banc(f, x, z, rot) {
    const { C } = Monde;
    f.dans(x, 0, z, rot, () => {
      f.boite(0, 0.42, 0, 1.7, 0.1, 0.5, C.boisClair); f.boite(0, 0.7, -0.24, 1.7, 0.4, 0.08, C.boisClair);
      for (const s of [-0.7, 0.7]) f.boite(s, 0, 0, 0.1, 0.42, 0.45, C.fer);
    });
  },
});
