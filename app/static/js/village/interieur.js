/* L'intérieur des bâtiments : la coque commune.

   Un bâtiment se déclare dans `App.interieur.LIEUX` : son nom, et ses vues,
   chacune avec la fonction qui remplit la page. Les onglets, le retour au
   village, le rafraîchissement et les messages sont ici, une fois pour toutes. */
App.interieur = {
  LIEUX: {},          // id : { nom, vues: [[id, nom, rendu]], entrer }
  lieu: null,
  vue: null,

  async ouvrir(lieu) {
    const I = App.interieur; const l = I.LIEUX[lieu];
    if (I.lieu !== lieu) I.vue = l.vues[0][0];
    I.lieu = lieu;
    if (l.entrer) l.entrer();
    App.el('#co-nom').replaceChildren(App.icone(lieu), l.nom);
    I.replier(false);
    const nav = App.el('#co-vues');
    App.clear(nav);
    nav.hidden = l.vues.length < 2;
    nav.append(...l.vues.map(([id, nom]) => App.h('button', { class: 'tab', dataset: { vue: id }, onclick: () => I.montrer(id) }, App.icone(`v_${id}`), nom)));
    await I.montrer(I.vue);
  },

  async montrer(vue, { stable } = {}) {
    const I = App.interieur; I.vue = vue;
    App.els('#co-vues .tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.vue === vue);
      b.setAttribute('aria-current', b.dataset.vue === vue ? 'page' : 'false');
    });
    const page = App.h('div', { class: `co-page${stable ? ' stable' : ''}` });
    // Un numéro par affichage : une réponse lente ne doit pas écraser la vue
    // qu'on a ouverte entre-temps.
    const numero = (I.numero = (I.numero || 0) + 1);
    try {
      await I.LIEUX[I.lieu].vues.find((v) => v[0] === vue)[2](page);
    } catch (e) {
      page.append(App.h('p', { class: 'co-vide' }, e.message));
    }
    if (numero !== I.numero) return;
    const hote = App.el('#co-corps');
    // Le champ où l'on écrivait garde le focus : ajouter cinq tâches de suite ne
    // doit pas demander cinq clics.
    const actif = hote.contains(document.activeElement) && document.activeElement.dataset.cle;
    I.quitter();
    const haut = hote.scrollTop;
    App.clear(hote); hote.append(page);
    hote.scrollTop = stable ? haut : 0;
    if (page.apres) page.apres();
    const champ = actif && hote.querySelector(`[data-cle="${actif}"]`);
    if (champ) champ.focus({ preventScroll: true });
  },

  /* Écarte la page pour regarder la pièce, ou la rouvre. */
  replier(oui) {
    App.el('#coffre').classList.toggle('replie', oui);
    App.el('#co-fenetre').inert = oui;
    const b = App.el('#co-voir');
    b.setAttribute('aria-pressed', String(oui));
    b.replaceChildren(App.icone('piece'), oui ? 'Rouvrir la page' : 'Voir la pièce');
  },

  /* La vue s'en va : elle enregistre ce qu'elle tenait encore, et s'arrête. */
  quitter() {
    const I = App.interieur; const f = I.quitterVue; I.quitterVue = null;
    if (f) f();
  },

  /* Redessine sans rejouer l'entrée ni perdre la position. */
  rafraichir() { return App.interieur.montrer(App.interieur.vue, { stable: true }); },

  /* Exécute un geste, montre l'erreur s'il échoue, puis redessine. */
  async faire(geste, message) {
    try {
      await geste();
    } catch (e) { App.toast(e.message, 'error', 6000); return false; }
    if (message) App.toast(message, 'success');
    await App.interieur.rafraichir();
    return true;
  },
};

window.addEventListener('keydown', (e) => {
  // Échap ferme d'abord ce qui est ouvert ; sinon, il ramène dehors.
  if (e.key !== 'Escape' || !App.interieur.LIEUX[App.lieux.courant] || App.revision.ouverte) return;
  if (!App.el('#modal-backdrop').hidden || e.target.closest('input, textarea, select, details[open]')) return;
  App.lieux.aller('village');
}, true);

