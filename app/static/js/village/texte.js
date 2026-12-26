/* Texte écrit par l'utilisateur : Markdown à l'affichage, et français courant
   à la saisie d'une tâche. */

/* Markdown vers des nœuds du document, jamais vers du HTML : ce qu'on écrit
   dans une note ne peut pas devenir du code dans la page.
   `suivre(titre)` : clic sur un [[lien]]. */
App.markdown = function (texte, suivre) {
  const FORMES = [
    [/`([^`]+)`/, (m) => App.h('code', {}, m[1])],
    // Pas d'espace contre les signes : « 5 $ ou 10 $ » reste une phrase.
    [/\$\$(.+?)\$\$/, (m) => App.formule(m[1])],
    [/\$(?!\s)([^$]+?)(?<!\s)\$(?!\d)/, (m) => App.formule(m[1])],
    [/\[\[([^[\]|]+)(?:\|([^[\]]*))?\]\]/, (m) => App.h('button', { type: 'button', class: 'lien-note', onclick: () => suivre && suivre(m[1].trim()) }, m[2] || m[1])],
    [/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/, (m) => App.h('a', { href: m[2], target: '_blank', rel: 'noreferrer noopener' }, m[1])],
    [/(https?:\/\/[^\s<>)]+)/, (m) => App.h('a', { href: m[1], target: '_blank', rel: 'noreferrer noopener' }, m[1])],
    [/\*\*(.+?)\*\*/, (m) => App.h('strong', {}, enLigne(m[1]))],
    [/==(.+?)==/, (m) => App.h('mark', {}, enLigne(m[1]))],
    [/(?<![\w*])\*(?!\s)(.+?)\*(?!\w)/, (m) => App.h('em', {}, enLigne(m[1]))],
  ];
  function enLigne(t) {
    let premier = null; let faire = null;
    for (const [re, f] of FORMES) {
      const m = re.exec(t);
      if (m && (!premier || m.index < premier.index)) { premier = m; faire = f; }
    }
    if (!premier) return [t];
    return [t.slice(0, premier.index), faire(premier), ...enLigne(t.slice(premier.index + premier[0].length))].filter((x) => x !== '');
  }

  const hote = App.h('div', { class: 'markdown' });
  const lignes = texte.split('\n');
  for (let i = 0; i < lignes.length; i += 1) {
    const l = lignes[i]; let m;
    if (!l.trim()) continue;
    if (l.trimStart().startsWith('```')) {
      const bloc = [];
      for (i += 1; i < lignes.length && !lignes[i].trimStart().startsWith('```'); i += 1) bloc.push(lignes[i]);
      hote.append(App.h('pre', {}, bloc.join('\n')));
    } else if (l.trim().startsWith('$$')) {
      let bloc = l.trim().slice(2);
      while (!bloc.includes('$$') && i + 1 < lignes.length) { i += 1; bloc += `\n${lignes[i]}`; }
      const fin = bloc.indexOf('$$'); const reste = fin < 0 ? '' : bloc.slice(fin + 2).trim();
      hote.append(App.h('div', { class: 'md-formule' }, App.formule(fin < 0 ? bloc : bloc.slice(0, fin), true)));
      if (reste) hote.append(App.h('p', {}, enLigne(reste)));
    } else if (/^\s*\|/.test(l) && /^\s*\|[\s|:-]+$/.test(lignes[i + 1] || '')) {
      // Une barre dans une formule ou dans du code ne sépare pas deux colonnes.
      const cellules = (x) => (x.trim().replace(/^\||\|$/g, '').match(/(?:\$[^$]*\$|`[^`]*`|\\\||[^|])+|(?<=\|)(?=\|)/g) || []).map((c) => enLigne(c.replace(/\\\|/g, '|').trim()));
      const tete = cellules(l); const corps = [];
      for (i += 2; i < lignes.length && /^\s*\|/.test(lignes[i]); i += 1) corps.push(cellules(lignes[i]));
      i -= 1;
      hote.append(App.h('div', { class: 'md-tableau' }, App.h('table', {},
        App.h('thead', {}, App.h('tr', {}, tete.map((c) => App.h('th', {}, c)))),
        App.h('tbody', {}, corps.map((r) => App.h('tr', {}, r.map((c) => App.h('td', {}, c))))))));
    } else if ((m = /^(#{1,4})\s+(.*)/.exec(l))) hote.append(App.h(`h${m[1].length + 2}`, {}, enLigne(m[2])));
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) hote.append(App.h('hr'));
    else if ((m = /^\s*(?:[-*]\s+)?(\S.*?)\s+::\s+(\S.*)$/.exec(l))) {
      hote.append(App.h('div', { class: 'md-carte' }, App.h('span', {}, enLigne(m[1])), App.h('span', {}, enLigne(m[2]))));
    } else if (/^\s*>/.test(l)) {
      const bloc = [];
      for (; i < lignes.length && /^\s*>/.test(lignes[i]); i += 1) bloc.push(lignes[i].replace(/^\s*>\s?/, ''));
      i -= 1;
      hote.append(App.h('blockquote', {}, enLigne(bloc.join(' '))));
    } else if (/^\s*([-*]|\d+[.)])\s+/.test(l)) {
      const liste = App.h(/^\s*\d/.test(l) ? 'ol' : 'ul');
      for (; i < lignes.length && (m = /^(\s*)(?:[-*]|\d+[.)])\s+(.*)/.exec(lignes[i])) && !/\s::\s/.test(lignes[i]); i += 1) {
        const case_ = /^\[([ xX])\]\s+(.*)/.exec(m[2]);
        liste.append(App.h('li', { class: case_ ? `md-case${case_[1] === ' ' ? '' : ' fait'}` : '', style: `margin-left:${Math.min(4, Math.floor(m[1].length / 2)) * 18}px` }, enLigne(case_ ? case_[2] : m[2])));
      }
      i -= 1;
      hote.append(liste);
    } else {
      const bloc = [l];
      while (i + 1 < lignes.length && lignes[i + 1].trim() && !/^\s*([->#`|]|\*\s|\$\$|\d+[.)]\s)|\s::\s/.test(lignes[i + 1])) { i += 1; bloc.push(lignes[i]); }
      hote.append(App.h('p', {}, bloc.flatMap((x, k) => (k ? [App.h('br'), ...enLigne(x)] : enLigne(x)))));
    }
  }
  return hote;
};
