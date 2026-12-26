/* La pièce où s'ouvre la page : une image 3D derrière le verre.

   Rien n'y bouge tout seul. On redessine quand on entre, quand la souris fait
   glisser le regard, et quand le jour change ; le reste du temps la carte
   graphique ne fait rien, et la page défile sans rien recalculer. */
App.scene = {
  LIEUX: ['banque', 'bibliotheque', 'hopital', 'ecole', 'atelier', 'gare'],
  regard: [0, 0], voulu: [0, 0], entree: 1, cles: {},

  preparer() {
    const S = App.scene;
    if (S.r || S.absente) return;
    S.canvas = App.el('#piece');
    try { S.r = new Rendu3D(S.canvas); } catch (e) { S.absente = true; document.documentElement.classList.add('sans-piece'); return; }
    window.addEventListener('pointermove', (e) => {
      if (!S.lieu || S.lente || S.econome()) return;
      S.voulu = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
      S.reveiller();
    }, { passive: true });
    new ResizeObserver(() => S.reveiller()).observe(S.canvas);
    new MutationObserver(() => S.reveiller()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    S.canvas.addEventListener('webglcontextlost', () => window.location.reload());
  },

  econome: () => document.documentElement.dataset.anim === 'econome',

  /* Une pièce se construit à la première visite, puis reste en mémoire. */
  maillage(lieu) {
    const S = App.scene; const cle = App.village.jeu ? App.village.jeu.decorCle : '';
    if (S.cles[lieu] && S.cles[lieu].cle === cle) return S.cles[lieu];
    if (S.cles[lieu]) S.r.liberer(S.cles[lieu].m);
    if (!Monde.C) Monde.C = { ...Monde.BASE };
    const f = new Forme(11); const lampes = Pieces[lieu](f);
    S.cles[lieu] = { cle, lampes, m: S.r.maillage(f) };
    return S.cles[lieu];
  },

  ouvrir(lieu) {
    const S = App.scene;
    if (App.lieux.classique || !S.LIEUX.includes(lieu)) return;
    S.preparer();
    if (S.absente) return;
    S.lieu = lieu; S.entree = S.econome() ? 1 : 0; S.regard = [0, 0]; S.voulu = [0, 0];
    S.r.nuit = S.nuit(); S.piece = S.maillage(lieu);
    S.dessiner(); S.reveiller();
  },

  fermer() { App.scene.lieu = null; },
  nuit: () => (App.currentTheme() === 'dark' ? 1 : 0),

  reveiller() {
    const S = App.scene;
    if (S.boucle || !S.lieu) return;
    let avant = null;
    S.boucle = true;
    const image = (t) => {
      if (!S.lieu) { S.boucle = false; return; }
      const ms = avant === null ? 16 : t - avant; avant = t;
      const reste = S.avancer(Math.min(0.05, ms / 1000));
      S.dessiner(); S.mesurer(ms);
      if (reste) requestAnimationFrame(image); else S.boucle = false;
    };
    requestAnimationFrame(image);
  },

  /* Rend vrai tant que quelque chose bouge encore. */
  avancer(dt) {
    const S = App.scene; const but = S.nuit();
    S.entree = Math.min(1, S.entree + dt / 1.5);
    S.regard = S.regard.map((v, i) => v + (S.voulu[i] - v) * Math.min(1, dt * 4));
    S.r.nuit += (but - S.r.nuit) * Math.min(1, dt * 4);
    if (Math.abs(but - S.r.nuit) < 0.004) S.r.nuit = but;
    return S.entree < 1 || S.r.nuit !== but || S.regard.some((v, i) => Math.abs(S.voulu[i] - v) > 0.002);
  },

  /* Machine modeste : la pièce reste, elle ne suit plus la souris. */
  mesurer(ms) {
    const S = App.scene; if (ms > 400 || S.entree < 1) return;
    S.releve = [...(S.releve || []), ms];
    if (S.releve.length < 24) return;
    if (S.releve.sort((a, b) => a - b)[12] > 34) { S.lente = true; S.voulu = [0, 0]; }
    S.releve = [];
  },

  dessiner() {
    const S = App.scene; const c = S.canvas; const dpr = Math.min(window.devicePixelRatio || 1, S.lente ? 1 : 1.75);
    const l = Math.round(c.clientWidth * dpr); const h = Math.round(c.clientHeight * dpr);
    if (!l || !h || !S.piece) return;
    if (c.width !== l || c.height !== h) { c.width = l; c.height = h; }
    const e = 1 - (1 - S.entree) ** 3; const [x, y] = S.regard;
    const oeil = [x * 0.55, 3.15 - y * 0.22, 7.5 - e * 1.5];
    // Étroit et haut, il faut ouvrir l'angle pour garder les murs à l'image.
    const fov = l < h ? 1.25 : 1.02;
    S.r.lampes = S.piece.lampes;
    S.r.image([{ m: S.piece.m }], {
      oeil, cible: [x * 1.1, 3.05 - y * 0.5, Pieces.FOND], fov, temps: 0, angle: 0,
      soleil: S.r.nuit > 0.5 ? [-0.5, 0.62, 0.3] : [-0.74, 0.6, 0.3], cadre: 15, piece: [Pieces.LARGE, Pieces.HAUT, Pieces.FOND],
    });
  },
};
