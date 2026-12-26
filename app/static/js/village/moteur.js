/* Moteur 3D du village : WebGL 2, sans bibliothèque.

   Il ne sait faire qu'une chose, du « low poly » à facettes : des triangles
   colorés, un soleil, une ombre portée, des lumières chaudes la nuit. C'est
   tout ce que la scène demande, et cela tient dans ce fichier plutôt que dans
   700 Ko de dépendance.

   Une pièce se dessine avec le même moteur : `piece` donne ses dimensions, et la
   lumière du ciel devient celle d'un intérieur.

   Repère : x vers la droite, y vers le haut, z vers le spectateur. Une unité
   vaut à peu près un mètre. Les matrices sont en colonnes, comme WebGL. */
const M3 = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c += 1) {
      for (let r = 0; r < 4; r += 1) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1]
          + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  },
  perspective(fov, ratio, pres, loin) {
    const f = 1 / Math.tan(fov / 2);
    const d = pres - loin;
    return new Float32Array([f / ratio, 0, 0, 0, 0, f, 0, 0,
      0, 0, (loin + pres) / d, -1, 0, 0, (2 * loin * pres) / d, 0]);
  },
  ortho(r, h, pres, loin) {
    return new Float32Array([1 / r, 0, 0, 0, 0, 1 / h, 0, 0,
      0, 0, -2 / (loin - pres), 0, 0, 0, -(loin + pres) / (loin - pres), 1]);
  },
  regard(oeil, cible) {
    const z = M3.unite([oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2]]);
    const x = M3.unite(M3.croix([0, 1, 0], z));
    const y = M3.croix(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -M3.point(x, oeil), -M3.point(y, oeil), -M3.point(z, oeil), 1]);
  },
  /* Translation, rotation autour de y puis de x, échelle. */
  pose(x, y, z, ry = 0, rx = 0, e = 1) {
    const cy = Math.cos(ry); const sy = Math.sin(ry);
    const cx = Math.cos(rx); const sx = Math.sin(rx);
    return new Float32Array([cy * e, 0, -sy * e, 0, sy * sx * e, cx * e, cy * sx * e, 0,
      sy * cx * e, -sx * e, cy * cx * e, 0, x, y, z, 1]);
  },
  inverse(m) {
    // Élimination de Gauss : appelée une fois par clic, la clarté l'emporte.
    const a = [];
    for (let r = 0; r < 4; r += 1) {
      a.push([m[r], m[4 + r], m[8 + r], m[12 + r], ...[0, 1, 2, 3].map((c) => (c === r ? 1 : 0))]);
    }
    for (let i = 0; i < 4; i += 1) {
      let p = i;
      for (let r = i + 1; r < 4; r += 1) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
      [a[i], a[p]] = [a[p], a[i]];
      const d = a[i][i];
      for (let c = 0; c < 8; c += 1) a[i][c] /= d;
      for (let r = 0; r < 4; r += 1) {
        if (r === i) continue;
        const f = a[r][i];
        for (let c = 0; c < 8; c += 1) a[r][c] -= f * a[i][c];
      }
    }
    const o = new Float32Array(16);
    for (let r = 0; r < 4; r += 1) for (let c = 0; c < 4; c += 1) o[c * 4 + r] = a[r][4 + c];
    return o;
  },
  appliquer(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [0, 1, 2].map((i) => (m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]) / w)
      .concat(w);
  },
  point: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  croix: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unite(a) { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); },
};

