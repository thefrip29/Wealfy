/* Amorçage : navigation par onglets, sélecteur de mois, rafraîchissements. */
App.currentTab = 'overview';

/* Les taux de change disponibles, et le choix memorise.

   Lecture purement locale : ces taux ont ete poses par le rafraichissement des
   cours, la seule route qui sorte sur le reseau. Un taux absent n'est pas une
   panne, c'est un « pas encore releve » — l'euro reste alors seul propose. */
App.chargerDevises = async function () {
  try {
    const res = await App.api.get('/api/fx');
    App.state.devises = (res.devises || []).filter((d) => d.taux);
  } catch (e) {
    App.state.devises = [];
  }
  let choisie = null;
  try { choisie = localStorage.getItem(App.CLE_DEVISE); } catch (e) { /* ignore */ }
  const dispo = (App.state.devises || []).find((d) => d.code === choisie);
  App.devise = dispo || { code: 'EUR', taux: 1, date: null };
  // Ouvrir l'application en dollars doit donner un taux du jour, pas celui de
  // la derniere session. Sans `await` : le premier rendu passe avant.
  if (App.devise.code !== 'EUR') {
    App.rafraichirDevises().then((change) => {
      if (change && App.currentTab === 'wealth') App.tabs.wealth.load();
    });
  }
};

/* Le taux du moment, demande au fournisseur de cours.

   L'affichage ne l'attend JAMAIS : on bascule avec le dernier taux connu, et
   l'onglet se corrige tout seul si un plus frais arrive. Changer de devise ne
   doit pas donner l'impression d'attendre le reseau — et sans cours actives,
   la lecture en dollars continue de fonctionner sur le taux en cache. */
App.DELAI_TAUX = 60000;

App.rafraichirDevises = async function () {
  App.state.tauxDemandeA = Date.now();
  let res;
  try { res = await App.api.post('/api/fx/refresh', {}); } catch (e) { return false; }
  const dispos = (res.devises || []).filter((d) => d.taux);
  if (!dispos.length) return false;
  const avantTaux = App.devise.taux;
  App.state.devises = dispos;
  const frais = dispos.find((d) => d.code === App.devise.code);
  if (frais) App.devise = frais;
  return !!frais && frais.taux !== avantTaux;
};

/* Une garde d'une minute : basculer d'avant en arriere ne doit pas declencher
   une requete a chaque aller-retour. */
App.tauxARedemander = function () {
  return Date.now() - (App.state.tauxDemandeA || 0) > App.DELAI_TAUX;
};

App.choisirDevise = function (code) {
  const d = (App.state.devises || []).find((x) => x.code === code);
  App.devise = d || { code: 'EUR', taux: 1, date: null };
  try { localStorage.setItem(App.CLE_DEVISE, App.devise.code); } catch (e) { /* ignore */ }
  if (App.devise.code !== 'EUR' && App.tauxARedemander()) {
    App.rafraichirDevises().then((change) => {
      // On ne repeint que si le taux a REELLEMENT bouge : redessiner l'onglet
      // sous les yeux de l'utilisateur pour un chiffre identique serait une
      // agitation gratuite.
      if (change) App.tabs.wealth.load();
    });
  }
};

App.loadMeta = async function () {
  App.state.meta = await App.api.get('/api/meta');
  await App.chargerDevises();
};

/* Donnees de reference, lues UNE fois par navigation.

   `/api/assets` et `/api/market/status` etaient demandes deux fois apres
   chaque ecriture : une fois ici, une fois par `wealth.load()`. Cette
   fonction est desormais seule a les lire, et porte le parametre dont
   l'onglet Patrimoine a besoin : le mois affiche. */
App.loadRefs = async function () {
  const arrete = App.monthAsOf(App.state.month);
  const [portfolio, liabilities, market] = await Promise.all([
    App.api.get(`/api/assets?date=${arrete}`),
    App.api.get('/api/liabilities'),
    App.api.get('/api/market/status'),
  ]);
  App.state.assets = portfolio.assets;
  App.state.liabilities = liabilities;
  App.state.portfolio = portfolio;
  App.state.market = market;
};

/* Onglets qui lisent `App.state.assets` ou `App.state.liabilities` au rendu.
   La vue d'ensemble et l'archive tirent tout de leur propre appel : leur
   imposer trois lectures de plus n'apporterait rien. */
