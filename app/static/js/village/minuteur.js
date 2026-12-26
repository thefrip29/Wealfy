/* Le minuteur : une session de travail, reliée à un projet ou à un cours.

   Il ne compte pas les secondes, il retient une HEURE de départ. Changer de
   bâtiment, recharger la page ou fermer l'application ne lui fait donc rien
   perdre. Le temps passé est enregistré à la fin, et compte pour le projet
   ou la matière. */
App.minuteur = {
  CLE: 'wealfy-minuteur',
  DUREES: [[25, '25 min'], [50, '50 min'], [0, 'Libre']],
  MINIMUM: 1,          // en dessous d'une minute, ce n'était pas une session
  MAXIMUM: 240,        // au-delà, on a oublié de l'arrêter

  lire() { try { return JSON.parse(localStorage.getItem(App.minuteur.CLE)); } catch (e) { return null; } },
  poser(etat) {
    if (etat) localStorage.setItem(App.minuteur.CLE, JSON.stringify(etat)); else localStorage.removeItem(App.minuteur.CLE);
    App.minuteur.battre();
  },

  /* `quoi` : { genre, libelle, projet_id, matiere_id, ressource_id }. */
  lancer(quoi, duree = 25) {
    if (App.minuteur.lire()) { App.toast('Une session est déjà en cours.', 'info'); return; }
    App.minuteur.poser({ quoi, duree, jour: App.todayISO(), debut: Date.now(), acquis: 0 });
  },

  ecoule(e) { return (e.acquis + (e.debut ? Date.now() - e.debut : 0)) / 60000; },

  pause() {
    const e = App.minuteur.lire();
    if (!e) return;
    App.minuteur.poser(e.debut ? { ...e, acquis: e.acquis + Date.now() - e.debut, debut: null } : { ...e, debut: Date.now() });
  },

  async finir(minutes) {
    const e = App.minuteur.lire();
    if (!e || App.minuteur.envoi) return;
    const m = Math.min(App.minuteur.MAXIMUM, Math.round((minutes ?? App.minuteur.ecoule(e)) * 10) / 10);
    if (m < App.minuteur.MINIMUM) { App.minuteur.poser(null); App.toast('Session trop courte, rien n’est enregistré.', 'info'); return; }
    App.minuteur.envoi = true;
    try {
      await App.api.post('/api/seances', { ...e.quoi, date: e.jour, minutes: m });
      App.minuteur.poser(null);
      App.toast(`${App.duree(m)} enregistrées${e.quoi.libelle ? ` : ${e.quoi.libelle}` : ''}.`, 'success', 5000);
      if (App.interieur.LIEUX[App.lieux.courant] && App.el('#modal-backdrop').hidden) App.interieur.rafraichir();
    } catch (err) { App.toast(err.message, 'error', 6000); } finally { App.minuteur.envoi = false; }
  },

  /* Deux notes douces, sans fichier son. */
  sonner() {
    try {
      const ctx = new AudioContext();
      [[660, 0], [880, 0.22]].forEach(([f, t]) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.7);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.75);
      });
    } catch (e) { /* pas de son : le message suffit */ }
  },

  battre() {
    const M = App.minuteur; const e = M.lire(); const hote = App.el('#minuteur');
    clearTimeout(M.prochain);
    hote.hidden = !e;
    if (!e) return;
    const m = M.ecoule(e);
    if (e.duree && m >= e.duree) { M.sonner(); M.finir(e.duree); return; }
    if (hote.dataset.cle !== String(!!e.debut) + e.quoi.libelle) {
      hote.dataset.cle = String(!!e.debut) + e.quoi.libelle;
      App.clear(hote);
      hote.append(App.h('span', { class: 'minuteur-temps' }), App.h('span', { class: 'minuteur-quoi' }, e.quoi.libelle || 'Session'),
        App.h('button', { class: 'btn small', onclick: M.pause }, e.debut ? 'Pause' : 'Reprendre'),
        App.h('button', { class: 'btn small', onclick: () => M.finir() }, 'Terminer'));
    }
    const s = Math.floor((e.duree ? e.duree - m : m) * 60 + (e.duree ? 0.999 : 0));
    App.el('.minuteur-temps', hote).textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    hote.style.setProperty('--part', `${e.duree ? Math.min(1, m / e.duree) * 100 : 100}%`);
    if (e.debut) M.prochain = setTimeout(M.battre, 500);
  },

  /* Trois durées, pour lancer une session d'un clic. */
  boutons(quoi) {
    return App.h('div', { class: 'co-actions' }, App.minuteur.DUREES.map(([d, nom]) => App.h('button', {
      class: 'btn small', onclick: () => App.minuteur.lancer(quoi(), d),
    }, nom)));
  },
};
