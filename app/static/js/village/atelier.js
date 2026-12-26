/* L'atelier : une carte par projet, rangées par catégorie. Dans le projet,
   l'arborescence de ses dossiers. */
App.atelier = {
  projet: null,        // projet ouvert
  GIT: /^https?:\/\/(www\.)?(github|gitlab)\.com\//i,
  CATEGORIES: [['mecanique', 'Mécanique'], ['impression', 'Impression 3D'], ['calcul', 'Simulation et calcul'], ['donnees', 'Données et IA'], ['logiciel', 'Logiciels et sites'],
    ['electronique', 'Électronique'], ['image', 'Photo et vidéo'], ['', 'Autres projets']],
  STATUTS: { actif: 'En cours', pause: 'En pause', termine: 'Terminé', cote: 'Mis de côté' },

  async vueProjets(page) {
    const A = App.atelier; const projets = await App.api.get('/api/atelier/projets');
    const ouvert = projets.find((p) => p.id === A.projet);
    if (ouvert) { A.pageProjet(page, ouvert); return; }
    A.projet = null;
    page.append(App.h('div', { class: 'co-barre' }, App.h('span', { class: 'co-pousse' }), App.h('button', { class: 'btn primary', onclick: () => A.editerProjet() }, 'Nouveau projet')));
    if (!projets.length) { page.append(App.h('div', { class: 'card' }, App.vide('Donnez un nom au projet et son dossier : la catégorie se trouve toute seule.'))); return; }
    const grille = (liste) => App.h('div', { class: 'co-grille' }, liste.map(A.carte));
    const enVue = projets.filter((p) => p.statut !== 'cote'); const cote = projets.filter((p) => p.statut === 'cote');
    for (const [cle, nom] of A.CATEGORIES) {
      const siens = enVue.filter((p) => p.categorie === cle);
      if (siens.length) page.append(App.h('h3', { class: 'co-titre projets-titre' }, App.icone(`cat_${cle || 'autre'}`), nom), grille(siens));
    }
    if (cote.length) page.append(App.note(`Mis de côté (${cote.length})`, grille(cote)));
  },

  aller(id) { App.atelier.projet = id; return App.interieur.montrer('projets'); },

  depot: (p) => p.liens.find((l) => l.genre === 'web' && App.atelier.GIT.test(l.cible)),

  carte(p) {
    const A = App.atelier;
    return App.h('button', { class: 'card projet', onclick: () => A.aller(p.id) }, App.h('span', { class: 'projet-nom' }, p.nom),
      p.resume ? App.h('span', { class: 'projet-recap' }, p.resume) : null,
      App.h('span', { class: 'projet-pied' }, p.statut === 'cote' ? null : A.STATUTS[p.statut], A.depot(p) ? App.h('span', { class: 'projet-git' }, App.icone('git'), 'Git') : null));
  },

  /* Un projet : son récapitulatif, son dépôt, et l'arborescence de ses fichiers. */
  pageProjet(page, p) {
    const A = App.atelier; const depot = A.depot(p); const ordre = { dossier: 0, fichier: 1, web: 2 };
    const liens = p.liens.filter((l) => l !== depot).sort((a, b) => ordre[a.genre] - ordre[b.genre]);
    // Le premier dossier se montre déplié ; un disque Linux attend qu'on l'ouvre.
    const premier = liens.find((l) => l.genre === 'dossier' && !l.absent && !l.distant);
    page.append(App.h('div', { class: 'co-barre' }, App.h('button', { class: 'btn', onclick: () => A.aller(null) }, '‹ Projets'), App.h('span', { class: 'co-pousse' }),
      depot ? App.h('a', { class: 'btn', href: depot.cible, target: '_blank', rel: 'noreferrer noopener' }, App.icone('git'), 'Voir sur Git') : null, App.h('button', { class: 'btn', onclick: () => A.editerProjet(p) }, 'Modifier')),
    App.h('section', { class: 'card' }, App.h('h2', { class: 'projet-titre' }, App.icone(`cat_${p.categorie || 'autre'}`), p.nom), p.resume ? App.h('div', { class: 'projet-texte' }, App.markdown(p.resume)) : null),
    App.h('section', { class: 'card arborescence' }, liens.length ? liens.map((l) => A.lien(p, l, l === premier)) : App.arbre.vide('Aucun dossier relié à ce projet.'),
      App.h('button', { class: 'lien-discret arbre-ajout', onclick: () => A.editerLien(p) }, 'Ajouter un dossier ou un lien')));
  },

  lien(p, l, ouvert) {
    const A = App.atelier; const modifier = App.arbre.action('Modifier', () => A.editerLien(p, l));
    if (l.absent) return App.arbre.feuille({ nom: l.nom_affiche, icone: 'absent', infos: 'Introuvable', titre: l.cible, faire: () => A.editerLien(p, l) });
    if (l.genre === 'web') return App.arbre.feuille({ nom: l.nom_affiche, icone: A.GIT.test(l.cible) ? 'git' : 'web', href: l.cible, actions: [modifier] });
    if (l.genre === 'fichier') return App.arbre.feuille({ nom: l.nom_affiche, icone: App.arbre.iconeDe(l.cible.split('.').pop()), titre: l.cible, faire: () => A.ouvrirLien(l), actions: [modifier] });
    return A.branche(l, '', l.nom_affiche, [modifier], ouvert);
  },

  /* Un dossier du disque : son contenu est relu à chaque ouverture. */
  branche(l, sous, nom, actions = [], ouvert = false) {
    const A = App.atelier; const vers = (n) => (sous ? `${sous}/${n}` : n);
    return App.arbre.dossier({
      cle: `disque:${l.id}:${sous}`, nom, ouvert, infos: !sous && l.distant ? 'Linux' : null, actions: [App.arbre.action('Ouvrir', () => A.ouvrirLien(l, sous)), ...actions],
      enfants: async () => {
        const r = await App.api.get(`/api/atelier/liens/${l.id}/contenu?sous=${encodeURIComponent(sous)}`);
        return [...r.entrees.map((x) => (x.dossier ? A.branche(l, vers(x.nom), x.nom)
          : App.arbre.feuille({ nom: x.nom, icone: App.arbre.iconeDe(x.nom.split('.').pop()), infos: A.poids(x.taille), titre: `${x.nom}, modifié le ${App.fmt.date(x.date)}`, faire: () => A.ouvrirLien(l, vers(x.nom)) }))),
        r.reste ? App.arbre.vide(`Et ${App.pluriel(r.reste, 'autre')}. Ouvrez le dossier pour tout voir.`) : null, r.entrees.length ? null : App.arbre.vide('Dossier vide.')];
      },
    });
  },

  async ouvrirLien(l, sous = '') {
    try {
      const { fait } = await App.api.post(`/api/atelier/liens/${l.id}/ouvrir`, { sous });
      if (fait === 'montre') App.toast('Montré dans son dossier : l’application ne lance pas les programmes.', 'info', 5000);
    } catch (e) { App.toast(e.message, 'error', 6000); }
  },

  poids: (o) => (o < 1e6 ? `${Math.max(1, Math.round(o / 1e3))} Ko` : o < 1e9 ? `${App.fmt.num(o / 1e6, 1)} Mo` : `${App.fmt.num(o / 1e9, 1)} Go`),

  editerLien(p, l) {
    App.fiches.editer({
      table: 'projet_liens', titre: l ? 'Modifier le lien' : 'Ajouter un dossier ou un lien', fiche: l, fixes: { projet_id: p.id }, supprime: { message: 'Lien retiré. Vos fichiers n’ont pas bougé.' },
      champs: [['cible', 'Dossier, fichier ou adresse web', App.input('cible', { value: l ? l.cible : '', maxlength: 1000, placeholder: 'C:\\Users\\…\\Mon projet' }), { full: true }],
        ['nom', 'Nom affiché', App.input('nom', { value: l ? l.nom : '', maxlength: 120, placeholder: 'Facultatif' }), { full: true }],
        ['', 'Astuce', App.h('p', { class: 'hint' }, 'Dans l’explorateur : clic droit sur le dossier, puis « Copier en tant que chemin ».'), { full: true }]],
    });
  },

  editerProjet(p) {
    const A = App.atelier;
    const resume = App.h('textarea', { name: 'resume', rows: 3, maxlength: 2000, placeholder: 'Deux phrases : ce que c’est, où il en est.' }); resume.value = p ? p.resume : '';
    const cible = p ? null : App.input('_cible', { maxlength: 1000, placeholder: 'C:\\Users\\…\\Mon projet, ou https://github.com/…' });
    App.fiches.editer({
      table: 'projets', titre: p ? 'Modifier le projet' : 'Nouveau projet', fiche: p, supprime: { message: 'Projet supprimé. Vos fichiers n’ont pas bougé.', avant: () => { A.projet = null; } },
      champs: [['nom', 'Nom', App.input('nom', { value: p ? p.nom : '', maxlength: 120 }), { full: true }], ['resume', 'Récapitulatif', resume, { full: true }],
        cible ? ['_cible', 'Dossier ou dépôt Git', cible, { full: true }] : null,
        ['categorie', 'Catégorie', App.select('categorie', A.CATEGORIES.map(([c, nom]) => (c ? [c, nom] : ['', p ? nom : 'Trouver toute seule'])), p ? p.categorie : '')],
        ['statut', 'État', App.select('statut', Object.entries(A.STATUTS), p ? p.statut : 'actif')]].filter(Boolean),
      apres: async (r) => {
        if (p) return;
        if (cible.value.trim()) await App.fiches.creer('projet_liens', { projet_id: r.id, cible: cible.value });
        A.projet = r.id;
      },
    });
  },
};

App.interieur.LIEUX.atelier = { nom: 'Atelier', vues: [['projets', 'Projets', App.atelier.vueProjets]] };