App.BESOIN_REFS = { expenses: true, wealth: true };

/* Rangées dont les cellules entrent une par une, au lieu d'arriver d'un bloc
   au milieu du déroulement.

   RÈGLE : seuls des conteneurs qui ne dessinent RIEN peuvent figurer ici. Une
   rangée dépliée n'est jamais animée elle-même — seules ses cellules le sont.
   Si elle porte une bordure ou un fond, ce décor reste donc immobile pendant
   que son contenu s'en va, puis disparaît d'un coup à la fin.

   C'est précisément ce qui arrivait au filet sous le héros : `.hero` figurait
   dans cette liste alors qu'il porte un `border-bottom`. La ligne grise restait
   figée à l'écran le temps de la transition. Le héros s'anime donc désormais
   d'un seul tenant, bordure comprise — ses deux cellules forment de toute façon
   un même bloc de lecture, le chiffre et ses statistiques.

   `.grid-2`, `.kpi-grid` et `.hero-side` sont, eux, de purs conteneurs de mise
   en page : ils ne peignent ni bordure ni fond. */
const RANGEES = '.kpi-grid, .grid-2, .hero-side';
const RETARD_MAX = 9;   // au-delà, l'attente cesse d'être agréable

/* Joue l'animation d'entrée du panneau courant.

   Le marqueur et l'ordre sont posés ICI, au rendu, et plus jamais touchés
   ensuite : toute modification d'`animation-name` sur un élément déjà affiché
   relancerait l'animation. C'est ce qui faisait rejouer l'apparition juste
   après un changement de mois. */
App.playReveal = function (sens) {
  const zone = App.el('main');
  const panneau = App.el('.panel.active');
  if (!panneau) return;

  // Le marqueur est retiré de TOUS les panneaux, pas seulement du courant :
  // une transition interrompue en laissait derrière elle sur des panneaux
  // masqués, qui continuaient donc d'animer dans le vide.
  App.els('.panel.revealing').forEach((p) => p.classList.remove('revealing'));
  // Le contenu périmé peut réapparaître : il va être animé dès la ligne
  // suivante, donc recouvert immédiatement.
  App.els('.panel.attente').forEach((p) => p.classList.remove('attente'));
  App.els('.reveal-item', panneau).forEach((el) => {
    el.classList.remove('reveal-item');
    el.style.removeProperty('--i');
  });

  App.revealOrder(panneau).forEach((el, i) => {
    el.classList.add('reveal-item');
    el.style.setProperty('--i', Math.min(i, RETARD_MAX));
  });

  if (sens) {
    zone.dataset.slide = sens;
    // Distance de défilement = largeur de MAIN, pas celle du panneau.
    //
    // La découpe se fait au bord de `main` ; le panneau, lui, est en retrait de
    // la marge interne. Parcourir la largeur du panneau laissait donc dépasser
    // une bande de la page précédente, large exactement comme cette marge.
    // Le petit écart supplémentaire entre les deux mois (deux fois la marge)
    // défile en une vingtaine de millisecondes : invisible.
    zone.style.setProperty('--slide-dist', `${Math.ceil(zone.getBoundingClientRect().width)}px`);
  } else {
    delete zone.dataset.slide;
  }
  void panneau.offsetWidth;          // reflow : l'animation peut repartir
  panneau.classList.add('revealing');
  App.doserFond(panneau);

  // Même image, même instant : la page qui part et celle qui arrive doivent
  // se mettre en mouvement ensemble, sinon ce n'est plus un défilement.
  const copies = App.els('.panel-leaving');
  if (copies.length) {
    copies.forEach((c) => c.classList.add('go'));
    clearTimeout(App.snapshotTimer);
    App.snapshotTimer = setTimeout(App.dropSnapshot, App.cssMs('--t-carousel', 560) + 80);
  }

  // Une fois l'apparition terminée, on retire tout ce qui la sert. Sans ce
  // nettoyage, `will-change` et le `filter: blur(0)` de la dernière image
  // maintiennent chaque bloc sur sa propre couche de composition : le texte y
  // est rendu légèrement plus flou, et le flou restait à l'écran jusqu'à la
  // transition suivante.
  const duree = sens ? App.cssMs('--t-carousel', 560) : App.cssMs('--t-reveal', 1050);
  const pas = sens ? App.cssMs('--carousel-step', 45) : App.cssMs('--reveal-step', 95);
  clearTimeout(App.revealTimer);
  App.revealTimer = setTimeout(() => {
    panneau.classList.remove('revealing');
    delete zone.dataset.slide;
  }, duree + pas * RETARD_MAX + 60);
};

