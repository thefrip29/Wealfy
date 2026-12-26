/* Onglet « Patrimoine » : actifs, mouvements, prêts, immobilier, PEA. */
App.tabs.wealth = {
  MARKET: ['PEA', 'CTO', 'Crypto', 'AssuranceVie', 'PER'],
  PROPERTY: ['Immobilier', 'SCPI', 'Vehicule'],
  RATE: ['Livret', 'LDDS', 'LEP', 'LivretJeune', 'PEL', 'CEL', 'DepotTerme'],
  openGroups: new Set(),

  /* Ne lit plus le serveur : `App.loadRefs` vient de le faire, a la date
     d'arret du mois affiche. Les deux memes appels partaient ici une seconde
     fois apres chaque ecriture. */
  async load() {
    const snap = App.state.portfolio;
    const market = App.state.market;
    App.tabs.wealth.renderDevise();
    App.tabs.wealth.renderKpis(snap);
    App.tabs.wealth.renderAssets(snap);
    App.tabs.wealth.renderLiabilities(snap.liabilities);
    App.tabs.wealth.renderMarketState(market);
  },

  /* ---------- relire le patrimoine dans une autre devise ----------

     Les donnees restent en euros : la base, l'API, les calculs, et tout ce que
     montrent les trois autres onglets. Seule la LECTURE de celui-ci change, et
     la conversion se fait au dernier moment, a l'affichage. Un taux qui bouge
     ne reecrit donc jamais l'histoire.

     Tout bascule ensemble, livrets et immobilier compris. Ne convertir que les
     actions et les cryptos aurait donne un « patrimoine net » melangeant euros
     et dollars, c'est-a-dire un total qui ne veut rien dire. */
  renderDevise() {
    const host = App.el('#we-devise');
    const dispos = App.state.devises || [];
    // Sans taux releve, l'euro est seul : un interrupteur a un seul cran ne
    // sert a rien, et le montrer promettrait une bascule impossible.
    host.hidden = !dispos.length;
    if (host.hidden) return;

    App.clear(host);
    const codes = [{ code: 'EUR', taux: 1, date: null }, ...dispos];
    codes.forEach((d) => {
      const actif = App.devise.code === d.code;
      const bouton = App.h('button', {
        class: `segmente-cran${actif ? ' actif' : ''}`,
        'aria-pressed': actif ? 'true' : 'false',
        title: d.date
          ? `1 € = ${App.fmt.num(d.taux, 4)} ${d.code}, au ${App.fmt.date(d.date)}`
          : null,
      }, d.code);
      bouton.addEventListener('click', () => {
        if (App.devise.code === d.code) return;
        App.choisirDevise(d.code);
        App.tabs.wealth.load();
      });
      host.append(bouton);
    });
  },

  /* Pastille de fraîcheur des cours, à côté du bouton de rafraîchissement. */
  renderMarketState(market) {
    const host = App.el('#we-market-state');
    App.clear(host);
    App.el('#we-refresh-quotes').disabled = !market.active;
    if (!market.active) {
      host.append(App.h('a', {
        href: '#', class: 'pill',
        onclick: (e) => { e.preventDefault(); App.settings.open('cours'); },
      }, 'cours désactivés'));
      return;
    }
    if (!market.dernier_refresh) {
      host.append(App.h('span', { class: 'pill warn' }, 'jamais rafraîchi'));
      return;
    }
    host.append(App.h('span', {
      class: market.cache_perime ? 'pill warn' : 'pill live',
      title: `Dernier rafraîchissement : ${App.fmt.dateTime(market.dernier_refresh)}`,
    }, market.cache_perime ? 'cours périmés' : 'cours à jour'));
    if (market.tickers_non_mappes.length) {
      host.append(' ', App.h('a', {
        href: '#', class: 'pill warn',
        onclick: (e) => { e.preventDefault(); App.settings.open('cours'); },
      }, `${market.tickers_non_mappes.length} ligne(s) sans symbole`));
    }
  },

  async refreshQuotes(btn) {
    btn.classList.add('busy');
    try {
      const res = await App.api.post('/api/market/refresh');
      App.toast(`${res.ok} cours récupéré(s), ${res.ko} en échec`,
        res.ko ? 'error' : 'success');
      await App.refreshAll();
    } catch (e) {
      App.toast(e.message, 'error');
    }
    btn.classList.remove('busy');
  },

  /* Patrimoine net, et sa décomposition. Deux cases ne s'affichent que
     lorsqu'elles ont quelque chose à dire.

     « Capital restant dû » à zéro juste au-dessus d'un tableau qui annonce
     « Aucun prêt enregistré » n'apprenait rien. Et un gain de marché n'existe
     pas sur un patrimoine qui n'est fait que de livrets : ceux-ci rapportent
     des intérêts, affichés ligne par ligne.

     La dernière case a porté le poids de la crypto en sous-titre — sujet sans
     rapport, et divisé par `patrimoine_net` alors que la condition d'affichage
     testait `total_actif`, si bien qu'un net nul donnait l'infini. */
  renderKpis(snap) {
    const host = App.el('#we-kpis');
    App.clear(host);
    const kpi = App.tabs.overview.kpi;
    const gain = snap.gain_annuel || { montant: 0, annee: new Date().getFullYear() };
    const cotables = snap.assets.some((a) => a.valeur_source !== 'taux');
    // `.filter(Boolean)` : `Element.append()` transforme un null en texte
    // « null », contrairement à `App.h` qui filtre ses enfants.
    host.append(...[
      kpi('Patrimoine net', App.fmt.montant(snap.patrimoine_net)),
      kpi('Total actifs', App.fmt.montant(snap.total_actif), `${snap.assets.length} actif(s)`),
      snap.liabilities.length
        ? kpi('Capital restant dû', App.fmt.montant(snap.total_passif),
          `${snap.liabilities.length} prêt(s)`)
        : null,
      // C'était la plus-value CUMULÉE depuis l'acquisition de chaque produit :
      // un chiffre sans période, qui ne bouge presque plus une fois le
      // patrimoine constitué. C'est maintenant le gain de l'année en cours,
      // versements exclus — voir `services.gain_annuel`.
      cotables
        ? kpi(`Gain ${gain.annee}`, App.fmt.montantSigne(gain.montant),
          `depuis le 1er janvier ${gain.annee}`,
          gain.montant >= 0 ? 'good' : 'bad')
        : null,
    ].filter(Boolean));
  },

  renderAssets(snap) {
    const host = App.el('#we-assets');
    App.clear(host);
    if (!snap.assets.length) {
      host.append(App.h('div', { class: 'empty-cta' },
        App.h('p', {}, 'Votre patrimoine est vide pour le moment.'),
        App.h('button', {
          class: 'btn primary big',
          onclick: () => App.tabs.wealth.openAddChooser(),
        }, '+ Ajouter un premier produit')));
      return;
    }
    const groups = {};
    for (const a of snap.assets) (groups[a.famille] = groups[a.famille] || []).push(a);

    for (const [famille, assets] of Object.entries(groups).sort()) {
      const total = assets.reduce((s, a) => s + a.valeur, 0);
      const isOpen = App.tabs.wealth.openGroups.has(famille)
        || App.tabs.wealth.openGroups.size === 0;
      const group = App.h('div', { class: `group${isOpen ? ' open' : ''}` });
      const head = App.h('div', { class: 'group-head' },
        App.h('div', { class: 'g-left' },
          App.h('span', { class: 'caret' }, '›'),
          App.h('strong', {}, famille),
          App.h('span', { class: 'pill' }, `${assets.length}`)),
        App.h('div', { class: 'num' },
          App.h('strong', {}, App.fmt.montant(total)),
          ' ',
          App.h('span', { class: 'sub' },
            snap.total_actif ? `${App.fmt.num(100 * total / snap.total_actif, 1)} %` : '')));
      head.addEventListener('click', () => {
        group.classList.toggle('open');
        if (group.classList.contains('open')) App.tabs.wealth.openGroups.add(famille);
        else App.tabs.wealth.openGroups.delete(famille);
      });
      group.append(head);

      // `.group-inner` porte l'overflow : c'est ce qui rend le repli fluide
      // (grid-template-rows 0fr -> 1fr).
      const inner = App.h('div', { class: 'group-inner' });
      const bodyNode = App.h('div', { class: 'group-body' }, inner);
      for (const a of assets) {
        const pvClass = a.plus_value > 0 ? 'pos' : (a.plus_value < 0 ? 'neg' : 'muted');
        inner.append(App.h('div', { class: 'asset-row' },
          App.h('div', {},
            App.h('div', { class: 'a-name' }, a.label, a.archived ? ' ' : '',
              a.archived ? App.h('span', { class: 'pill' }, 'archivé') : null),
            App.h('div', { class: 'a-meta' },
              `${a.type} · acquis le ${App.fmt.date(a.date_acquisition)}`)),
          App.h('div', { class: 'right' },
            App.h('div', { class: 'num' }, App.fmt.montant(a.valeur)),
            App.tabs.wealth.sourceBadge(a)),
          App.tabs.wealth.gainCell(a, pvClass),
          App.h('div', { class: 'right' },
            App.h('button', {
              class: 'btn small',
              onclick: () => App.tabs.wealth.openAssetDetail(a.id),
            }, 'Détail')),
          // La part se lisait uniquement en chiffres, à comparer de tête.
          //
          // Seul dans sa famille, un produit en fait 100 % : le filet serait
          // plein et ne dirait rien. Il faut au moins deux lignes pour qu'une
          // proportion se compare.
          assets.length > 1 && total > 0
            ? App.h('div', { class: 'part-bar' },
              App.h('span', { style: `width:${Math.min(100, 100 * a.valeur / total)}%` }))
            : null));
      }
      group.append(bodyNode);
      host.append(group);
    }
    App.tabs.wealth.renderArchives(host, snap);
  },

  /* Les produits clôturés, à la demande.

     Ils ne comptent pas dans le patrimoine — l'appel principal les exclut — et
     le dire ici évite de faire chercher une erreur de total. Ils ne sont
     chargés que si on les demande : un second appel, jamais au premier rendu.

     `nb_archives` vient de `services.portfolio()`, qui le déduit de son cache
     sans lecture supplémentaire. */
  archivesOuvertes: false,

  async renderArchives(host, snap) {
    if (!snap.nb_archives) return;
    const n = snap.nb_archives;
    const bloc = App.h('div', { class: 'archives' });
    host.append(bloc);

    const lien = App.h('button', {
      class: 'btn small',
      onclick: async () => {
        App.tabs.wealth.archivesOuvertes = !App.tabs.wealth.archivesOuvertes;
        await App.tabs.wealth.peindreArchives(bloc, lien, n);
      },
    });
    bloc.append(App.h('div', { class: 'archives-tete' },
      App.h('span', { class: 'sub' },
        `${n} produit(s) clôturé(s), hors du patrimoine`),
      lien));
    await App.tabs.wealth.peindreArchives(bloc, lien, n);
  },

  async peindreArchives(bloc, lien, n) {
    App.els('.archives-liste', bloc).forEach((el) => el.remove());
    lien.textContent = App.tabs.wealth.archivesOuvertes ? 'Masquer' : 'Afficher';
    if (!App.tabs.wealth.archivesOuvertes) return;

    let tous;
    try {
      tous = await App.api.get(
        `/api/assets?archived=1&date=${App.monthAsOf(App.state.month)}`);
    } catch (e) { return App.toast(e.message, 'error'); }

    const liste = App.h('div', { class: 'archives-liste' });
    for (const a of tous.assets.filter((x) => x.archived)) {
      liste.append(App.h('div', { class: 'asset-row' },
        App.h('div', {},
          App.h('div', { class: 'a-name' }, a.label),
          App.h('div', { class: 'a-meta' },
            `${a.type} · clôturé, ne compte pas dans le total`)),
        App.h('div', { class: 'right num' }, App.fmt.montant(a.valeur)),
        App.h('div', {}),
        App.h('div', { class: 'right' },
          App.h('button', {
            class: 'btn small',
            onclick: () => App.tabs.wealth.openAssetDetail(a.id),
          }, 'Détail'))));
    }
    bloc.append(liste);
  },

  /* Colonne de droite : plus-value pour un actif coté, intérêts pour un
     produit à taux.

     Un livret n'a pas de plus-value. Ce qui s'y affichait — la valeur moins le
     capital investi, en euros et en pourcentage — n'était que les intérêts
     courus présentés comme un rendement partiel non annualisé : un « +0,1 % »
     que rien ne permettait d'interpréter. Le taux annuel, lui, dit quelque
     chose. */
  gainCell(a, pvClass) {
    if (a.valeur_source === 'taux') {
      const prevus = a.interets_prevus || 0;
      return App.h('div', { class: `right num ${prevus > 0 ? 'pos' : 'muted'}` },
        prevus ? App.fmt.montantSigne(prevus) : '—',
        App.h('div', { class: 'a-meta' },
          prevus ? `prévus au ${App.fmt.jourMois(a.date_credit)}` : 'aucun intérêt'),
        a.taux_annuel
          ? App.h('div', { class: 'a-meta' }, `${App.fmt.num(a.taux_annuel, 2)} %/an`) : null);
    }
    return App.h('div', { class: `right num ${pvClass}` },
      App.fmt.montantSigne(a.plus_value),
      a.plus_value_pct !== null
        ? App.h('div', { class: 'a-meta' }, App.fmt.ratio(a.plus_value_pct)) : null);
  },

  /* D'où vient la valeur affichée : cours de marché, taux, indice, ou saisie. */
  sourceBadge(asset) {
    const map = {
      marche: ['live', 'cours de marché'],
      // « intérêts calculés » laissait croire que les intérêts de l'année
      // étaient dans le chiffre. C'est le capital, celui du relevé bancaire.
      taux: ['ok', 'capital'],
      indice: ['accent', 'estimation indicielle'],
    };
    const badge = map[asset.valeur_source];
    if (!badge) return null;
    const title = asset.valeur_source === 'taux'
      ? 'Capital, intérêts des années passées inclus. Ceux de l’année en cours '
        + 'seront crédités à l’échéance.'
      : (asset.valeur_saisie !== undefined && asset.valeur_saisie !== null
        ? `Valeur saisie : ${App.fmt.montant(asset.valeur_saisie)}` : '');
    return App.h('div', { class: 'a-meta' },
      App.h('span', { class: `pill ${badge[0]}`, title }, badge[1]));
  },

  renderLiabilities(liabs) {
    const tbody = App.el('#we-liabilities tbody');
    App.clear(tbody);
    if (!liabs.length) {
      tbody.append(App.h('tr', {}, App.h('td', { colspan: 7, class: 'empty' }, 'Aucun prêt enregistré.')));
      return;
    }
    const assets = (App.state.portfolio && App.state.portfolio.assets) || [];
    for (const l of liabs) {
      const asset = assets.find((a) => a.id === l.asset_id);
      tbody.append(App.h('tr', {},
        App.h('td', {},
          App.h('div', {}, l.label || l.type),
          App.h('div', { class: 'a-meta' },
            `${App.fmt.montant(l.montant_emprunte, true)} à ${App.fmt.num(l.taux_annuel, 2)} % sur ${l.duree_mois} mois`)),
        App.h('td', {}, asset ? App.h('span', { class: 'pill accent' }, asset.label) : App.h('span', { class: 'muted' }, '—')),
        App.h('td', { class: 'right num' }, App.fmt.montant(l.mensualite_avec_assurance)),
        App.h('td', { class: 'right num' }, App.fmt.montant(l.capital_restant)),
        App.h('td', { class: 'right num' }, `${l.echeances_payees} / ${l.echeances_totales}`),
        App.h('td', { class: 'right nowrap' }, App.fmt.date(l.date_fin)),
        App.h('td', { class: 'right' },
          App.h('button', { class: 'btn small', onclick: () => App.tabs.wealth.openLiabilityDetail(l.id) }, 'Détail'))));
    }
  },

  /* ==================================================================
     Positions : lignes d'un PEA/CTO, cryptos détenues.
     Choisir l'instrument crée aussi sa correspondance de cotation —
     plus besoin de passer par les paramètres.
     ================================================================== */

  async panelPositions(asset, data) {
    const host = App.h('div', {});
    await App.tabs.wealth.renderPositions(host, asset, data);
    return host;
  },

  async renderPositions(host, asset, data) {
    const crypto = App.tabs.wealth.MARKET.includes(asset.type) && asset.type === 'Crypto';
    const kind = asset.type === 'Crypto' ? 'crypto' : 'titre';
    const mot = kind === 'crypto' ? 'crypto' : 'ligne';
    let positions;
    try {
      positions = await App.api.get(`/api/assets/${asset.id}/positions`);
    } catch (e) { return App.toast(e.message, 'error'); }
    // `data` vient de la fiche (PRU, TRI, valeur retenue). Absent lors d'un
    // simple rafraîchissement après ajout : on le relit alors.
    if (!data) {
      try { data = await App.api.get(`/api/assets/${asset.id}`); }
      catch (e) { data = null; }
    }
    const marche = (data && data.marche) || {};

    App.clear(host);

    const tbody = App.h('tbody', {});
    if (!positions.lignes.length) {
      tbody.append(App.h('tr', {}, App.h('td', { colspan: 7 },
        App.h('div', { class: 'empty-cta' },
          App.h('p', {}, kind === 'crypto'
            ? 'Aucune crypto dans ce portefeuille.'
            : 'Aucune ligne dans ce compte.'),
          App.h('button', {
            class: 'btn primary',
            onclick: () => App.tabs.wealth.openInstrumentSearch(asset, host),
          }, kind === 'crypto' ? '+ Choisir mes cryptos' : '+ Choisir mes supports')))));
    }
    for (const ligne of positions.lignes) {
      const gain = ligne.plus_value;
      tbody.append(App.h('tr', {},
        App.h('td', {},
          App.h('div', {}, ligne.libelle || ligne.ticker),
          App.h('div', { class: 'a-meta' },
            App.h('code', {}, ligne.ticker),
            ligne.symbole && ligne.symbole !== ligne.ticker ? ` · ${ligne.symbole}` : '')),
        // Un fonds euro se tient en euros, pas en parts : afficher « 0 » ferait
        // croire à une ligne vide.
        App.h('td', { class: 'right num' },
          ligne.kind === 'non_cote' ? '—' : App.fmt.num(ligne.quantite, 6)),
        App.h('td', { class: 'right num' },
          ligne.pru == null ? '—' : App.fmt.montant(ligne.pru)),
        App.h('td', { class: 'right num' },
          // Un support hors cote n'est pas un cours manquant : c'est une ligne
          // qui n'a jamais eu vocation à être cotée. La pastille d'alerte
          // laissait croire à une configuration ratée.
          ligne.kind === 'non_cote'
            ? App.h('span', { class: 'pill' }, 'hors cote')
            : (ligne.cours == null
              ? App.h('span', { class: 'pill warn' }, 'non coté')
              : App.fmt.montant(ligne.cours)),
          ligne.kind === 'non_cote'
            ? App.h('div', { class: 'a-meta' }, ligne.taux_annuel
              ? `${App.fmt.num(ligne.taux_annuel, 2)} %/an` : 'valeur saisie')
            : (ligne.cours_date
              ? App.h('div', { class: 'a-meta' }, App.fmt.date(ligne.cours_date)) : null)),
        App.h('td', { class: 'right num' },
          ligne.valeur == null ? '—' : App.fmt.montant(ligne.valeur)),
        App.h('td', {
          class: `right num ${gain > 0 ? 'pos' : (gain < 0 ? 'neg' : '')}`,
        }, gain == null ? '—' : App.fmt.montantSigne(gain),
          ligne.ecart_pru_pct == null ? null
            : App.h('div', { class: 'a-meta' }, App.fmt.pct(ligne.ecart_pru_pct, 2))),
        // Une quantite ne pouvait qu'augmenter : il n'y avait que « + Achat ».
        // Le serveur acceptait pourtant deja un `type` (`add_position`), et
        // `finance.quantity_held` soustrait deja tout ce qui n'est pas un
        // versement. Seul le formulaire n'envoyait jamais autre chose.
        // Trois boutons par ligne faisaient un mur d'actions identiques d'une
        // ligne à l'autre. Un seul menu, qui ne s'ouvre qu'à la demande.
        App.h('td', { class: 'right' }, App.menuLigne([
          [`+ ${kind === 'crypto' ? 'Achat' : 'Versement'}`,
            () => App.tabs.wealth.openPositionForm(asset, host, {
              ticker: ligne.ticker, symbol: ligne.symbole, label: ligne.libelle,
            })],
          // Un support hors cote se tient en euros, pas en parts : « vendre
          // une quantite » n'y veut rien dire.
          ligne.kind === 'non_cote' ? null
            : ['\u2212 Vente ou frais', () => App.tabs.wealth.openSortieForm(asset, host, ligne)],
          // Un echange n'est ni un achat ni une vente : aucun euro n'entre ni
          // ne sort, deux lignes changent de taille.
          ligne.kind === 'non_cote' ? null
            : ['\u21c4 \u00c9changer', () => App.tabs.wealth.openSwapForm(asset, host, ligne)],
        ]))));
    }

    // Chiffres de synthèse en tête : ils occupaient auparavant deux onglets
    // séparés (« Résumé » et « PRU & TRI ») pour les mêmes lignes.
    const rows = [
      ['Capital investi', App.fmt.montant(positions.investi_total)],
      ['Valeur de marché', positions.valeur_totale == null
        ? '— (aucun cours en cache)' : App.fmt.montant(positions.valeur_totale)],
    ];
    if (positions.valeur_totale != null) {
      rows.push(['Plus-value latente',
        App.fmt.montantSigne(Math.round(
          (positions.valeur_totale - positions.investi_total) * 100) / 100)]);
    }
    // Pas de PRU au niveau du compte : il mélangerait le prix de parts qui
    // n'ont rien de commun. Chaque ligne porte le sien.
    if (marche.tri_moins_d_un_an) {
      rows.push(['TRI annualisé', '— (moins d’un an de détention)']);
    } else if (marche.tri_pct != null) {
      rows.push(['TRI annualisé', App.fmt.pct(marche.tri_pct, 2)]);
    }
    const resume = App.metricList(rows);

    const benchHost = App.h('div', {});
    const loadBenchmark = async (btn) => {
      btn.classList.add('busy');
      try {
        const res = await App.api.get(`/api/assets/${asset.id}/benchmark`);
        App.tabs.wealth.renderBenchmark(benchHost, res);
      } catch (e) { App.toast(e.message, 'error'); }
      btn.classList.remove('busy');
    };

    // Element.append() transforme null en texte « null » — contrairement à
    // App.h qui filtre ses enfants. On nettoie donc explicitement.
    host.append(...[
      resume,
      !positions.complet && positions.lignes.length
        ? App.h('p', { class: 'callout', style: 'margin-top:12px' },
          'Au moins une ligne n’a pas de cours en cache : la valeur de l’actif '
          + 'reste celle que vous avez saisie, plutôt qu’un total partiel présenté '
          + 'comme complet. Rafraîchissez les cours, ou vérifiez le symbole.')
        : null,
      App.h('div', { class: 'table-wrap', style: 'margin-top:14px' },
        App.h('table', { class: 'table' },
          App.h('thead', {}, App.h('tr', {},
            App.h('th', {}, kind === 'crypto' ? 'Crypto' : 'Support'),
            App.h('th', { class: 'right' }, 'Quantité'),
            App.h('th', { class: 'right' }, 'PRU'),
            App.h('th', { class: 'right' }, 'Cours'),
            App.h('th', { class: 'right' }, 'Valeur'),
            App.h('th', { class: 'right' }, 'Gain'),
            App.h('th', {}))),
          tbody)),
      // Un seul bouton plein. Il y en avait quatre côte à côte pour un même
      // but — ajouter une ligne — et rien ne disait lequel prendre. Les trois
      // autres sont des cas particuliers : ils se replient, comme tout le
      // secondaire ailleurs dans l'application.
      // Liste vide : l'appel à l'action est déjà dans le tableau, à la place
      // des lignes absentes. Le répéter juste en dessous ferait deux boutons
      // identiques à trois centimètres l'un de l'autre.
      positions.lignes.length ? App.h('div', { class: 'actions', style: 'margin-top:14px' },
        App.h('button', {
          class: 'btn primary',
          onclick: () => App.tabs.wealth.openInstrumentSearch(asset, host),
        }, kind === 'crypto' ? '+ Ajouter une crypto' : '+ Ajouter un support')) : null,
      App.note('Autres façons d’ajouter une ligne',
        App.h('div', { class: 'actions', style: 'margin-top:8px' },
          // Aucune place ne cote un fonds euro : c'est l'actif général de
          // l'assureur. Il ne peut donc pas venir d'une recherche — et ne
          // touche jamais au réseau.
          kind === 'crypto' ? null : App.h('button', {
            class: 'btn',
            onclick: () => App.tabs.wealth.openNonCoteForm(asset, host),
          }, 'Support non coté (fonds euro…)'),
          App.h('button', {
            class: 'btn',
            onclick: () => App.tabs.wealth.openMovementImport(asset),
          }, 'Importer un relevé de titres'),
          App.h('button', {
            class: 'btn',
            onclick: () => App.tabs.wealth.openPositionForm(asset, host, null),
          }, 'Saisir un symbole à la main'))),
      // Comparaison à l'indice : repliée, elle ne se charge qu'à la demande
      // (les séries historiques coûtent plus de quota que les cours du jour).
      kind === 'crypto' || !positions.lignes.length ? null
        : App.h('details', { class: 'note', style: 'margin-top:18px' },
          App.h('summary', {}, 'Comparer à un indice de référence'),
          App.h('p', {},
            'Nécessite un indice par ligne, défini dans les détails de '
            + 'l’instrument. Les séries historiques ne sont jamais chargées '
            + 'automatiquement.'),
          App.h('div', { class: 'actions', style: 'margin:10px 0' },
            App.h('button', {
              class: 'btn', onclick: (e) => loadBenchmark(e.target),
            }, 'Charger la comparaison')),
          benchHost),
    ].filter(Boolean));
  },

  /* --- recherche d'instrument chez le fournisseur --- */
  openInstrumentSearch(asset, host) {
    const kind = asset.type === 'Crypto' ? 'crypto' : 'titre';
    const input = App.input('q', {
      placeholder: kind === 'crypto'
        ? 'bitcoin, ethereum, solana…'
        : 'MSCI World, CW8, IE00B4L5Y983…',
    });
    const results = App.h('div', { class: 'search-results' });
    let timer = null;

    const run = async () => {
      const q = input.value.trim();
      if (q.length < 2) { App.clear(results); return; }
      App.clear(results);
      results.append(App.h('p', { class: 'hint' }, 'Recherche…'));
      try {
        const res = await App.api.get(
          `/api/market/search?type=${kind}&q=${encodeURIComponent(q)}`);
        App.clear(results);
        if (!res.resultats.length) {
          results.append(App.h('p', { class: 'hint' },
            'Aucun résultat. Essayez le nom complet, le ticker, ou l’ISIN.'));
          return;
        }
        for (const item of res.resultats) {
          // `type` et `isin` étaient déjà renvoyés par le serveur sans jamais
          // être affichés. Ce sont pourtant eux qui permettent de distinguer
          // une action d'un certificat portant le même nom.
          const meta = [item.code, item.type, item.exchange, item.pays,
            item.currency, item.isin, item.rang ? `#${item.rang}` : null];
          const autres = (item.autres_places || []).length;
          results.append(App.h('button', {
            class: 'search-item',
            onclick: () => {
              App.tabs.wealth.openPositionForm(asset, host, item);
            },
          },
          App.h('div', {},
            App.h('div', {}, item.label || item.ticker),
            App.h('div', { class: 'a-meta' }, meta.filter(Boolean).join(' · ')),
            autres ? App.h('div', { class: 'a-meta' },
              `cotée sur ${autres} autre${autres > 1 ? 's' : ''} place${autres > 1 ? 's' : ''}`) : null),
          App.h('span', { class: 'pill accent' }, 'Choisir')));
        }
      } catch (e) {
        App.clear(results);
        results.append(App.h('p', { class: 'callout' }, e.message));
      }
    };
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(run, 350);
    });

    App.modal.open({
      title: kind === 'crypto' ? 'Choisir une crypto' : 'Choisir un support',
      body: App.h('div', {},
        App.h('p', { class: 'hint' }, kind === 'crypto'
          ? 'Recherche dans le catalogue CoinGecko — gratuit, sans clé.'
          : 'Recherche chez Twelve Data. Le symbole retenu est celui qui servira '
            + 'ensuite à coter la ligne : rien n’est recopié de mémoire.'),
        App.h('div', { class: 'field', style: 'margin-top:12px' },
          App.h('label', {}, 'Rechercher'), input),
        results),
      footer: [App.h('button', {
        class: 'btn', onclick: () => App.modal.close(),
      }, 'Fermer')],
    });
    setTimeout(() => input.focus(), 50);
  },

  /* --- sortie d'une ligne : vente ou frais ---

     Deux gestes qui font la meme chose — des jetons partent — et ne different
     que par ce qu'on recoit en echange. Les separer en deux boutons aurait
     ajoute une quatrieme action par ligne ; ils partagent donc un formulaire.

     Un frais ne demande QUE la quantite : sur une plateforme crypto la
     commission est prise en jetons, et ce qu'elle valait en euros, c'est ce que
     ces jetons avaient coute. L'application le sait deja. */
  openSortieForm(asset, host, ligne) {
    const detenu = ligne.quantite || 0;
    const nature = App.select('nature', [
      ['vente', 'Vente'],
      ['frais', 'Frais prélevés'],
    ], 'vente');

    const prix = App.field('Prix unitaire (€)', App.input('prix_unitaire', {
      type: 'number', step: '0.0001',
    }), { hint: 'Ce que vous en avez tiré' });
    const courtage = App.field('Frais de la vente (€)', App.input('frais', {
      type: 'number', step: '0.01', placeholder: '0',
    }));

    const form = App.h('form', { class: 'form-grid', onsubmit: (e) => e.preventDefault() },
      App.field('Nature', nature),
      App.field('Quantité', App.input('quantite', {
        type: 'number', step: '0.00000001', required: true,
      }), { hint: `Sur ${App.fmt.num(detenu, 8)} détenus` }),
      prix, courtage,
      App.field('Date', App.dateField('date', { value: App.todayISO() })));

    const majuster = () => {
      const frais = nature.value === 'frais';
      prix.hidden = frais;
      courtage.hidden = frais;
    };
    nature.addEventListener('change', majuster);
    majuster();

    const save = async () => {
      const v = App.formValues(form);
      if (!v.quantite) return App.invalide(form, 'quantite', 'Indiquez une quantité.');
      // Sortir plus qu'on ne detient produit une quantite negative, qui
      // traverse ensuite toute la valorisation sans que rien ne l'arrete.
      if (parseFloat(v.quantite) > detenu + 1e-9) {
        return App.invalide(form, 'quantite',
          `Vous n\u2019en détenez que ${App.fmt.num(detenu, 8)}.`);
      }
      const frais = v.nature === 'frais';
      try {
        if (frais) {
          await App.api.post(`/api/assets/${asset.id}/frais-en-nature`, {
            ticker: ligne.ticker, quantite: v.quantite, date: v.date,
          });
        } else {
          await App.api.post(`/api/assets/${asset.id}/positions`, {
            ticker: ligne.ticker, symbol: ligne.symbole || ligne.ticker,
            type: 'retrait', quantite: v.quantite,
            prix_unitaire: v.prix_unitaire, frais: v.frais, date: v.date,
          });
        }
        App.modal.close();
        App.toast(frais ? 'Frais enregistrés' : 'Vente enregistrée', 'success');
        await App.tabs.wealth.renderPositions(host, asset);
        await App.refreshOthers();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: `Sortie — ${ligne.libelle || ligne.ticker}`,
      body: App.h('div', {}, form,
        App.note('Frais prélevés',
          App.h('p', {},
            'Sur une plateforme crypto, la commission est prise EN JETONS. '
            + 'Indiquez combien sont partis : ce qu’ils valaient en euros, '
            + 'c’est ce qu’ils vous avaient coûté, et l’application le sait.'),
          App.h('p', {},
            'Après un échange, rien à saisir ici : la quantité que vous avez '
            + 'réellement reçue contient déjà la commission.'))),
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Enregistrer'),
      ],
    });
  },

  /* --- échange entre deux lignes du même produit ---

     Un swap n'est ni un achat ni une vente. Aucun euro n'entre ni ne sort du
     produit : deux lignes changent de taille. Il fallait donc le simuler par
     une vente puis un achat, et le frais de la plateforme n'appartenait
     proprement ni à l'une ni à l'autre.

     Le serveur écrit deux mouvements de MÊME montant, en sens inverse : le
     capital investi ne bouge pas — c'est le même argent — seul le frais
     l'augmente. */
  openSwapForm(asset, host, ligne) {
    const kind = asset.type === 'Crypto' ? 'crypto' : 'titre';
    const form = App.h('form', { class: 'form-grid', onsubmit: (e) => e.preventDefault() },
      App.field('Quantité cédée', App.input('quantite_sortie', {
        type: 'number', step: '0.00000001', required: true,
      }), { hint: `Sur ${App.fmt.num(ligne.quantite, 8)} détenus` }),
      App.field('Reçu en échange', App.input('vers', {
        placeholder: kind === 'crypto' ? 'solana' : 'CW8', required: true,
      })),
      App.field('Quantité reçue', App.input('quantite_recue', {
        type: 'number', step: '0.00000001', required: true,
      }), { hint: 'Ce que vous avez réellement reçu' }),
      App.field('Date', App.dateField('date', { value: App.todayISO() })));

    const save = async () => {
      const v = App.formValues(form);
      if (!v.quantite_sortie) {
        return App.invalide(form, 'quantite_sortie', 'Indiquez la quantité cédée.');
      }
      if (parseFloat(v.quantite_sortie) > ligne.quantite + 1e-9) {
        return App.invalide(form, 'quantite_sortie',
          `Vous n\u2019en détenez que ${App.fmt.num(ligne.quantite, 8)}.`);
      }
      if (!(v.vers || '').trim()) {
        return App.invalide(form, 'vers', 'Indiquez ce que vous recevez.');
      }
      if (!v.quantite_recue) {
        return App.invalide(form, 'quantite_recue', 'Indiquez la quantité reçue.');
      }
      try {
        await App.api.post(`/api/assets/${asset.id}/swap`, { ...v, de: ligne.ticker });
        App.modal.close();
        App.toast('Échange enregistré', 'success');
        await App.tabs.wealth.renderPositions(host, asset);
        await App.refreshOthers();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: `Échanger — ${ligne.libelle || ligne.ticker}`,
      body: App.h('div', {}, form,
        App.note('Pourquoi si peu de questions',
          App.h('p', {},
            'La valeur de l’échange n’est pas demandée : votre prix de revient '
            + 'est simplement TRANSFÉRÉ d’une ligne à l’autre. Un échange entre '
            + 'cryptos ne réalise rien — ni gain ni perte, y compris au sens '
            + 'fiscal, où seule une sortie vers l’euro compte.'),
          App.h('p', {},
            'Les frais non plus : sur une plateforme, la commission est prise '
            + 'sur les jetons. Indiquez ce que vous avez RÉELLEMENT reçu, elle '
            + 'est déjà déduite. Pour des frais prélevés en plus — un retrait, '
            + 'un transfert — passez par « − Sortie ».'))),
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Échanger'),
      ],
    });
  },

  /* --- support non coté : fonds euro, SCPI en UC, support en arbitrage ---
     Aucun réseau, donc disponible même cours de marché désactivés. Un fonds
     euro se tient en euros et non en parts : ni quantité, ni prix unitaire. */
  openNonCoteForm(asset, host) {
    const form = App.h('form', { onsubmit: (e) => e.preventDefault() },
      App.h('div', { class: 'form-grid' },
        App.field('Nom du support', App.input('label', {
          placeholder: 'Fonds euro', required: true,
        }), { full: true }),
        App.field('Montant (€)', App.input('montant', {
          type: 'number', step: '0.01', required: true,
        }), { hint: 'Ce que vous avez dessus' }),
        App.field('Taux annuel (%)', App.input('taux_annuel', {
          type: 'number', step: '0.01', placeholder: 'facultatif',
        }), { hint: 'Vide : la valeur reste celle que vous saisissez' }),
        App.field('Date', App.dateField('date', { value: App.todayISO() }))));

    const save = async () => {
      const v = App.formValues(form);
      const label = (v.label || '').trim();
      if (!label) return App.invalide(form, 'label', 'Indiquez le nom du support.');
      if (!v.montant) return App.invalide(form, 'montant', 'Indiquez un montant.');
      try {
        await App.api.post(`/api/assets/${asset.id}/positions`, {
          ...v,
          kind: 'non_cote',
          // Le libellé sert de clé : un fonds euro n'a ni ticker ni ISIN à
          // recopier, et en inventer un serait pire que de s'en passer.
          ticker: label,
          symbol: label,
        });
        App.modal.close();
        App.toast('Support ajouté', 'success');
        await App.tabs.wealth.renderPositions(host, asset);
        await App.refreshOthers();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: 'Ajouter un support non coté',
      body: App.h('div', {},
        App.h('p', { class: 'hint' },
          'Pour ce qu’aucune place ne cote : fonds euro, SCPI logée en unité de '
          + 'compte, support en attente d’arbitrage. La valeur est calculée sur '
          + 'votre machine, sans aucun appel réseau.'),
        form),
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Ajouter'),
      ],
    });
  },

  /* --- un achat payé en dollars ---

     Les plateformes crypto affichent leurs prix en dollars. Le formulaire les
     accepte tels quels et les convertit au taux du JOUR DE L'ACHAT : la base ne
     garde que des euros, et une note rappelle ce qui a été payé.

     Le taux reste un champ ordinaire : on peut y mettre celui de sa plateforme,
     ou le saisir à la main quand il n'y a pas de réseau. */
  achatEnDollars(form) {
    let dollars = App.devise.code === 'USD';
    let demande = 0;
    let jourDemande = '';
    const champ = App.input('taux_achat', { type: 'number', step: '0.0001', min: '0' });
    const aide = App.h('span', { class: 'hint' });
    const equivalent = App.h('span', { class: 'hint' });
    const taux = App.h('div', { class: 'field full' },
      App.h('label', {}, '1 € = combien de dollars'), champ, aide, equivalent);
    const crans = App.h('div', { class: 'segmente' });
    const choix = App.field('Payé en', crans, { full: true });

    const nombre = (x) => (parseFloat(x) > 0 ? parseFloat(x) : null);
    const lireTaux = () => nombre(champ.value);
    // Le montant saisi l'emporte sur quantité × prix, comme sur le serveur.
    const montantDe = (v) => nombre(v.montant)
      || (nombre(v.quantite) || 0) * (nombre(v.prix_unitaire) || 0);

    const majEquivalent = () => {
      const m = montantDe(App.formValues(form));
      equivalent.textContent = dollars && lireTaux() && m
        ? `${App.fmt.num(m, 2)} $ font ${App.fmt.eur(m / lireTaux())}` : '';
    };

    const chargerTaux = async () => {
      const jour = form.querySelector('[name="date"]').value;
      // Le numéro écarte une réponse arrivée après un changement de date.
      if (!dollars || !jour || jour === jourDemande) return;
      jourDemande = jour;
      const n = ++demande;
      champ.value = '';
      aide.textContent = 'Recherche du taux…';
      majEquivalent();
      try {
        const res = await App.api.post('/api/fx/jour', { code: 'USD', date: jour });
        if (n !== demande) return;
        champ.value = res.taux;
        aide.textContent = `Taux de la BCE du ${App.fmt.date(res.date)}. Modifiable.`;
      } catch (e) {
        if (n !== demande) return;
        jourDemande = '';
        aide.textContent = `${e.message} Saisissez le taux à la main.`;
      }
      majEquivalent();
    };

    const peindre = () => {
      App.clear(crans);
      for (const [code, estDollar] of [['EUR', false], ['USD', true]]) {
        const actif = dollars === estDollar;
        crans.append(App.h('button', {
          type: 'button', class: `segmente-cran${actif ? ' actif' : ''}`,
          'aria-pressed': actif ? 'true' : 'false',
          onclick: () => {
            if (actif) return;
            dollars = estDollar;
            peindre();
            chargerTaux();
          },
        }, code));
      }
      taux.hidden = !dollars;
      for (const nom of ['prix_unitaire', 'frais', 'montant']) {
        const label = form.querySelector(`[name="${nom}"]`)
          .closest('.field').querySelector('label');
        label.textContent = label.textContent.replace(/\([€$]\)/, dollars ? '($)' : '(€)');
      }
      majEquivalent();
    };

    const enEuros = (saisie) => {
      const { taux_achat: _, ...v } = saisie;
      if (!dollars) return v;
      const t = lireTaux();
      const converti = (x) => (nombre(x) ? String(parseFloat(x) / t) : x);
      return {
        ...v,
        prix_unitaire: converti(v.prix_unitaire),
        frais: converti(v.frais),
        montant: converti(v.montant),
        note: `Payé ${App.fmt.num(montantDe(v), 2)} $, à 1 € = ${App.fmt.num(t, 4)} $`,
      };
    };

    form.addEventListener('input', (e) => {
      // Un taux saisi à la main ne doit pas être écrasé par une réponse tardive.
      if (e.target === champ) { demande += 1; aide.textContent = 'Votre taux.'; }
      majEquivalent();
    });
    peindre();
    chargerTaux();
    return { choix, taux, actif: () => dollars, lireTaux, chargerTaux, enEuros };
  },

  /* --- saisie de la quantité pour l'instrument choisi ---
     Quand l'instrument vient de la recherche, tout est déjà connu : on ne
     demande que combien et à quel prix. Les champs techniques (place, devise,
     indice) se replient — ils ne servent qu'à la saisie manuelle. */
  openPositionForm(asset, host, instrument) {
    const kind = asset.type === 'Crypto' ? 'crypto' : 'titre';
    const item = instrument || {};
    const choisi = !!item.ticker;

    // Déclaré avant les champs : le champ de date prévient dès sa création.
    let achat = null;

    // « Nom affiché » vit ici et non dans les détails repliés : les
    // référentiels ne connaissent que les raisons sociales, jamais les marques
    // — SpaceX s'y appelle « Space Exploration Technologies Corp. Class A ».
    // Cacher le champ derrière un accordéon fermé revenait à imposer ce nom.
    const principal = App.h('div', { class: 'form-grid' },
      App.field('Nom affiché', App.input('label', { value: item.label || '' }),
        { full: true, hint: 'Le nom du référentiel. Remplacez-le par le vôtre.' }),
      App.field('Quantité', App.input('quantite', {
        type: 'number', step: '0.00000001', required: true,
      })),
      App.field('Prix unitaire (€)', App.input('prix_unitaire', {
        type: 'number', step: '0.0001',
      }), { hint: 'Sert au PRU et au TRI' }),
      // Le frais appartient à l'opération qui l'a causé. Il n'entre pas dans le
      // montant — cet argent n'est pas allé dans le produit, il est allé au
      // courtier — mais il gonfle votre prix de revient.
      App.field('Frais (€)', App.input('frais', {
        type: 'number', step: '0.01', placeholder: '0',
      }), {
        hint: kind === 'crypto'
          ? 'Frais de réseau ou de plateforme'
          : 'Courtage. Compte dans le prix de revient',
      }),
      App.field('Date', App.dateField('date', {
        value: App.todayISO(), onpick: () => achat && achat.chargerTaux(),
      })));

    const avance = App.h('div', { class: 'form-grid' },
      App.field('Instrument', App.input('ticker', {
        value: item.ticker || '',
        placeholder: kind === 'crypto' ? 'bitcoin' : 'CW8 ou ISIN',
      })),
      kind === 'crypto' ? null : App.field('Place', App.input('exchange', {
        value: item.exchange || '', placeholder: 'Euronext',
      })),
      kind === 'crypto' ? null : App.field('Devise', App.input('currency', {
        value: item.currency || 'EUR',
      })),
      App.field('Montant investi (€)', App.input('montant', {
        type: 'number', step: '0.01', placeholder: 'quantité × prix',
      })),
      kind === 'crypto' ? null : App.field('Indice de référence',
        App.input('benchmark_symbol', { value: item.benchmark_symbol || '' })));

    const form = App.h('form', { onsubmit: (e) => e.preventDefault() },
      principal,
      choisi
        ? App.h('details', { class: 'note' },
          App.h('summary', {}, 'Détails de l’instrument'), avance)
        : avance);
    if (kind === 'crypto') achat = App.tabs.wealth.achatEnDollars(form);
    if (achat) principal.prepend(achat.choix, achat.taux);

    const save = async () => {
      const saisie = App.formValues(form);
      if (achat && achat.actif() && !achat.lireTaux()) {
        return App.invalide(form, 'taux_achat', 'Indiquez le taux du jour de l’achat.');
      }
      const v = achat ? achat.enEuros(saisie) : saisie;
      const ticker = (v.ticker || item.ticker || '').trim();
      if (!ticker) return App.invalide(form, 'ticker', 'Indiquez un instrument.');
      if (!v.quantite) return App.invalide(form, 'quantite', 'Indiquez une quantité.');
      try {
        await App.api.post(`/api/assets/${asset.id}/positions`, {
          ...v,
          ticker,
          symbol: item.symbol || ticker,
          currency: v.currency || item.currency || 'EUR',
          // La colonne `securities.isin` existait mais restait toujours NULL :
          // le formulaire ne l'envoyait jamais.
          isin: item.isin || '',
        });
        App.modal.close();
        App.toast('Position ajoutée', 'success');
        await App.tabs.wealth.renderPositions(host, asset);
        await App.refreshOthers();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: item.label ? `${item.label} — combien ?` : 'Ajouter une position',
      body: App.h('div', {},
        choisi ? App.h('p', { class: 'hint', style: 'margin-bottom:14px' },
          [item.code, item.exchange, item.currency].filter(Boolean).join(' · ')) : null,
        form),
      footer: [
        App.h('button', {
          class: 'btn',
          onclick: () => (choisi
            ? App.tabs.wealth.openInstrumentSearch(asset, host)
            : App.modal.close()),
        }, choisi ? 'Retour' : 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Ajouter'),
      ],
    });
  },

  /* ==================================================================
     Deux niveaux : d'abord la nature de ce qu'on ajoute, ensuite la saisie.

     Il y a eu trois boutons côte à côte, puis vingt cartes de produits entre
     ce choix et la grille de déclaration. La grille porte déjà une ligne par
     produit, montant et taux compris, et accepte un produit comme dix : les
     cartes n'ajoutaient qu'une étape.
     ================================================================== */
  carteChoix(libelle, sousTitre, action) {
    return App.h('button', { class: 'choice', onclick: action },
      App.h('div', {},
        App.h('div', { class: 'choice-title' }, libelle),
        sousTitre ? App.h('div', { class: 'choice-sub' }, sousTitre) : null),
      App.h('span', { class: 'choice-go' }, '\u2192'));
  },

  openAddChooser() {
    const carte = App.tabs.wealth.carteChoix;
    App.modal.open({
      title: 'Qu\u2019est-ce que vous voulez ajouter ?',
      body: App.h('div', { class: 'choice-grid' },
        // Directement la grille : une ligne par produit, montant et taux sur
        // la même ligne. Une étape de vingt cartes la précédait, pour ne
        // demander ensuite que ce que la grille demande déjà.
        carte('Un produit d\u2019\u00e9pargne ou de placement',
          'Livret, PEA, assurance vie, crypto, bien immobilier\u2026',
          () => App.tabs.wealth.openQuickAdd()),
        carte('Un pr\u00eat ou un cr\u00e9dit',
          'Mensualit\u00e9 et capital restant d\u00fb calcul\u00e9s',
          () => App.tabs.wealth.openLiabilityForm(null)),
        carte('Autre chose',
          'Formulaire complet, pour ce qui n\u2019entre dans aucune case',
          () => App.tabs.wealth.openAssetForm(null))),
      footer: [App.h('button', {
        class: 'btn', onclick: () => App.modal.close(),
      }, 'Annuler')],
    });
  },

  /* ---------- versements du mois écoulé ----------

     Le salaire d'octobre tombe fin octobre et s'investit début novembre : on
     saisit alors, support par support, ce qu'on a mis de côté POUR octobre.
     Le versement est daté du dernier jour du mois choisi, pour compter dans
     l'épargne de ce mois-là. Sur un compte à lignes, il nomme sa ligne et sa
     quantité : sans elles, le compte perdait sa valorisation. */
  async openVersementsDuMois(mois) {
    let data;
    try {
      data = await App.api.get('/api/versements-du-mois'
        + (mois ? `?mois=${mois}` : ''));
    } catch (e) { App.toast(e.message, 'error'); return; }

    const form = App.h('form', { onsubmit: (e) => e.preventDefault() });
    const totalNode = App.h('strong', {}, App.fmt.montant(0));
    const submit = App.h('button', { class: 'btn primary', disabled: true }, 'Enregistrer');
    const rangs = [];

    const courant = App.monthISO();
    const choixMois = App.select('mois',
      Array.from({ length: 12 }, (_, i) => App.shiftMonth(courant, -i))
        .map((ym) => [ym, App.fmt.month(ym)]),
      data.mois);
    choixMois.addEventListener('change',
      () => App.tabs.wealth.openVersementsDuMois(choixMois.value));

    const majTotal = () => {
      const remplis = rangs.filter((r) => parseFloat(r.montant.value) > 0);
      totalNode.textContent = App.fmt.montant(
        remplis.reduce((s, r) => s + parseFloat(r.montant.value), 0));
      submit.textContent = remplis.length
        ? `Enregistrer ${remplis.length} versement${remplis.length > 1 ? 's' : ''}`
        : 'Enregistrer';
      submit.disabled = !remplis.length;
    };

    const grille = App.h('div', { class: 'quick-grid' });
    // Une saisie par ligne : on alimente souvent plusieurs lignes d'un même
    // compte le même mois (du bitcoin ET de l'ether sur le compte crypto).
    for (const s of data.supports) {
      const lignes = s.lignes.length ? s.lignes : [null];
      lignes.forEach((l, i) => {
        const montant = App.input(`m-${s.id}-${i}`, {
          type: 'number', step: '0.01', min: '0', placeholder: '0,00',
        });
        const quantite = App.input(`q-${s.id}-${i}`, {
          type: 'number', step: '0.00000001', min: '0', placeholder: 'quantité',
        });
        // La quantité n'a de sens que sur une ligne cotée : un fonds euro se
        // tient en euros, un livret n'a pas de lignes.
        quantite.hidden = !l || l.kind === 'non_cote';
        montant.addEventListener('input', () => {
          const m = parseFloat(montant.value);
          quantite.placeholder = l && l.cours && m > 0
            ? `≈ ${App.fmt.num(m / l.cours, 4)} au cours` : 'quantité';
          majTotal();
        });

        const tete = i === 0;
        grille.append(App.h('div', { class: `quick-row vm-row${tete ? ' vm-tete' : ''}` },
          App.h('div', { class: 'quick-label' },
            tete ? App.h('strong', {}, s.label) : null,
            tete && s.deja_verse
              ? App.h('div', { class: 'sub' }, `déjà ${App.fmt.montant(s.deja_verse)} ce mois`)
              : null),
          App.h('div', { class: 'vm-ligne' }, l ? l.libelle : ''),
          App.h('div', { class: 'quick-amount' }, montant),
          App.h('div', { class: 'quick-amount' }, quantite)));
        rangs.push({ s, montant, quantite, choisie: () => l });
      });
    }
    form.append(
      App.h('div', { class: 'form-grid' },
        App.field('Mois', choixMois),
        App.field('Date des versements', App.dateField('date', { value: data.date }),
          { hint: 'Le dernier jour du mois : ils comptent dans son épargne' })),
      data.supports.length ? grille
        : App.h('p', { class: 'empty' }, 'Aucun livret ni placement ouvert à cette date.'));

    submit.addEventListener('click', async () => {
      const date = App.formValues(form).date;
      if (!date) return App.invalide(form, 'date', 'Indiquez une date.');
      const versements = [];
      for (const r of rangs) {
        const m = parseFloat(r.montant.value);
        if (!(m > 0)) continue;
        const l = r.choisie();
        const q = parseFloat(r.quantite.value);
        if (l && l.kind !== 'non_cote' && !(q > 0)) {
          return App.invalide(form, r.quantite.name, 'Indiquez la quantité achetée.');
        }
        versements.push({
          asset_id: r.s.id, montant: m,
          ticker: l ? l.ticker : null, quantite: q > 0 ? q : null,
        });
      }
      try {
        const res = await App.api.post('/api/versements-du-mois', { date, versements });
        App.modal.close();
        App.toast(`${res.crees} versement(s) pour ${App.fmt.month(data.mois)} — `
          + App.fmt.montant(res.total), 'success');
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    });

    App.modal.open({
      title: 'Mes versements du mois',
      wide: true,
      garder: true,
      body: App.h('div', {},
        App.h('p', { class: 'hint' },
          'Ce que vous avez mis sur chaque support pour ce mois. Laissez vide '
          + 'ceux que vous n’avez pas alimentés.'),
        form),
      footer: [
        App.h('div', { style: 'margin-right:auto' },
          App.h('span', { class: 'sub' }, 'Total : '), totalNode),
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        submit,
      ],
    });
  },

  /* ---------- saisie rapide du patrimoine existant ---------- */

  /* Catalogue des produits courants. Aucun taux n'est pré-rempli : les taux
     réglementés changent, et un taux faux produirait des intérêts faux en
     silence. Le champ est laissé vide, à vous de le renseigner. */
  CATALOGUE: [
    ['Épargne réglementée', [
      ['Livret', 'Livret A', true],
      ['LDDS', 'LDDS', true],
      ['LEP', 'LEP', true],
      ['LivretJeune', 'Livret Jeune', true],
      ['PEL', 'PEL', true],
      ['CEL', 'CEL', true],
      ['DepotTerme', 'Dépôt à terme', true],
    ]],
    ['Placements', [
      ['AssuranceVie', 'Assurance vie', false],
      ['PEA', 'PEA', false],
      ['PER', 'PER', false],
      ['CTO', 'Compte-titres ordinaire', false],
      ['SCPI', 'SCPI', false],
    ]],
    ['Comptes et autres', [
      ['CompteCourant', 'Compte courant', false],
      ['Crypto', 'Crypto', false],
      ['Immobilier', 'Bien immobilier', false],
      ['Vehicule', 'Véhicule', false],
    ]],
  ],

  openQuickAdd() {
    const lignes = [];
    const dateIn = App.dateField('date', { value: App.todayISO() });
    const totalNode = App.h('strong', {}, App.fmt.montant(0));

    const updateTotal = () => {
      const total = lignes.reduce(
        (sum, l) => sum + (parseFloat(l.montant.value) || 0), 0);
      totalNode.textContent = App.fmt.montant(total);
      const n = lignes.filter((l) => parseFloat(l.montant.value) > 0).length;
      submit.textContent = n
        ? `Ajouter ${n} produit${n > 1 ? 's' : ''}` : 'Ajouter';
      submit.disabled = n === 0;
    };

    const body = App.h('div', {});
    for (const [groupe, produits] of App.tabs.wealth.CATALOGUE) {
      body.append(App.h('div', { class: 'section-title' }, groupe));
      const grid = App.h('div', { class: 'quick-grid' });
      for (const [type, libelle, avecTaux] of produits) {
        const label = App.input('l', { value: libelle });
        const montant = App.input('m', {
          type: 'number', step: '0.01', placeholder: '0,00',
        });
        const taux = avecTaux
          ? App.input('t', { type: 'number', step: '0.01', placeholder: 'taux %' })
          : null;
        montant.addEventListener('input', updateTotal);
        grid.append(App.h('div', { class: 'quick-row' },
          App.h('div', { class: 'quick-label' }, label),
          App.h('div', { class: 'quick-amount' }, montant),
          App.h('div', { class: 'quick-rate' },
            taux || App.h('span', { class: 'sub' }, '—'))));
        lignes.push({ type, label, montant, taux });
      }
      body.append(grid);
    }

    const submit = App.h('button', { class: 'btn primary', disabled: true }, 'Ajouter');
    submit.addEventListener('click', async () => {
      const actifs = lignes
        .filter((l) => parseFloat(l.montant.value) > 0)
        .map((l) => ({
          type: l.type,
          label: l.label.value.trim() || l.type,
          montant: parseFloat(l.montant.value),
          taux_annuel: l.taux && l.taux.value !== '' ? parseFloat(l.taux.value) : null,
        }));
      try {
        const res = await App.api.post('/api/assets/batch',
          { date: dateIn.value, actifs });
        App.modal.close();
        App.toast(`${res.crees} produit(s) ajouté(s) — ${App.fmt.montant(res.total)}`,
          'success');
        await App.refreshAll();
        // Un compte-titres ou un portefeuille crypto vide n'a aucun intérêt :
        // sa valeur vient de ses lignes. On y emmène directement — mais
        // seulement s'il n'y en a qu'un, sinon le choix serait arbitraire.
        const comptes = (res.actifs || [])
          .filter((a) => App.tabs.wealth.MARKET.includes(a.type));
        if (comptes.length === 1) {
          await App.tabs.wealth.openAssetDetail(comptes[0].id);
        } else if (comptes.length > 1) {
          App.toast('Ouvrez chaque compte pour y déclarer vos supports.', 'info', 6000);
        }
      } catch (e) { App.toast(e.message, 'error'); }
    });

    App.modal.open({
      title: 'Ajouter mon patrimoine existant',
      wide: true,
      body: App.h('div', {},
        App.h('p', { class: 'hint' },
          'Indiquez ce que vous avez aujourd’hui sur chaque produit, un ou '
          + 'plusieurs. Laissez vide ceux que vous n’avez pas.'),
        App.note('Plus-value à zéro, taux à renseigner — pourquoi',
          App.h('p', {},
            'La valeur d’acquisition est posée égale au montant déclaré : la '
            + 'plus-value démarre donc à zéro. C’est le seul affichage honnête tant '
            + 'que vos versements passés ne sont pas saisis — sinon l’application '
            + 'inventerait une performance.'),
          App.h('p', {},
            'Le taux, lui, sert à calculer les intérêts à venir. Laissé vide, le '
            + 'montant reste figé jusqu’à votre prochaine mise à jour.')),
        App.h('div', { class: 'form-grid', style: 'margin-top:14px' },
          App.field('Montants arrêtés au', dateIn)),
        body),
      footer: [
        App.h('div', { style: 'margin-right:auto' },
          App.h('span', { class: 'sub' }, 'Total déclaré : '), totalNode),
        App.h('button', {
          class: 'btn', onclick: () => App.tabs.wealth.openAddChooser(),
        }, 'Retour'),
        submit,
      ],
    });
    updateTotal();
  },

  /* ---------- formulaire actif ---------- */
  openAssetForm(asset) {
    const isEdit = !!asset;
    const types = (App.state.meta.asset_types || []).map((t) => [t.type, `${t.type} — ${t.famille}`]);
    const typeSelect = App.select('type', types, asset ? asset.type : 'PEA');
    const metaHost = App.h('div', { class: 'form-grid' });

    const renderMeta = () => {
      App.clear(metaHost);
      const meta = (asset && asset.metadata) || {};
      const t = typeSelect.value;
      const add = (label, name, attrs) => metaHost.append(
        App.field(label, App.input(`meta_${name}`, Object.assign({ value: meta[name] ?? '' }, attrs))));
      if (App.tabs.wealth.PROPERTY.includes(t)) {
        add('Adresse', 'adresse');
        add('Surface (m²)', 'surface_m2', { type: 'number', step: '0.1' });
        const loue = App.h('input', { type: 'checkbox', name: 'meta_loue' });
        loue.checked = !!meta.loue;
        metaHost.append(App.field('Bien loué', loue));
      }
      if (t === 'Vehicule') {
        add('Immatriculation', 'immatriculation');
        add('Année', 'annee', { type: 'number' });
      }
      if (App.tabs.wealth.PROPERTY.includes(t) && t !== 'Vehicule') {
        add('Indice INSEE (idbank)', 'indice_insee',
          { placeholder: 'ex : 010567037' });
        add('Ou taux de revalorisation annuel (%)', 'taux_revalorisation_annuel',
          { type: 'number', step: '0.01' });
        metaHost.append(App.h('div', { style: 'grid-column:1/-1' }, App.note('Comment la valeur est estimée',
          'Aucune API ne cote un bien précis. La valeur est estimée en appliquant '
          + 'l’évolution d’un indice à votre prix d’acquisition : un ordre de '
          + 'grandeur, pas une expertise. À défaut d’indice, le taux annuel est utilisé.')));
      }
      if (App.tabs.wealth.MARKET.includes(t) && t !== 'Crypto') {
        add('Courtier', 'courtier');
        add('Numéro de compte', 'numero_compte');
        add('TER annuel (%)', 'ter_annuel', { type: 'number', step: '0.01' });
        metaHost.append(App.h('div', { style: 'grid-column:1/-1' }, App.note('Le TER',
          'Il n’est jamais prélevé : il est intégré au cours du support et ne '
          + 'sort d’aucun compte. C’est une estimation, appliquée à la valeur du '
          + 'produit, et comptée à part des frais réellement payés.')));
      }
      if (t === 'Crypto') {
        add('Identifiant CoinGecko', 'coingecko_id', { placeholder: 'ex : bitcoin' });
        add('Quantité détenue', 'quantite', { type: 'number', step: '0.00000001' });
        metaHost.append(App.h('div', { style: 'grid-column:1/-1' }, App.note('Saisie sans lignes',
          'Plus simple : ouvrez la fiche et ajoutez vos cryptos dans « Mes cryptos ». '
          + 'Ces deux champs ne servent qu’à valoriser un portefeuille sans lignes. '
          + 'L’identifiant CoinGecko est celui de l’URL de la page du coin '
          + '(coingecko.com/fr/pieces/bitcoin → « bitcoin »).')));
      }
      if (App.tabs.wealth.RATE.includes(t)) {
        add('Taux annuel (%)', 'taux_annuel', { type: 'number', step: '0.01' });
        metaHost.append(App.h('div', { style: 'grid-column:1/-1' }, App.note('Comment les intérêts sont calculés',
          'Par quinzaines : un versement porte intérêt au 1er ou au 16 suivant. '
          + 'Ils sont capitalisés au 31 décembre. Aucun appel réseau.')));
      }
      if (t === 'Custom') {
        metaHost.append(App.h('p', { class: 'hint' },
          'Type libre : aucun champ imposé au-delà du libellé, de la date et de la valeur.'));
      }
    };
    typeSelect.addEventListener('change', renderMeta);

    const form = App.h('form', { onsubmit: (e) => e.preventDefault() },
      App.h('div', { class: 'form-grid' },
        App.field('Type', typeSelect),
        App.field('Libellé', App.input('label', { value: (asset && asset.label) || '', required: true })),
        // À la CRÉATION seulement. Trois chemins fixaient la valeur d'un actif :
        // ce champ, le bouton « Valoriser », et un mouvement de type
        // « valorisation ». Seuls les deux derniers datent le point et
        // alimentent la courbe de patrimoine ; celui-ci l'écrasait en silence.
        // Il ne reste donc que la déclaration initiale, datée elle aussi par
        // « Depuis le », et la valorisation.
        isEdit ? null : App.field('Valeur aujourd’hui (€)',
          App.input('valeur_actuelle', { type: 'number', step: '0.01' }),
          { hint: 'Le montant que vous avez dessus maintenant' }),
        App.field('Depuis le', App.dateField('date_acquisition', {
          value: (asset && asset.date_acquisition) || App.todayISO(),
        }), { hint: 'Ouverture, achat, ou simplement aujourd’hui' }),
        App.field('Montant investi (€)', App.input('valeur_acquisition', {
          type: 'number', step: '0.01',
          value: asset ? asset.valeur_acquisition : '',
          placeholder: 'idem valeur actuelle',
        }), {
          hint: 'Laissez vide si vous ne connaissez pas l’historique : '
            + 'la plus-value démarrera à zéro plutôt qu’inventée',
        }),
        isEdit ? App.h('p', { class: 'hint', style: 'grid-column:1/-1' },
          'La valeur du jour ne se modifie pas ici : le bouton « Valoriser » '
          + 'l’enregistre à une date, ce qui alimente la courbe de patrimoine.') : null),
      App.h('div', { class: 'section-title' }, 'Champs spécifiques au type'),
      metaHost);
    renderMeta();

    const save = async () => {
      const v = App.formValues(form);
      const metadata = {};
      for (const [k, val] of Object.entries(v)) {
        if (!k.startsWith('meta_')) continue;
        if (val === '' || val === false) continue;
        metadata[k.slice(5)] = val;
      }
      // Montant investi non renseigné : on le pose égal à la valeur actuelle,
      // pour ne pas afficher une plus-value fabriquée à partir d'un zéro.
      const investi = v.valeur_acquisition === ''
        ? (v.valeur_actuelle === '' ? 0 : v.valeur_actuelle)
        : v.valeur_acquisition;
      const payload = {
        type: v.type,
        label: v.label,
        date_acquisition: v.date_acquisition,
        valeur_acquisition: investi,
        valeur_actuelle: v.valeur_actuelle === '' ? null : v.valeur_actuelle,
        metadata,
      };
      if (!payload.label) return App.invalide(form, 'label', 'Indiquez un libellé.');
      try {
        if (isEdit) await App.api.put(`/api/assets/${asset.id}`, payload);
        else await App.api.post('/api/assets', payload);
        App.modal.close();
        App.toast(isEdit ? 'Actif modifié' : 'Actif créé', 'success');
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: isEdit ? 'Modifier l’actif' : 'Nouvel actif',
      body: form,
      footer: [
        isEdit ? App.h('button', {
          class: 'btn danger',
          onclick: () => App.confirm(
            `Supprimer « ${asset.label} » ? Ses mouvements seront supprimés aussi.`,
            async () => {
              await App.api.del(`/api/assets/${asset.id}`);
              App.toast('Actif supprimé', 'success');
              await App.refreshAll();
            }),
        }, 'Supprimer') : null,
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Enregistrer'),
      ].filter(Boolean),
    });
  },

  /* ---------- détail actif ---------- */
  async openAssetDetail(assetId) {
    let data;
    try { data = await App.api.get(`/api/assets/${assetId}`); }
    catch (e) { return App.toast(e.message, 'error'); }
    const a = data.asset;

    // Trois onglets au maximum. « Résumé » et « PRU & TRI » faisaient doublon
    // avec les positions : leurs chiffres sont désormais en tête de celles-ci.
    const aPositions = App.tabs.wealth.MARKET.includes(a.type);
    const panels = [];
    if (aPositions) {
      panels.push([
        'positions',
        a.type === 'Crypto' ? 'Mes cryptos' : 'Mes supports',
        await App.tabs.wealth.panelPositions(a, data),
      ]);
    } else {
      panels.push(['resume', 'Détail', App.tabs.wealth.panelSummary(data)]);
    }
    if (data.immobilier) panels.push(['immo', 'Prêt & rendement', App.tabs.wealth.panelProperty(data)]);
    panels.push(['mouvements', 'Historique', App.tabs.wealth.panelMovements(data)]);

    const nav = App.h('div', { class: 'tabs-inline' });
    const stack = App.h('div', {});
    panels.forEach(([key, label, node], i) => {
      const btn = App.h('button', { class: i === 0 ? 'active' : '' }, label);
      const panel = App.h('div', { class: `subpanel${i === 0 ? ' active' : ''}` }, node);
      btn.addEventListener('click', () => {
        App.els('button', nav).forEach((b) => b.classList.remove('active'));
        App.els('.subpanel', stack).forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        panel.classList.add('active');
      });
      nav.append(btn);
      stack.append(panel);
    });

    App.modal.open({
      title: `${a.label} — ${a.type}`,
      body: App.h('div', {}, nav, stack),
      wide: true,
      footer: [
        // « Cloturer » et non « archiver » : c'est le mot d'un livret ferme.
        // La colonne `archived`, la route et la pastille existaient depuis
        // toujours ; aucun ecran ne permettait de s'en servir.
        App.h('button', {
          class: 'btn',
          onclick: () => App.tabs.wealth.basculerArchive(a),
        }, a.archived ? 'Rouvrir' : 'Clôturer'),
        App.h('button', { class: 'btn', onclick: () => App.tabs.wealth.openAssetForm(a) }, 'Modifier'),
        App.h('button', { class: 'btn', onclick: () => App.tabs.wealth.openRevalue(a) }, 'Valoriser'),
        App.h('button', { class: 'btn primary', onclick: () => App.modal.close() }, 'Fermer'),
      ],
    });
  },

  /* Clôture d'un produit : il sort du patrimoine sans perdre son passé.

     Un livret fermé, une crypto revendue, un véhicule vendu n'ont plus à
     compter dans le total, mais leur historique reste une partie de la vôtre.
     Supprimer l'actif effacerait ses mouvements ; le clôturer ne fait que le
     retirer de la photo du jour. */
  async basculerArchive(a) {
    const clore = !a.archived;
    const suite = async () => {
      try {
        await App.api.put(`/api/assets/${a.id}`, { archived: clore });
        App.modal.close();
        App.toast(clore ? `${a.label} clôturé` : `${a.label} rouvert`, 'success');
        App.tabs.wealth.archivesOuvertes = false;
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    };
    if (!clore) return suite();
    App.confirm(
      `Clôturer « ${a.label} » ? Il sortira du patrimoine, ses mouvements sont `
      + 'conservés, et vous pourrez le rouvrir.',
      suite, 'Clôturer');
  },

  /* Libellés des champs de `metadata`, qui s'affichaient jusqu'ici sous leur
     clé technique — la fiche portait littéralement « taux_annuel  2.4 ». Une
     clé absente de cette table reste masquée : mieux vaut ne rien montrer
     qu'un identifiant de code. */
  META_LABELS: {
    taux_annuel: ['Taux annuel', (v) => `${App.fmt.num(v, 2)} %`],
    taux_revalorisation_annuel: ['Revalorisation annuelle', (v) => `${App.fmt.num(v, 2)} %`],
    indice_insee: ['Indice INSEE', String],
    coingecko_id: ['Identifiant CoinGecko', String],
    ter_annuel: ['TER annuel (estimé)', (v) => `${App.fmt.num(v, 2)} %`],
    quantite: ['Quantité détenue', (v) => App.fmt.num(v, 6)],
    isin: ['ISIN', String],
    surface: ['Surface', (v) => `${App.fmt.num(v, 0)} m²`],
    loyer_mensuel: ['Loyer mensuel', (v) => App.fmt.montant(v)],
    charges_annuelles: ['Charges annuelles', (v) => App.fmt.montant(v)],
  },

  panelSummary(data) {
    const a = data.asset;
    // Un produit à taux ne se lit pas comme un actif coté : pas de plus-value,
    // et « capital investi » ferait doublon avec la valeur d'acquisition.
    const rows = a.valeur_source === 'taux'
      ? [
        ['Capital', App.fmt.montant(a.valeur)],
        [`Intérêts prévus au ${App.fmt.jourMois(a.date_credit)}`,
          a.interets_prevus ? App.fmt.montantSigne(a.interets_prevus) : '—'],
        ['Taux annuel', a.taux_annuel ? `${App.fmt.num(a.taux_annuel, 2)} %` : 'non renseigné'],
        ['Ouvert le', App.fmt.date(a.date_acquisition)],
        ['Mouvements enregistrés', String(a.nb_mouvements)],
      ]
      : [
        ['Valeur actuelle', App.fmt.montant(a.valeur)],
        ['Capital investi', App.fmt.montant(a.investi)],
        ['Plus-value latente', `${App.fmt.montantSigne(a.plus_value)}${a.plus_value_pct !== null ? ` (${App.fmt.ratio(a.plus_value_pct)})` : ''}`],
        ["Date d'acquisition", App.fmt.date(a.date_acquisition)],
        ["Valeur d'acquisition", App.fmt.montant(a.valeur_acquisition)],
        ['Valeur saisie manuellement', a.valeur_actuelle === null ? 'non (reconstituée)' : App.fmt.montant(a.valeur_actuelle)],
        ['Mouvements enregistrés', String(a.nb_mouvements)],
      ];
    if (data.frais_payes) {
      rows.push(['Frais payés depuis l’origine', App.fmt.montant(data.frais_payes)]);
    }
    const list = App.metricList(rows);

    // Le taux est déjà dans le tableau ci-dessus pour un produit à taux : le
    // répéter dans « Champs spécifiques » ferait doublon.
    const dejaVus = a.valeur_source === 'taux' ? ['taux_annuel'] : [];
    const metaEntries = Object.entries(a.metadata || {})
      .filter(([k, v]) => App.tabs.wealth.META_LABELS[k] && !dejaVus.includes(k)
        && v !== null && v !== '');

    return App.h('div', {}, list,
      metaEntries.length ? App.h('div', { class: 'section-title' }, 'Champs spécifiques') : null,
      metaEntries.length ? App.metricList(metaEntries.map(([k, v]) => {
        const [label, fmt] = App.tabs.wealth.META_LABELS[k];
        return [label, fmt(v)];
      })) : null,
      data.transactions.length ? App.h('div', { class: 'section-title' }, 'Transactions rattachées') : null,
      data.transactions.length ? App.tabs.wealth.txTable(data.transactions) : null);
  },

  txTable(txs) {
    const tbody = App.h('tbody', {});
    for (const t of txs.slice(0, 60)) {
      tbody.append(App.h('tr', {},
        App.h('td', { class: 'nowrap' }, App.fmt.date(t.date)),
        App.h('td', {}, App.h('div', { class: 'ell' }, t.description)),
        App.h('td', {}, t.category),
        App.h('td', { class: `right num ${t.amount < 0 ? 'neg' : 'pos'}` }, App.fmt.montant(t.amount))));
    }
    return App.h('div', { class: 'table-wrap scroll-y' },
      App.h('table', { class: 'table' },
        App.h('thead', {}, App.h('tr', {},
          App.h('th', {}, 'Date'), App.h('th', {}, 'Libellé'),
          App.h('th', {}, 'Catégorie'), App.h('th', { class: 'right' }, 'Montant'))),
        tbody));
  },

  panelMovements(data) {
    const a = data.asset;
    const tbody = App.h('tbody', {});
    const rebuild = () => {
      App.clear(tbody);
      if (!data.movements.length) {
        tbody.append(App.h('tr', {}, App.h('td', { colspan: 8, class: 'empty' }, 'Aucun mouvement.')));
      }
      for (const m of data.movements) {
        tbody.append(App.h('tr', {},
          App.h('td', { class: 'nowrap' }, App.fmt.date(m.date)),
          App.h('td', {}, App.h('span', { class: `pill ${m.type === 'valorisation' ? '' : 'accent'}` }, m.type)),
          App.h('td', {}, m.ticker || '—'),
          App.h('td', { class: 'right num' }, m.quantite === null ? '—' : App.fmt.num(m.quantite, 6)),
          App.h('td', { class: 'right num' }, m.prix_unitaire === null ? '—' : App.fmt.montant(m.prix_unitaire)),
          App.h('td', { class: `right num ${m.montant < 0 ? 'neg' : ''}` }, App.fmt.montant(m.montant)),
          App.h('td', { class: 'right num' },
            m.frais ? App.fmt.montant(m.frais) : '—'),
          App.h('td', { class: 'right' }, App.h('button', {
            class: 'icon-btn',
            onclick: () => App.confirm('Supprimer ce mouvement ?', async () => {
              await App.api.del(`/api/movements/${m.id}`);
              App.toast('Mouvement supprimé', 'success');
              App.modal.close();
              await App.refreshAll();
            }),
          }, '×'))));
      }
    };
    rebuild();

    const isMarket = App.tabs.wealth.MARKET.includes(a.type);
    const form = App.h('form', { class: 'form-grid', onsubmit: (e) => e.preventDefault() },
      App.field('Date', App.dateField('date', { value: App.todayISO() })),
      // « Valorisation » a quitté ce menu. Le bouton « Valoriser » fait la même
      // chose sous un nom qui se comprend, avec l'explication qui va avec — et
      // proposer les deux revenait à demander de choisir entre deux mots pour
      // un seul geste. Les valorisations déjà enregistrées restent listées
      // au-dessus : c'est leur historique.
      App.field('Type', App.select('type', [
        ['versement', 'Versement / achat'],
        ['retrait', 'Retrait / vente'],
        // Frais de gestion, droits de garde : aucune transaction ne les porte,
        // ils sortent du produit tout seuls.
        ['frais', 'Frais prélevés'],
      ], 'versement')),
      App.field('Montant (€)', App.input('montant', { type: 'number', step: '0.01' })),
      isMarket ? App.field('Ticker / ISIN', App.input('ticker')) : null,
      isMarket ? App.field('Quantité', App.input('quantite', { type: 'number', step: '0.000001' })) : null,
      isMarket ? App.field('Prix unitaire (€)', App.input('prix_unitaire', { type: 'number', step: '0.0001' })) : null,
      App.field('Frais sur ce mouvement (€)', App.input('frais', {
        type: 'number', step: '0.01', placeholder: '0',
      }), { hint: 'Courtage ou commission payés en plus du montant' }),
      App.field('Note', App.input('note'), { full: true }));

    const add = async () => {
      const v = App.formValues(form);
      if (!v.montant && v.quantite && v.prix_unitaire) {
        v.montant = String(parseFloat(v.quantite) * parseFloat(v.prix_unitaire));
      }
      if (!v.montant) return App.invalide(form, 'montant', 'Indiquez un montant.');
      try {
        await App.api.post(`/api/assets/${a.id}/movements`, v);
        App.toast('Mouvement ajouté', 'success');
        App.modal.close();
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    return App.h('div', {},
      App.h('div', { class: 'table-wrap scroll-y' },
        App.h('table', { class: 'table' },
          App.h('thead', {}, App.h('tr', {},
            App.h('th', {}, 'Date'), App.h('th', {}, 'Type'), App.h('th', {}, 'Ticker'),
            App.h('th', { class: 'right' }, 'Quantité'),
            App.h('th', { class: 'right' }, 'Prix unit.'),
            App.h('th', { class: 'right' }, 'Montant'),
            App.h('th', { class: 'right' }, 'Frais'), App.h('th', {}))),
          tbody)),
      App.h('div', { class: 'section-title' }, 'Ajouter un mouvement'),
      form,
      // L'import de relevé de titres vivait ici ET sous les positions, pour le
      // même geste. Il ne reste que celui des positions, là où les lignes se
      // gèrent — cet onglet-ci raconte l'historique.
      App.h('div', { class: 'actions', style: 'margin-top:12px' },
        App.h('button', { class: 'btn primary', onclick: add }, 'Ajouter')));
  },

  renderBenchmark(host, res) {
    App.clear(host);
    if (!res.lignes.length) {
      host.append(App.h('p', { class: 'hint' },
        'Aucune ligne ne porte d’indice de référence.'));
      return;
    }
    for (const ligne of res.lignes) {
      if (ligne.erreur) {
        host.append(App.h('p', { class: 'hint' },
          `${ligne.ticker} : ${ligne.erreur}`));
        continue;
      }
      const canvasId = `bench-${ligne.ticker.replace(/[^a-zA-Z0-9]/g, '')}`;
      const rows = [
        ['Performance de la ligne', App.fmt.pct(ligne.perf_ligne, 2)],
        [`Performance de ${ligne.indice_label}`, App.fmt.pct(ligne.perf_indice, 2)],
        ['Écart', `${ligne.ecart > 0 ? '+' : ''}${App.fmt.pct(ligne.ecart, 2)}`],
      ];
      const list = App.metricList(rows);
      host.append(
        App.h('div', { class: 'section-title' }, `${ligne.symbole} vs ${ligne.indice_label}`),
        list,
        App.h('div', { class: 'chart-wrap' }, App.h('canvas', { id: canvasId })));
      // Le canvas doit être dans le DOM avant que Chart.js ne s'y accroche.
      setTimeout(() => App.chart(canvasId, {
        type: 'line',
        data: {
          labels: ligne.serie_ligne.map((p) => App.fmt.date(p.date)),
          datasets: [
            {
              label: ligne.symbole, data: ligne.serie_ligne.map((p) => p.valeur),
              borderColor: App.chartColors[0], borderWidth: 2,
              pointRadius: 0, tension: .25, fill: false,
            },
            {
              label: ligne.indice_label, data: ligne.serie_indice.map((p) => p.valeur),
              borderColor: App.chartColors[3], borderWidth: 1.5, borderDash: [5, 4],
              pointRadius: 0, tension: .25, fill: false,
            },
          ],
        },
        options: {
          interaction: { mode: 'index', intersect: false },
          scales: { x: { ticks: { maxTicksLimit: 8 } }, y: { title: { display: true, text: 'base 100' } } },
        },
      }), 0);
    }
  },

  panelProperty(data) {
    const p = data.immobilier;
    const rows = [
      ['Valeur du bien', App.fmt.montant(p.valeur)],
      ['Capital restant dû', App.fmt.montant(p.capital_restant)],
      ['Valeur nette (bien − dette)', App.fmt.montant(p.valeur_nette)],
      ['Loyers perçus (12 mois)', App.fmt.montant(p.loyers_12m)],
      ['Charges (12 mois)', App.fmt.montant(p.charges_12m)],
      ['Mensualités de prêt (12 mois)', App.fmt.montant(p.mensualites_12m)],
      ['dont intérêts et assurance', App.fmt.montant(p.interets_12m)],
      ['Cash-flow (12 mois)', App.fmt.montantSigne(p.cashflow_12m)],
      ['Rendement brut', p.rendement_brut_pct === null ? '—' : App.fmt.pct(p.rendement_brut_pct, 2)],
      ['Rendement net hors capital',
        p.rendement_hors_capital_pct === null ? '—' : App.fmt.pct(p.rendement_hors_capital_pct, 2)],
      ['Rendement après mensualités',
        p.rendement_net_pct === null ? '—' : App.fmt.pct(p.rendement_net_pct, 2)],
    ];
    const list = App.metricList(rows);
    const out = App.h('div', {}, list,
      App.note('Pourquoi deux rendements',
        App.h('p', {},
          'Le remboursement du capital n’est pas une charge : il éteint une '
          + 'dette et vous revient. Le soustraire fait paraître le bien moins '
          + 'rentable qu’il ne l’est.'),
        App.h('p', {},
          'Le rendement hors capital ne retient que les intérêts et '
          + 'l’assurance : c’est la performance du bien. Le rendement après '
          + 'mensualités, lui, dit ce qui sort réellement de votre poche.')));
    for (const loan of p.prets) {
      out.append(App.h('div', { class: 'section-title' }, `Prêt : ${loan.label || loan.type}`));
      out.append(App.tabs.wealth.loanBlock(loan));
    }
    if (!p.prets.length) {
      out.append(App.h('p', { class: 'hint', style: 'margin-top:12px' },
        'Aucun prêt rattaché à ce bien. Créez-le depuis « + Prêt » et sélectionnez ce bien.'));
    }
    return out;
  },

  loanBlock(loan) {
    const rows = [
      ['Mensualité (hors assurance)', App.fmt.montant(loan.mensualite)],
      ['Mensualité totale prélevée', App.fmt.montant(loan.mensualite_avec_assurance)],
      ['Capital restant dû', App.fmt.montant(loan.capital_restant)],
      ['Échéances payées', `${loan.echeances_payees} / ${loan.echeances_totales}`],
      ['Fin du prêt', App.fmt.date(loan.date_fin)],
      ['Intérêts déjà payés', App.fmt.montant(loan.interets_payes)],
      ['Intérêts totaux', App.fmt.montant(loan.interets_totaux)],
      ['Coût total du crédit', App.fmt.montant(loan.cout_total)],
    ];
    const list = App.metricList(rows);
    const tbody = App.h('tbody', {});
    for (const e of loan.echeancier || []) {
      tbody.append(App.h('tr', {},
        App.h('td', { class: 'right' }, e.n),
        App.h('td', { class: 'nowrap' }, App.fmt.date(e.date)),
        App.h('td', { class: 'right num' }, App.fmt.montant(e.mensualite)),
        App.h('td', { class: 'right num' }, App.fmt.montant(e.interets)),
        App.h('td', { class: 'right num' }, App.fmt.montant(e.capital)),
        App.h('td', { class: 'right num' }, App.fmt.montant(e.capital_restant))));
    }
    return App.h('div', {}, list,
      App.h('div', { class: 'section-title' }, 'Tableau d’amortissement'),
      App.h('div', { class: 'table-wrap scroll-y' },
        App.h('table', { class: 'table' },
          App.h('thead', {}, App.h('tr', {},
            App.h('th', { class: 'right' }, '#'), App.h('th', {}, 'Échéance'),
            App.h('th', { class: 'right' }, 'Mensualité'),
            App.h('th', { class: 'right' }, 'Intérêts'),
            App.h('th', { class: 'right' }, 'Capital'),
            App.h('th', { class: 'right' }, 'Restant dû'))),
          tbody)));
  },

  /* ---------- valorisation ---------- */
  openRevalue(asset) {
    const form = App.h('form', { class: 'form-grid', onsubmit: (e) => e.preventDefault() },
      App.field('Date de valorisation', App.dateField('date', { value: App.todayISO() })),
      App.field('Valeur totale (€)', App.input('valeur', {
        type: 'number', step: '0.01', value: asset.valeur_actuelle ?? '',
      })),
      App.field('Note', App.input('note'), { full: true }));

    const save = async () => {
      const v = App.formValues(form);
      if (!v.valeur) return App.invalide(form, 'valeur', 'Indiquez une valeur.');
      try {
        await App.api.post(`/api/assets/${asset.id}/valorisation`, v);
        App.modal.close();
        App.toast('Valorisation enregistrée', 'success');
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: `Valoriser — ${asset.label}`,
      body: App.h('div', {}, form,
        App.h('p', { class: 'hint', style: 'margin-top:12px' },
          'Une valorisation datée alimente la courbe de patrimoine. '
          + 'Répétez-la régulièrement (mensuellement par exemple) pour obtenir un historique réaliste.')),
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Enregistrer'),
      ],
    });
  },

  /* ---------- import de mouvements de titres ---------- */
  openMovementImport(asset) {
    const textarea = App.h('textarea', {
      rows: 10,
      placeholder: '… ou collez le relevé (date, ticker/ISIN, quantité, prix unitaire, montant)',
    });
    const analyse = async () => {
      try {
        const res = await App.api.post(`/api/assets/${asset.id}/movements/preview`,
          { text: textarea.value });
        App.tabs.wealth.showMovementPreview(asset, res);
      } catch (e) { App.toast(e.message, 'error'); }
    };
    // Même composant que pour les relevés bancaires : un relevé de titres
    // arrive dans les mêmes formats, et souvent en PDF.
    const depot = App.fileDrop({
      hint: 'CSV, TSV, TXT, ou PDF de votre courtier',
      onText: (text) => { textarea.value = text; analyse(); },
    });
    App.modal.open({
      title: `Importer des mouvements — ${asset.label}`,
      wide: true,
      garder: true,
      body: App.h('div', {},
        App.h('p', { class: 'hint' },
          'Objectif : récupérer quantité, prix unitaire et ticker de chaque achat pour '
          + 'calculer le PRU et le TRI réels. Colonnes détectées automatiquement.'),
        App.h('div', { style: 'margin-top:12px' }, depot),
        App.h('div', { class: 'field full', style: 'margin-top:14px' },
          App.h('label', {}, 'Ou coller le contenu'), textarea)),
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: analyse }, 'Analyser'),
      ],
    });
  },

  showMovementPreview(asset, res) {
    const lines = res.lignes;
    const tbody = App.h('tbody', {});
    lines.forEach((line) => {
      const check = App.h('input', { type: 'checkbox' });
      check.checked = !line.ignore;         // les doublons arrivent décochés
      check.addEventListener('change', () => { line.ignore = !check.checked; });
      tbody.append(App.h('tr', {},
        App.h('td', {}, check),
        App.h('td', { class: 'nowrap' }, App.fmt.date(line.date)),
        App.h('td', {}, line.ticker || '—'),
        App.h('td', {}, App.h('span', { class: 'pill accent' }, line.type)),
        App.h('td', { class: 'right num' }, line.quantite === null ? '—' : App.fmt.num(line.quantite, 6)),
        App.h('td', { class: 'right num' }, line.prix_unitaire === null ? '—' : App.fmt.montant(line.prix_unitaire)),
        App.h('td', { class: 'right num' }, line.montant === null ? '—' : App.fmt.montant(line.montant)),
        App.h('td', {}, line.doublon
          ? App.h('span', { class: 'pill warn' }, 'déjà importé') : '')));
    });

    const confirm = async () => {
      try {
        const out = await App.api.post(`/api/assets/${asset.id}/movements/confirm`, { lignes: lines });
        App.modal.close();
        App.toast(`${out.crees} mouvement(s) importé(s), ${out.ignorees} ignoré(s)`,
          'success');
        if (out.symboles_amorces.length) {
          App.toast(`Symbole à vérifier pour : ${out.symboles_amorces.join(', ')}`,
            'error', 7000);
        }
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: `Prévisualisation — ${asset.label}`,
      wide: true,
      garder: true,
      body: App.h('div', {},
        App.h('p', { class: 'hint' },
          `${res.total} ligne(s) lue(s), ${res.doublons} déjà présente(s) `
          + '(décochées). Les quantités détenues et le PRU se recalculent tout '
          + 'seuls à partir de ces mouvements.'),
        ...(res.avertissements || []).map((w) => App.h('p', { class: 'hint' }, `⚠ ${w}`)),
        res.tickers_sans_symbole && res.tickers_sans_symbole.length
          ? App.h('p', { class: 'callout', style: 'margin:12px 0' },
            `Sans correspondance de cotation : ${res.tickers_sans_symbole.join(', ')}. `
            + 'Le ticker du relevé sera repris tel quel — vérifiez-le ensuite dans '
            + 'les détails de la ligne, sinon elle restera non cotée.')
          : null,
        App.h('div', { class: 'table-wrap scroll-y' },
          App.h('table', { class: 'table' },
            App.h('thead', {}, App.h('tr', {},
              App.h('th', {}, '✓'), App.h('th', {}, 'Date'), App.h('th', {}, 'Ticker'),
              App.h('th', {}, 'Type'), App.h('th', { class: 'right' }, 'Quantité'),
              App.h('th', { class: 'right' }, 'Prix unit.'),
              App.h('th', { class: 'right' }, 'Montant'),
              App.h('th', {}))),
            tbody))),
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: confirm }, 'Importer'),
      ],
    });
  },

  /* ---------- prêts ---------- */
  openLiabilityForm(liab) {
    const isEdit = !!liab;
    const assets = [['', '— aucun —'],
      ...((App.state.assets || []).map((a) => [a.id, `${a.label} (${a.type})`]))];
    const form = App.h('form', { class: 'form-grid', onsubmit: (e) => e.preventDefault() },
      App.field('Type', App.select('type', App.state.meta.liability_types, liab ? liab.type : 'PretImmobilier')),
      App.field('Libellé', App.input('label', { value: (liab && liab.label) || '' })),
      App.field('Bien financé', App.select('asset_id', assets, liab ? liab.asset_id : ''),
        { hint: 'Lie le prêt à un actif pour le suivi immobilier' }),
      App.field('Montant emprunté (€)', App.input('montant_emprunte', {
        type: 'number', step: '0.01', value: liab ? liab.montant_emprunte : '', required: true,
      })),
      App.field('Taux annuel (%)', App.input('taux_annuel', {
        type: 'number', step: '0.001', value: liab ? liab.taux_annuel : '',
      })),
      App.field('Durée (mois)', App.input('duree_mois', {
        type: 'number', step: '1', value: liab ? liab.duree_mois : '',
      })),
      App.field('Date de début', App.dateField('date_debut', {
        value: (liab && liab.date_debut) || App.todayISO(),
      })),
      App.field('Assurance mensuelle (€)', App.input('assurance_mensuelle', {
        type: 'number', step: '0.01', value: liab ? liab.assurance_mensuelle : 0,
      })));

    const preview = App.h('p', { class: 'hint' });
    const updatePreview = () => {
      const v = App.formValues(form);
      const p = parseFloat(v.montant_emprunte);
      const t = parseFloat(v.taux_annuel) || 0;
      const n = parseInt(v.duree_mois, 10);
      if (!p || !n) { preview.textContent = ''; return; }
      const r = t / 12 / 100;
      const m = r === 0 ? p / n : (p * r) / (1 - (1 + r) ** (-n));
      const ins = parseFloat(v.assurance_mensuelle) || 0;
      preview.textContent = `Mensualité calculée : ${App.fmt.montant(m)}`
        + (ins ? ` + ${App.fmt.montant(ins)} d'assurance = ${App.fmt.montant(m + ins)}` : '')
        + ` — coût total ${App.fmt.montant(m * n + ins * n)}`;
    };
    form.addEventListener('input', updatePreview);
    setTimeout(updatePreview, 0);

    const save = async () => {
      const v = App.formValues(form);
      try {
        if (isEdit) await App.api.put(`/api/liabilities/${liab.id}`, v);
        else await App.api.post('/api/liabilities', v);
        App.modal.close();
        App.toast(isEdit ? 'Prêt modifié' : 'Prêt créé', 'success');
        await App.refreshAll();
      } catch (e) { App.toast(e.message, 'error'); }
    };

    App.modal.open({
      title: isEdit ? 'Modifier le prêt' : 'Nouveau prêt',
      body: App.h('div', {}, form,
        App.h('div', { style: 'margin-top:12px' }, preview),
        App.h('p', { class: 'hint' },
          'La mensualité et le capital restant dû ne se saisissent jamais : ils sont recalculés '
          + 'depuis le montant, le taux, la durée et la date de début.')),
      footer: [
        isEdit ? App.h('button', {
          class: 'btn danger',
          onclick: () => App.confirm('Supprimer ce prêt ?', async () => {
            await App.api.del(`/api/liabilities/${liab.id}`);
            App.toast('Prêt supprimé', 'success');
            await App.refreshAll();
          }),
        }, 'Supprimer') : null,
        App.h('button', { class: 'btn', onclick: () => App.modal.close() }, 'Annuler'),
        App.h('button', { class: 'btn primary', onclick: save }, 'Enregistrer'),
      ].filter(Boolean),
    });
  },

  async openLiabilityDetail(lid) {
    let loan;
    try { loan = await App.api.get(`/api/liabilities/${lid}`); }
    catch (e) { return App.toast(e.message, 'error'); }
    const body = App.h('div', {}, App.tabs.wealth.loanBlock(loan));
    if (loan.remboursements.length) {
      body.append(App.h('div', { class: 'section-title' }, 'Remboursements détectés'),
        App.tabs.wealth.txTable(loan.remboursements));
    }
    App.modal.open({
      title: `${loan.label || loan.type}`,
      wide: true,
      body,
      footer: [
        App.h('button', { class: 'btn', onclick: () => App.tabs.wealth.openLiabilityForm(loan) }, 'Modifier'),
        App.h('button', { class: 'btn primary', onclick: () => App.modal.close() }, 'Fermer'),
      ],
    });
  },
};
