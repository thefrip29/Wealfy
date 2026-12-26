/* Le verre liquide : un bord bombé qui dévie ce qui passe dessous.

   Le CSS sait flouter, pas réfracter. Chromium accepte en revanche un filtre
   SVG comme `backdrop-filter` : on lui donne une carte où chaque pixel dit de
   combien décaler l'image. Au centre, rien ; près du bord, de plus en plus,
   comme à travers une lentille. Ailleurs (WebKit), le flou du CSS suffit et
   rien de tout ceci ne s'exécute. */
App.verre = {
  possible: 'chrome' in window && CSS.supports('backdrop-filter', 'url(#a)'),
  numero: 0,

  /* `bord` : largeur de la lentille ; `force` : décalage maximal ; en pixels. */
  poser(n, { bord = 22, force = 46, flou = 5, teinte = '' } = {}) {
    if (!App.verre.possible || !n || n.dataset.verre) return;
    const id = `verre-${App.verre.numero += 1}`; const NS = 'http://www.w3.org/2000/svg';
    n.dataset.verre = id;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'verre-filtres'); svg.setAttribute('aria-hidden', 'true');
    document.body.append(svg);
    let taille = ''; let delai;
    const refaire = () => {
      const l = Math.round(n.offsetWidth); const h = Math.round(n.offsetHeight);
      if (l < 8 || h < 8 || taille === `${l} ${h}`) return;
      taille = `${l} ${h}`;
      const r = Math.min(parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0, l / 2, h / 2); const b = Math.min(bord, l / 2, h / 2);
      svg.innerHTML = `<filter id="${id}" x="0" y="0" width="${l}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
        <feImage href="${App.verre.carte(l, h, r, b)}" x="0" y="0" width="${l}" height="${h}" preserveAspectRatio="none" result="carte"/>
        <feGaussianBlur in="SourceGraphic" stdDeviation="${flou}" result="flou"/>
        <feDisplacementMap in="flou" in2="carte" scale="${force}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
      n.style.setProperty('--verre', `url(#${id}) ${teinte}`);
    };
    new ResizeObserver(() => { clearTimeout(delai); delai = setTimeout(refaire, taille ? 120 : 0); }).observe(n);
  },

  /* Rouge et vert : décalage en x et en y, 128 pour zéro. Demi-définition : la
     lentille est lisse, l'agrandissement ne se voit pas. */
  carte(l, h, r, bord) {
    const L = Math.ceil(l / 2); const H = Math.ceil(h / 2);
    const c = App.h('canvas', { width: L, height: H }); const x = c.getContext('2d'); const img = x.createImageData(L, H); const d = img.data;
    for (let j = 0; j < H; j += 1) for (let i = 0; i < L; i += 1) {
      // Distance au bord d'un rectangle arrondi, et sa direction.
      const px = i * 2 + 1 - l / 2; const py = j * 2 + 1 - h / 2;
      const qx = Math.abs(px) - (l / 2 - r); const qy = Math.abs(py) - (h / 2 - r);
      const coin = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)); const dist = r - coin - Math.min(Math.max(qx, qy), 0);
      let nx = 0; let ny = 0;
      if (qx > 0 && qy > 0) { nx = qx / coin; ny = qy / coin; } else if (qx > qy) nx = 1; else ny = 1;
      const t = Math.max(0, 1 - Math.max(0, dist) / bord); const m = t * t * 127;
      const o = (j * L + i) * 4;
      d[o] = 128 - Math.sign(px) * nx * m; d[o + 1] = 128 - Math.sign(py) * ny * m; d[o + 2] = 128; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL();
  },
};