/* Fige le panneau courant dans une copie posée par-dessus, le temps qu'elle
   sorte de l'écran. C'est ce qui donne l'impression de POUSSER le mois hors du
   cadre plutôt que de le voir disparaître pour laisser entrer le suivant. */
App.snapshotPanel = function () {
  const zone = App.el('main');
  const panneau = App.el('.panel.active');
  if (!panneau) return;
  App.dropSnapshot();

  const copie = panneau.cloneNode(true);
  copie.className = 'panel-leaving';
  copie.removeAttribute('id');
  // Aucun identifiant en double : App.el() renverrait sinon un élément de la
  // copie au lieu du vrai.
  copie.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));

  // Un canevas cloné arrive VIDE : le clonage copie la balise, pas son dessin.
  // Sans ce report, les graphiques disparaîtraient pendant la transition.
  const source = panneau.querySelectorAll('canvas');
  copie.querySelectorAll('canvas').forEach((dst, i) => {
    const src = source[i];
    if (!src || !src.width || !src.height) return;
    dst.width = src.width;
    dst.height = src.height;
    try { dst.getContext('2d').drawImage(src, 0, 0); } catch (e) { /* rien à copier */ }
  });

  // Position exacte, mesurée : les marges de `main` changent selon la largeur
  // d'écran, les recopier en dur se désaligne.
  const r = panneau.getBoundingClientRect();
  const rz = zone.getBoundingClientRect();
  copie.style.top = `${r.top - rz.top + zone.scrollTop}px`;
  copie.style.left = `${r.left - rz.left}px`;
  copie.style.width = `${r.width}px`;

  // Le mois quitté sort d'un seul tenant : aucun décalage entre ses blocs.
  App.revealOrder(copie).forEach((el) => {
    el.classList.remove('reveal-item');
    el.classList.add('leaving-item');
    el.style.removeProperty('--i');
  });

  // La copie est hors flux : sans plancher, la page se replierait à la hauteur
  // du panneau d'arrivée — encore vide — puis se rouvrirait. La barre de
  // défilement sauterait deux fois pendant une transition censée être fluide.
  zone.style.minHeight = `${Math.ceil(r.height)}px`;

  // La copie est posée figée : sa sortie sera armée par `playReveal`, une fois
  // le nouveau contenu prêt, pour que les deux mouvements partent ensemble.
  zone.append(copie);
};

/* Intensité du fond animé, selon ce que la page a à montrer.

   Sur un panneau long, les masses ne se voient que dans les marges et le
   mouvement reste un décor. Sur l'accueil vide ou sur un patrimoine de trois
   lignes, elles occupent presque toute la surface : le contenu flotte dessus
   au lieu de s'y poser.

   Le seuil est la hauteur de la fenêtre — au-delà, il y a de quoi remplir
   l'écran. `--lava-opacity` existe déjà et pilote seule l'intensité : rien
   d'autre à toucher, et la transition CSS fait le reste. */
App.doserFond = function (panneau) {
  const court = panneau.scrollHeight < window.innerHeight * 0.9;
  document.documentElement.dataset.fond = court ? 'court' : 'long';
};

App.dropSnapshot = function () {
  clearTimeout(App.snapshotTimer);
  App.els('.panel-leaving').forEach((el) => el.remove());
  App.el('main').style.removeProperty('min-height');
};

App.cssMs = function (nom, defaut) {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(nom));
  return Number.isFinite(v) ? v : defaut;
};

/* Ordre d'entrée/sortie : les rangées sont dépliées pour que leurs cellules
   se succèdent au lieu d'arriver d'un bloc. */
App.revealOrder = function (panneau) {
  const ordre = [];
  for (const bloc of panneau.children) {
    if (bloc.matches(RANGEES) && bloc.children.length) ordre.push(...bloc.children);
    else ordre.push(bloc);
  }
  return ordre;
};

