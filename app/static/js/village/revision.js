/* Une séance de révision, en plein écran. Tout se fait au clavier : Espace
   retourne la carte, 1 à 4 répondent, Z revient en arrière. */
App.revision = {
  ouverte: false,
  REPONSES: [[1, 'Oublié'], [2, 'Difficile'], [3, 'Bien'], [4, 'Facile']],

  async ouvrir(matiere) {
    const R = App.revision; let file;
    try { file = await App.api.get(`/api/ecole/revision${matiere ? `?matiere=${matiere}` : ''}`); } catch (e) { App.toast(e.message, 'error'); return; }
    if (!file.length) { App.toast('Rien à réviser pour l’instant.', 'info'); return; }
    Object.assign(R, { ouverte: true, file, faites: [], retournee: false, debut: Date.now(), matiere, bilan: { 1: 0, 2: 0, 3: 0, 4: 0 } });
    R.hote = App.h('div', { class: 'revision', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Révision', tabindex: '-1' });
    document.body.append(R.hote);
    document.addEventListener('keydown', R.touche, true);
    R.peindre();
    R.hote.focus();
  },

  async fermer() {
    const R = App.revision;
    if (!R.ouverte) return;
    R.ouverte = false;
    document.removeEventListener('keydown', R.touche, true);
    R.hote.remove();
    // Le temps de révision est du temps d'étude, s'il ressemble à une séance.
    const minutes = Math.min(120, (Date.now() - R.debut) / 60000);
    if (R.faites.length && minutes >= 1 && !App.minuteur.lire()) {
      await App.api.post('/api/seances', { genre: 'etude', minutes: Math.round(minutes * 10) / 10, libelle: 'Révision', matiere_id: R.matiere || null }).catch(() => {});
    }
    App.interieur.rafraichir();
  },

  touche(e) {
    const R = App.revision;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const n = Number(e.key);
    if (e.key === 'Escape') R.fermer();
    else if (e.key === 'z' || e.key === 'Z') R.annuler();
    else if (R.file.length && !R.retournee && (e.key === ' ' || e.key === 'Enter')) R.retourner();
    else if (R.retournee && n >= 1 && n <= 4) R.repondre(n);
    else if (R.retournee && (e.key === ' ' || e.key === 'Enter')) R.repondre(3);
    else if (e.key === 'Tab') return;
    e.preventDefault(); e.stopPropagation();
  },

  retourner() { App.revision.retournee = true; App.revision.peindre(); },

  async repondre(n) {
    const R = App.revision;
    if (R.envoi) return;
    R.envoi = true;
    const carte = R.file[0];
    try {
      const apres = await App.api.post(`/api/ecole/revision/${carte.id}`, { reponse: n });
      R.file.shift();
      R.faites.push({ carte, n });
      R.bilan[n] += 1;
      // Oubliée : elle revient dans la séance, quelques cartes plus loin.
      if (n === 1) R.file.splice(Math.min(R.file.length, 4), 0, apres);
      R.retournee = false;
      R.peindre();
    } catch (e) { App.toast(e.message, 'error', 6000); } finally { R.envoi = false; }
  },

  async annuler() {
    const R = App.revision; const derniere = R.faites[R.faites.length - 1];
    if (!derniere || R.envoi) return;
    R.envoi = true;
    try {
      const carte = await App.api.del(`/api/ecole/revision/${derniere.carte.id}`);
      R.faites.pop(); R.bilan[derniere.n] -= 1;
      if (derniere.n === 1) R.file.splice(R.file.findIndex((c) => c.id === carte.id), 1);
      R.file.unshift(carte); R.retournee = false; R.peindre();
    } catch (e) { App.toast(e.message, 'error', 6000); } finally { R.envoi = false; }
  },

  delai(j) { return j <= 0 ? 'cette séance' : j < 31 ? App.pluriel(j, 'jour') : j < 365 ? `${Math.round(j / 30.4)} mois` : `${App.fmt.num(j / 365, 1)} an${j >= 730 ? 's' : ''}`; },

  peindre() {
    const R = App.revision; const carte = R.file[0];
    App.clear(R.hote);
    const total = R.faites.length + R.file.length;
    R.hote.append(App.h('div', { class: 'revision-tete' },
      App.h('button', { class: 'btn', onclick: R.fermer }, carte ? 'Arrêter' : 'Fermer'),
      App.h('div', { class: 'revision-barre', role: 'progressbar', 'aria-valuenow': R.faites.length, 'aria-valuemax': total }, App.h('i', { style: `width:${(R.faites.length / total) * 100}%` })),
      App.h('span', { class: 'hint' }, carte ? `${R.file.length} restantes`.replace(/^1 restantes/, '1 restante') : ''),
      App.h('button', { class: 'btn', disabled: !R.faites.length, onclick: R.annuler, title: 'Touche Z' }, 'Annuler')));
    if (!carte) { R.fin(); return; }
    R.hote.append(App.h('div', { class: `revision-carte${R.retournee ? ' retournee' : ''}`, style: App.teinte(carte.couleur), onclick: () => { if (!R.retournee) R.retourner(); } },
      App.h('div', { class: 'revision-matiere' }, carte.matiere || 'Sans matière', carte.nouvelle ? App.h('span', { class: 'pill accent' }, 'Nouvelle') : null),
      App.h('div', { class: 'revision-recto' }, App.markdown(carte.recto)),
      R.retournee ? App.h('div', { class: 'revision-verso' }, App.markdown(carte.verso)) : null));
    R.hote.append(App.h('div', { class: 'revision-pied' }, R.retournee
      ? R.REPONSES.map(([n, nom]) => App.h('button', { class: `reponse r${n}`, onclick: () => R.repondre(n) },
        App.h('span', {}, nom), App.h('small', {}, R.delai(carte.delais[n])), App.h('kbd', {}, String(n))))
      : App.h('button', { class: 'btn primary big', onclick: R.retourner }, 'Voir la réponse', App.h('kbd', {}, 'Espace'))));
  },

  fin() {
    const R = App.revision; const n = R.faites.length;
    const su = n - R.bilan[1];
    R.hote.append(App.h('div', { class: 'revision-fin' }, App.anneau(su / n, `${Math.round((su / n) * 100)} %`, { taille: 132 }),
      App.h('h2', {}, 'Séance terminée'),
      App.h('p', { class: 'hint' }, `${App.pluriel(n, 'réponse')}, dont ${R.bilan[1] ? App.pluriel(R.bilan[1], 'oubli') : 'aucun oubli'}.`),
      App.h('button', { class: 'btn primary', onclick: R.fermer }, 'Terminer')));
  },
};
