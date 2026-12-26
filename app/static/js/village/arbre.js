/* L'arborescence, la même partout : atelier, dossiers de santé, papiers, cours.

   Un dossier se lit à son ouverture seulement, et reste ouvert quand la page se
   redessine ou qu'on revient plus tard. */
App.arbre = {
  ouverts: new Set(JSON.parse(localStorage.getItem('village-arbre') || '[]')),

  retenir(cle, ouvert) {
    const A = App.arbre; A.ouverts[ouvert ? 'add' : 'delete'](cle);
    try { localStorage.setItem('village-arbre', JSON.stringify([...A.ouverts].slice(-200))); } catch (e) { /* stockage plein : tant pis pour la mémoire des dossiers */ }
  },

  /* `enfants` : une liste, ou une fonction (asynchrone si besoin) qui la rend.
     `actions` : des boutons, montrés au survol. `deposer` : reçoit les fichiers
     lâchés sur le dossier. */
  dossier({ cle, nom, icone, infos, actions = [], enfants, teinte, ouvert, deposer, classe = '' }) {
    const A = App.arbre; const hote = App.h('div', { class: 'arbre-contenu' }); let lu = false;
    const image = App.h('span', { class: 'arbre-icone' }, App.icone(icone || 'dossier'));
    const tete = App.h('summary', {}, App.icone('chevron'), image, App.h('span', { class: 'arbre-nom' }, nom),
      actions.length ? App.h('span', { class: 'arbre-actions' }, actions) : null, infos ? App.h('span', { class: 'arbre-infos' }, infos) : null);
    const d = App.h('details', { class: `arbre ${classe}`, style: teinte === undefined ? null : App.teinte(teinte) }, tete, hote);
    const remplir = async () => {
      if (!icone) image.replaceChildren(App.icone(d.open ? 'dossier_ouvert' : 'dossier'));
      if (lu || !d.open) return;
      lu = true;
      try {
        let liste = typeof enfants === 'function' ? enfants() : enfants;
        if (liste instanceof Promise) { hote.textContent = 'Lecture…'; liste = await liste; }
        App.clear(hote); hote.append(...liste.filter(Boolean));
      } catch (e) { lu = false; hote.textContent = e.message; }
    };
    d.addEventListener('toggle', () => { if (d.isConnected) A.retenir(cle, d.open); remplir(); });
    if (ouvert || A.ouverts.has(cle)) { d.open = true; remplir(); }
    if (deposer) {
      for (const n of ['dragover', 'dragenter']) d.addEventListener(n, (e) => { e.preventDefault(); e.stopPropagation(); d.classList.add('survol'); });
      d.addEventListener('dragleave', (e) => { if (!d.contains(e.relatedTarget)) d.classList.remove('survol'); });
      d.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); d.classList.remove('survol'); if (e.dataTransfer.files.length) deposer([...e.dataTransfer.files]); });
    }
    return d;
  },

  /* Une feuille : `faire` à la souris comme au clavier, ou `href` pour le web. */
  feuille({ nom, icone, infos, faire, href, titre, etat, actions = [] }) {
    const dedans = [App.h('span', { class: 'arbre-icone' }, App.icone(icone)), App.h('span', { class: 'arbre-nom' }, nom), etat || null, infos ? App.h('span', { class: 'arbre-infos' }, infos) : null];
    const corps = href ? App.h('a', { class: 'arbre-feuille', href, target: '_blank', rel: 'noreferrer noopener', title: titre || href }, dedans)
      : App.h('button', { class: 'arbre-feuille', title: titre || nom, onclick: faire }, dedans);
    return actions.length ? App.h('div', { class: 'arbre-ligne' }, corps, App.h('span', { class: 'arbre-actions' }, actions)) : corps;
  },

  /* Un bouton posé dans un en-tête de dossier ne doit pas le replier. */
  action: (nom, faire) => App.h('button', { class: 'lien-discret', onclick: (e) => { e.preventDefault(); e.stopPropagation(); faire(); } }, nom),

  vide: (texte) => App.h('p', { class: 'arbre-vide' }, texte),

  FICHIERS: {
    f_pdf: 'pdf', f_image: 'png jpg jpeg webp gif bmp tif tiff svg heic arw psd ai', f_video: 'mp4 mov mkv avi prproj', f_son: 'mp3 m4a wav opus flac',
    f_tableau: 'xlsx xls csv ods', f_diapo: 'pptx ppsx odp', f_3d: 'sldprt sldasm slddrw step stp stl 3mf igs iges catpart catproduct f3d obj', f_zip: 'zip 7z rar gz',
    f_code: 'py js ts html css json ipynb sh bat ps1 c cpp h ino m sql yml yaml toml', f_texte: 'txt md docx doc odt tex rtf',
  },
  iconeDe(extension) { return (Object.entries(App.arbre.FICHIERS).find(([, l]) => l.split(' ').includes(String(extension).toLowerCase())) || ['fichier'])[0]; },
};
