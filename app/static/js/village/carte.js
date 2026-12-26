/* La carte du monde : des lieux, des trajets, et les pays où l'on est allé.

   Le fond (Natural Earth, domaine public) est embarqué : aucune tuile n'est
   demandée à personne, et la carte marche sans réseau. Projection de Mercator,
   comptée en degrés d'équateur pour garder des nombres lisibles. */
App.geo = {
  /* Lu une seule fois, à la première carte ouverte. */
  charger() {
    if (!App.geo.promesse) App.geo.promesse = fetch('/static/geo/monde.json').then((r) => r.json()).then(App.geo.preparer).catch((e) => { App.geo.promesse = null; throw e; });
    return App.geo.promesse;
  },

  mercator: (lat) => (-180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (Math.max(-84, Math.min(84, lat)) * Math.PI) / 360)),
  plat: (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[’'-]/g, ' ').trim(),

  preparer({ echelle, pays, villes }) {
    const { mercator, plat } = App.geo;
    const noms = {};
    const formes = pays.map(([code, nom, anneaux]) => {
      if (code) noms[code] = nom.charAt(0).toUpperCase() + nom.slice(1);
      const trace = new Path2D();
      for (const a of anneaux) {
        // Le premier point est absolu, les suivants sont des écarts.
        let [x, y] = a; trace.moveTo(x / echelle, mercator(y / echelle));
        for (let i = 2; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; trace.lineTo(x / echelle, mercator(y / echelle)); }
        trace.closePath();
      }
      return { code, trace };
    });
    return { formes, noms, villes: villes.map(([nom, autre, code, lat, lon]) => ({ nom, code, lat, lon, cle: plat(nom), cle2: plat(autre) })) };
  },

  /* Les villes viennent de la plus peuplée à la moins peuplée : à égalité, la
     première est la bonne. */
  chercher(geo, texte, maxi = 6) {
    const q = App.geo.plat(texte);
    if (q.length < 2) return [];
    const debut = geo.villes.filter((v) => v.cle.startsWith(q) || v.cle2.startsWith(q));
    return debut.concat(geo.villes.filter((v) => !debut.includes(v) && (v.cle.includes(q) || v.cle2.includes(q)))).slice(0, maxi);
  },
};

class CarteMonde {
  /* `points` : [{ nom, detail, lat, lon, teinte, numero, ouvrir }]. `trajets` :
     [{ teinte, points: [[lat, lon], …] }]. `fixe` : une vignette, sans gestes. */
  constructor(canvas, geo, { points = [], trajets = [], pays = [], fixe = false, monde = false }) {
    const { mercator } = App.geo;
    this.canvas = canvas; this.geo = geo; this.fixe = fixe; this.monde = monde; this.pays = new Set(pays);
    this.points = points.map((p) => ({ ...p, x: p.lon, y: mercator(p.lat) }));
    this.trajets = trajets.map((t) => ({ teinte: t.teinte, points: t.points.map(([lat, lon]) => [lon, mercator(lat)]) }));
    if (!fixe) this.ecouter();
    this.taille = new ResizeObserver(() => { if (!this.bouge) this.cadrer(); this.demander(); });
    this.taille.observe(canvas);
    this.theme = new MutationObserver(() => this.demander());
    this.theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  fermer() { this.taille.disconnect(); this.theme.disconnect(); this.ferme = true; }

  cadrer() {
    const l = this.canvas.clientWidth; const h = this.canvas.clientHeight;
    if (!l || !h) return;
    const { mercator } = App.geo;
    // Le monde se cadre sans les pôles, où il n'y a rien à montrer.
    const tout = [[-170, mercator(74)], [180, mercator(-56)]];
    const p = this.monde || !this.points.length ? tout : this.points.map((q) => [q.x, q.y]);
    const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const m = this.fixe ? 26 : 56;
    const e = Math.min((l - (p === tout ? 0 : m * 2)) / Math.max(x1 - x0, 5), (h - (p === tout ? 0 : m * 2)) / Math.max(y1 - y0, 3));
    this.mini = Math.min(e, l / 350) * 0.8;
    this.vue = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, e };
  }

  demander() {
    if (this.prevu || this.ferme) return;
    this.prevu = requestAnimationFrame(() => { this.prevu = null; this.dessiner(); });
  }

  ecran(p) { return [(p.x - this.vue.x) * this.vue.e + this.canvas.clientWidth / 2, (p.y - this.vue.y) * this.vue.e + this.canvas.clientHeight / 2]; }

  sous(e) {
    const r = this.canvas.getBoundingClientRect(); let mieux = null; let d = 15;
    for (const p of this.points) { const [x, y] = this.ecran(p); const q = Math.hypot(x - (e.clientX - r.left), y - (e.clientY - r.top)); if (q < d) { d = q; mieux = p; } }
    return mieux;
  }

  /* Zoome en gardant sous le doigt ce qui s'y trouvait. */
  zoomer(facteur, px = this.canvas.clientWidth / 2, py = this.canvas.clientHeight / 2) {
    const v = this.vue; const dx = px - this.canvas.clientWidth / 2; const dy = py - this.canvas.clientHeight / 2;
    const e = Math.max(this.mini, Math.min(220, v.e * facteur));
    v.x += dx / v.e - dx / e; v.y += dy / v.e - dy / e; v.e = e; this.bouge = true; this.demander();
  }

  ecouter() {
    const c = this.canvas; let depart = null; c.style.cursor = 'grab';
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); depart = { x: e.clientX, y: e.clientY, v: { ...this.vue }, p: this.sous(e), bouge: false }; });
    c.addEventListener('pointermove', (e) => {
      if (!depart) {
        const p = this.sous(e);
        if (p !== this.survol) { this.survol = p; c.style.cursor = p && p.ouvrir ? 'pointer' : 'grab'; this.demander(); }
        return;
      }
      const dx = e.clientX - depart.x; const dy = e.clientY - depart.y;
      if (!depart.bouge && Math.hypot(dx, dy) < 4) return;
      depart.bouge = true; this.bouge = true; c.style.cursor = 'grabbing';
      this.vue.x = depart.v.x - dx / this.vue.e; this.vue.y = depart.v.y - dy / this.vue.e; this.demander();
    });
    c.addEventListener('pointerup', () => { if (depart && !depart.bouge && depart.p && depart.p.ouvrir) depart.p.ouvrir(); depart = null; c.style.cursor = 'grab'; });
    c.addEventListener('pointercancel', () => { depart = null; });
    c.addEventListener('pointerleave', () => { if (!depart && this.survol) { this.survol = null; this.demander(); } });
    c.addEventListener('wheel', (e) => { e.preventDefault(); const r = c.getBoundingClientRect(); this.zoomer(Math.exp(-e.deltaY * 0.0014), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }

  dessiner() {
    const c = this.canvas; const dpr = window.devicePixelRatio || 1; const l = c.clientWidth; const h = c.clientHeight;
    if (!l) return;
    if (!this.vue) this.cadrer();
    if (c.width !== Math.round(l * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(l * dpr); c.height = Math.round(h * dpr); }
    const x = c.getContext('2d'); const css = getComputedStyle(document.documentElement); const v = (n) => css.getPropertyValue(n).trim();
    const { e } = this.vue; const teinte = (n) => v(`--actif-${(n ?? 0) + 1}`);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    x.setTransform(dpr * e, 0, 0, dpr * e, dpr * (l / 2 - this.vue.x * e), dpr * (h / 2 - this.vue.y * e));
    x.lineWidth = 0.8 / e; x.lineJoin = 'round'; x.strokeStyle = v('--carte-mer');
    for (const f of this.geo.formes) { x.fillStyle = v(f.code && this.pays.has(f.code) ? '--carte-visite' : '--carte-terre'); x.fill(f.trace, 'evenodd'); x.stroke(f.trace); }

    // Le reste se dessine en pixels : un point garde sa taille au zoom.
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.lineWidth = this.fixe ? 1.6 : 2.2;
    for (const t of this.trajets) {
      x.strokeStyle = teinte(t.teinte); x.globalAlpha = 0.75; x.beginPath();
      t.points.forEach((p, i) => {
        const [bx, by] = this.ecran({ x: p[0], y: p[1] });
        if (!i) { x.moveTo(bx, by); return; }
        const [ax, ay] = this.ecran({ x: t.points[i - 1][0], y: t.points[i - 1][1] });
        // Une courbe légère : un aller et son retour ne se recouvrent pas.
        x.quadraticCurveTo((ax + bx) / 2 + (by - ay) * 0.14, (ay + by) / 2 - (bx - ax) * 0.14, bx, by);
      });
      x.stroke();
    }
    x.globalAlpha = 1;
    const surface = v('--bg-surface'); const r = this.fixe ? 3.6 : 6;
    for (const p of this.points) {
      const [px, py] = this.ecran(p);
      x.fillStyle = teinte(p.teinte); x.strokeStyle = surface; x.lineWidth = this.fixe ? 1.4 : 2;
      x.beginPath(); x.arc(px, py, p === this.survol ? r + 2.5 : r, 0, 6.2832); x.fill(); x.stroke();
    }
    if (this.fixe) return;
    // Un nom ne s'écrit que s'il a la place ; celui qu'on survole l'a toujours.
    const police = v('--font-sans'); const prises = []; const encre = v('--text-primary');
    x.textBaseline = 'middle';
    const ordre = this.survol ? [this.survol, ...this.points.filter((p) => p !== this.survol)] : this.points;
    for (const p of ordre) {
      const [px, py] = this.ecran(p);
      if (px < -80 || px > l + 80 || py < -20 || py > h + 20) continue;
      const vif = p === this.survol; x.font = `${vif ? 600 : 500} 12px ${police}`;
      const w = x.measureText(p.nom).width; const place = [[r + 5, 0], [-w - r - 5, 0], [-w / 2, -r - 10], [-w / 2, r + 11]]
        .map(([a, b]) => [px + a, py + b]).find(([a, b]) => vif || (a > 2 && a + w < l - 2 && !prises.some((q) => a < q[2] && a + w > q[0] && b - 7 < q[3] && b + 7 > q[1])));
      if (!place) continue;
      if (vif && place[0] + w > l - 4) place[0] = px - w - r - 5;
      prises.push([place[0] - 3, place[1] - 8, place[0] + w + 3, place[1] + (vif ? 24 : 8)]);
      x.lineWidth = 3.5; x.strokeStyle = surface; x.strokeText(p.nom, ...place); x.fillStyle = encre; x.fillText(p.nom, ...place);
      if (vif && p.detail) { x.font = `400 11.5px ${police}`; x.strokeText(p.detail, place[0], place[1] + 15); x.fillStyle = v('--text-secondary'); x.fillText(p.detail, place[0], place[1] + 15); }
    }
  }
}
