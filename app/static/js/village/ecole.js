/* L'école : mes cours (la base de connaissances), leurs liens, et de quoi réviser. */
App.ecole = {
  matiere: '',         // filtre commun à tous les onglets
  note: null,          // fiche ouverte dans l'onglet Mes cours
  q: '',
  annee: '',           // année montrée par la carte des liens

  GENRES: { cours: 'Cours', livre: 'Livre', video: 'Vidéo', article: 'Article' },
  RAYONS: [['cours', 'Cours'], ['tp', 'TP et labos'], ['devoirs', 'Exercices et devoirs'], ['examens', 'Examens'], ['fiches', 'Fiches']],
  STATUTS: [['a_faire', 'À commencer'], ['en_cours', 'En cours'], ['termine', 'Terminé']],

  /* ---------- matières ---------- */
  /* Barre de filtres. Rend les matières, dont chaque formulaire a besoin. */
  async filtres(page, ...actions) {
    const E = App.ecole; E.matieres = await App.api.get('/api/ecole/matieres');
    if (E.matiere && !E.matieres.some((m) => m.id === E.matiere)) E.matiere = '';
    const cran = (id, nom, couleur) => App.h('button', {
      class: `cran-matiere${E.matiere === id ? ' actif' : ''}`, 'aria-pressed': String(E.matiere === id), style: couleur === undefined ? null : App.teinte(couleur),
      onclick: () => { E.matiere = id; E.note = null; App.interieur.rafraichir(); },
    }, couleur === undefined ? null : App.h('i', {}), nom);
    page.append(App.h('div', { class: 'co-barre' }, App.h('div', { class: 'co-crans', role: 'group', 'aria-label': 'Matière' },
      E.matieres.length ? cran('', 'Toutes') : null, E.matieres.map((m) => cran(m.id, m.nom, m.couleur)),
      App.h('button', { class: 'cran-matiere ajouter', onclick: () => E.editerMatiere() }, '+ Matière'),
      E.matiere ? App.h('button', { class: 'cran-matiere ajouter', onclick: () => E.editerMatiere(E.matieres.find((m) => m.id === E.matiere)) }, 'Modifier') : null),
    App.h('span', { class: 'co-pousse' }), actions));
  },

  garder(liste) { return App.ecole.matiere ? liste.filter((x) => x.matiere_id === App.ecole.matiere) : liste; },

  champMatiere(valeur) {
    return App.select('matiere_id', [['', 'Aucune'], ...App.ecole.matieres.map((m) => [m.id, m.nom])], valeur ?? App.ecole.matiere);
  },

  async editerMatiere(m, semestre = '') {
    const semestres = await App.api.get('/api/ecole/semestres');
    App.fiches.editer({
      table: 'matieres', titre: m ? 'Modifier la matière' : 'Nouvelle matière', fiche: m, supprime: { message: 'Matière supprimée. Ses fiches, ses supports et ses cartes sont gardés.' },
      champs: [['nom', 'Nom', App.input('nom', { value: m ? m.nom : '', maxlength: 80 }), { full: true }],
        ['semestre_id', 'Semestre', App.select('semestre_id', [['', 'Aucun'], ...semestres.map((s) => [s.id, `${s.nom}, ${s.annee}`])], (m ? m.semestre_id : semestre) || ''), { full: true }],
        ['couleur', 'Couleur', App.champCouleur(m ? m.couleur : App.ecole.matieres.length % 8), { full: true }]],
    });
  },

  editerSemestre(s) {
    const v = (k) => (s ? s[k] : '');
    App.fiches.editer({
      table: 'semestres', titre: s ? 'Modifier le semestre' : 'Nouveau semestre', fiche: s, supprime: { message: 'Semestre supprimé. Ses matières et leurs cours sont gardés.' },
      champs: [['nom', 'Nom', App.input('nom', { value: v('nom'), maxlength: 80 })], ['lieu', 'École', App.input('lieu', { value: v('lieu'), maxlength: 120 })],
        ['debut', 'Début', App.dateField('debut', { value: v('debut') })], ['fin', 'Fin', App.dateField('fin', { value: v('fin') })]],
    });
  },

  /* ---------- aujourd'hui ---------- */
  async vueJour(page) {
    const E = App.ecole; await E.filtres(page);
    const [d, file] = await Promise.all([App.api.get('/api/ecole/jour'), App.api.get(`/api/ecole/revision${E.matiere ? `?matiere=${E.matiere}` : ''}`)]);
    const s = d.statistiques; const neuves = file.filter((c) => c.nouvelle).length;
    const cours = E.garder(d.en_cours); const examens = E.garder(d.examens);
    const semaine = d.etude.reduce((t, x) => t + x.m, 0);

    const appel = App.h('section', { class: `card appel${file.length ? '' : ' calme'}` },
      App.h('div', {}, App.h('strong', { class: 'appel-nombre' }, App.fmt.num(file.length, 0)), App.h('p', {}, file.length ? `${file.length > 1 ? 'cartes à revoir' : 'carte à revoir'}${neuves ? `, dont ${App.pluriel(neuves, 'nouvelle')}` : ''}` : s.total ? 'Tout est à jour. Revenez demain.' : 'Écrivez « question :: réponse » dans une fiche : la carte se crée seule.')),
      file.length ? App.h('button', { class: 'btn primary big', onclick: () => App.revision.ouvrir(E.matiere) }, 'Réviser') : null);

    const maxi = Math.max(1, ...s.a_venir.map((x) => x.nombre));
    const memoire = s.total ? App.h('section', { class: 'card' }, App.h('div', { class: 'co-tete' }, App.h('h3', {}, 'Mémoire'), App.h('button', { class: 'lien-discret', onclick: E.regler }, 'Régler')),
      App.metricList([['Souvenir mesuré sur 30 jours', s.rappel === null ? 'Pas encore mesuré' : `${Math.round(s.rappel * 100)} %`], ['Cartes acquises', `${s.acquises} sur ${s.total}`]]),
      App.h('p', { class: 'sous-titre' }, 'Cartes à venir, deux semaines'),
      App.h('div', { class: 'previsions', role: 'img', 'aria-label': s.a_venir.map((x) => `${App.fmt.date(x.date)} ${x.nombre}`).join(', ') }, s.a_venir.map((x) => App.h('div', { title: `${App.fmt.date(x.date)} : ${App.pluriel(x.nombre, 'carte')}` },
        App.h('i', { style: `height:${(x.nombre / maxi) * 100}%` }), App.h('span', {}, String(Number(x.date.slice(8))))))),
      App.h('p', { class: 'sous-titre' }, 'Révisions des six derniers mois'),
      App.calendrierActivite({ valeur: (iso) => { const n = s.jours[iso] || 0; return n ? Math.min(4, 1 + Math.floor(n / 8)) : 0; }, bulle: (iso) => App.pluriel(s.jours[iso] || 0, 'révision') })) : null;

    page.append(App.h('div', { class: 'co-large' },
      App.h('div', { class: 'co-pile' }, appel,
        App.h('section', { class: 'card' }, App.h('div', { class: 'co-tete' }, App.h('h3', {}, 'En cours'), semaine ? App.h('span', { class: 'hint' }, `${App.duree(semaine)} cette semaine`) : null),
          cours.length ? cours.map((r) => E.ligneCours(r)) : App.vide('Aucun cours ni livre en cours.', App.h('button', { class: 'btn', onclick: () => E.editerCours() }, 'Ajouter')))),
      App.h('div', { class: 'co-pile' },
        examens.length ? App.h('section', { class: 'card' }, App.h('h3', {}, 'Prochains examens'), examens.map((e) => E.ligneExamen(e))) : null, memoire)));
  },

  async regler() {
    const v = await App.api.put('/api/ecole/reglages', {});
    const form = App.h('div', { class: 'form-grid' },
      App.field('Nouvelles cartes par jour', App.input('nouvelles_par_jour', { type: 'number', min: 0, max: 200, value: v.nouvelles_par_jour })),
      App.field('Souvenir visé', App.select('retention', [[0.8, '80 %, moins de révisions'], [0.85, '85 %'], [0.9, '90 %, conseillé'], [0.95, '95 %, beaucoup plus de révisions']], v.retention)));
    App.modal.open({
      title: 'Révisions', body: form,
      footer: [App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'), App.h('button', {
        class: 'btn primary', onclick: async () => { if (await App.interieur.faire(() => App.api.put('/api/ecole/reglages', App.formValues(form)))) App.modal.close(); },
      }, 'Enregistrer')],
    });
  },

  /* ---------- cours ---------- */
  avance: (r) => (r.total ? Math.min(1, r.avance / r.total) : r.statut === 'termine' ? 1 : 0),

  ligneCours(r) {
    const E = App.ecole;
    return App.h('div', { class: 'cours-ligne', style: App.teinte(r.couleur) },
      App.h('button', { class: 'cours-corps', onclick: () => E.editerCours(r) }, App.h('span', { class: 'tache-titre' }, r.titre),
        App.h('span', { class: 'jauge' }, App.h('i', { style: `width:${E.avance(r) * 100}%` })),
        App.h('span', { class: 'hint' }, [r.matiere, r.total ? `${App.fmt.num(r.avance, 0)} / ${App.fmt.num(r.total, 0)} ${r.unite}` : E.GENRES[r.genre]].filter(Boolean).join(' · '))),
      r.total ? App.h('button', { class: 'btn small', 'aria-label': `Avancer : ${r.titre}`, onclick: () => E.avancer(r) }, 'Avancer') : null,
      App.h('button', { class: 'btn small', onclick: () => App.minuteur.lancer({ genre: 'etude', libelle: r.titre, matiere_id: r.matiere_id, ressource_id: r.id }) }, '25 min'));
  },

  avancer(r) {
    const champ = App.input('avance', { type: 'number', min: 0, max: r.total, value: r.avance });
    const poser = async () => {
      const avance = Math.min(r.total, Math.max(0, Number(champ.value) || 0));
      const fini = avance >= r.total;
      if (await App.interieur.faire(() => App.fiches.modifier('ressources', r.id, { avance, statut: fini ? 'termine' : 'en_cours' }), fini ? `« ${r.titre} » terminé.` : null)) App.modal.close();
    };
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); poser(); } });
    App.modal.open({ title: r.titre, body: App.field(`Où en êtes-vous ? Sur ${App.fmt.num(r.total, 0)} ${r.unite}`, champ), footer: [App.h('button', { class: 'btn primary', onclick: poser }, 'Enregistrer')] });
    champ.focus(); champ.select();
  },

  async vueCours(page) {
    const E = App.ecole; await E.filtres(page, App.h('button', { class: 'btn primary', onclick: () => E.editerCours() }, 'Ajouter un cours'));
    const tous = E.garder(await App.api.get('/api/ecole/ressources')); let tenue = null;
    page.append(App.h('div', { class: 'colonnes' }, E.STATUTS.map(([statut, nom]) => {
      const siens = tous.filter((r) => r.statut === statut);
      const colonne = App.h('section', { class: 'colonne' }, App.h('h3', {}, nom, App.h('span', { class: 'hint' }, String(siens.length))),
        siens.map((r) => App.h('button', {
          class: 'card fiche-cours', style: App.teinte(r.couleur), draggable: 'true',
          ondragstart: (e) => { tenue = r; e.dataTransfer.setData('text/plain', ''); e.currentTarget.classList.add('tenu'); },
          ondragend: (e) => { tenue = null; e.currentTarget.classList.remove('tenu'); }, onclick: () => E.editerCours(r),
        }, App.h('span', { class: 'tache-titre' }, r.titre), App.h('span', { class: 'hint' }, [E.GENRES[r.genre], r.auteur].filter(Boolean).join(' · ')),
        r.total && statut !== 'a_faire' ? App.h('span', { class: 'jauge' }, App.h('i', { style: `width:${E.avance(r) * 100}%` })) : null)),
        siens.length ? null : App.h('p', { class: 'hint colonne-vide' }, 'Glissez une fiche ici'));
      colonne.addEventListener('dragover', (e) => { if (tenue) { e.preventDefault(); colonne.classList.add('survol'); } });
      colonne.addEventListener('dragleave', (e) => { if (!colonne.contains(e.relatedTarget)) colonne.classList.remove('survol'); });
      colonne.addEventListener('drop', (e) => {
        e.preventDefault(); colonne.classList.remove('survol');
        if (tenue && tenue.statut !== statut) { const { id } = tenue; App.interieur.faire(() => App.fiches.modifier('ressources', id, { statut })); }
      });
      return colonne;
    })));
  },

  editerCours(r) {
    const E = App.ecole; const v = (k, d = '') => (r && r[k] !== null ? String(r[k]) : d);
    App.fiches.editer({
      table: 'ressources', titre: r ? 'Modifier' : 'Ajouter un cours, un livre…', fiche: r, supprime: { message: 'Fiche supprimée.' },
      champs: [['titre', 'Titre', App.input('titre', { value: v('titre'), maxlength: 200 }), { full: true }], ['genre', 'Genre', App.select('genre', Object.entries(E.GENRES), v('genre', 'cours'))],
        ['matiere_id', 'Matière', E.champMatiere(r ? r.matiere_id || '' : undefined)], ['auteur', 'Auteur', App.input('auteur', { value: v('auteur') })],
        ['statut', 'Où j’en suis', App.select('statut', E.STATUTS, v('statut', 'en_cours'))], ['avance', 'Fait', App.input('avance', { type: 'number', min: 0, value: v('avance', '0') })],
        ['total', 'Sur', App.input('total', { type: 'number', min: 1, value: v('total') })], ['unite', 'Unité', App.input('unite', { value: v('unite', 'chapitres'), maxlength: 20 })],
        ['lien', 'Lien', App.input('lien', { value: v('lien'), placeholder: 'https://' })],
        ...(r && r.lien ? [['', 'Ouvrir', App.h('a', { class: 'btn', href: r.lien, target: '_blank', rel: 'noreferrer noopener' }, 'Aller à la page')]] : [])],
    });
  },

  /* ---------- mes cours : la base de connaissances ---------- */
  /* Une arborescence, ou la fiche ouverte. La recherche traverse tout, texte
     des supports compris. */
  async vueSavoir(page) {
    const E = App.ecole;
    if (E.note) {
      let note; try { note = await App.api.get(`/api/ecole/notes/${E.note}`); } catch (e) { E.note = null; }
      if (note) { E.matieres = await App.api.get('/api/ecole/matieres'); E.pageNote(page, note); return; }
    }
    const lire = () => App.api.get(`/api/ecole/savoir?q=${encodeURIComponent(E.q)}`);
    const d = await lire(); E.matieres = d.matieres;
    const corps = App.h('div', { class: 'co-pile' });
    const peindre = (r) => {
      App.clear(corps);
      if (E.q.trim()) { corps.append(...E.trouvailles(r)); return; }
      corps.append(...E.annees(r));
    };
    let delai;
    const champ = App.h('input', {
      type: 'search', value: E.q, placeholder: 'Chercher dans tous mes cours', 'aria-label': 'Chercher dans tous mes cours', dataset: { cle: 'savoir' },
      oninput: () => { clearTimeout(delai); E.q = champ.value; delai = setTimeout(async () => { const { q } = E; const r = await lire(); if (q === E.q) peindre(r); }, 160); },
    });
    page.append(App.h('div', { class: 'co-barre' }, App.h('div', { class: 'co-recherche co-pousse' }, champ), App.h('button', { class: 'btn', onclick: () => E.editerSemestre() }, 'Nouveau semestre'), App.h('button', { class: 'btn', onclick: () => E.editerMatiere() }, 'Nouvelle matière'),
      App.h('button', { class: 'btn primary', onclick: () => E.nouvelleNote() }, 'Nouvelle fiche')), corps);
    peindre(d);
  },

  /* Une carte par année scolaire, la plus récente en haut ; dedans, ses
     semestres, puis leurs matières. */
  annees(d) {
    const E = App.ecole; const A = App.arbre; const connus = new Set(d.semestres.map((s) => s.id));
    const carte = (titre, dedans) => App.h('section', { class: 'card arborescence' }, titre ? App.h('h3', { class: 'arbre-titre' }, titre) : null, dedans);
    const semestre = (s) => {
      const matieres = d.matieres.filter((m) => m.semestre_id === s.id); const fiches = d.elements.filter((x) => !x.matiere_id && x.semestre_id === s.id);
      return A.dossier({
        cle: `semestre:${s.id}`, nom: [s.nom, s.lieu].filter(Boolean).join(', '), icone: 'semestre', infos: E.periode(s), classe: 'racine',
        actions: [A.action('Ajouter une matière', () => E.editerMatiere(null, s.id)), A.action('Modifier', () => E.editerSemestre(s))],
        enfants: () => (matieres.length || fiches.length ? [...matieres.map((m) => E.matiereEnArbre(d, m)), ...fiches.map((x) => E.element(x))] : [A.vide('Aucun cours rangé dans ce semestre.')]),
      });
    };
    const annees = [...new Set(d.semestres.map((s) => s.annee))].map((a) => carte(a, d.semestres.filter((s) => s.annee === a).map(semestre)));
    // Ce qui n'a pas de semestre reste visible, en dernier.
    const reste = [...d.matieres.filter((m) => !connus.has(m.semestre_id)).map((m) => E.matiereEnArbre(d, m, true)),
      E.matiereEnArbre(d, { id: '', nom: 'Sans matière', couleur: 8 }, true, (x) => !x.matiere_id && !connus.has(x.semestre_id))].filter(Boolean);
    if (reste.length) annees.push(carte(annees.length ? 'Sans semestre' : null, reste));
    return annees.length ? annees : [carte(null, App.vide('Créez un semestre et ses matières, puis déposez-y vos cours.'))];
  },

  /* « sept. 2025 à févr. 2026 », l'année une seule fois quand c'est la même. */
  periode(s) {
    const dire = (iso, options) => new Date(`${iso}T12:00`).toLocaleDateString('fr-FR', options);
    return `${dire(s.debut, s.debut.slice(0, 4) === s.fin.slice(0, 4) ? { month: 'short' } : { month: 'short', year: 'numeric' })} à ${dire(s.fin, { month: 'short', year: 'numeric' })}`;
  },

  /* Une matière, puis ses rayons, puis ses fiches et ses supports. */
  matiereEnArbre(d, m, racine = false, garde = (x) => x.matiere_id === m.id) {
    const E = App.ecole; const A = App.arbre; const siens = d.elements.filter(garde);
    if (!siens.length && !m.id) return null;
    const recevoir = async (f) => { if (await App.coffre.deposer(f, 'ecole', { matiere: m.nom })) await App.interieur.rafraichir(); };
    return A.dossier({
      cle: `cours:${m.id || 'sans'}`, nom: m.nom, icone: 'dossier', teinte: m.couleur, infos: siens.length ? String(siens.length) : null, classe: `matiere${racine ? ' racine' : ''}`,
      actions: m.id ? [A.action('Nouvelle fiche', () => E.nouvelleNote(undefined, m.id)), A.action('Ajouter des fichiers', () => E.choisirFichiers(recevoir)), A.action('Modifier', () => E.editerMatiere(m))] : [], deposer: m.id ? recevoir : null,
      enfants: () => (siens.length ? E.RAYONS.map(([cle, nom]) => {
        const dedans = siens.filter((x) => (x.genre === 'fiche' ? 'fiches' : x.rayon) === cle);
        return dedans.length && A.dossier({ cle: `cours:${m.id}:${cle}`, nom, icone: `r_${cle}`, infos: String(dedans.length), enfants: () => dedans.map((x) => E.element(x)) });
      }) : [A.vide('Glissez vos cours ici.')]),
    });
  },

  choisirFichiers(recevoir) {
    const champ = App.h('input', { type: 'file', multiple: true, accept: App.coffre.ACCEPTE });
    champ.addEventListener('change', () => { if (champ.files.length) recevoir([...champ.files]); });
    champ.click();
  },

  trouvailles(d) {
    const E = App.ecole; const MAXI = 60;
    if (!d.elements.length) return [App.h('div', { class: 'card' }, App.vide(`Rien ne correspond à « ${E.q.trim()} ».`))];
    return [App.h('section', { class: 'card co-liste' }, d.elements.slice(0, MAXI).map((x) => E.element(x, true))),
      d.elements.length > MAXI ? App.h('p', { class: 'hint' }, `Les ${MAXI} premiers sur ${d.elements.length}. Ajoutez un mot pour préciser.`) : null].filter(Boolean);
  },

  /* Une ligne. En recherche, elle dit d'où elle vient et montre le passage. */
  element(x, cherche) {
    const E = App.ecole; const fiche = x.genre === 'fiche';
    const nom = cherche && x.passage ? App.h('span', { class: 'arbre-passage' }, x.titre, App.h('span', { class: 'extrait' }, x.passage)) : x.titre;
    return App.arbre.feuille({
      nom, titre: x.titre, icone: fiche ? 'r_fiches' : App.arbre.iconeDe(x.extension), infos: cherche ? x.matiere : null,
      faire: () => { if (!fiche) App.coffre.ouvrirDocument(x.id); else E.ouvrirNote(x.id); },
    });
  },

  ouvrirNote(id) { App.ecole.note = id; return App.interieur.montrer('savoir'); },

  async nouvelleNote(titre = 'Nouvelle fiche', matiere = App.ecole.matiere) {
    try {
      const n = await App.fiches.creer('notes', { titre, texte: '', matiere_id: matiere || null });
      App.ecole.edition = true;
      await App.ecole.ouvrirNote(n.id);
    } catch (e) { App.toast(e.message, 'error', 6000); }
  },

  /* L'éditeur : une seule zone, qui bascule entre écrire et lire. Tout est
     enregistré au fil de la frappe, et avant de quitter la page. */
  pageNote(page, note) {
    const E = App.ecole; let delai = null; let envoi = Promise.resolve(); let edition = E.edition || !note.texte; E.edition = false;
    const titre = App.h('input', { class: 'note-titre', value: note.titre, maxlength: 160, 'aria-label': 'Titre' });
    const matiere = E.champMatiere(note.matiere_id || '');
    const texte = App.h('textarea', { class: 'note-texte', spellcheck: 'true', 'aria-label': 'Texte de la fiche', placeholder: '# Un titre\nVotre texte. [[Une autre fiche]]\n\nCapitale de l’Italie :: Rome' }); texte.value = note.texte;
    const etat = App.h('span', { class: 'hint', 'aria-live': 'polite' }); const lecture = App.h('div', { class: 'note-lecture' }); const cote = App.h('div', { class: 'co-pile' });

    const garder = () => {
      clearTimeout(delai); delai = null;
      const corps = { titre: titre.value.trim() || 'Sans titre', texte: texte.value, matiere_id: matiere.value };
      // L'un après l'autre : deux envois croisés pourraient garder l'ancien.
      envoi = envoi.then(() => App.fiches.modifier('notes', note.id, corps)).then(async () => {
        etat.textContent = 'Enregistrée';
        if (cote.isConnected) peindreCote(await App.api.get(`/api/ecole/notes/${note.id}`));
      }).catch((e) => { etat.textContent = 'Non enregistrée'; App.toast(e.message, 'error', 6000); });
      return envoi;
    };
    const change = () => { etat.textContent = ''; clearTimeout(delai); delai = setTimeout(garder, 800); };
    for (const c of [titre, texte]) c.addEventListener('input', change);
    matiere.addEventListener('change', garder);

    const suivre = async (nom) => {
      if (delai) await garder();
      const plat = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const cible = (await App.api.get('/api/ecole/notes')).find((n) => plat(n.titre) === plat(nom));
      if (cible) E.ouvrirNote(cible.id); else E.nouvelleNote(nom, matiere.value);
    };
    const basculer = (vers) => {
      edition = vers;
      texte.hidden = !vers; lecture.hidden = vers;
      if (!vers) { App.clear(lecture); lecture.append(texte.value.trim() ? App.markdown(texte.value, suivre) : App.vide('Fiche vide.')); }
      App.els('button', bascule).forEach((b, i) => { const actif = (i === 1) === vers; b.classList.toggle('actif', actif); b.setAttribute('aria-pressed', String(actif)); });
      if (vers) texte.focus();
    };
    const bascule = App.h('div', { class: 'segmente' }, [['Lire', false], ['Écrire', true]].map(([nom, v]) => App.h('button', { class: 'segmente-cran', onclick: () => basculer(v) }, nom)));
    const peindreCote = (n) => {
      App.clear(cote);
      cote.append(App.h('section', { class: 'card' }, App.h('h3', {}, 'Cartes de cette fiche'), n.cartes.length ? App.h('ul', { class: 'liste-nue' }, n.cartes.map((c) => App.h('li', {}, c.recto)))
        : App.h('p', { class: 'hint' }, 'Une ligne « question :: réponse » devient une carte à réviser.')));
      if (n.citee_par.length) cote.append(App.h('section', { class: 'card' }, App.h('h3', {}, 'Citée par'), n.citee_par.map((x) => App.h('button', { class: 'lien-note bloc', onclick: () => E.ouvrirNote(x.id) }, x.titre))));
    };
    page.append(App.h('div', { class: 'co-barre' }, App.h('button', { class: 'btn', onclick: () => { E.note = null; App.interieur.montrer('savoir'); } }, '‹ Retour'), bascule, etat, App.h('span', { class: 'co-pousse' }), matiere,
      App.h('button', { class: 'btn', onclick: () => { clearTimeout(delai); delai = null; E.note = null; envoi.then(() => App.fiches.supprimer('notes', note.id, 'Fiche supprimée.')); } }, 'Supprimer')),
    App.h('div', { class: 'co-large' }, App.h('article', { class: 'card page-note' }, titre, texte, lecture), cote));
    peindreCote(note);
    page.apres = () => {
      basculer(edition);
      if (note.titre === 'Nouvelle fiche') { titre.focus(); titre.select(); }
      App.interieur.quitterVue = () => { if (delai) garder(); };
    };
  },

  /* ---------- cartes ---------- */
  async vueCartes(page) {
    const E = App.ecole;
    await E.filtres(page, App.h('a', { class: 'btn', href: '/api/ecole/cartes/export', download: 'cartes-wealfy.txt' }, 'Exporter'), App.h('button', { class: 'btn', onclick: E.importer }, 'Importer'));
    const cartes = E.garder(await App.api.get('/api/ecole/cartes'));
    const recto = App.input('recto', { placeholder: 'Question', 'aria-label': 'Question', maxlength: 2000, dataset: { cle: 'recto' } }); const verso = App.input('verso', { placeholder: 'Réponse', 'aria-label': 'Réponse', maxlength: 4000 });
    page.append(App.h('form', {
      class: 'card saisie-carte',
      onsubmit: (e) => {
        e.preventDefault(); recto.focus();
        App.interieur.faire(() => App.fiches.creer('cartes', { recto: recto.value, verso: verso.value, matiere_id: E.matiere || null }));
      },
    }, recto, verso, App.h('button', { class: 'btn primary' }, 'Ajouter')));
    if (!cartes.length) { page.append(App.h('div', { class: 'card' }, App.vide('Aucune carte. Ajoutez-en une, importez un paquet Anki, ou écrivez-les dans vos fiches.'))); return; }
    const etat = (c) => (c.suspendue ? 'En pause' : !c.due ? 'Nouvelle' : c.due <= App.todayISO() ? 'À revoir' : App.quand(c.due));
    const MAXI = 300;
    page.append(App.h('div', { class: 'card table-wrap' }, App.h('table', { class: 'table' }, App.h('thead', {}, App.h('tr', {}, ['Question', 'Réponse', 'Matière', 'Prochaine révision'].map((t) => App.h('th', {}, t)))),
      App.h('tbody', {}, cartes.slice(0, MAXI).map((c) => App.h('tr', { class: 'cliquable', tabindex: '0', onclick: () => E.editerCarte(c), onkeydown: (e) => { if (e.key === 'Enter') E.editerCarte(c); } },
        App.h('td', {}, c.recto), App.h('td', {}, c.verso), App.h('td', {}, c.matiere ? App.h('span', { class: 'puce', style: App.teinte(c.couleur) }, c.matiere) : '—'), App.h('td', {}, etat(c)))))),
    cartes.length > MAXI ? App.h('p', { class: 'hint' }, `Les ${MAXI} plus récentes sur ${App.fmt.num(cartes.length, 0)}. Choisissez une matière pour réduire la liste.`) : null));
  },

  editerCarte(c) {
    if (c.note_id) {
      App.modal.open({
        title: 'Carte tirée d’une fiche', body: App.h('p', {}, 'Son texte se modifie dans la fiche, et la carte suit.'),
        footer: [App.h('button', { class: 'btn', onclick: () => { App.modal.close(); App.interieur.faire(() => App.fiches.modifier('cartes', c.id, { suspendue: !c.suspendue })); } }, c.suspendue ? 'Reprendre' : 'Mettre en pause'),
          App.h('button', { class: 'btn primary', onclick: () => { App.modal.close(); App.ecole.ouvrirNote(c.note_id); } }, 'Ouvrir la fiche')],
      });
      return;
    }
    const zone = (nom) => { const t = App.h('textarea', { name: nom, rows: 3 }); t.value = c[nom]; return t; };
    App.fiches.editer({
      table: 'cartes', titre: 'Modifier la carte', fiche: c, supprime: { message: 'Carte supprimée.' },
      champs: [['recto', 'Question', zone('recto'), { full: true }], ['verso', 'Réponse', zone('verso'), { full: true }], ['matiere_id', 'Matière', App.ecole.champMatiere(c.matiere_id || '')],
        ['suspendue', 'Révision', App.select('suspendue', [['0', 'Active'], ['1', 'En pause']], String(c.suspendue))]],
    });
  },

  importer() {
    const E = App.ecole; const matiere = E.champMatiere();
    App.modal.open({
      title: 'Importer des cartes',
      body: App.h('div', { class: 'co-pile' }, App.h('p', {}, 'Un export Anki « Notes en texte brut », ou un fichier à deux colonnes : question, réponse.'), App.field('Matière', matiere),
        App.zoneDepot({
          titre: 'Déposer le fichier', detail: '.txt ou .csv', accept: '.txt,.csv,.tsv',
          recevoir: async ([f]) => { const { ajoutees } = await App.envoyerFichier('/api/ecole/cartes/import', f, { matiere: matiere.value }); App.modal.close(); App.toast(`${App.pluriel(ajoutees, 'carte ajoutée', 'cartes ajoutées')}.`, 'success'); App.interieur.rafraichir(); },
        })),
      footer: [App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Fermer')],
    });
  },

  /* ---------- examens ---------- */
  ligneExamen(e) {
    const n = App.jours(e.date);
    return App.h('button', { class: 'examen', style: App.teinte(e.couleur), onclick: () => App.ecole.editerExamen(e) },
      App.h('span', { class: `examen-compte${n >= 0 && n <= 7 ? ' proche' : ''}` }, n < 0 ? App.h('b', {}, e.resultat === null ? '—' : App.fmt.num(e.resultat, e.resultat % 1 ? 1 : 0)) : [App.h('b', {}, n === 0 ? 'Jour J' : String(n)), n > 0 ? App.h('small', {}, n > 1 ? 'jours' : 'jour') : null], n < 0 && e.resultat !== null ? App.h('small', {}, `sur ${App.fmt.num(e.bareme, 0)}`) : null),
      App.h('span', { class: 'tache-corps' }, App.h('span', { class: 'tache-titre' }, e.titre), App.h('span', { class: 'hint' }, [e.matiere, App.fmt.date(e.date), `coefficient ${App.fmt.num(e.coefficient, e.coefficient % 1 ? 1 : 0)}`].filter(Boolean).join(' · '))));
  },

  async vueExamens(page) {
    const E = App.ecole; await E.filtres(page, App.h('button', { class: 'btn primary', onclick: () => E.editerExamen() }, 'Ajouter un examen'));
    const d = await App.api.get('/api/ecole/examens'); const tous = E.garder(d.examens); const auj = App.todayISO();
    const avenir = tous.filter((e) => e.date >= auj); const passes = tous.filter((e) => e.date < auj).reverse(); const notees = E.matieres.filter((m) => m.moyenne !== null);
    page.append(App.h('div', { class: 'co-deux' },
      App.h('div', { class: 'co-pile' }, App.h('section', { class: 'card' }, App.h('h3', {}, 'À venir'), avenir.length ? avenir.map((e) => E.ligneExamen(e)) : App.vide('Aucun examen à venir.')),
        passes.length ? App.h('section', { class: 'card' }, App.h('h3', {}, 'Passés'), passes.map((e) => E.ligneExamen(e))) : null),
      App.h('section', { class: 'card' }, App.h('h3', {}, 'Moyennes, sur 20'), d.moyenne === null ? App.vide('Elles apparaîtront avec votre première note.') : [
        App.h('div', { class: 'moyenne-generale' }, App.h('strong', {}, App.fmt.num(d.moyenne, 1)), App.h('span', { class: 'hint' }, 'toutes matières, coefficients compris')),
        ...notees.map((m) => App.h('div', { class: 'moyenne-ligne', style: App.teinte(m.couleur) }, App.h('span', {}, m.nom), App.h('span', { class: 'jauge' }, App.h('i', { style: `width:${m.moyenne * 5}%` })), App.h('b', {}, App.fmt.num(m.moyenne, 1))))])));
  },

  editerExamen(e) {
    const v = (k, d) => (e && e[k] !== null ? String(e[k]) : d);
    App.fiches.editer({
      table: 'examens', titre: e ? 'Modifier l’examen' : 'Nouvel examen', fiche: e, supprime: { message: 'Examen supprimé.' },
      champs: [['titre', 'Examen', App.input('titre', { value: v('titre', ''), maxlength: 160 }), { full: true }], ['date', 'Date', App.dateField('date', { value: v('date', '') })], ['matiere_id', 'Matière', App.ecole.champMatiere(e ? e.matiere_id || '' : undefined)],
        ['coefficient', 'Coefficient', App.input('coefficient', { value: v('coefficient', '1'), inputmode: 'decimal' })], ['resultat', 'Note obtenue', App.input('resultat', { value: v('resultat', ''), inputmode: 'decimal' })], ['bareme', 'Sur', App.input('bareme', { value: v('bareme', '20'), inputmode: 'decimal' })]],
    });
  },

  /* ---------- liens ---------- */
  async vueLiens(page) {
    const E = App.ecole; const I = App.interieur; const g = await App.api.get(`/api/ecole/graphe?annee=${encodeURIComponent(E.annee)}`); E.annee = g.annee;
    const choisir = (a) => { E.annee = a; I.rafraichir(); };
    if (g.annees.length) {
      page.append(App.h('div', { class: 'co-crans', role: 'group', 'aria-label': 'Année' }, ['', ...g.annees].map((a) => App.h('button', {
        class: `cran-matiere${E.annee === a ? ' actif' : ''}`, 'aria-pressed': String(E.annee === a), onclick: () => choisir(a),
      }, a || 'Toutes les années'))));
    }
    // Un semestre ou une matière s'ouvre à sa place, dans l'arborescence.
    const deplier = (...cles) => { cles.forEach((c) => App.arbre.retenir(c, true)); E.note = null; E.q = ''; I.montrer('savoir'); };
    App.pageCarte(page, g, {
      noms: { annee: 'Années', semestre: 'Semestres', theme: 'Matières', document: 'Fiches', support: 'Cours et exercices', note: 'Fiches à écrire' }, vide: 'La carte se dessine avec vos matières, vos fiches et leurs [[liens]].',
      ouvrir: (n) => {
        if (n.genre === 'annee') choisir(E.annee ? '' : n.libelle);
        else if (n.genre === 'semestre') deplier(n.id);
        else if (n.genre === 'theme') { const s = g.liens.find((l) => l.de === n.id && l.vers.startsWith('semestre:')); deplier(...(s ? [s.vers] : []), `cours:${n.id.slice(6)}`); }
        else if (n.genre === 'document') E.ouvrirNote(n.id);
        else if (n.genre === 'support') App.coffre.ouvrirDocument(n.id);
        else E.nouvelleNote(n.libelle);
      },
    });
  },
};

App.interieur.LIEUX.ecole = {
  nom: 'École',
  vues: [['savoir', 'Mes cours', App.ecole.vueSavoir], ['liens', 'Liens', App.ecole.vueLiens], ['jour', 'Réviser', App.ecole.vueJour], ['cartes', 'Cartes', App.ecole.vueCartes],
    ['cours', 'Suivi', App.ecole.vueCours], ['examens', 'Examens', App.ecole.vueExamens]],
};