/* ---------- fiches : les gestes communs à l'atelier et à l'école ---------- */
App.fiches = {
  creer: (table, champs) => App.api.post(`/api/fiches/${table}`, champs),
  modifier: (table, id, champs) => App.api.put(`/api/fiches/${table}/${id}`, champs),
  ranger: (table, ids) => App.api.put(`/api/ordre/${table}`, { ids }),

  /* Supprime tout de suite, et propose d'annuler : une question à chaque fois
     finit par ne plus être lue. */
  async supprimer(table, id, message) {
    try {
      const { jeton } = await App.api.del(`/api/fiches/${table}/${id}`);
      await App.interieur.rafraichir();
      App.toast(message, 'info', 7000, {
        libelle: 'Annuler', faire: () => App.interieur.faire(() => App.api.post(`/api/annuler/${jeton}`)),
      });
    } catch (e) { App.toast(e.message, 'error', 6000); }
  },

  /* Fenêtre de création ou de modification. `champs` : [[nom, libellé, champ,
     options], ...]. `fiche` vide : création. */
  editer({ table, titre, fiche, champs, fixes = {}, supprime, apres }) {
    const form = App.h('form', { class: 'form-grid' }, champs.map(([, libelle, champ, options]) => App.field(libelle, champ, options)));
    const enregistrer = async (e) => {
      if (e) e.preventDefault();
      const valeurs = { ...App.formValues(form), ...fixes };
      try {
        const r = fiche ? await App.fiches.modifier(table, fiche.id, valeurs) : await App.fiches.creer(table, valeurs);
        App.modal.close();
        if (apres) await apres(r);
        await App.interieur.rafraichir();
      } catch (err) { App.toast(err.message, 'error', 6000); }
    };
    form.addEventListener('submit', enregistrer);
    // Un formulaire à plusieurs champs ne part à la touche Entrée que s'il a un
    // bouton d'envoi, et le nôtre est dans le pied de la fenêtre.
    form.append(App.h('button', { type: 'submit', hidden: true }));
    App.modal.open({
      title: titre, body: form,
      footer: [fiche && supprime ? App.h('button', {
        class: 'btn danger', style: 'margin-right:auto',
        onclick: () => { App.modal.close(); if (supprime.avant) supprime.avant(); App.fiches.supprimer(table, fiche.id, supprime.message); },
      }, 'Supprimer') : null,
      App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
      App.h('button', { class: 'btn primary', onclick: enregistrer }, fiche ? 'Enregistrer' : 'Ajouter')].filter(Boolean),
    });
  },
};

/* ---------- petites pièces ---------- */
App.teinte = (n) => `--teinte:var(--actif-${(n ?? 8) + 1})`;

App.duree = function (minutes) {
  const m = Math.round(minutes);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
};

App.pluriel = (n, mot, plus = `${mot}s`) => `${App.fmt.num(n, 0)} ${n > 1 ? plus : mot}`;

/* Choix d'une teinte parmi huit, lu comme n'importe quel champ nommé. */
App.champCouleur = function (valeur = 0) {
  const cache = App.h('input', { type: 'hidden', name: 'couleur', value: String(valeur) });
  const hote = App.h('div', { class: 'teintes', role: 'group', 'aria-label': 'Couleur' }, cache);
  for (let i = 0; i < 8; i += 1) {
    hote.append(App.h('button', {
      type: 'button', class: 'teinte', style: App.teinte(i), 'aria-label': `Couleur ${i + 1}`, 'aria-pressed': String(i === valeur),
      onclick: (e) => {
        cache.value = String(i);
        App.els('button', hote).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      },
    }));
  }
  return hote;
};

