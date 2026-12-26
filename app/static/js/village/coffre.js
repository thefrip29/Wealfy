/* Bibliothèque et hôpital : un même coffre, deux espaces.

   Ce sont des lieux de rangement : on dépose, on cherche, on ouvre. L'hôpital
   garde en plus les rendez-vous et les mesures, en simples listes. */
App.coffre = {
  ESPACES: { bibliotheque: 'bibliotheque', hopital: 'sante' },
  ACCEPTE: '.pdf,.png,.jpg,.jpeg,.webp,.heic,.bmp,.tif,.tiff,.txt,.md,.csv,.docx,.pptx,.ppsx,.xlsx',
  q: '',

  get espace() { return App.coffre.ESPACES[App.interieur.lieu]; },

  entrer() {
    const c = App.coffre;
    if (c.dernier !== App.interieur.lieu) c.q = '';
    c.dernier = App.interieur.lieu;
  },

  /* ---------- dépôt ---------- */
  /* Un par un : la lecture d'une photo occupe déjà la machine quelques secondes. */
  async deposer(fichiers, espace, plus = {}) {
    if (!fichiers.length || App.coffre.enCours) return false;
    App.coffre.enCours = true;
    const suivi = App.h('div', { class: 'toast info co-suivi', role: 'status' });
    App.el('#toast-host').append(suivi);
    const bilan = { sante: 0, bibliotheque: 0, ecole: 0, doublons: 0, douteux: 0, refus: [] };
    try {
      for (const [i, f] of fichiers.entries()) {
        suivi.textContent = `Lecture de ${f.name}${fichiers.length > 1 ? ` (${i + 1} sur ${fichiers.length})` : ''}…`;
        try {
          const r = await App.envoyerFichier('/api/documents', f, { espace, ...plus });
          if (r.statut === 'doublon') bilan.doublons += 1;
          else { bilan[r.document.espace] += 1; if (r.document.a_verifier) bilan.douteux += 1; }
        } catch (e) { bilan.refus.push(`${f.name} : ${e.message}`); }
      }
    } finally { suivi.remove(); App.coffre.enCours = false; }
    const parts = [];
    if (bilan.sante) parts.push(`${bilan.sante} à l’hôpital`);
    if (bilan.bibliotheque) parts.push(`${bilan.bibliotheque} à la bibliothèque`);
    if (bilan.ecole) parts.push(`${bilan.ecole} à l’école`);
    if (parts.length) App.toast(`Rangé : ${parts.join(', ')}.${bilan.douteux ? ` ${bilan.douteux} à vérifier.` : ''}`, 'success', 5200);
    if (bilan.doublons) App.toast(bilan.doublons > 1 ? `${bilan.doublons} documents étaient déjà rangés.` : 'Ce document est déjà rangé.', 'info');
    for (const r of bilan.refus.slice(0, 3)) App.toast(r, 'error', 7000);
    return bilan.sante + bilan.bibliotheque + bilan.ecole > 0;
  },

  /* ---------- arborescence ---------- */
  /* Un dossier par type, puis un par thème quand il y en a plusieurs. */
  async vueDocuments(page) {
    const c = App.coffre; const A = App.arbre; const hopital = App.interieur.lieu === 'hopital';
    const lire = () => App.api.get(`/api/documents?espace=${c.espace}&q=${encodeURIComponent(c.q)}`);
    const champ = App.h('input', { type: 'search', value: c.q, placeholder: 'Chercher dans les titres et le contenu', 'aria-label': 'Chercher' });
    const liste = App.h('div', { class: 'card arborescence' });
    const recevoir = async (f, plus) => { if (await c.deposer(f, c.espace, plus)) await App.interieur.rafraichir(); };

    const type = (t, docs) => {
      const siens = docs.filter((x) => x.type === t.type);
      // La santé montre tous ses rayons, même vides : on sait où déposer.
      if (!siens.length && !hopital) return null;
      const themes = [...new Set(siens.flatMap((x) => x.themes.slice(0, 1)))].sort((a, b) => a.localeCompare(b, 'fr'));
      const range = (x) => themes.length > 1 && x.themes.length;
      return A.dossier({
        cle: `doc:${t.type}`, nom: t.pluriel, icone: `t_${t.type}`, infos: siens.length ? String(siens.length) : null, classe: `racine${siens.length ? '' : ' vide'}`, deposer: (f) => recevoir(f, { type: t.type }),
        enfants: () => (siens.length ? [...(themes.length > 1 ? themes.map((th) => {
          const dedans = siens.filter((x) => x.themes[0] === th);
          return A.dossier({ cle: `doc:${t.type}:${th}`, nom: th, infos: String(dedans.length), enfants: () => dedans.map((x) => c.ligne(x)) });
        }) : []), ...siens.filter((x) => !range(x)).map((x) => c.ligne(x))] : [A.vide('Glissez un document ici.')]),
      });
    };
    const remplir = (d) => {
      App.clear(liste);
      if (c.q.trim()) {
        const trouves = d.documents.map((x) => c.ligne(x, true));
        liste.append(...(trouves.length ? trouves : [App.h('p', { class: 'co-vide' }, `Rien ne correspond à « ${c.q.trim()} ».`)]));
        return;
      }
      const rayons = d.types.map((t) => type(t, d.documents)).filter(Boolean);
      liste.append(...(rayons.length ? rayons : [App.h('p', { class: 'co-vide' }, 'Déposez un bail, une facture ou une pièce d’identité pour commencer.')]));
    };
    let delai;
    champ.addEventListener('input', () => {
      clearTimeout(delai);
      delai = setTimeout(async () => { c.q = champ.value; const { q } = c; const r = await lire(); if (q === c.q) remplir(r); }, 160);
    });
    const d = await lire();
    remplir(d);
    page.append(App.h('div', { class: 'co-recherche' }, champ), liste,
      App.zoneDepot({
        titre: 'Déposer des documents', multiple: true, accept: c.ACCEPTE,
        detail: d.ocr ? 'Ils sont lus et triés tout seuls. Ou lâchez-les sur le bon dossier.' : 'PDF, Word, PowerPoint, Excel, texte. Les photos sont rangées sans être lues sur ce système.', recevoir: (f) => recevoir(f),
      }),
      App.h('div', { class: 'co-pied' },
        App.h('button', { class: 'lien-discret', onclick: () => App.api.post('/api/documents/ouvrir-dossier').catch((e) => App.toast(e.message, 'error')) }, 'Ouvrir le dossier'),
        d.corbeille ? App.h('button', { class: 'lien-discret', onclick: c.ouvrirCorbeille }, `Corbeille (${d.corbeille})`) : null));
  },

  /* En recherche, la ligne dit aussi de quel dossier elle vient. */
  ligne(x, cherche) {
    return App.arbre.feuille({
      nom: x.titre, icone: App.arbre.iconeDe(x.extension), faire: () => App.coffre.ouvrirDocument(x.id),
      infos: [cherche && x.type_libelle, x.date_document && App.fmt.date(x.date_document)].filter(Boolean).join(' · '),
      etat: x.echeance && App.jours(x.echeance) < 90 ? App.h('span', { class: 'pill warn' }, App.expiration(x.echeance)) : x.a_verifier ? App.h('span', { class: 'pill accent' }, 'À vérifier') : null,
    });
  },

  /* ---------- un document ---------- */
  async ouvrirDocument(id) {
    const c = App.coffre; let d; let tous; let matieres;
    try {
      d = await App.api.get(`/api/documents/${id}`);
      tous = await App.api.get(`/api/documents?espace=${d.espace}`);
      if (d.espace === 'ecole') matieres = (await App.api.get('/api/ecole/matieres')).map((m) => m.nom);
    } catch (e) { App.toast(e.message, 'error'); return; }
    const url = `/api/documents/${id}/fichier`;
    const image = ['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(d.extension);
    const apercu = d.affichable
      ? (image ? App.h('img', { src: url, alt: d.titre }) : App.h('iframe', { src: d.extension === 'pdf' ? `${url}#navpanes=0&view=FitH` : url, title: d.titre }))
      : App.h('div', { class: 'co-sans-apercu' }, App.h('p', {}, `Pas d’aperçu pour un fichier .${d.extension}`), App.h('button', { type: 'button', class: 'btn primary', onclick: () => App.api.post(`/api/documents/${id}/ouvrir`).catch((e) => App.toast(e.message, 'error')) }, 'Ouvrir'));
    const types = App.h('select', { name: 'type' });
    for (const [espace, nom] of [['sante', 'Hôpital'], ['bibliotheque', 'Bibliothèque'], ['ecole', 'École']]) {
      types.append(App.h('optgroup', { label: nom }, tous.tous_types.filter((t) => t.espace === espace)
        .map((t) => App.h('option', { value: t.type, selected: t.type === d.type }, t.libelle))));
    }
    const note = App.h('textarea', { name: 'note', rows: 4, placeholder: 'Vos remarques' }); note.value = d.note;
    const sante = d.espace === 'sante';
    const form = App.h('form', { class: 'form-grid', onsubmit: (e) => { e.preventDefault(); enregistrer(); } },
      App.field('Titre', App.input('titre', { value: d.titre }), { full: true }), App.field('Type', types),
      // Un support se range par matière ; ailleurs, les thèmes sont libres.
      matieres ? App.field('Matière', App.select('themes', [['', 'Aucune'], ...matieres.map((m) => [m, m])], d.themes.find((t) => matieres.includes(t)) || '')) : null,
      matieres ? App.field('Rangement', App.select('rayon', [['', 'Selon le titre'], ...App.ecole.RAYONS], d.rayon)) : null,
      App.field('Date du document', App.dateField('date_document', { value: d.date_document || '' })),
      App.field(sante ? 'Praticien' : 'Organisme', App.input('emetteur', { value: d.emetteur })),
      App.field('Expire le', App.dateField('echeance', { value: d.echeance || '' })),
      App.field('Note', note, { full: true }),
      App.h('div', { class: 'field full' }, App.note('Plus de détails', App.h('div', { class: 'form-grid' },
        App.field('Lieu', App.input('lieu', { value: d.lieu })), matieres ? null : App.field('Thèmes', App.input('themes', { value: d.themes.join(', '), placeholder: 'Séparés par des virgules' }))))));
    async function enregistrer() {
      const v = App.formValues(form);
      if (!v.titre.trim()) { App.invalide(form, 'titre', 'Donnez un titre au document.'); return; }
      try {
        const r = await App.api.put(`/api/documents/${id}`, { ...v, themes: (matieres ? [v.themes] : v.themes.split(',')).map((t) => t.trim()).filter(Boolean) });
        App.modal.close();
        App.toast(r.espace !== d.espace ? `Déplacé : ${{ sante: 'hôpital', ecole: 'école' }[r.espace] || 'bibliothèque'}.` : 'Document enregistré.', 'success');
        App.interieur.rafraichir();
      } catch (e) { App.toast(e.message, 'error', 6000); }
    }
    const supprimer = async () => {
      try { await App.api.del(`/api/documents/${id}`); } catch (e) { App.toast(e.message, 'error', 6000); return; }
      App.modal.close(); await App.interieur.rafraichir();
      App.toast('Document mis à la corbeille.', 'info', 6000, { libelle: 'Annuler', faire: async () => { await App.api.post(`/api/documents/${id}/restaurer`); App.interieur.rafraichir(); } });
    };
    App.modal.open({
      title: d.titre, wide: true,
      body: App.h('div', { class: 'co-fiche' }, App.h('div', { class: 'co-apercu' }, apercu),
        App.h('div', {}, d.a_verifier ? App.h('p', { class: 'callout' }, d.lecture === 'aucune' ? 'Aucun texte n’a pu être lu. Indiquez le type vous-même : le document deviendra un exemple pour les suivants.'
          : 'Le tri n’est pas sûr du type. Corrigez-le si besoin et enregistrez : les documents semblables suivront.') : null, form,
        d.extrait ? App.note('Texte lu', App.h('pre', { class: 'co-extrait' }, d.extrait)) : null)),
      footer: [App.h('button', { class: 'btn danger', style: 'margin-right:auto', onclick: supprimer }, 'Supprimer'),
        App.h('a', { class: 'btn', href: `${url}?telecharger=1` }, 'Télécharger'), App.h('button', { class: 'btn primary', onclick: enregistrer }, 'Enregistrer')],
    });
  },

  async ouvrirCorbeille() {
    const c = App.coffre; const docs = await App.api.get('/api/corbeille');
    App.modal.open({
      title: 'Corbeille',
      body: App.h('div', {}, docs.map((x) => App.h('div', { class: 'metric-row' }, App.h('span', { class: 'm-label' }, x.titre),
        App.h('button', { class: 'btn small', onclick: async () => { await App.api.post(`/api/documents/${x.id}/restaurer`); App.modal.close(); App.interieur.rafraichir(); } }, 'Restaurer')))),
      footer: App.h('button', {
        class: 'btn danger', onclick: () => App.confirm(`Effacer définitivement ${docs.length} document(s) ? Les fichiers ne pourront pas être récupérés.`, async () => {
          try { await App.api.del('/api/corbeille'); App.toast('Corbeille vidée.', 'success'); } catch (e) { App.toast(e.message, 'error'); }
          App.interieur.rafraichir();
        }, 'Effacer définitivement'),
      }, 'Vider la corbeille'),
    });
  },

  /* ---------- rendez-vous ---------- */
  async vueRdv(page) {
    const c = App.coffre; const r = await App.api.get('/api/rendez-vous');
    const bloc = (titre, liste, vide) => App.h('div', { class: 'card' }, App.h('h3', {}, titre), liste.length ? liste.map((x) => App.h('div', { class: 'co-rdv' },
      App.h('div', {}, App.h('div', { class: 'co-doc-titre' }, x.titre), App.h('div', { class: 'co-doc-infos' }, [App.quand(x.debut), x.lieu, x.note].filter(Boolean).join(' · '))),
      App.menuLigne([['Supprimer', async () => { await App.api.del(`/api/rendez-vous/${x.id}`); App.interieur.rafraichir(); }]]))) : App.h('p', { class: 'co-vide' }, vide));
    const form = App.h('form', { class: 'form-grid' }, App.field('Quoi', App.input('titre', { placeholder: 'Consultation, vaccin…' }), { full: true }),
      App.field('Date', App.dateField('date')), App.field('Heure', App.input('heure', { placeholder: '14:30', maxlength: 5 })), App.field('Lieu', App.input('lieu'), { full: true }),
      App.h('div', { class: 'field full' }, App.h('button', { class: 'btn primary' }, 'Ajouter')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const v = App.formValues(form);
      if (!v.titre.trim()) { App.invalide(form, 'titre', 'Indiquez l’objet du rendez-vous.'); return; }
      if (!v.date) { App.invalide(form, 'date', 'Indiquez une date.'); return; }
      try { await App.api.post('/api/rendez-vous', { ...v, heure: v.heure || '00:00' }); App.interieur.rafraichir(); } catch (err) { App.toast(err.message, 'error'); }
    });
    page.append(App.h('div', { class: 'co-deux' }, App.h('div', { class: 'co-pile' }, bloc('À venir', r.a_venir, 'Aucun rendez-vous prévu.'), r.passes.length ? bloc('Passés', r.passes.slice(0, 20), '') : null),
      App.h('div', { class: 'co-pile' }, App.h('div', { class: 'card' }, App.h('h3', {}, 'Nouveau rendez-vous'), form),
        App.h('div', { class: 'card' }, App.h('h3', {}, 'Depuis Doctolib'), App.zoneDepot({
          titre: 'Déposer un fichier .ics', detail: 'Ajoutez le rendez-vous à votre agenda, puis exportez-le.', accept: '.ics,text/calendar',
          recevoir: async ([f]) => { const n = (await App.envoyerFichier('/api/rendez-vous/import', f)).importes; App.toast(`${n} rendez-vous importé${n > 1 ? 's' : ''}.`, 'success'); App.interieur.rafraichir(); },
        }), App.note('Pourquoi pas une connexion directe ?', App.h('p', { class: 'hint' }, 'Doctolib réserve son accès aux professionnels partenaires. Le fichier d’agenda évite de confier votre mot de passe à ce logiciel.'))))));
  },

  /* ---------- mesures ---------- */
  /* Un registre : la dernière valeur de chaque mesure, et son historique. */
  async vueMesures(page) {
    const m = await App.api.get('/api/mesures?jours=365');
    const nombre = (s, v) => `${App.fmt.num(v, s.decimales)}${s.unite ? ` ${s.unite}` : ''}`;
    const tableau = (lignes) => App.h('div', { class: 'scroll-y' }, App.h('table', { class: 'table' }, App.h('tbody', {}, lignes.map((l) => App.h('tr', {}, l.map((v, i) => App.h('td', { class: i ? 'right' : '' }, v)))))));
    const registre = (titre, valeur, date, lignes) => App.h('details', { class: 'co-registre' },
      App.h('summary', {}, App.h('span', { class: 'co-doc-titre' }, titre), App.h('span', { class: 'co-doc-infos' }, App.fmt.date(date)), App.h('strong', {}, valeur)), tableau(lignes));
    if (m.series.length || m.activites.length) {
      page.append(App.h('div', { class: 'card co-liste' },
        m.series.map((s) => { const p = [...s.points].reverse(); return registre(s.libelle, nombre(s, p[0].valeur), p[0].date, p.map((q) => [App.fmt.date(q.date), nombre(s, q.valeur)])); }),
        m.activites.length ? registre('Activités', String(m.activites.length), m.activites[0].date, m.activites.map((a) => [App.fmt.date(a.date), a.nom || a.type,
          a.distance_m ? `${App.fmt.num(a.distance_m / 1000, 1)} km` : '—', a.duree_s ? `${Math.round(a.duree_s / 60)} min` : '—'])) : null));
    } else page.append(App.h('div', { class: 'card' }, App.vide('Aucune mesure pour l’instant.')));
    const form = App.h('form', { class: 'form-grid' }, App.field('Mesure', App.select('cle', m.cles.map((k) => [k.cle, k.unite ? `${k.libelle} (${k.unite})` : k.libelle]), 'poids')),
      App.field('Date', App.dateField('date', { value: App.todayISO() })), App.field('Valeur', App.h('input', { type: 'number', step: 'any', name: 'valeur' })), App.h('div', { class: 'field' }, App.h('label', {}, '\u00a0'), App.h('button', { class: 'btn' }, 'Ajouter')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const v = App.formValues(form);
      if (v.valeur === '') { App.invalide(form, 'valeur', 'Indiquez une valeur.'); return; }
      try { await App.api.post('/api/mesures', v); App.interieur.rafraichir(); } catch (err) { App.toast(err.message, 'error'); }
    });
    page.append(App.h('div', { class: 'co-deux' }, App.coffre.blocGarmin(m.garmin), App.h('div', { class: 'card' }, App.h('h3', {}, 'Saisir une mesure'), form)));
    // Une lecture par jour suffit, à l'ouverture de la page. Un échec se tait :
    // le bouton « Actualiser » en donnera la raison.
    const { connecte, lu_le: lu } = m.garmin; const auj = App.todayISO();
    if (connecte && (lu || '').slice(0, 10) !== auj && App.coffre.garminTente !== auj) {
      App.coffre.garminTente = auj;
      App.api.post('/api/garmin/lire').then(() => { if (page.isConnected) App.interieur.rafraichir(); }).catch(() => {});
    }
  },

  /* ---------- Garmin Connect ---------- */
  CLE_GARMIN: 'https://connect.garmin.com/app/settings/personalApiToken',

  blocGarmin(g) {
    const lire = async (bouton) => {
      const nom = bouton.textContent; bouton.disabled = true; bouton.textContent = 'Lecture chez Garmin…';
      try {
        const r = await App.api.post('/api/garmin/lire');
        App.toast(`Garmin lu : ${App.pluriel(r.jours, 'jour')} de mesures, ${App.pluriel(r.activites, 'activité')}.`, 'success', 5200); App.interieur.rafraichir();
      } catch (e) { App.toast(e.message, 'error', 7000); bouton.disabled = false; bouton.textContent = nom; }
    };
    const fichier = App.note('Importer un fichier à la place', App.zoneDepot({
      titre: 'Déposer l’export Garmin', detail: 'L’archive .zip de votre compte, ou le .csv des activités', accept: '.zip,.json,.csv',
      recevoir: async ([f]) => { const r = await App.envoyerFichier('/api/mesures/garmin', f); App.toast(`Importé : ${App.pluriel(r.jours, 'jour')} de mesures, ${App.pluriel(r.activites, 'activité')}.`, 'success', 5200); App.interieur.rafraichir(); },
    }));
    if (g.connecte) {
      return App.h('div', { class: 'card' }, App.h('h3', {}, 'Garmin Connect'),
        App.h('p', { class: 'hint' }, g.lu_le ? `Connecté. Lu le ${App.fmt.date(g.lu_le.slice(0, 10))} à ${g.lu_le.slice(11, 16)}.` : 'Connecté. Pas encore lu.'),
        App.h('div', { class: 'co-barre' }, App.h('button', { class: 'btn primary', onclick: (e) => lire(e.currentTarget) }, 'Actualiser'),
          App.h('button', { class: 'btn', onclick: () => App.interieur.faire(() => App.api.del('/api/garmin'), 'Garmin déconnecté. Vos mesures restent ici.') }, 'Déconnecter')), fichier);
    }
    const cle = App.h('input', { type: 'password', name: 'cle', autocomplete: 'off', placeholder: 'Collez la clé ici' });
    const bouton = App.h('button', { class: 'btn primary' }, 'Connecter');
    const form = App.h('form', { class: 'form-grid' }, App.field('Clé personnelle', cle, { full: true }), App.h('div', { class: 'field full' }, bouton));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!cle.value.trim()) { App.invalide(form, 'cle', 'Collez la clé créée chez Garmin.'); return; }
      bouton.disabled = true;
      try { await App.api.put('/api/garmin', { cle: cle.value }); cle.value = ''; App.coffre.garminTente = App.todayISO(); await lire(bouton); if (bouton.isConnected && !bouton.disabled) App.interieur.rafraichir(); } catch (err) { App.toast(err.message, 'error', 7000); bouton.disabled = false; }
    });
    return App.h('div', { class: 'card' }, App.h('h3', {}, 'Connecter Garmin Connect'),
      App.h('p', { class: 'hint' }, 'Chez Garmin, choisissez « Create Key », copiez la clé, puis collez-la ici. Elle permet de lire vos mesures, jamais de les modifier.'),
      App.h('p', {}, App.h('a', { class: 'btn', href: App.coffre.CLE_GARMIN, target: '_blank', rel: 'noreferrer noopener' }, 'Créer ma clé chez Garmin')), form, fichier);
  },
};

App.interieur.LIEUX.bibliotheque = {
  nom: 'Bibliothèque', entrer: App.coffre.entrer,
  vues: [['documents', 'Documents', App.coffre.vueDocuments]],
};
App.interieur.LIEUX.hopital = {
  nom: 'Hôpital', entrer: App.coffre.entrer,
  vues: [['documents', 'Dossier', App.coffre.vueDocuments], ['rdv', 'Rendez-vous', App.coffre.vueRdv], ['mesures', 'Mesures', App.coffre.vueMesures]],
};
