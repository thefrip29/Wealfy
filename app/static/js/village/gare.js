/* La gare : un dossier par voyage, et la carte de ce que l'on a vu. */
App.gare = {
  voyage: null,

  GENRES: { train: 'Train', avion: 'Avion', bateau: 'Bateau', route: 'Bus ou voiture', nuit: 'Hébergement', activite: 'Activité', autre: 'Autre' },
  MOMENTS: [['en_cours', 'En ce moment'], ['a_venir', 'À venir'], ['idee', 'Idées'], ['passe', 'Passés']],

  /* ---------- dates ---------- */
  /* « 9 mars – 11 août 2026 » : l'année et le mois ne se répètent pas. */
  periode(du, au) {
    if (!du) return 'Sans date';
    const f = (iso, o) => new Date(`${iso}T12:00`).toLocaleDateString('fr-FR', o); const long = { day: 'numeric', month: 'long', year: 'numeric' };
    if (!au || au === du) return f(du, long);
    const [a, b] = [du.slice(0, 4) === au.slice(0, 4), du.slice(0, 7) === au.slice(0, 7)];
    return `${f(du, b ? { day: 'numeric' } : a ? { day: 'numeric', month: 'long' } : long)} – ${f(au, long)}`;
  },
  nuits: (v) => (v.du && v.au ? App.jours(v.au) - App.jours(v.du) : 0),
  depart(v) {
    if (v.moment === 'en_cours') return 'En voyage';
    const n = App.jours(v.du);
    return n === 1 ? 'Départ demain' : n <= 60 ? `Départ dans ${n} jours` : `Départ le ${App.fmt.date(v.du)}`;
  },

  /* ---------- carte ---------- */
  /* Un lieu où l'on est revenu trois fois est un seul point. */
  points(voyages, ouvrir) {
    const par = new Map();
    for (const v of voyages) for (const e of v.etapes) {
      if (e.lat === null || e.lon === null) continue;
      const cle = `${e.lat.toFixed(1)} ${e.lon.toFixed(1)}`;
      if (!par.has(cle)) par.set(cle, { nom: e.lieu, lat: e.lat, lon: e.lon, teinte: v.couleur, dates: [], ouvrir: ouvrir && (() => ouvrir(v)) });
      if (e.arrivee) par.get(cle).dates.push(App.fmt.date(e.arrivee));
    }
    return [...par.values()].map((p) => ({ ...p, detail: p.dates.length > 3 ? `${p.dates.length} passages, dont le ${p.dates[0]}` : p.dates.join(', ') }));
  },
  trajets: (voyages) => voyages.map((v) => ({ teinte: v.couleur, points: v.etapes.filter((e) => e.lat !== null && e.lon !== null).map((e) => [e.lat, e.lon]) })).filter((t) => t.points.length > 1),

  carte(geo, voyages, options = {}) {
    const canvas = App.h('canvas', { role: 'img', 'aria-label': options.fixe ? '' : 'Carte des lieux. Les mêmes lieux figurent dans la liste des étapes.', 'aria-hidden': options.fixe ? 'true' : null });
    const carte = new CarteMonde(canvas, geo, { points: App.gare.points(voyages, options.ouvrir), trajets: App.gare.trajets(voyages), pays: voyages.flatMap((v) => v.pays), ...options });
    App.gare.cartes.push(carte);
    if (options.fixe) return canvas;
    return App.h('div', { class: 'gare-carte' }, canvas, App.h('div', { class: 'gare-zoom' },
      App.h('button', { type: 'button', 'aria-label': 'Rapprocher', onclick: () => carte.zoomer(1.6) }, '+'),
      App.h('button', { type: 'button', 'aria-label': 'Éloigner', onclick: () => carte.zoomer(1 / 1.6) }, '−'),
      App.h('button', { type: 'button', 'aria-label': 'Recadrer', onclick: () => { carte.bouge = false; carte.cadrer(); carte.demander(); } }, '⤢')));
  },
  cartes: [],
  /* La vue précédente ferme ses cartes au moment où la nouvelle la remplace. */
  suivre(page) {
    const siennes = App.gare.cartes; App.gare.cartes = [];
    page.apres = () => { App.interieur.quitterVue = () => siennes.forEach((c) => c.fermer()); };
  },

  /* ---------- voyages ---------- */
  async vueVoyages(page) {
    const G = App.gare; const geo = await App.geo.charger();
    if (G.voyage) {
      const v = await App.api.get(`/api/gare/voyages/${G.voyage}`).catch(() => null);
      if (v) { G.pageVoyage(page, v, geo); G.suivre(page); return; }
      G.voyage = null;
    }
    const voyages = await App.api.get('/api/gare/voyages');
    page.append(App.h('div', { class: 'co-barre' }, App.h('button', { class: 'btn primary', onclick: () => G.editerVoyage() }, 'Nouveau voyage')));
    if (!voyages.length) page.append(App.h('div', { class: 'card' }, App.vide('Un voyage réunit ses étapes, ses billets et ses papiers. Commencez par le prochain, ou par un souvenir.')));
    for (const [moment, nom] of G.MOMENTS) {
      const liste = voyages.filter((v) => v.moment === moment);
      if (!liste.length) continue;
      if (moment === 'passe' && liste.length > 8) G.parAnnee(page, liste, geo);
      else page.append(App.h('h3', { class: 'co-titre' }, nom), App.h('div', { class: 'co-grille' }, liste.map((v) => G.ticket(v, geo))));
    }
    G.suivre(page);
  },

  /* Des années de souvenirs : la dernière est ouverte, les autres se déplient.
     Leurs cartes ne sont dessinées qu'à ce moment-là. */
  parAnnee(page, liste, geo) {
    const G = App.gare; const annees = new Map();
    for (const v of liste) { const a = v.du ? v.du.slice(0, 4) : 'Sans date'; if (!annees.has(a)) annees.set(a, []); annees.get(a).push(v); }
    let premiere = true;
    for (const [annee, siens] of annees) {
      const grille = App.h('div', { class: 'co-grille' }); const siennes = G.cartes;
      const remplir = () => {
        if (grille.children.length) return;
        // `cartes` a pu changer de main : celles-ci restent à fermer avec la page.
        const avant = G.cartes; G.cartes = siennes;
        grille.append(...siens.map((v) => G.ticket(v, geo)));
        G.cartes = avant;
      };
      const bloc = App.h('details', { class: 'gare-annee', open: premiere, ontoggle: () => { if (bloc.open) remplir(); } },
        App.h('summary', {}, App.h('h3', {}, annee), App.h('span', { class: 'hint' }, App.pluriel(siens.length, 'voyage'))), grille);
      if (premiere) remplir();
      premiere = false;
      page.append(bloc);
    }
  },

  ouvrirVoyage(v) { App.gare.voyage = v.id; App.interieur.montrer('voyages'); },

  ticket(v, geo) {
    const G = App.gare; const lieux = [...new Set(v.etapes.map((e) => e.lieu))];
    return App.h('button', { class: 'card ticket', style: App.teinte(v.couleur), onclick: () => G.ouvrirVoyage(v) },
      v.etapes.some((e) => e.lat !== null) ? G.carte(geo, [v], { fixe: true }) : App.h('span', { class: 'ticket-vide' }, App.icone('gare')),
      App.h('span', { class: 'ticket-corps' }, App.h('span', { class: 'projet-nom' }, v.nom),
        App.h('span', { class: 'projet-suite' }, v.moment === 'a_venir' ? `${G.periode(v.du, v.au)}. ${G.depart(v)}` : G.periode(v.du, v.au)),
        App.h('span', { class: 'hint' }, lieux.length ? (lieux.length > 3 ? `${lieux.slice(0, 3).join(', ')} et ${App.pluriel(lieux.length - 3, 'autre lieu', 'autres lieux')}` : lieux.join(', ')) : 'Aucune étape')));
  },

  pageVoyage(page, v, geo) {
    const G = App.gare; const n = G.nuits(v); const place = v.etapes.some((e) => e.lat !== null);
    page.append(App.h('div', { class: 'co-barre' }, App.h('button', { class: 'btn', onclick: () => { G.voyage = null; App.interieur.montrer('voyages'); } }, '‹ Voyages'),
      App.h('span', { class: 'co-pousse' }), App.h('button', { class: 'btn', onclick: () => G.editerVoyage(v) }, 'Modifier')));
    const tete = App.h('section', { class: 'card gare-tete' }, App.h('div', { class: 'gare-titre' }, App.h('h2', {}, v.nom),
      App.h('p', {}, [G.periode(v.du, v.au), n ? App.pluriel(n, 'nuit') : null, v.pays.map((c) => geo.noms[c] || c).join(', ')].filter(Boolean).join(' · ')),
      v.moment === 'a_venir' || v.moment === 'en_cours' ? App.h('span', { class: 'pill accent' }, G.depart(v)) : null));
    if (place) tete.append(G.carte(geo, [v]));
    page.append(tete);
    if (v.passeport) page.append(G.alertePasseport(v.passeport));
    page.append(App.h('div', { class: 'co-large' },
      App.h('div', { class: 'co-pile' }, G.blocEtapes(v, geo), G.blocReservations(v)),
      App.h('div', { class: 'co-pile' }, v.moment === 'passe' && !v.preparatifs.length ? null : G.blocPreparatifs(v), G.blocPapiers(v), G.blocBudget(v), G.blocNote(v))));
  },

  alertePasseport: (p) => App.h('div', { class: 'callout gare-alerte' }, App.h('p', {}, App.h('strong', {}, p.expire ? 'Votre passeport expire avant le retour. ' : 'Votre passeport est bientôt à renouveler. '),
    p.expire ? `Il est valable jusqu’au ${App.fmt.date(p.echeance)}, et vous rentrez le ${App.fmt.date(p.retour)}.`
      : `Il est valable jusqu’au ${App.fmt.date(p.echeance)}, moins de six mois après votre retour. Certains pays l’exigent : vérifiez celui où vous allez.`),
  App.h('button', { class: 'btn', onclick: () => App.coffre.ouvrirDocument(p.id) }, 'Voir le passeport')),

  /* ---------- étapes ---------- */
  blocEtapes(v, geo) {
    const G = App.gare;
    return App.h('section', { class: 'card' }, App.h('div', { class: 'co-tete' }, App.h('h3', {}, 'Étapes'), App.h('button', { class: 'btn', onclick: () => G.editerEtape(v, geo) }, 'Ajouter')),
      v.etapes.length ? App.h('ol', { class: 'gare-ligne', style: App.teinte(v.couleur) }, v.etapes.map((e) => App.h('li', {}, App.h('button', { class: 'gare-arret', onclick: () => G.editerEtape(v, geo, e) },
        App.h('span', { class: 'gare-lieu' }, e.lieu, e.pays && v.pays.length > 1 ? App.h('small', {}, geo.noms[e.pays] || e.pays) : null),
        App.h('span', { class: 'hint' }, e.arrivee ? G.periode(e.arrivee, e.depart) : 'Sans date'), e.note ? App.h('span', { class: 'extrait' }, e.note) : null))))
        : App.vide('Où passez-vous ? Chaque étape se place sur la carte.'));
  },

  editerEtape(v, geo, e) {
    const cache = (nom, valeur) => App.input(nom, { type: 'hidden', value: valeur ?? '' });
    const [lat, lon] = [cache('lat', e && e.lat), cache('lon', e && e.lon)];
    const lieu = App.input('lieu', { value: e ? e.lieu : '', maxlength: 120, placeholder: 'Une ville, un site', autocomplete: 'off' });
    const pays = App.select('pays', [['', 'Non précisé'], ...Object.entries(geo.noms).sort((a, b) => a[1].localeCompare(b[1], 'fr'))], e ? e.pays : (v.pays[v.pays.length - 1] || ''));
    const coord = App.h('input', { type: 'text', value: e && e.lat !== null ? `${e.lat}, ${e.lon}` : '', placeholder: '48.11, -1.68' });
    coord.addEventListener('input', () => {
      const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(coord.value); lat.value = m ? m[1] : ''; lon.value = m ? m[2] : '';
    });
    const choix = App.h('div', { class: 'gare-choix' });
    const proposer = () => {
      App.clear(choix);
      choix.append(...App.geo.chercher(geo, lieu.value).map((c) => App.h('button', { type: 'button', class: 'co-type', onclick: () => {
        lieu.value = c.nom; pays.value = c.code; lat.value = c.lat; lon.value = c.lon; coord.value = `${c.lat}, ${c.lon}`; App.clear(choix);
      } }, c.nom, App.h('small', {}, ` ${geo.noms[c.code] || ''}`))));
    };
    lieu.addEventListener('input', proposer);
    const note = App.h('textarea', { name: 'note', rows: 2 }); note.value = e ? e.note : '';
    App.fiches.editer({
      table: 'etapes', titre: e ? 'Modifier l’étape' : 'Nouvelle étape', fiche: e, fixes: { voyage_id: v.id }, supprime: { message: 'Étape supprimée.' },
      champs: [['lieu', 'Lieu', App.h('div', {}, lieu, choix, lat, lon), { full: true }], ['arrivee', 'Arrivée', App.dateField('arrivee', { value: (e && e.arrivee) || '' })], ['depart', 'Départ', App.dateField('depart', { value: (e && e.depart) || '' })],
        ['pays', 'Pays', pays], ['', 'Latitude, longitude', coord, { hint: 'Remplies en choisissant une ville. À copier d’une carte pour les autres lieux.' }], ['note', 'Souvenir ou remarque', note, { full: true }]],
    });
  },

  /* ---------- réservations ---------- */
  blocReservations(v) {
    const G = App.gare;
    return App.h('section', { class: 'card' }, App.h('div', { class: 'co-tete' }, App.h('h3', {}, 'Billets et réservations'), App.h('button', { class: 'btn', onclick: () => G.editerReservation(v) }, 'Ajouter')),
      v.reservations.length ? v.reservations.map((r) => App.h('button', { class: 'co-doc', onclick: () => G.editerReservation(v, r) },
        App.h('span', { class: 'co-doc-texte' }, App.h('span', { class: 'co-doc-titre' }, r.titre),
          App.h('span', { class: 'co-doc-infos' }, [G.GENRES[r.genre], r.date ? G.periode(r.date, r.fin) : null, r.heure || null, r.reference ? `Réf. ${r.reference}` : null].filter(Boolean).join(' · '))),
        r.montant ? App.h('strong', { class: 'montant' }, App.fmt.eur(r.montant)) : null)) : App.vide('Trains, vols, hôtels : la date, l’heure et la référence, sans fouiller ses mails.'));
  },

  editerReservation(v, r) {
    const note = App.h('textarea', { name: 'note', rows: 2 }); note.value = r ? r.note : '';
    App.fiches.editer({
      table: 'reservations', titre: r ? 'Modifier la réservation' : 'Nouvelle réservation', fiche: r, fixes: { voyage_id: v.id }, supprime: { message: 'Réservation supprimée.' },
      champs: [['titre', 'Intitulé', App.input('titre', { value: r ? r.titre : '', maxlength: 160, placeholder: 'Paris – Lisbonne' }), { full: true }], ['genre', 'Type', App.select('genre', Object.entries(App.gare.GENRES), r ? r.genre : 'train')],
        ['reference', 'Référence', App.input('reference', { value: r ? r.reference : '', maxlength: 80 })], ['date', 'Date', App.dateField('date', { value: (r && r.date) || v.debut || '' })], ['heure', 'Heure', App.input('heure', { type: 'time', value: r ? r.heure : '' })],
        ['fin', 'Fin', App.dateField('fin', { value: (r && r.fin) || '' })], ['montant', 'Montant en euros', App.input('montant', { type: 'number', step: '0.01', min: '0', value: r && r.montant !== null ? r.montant : '' })],
        ['avant', 'Paiement', App.select('avant', [['1', 'Payée avant le départ'], ['0', 'Payée pendant le voyage']], r ? r.avant : 1), { full: true, hint: 'Payée pendant le voyage, elle est déjà dans les dépenses de la banque : elle n’est pas comptée deux fois.' }], ['note', 'Note', note, { full: true }]],
    });
  },

  /* ---------- à préparer ---------- */
  blocPreparatifs(v) {
    const I = App.interieur; const champ = App.h('input', { type: 'text', placeholder: 'Ajouter', maxlength: 200, 'aria-label': 'Chose à préparer', dataset: { cle: 'preparatif' } });
    const ajouter = (e) => { e.preventDefault(); if (champ.value.trim()) I.faire(() => App.fiches.creer('preparatifs', { voyage_id: v.id, titre: champ.value })); };
    return App.h('section', { class: 'card' }, App.h('h3', {}, 'À préparer'), App.h('form', { class: 'saisie', onsubmit: ajouter }, champ),
      App.h('div', {}, v.preparatifs.map((p) => App.h('div', { class: `tache${p.fait ? ' faite' : ''}` },
        App.h('button', { class: 'coche', role: 'checkbox', 'aria-checked': String(!!p.fait), 'aria-label': p.titre, onclick: () => I.faire(() => App.fiches.modifier('preparatifs', p.id, { fait: !p.fait })) }),
        App.h('span', { class: 'tache-corps nu' }, App.h('span', { class: 'tache-titre' }, p.titre)),
        App.h('button', { class: 'lien-discret', 'aria-label': `Retirer ${p.titre}`, onclick: () => App.fiches.supprimer('preparatifs', p.id, 'Retiré de la liste.') }, 'Retirer')))));
  },

  /* ---------- papiers ---------- */
  blocPapiers(v) {
    const citer = (id, oui) => (oui ? App.api.put : App.api.del)(`/api/gare/voyages/${v.id}/documents/${id}`);
    const recevoir = (fichiers) => App.interieur.faire(async () => {
      for (const f of fichiers) { const r = await App.envoyerFichier('/api/documents', f, { espace: 'bibliotheque' }); await citer(r.document.id, true); }
    }, App.pluriel(fichiers.length, 'papier ajouté au voyage', 'papiers ajoutés au voyage'));
    return App.h('section', { class: 'card' }, App.h('div', { class: 'co-tete' }, App.h('h3', {}, 'Papiers'), App.h('button', { class: 'btn', onclick: () => App.gare.choisirPapiers(v, citer) }, 'Choisir')),
      v.documents.map((d) => App.h('div', { class: 'gare-papier' }, App.coffre.ligne(d), App.h('button', { class: 'lien-discret', 'aria-label': `Retirer ${d.titre} du voyage`, onclick: () => App.interieur.faire(() => citer(d.id, false), 'Retiré du voyage. Il reste à la bibliothèque.') }, 'Retirer'))),
      App.zoneDepot({ titre: 'Déposer un papier', detail: 'Il est rangé à la bibliothèque et rattaché ici', multiple: true, recevoir }));
  },

  async choisirPapiers(v, citer) {
    const { documents } = await App.api.get('/api/documents?espace=bibliotheque'); const pris = new Set(v.documents.map((d) => d.id));
    const liste = App.h('div', { class: 'gare-liste' }); const champ = App.h('input', { type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher un papier' });
    const peindre = () => {
      const q = App.geo.plat(champ.value); App.clear(liste);
      const vus = documents.filter((d) => App.geo.plat(`${d.titre} ${d.type_libelle}`).includes(q));
      liste.append(...(vus.length ? vus.slice(0, 80).map((d) => App.h('label', { class: 'gare-case' }, App.h('input', { type: 'checkbox', checked: pris.has(d.id), onchange: (e) => { if (e.target.checked) pris.add(d.id); else pris.delete(d.id); } }),
        App.h('span', {}, d.titre), App.h('small', {}, d.type_libelle))) : [App.vide('Aucun papier de ce nom à la bibliothèque.')]));
    };
    champ.addEventListener('input', peindre); peindre();
    App.modal.open({
      title: 'Papiers du voyage', body: App.h('div', {}, champ, liste),
      footer: [App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'), App.h('button', { class: 'btn primary', onclick: () => {
        const avant = new Set(v.documents.map((d) => d.id)); App.modal.close();
        // L'hôpital a aussi des papiers : ceux que cette liste ne montre pas restent.
        App.interieur.faire(async () => { for (const d of documents) if (avant.has(d.id) !== pris.has(d.id)) await citer(d.id, pris.has(d.id)); });
      } }, 'Enregistrer')],
    });
  },

  /* ---------- budget ---------- */
  blocBudget(v) {
    const b = v.budget_reel; const eur = App.fmt.eur; const bloc = App.h('section', { class: 'card' }, App.h('h3', {}, 'Budget'));
    const lignes = [];
    if (v.budget) lignes.push(['Prévu', eur(v.budget)]);
    if (b.prepaye) lignes.push(['Réservé avant le départ', eur(b.prepaye)]);
    if (b.couvert) lignes.push(['Dépensé pendant le voyage', eur(b.sur_place)]);
    if (b.couvert && b.prepaye) lignes.push(['Total', eur(b.total)]);
    if (v.budget && (b.total || b.couvert)) lignes.push(b.total > v.budget ? ['Dépassement', eur(b.total - v.budget)] : ['Reste', eur(v.budget - b.total)]);
    if (v.budget && (b.total || b.couvert)) bloc.append(App.h('span', { class: `jauge${b.total > v.budget ? ' depasse' : ''}`, role: 'img', 'aria-label': `${Math.round((b.total / v.budget) * 100)} % du budget` }, App.h('i', { style: `width:${Math.min(100, (b.total / v.budget) * 100)}%` })));
    if (lignes.length) bloc.append(App.metricList(lignes)); else bloc.append(App.h('p', { class: 'hint' }, 'Aucun budget prévu. Il s’ajoute avec « Modifier ».'));
    if (b.categories.length) {
      const basculer = (c) => App.interieur.faire(() => App.fiches.modifier('voyages', v.id, { hors_budget: c.compte ? [...v.hors_budget, c.nom] : v.hors_budget.filter((n) => n !== c.nom) }));
      bloc.append(App.note('Détail des dépenses', App.h('p', { class: 'hint' }, 'Décochez ce qui n’a rien à voir avec le voyage, comme le loyer.'), b.categories.map((c) => App.h('label', { class: 'gare-case' },
        App.h('input', { type: 'checkbox', checked: c.compte, onchange: () => basculer(c) }), App.h('span', {}, c.nom), App.h('small', { class: 'montant' }, eur(c.montant))))));
    } else if (!b.couvert && (v.moment === 'passe' || v.moment === 'en_cours')) bloc.append(App.h('p', { class: 'hint' }, 'La banque n’a pas d’opérations à ces dates : les dépenses sur place ne sont pas connues.'));
    return bloc;
  },

  /* ---------- note ---------- */
  blocNote(v) {
    if (!v.note) return null;
    return App.h('section', { class: 'card' }, App.h('h3', {}, 'Notes'), App.h('div', { class: 'gare-note' }, v.note));
  },

  editerVoyage(v) {
    const note = App.h('textarea', { name: 'note', rows: 4 }); note.value = v ? v.note : '';
    App.fiches.editer({
      table: 'voyages', titre: v ? 'Modifier le voyage' : 'Nouveau voyage', fiche: v, supprime: { message: 'Voyage supprimé. Ses papiers restent à la bibliothèque.', avant: () => { App.gare.voyage = null; } },
      champs: [['nom', 'Nom', App.input('nom', { value: v ? v.nom : '', maxlength: 120, placeholder: 'Une semaine à Lisbonne' }), { full: true }],
        ['debut', 'Départ', App.dateField('debut', { value: (v && v.debut) || '' })], ['fin', 'Retour', App.dateField('fin', { value: (v && v.fin) || '' }), { hint: 'Laissez vide pour une simple idée.' }],
        ['budget', 'Budget en euros', App.input('budget', { type: 'number', min: '0', step: '1', value: v && v.budget !== null ? v.budget : '' })], ['couleur', 'Couleur', App.champCouleur(v ? v.couleur : 0)], ['note', 'Notes', note, { full: true }]],
      apres: (r) => { if (!v) App.gare.voyage = r.id; },
    });
  },

  /* ---------- la carte du monde ---------- */
  /* Rien que la carte : un point se nomme au survol, et ouvre son voyage. */
  async vueCarte(page) {
    const G = App.gare; const [geo, tous] = await Promise.all([App.geo.charger(), App.api.get('/api/gare/voyages')]); const auj = App.todayISO();
    // Visité veut dire visité : ni les idées, ni les étapes encore à venir.
    const faits = tous.filter((v) => v.moment === 'passe' || v.moment === 'en_cours').map((v) => {
      const etapes = v.etapes.filter((e) => v.moment === 'passe' || (e.arrivee && e.arrivee <= auj)); return { ...v, etapes, pays: [...new Set(etapes.map((e) => e.pays).filter(Boolean))] };
    });
    if (!faits.some((v) => v.etapes.length)) { page.append(App.h('div', { class: 'card' }, App.vide('La carte se remplit avec les étapes de vos voyages passés.'))); return; }
    page.append(App.h('div', { class: 'card gare-monde' }, G.carte(geo, faits, { monde: true, ouvrir: G.ouvrirVoyage })));
    G.suivre(page);
  },
};

App.interieur.LIEUX.gare = {
  nom: 'Gare',
  vues: [['carte', 'Carte', App.gare.vueCarte], ['voyages', 'Voyages', App.gare.vueVoyages]],
};