/* Richesse des animations : le mode est posé dans l'en-tête du document, à
   partir du seul réglage de l'utilisateur (voir la section Apparence des
   paramètres) et de `prefers-reduced-motion`.

   IL N'Y A PLUS DE DÉTECTION AUTOMATIQUE, et c'est délibéré. Deux mécanismes
   décidaient à la place de l'utilisateur :

   - une estimation d'après `navigator.hardwareConcurrency` et
     `navigator.deviceMemory`. Cette seconde API n'existe pas dans WebKit :
     elle valait `undefined`, le repli donnait 4, et le test était `<= 4`. Tout
     Mac basculait donc en mode économe, quel que soit son processeur ;
   - une mesure de fluidité sur les 32 premières images, qui rétrogradait puis
     MÉMORISAIT sa décision. Une machine momentanément occupée se retrouvait
     durablement en mode dégradé, sans que rien ne le signale ni ne permette
     d'en sortir.

   Le mode complet est désormais le défaut partout, et le mode économe un choix
   assumé. Une machine qui peine, c'est à son propriétaire de le constater. */
App.CLE_ANIM = 'wealfy.animations';

App.animationsEconomes = function () {
  try { return localStorage.getItem(App.CLE_ANIM) === 'economes'; } catch (e) { return false; }
};

App.setAnimations = function (economes) {
  try { localStorage.setItem(App.CLE_ANIM, economes ? 'economes' : 'completes'); } catch (e) { /* ignore */ }
  // `prefers-reduced-motion` reste prioritaire : une préférence système
  // explicite ne se laisse pas contredire par un réglage applicatif.
  const force = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.dataset.anim = (economes || force) ? 'econome' : 'complet';
};

/* Place le trait de navigation sous l'onglet actif.

   Mesuré plutôt que calculé : les quatre libellés n'ont pas la même longueur, et
   la barre se réorganise sur écran étroit. `offsetLeft` est relatif à `.tabs`,
   qui est le conteneur positionné — pas besoin de corriger le défilement. */
App.placeIndicator = function () {
  const barre = App.el('.tabs');
  const trait = App.el('.tab-indicator');
  const actif = App.el('.tab.active');
  if (!barre || !trait || !actif) return;

  // La pilule de verre couvre l'onglet entier. Elle reprenait le calage de
  // l'ancien trait, arrêté aux marges du mot : 28 px trop étroite, elle
  // laissait déborder le libellé de part et d'autre.
  barre.style.setProperty('--indicator-x', `${actif.offsetLeft}px`);
  barre.style.setProperty('--indicator-w', `${actif.offsetWidth}px`);

  // Première pose sans animation, sinon le trait arriverait en glissant depuis
  // le bord gauche au chargement de la page.
  if (!barre.classList.contains('indicator-pret')) {
    void barre.offsetWidth;
    barre.classList.add('indicator-pret');
  }
};

/* Numéro de la dernière transition demandée.

   `showTab` attend le chargement des données au milieu de son travail. Pendant
   cette attente, un second clic pouvait démarrer une transition par-dessus la
   première : deux animations d'entrée se lançaient, et le panneau abandonné
   gardait ses marqueurs. Chaque appel prend donc un numéro et, au retour de
   l'attente, abandonne s'il n'est plus le dernier. */
App.transition = 0;

