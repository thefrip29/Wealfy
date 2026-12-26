/* Formules écrites en LaTeX dans une note : `$\frac{a}{b}$` ou `$$ … $$`.

   On les traduit en MathML, que le moteur de la fenêtre sait dessiner seul :
   rien à télécharger. Seul le vocabulaire d'un cours est compris ; une
   commande inconnue s'affiche telle quelle, jamais une formule vide. */
(() => {
  const ESPACE = 'http://www.w3.org/1998/Math/MathML';
  const m = (nom, enfants = [], attributs = {}) => {
    const n = document.createElementNS(ESPACE, nom);
    Object.entries(attributs).forEach(([k, v]) => n.setAttribute(k, v));
    n.append(...[].concat(enfants)); return n;
  };
  const mots = (texte) => Object.fromEntries(texte.trim().split(/\s+/).map((x) => x.split(':')));
  const LETTRES = mots(`alpha:α beta:β gamma:γ delta:δ epsilon:ϵ varepsilon:ε zeta:ζ eta:η theta:θ kappa:κ lambda:λ mu:μ nu:ν xi:ξ pi:π rho:ρ
    sigma:σ tau:τ phi:ϕ varphi:φ chi:χ psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Sigma:Σ Phi:Φ Psi:Ψ Omega:Ω ell:ℓ infty:∞ partial:∂ nabla:∇`);
  const SIGNES = mots(`times:× cdot:· div:÷ pm:± mp:∓ le:≤ leq:≤ ge:≥ geq:≥ ne:≠ neq:≠ approx:≈ equiv:≡ sim:∼ propto:∝ to:→ rightarrow:→ leftarrow:←
    longrightarrow:⟶ Rightarrow:⇒ Longrightarrow:⟹ Leftrightarrow:⇔ in:∈ notin:∉ subset:⊂ cup:∪ cap:∩ forall:∀ exists:∃ mid:| dots:… ldots:… cdots:⋯
    vdots:⋮ checkmark:✓ circ:∘ langle:⟨ rangle:⟩ Vert:‖ vert:| sum:∑ prod:∏ int:∫ iint:∬ oint:∮`);
  const GRANDS = new Set(['sum', 'prod']);
  const FONCTIONS = new Set(['ln', 'log', 'exp', 'sin', 'cos', 'tan', 'tanh', 'min', 'max', 'lim', 'arg', 'det', 'sgn']);
  const ACCENTS = { dot: '˙', ddot: '¨', hat: '^', bar: '¯', overline: '¯', vec: '→', tilde: '~' };
  const BLANCS = { quad: '1em', qquad: '2em', ',': '.17em', ';': '.28em', ':': '.22em', '!': '0', ' ': '.3em' };

  function lire(source) {
    const jetons = source.match(/\\(?:[a-zA-Z]+|[\s\S])|[0-9]+(?:(?:\{,\}|[.,])[0-9]+)*|\s+|[\s\S]/g) || [];
    let i = 0;
    const blancs = () => { while (/^\s+$/.test(jetons[i] || '')) i += 1; };
    const groupe = () => {
      blancs();
      if (jetons[i] !== '{') return atome() || m('mrow');
      i += 1; const r = m('mrow', suite((j) => j === '}')); i += 1; return r;
    };
    // Le contenu de \text{…} est une phrase : ses espaces comptent.
    const brut = () => {
      blancs(); let t = ''; let fond = 0;
      if (jetons[i] !== '{') { t = jetons[i] || ''; i += 1; return t; }
      do {
        if (jetons[i] === '{') fond += 1; else if (jetons[i] === '}') fond -= 1; else t += jetons[i];
        i += 1;
      } while (fond && i < jetons.length);
      return t;
    };
    const borne = () => { blancs(); const j = jetons[i] || '.'; i += 1; const nu = j.replace('\\', ''); return nu === '.' ? '' : SIGNES[nu] || nu; };

    function tableau() {
      const genre = brut(); const rangs = [[]];
      if (genre === 'array') brut();
      while (i < jetons.length) {
        rangs.at(-1).push(m('mtd', suite((j) => j === '&' || j === '\\\\' || j === '\\end')));
        const j = jetons[i]; i += 1;
        if (j === '\\\\') rangs.push([]); else if (j === '\\end') { brut(); break; }
      }
      const cotes = { pmatrix: '()', bmatrix: '[]', cases: '{', vmatrix: '||' }[genre] || '';
      return m('mrow', [...(cotes[0] ? [m('mo', cotes[0])] : []), m('mtable', rangs.map((r) => m('mtr', r))), ...(cotes[1] ? [m('mo', cotes[1])] : [])]);
    }

    function commande(nom) {
      if (/^[dt]?frac$/.test(nom)) return m('mfrac', [groupe(), groupe()]);
      if (nom === 'sqrt') {
        blancs(); if (jetons[i] !== '[') return m('msqrt', groupe());
        i += 1; const racine = m('mrow', suite((j) => j === ']')); i += 1; return m('mroot', [groupe(), racine]);
      }
      if (nom === 'left') {
        const ouvre = borne(); const dedans = suite((j) => j === '\\right'); i += 1; const ferme = borne();
        return m('mrow', [m('mo', ouvre, { stretchy: 'true' }), ...dedans, m('mo', ferme, { stretchy: 'true' })]);
      }
      if (nom === 'begin') return tableau();
      if (/^(text|textbf|textit|mathrm|operatorname)$/.test(nom)) return m('mtext', brut());
      if (/^(mathbf|mathit|mathcal|mathbb|boldsymbol|boxed)$/.test(nom)) return nom === 'boxed' ? m('mrow', groupe(), { class: 'encadre' }) : groupe();
      if (ACCENTS[nom]) return m('mover', [groupe(), m('mo', ACCENTS[nom], { stretchy: 'false' })], { accent: 'true' });
      if (nom in BLANCS) return m('mspace', [], { width: BLANCS[nom] });
      if (LETTRES[nom]) return m('mi', LETTRES[nom]);
      if (SIGNES[nom]) return m('mo', SIGNES[nom]);
      if (FONCTIONS.has(nom)) return m('mi', nom);
      if (/^(displaystyle|textstyle|limits|nolimits|big|Big|bigg|Bigg)$/.test(nom)) return null;
      return m('mtext', /^[a-zA-Z]/.test(nom) ? `\\${nom}` : nom);
    }

    function atome() {
      const j = jetons[i];
      if (j === undefined) return null;
      if (j === '{') return groupe();
      i += 1;
      if (/^\s+$/.test(j)) return null;
      if (j[0] === '\\') { const n = commande(j.slice(1)); if (n && GRANDS.has(j.slice(1))) n.grand = true; return n; }
      if (/^\d/.test(j)) return m('mn', j.replace('{,}', ','));
      if (/^\p{L}$/u.test(j)) return m('mi', j);
      return m('mo', j === '-' ? '−' : j === "'" ? '′' : j);
    }

    function suite(fin) {
      const sortie = [];
      while (i < jetons.length && !fin(jetons[i])) {
        const avant = i; let n = atome();
        if (n) {
          let bas = null; let haut = null;
          for (blancs(); (jetons[i] === '_' && !bas) || (jetons[i] === '^' && !haut); blancs()) {
            const sens = jetons[i]; i += 1; if (sens === '_') bas = groupe(); else haut = groupe();
          }
          const [seulBas, seulHaut, deux] = n.grand ? ['munder', 'mover', 'munderover'] : ['msub', 'msup', 'msubsup'];
          if (bas && haut) n = m(deux, [n, bas, haut]); else if (bas) n = m(seulBas, [n, bas]); else if (haut) n = m(seulHaut, [n, haut]);
          sortie.push(n);
        }
        if (i === avant) i += 1;      // jamais de surplace sur une saisie bancale
      }
      return sortie;
    }
    return suite(() => false);
  }

  App.formule = (source, large) => m('math', m('mrow', lire(source.trim())), { display: large ? 'block' : 'inline', class: large ? 'formule large' : 'formule' });
})();