/* Hasard à graine : le village doit être le même à chaque visite. */
function hasard3D(graine) {
  let s = graine >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- géométrie ----------

   Chaque forme déclare ses faces et son centre. La normale est retournée
   d'elle-même vers l'extérieur : l'ordre des points n'a donc pas d'importance,
   et une face « à l'envers » est impossible. */
class Forme {
  constructor(graine = 1) {
    this.v = [];
    this.alea = hasard3D(graine);
    this.pile = [];
    this.t = { x: 0, y: 0, z: 0, c: 1, s: 0, e: 1 };
  }

  static couleur(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2);
  }

  /* Tout ce que `faire` dessine est déplacé, tourné, mis à l'échelle. */
  dans(x, y, z, rot, faire, e = 1) {
    this.pile.push(this.t);
    const p = this.placer([x, y, z]);
    const c = Math.cos(rot || 0); const s = Math.sin(rot || 0);
    this.t = {
      x: p[0], y: p[1], z: p[2], e: this.t.e * e,
      c: this.t.c * c - this.t.s * s, s: this.t.s * c + this.t.c * s,
    };
    faire(this);
    this.t = this.pile.pop();
    return this;
  }

  placer([x, y, z]) {
    const { t } = this;
    return [t.x + (x * t.c + z * t.s) * t.e, t.y + y * t.e, t.z + (-x * t.s + z * t.c) * t.e];
  }

  /* `lueur` : part de la couleur émise la nuit (fenêtre, lampe). */
  face(points, couleur, centre, lueur = 0, ton = null) {
    const p = points.map((q) => this.placer(q));
    const c = this.placer(centre);
    const u = [0, 1, 2].map((i) => p[1][i] - p[0][i]);
    const w = [0, 1, 2].map((i) => p[p.length - 1][i] - p[0][i]);
    let n = M3.unite(M3.croix(u, w));
    const m = [0, 1, 2].map((i) => p.reduce((a, q) => a + q[i], 0) / p.length - c[i]);
    if (M3.point(n, m) < 0) n = n.map((v) => -v);
    const k = ton === null ? 0.96 + this.alea() * 0.08 : ton;
    const [r, g, b] = Forme.couleur(couleur).map((v) => v * k);
    for (let i = 1; i < p.length - 1; i += 1) {
      for (const q of [p[0], p[i], p[i + 1]]) this.v.push(...q, ...n, r, g, b, lueur);
    }
    return this;
  }

  /* Boîte posée sur y, centrée en x et z. */
  boite(x, y, z, l, h, p, couleur, lueur = 0) {
    const a = l / 2; const b = p / 2; const c = [x, y + h / 2, z];
    const ton = 0.97 + this.alea() * 0.06;
    const f = (pts) => this.face(pts.map(([i, j, k]) => [x + i * a, y + j * h, z + k * b]), couleur, c, lueur, ton);
    f([[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]]);
    f([[-1, 0, -1], [1, 0, -1], [1, 1, -1], [-1, 1, -1]]);
    f([[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]]);
    f([[1, 0, -1], [1, 0, 1], [1, 1, 1], [1, 1, -1]]);
    f([[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]);
    f([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]);
    return this;
  }

  /* Toit à deux pans, faîte le long de x ; `pignon` colore les triangles. */
  toit(x, y, z, l, h, p, couleur, pignon) {
    const a = l / 2; const b = p / 2; const c = [x, y + h * 0.3, z];
    const P = (i, j, k) => [x + i * a, y + j * h, z + k * b];
    this.face([P(-1, 0, 1), P(1, 0, 1), P(1, 1, 0), P(-1, 1, 0)], couleur, c);
    this.face([P(-1, 0, -1), P(1, 0, -1), P(1, 1, 0), P(-1, 1, 0)], couleur, c);
    this.face([P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 0)], pignon || couleur, c);
    this.face([P(1, 0, -1), P(1, 0, 1), P(1, 1, 0)], pignon || couleur, c);
    this.face([P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1)], couleur, c);
    return this;
  }

  /* Tronc de cône vertical ; r2 = 0 donne un cône. */
  cylindre(x, y, z, r1, r2, h, n, couleur, lueur = 0) {
    const c = [x, y + h * 0.4, z];
    const P = (i, r, dy) => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return [x + Math.cos(a) * r, y + dy, z + Math.sin(a) * r];
    };
    const haut = [];
    for (let i = 0; i < n; i += 1) {
      if (r2 > 0) this.face([P(i, r1, 0), P(i + 1, r1, 0), P(i + 1, r2, h), P(i, r2, h)], couleur, c, lueur);
      else this.face([P(i, r1, 0), P(i + 1, r1, 0), [x, y + h, z]], couleur, c, lueur);
      haut.push(P(i, r2, h));
    }
    if (r2 > 0) this.face(haut, couleur, c, lueur);
    return this;
  }

  /* Disque épais, debout, tourné vers z : enseigne, roue, rosace. */
  medaillon(x, y, z, r, ep, n, couleur, lueur = 0) {
    const P = (i, dz) => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + dz];
    };
    const face = [];
    for (let i = 0; i < n; i += 1) {
      this.face([P(i, 0), P(i + 1, 0), P(i + 1, ep), P(i, ep)], couleur, [x, y, z + ep / 2], lueur);
      face.push(P(i, ep));
    }
    this.face(face, couleur, [x, y, z], lueur, 1);
    return this;
  }

  /* Ellipsoïde à facettes, légèrement bosselé : feuillage, rocher, tête. */
  boule(x, y, z, rx, ry, rz, couleur, { n = 8, m = 5, bosse = 0, lueur = 0, bas = 0 } = {}) {
    const g = [];
    for (let j = 0; j <= m; j += 1) {
      const t = (j / m) * Math.PI * (1 - bas);
      const rang = [];
      const pole = j === 0 || (j === m && !bas);
      const q0 = 1 + (this.alea() - 0.5) * bosse;
      for (let i = 0; i < n; i += 1) {
        const a = ((i + (j % 2) / 2) / n) * Math.PI * 2;
        const q = pole ? q0 : 1 + (this.alea() - 0.5) * bosse;
        rang.push([x + Math.sin(t) * Math.cos(a) * rx * q, y + Math.cos(t) * ry * q,
          z + Math.sin(t) * Math.sin(a) * rz * q]);
      }
      g.push(rang);
    }
    for (let j = 0; j < m; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const k = (i + 1) % n;
        const [a, b] = [g[j], g[j + 1]];
        if (j % 2) {
          if (j > 0) this.face([a[i], a[k], b[k]], couleur, [x, y, z], lueur);
          this.face([a[i], b[k], b[i]], couleur, [x, y, z], lueur);
        } else {
          if (j > 0) this.face([a[i], a[k], b[i]], couleur, [x, y, z], lueur);
          this.face([a[k], b[k], b[i]], couleur, [x, y, z], lueur);
        }
      }
    }
    return this;
  }

  /* Disque au sol, en parts alternées si deux couleurs sont données. */
  disque(x, y, z, r, n, couleur, autre, r0 = 0) {
    for (let i = 0; i < n; i += 1) {
      const P = (k, q) => { const a = (k / n) * Math.PI * 2; return [x + Math.cos(a) * q, y, z + Math.sin(a) * q]; };
      const pts = r0 ? [P(i, r0), P(i + 1, r0), P(i + 1, r), P(i, r)] : [[x, y, z], P(i, r), P(i + 1, r)];
      this.face(pts, autre && i % 2 ? autre : couleur, [x, y - 1, z]);
    }
    return this;
  }

  /* Chemin plat suivant des points [x, z]. */
  chemin(points, largeur, y, couleur) {
    const bords = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)]; const b = points[Math.min(points.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l; const nz = (b[0] - a[0]) / l;
      const k = (largeur / 2) * (0.94 + this.alea() * 0.12);
      return [[p[0] + nx * k, y, p[1] + nz * k], [p[0] - nx * k, y, p[1] - nz * k]];
    });
    for (let i = 0; i < bords.length - 1; i += 1) {
      this.face([bords[i][0], bords[i][1], bords[i + 1][1], bords[i + 1][0]], couleur,
        [points[i][0], y - 1, points[i][1]]);
    }
    return this;
  }
}