App.showTab = async function (name, sens) {
  // Les onglets sont ordonnés de gauche à droite, comme les mois : aller vers
  // « Patrimoine » depuis « Dépenses », c'est avancer. Le sens se déduit donc
  // de leur position, sans avoir à le préciser à l'appel.
  if (sens === undefined) {
    const ordre = App.els('.tab[data-tab]').map((b) => b.dataset.tab);
    const depuis = ordre.indexOf(App.currentTab);
    const vers = ordre.indexOf(name);
    if (depuis >= 0 && vers >= 0 && vers !== depuis) sens = vers > depuis ? 'next' : 'prev';
  }

  // La copie de ce qu'on quitte est figée AVANT le basculement : après, le
  // panneau courant a déjà changé et il n'y aurait plus rien à faire sortir.
  if (sens) App.snapshotPanel(); else App.dropSnapshot();

  const numero = ++App.transition;

  App.currentTab = name;
  App.els('.tab[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  App.els('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
  // L'archive est multi-mois par nature : un sélecteur de mois n'a rien à y
  // commander. Il y restait pourtant, et en changer jouait l'animation de
  // carrousel sur un tableau identique. Les trois autres onglets s'y réfèrent
  // vraiment, Patrimoine compris depuis qu'il prend sa photo à cette date.
  App.el('.month-picker').hidden = name === 'history';
  // Le trait part tout de suite, avec le changement de libellé : il accompagne
  // le clic au lieu d'attendre la fin du chargement des données.
  App.placeIndicator();

  // Un panneau garde le contenu de la visite précédente jusqu'à ce que le
  // chargement le remplace. Sans ce masque, ce vieux contenu s'affichait
  // pendant l'aller-retour serveur : un bref reste de l'ancienne page, visible
  // partout où la copie sortante ne le recouvrait pas.
  App.el(`#tab-${name}`).classList.add('attente');

  try {
    if (App.BESOIN_REFS[name]) await App.loadRefs();
    await App.tabs[name].load();
  } catch (e) {
    App.toast(e.message, 'error');
  }
  // Une transition plus récente est passée devant pendant le chargement : elle
  // a déjà pris la main sur l'affichage, et jouer celle-ci par-dessus ferait
  // repartir une animation sur un panneau qui n'est plus le sien.
  if (numero !== App.transition) return;

  // Après le rendu du contenu : les cellules des rangées existent enfin.
  App.playReveal(sens);
};

/* Raccourcis clavier.

   Il n'y en avait aucun : sur une application de bureau ouverte tous les jours,
   changer de mois demandait la souris à chaque fois.

   Trois refus, dans cet ordre : une modale ouverte (le clavier lui appartient),
   un champ de saisie qui a le focus (taper « 2 » dans un montant ne doit pas
   changer d'onglet), une touche de modification enfoncée (Ctrl+1 appartient au
   navigateur). */
App.CHAMPS = 'input, select, textarea, [contenteditable]';

App.raccourcis = function (e) {
  // Au village, les flèches font marcher le personnage.
  if (App.lieux.courant !== 'banque') return;
  if (!App.el('#modal-backdrop').hidden) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && e.target.closest && e.target.closest(App.CHAMPS)) return;

  const onglets = App.els('.tab[data-tab]').map((b) => b.dataset.tab);
  const index = '1234'.indexOf(e.key);
  if (index >= 0 && onglets[index]) {
    e.preventDefault();
    if (onglets[index] !== App.currentTab) App.showTab(onglets[index]);
    return;
  }

  // Les flèches ne font rien là où le sélecteur de mois est masqué : on
  // rendrait au clavier ce qu'on vient de retirer à la souris.
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      && !App.el('.month-picker').hidden) {
    e.preventDefault();
    const sens = e.key === 'ArrowRight' ? 1 : -1;
    App.setMonth(App.shiftMonth(App.state.month, sens), sens > 0 ? 'next' : 'prev');
    return;
  }

  if (e.key === '/') {
    e.preventDefault();
    const chercher = () => {
      const champ = App.el('#ex-search');
      if (champ) champ.focus();
    };
    if (App.currentTab === 'expenses') chercher();
    else App.showTab('expenses').then(chercher);
  }
};

/* Recharge l'onglet courant. Les references suivent, dans `showTab`, et
   seulement pour les onglets qui les lisent. */
/* Redessine l'onglet courant SUR PLACE, après une écriture.

   Il repassait par `showTab` : le panneau devenait transparent le temps de
   l'aller-retour serveur, puis rejouait toute son animation d'entrée. Chaque
   enregistrement faisait donc clignoter la page entière. Les animations
   d'entrée restent réservées aux vrais changements d'onglet ou de mois. */
App.refresh = async function () {
  const name = App.currentTab;
  try {
    if (App.BESOIN_REFS[name]) await App.loadRefs();
    await App.tabs[name].load();
  } catch (e) {
    App.toast(e.message, 'error');
  }
};

/* Redessine les graphiques de l'onglet courant depuis les donnees deja
   chargees. Sert au changement de theme : les couleurs sont lues au rendu. */
