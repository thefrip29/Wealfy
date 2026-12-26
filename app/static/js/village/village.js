/* Le village : navigation entre les lieux, étiquettes. La
   promenade elle-même est dans `jeu.js`.

   `App.lieux.aller(nom)` est la seule porte entre les écrans. L'écran courant
   est écrit sur <html data-lieu>, et la feuille de style montre ou cache le
   reste : la banque n'est ni déplacée ni modifiée, elle est derrière une porte. */

App.lieux = {
  courant: document.documentElement.dataset.lieu,
  classique: document.documentElement.dataset.accueil === 'classique',

  async aller(nom, { sansEffet } = {}) {
    if (nom === App.lieux.courant || App.lieux.enRoute) return;
    App.lieux.enRoute = true;
    const voile = App.el('#voile');
    const doux = !sansEffet && document.documentElement.dataset.anim !== 'econome';
    try {
      if (doux) {
        voile.className = 'ferme';
        await App.pause(330);
      }
      const depuis = App.lieux.courant;
      App.interieur.quitter();
      App.lieux.courant = nom;
      document.documentElement.dataset.lieu = nom;
      window.scrollTo(0, 0);
      App.scene.fermer();
      if (nom === 'village') await App.village.ouvrir(depuis);
      else {
        App.village.quitter();
        App.scene.ouvrir(nom);
        if (nom === 'banque') {
          // La barre était masquée : ses onglets n'avaient pas de largeur.
          App.placeIndicator();
          await App.showTab(App.currentTab, null);
          App.placeIndicator();
        } else await App.interieur.ouvrir(nom);
      }
    } catch (e) {
      App.toast(e.message, 'error');
    } finally {
      if (doux) {
        voile.className = 'ouvre';
        setTimeout(() => { voile.className = ''; }, 420);
      }
      App.lieux.enRoute = false;
    }
  },
};

App.pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