/* ---------- rendu ---------- */
const LAMPES_MAX = 10;

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol;
uniform mat4 uVP, uModele, uOmbreVP; uniform float uTemps, uEau;
out vec3 vPos, vNor; out vec4 vCol, vOmbre;
void main() {
  vec4 p = uModele * vec4(aPos, 1.0);
  p.y += uEau * 0.05 * sin(p.x * 1.7 + uTemps * 1.6) * cos(p.z * 1.4 + uTemps * 1.2);
  vPos = p.xyz; vNor = mat3(uModele) * aNor; vCol = aCol;
  vOmbre = uOmbreVP * p; gl_Position = uVP * p;
}`;

const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos, vNor; in vec4 vCol, vOmbre;
uniform sampler2DShadow uCarte; uniform vec3 uSoleil, uCentre, uOeil, uTeinte;
uniform float uNuit, uOmbres, uEau, uTemps, uLueur, uPlat;
uniform vec3 uPiece; uniform vec3 uLampes[${LAMPES_MAX}]; uniform int uNbLampes;
out vec4 sortie;
float ombre(vec3 n) {
  if (uOmbres < 0.5) return 1.0;
  vec3 c = vOmbre.xyz * 0.5 + 0.5;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  float biais = 0.0009 + 0.0022 * (1.0 - max(dot(n, uSoleil), 0.0)), s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
    s += texture(uCarte, vec3(c.xy + vec2(i, j) / 2048.0, c.z - biais));
  vec2 b = smoothstep(vec2(0.5), vec2(0.42), abs(c.xy - 0.5));
  return mix(1.0, s / 9.0, b.x * b.y);
}
void main() {
  if (uPlat > 0.5) { sortie = vec4(uTeinte, 0.38); return; }
  vec3 n = normalize(vNor), base = vCol.rgb * uTeinte;
  vec3 v = normalize(uOeil - vPos);
  if (uEau > 0.5) n = normalize(vec3(0.10 * sin(vPos.x * 3.1 + uTemps * 1.8), 1.0, 0.10 * cos(vPos.z * 2.7 + uTemps * 1.5)));
  float jour = 1.0 - uNuit, d = max(dot(n, uSoleil), 0.0) * ombre(n);
  vec3 ciel = mix(vec3(0.50, 0.62, 0.80), vec3(0.055, 0.075, 0.17), uNuit);
  vec3 sol = mix(vec3(0.34, 0.31, 0.24), vec3(0.03, 0.035, 0.06), uNuit);
  vec3 astre = mix(vec3(1.60, 1.38, 1.08), vec3(0.15, 0.20, 0.36), uNuit);
  /* Dedans, le ciel ne vient que par les fenêtres : les murs renvoient le reste. */
  bool dedans = uPiece.x > 0.0;
  if (dedans) {
    ciel = mix(vec3(0.72, 0.70, 0.69), vec3(0.150, 0.125, 0.135), uNuit);
    sol = mix(vec3(0.55, 0.50, 0.45), vec3(0.090, 0.066, 0.060), uNuit);
    astre *= mix(1.25, 0.8, uNuit);
  }
  vec3 lum = mix(sol, ciel, n.y * 0.5 + 0.5) + astre * d;
  /* Un peu de noir au pied des murs : les volumes se posent au lieu de flotter. */
  if (n.y < 0.9) lum *= mix(0.74, 1.0, smoothstep(0.0, 1.6, vPos.y));
  if (dedans) {
    vec3 mur = vec3(uPiece.x - abs(vPos.x), min(vPos.y, uPiece.y - vPos.y), vPos.z - uPiece.z);
    vec3 creux = 1.0 - 0.34 * (1.0 - smoothstep(0.0, 1.7, mur)) * (1.0 - abs(n));
    lum *= creux.x * creux.y * creux.z;
  }
  float feu = dedans ? mix(0.16, 0.85, uNuit) : uNuit;
  if (feu > 0.01) for (int i = 0; i < uNbLampes; i++) {
    vec3 l = uLampes[i] - vPos; float q = dot(l, l);
    lum += vec3(1.75, 1.02, 0.42) * feu * (0.35 + 0.65 * max(dot(n, normalize(l)), 0.0)) * 3.4 / (3.0 + q);
  }
  vec3 c = base * lum;
  if (uEau > 0.5) c += pow(max(dot(reflect(-uSoleil, n), v), 0.0), 60.0) * mix(1.1, 0.5, uNuit);
  c += base * (vCol.a * mix(0.10, 2.3, uNuit) + uLueur);
  float f = smoothstep(42.0, 92.0, length(vPos.xz - uCentre.xz)) * (dedans ? 0.0 : 1.0);
  c = mix(c, mix(vec3(0.62, 0.78, 0.90), vec3(0.020, 0.028, 0.070), uNuit), f);
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  sortie = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const VS_OMBRE = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP, uModele;
void main() { gl_Position = uVP * uModele * vec4(aPos, 1.0); }`;
const FS_OMBRE = `#version 300 es
precision mediump float; void main() {}`;