App.redessinerGraphiques = function () {
  if (App.currentTab !== 'overview' || !App.tabs.overview.dernier) return;
  // `redraw` connait deja le cas d'une carte agrandie, qu'il ne doit pas
  // remettre a plat.
  for (const kind of ['networth', 'patrimoine', 'flux', 'categories']) {
    App.tabs.overview.redraw(kind);
  }
};

/* Recharge tout ce qui est visible après une écriture. */
App.refreshAll = async function () {
  await App.refresh();
};

/* Utilisé après une édition inline : ne recharge pas l'onglet courant
   (pour ne pas perdre le focus), juste les données de référence. */
App.refreshOthers = async function () {
  await App.loadRefs();
};

/* Le champ du mois est en lecture seule depuis qu'il n'est plus un
   `<input type="month">` : celui-ci s'affichait en mm/aaaa ou aaaa-mm selon
   le format regional du systeme. Il ne porte plus que le libelle. */
App.setMonthLabel = function (ym) {
  App.el('#month-input').value = App.fmt.month(ym);
};

/* `sens` vaut 'next', 'prev', ou rien quand le mois est choisi directement
   dans le sélecteur — aucun sens de déplacement à représenter dans ce cas. */
App.setMonth = async function (ym, sens) {
  App.state.month = ym;
  App.setMonthLabel(ym);
  localStorage.setItem('patrimoine.month', ym);

  // `sens || null` et non `sens` : passer `undefined` laisserait showTab
  // déduire un sens depuis les onglets, alors qu'on reste sur le même.
  await App.showTab(App.currentTab, sens || null);
};

/* Depuis un graphique ou un budget : les transactions d'une catégorie, sur le
   mois affiché. Le filtre est posé avant le rendu de l'onglet. */
App.voirCategorie = async function (categorie) {
  App.tabs.expenses.filtreAPoser = categorie;
  await App.showTab('expenses');
};

/* Depuis l'archive : on change de mois ET d'onglet. Le mois est posé sans
   rendu, pour n'avoir qu'une seule transition au lieu de deux enchaînées. */
App.goToMonth = async function (ym) {
  App.state.month = ym;
  App.setMonthLabel(ym);
  localStorage.setItem('patrimoine.month', ym);
  await App.showTab('expenses');
};