/* Anneau de progression, avec son contenu au centre. */
App.anneau = function (part, contenu, { taille = 46, titre } = {}) {
  const deg = Math.round(Math.max(0, Math.min(1, part)) * 360);
  return App.h('span', { class: 'anneau', style: `--part:${deg}deg;--taille:${taille}px`, title: titre || '' }, App.h('span', {}, contenu));
};

App.vide = (texte, action) => App.h('div', { class: 'co-vide' }, App.h('p', {}, texte), action || null);

/* Carré de calendrier par jour, une colonne par semaine. `valeur(iso)` rend un
   niveau de 0 à 4, `bulle(iso)` ce que dit l'infobulle. */
App.calendrierActivite = function ({ semaines = 26, valeur, bulle }) {
  const auj = new Date(`${App.todayISO()}T12:00`);
  const debut = new Date(auj); debut.setDate(auj.getDate() - ((auj.getDay() + 6) % 7) - (semaines - 1) * 7);
  const grille = App.h('div', { class: 'activite', role: 'img', 'aria-label': `Activité des ${semaines} dernières semaines` });
  for (const d = new Date(debut); d <= auj; d.setDate(d.getDate() + 1)) {
    const iso = App.isoDe(d);
    grille.append(App.h('i', { dataset: { n: String(valeur(iso)) }, title: `${App.fmt.date(iso)} : ${bulle(iso)}` }));
  }
  return App.h('div', { class: 'activite-cadre' }, grille);
};
App.isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
App.decalerJour = function (iso, n) { const d = new Date(`${iso}T12:00`); d.setDate(d.getDate() + n); return App.isoDe(d); };

/* Zone où déposer un fichier, ou cliquer pour le choisir. */
App.zoneDepot = function ({ titre, detail, accept, multiple, recevoir }) {
  const input = App.h('input', { type: 'file', accept, multiple, hidden: true });
  const zone = App.h('div', { class: 'depot', role: 'button', tabindex: '0' }, input,
    App.h('div', { class: 'depot-titre' }, titre), App.h('div', { class: 'depot-sub' }, detail));
  const prendre = async (liste) => {
    if (!liste.length || zone.classList.contains('occupe')) return;
    zone.classList.add('occupe');
    try { await recevoir([...liste]); } catch (e) { App.toast(e.message, 'error', 6000); } finally { zone.classList.remove('occupe'); input.value = ''; }
  };
  zone.addEventListener('click', (e) => { if (e.target !== input) input.click(); });
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => prendre(input.files));
  for (const n of ['dragover', 'dragenter']) zone.addEventListener(n, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add('survol'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('survol'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('survol'); prendre(e.dataTransfer.files); });
  return zone;
};

App.envoyerFichier = async function (url, fichier, champs = {}) {
  const form = new FormData();
  form.append('fichier', fichier);
  for (const [k, v] of Object.entries(champs)) form.append(k, v);
  return App.api.lire(await fetch(url, { method: 'POST', body: form }));
};

/* La carte des liens et sa légende. `noms` : { genre: libellé }. */
App.pageCarte = function (page, graphe, { noms = CarteLiens.GENRES, vide, ouvrir }) {
  if (!graphe.noeuds.length) { page.append(App.h('div', { class: 'card' }, App.vide(vide))); return; }
  const canvas = App.h('canvas', { role: 'img', 'aria-label': 'Carte des liens. La même information figure dans chaque fiche.' });
  const presents = new Set(graphe.noeuds.map((n) => n.genre));
  page.append(App.h('div', { class: 'card co-carte' }, canvas, App.h('div', { class: 'co-legende' },
    Object.keys(noms).filter((k) => presents.has(k)).map((k) => App.h('span', {},
      App.h('i', { class: `forme-${k}`, style: `background:var(${CarteLiens.COULEURS[k]})` }), noms[k])))));
  page.apres = () => {
    const carte = new CarteLiens(canvas, graphe, ouvrir);
    App.interieur.quitterVue = () => carte.fermer();
  };
};