const VS_CIEL = `#version 300 es
out vec2 vP; void main() { vP = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(vP, 0.9999, 1.0); }`;
const FS_CIEL = `#version 300 es
precision highp float; in vec2 vP; uniform float uNuit; uniform vec2 uTaille; uniform float uAngle; out vec4 sortie;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float y = vP.y * 0.5 + 0.5;
  vec3 c = mix(mix(vec3(0.82, 0.91, 0.96), vec3(0.42, 0.67, 0.93), y), mix(vec3(0.11, 0.14, 0.29), vec3(0.03, 0.04, 0.11), y), uNuit);
  vec2 g = floor((vP * uTaille * 0.5 + vec2(uAngle * uTaille.x * 0.4, 0.0)) / 7.0);
  c += step(0.9965, h(g)) * uNuit * (0.4 + 0.6 * h(g + 3.0));
  sortie = vec4(c, 1.0);
}`;

class Rendu3D {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 indisponible');
    this.gl = gl;
    this.canvas = canvas;
    this.prog = this.programme(VS, FS);
    this.progOmbre = this.programme(VS_OMBRE, FS_OMBRE);
    this.progCiel = this.programme(VS_CIEL, FS_CIEL);
    this.vide = gl.createVertexArray();
    this.nuit = 0;
    this.lampes = [];
    this.ombres = true;
    this.carteOmbre();
  }

  programme(vs, fs) {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i += 1) {
      const nom = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[nom] = gl.getUniformLocation(p, nom);
    }
    return { p, u };
  }

  carteOmbre() {
    const { gl } = this;
    this.texOmbre = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texOmbre);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.texOmbre, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  maillage(forme) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const tampon = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(forme.v), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([i, n, o]) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o);
    });
    gl.bindVertexArray(null);
    return { vao, tampon, n: forme.v.length / 10 };
  }

  liberer(m) { this.gl.deleteVertexArray(m.vao); this.gl.deleteBuffer(m.tampon); }

  /* `objets` : [{ m, pose, eau, teinte, lueur, sansOmbre, fantome }].
     `fantome` : se redessine en silhouette là où un mur le cache.
     `soleil` et `cadre` (demi-côté du carré qui reçoit des ombres) ont pour
     valeur celle du village ; `piece` : [demi-largeur, hauteur, z du fond]. */
  image(objets, { oeil, cible, fov, temps, angle, soleil, cadre = 42, piece = [0, 0, 0] }) {
    const { gl, canvas } = this;
    const VP = M3.mul(M3.perspective(fov, canvas.width / canvas.height, 0.5, 220), M3.regard(oeil, cible));
    this.VP = VP;
    const L = M3.unite(soleil || [-0.52 + 0.9 * this.nuit, 0.86, 0.56]);
    // Le cadre de l'ombre avance par crans d'un pixel : sinon le bord des
    // ombres scintille dès que la caméra bouge.
    const R = cadre; const pas = (R * 2) / 2048;
    const vueL = M3.regard([L[0] * 60, L[1] * 60, L[2] * 60], [0, 0, 0]);
    const c = M3.appliquer(vueL, [cible[0], 0, cible[2]]);
    vueL[12] -= Math.round(c[0] / pas) * pas;
    vueL[13] -= Math.round(c[1] / pas) * pas;
    const ombreVP = M3.mul(M3.ortho(R, R, 1, 130), vueL);

    const neutre = M3.pose(0, 0, 0);
    if (this.ombres) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, 2048, 2048);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.progOmbre.p);
      gl.uniformMatrix4fv(this.progOmbre.u.uVP, false, ombreVP);
      for (const o of objets) {
        if (o.eau || o.sansOmbre) continue;
        gl.uniformMatrix4fv(this.progOmbre.u.uModele, false, o.pose || neutre);
        gl.bindVertexArray(o.m.vao);
        gl.drawArrays(gl.TRIANGLES, 0, o.m.n);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.progCiel.p);
    gl.uniform1f(this.progCiel.u.uNuit, this.nuit);
    gl.uniform1f(this.progCiel.u.uAngle, angle);
    gl.uniform2f(this.progCiel.u.uTaille, canvas.width, canvas.height);
    gl.bindVertexArray(this.vide);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);

    const { p, u } = this.prog;
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texOmbre);
    gl.uniform1i(u.uCarte, 0);
    gl.uniformMatrix4fv(u.uVP, false, VP);
    gl.uniformMatrix4fv(u.uOmbreVP, false, ombreVP);
    gl.uniform3fv(u.uSoleil, L);
    gl.uniform3fv(u.uCentre, cible);
    gl.uniform3fv(u.uPiece, piece);
    gl.uniform3fv(u.uOeil, oeil);
    gl.uniform1f(u.uNuit, this.nuit);
    gl.uniform1f(u.uTemps, temps);
    gl.uniform1f(u.uOmbres, this.ombres ? 1 : 0);
    gl.uniform1i(u.uNbLampes, Math.min(LAMPES_MAX, this.lampes.length));
    if (this.lampes.length) gl.uniform3fv(u.uLampes, new Float32Array(this.lampes.slice(0, LAMPES_MAX).flat()));
    const tracer = (o) => {
      gl.uniformMatrix4fv(u.uModele, false, o.pose || neutre);
      gl.uniform1f(u.uEau, o.eau ? 1 : 0);
      gl.uniform1f(u.uLueur, o.lueur || 0);
      gl.uniform3fv(u.uTeinte, o.teinte || [1, 1, 1]);
      gl.bindVertexArray(o.m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, o.m.n);
    };
    gl.uniform1f(u.uPlat, 0);
    // Les fantômes passent après le décor : c'est sa profondeur qui dit où ils
    // sont cachés. Silhouette d'abord, vrai dessin ensuite.
    const fantomes = objets.filter((o) => o.fantome);
    for (const o of objets) if (!o.fantome) tracer(o);
    if (fantomes.length) {
      gl.uniform1f(u.uPlat, 1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthFunc(gl.GREATER); gl.depthMask(false);
      for (const o of fantomes) tracer({ ...o, teinte: [1, 1, 1] });
      gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
      gl.uniform1f(u.uPlat, 0);
      for (const o of fantomes) tracer(o);
    }
    gl.bindVertexArray(null);
  }

  /* Point de l'écran d'un point du monde, en pixels CSS. `null` : derrière. */
  projeter(p) {
    const q = M3.appliquer(this.VP, p);
    if (q[3] <= 0) return null;
    return [(q[0] * 0.5 + 0.5) * this.canvas.clientWidth, (0.5 - q[1] * 0.5) * this.canvas.clientHeight];
  }

  /* Rayon partant de l'œil sous un point de l'écran. */
  rayon(x, y) {
    const inv = M3.inverse(this.VP);
    const nx = (x / this.canvas.clientWidth) * 2 - 1; const ny = 1 - (y / this.canvas.clientHeight) * 2;
    const a = M3.appliquer(inv, [nx, ny, -1]); const b = M3.appliquer(inv, [nx, ny, 1]);
    return { o: a.slice(0, 3), d: M3.unite([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) };
  }
}