document.addEventListener('DOMContentLoaded', async () => {
  // La croix est explicite : elle ferme du premier coup. Le clic hors cadre et
  // Échap sont ambigus — c'est eux qui emportaient une saisie longue — et
  // passent donc par `demanderFermeture`.
  App.el('#modal-close').addEventListener('click', () => App.modal.close());
  App.el('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') App.modal.demanderFermeture();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !App.el('#modal-backdrop').hidden) App.modal.demanderFermeture();
  });
  document.addEventListener('keydown', App.modal.piegerFocus);
  document.addEventListener('keydown', App.raccourcis);

  // Un fichier lâché à côté de la zone de dépôt ferait quitter la page pour
  // l'afficher, et la saisie en cours partirait avec elle. Tout dépôt hors
  // des zones prévues est donc refusé ; celles-ci arrêtent l'événement
  // elles-mêmes, avant qu'il n'arrive ici.
  for (const nom of ['dragover', 'drop']) {
    window.addEventListener(nom, (e) => e.preventDefault());
  }

  App.els('[data-retour]').forEach((b) => b.addEventListener('click', () => App.lieux.aller('village')));

  App.els('.tab[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      // Cliquer l'onglet où l'on se trouve déjà rejouait toute l'apparition :
      // la page repartait de l'opacité zéro, comme si elle se rechargeait.
      // Un onglet actif n'a rien à annoncer, on ne bouge pas.
      if (btn.dataset.tab === App.currentTab) return;
      App.showTab(btn.dataset.tab);
    });
  });

  // La barre se réorganise sur écran étroit (les onglets passent à la ligne) :
  // sans nouvelle mesure, le trait resterait aux coordonnées de l'ancienne mise
  // en page. Sur redimensionnement on replace sans animer le glissement.
  App.placeIndicator();
  let recalage;
  window.addEventListener('resize', () => {
    clearTimeout(recalage);
    recalage = setTimeout(App.placeIndicator, 120);
  });

  const monthInput = App.el('#month-input');
  monthInput.addEventListener('click', () => App.calendrier({
    ancre: monthInput, iso: App.state.month, mode: 'mois',
    onPick: (ym) => App.setMonth(ym),
  }));
  App.el('#month-prev').addEventListener('click',
    () => App.setMonth(App.shiftMonth(App.state.month, -1), 'prev'));
  App.el('#month-next').addEventListener('click',
    () => App.setMonth(App.shiftMonth(App.state.month, 1), 'next'));

  App.el('#open-settings').addEventListener('click', () => App.settings.open());
  App.els('[data-zoom]').forEach((b) => b.addEventListener('click',
    () => App.tabs.overview.toggleChart(b.dataset.zoom)));
  App.el('#toggle-privacy').addEventListener('click',
    () => App.setPrivacy(!App.privacyOn()));

  App.el('#ex-add').addEventListener('click', () => App.tabs.expenses.openForm(null));
  App.el('#ex-import').addEventListener('click', () => App.tabs.expenses.openImport());
  App.el('#ex-last-import').addEventListener('click', () => App.tabs.expenses.openJournal());
  // Recherche debouncee : `renderTable` reconstruit toutes les lignes, et le
  // faire a chaque frappe rendait la saisie pateuse sur un mois charge.
  let rechercheDelai;
  App.el('#ex-search').addEventListener('input', () => {
    clearTimeout(rechercheDelai);
    rechercheDelai = setTimeout(() => App.tabs.expenses.renderTable(), 150);
  });
  App.el('#ex-filter-cat').addEventListener('change', () => App.tabs.expenses.renderTable());
  App.el('#ex-select-all').addEventListener('change',
    (e) => App.tabs.expenses.toutSelectionner(e.target.checked));

  App.el('#we-refresh-quotes').addEventListener('click',
    (e) => App.tabs.wealth.refreshQuotes(e.target));
  App.el('#we-add').addEventListener('click', () => App.tabs.wealth.openAddChooser());
  App.el('#we-versements').addEventListener('click', () => App.tabs.wealth.openVersementsDuMois());
  App.el('#ov-cat-png').addEventListener('click', () => App.tabs.overview.exporterCategoriesPNG());

  App.state.month = localStorage.getItem('patrimoine.month') || App.monthISO();
  App.setMonthLabel(App.state.month);
  // `false` : on repeint l'icône et la palette sans RIEN mémoriser. Écrire ici
  // était le défaut d'origine — la préférence système, lue une fois au premier
  // lancement, devenait un choix figé que plus rien ne remettait en question.
  App.setTheme(App.themeChoisi(), false);
  App.suivreThemeSysteme();
  // Masquage actif par defaut : seul un « 0 » explicitement memorise le leve.
  App.setPrivacy(localStorage.getItem('patrimoine.privacy') !== '0');

  try {
    await App.loadMeta();
    await App.loadRefs();
    // La banque ne se dessine qu'une fois sa porte ouverte (voir
    // `App.lieux.aller`) : un graphique rendu dans un écran masqué est vide.
    if (App.lieux.courant === 'banque') await App.showTab('overview');
    else await App.village.ouvrir();
    App.minuteur.battre();
    // Volontairement après le premier rendu, et sans await : l'interface
    // s'affiche immédiatement depuis le cache, les cours arrivent ensuite.
    App.autoRefreshQuotes();
  } catch (e) {
    App.toast(`Chargement impossible : ${e.message}`, 'error', 10000);
  }
});

/* Rafraîchissement automatique au lancement, si le cache a dépassé sa durée de
   vie. Ne bloque jamais l'affichage et reste silencieux en cas d'échec réseau :
   l'application doit rester utilisable hors ligne. */
App.autoRefreshQuotes = async function () {
  let status;
  try {
    status = await App.api.get('/api/market/status');
  } catch (e) {
    return;
  }
  if (!status.active || !status.auto_refresh || !status.cache_perime) return;
  try {
    const res = await App.api.post('/api/market/refresh');
    if (res.ok) {
      App.toast(`Cours mis à jour : ${res.ok} ligne(s)`, 'success');
      if (App.lieux.courant === 'banque') await App.refresh();
    }
  } catch (e) {
    App.toast(`Cours indisponibles : ${e.message}. Valeurs en cache affichées.`, 'error');
  }
};