App.village = {
  etat: null,

  /* ---------- entrée et sortie ---------- */
  async ouvrir(depuis) {
    if (!App.village.pret) App.village.installer(await App.api.get('/api/village'));
    if (App.village.jeu) {
      if (depuis && depuis !== 'village') App.village.jeu.poserDevant(depuis);
      App.village.jeu.demarrer();
    }
    await App.village.rafraichir();
  },

  quitter() { if (App.village.jeu) App.village.jeu.arreter(); },

  async rafraichir() {
    const e = await App.api.get('/api/village');
    App.village.etat = e;
    if (App.village.jeu) App.village.jeu.habiller(e.personnage);
    App.village.peindreEtiquettes();
  },

  regler(patch) { return App.api.put('/api/village/reglages', patch); },

  installer(etat) {
    App.village.pret = true; App.village.etat = etat;
    const hud = App.el('#village');
    App.el('#v-lieux').append(...Monde.LIEUX.map((l) => App.h('button', {
      class: 'v-lieu', onclick: () => App.village.entrer(l.id),
    }, App.icone(l.id), App.h('span', {}, l.nom))));
    const V = App.village;
    App.el('#v-reglages').append(...[
      ['jour', 'Jour ou nuit', () => App.setTheme(App.currentTheme() === 'dark' ? 'clair' : 'sombre')],
      ['saison', 'Saison', V.ouvrirSaison], ['perso', 'Mon personnage', V.ouvrirPersonnage],
      ['aide', 'Commandes', V.ouvrirAide], ['retour', 'Interface d’avant', V.ouvrirRetour],
    ].map(([id, titre, faire]) => App.h('button', { class: 'v-reglage', id: `v-${id}`, title: titre, 'aria-label': titre, onclick: faire }, App.icone(id))));
    App.el('#co-voir').addEventListener('click', () => App.interieur.replier(!App.el('#coffre').classList.contains('replie')));
    // Le verre du village est petit : la scène y bouge à chaque image.
    for (const id of ['v-reglages', 'v-lieux', 'co-vues', 'co-voir']) App.verre.poser(App.el(`#${id}`), { bord: 18, force: 40, flou: 3 });
    App.verre.poser(App.el('#coffre .co-capsule'), { bord: 18, force: 40, flou: 3 });
    App.verre.poser(App.el('#co-fenetre'), { bord: 34, force: 90, flou: 16 });
    // Un fichier lâché n'importe où dans le village : le tri choisit la maison.
    hud.addEventListener('dragover', (e) => { e.preventDefault(); hud.classList.add('survol'); });
    hud.addEventListener('dragleave', (e) => { if (!hud.contains(e.relatedTarget)) hud.classList.remove('survol'); });
    hud.addEventListener('drop', async (e) => {
      hud.classList.remove('survol');
      if (await App.coffre.deposer([...e.dataTransfer.files], 'bibliotheque')) App.village.rafraichir();
    });

    try {
      App.village.jeu = new JeuVillage(App.el('#v-scene'), App.el('#v-etiquettes'), etat.saison);
    } catch (e) {
      // Sans carte graphique utilisable, les boutons suffisent à entrer partout.
      console.warn('Village 3D indisponible :', e);
      hud.classList.add('sans-3d');
      App.el('#v-prompt').textContent = 'La 3D n’est pas disponible sur cette machine. Entrez dans un bâtiment avec les boutons.';
      App.el('#v-prompt').hidden = false;
    }
    if (App.village.jeu) {
      const nuit = () => { App.village.jeu.nuitVoulue = App.currentTheme() === 'dark' ? 1 : 0; };
      nuit();
      App.village.jeu.r.nuit = App.village.jeu.nuitVoulue;
      new MutationObserver(nuit).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
  },

  async entrer(id) {
    if (App.village.jeu) await App.village.jeu.approcher(id);
    await App.lieux.aller(id);
  },

  /* ---------- étiquettes ---------- */
  peindreEtiquettes() {
    for (const n of App.els('.v-etiquette')) {
      const { id } = n.dataset;
      const badge = n.querySelector('.v-badge');
      if (badge) { badge.textContent = App.village.attente(id); badge.hidden = !badge.textContent; }
    }
  },

  /* Ce qu'annonce l'étiquette d'un bâtiment. */
  attente(id) {
    const e = App.village.etat;
    return ({
      ecole: () => (e.ecole.cartes ? App.pluriel(e.ecole.cartes, 'carte') : ''),
      gare: () => (e.gare.voyage ? App.gare.depart(e.gare.voyage) : ''),
    }[id] || (() => ''))();
  },

  /* ---------- fenêtres ---------- */
  ouvrirPersonnage() {
    const p = { ...App.village.etat.personnage };
    const nom = App.input('nom', { value: p.nom, maxlength: 24, placeholder: 'Votre prénom' });
    const pastilles = (cle, couleurs, titre) => {
      const hote = App.h('div', { class: 'v-pastilles', role: 'group', 'aria-label': titre });
      couleurs.forEach((c, i) => hote.append(App.h('button', {
        type: 'button', class: 'v-pastille', style: `background:${c}`, 'aria-label': `${titre} ${i + 1}`, 'aria-pressed': String(p[cle] === i),
        onclick: (e) => {
          p[cle] = i;
          App.els('button', hote).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          if (App.village.jeu) App.village.jeu.habiller(p);
        },
      })));
      return hote;
    };
    let garde = false;
    App.modal.open({
      title: 'Mon personnage',
      body: App.h('div', { class: 'form-grid' }, App.field('Prénom', nom, { full: true }),
        App.field('Tenue', pastilles('tenue', Monde.TENUES, 'Tenue')), App.field('Peau', pastilles('peau', Monde.PEAUX, 'Peau')),
        App.field('Cheveux', pastilles('cheveux', Monde.CHEVEUX, 'Cheveux'))),
      footer: [App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', {
          class: 'btn primary',
          onclick: async () => {
            garde = true;
            await App.village.regler({ personnage: { ...p, nom: nom.value } });
            App.modal.close(); App.village.rafraichir();
          },
        }, 'Enregistrer')],
      onClose: () => { if (!garde && App.village.jeu) App.village.jeu.habiller(App.village.etat.personnage); },
    });
  },

  ouvrirSaison() {
    const noms = [['auto', 'Celle du calendrier'], ['printemps', 'Printemps'], ['ete', 'Été'], ['automne', 'Automne'], ['hiver', 'Hiver']];
    App.modal.open({
      title: 'Saison du village',
      body: App.h('div', { class: 'co-types' }, noms.map(([id, nom]) => App.h('button', {
        class: `co-type${App.village.etat.saison === id ? ' actif' : ''}`, 'aria-pressed': String(App.village.etat.saison === id),
        onclick: async () => {
          App.village.etat.saison = (await App.village.regler({ saison: id })).saison;
          App.modal.close();
          if (App.village.jeu) App.village.jeu.batir(id);
        },
      }, nom))),
      footer: App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Fermer'),
    });
  },

  ouvrirAide() {
    App.modal.open({
      title: 'Se déplacer',
      body: App.h('div', {}, App.metricList([['Marcher', 'Flèches, ou ZQSD'], ['Aller quelque part', 'Cliquer au sol'], ['Entrer', 'Entrée devant la porte, ou cliquer le bâtiment'],
        ['Courir', 'Maj'], ['Tourner la vue', 'Glisser la souris'], ['Zoomer', 'Molette'], ['Ranger un document', 'Le lâcher dans le village']])),
      footer: App.h('button', { class: 'btn primary', onclick: () => App.modal.close() }, 'Compris'),
    });
  },

  ouvrirRetour() {
    App.modal.open({
      title: 'Revenir à l’interface d’avant',
      body: App.h('div', {}, App.h('p', {}, 'L’application s’ouvrira directement sur le patrimoine, comme avant le village.'),
        App.h('p', { class: 'hint' }, 'Vos documents restent en place. Pour retrouver le village : Paramètres, Affichage, Accueil.')),
      footer: [App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Rester au village'),
        App.h('button', { class: 'btn primary', onclick: () => App.village.choisirAccueil('classique') }, 'Revenir à l’interface d’avant')],
    });
  },

  async choisirAccueil(accueil) {
    await App.village.regler({ accueil });
    window.location.reload();
  },
};

/* « demain à 10:15 », « dans 9 jours, 10:15 ». */
App.jours = (iso) => Math.round((new Date(`${iso.slice(0, 10)}T00:00`) - new Date(`${App.todayISO()}T00:00`)) / 86400000);
App.quand = function (debut) {
  const n = App.jours(debut); const h = debut.slice(11, 16);
  const jour = n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n > 1 && n < 15 ? `Dans ${n} jours` : `Le ${App.fmt.date(debut)}`;
  return h && h !== '00:00' ? `${jour}, ${h}` : jour;
};
App.expiration = function (iso) {
  const n = App.jours(iso);
  if (n < 0) return `Expiré le ${App.fmt.date(iso)}`;
  return n === 0 ? 'Expire aujourd’hui' : n < 120 ? `Expire dans ${n} jour${n > 1 ? 's' : ''}` : `Expire le ${App.fmt.date(iso)}`;
};
