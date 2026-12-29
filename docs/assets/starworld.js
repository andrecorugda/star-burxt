// not-burxt: platform — the landing page's 3D story, drawn in the reader's browser over WebGL. Like code.js this is a weaker claim than it was, because Burxt reaches a browser through wasm now; worth revisiting
// The star world behind the landing page's story: one three.js scene in the family's hand (toon
// bands, ink outlines, sparkle stars, a glow pass, paper grain), with the camera moving between beats
// as the reader scrolls. It is decoration over a page that is already complete: every word, every
// document and every message the checker printed is in the HTML, and the CSS pictures it replaces are
// what a reader sees without JavaScript, without WebGL, with motion reduced, with Save-Data, or on a
// small screen without WebGL2. The loader at the bottom of the story in docs/index.md decides that,
// and only then imports this.
//
// The engine is burxt-lang.org's (docs/assets/storyspace.js there), cut down to what this page draws.
//
// What is drawn, and the beat each part belongs to (the `data-world` names on the page):
//   collapse  .sbmx documents spiral in and fall into a star; each one it takes in makes it brighter
//   born      a component leaves the star as a planet with its window beside it: "The count is 0".
//             Ember presses the button, and the count goes up
//   refused   a document with a misspelt name flies at the star and meets its shell: a red flash
//             where it hit, a mark, and it is thrown back out
//   orbit     the components go round the star together, which is the app; a component handed the
//             wrong kind of value comes in and is turned away at its orbit
//
// Performance: the pixel ratio is capped, the glow is worked out at a quarter of the size, and the
// frame loop stops whenever the story is off screen or the tab is hidden.

import * as T from './vendor/three-subset-0.171.0.min.js';

T.ColorManagement.enabled = false;

// the family's palette (docs/assets/star.css and burxt-lang.org's site.css)
const INK = new T.Color('#1d1d1f');
const NIGHT = new T.Color('#120a18');
const EMBER = { body: '#e85029', rim: '#ffd149', eye: '#ffffff', pupil: '#232320' };

export function start() {
  const sections = [...document.querySelectorAll('.sw-story [data-world]')];
  if (!sections.length) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'sw-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  } catch (e) { canvas.remove(); return; }
  renderer.setClearColor(NIGHT, 0);
  renderer.outputColorSpace = T.LinearSRGBColorSpace;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 900);
  camera.position.set(4, 7, 24);
  const time = { value: 0 };

  // ---- shared pieces --------------------------------------------------------------------------
  // flat bands lit from the viewer's upper left; alpha is the glow mask, so painted things do not glow
  const toonFrag = `
    uniform vec3 uBase; uniform vec3 uShade; uniform vec3 uLight; varying vec3 vV;
    void main() {
      float d = dot(normalize(vV), normalize(vec3(-0.4, 0.55, 0.73)));
      vec3 c = d > 0.55 ? uLight : (d > -0.05 ? uBase : uShade);
      gl_FragColor = vec4(c, 0.0);
      #include <colorspace_fragment>
    }`;
  const viewVert = `varying vec3 vV; varying vec2 vUv; void main(){ vUv = uv; vV = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
  function toon(base, shade, light) {
    return new T.ShaderMaterial({ vertexShader: viewVert, fragmentShader: toonFrag,
      uniforms: { uBase: { value: new T.Color(base) }, uShade: { value: new T.Color(shade) }, uLight: { value: new T.Color(light) } } });
  }
  // the ink outline: the same shape pushed out along its normals, drawn inside-out in ink
  function inflate(color, grow) {
    return new T.ShaderMaterial({
      side: T.BackSide, uniforms: { uColor: { value: new T.Color(color) }, uGrow: { value: grow } },
      vertexShader: `uniform float uGrow; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uGrow, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 0.0);
        #include <colorspace_fragment>
      }`,
    });
  }
  const paint = (color, side = T.FrontSide) => new T.MeshBasicMaterial({ color, side, opacity: 0 });
  const inkMat = paint(INK, T.BackSide);
  function inked(geom, mat, thickness = 1.05) {
    const g = new T.Group();
    g.add(new T.Mesh(geom, mat));
    const o = new T.Mesh(geom, inkMat); o.scale.setScalar(thickness); g.add(o);
    return g;
  }
  function inkedBy(geom, mat, grow = 0.04) {
    const g = new T.Group();
    g.add(new T.Mesh(geom, mat), new T.Mesh(geom, inflate('#1d1d1f', grow)));
    return g;
  }
  // light: added, never painted over, so it glows
  const glow = (opts) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...opts });
  const planeVert = `varying vec2 vP; varying vec2 vUv; void main(){ vP = position.xy; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
  const discMat = (c) => glow({ uniforms: { uA: { value: 0 }, uC: { value: new T.Color(c) } }, vertexShader: planeVert,
    fragmentShader: `uniform float uA; uniform vec3 uC; varying vec2 vP; void main(){ float r = length(vP) * 2.0;
      gl_FragColor = vec4(uC * (exp(-r * 5.0) * 1.2 + exp(-r * 2.0) * 0.3) * (1.0 - smoothstep(0.8, 1.0, r)) * uA, 1.0); }` });
  const ringFlashMat = (c) => glow({ uniforms: { uA: { value: 0 }, uC: { value: new T.Color(c) } }, vertexShader: planeVert,
    fragmentShader: `uniform float uA; uniform vec3 uC; varying vec2 vUv; void main(){ float r = length(vUv * 2.0 - 1.0);
      gl_FragColor = vec4(uC * exp(-pow((r - 0.72) / 0.09, 2.0)) * uA, 1.0); }` });
  const starMatB = () => glow({ uniforms: { uA: { value: 0 }, uTime: time }, vertexShader: planeVert,
    fragmentShader: `uniform float uA, uTime; varying vec2 vP; void main(){
      vec2 p = vP * 2.0; float r = length(p); vec2 q = abs(p);
      float spikes = exp(-q.y * 40.0) * exp(-q.x * 2.4) + exp(-q.x * 40.0) * exp(-q.y * 2.4);
      vec2 d = abs(vec2(p.x + p.y, p.x - p.y)) * 0.7071;
      spikes += 0.45 * (exp(-d.y * 50.0) * exp(-d.x * 5.0) + exp(-d.x * 50.0) * exp(-d.y * 5.0));
      float core = exp(-r * 14.0) * 2.0 + exp(-r * 4.0) * 0.5;
      vec3 c = vec3(1.0, 0.95, 0.88) * core + vec3(1.0, 0.85, 0.65) * spikes * (0.85 + 0.15 * sin(uTime * 3.0));
      gl_FragColor = vec4(c * uA, 1.0); }` });
  const plane = (w, h, mat) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.frustumCulled = false; return m; };
  function paint2d(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; }
  // flat paper: opaque, does not glow
  const flatMat = (map) => new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { uMap: { value: map }, uFade: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uFade; varying vec2 vUv;
      void main(){ vec4 t = texture2D(uMap, vUv);
        float h = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
        if (t.a < 0.5 || h > uFade) discard;
        gl_FragColor = vec4(t.rgb, 0.0);
        #include <colorspace_fragment>
      }`,
  });

  // ---- the night ------------------------------------------------------------------------------
  scene.add(new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { uNight: { value: NIGHT }, uNight2: { value: new T.Color('#1a0f1f') }, uDusk: { value: new T.Color('#2a1220') }, uGold: { value: new T.Color('#e8512a') } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uNight, uNight2, uDusk, uGold; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        float w = fbm(vD * 2.2 + 3.0), v = fbm(vD * 4.0 - 7.0);
        float b1 = smoothstep(0.50, 0.57, w), b2 = smoothstep(0.61, 0.68, w), b3 = smoothstep(0.58, 0.64, v) * (1.0 - b2);
        vec3 c = mix(uNight, uNight2, 0.35 + 0.35 * vD.y);
        c = mix(c, uNight2, b1 * 0.8); c = mix(c, uDusk, b2 * 0.75); c = mix(c, uGold, b3 * 0.12);
        c = mix(c, uGold, smoothstep(-0.15, -0.85, vD.y) * 0.32);
        float mw = exp(-pow(dot(vD, normalize(vec3(-0.35, 0.8, -0.45))) / 0.2, 2.0));
        c += vec3(0.1, 0.085, 0.12) * mw * (0.35 + 0.9 * fbm(vD * 9.0));
        gl_FragColor = vec4(c, 0.0);
        #include <colorspace_fragment>
      }`,
  })));

  // ---- stars: dots, four-point sparkles and little doodled rings ------------------------------
  function starField(count, rMin, rMax, sizeMin, sizeMax) {
    const pos = new Float32Array(count * 3), size = new Float32Array(count), kind = new Float32Array(count), phase = new Float32Array(count), tint = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin), s = Math.sqrt(1 - u * u);
      pos.set([r * s * Math.cos(th), r * u * 0.8, r * s * Math.sin(th)], i * 3);
      const k = Math.random();
      kind[i] = k < 0.62 ? 0 : (k < 0.93 ? 1 : 2);
      size[i] = sizeMin + Math.pow(Math.random(), 3) * (sizeMax - sizeMin) * (kind[i] > 0 ? 1.8 : 1);
      phase[i] = Math.random() * 6.28; tint[i] = Math.random();
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new T.BufferAttribute(size, 1));
    g.setAttribute('aKind', new T.BufferAttribute(kind, 1));
    g.setAttribute('aPhase', new T.BufferAttribute(phase, 1));
    g.setAttribute('aTint', new T.BufferAttribute(tint, 1));
    return g;
  }
  const starMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: time, uPx: { value: 1 } },
    vertexShader: `
      attribute float aSize, aKind, aPhase, aTint; uniform float uTime, uPx; varying float vKind, vTint, vTw;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vKind = aKind; vTint = aTint; vTw = 0.75 + 0.25 * sin(uTime * 1.7 + aPhase);
        gl_PointSize = aSize * uPx * (aKind > 0.5 ? vTw : 1.0) * (220.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vKind, vTint, vTw;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        vec3 c = vTint < 0.6 ? vec3(1.0) : (vTint < 0.85 ? vec3(1.0, 0.847, 0.722) : vec3(1.0, 0.698, 0.478));
        float a;
        if (vKind < 0.5) a = 1.0 - smoothstep(0.35, 0.55, length(p));
        else if (vKind < 1.5) { vec2 q = abs(p); a = 1.0 - smoothstep(0.78, 0.92, pow(q.x, 0.5) + pow(q.y, 0.5)); }
        else { float r = length(p); a = (1.0 - smoothstep(0.62, 0.72, r)) * smoothstep(0.38, 0.48, r); }
        if (a < 0.02) discard;
        gl_FragColor = vec4(c, a * vTw);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new T.Points(starField(2000, 160, 420, 1.2, 5.5), starMat), new T.Points(starField(420, 40, 150, 0.8, 3.0), starMat));

  // glittering dust: a bright core with a small cross, added to what is behind it
  const dustMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime: time, uPx: { value: 1 }, uA: { value: 1 } },
    vertexShader: `attribute float aSize, aPhase; uniform float uTime, uPx, uA; varying float vA; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = 0.55 + 0.45 * sin(uTime * 2.3 + aPhase * 6.28);
        vA = tw * uA; vC = aPhase < 0.45 ? vec3(1.0, 0.847, 0.722) : (aPhase < 0.8 ? vec3(1.0, 0.62, 0.36) : vec3(1.0));
        gl_PointSize = aSize * uPx * (90.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){
      vec2 p = gl_PointCoord * 2.0 - 1.0; vec2 q = abs(p);
      float core = 1.0 - smoothstep(0.0, 0.45, length(p));
      float cross = max(0.0, 1.0 - q.x * 7.0) * max(0.0, 1.0 - q.y) + max(0.0, 1.0 - q.y * 7.0) * max(0.0, 1.0 - q.x);
      float a = (core + cross * 0.7) * vA; if (a < 0.01) discard;
      gl_FragColor = vec4(vC * a, a); }`,
  });
  function dustRing(count, r0, r1, thick) {
    const pos = new Float32Array(count * 3), size = new Float32Array(count), ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = r0 + Math.pow(Math.random(), 1.6) * (r1 - r0);
      pos.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * thick], i * 3);
      size[i] = 1.2 + Math.pow(Math.random(), 4) * 7; ph[i] = Math.random();
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new T.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
    const p = new T.Points(g, dustMat); p.frustumCulled = false; return p;
  }

  // ---- paper: documents and component windows ----------------------------------------------------
  // A document is a sheet of warm paper in monospace, with `{{ … }}`, block heads like `:button:` and
  // `#` drawn in the ember's ink, as an editor would. A component is a lit window: a bar with three
  // dots, its heading, its words and its button. The words are the documents on the page, cut to fit.
  const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const EMBER_INK = '#b4380f';
  function sheet(x, w, h, fill, r) {
    x.fillStyle = fill; x.strokeStyle = '#1d1d1f'; x.lineWidth = Math.max(4, w / 64);
    x.beginPath(); x.roundRect ? x.roundRect(4, 4, w - 8, h - 8, r || w / 28) : x.rect(4, 4, w - 8, h - 8); x.fill(); x.stroke();
  }
  function monoLine(x, s, px, py, size, bad) {
    x.font = `600 ${size}px ${MONO}`; x.textBaseline = 'alphabetic';
    const parts = s.split(/(\{\{|\}\}|^:[!\w-]+:|^#)/);
    let cx = px;
    for (const part of parts) {
      if (!part) continue;
      x.fillStyle = /^(\{\{|\}\}|#)$/.test(part) || /^:[!\w-]+:$/.test(part) ? EMBER_INK : '#2a2a2e';
      if (bad && part.includes(bad)) {
        // the misspelt name: marked in red and underlined with a wave, where it sits in the line
        const i = part.indexOf(bad), pre = part.slice(0, i), w0 = x.measureText(pre).width, w1 = x.measureText(bad).width;
        x.fillText(pre, cx, py);
        x.fillStyle = 'rgba(200,16,46,.16)'; x.fillRect(cx + w0 - 2, py - size * 0.95, w1 + 4, size * 1.3);
        x.fillStyle = '#c8102e'; x.fillText(bad, cx + w0, py);
        x.strokeStyle = '#c8102e'; x.lineWidth = size / 9; x.beginPath();
        for (let k = 0; k <= 12; k++) x.lineTo(cx + w0 + k * w1 / 12, py + size * 0.28 + (k % 2 ? size * 0.12 : 0));
        x.stroke();
        x.fillStyle = '#2a2a2e'; x.fillText(part.slice(i + bad.length), cx + w0 + w1, py);
      } else x.fillText(part, cx, py);
      cx += x.measureText(part).width;
    }
  }
  function docTex(w, h, lines, opts = {}) {
    return paint2d(w, h, (x) => {
      const k = w / 256;
      sheet(x, w, h, '#fff8f0');
      x.fillStyle = 'rgba(232,81,42,.18)'; x.fillRect(22 * k, 10 * k, 2 * k, h - 20 * k);
      lines.forEach((l, i) => monoLine(x, l.t, 30 * k, (34 + i * (opts.lh || 27)) * k, (l.s || 17) * k, l.bad));
    });
  }
  // the counter as a reader sees it: a window with the count, and the button that changes it
  function counterTex(n, pressed) {
    return paint2d(512, 380, (x, w, h) => {
      sheet(x, w, h, '#ffffff', 22);
      x.fillStyle = '#f4ede8'; x.fillRect(8, 8, w - 16, 44);
      x.fillStyle = '#1d1d1f'; x.fillRect(8, 52, w - 16, 5);
      ['#ef6a5e', '#f3bf4f', '#5fc454'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(36 + i * 30, 30, 9, 0, 7); x.fill(); });
      x.textBaseline = 'alphabetic';
      x.fillStyle = '#1d1d1f'; x.font = `800 56px ${SANS}`; x.fillText('Counter', 36, 128);
      x.fillStyle = EMBER_INK; x.fillRect(36, 142, 90, 7);
      x.fillStyle = '#2a2a2e'; x.font = `500 40px ${SANS}`; x.fillText('The count is ', 36, 212);
      const cw = x.measureText('The count is ').width;
      x.fillStyle = '#1d1d1f'; x.font = `800 40px ${SANS}`; x.fillText(String(n) + '.', 36 + cw, 212);
      // the button
      const bx = 36, by = 258, bw = 230, bh = 76, d = pressed ? 4 : 0;
      x.fillStyle = '#1d1d1f'; x.beginPath(); x.roundRect ? x.roundRect(bx + 5, by + 7, bw, bh, 16) : x.rect(bx + 5, by + 7, bw, bh); x.fill();
      x.fillStyle = pressed ? '#ff8a4c' : '#e8512a'; x.beginPath(); x.roundRect ? x.roundRect(bx + d, by + d, bw, bh, 16) : x.rect(bx + d, by + d, bw, bh); x.fill();
      x.strokeStyle = '#1d1d1f'; x.lineWidth = 5; x.stroke();
      x.fillStyle = '#ffffff'; x.font = `700 34px ${SANS}`; x.fillText('increment', bx + 34 + d, by + 50 + d);
    });
  }
  const CARD_W = 2.3, CARD_H = 1.71;
  const BUTTON_AT = new T.Vector2((36 + 115) / 512 - 0.5, 0.5 - (258 + 38) / 380);   // the button's centre, from the card's
  const counterTexs = [0, 1, 2, 3].map((n) => counterTex(n, false));
  const pressedTexs = [1, 2, 3].map((n) => counterTex(n, true));
  const HW = 512, HH = 664;
  const typoSrc = docTex(HW, HH, [{ t: ':props: count: Int' }, { t: ':!props:' }, { t: '' }, { t: '# Counter' }, { t: '' }, { t: 'The count is' },
    { t: '{{ to_string(cuont) }}.', s: 15, bad: 'cuont' }, { t: '' }, { t: ':button:' }, { t: 'on:click=count + 1' }]);

  // lit paper: opaque, and a little of it glows
  const litMat = (map, lit) => new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { uMap: { value: map }, uFade: { value: 1 }, uLit: { value: lit }, uDim: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uFade, uLit, uDim; varying vec2 vUv;
      void main(){ vec4 t = texture2D(uMap, vUv);
        float h = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
        if (t.a < 0.5 || h > uFade) discard;
        gl_FragColor = vec4(t.rgb * uDim, uLit);
        #include <colorspace_fragment>
      }`,
  });

  // the stream's documents share one atlas, so one instanced mesh can draw them all
  const atlas = paint2d(1024, 332, (x) => {
    const docs = [
      [{ t: ':props: count: Int' }, { t: ':!props:' }, { t: '' }, { t: '# Counter' }, { t: '' }, { t: 'The count is' }, { t: '{{ count }}.' }],
      [{ t: '# Todos' }, { t: '' }, { t: ':for: t in items' }, { t: '- {{ t.name }}' }, { t: ':!for:' }],
      [{ t: ':props: amount: Int' }, { t: ':!props:' }, { t: '' }, { t: ':span: class=badge' }, { t: '{{ amount }}' }, { t: ':!span:' }],
      [{ t: ':match: route' }, { t: '' }, { t: ':case: Home' }, { t: '# Welcome' }, { t: ':!case:' }],
    ];
    docs.forEach((d, i) => x.drawImage(docTex(256, 332, d).image, i * 256, 0, 256, 332));
  });
  const atlasMat = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { uMap: { value: atlas } },
    vertexShader: `attribute float aDoc; varying vec2 vUv; void main(){ vUv = vec2((uv.x + aDoc) * 0.25, uv.y);
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < 0.5) discard;
      gl_FragColor = vec4(t.rgb, 0.12);
      #include <colorspace_fragment>
    }`,
  });

  // ---- the star ------------------------------------------------------------------------------------
  // Drawn as the family draws a sun: a toon sphere in warm bands with an ink line, a halo, and a
  // four-point sparkle over it. Its alpha is high, so the glow pass picks it up and the other painted
  // things do not.
  const STAR_R = 1.5, SHIELD_R = 2.9;
  const starCoreMat = new T.ShaderMaterial({
    uniforms: { uPulse: { value: 0 }, uTime: time }, vertexShader: viewVert,
    fragmentShader: `uniform float uPulse, uTime; varying vec3 vV; varying vec2 vUv;
      void main(){
        float d = dot(normalize(vV), normalize(vec3(-0.4, 0.55, 0.73)));
        vec3 c = d > 0.5 ? vec3(1.0, 0.97, 0.88) : (d > -0.1 ? vec3(1.0, 0.8, 0.46) : vec3(1.0, 0.56, 0.3));
        float b = step(0.55, fract(vUv.y * 7.0 + 0.12 * sin(vUv.x * 31.4 + uTime * 0.7)));
        c = mix(c, c * vec3(1.0, 0.86, 0.7), b * 0.4);
        gl_FragColor = vec4(c * (1.0 + uPulse * 0.25), 0.5 + uPulse * 0.4);
        #include <colorspace_fragment>
      }`,
  });
  const star = inkedBy(new T.SphereGeometry(STAR_R, 48, 32), starCoreMat, 0.06); scene.add(star);
  const starHalo = plane(30, 30, discMat('#ffb06e')); starHalo.material.uniforms.uA.value = 1.5; scene.add(starHalo);
  const starSpikes = plane(10, 10, starMatB()); starSpikes.material.uniforms.uA.value = 1.15; scene.add(starSpikes);

  // the shell: invisible until something it refuses touches it, then red where it was touched, with
  // a ripple running out from there
  const shield = new T.Mesh(new T.SphereGeometry(SHIELD_R, 64, 40), glow({
    uniforms: { uA: { value: 0 }, uRed: { value: 0 }, uRip: { value: 0 }, uHit: { value: new T.Vector3(1, 0, 0) }, uTime: time },
    vertexShader: `varying vec3 vN; varying vec3 vVn; varying vec3 vNn;
      void main(){ vN = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vVn = normalize(-mv.xyz); vNn = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uA, uRed, uRip, uTime; uniform vec3 uHit; varying vec3 vN; varying vec3 vVn; varying vec3 vNn;
      void main(){
        float rim = pow(1.0 - abs(dot(vNn, vVn)), 3.0);
        float ang = acos(clamp(dot(vN, normalize(uHit)), -1.0, 1.0));
        float hit = exp(-pow(ang / 0.32, 2.0));
        float rip = exp(-pow((ang - uRip) / 0.07, 2.0)) * (1.0 - smoothstep(0.6, 1.6, uRip));
        vec3 warm = vec3(1.0, 0.7, 0.45), red = vec3(1.0, 0.2, 0.13);
        vec3 c = warm * rim * uA * 0.35 + red * uRed * (hit * 1.6 + rip * 1.2 + rim * 0.25);
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(shield);

  // ---- the orbits and the components on them -------------------------------------------------------
  const OQ = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2 + 0.38, 0, 0.12));
  const ON = new T.Vector3(0, 0, 1).applyQuaternion(OQ);
  const orbitAt = (r, a, out = new T.Vector3()) => out.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(OQ);
  const ORBITS = [4.5, 6.2, 7.9];
  const orbitLines = ORBITS.map((r) => {
    const m = new T.Mesh(new T.TorusGeometry(r, 0.022, 6, 160), glow({ uniforms: { uA: { value: 0 } },
      vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.72, 0.5) * uA, 1.0); }` }));
    m.quaternion.copy(OQ); scene.add(m); return m;
  });
  const disk = dustRing(900, STAR_R + 0.7, 9.0, 0.5); disk.quaternion.copy(OQ); scene.add(disk);

  // a name tag for a component: paper, ink, the component's name; a red line under it when refused
  function tagTex(name, bad) {
    return paint2d(256, 96, (x, w, h) => {
      sheet(x, w, h, bad ? '#fff0ee' : '#fff8f0', 18);
      x.fillStyle = bad ? '#c8102e' : '#1d1d1f'; x.font = `800 ${bad ? 30 : 38}px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(name, w / 2, h / 2 + 2);
    });
  }
  const COMPS = [
    { name: 'Counter', orbit: 0, a0: 0.0, size: 0.62, c: ['#ffb27a', '#c9743f', '#ffe0c2'] },
    { name: 'Todos', orbit: 0, a0: Math.PI, size: 0.55, c: ['#e8512a', '#b4380f', '#ff8a4c'] },
    { name: 'Badge', orbit: 1, a0: 1.9, size: 0.45, c: ['#d9b8e6', '#a77fbd', '#f2e4f8'] },
    { name: 'Router', orbit: 1, a0: 4.6, size: 0.7, c: ['#ffd27a', '#c99a3f', '#fff0c8'] },
    { name: 'Form', orbit: 2, a0: 0.9, size: 0.58, c: ['#f4a3a8', '#c4686f', '#ffd9db'] },
    { name: 'Clock', orbit: 2, a0: 3.9, size: 0.5, c: ['#c9a0dc', '#8f63a6', '#ead8f3'] },
  ];
  for (const k of COMPS) {
    k.g = new T.Group(); scene.add(k.g);
    k.ball = inkedBy(new T.SphereGeometry(k.size, 32, 20), toon(...k.c), 0.04); k.g.add(k.ball);
    k.tag = plane(1.3, 0.49, litMat(tagTex(k.name), 0.15)); k.g.add(k.tag);
    k.pos = new T.Vector3();
  }
  const COUNTER = COMPS[0];
  // where the counter waits while the story is about it: on its orbit, in front of the star
  let A_HOME = 0;
  { let best = -1e9; for (let i = 0; i < 360; i++) { const a = i / 360 * Math.PI * 2, p = orbitAt(ORBITS[0], a); const s = p.x * 0.75 + p.z * 0.9 - p.y * 0.2; if (s > best) { best = s; A_HOME = a; } } }
  COUNTER.a0 = A_HOME;
  const HOME = orbitAt(ORBITS[0], A_HOME);
  // the counter's window, beside it
  const card = plane(CARD_W, CARD_H, litMat(counterTexs[0], 0.06)); scene.add(card);

  // the component that does not fit: a Badge handed text where it asks for a number
  const intruder = new T.Group(); scene.add(intruder);
  intruder.add(inkedBy(new T.SphereGeometry(0.55, 32, 20), toon('#d9b8e6', '#a77fbd', '#f2e4f8'), 0.04));
  const intruderTag = plane(1.7, 0.64, litMat(tagTex('amount: String', true), 0.15)); intruder.add(intruderTag);
  let A_INTRUDE = 0;
  { let best = -1e9; for (let i = 0; i < 360; i++) { const a = i / 360 * Math.PI * 2, p = orbitAt(6.2, a); const s = -p.x * 0.2 - p.z * 1.0; if (s > best) { best = s; A_INTRUDE = a; } } }

  // ---- the stream: documents falling into the star --------------------------------------------------
  const STREAM = 34;
  const streamGeom = new T.PlaneGeometry(0.72, 0.93);
  const docKind = new Float32Array(STREAM); for (let i = 0; i < STREAM; i++) docKind[i] = i % 4;
  streamGeom.setAttribute('aDoc', new T.InstancedBufferAttribute(docKind, 1));
  const stream = new T.InstancedMesh(streamGeom, atlasMat, STREAM);
  stream.frustumCulled = false; scene.add(stream);
  const streamSeeds = Array.from({ length: STREAM }, (_, i) => ({ a: Math.random() * Math.PI * 2, off: i / STREAM + Math.random() * 0.02, r0: 11 + Math.random() * 6, z: (Math.random() - 0.5) * 3, spin: Math.random() * 6.28 }));

  // ---- the misspelt document -------------------------------------------------------------------------
  const DOC_W = 1.9, DOC_H = 2.46;
  const typo = plane(DOC_W, DOC_H, litMat(typoSrc, 0.0)); scene.add(typo); typo.visible = false;
  const HDIR = new T.Vector3(0.55, 0.62, 0.56).normalize();
  const HIT = HDIR.clone().multiplyScalar(SHIELD_R);

  // flashes and marks
  const flashWarm = plane(1.6, 1.6, ringFlashMat('#ffd0a8')); scene.add(flashWarm);
  const flashRed = plane(2.6, 2.6, ringFlashMat('#ff4a2a')); scene.add(flashRed);
  const stopTex = paint2d(128, 128, (x) => {
    x.fillStyle = '#c8102e'; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill(); x.strokeStyle = '#1d1d1f'; x.lineWidth = 9; x.stroke();
    x.strokeStyle = '#fff4ec'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 44, 0, 7); x.stroke();
    x.strokeStyle = '#ffffff'; x.lineWidth = 13; x.lineCap = 'round'; x.beginPath(); x.moveTo(44, 44); x.lineTo(84, 84); x.moveTo(84, 44); x.lineTo(44, 84); x.stroke();
  });
  const stopMark = plane(0.6, 0.6, flatMat(stopTex)); scene.add(stopMark);
  const birthStar = plane(3.2, 3.2, starMatB()); scene.add(birthStar);
  // sparks: a burst where something is refused
  const SPARKS = 40;
  const sparkPos = new Float32Array(SPARKS * 3), sparkSize = new Float32Array(SPARKS), sparkPh = new Float32Array(SPARKS);
  const sparkDir = Array.from({ length: SPARKS }, () => new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.6 + Math.random() * 1.4));
  for (let i = 0; i < SPARKS; i++) { sparkSize[i] = 2 + Math.random() * 5; sparkPh[i] = Math.random(); }
  const sparkGeom = new T.BufferGeometry();
  sparkGeom.setAttribute('position', new T.BufferAttribute(sparkPos, 3));
  sparkGeom.setAttribute('aSize', new T.BufferAttribute(sparkSize, 1));
  sparkGeom.setAttribute('aPhase', new T.BufferAttribute(sparkPh, 1));
  const sparkMat = dustMat.clone(); sparkMat.uniforms = { uTime: time, uPx: dustMat.uniforms.uPx, uA: { value: 0 } };
  const sparks = new T.Points(sparkGeom, sparkMat); sparks.frustumCulled = false; scene.add(sparks);
  const tmpV = new T.Vector3();
  function burst(at, age, strength) {
    sparkMat.uniforms.uA.value = strength * Math.max(0, 1 - age / 0.9);
    for (let i = 0; i < SPARKS; i++) {
      tmpV.copy(at).addScaledVector(sparkDir[i], 0.2 + age * 1.8);
      sparkPos.set([tmpV.x, tmpV.y, tmpV.z], i * 3);
    }
    sparkGeom.attributes.position.needsUpdate = true;
  }

  // ---- Ember, at the press ---------------------------------------------------------------------
  // burxt-lang.org's Ember: a teardrop flame with a gold rim, two white eyes, a smile, two feet. Here it
  // presses the counter's button, and rides on the counter after that.
  const flicker = `
    uniform float uTime; uniform float uGrow; uniform float uSeed;
    vec3 flick(vec3 p, vec3 n) {
      float k = smoothstep(0.15, 1.2, p.y);
      p.x += k * k * (0.07 * sin(uTime * 7.0 + p.y * 4.0 + uSeed) + 0.035 * sin(uTime * 13.0 + uSeed * 2.0));
      p.z += k * k * 0.03 * sin(uTime * 9.0 + uSeed);
      return p + n * uGrow;
    }`;
  const EMBER_R = 0.62, EMBER_BASE = -1.0, EMBER_TIP = 1.2, EMBER_FLAT = 0.74;
  const prof = [], baseTop = EMBER_BASE + EMBER_R;
  for (let i = 0; i <= 10; i++) { const th = i / 10 * Math.PI / 2; prof.push(new T.Vector2(Math.max(0.001, EMBER_R * Math.sin(th)), EMBER_BASE + EMBER_R * (1 - Math.cos(th)))); }
  for (let i = 1; i <= 24; i++) { const v = i / 24; prof.push(new T.Vector2(Math.max(0.001, EMBER_R * Math.pow(Math.cos(v * Math.PI / 2), 1.15)), baseTop + v * (EMBER_TIP - baseTop))); }
  const emberR = (y) => y < baseTop ? Math.sqrt(Math.max(0, EMBER_R * EMBER_R - (baseTop - y) ** 2)) : EMBER_R * Math.pow(Math.cos((y - baseTop) / (EMBER_TIP - baseTop) * Math.PI / 2), 1.15);
  const bodyGeom = new T.LatheGeometry(prof, 40); bodyGeom.scale(1, 1, EMBER_FLAT); bodyGeom.computeVertexNormals();
  const emberBodyMat = new T.ShaderMaterial({
    uniforms: { uTime: time, uGrow: { value: 0 }, uSeed: { value: 0.4 } },
    vertexShader: flicker + `varying vec3 vN; varying vec3 vL;
      void main() { vL = position; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(flick(position, normal), 1.0); }`,
    fragmentShader: `varying vec3 vN; varying vec3 vL;
      float drop(vec2 p, float b, float t, float w) {
        float v = (p.y - b) / (t - b); if (v < 0.0 || v > 1.0) return 0.0;
        return step(abs(p.x), w * sqrt(min(1.0, v * 3.2)) * pow(1.0 - v, 0.75));
      }
      void main() {
        float d = dot(normalize(vN), normalize(vec3(-0.35, 0.55, 0.76)));
        vec3 c = d > 0.62 ? vec3(0.95, 0.42, 0.24) : (d > -0.1 ? vec3(0.91, 0.314, 0.161) : vec3(0.74, 0.24, 0.12));
        if (vL.z > 0.12) {
          if (drop(vL.xy, -0.95, 0.45, 0.47) > 0.5) c = d > -0.1 ? vec3(0.957, 0.439, 0.118) : vec3(0.8, 0.36, 0.1);
          if (drop(vL.xy, -0.8, 0.05, 0.31) > 0.5) c = vec3(0.996, 0.765, 0.298);
        }
        gl_FragColor = vec4(c, 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const shellMat = (color, grow) => new T.ShaderMaterial({
    side: T.BackSide, uniforms: { uTime: time, uGrow: { value: grow }, uSeed: { value: 0.4 }, uColor: { value: new T.Color(color) } },
    vertexShader: flicker + `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(flick(position, normal), 1.0); }`,
    fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 0.0);
      #include <colorspace_fragment>
    }`,
  });
  const ember = new T.Group();
  ember.add(new T.Mesh(bodyGeom, emberBodyMat), new T.Mesh(bodyGeom, shellMat(EMBER.rim, 0.07)), new T.Mesh(bodyGeom, shellMat('#1d1d1f', 0.1)));
  const eyes = [], pupils = [];
  {
    const eyeGeom = new T.SphereGeometry(0.2, 20, 14), pupilGeom = new T.SphereGeometry(0.085, 14, 10), glintGeom = new T.SphereGeometry(0.03, 8, 6);
    const whiteMat = paint(EMBER.eye), pupilMat = paint(EMBER.pupil), inkBack = paint(INK, T.BackSide);
    const eyeY = -0.26, front = (x) => Math.sqrt(Math.max(0, emberR(eyeY) ** 2 - x * x)) * EMBER_FLAT;
    for (const sx of [-1, 1]) {
      const e = new T.Group(); const x = sx * 0.21;
      e.position.set(x, eyeY, front(x) - 0.04);
      const white = new T.Mesh(eyeGeom, whiteMat); white.scale.set(1.05, 0.95, 0.6);
      const line = new T.Mesh(eyeGeom, inkBack); line.scale.set(1.17, 1.07, 0.66);
      const pupil = new T.Mesh(pupilGeom, pupilMat); pupil.position.set(0.07, -0.01, 0.1);
      const glint = new T.Mesh(glintGeom, whiteMat); glint.position.set(0.1, 0.03, 0.17);
      e.add(white, line, pupil, glint); ember.add(e); eyes.push(e); pupils.push(pupil, glint);
    }
    const smile = new T.Mesh(new T.TorusGeometry(0.2, 0.028, 8, 24, Math.PI * 0.7), pupilMat);
    smile.rotation.z = Math.PI + Math.PI * 0.15; smile.position.set(0, -0.5, front(0) - 0.02); ember.add(smile);
    const footGeom = new T.SphereGeometry(1, 16, 10), footMat = paint(EMBER.body), footRim = paint(EMBER.rim, T.BackSide);
    for (const sx of [-1, 1]) {
      const f = new T.Mesh(footGeom, footMat); f.scale.set(0.17, 0.1, 0.15); f.position.set(sx * 0.2, -1.03, 0.04);
      const fr = new T.Mesh(footGeom, footRim); fr.scale.set(0.21, 0.135, 0.19); fr.position.copy(f.position);
      ember.add(f, fr);
    }
  }
  scene.add(ember);
  const look = (x, y) => { for (let i = 0; i < pupils.length; i++) { pupils[i].position.x = x * 0.08 + (i % 2 ? 0.03 : 0); pupils[i].position.y = y * 0.06 + (i % 2 ? 0.04 : -0.01); } };
  let nextBlink = 2, blinkT = -1;

  // ---- the last passes: glow, grain and a boiling line ------------------------------------------
  const rt = new T.WebGLRenderTarget(2, 2, { samples: 0, type: renderer.capabilities.isWebGL2 ? T.HalfFloatType : T.UnsignedByteType });
  const rtA = new T.WebGLRenderTarget(2, 2), rtB = new T.WebGLRenderTarget(2, 2);
  const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const pass = (frag, uniforms) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: quadVert, fragmentShader: frag });
  const brightMat = pass(`uniform sampler2D tIn; varying vec2 vUv; void main(){
      vec4 s = texture2D(tIn, vUv); float l = dot(s.rgb, vec3(0.3, 0.55, 0.15));
      gl_FragColor = vec4(min(s.rgb, vec3(1.2)) * clamp(s.a, 0.0, 1.0) * smoothstep(0.45, 1.0, l), 1.0); }`, { tIn: { value: null } });
  const blurMat = pass(`uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv; void main(){
      vec3 s = texture2D(tIn, vUv).rgb * 0.227;
      s += (texture2D(tIn, vUv + uDir * 1.38).rgb + texture2D(tIn, vUv - uDir * 1.38).rgb) * 0.316;
      s += (texture2D(tIn, vUv + uDir * 3.23).rgb + texture2D(tIn, vUv - uDir * 3.23).rgb) * 0.070;
      gl_FragColor = vec4(s, 1.0); }`, { tIn: { value: null }, uDir: { value: new T.Vector2() } });
  const postMat = pass(`
      uniform sampler2D tScene, tBloom; uniform float uTime, uBloom; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 uv = vUv;
        float step8 = floor(uTime * 8.0);
        uv += (vec2(n(uv * 9.0 + step8), n(uv * 9.0 - step8 + 4.0)) - 0.5) * (1.2 / uRes);
        vec3 c = texture2D(tScene, uv).rgb;
        c += min(texture2D(tBloom, uv).rgb, vec3(0.9)) * uBloom;
        float m = max(c.r, max(c.g, c.b));
        if (m > 0.84) c *= (0.84 + 0.16 * (1.0 - exp(-(m - 0.84) / 0.16))) / m;
        // paper grain, lighter on what is already light, so a lit page stays white
        float g = h(floor(vUv * uRes / 1.5)), lum = dot(c, vec3(0.3, 0.55, 0.15));
        c *= 1.0 - (0.07 - 0.07 * g) * (1.0 - 0.75 * smoothstep(0.5, 0.9, lum));
        vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.45;
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
      }`, { tScene: { value: rt.texture }, tBloom: { value: rtA.texture }, uTime: time, uRes: { value: new T.Vector2(1, 1) }, uBloom: { value: 0.8 } });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), postMat);
  const postScene = new T.Scene(); postScene.add(quad);
  const postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function run(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(postScene, postCam); }

  // ---- sizing ---------------------------------------------------------------------------------
  let W = 1, H = 1;
  function resize() {
    W = innerWidth; H = innerHeight;
    let dpr = Math.min(devicePixelRatio || 1, 2);
    if (W * H * dpr * dpr > 3.2e6) dpr = Math.max(1, Math.sqrt(3.2e6 / (W * H)));
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    rt.setSize(Math.round(W * dpr), Math.round(H * dpr));
    rtA.setSize(Math.max(2, Math.round(W * dpr / 4)), Math.max(2, Math.round(H * dpr / 4)));
    rtB.setSize(rtA.width, rtA.height);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    postMat.uniforms.uRes.value.set(W * dpr, H * dpr);
    starMat.uniforms.uPx.value = dpr; dustMat.uniforms.uPx.value = dpr;
  }
  resize(); addEventListener('resize', resize);
  const narrow = () => W < 720;

  // ---- the camera: one pose per beat, eased as the reader scrolls -----------------------------
  // On a wide screen the words are in the right-hand column, so the subject is framed left of
  // centre; on a phone the words sit under the picture, so it is framed high.
  const wantPos = new T.Vector3(), wantLook = new T.Vector3(), curLook = new T.Vector3();
  const UP = new T.Vector3(0, 1, 0), camRight = new T.Vector3(), fwd = new T.Vector3();
  function frame(target, from, side, p, pull = 1.9, lift = 0.13) {
    wantPos.copy(from);
    if (narrow()) wantPos.sub(target).multiplyScalar(pull).add(target);
    fwd.copy(target).sub(wantPos); const dist = fwd.length(); fwd.normalize();
    camRight.copy(fwd).cross(UP).normalize();
    wantLook.copy(target);
    if (narrow()) wantLook.addScaledVector(UP, -dist * lift);
    else wantLook.addScaledVector(camRight, side * dist * 0.27);
  }
  const ORIGIN = new T.Vector3();
  const BORN_AT = HOME.clone().add(new T.Vector3(-0.75, 0.55, 0));
  const SIDE = new T.Vector3().crossVectors(HDIR, UP).normalize(); if (SIDE.z < 0) SIDE.negate();
  const pose = {
    collapse(p) { frame(ORIGIN, new T.Vector3(5, 5.5 + p * 1.5, 16 - p * 2.5), 1, p, 1.7); },
    born(p) { frame(BORN_AT, BORN_AT.clone().add(new T.Vector3(1.4 - p * 0.6, 1.1, 7.8 - p * 0.5)), 1, p, 2.3, 0.19); },
    refused(p) { const m = HIT.clone().addScaledVector(HDIR, 1.2).addScaledVector(UP, -0.7); frame(m, m.clone().addScaledVector(SIDE, 7.4 - p * 0.5).addScaledVector(UP, 1.2).addScaledVector(HDIR, -0.6), 1, p, 2.0, 0.08); },
    orbit(p) { frame(new T.Vector3(0, -0.3, 0), new T.Vector3(3, 12.5 - p * 2, 21.5 - p), 1.05, p, 1.45); },
  };
  function activeScene() {
    let best = null, bestD = 1e9; const mid = H / 2;
    for (const s of sections) {
      const r = s.getBoundingClientRect();
      if (r.bottom < 0 || r.top > H) continue;
      const d = Math.abs((r.top + r.bottom) / 2 - mid);
      if (d < bestD) { bestD = d; best = { el: s, r }; }
    }
    if (!best) return null;
    return { name: best.el.getAttribute('data-world'), p: Math.min(1, Math.max(0, (mid - best.r.top) / Math.max(1, best.r.height))) };
  }

  // ---- motion ---------------------------------------------------------------------------------
  const ease = (x) => x * x * (3 - 2 * x), cl = (x) => Math.min(1, Math.max(0, x)), lerp = (a, b, x) => a + (b - a) * x;
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), ZQ = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3();
  const k = { collapse: 0, born: 0, refused: 0, orbit: 0 };
  let streamK = 1, ot = 0, homeK = 0, bornClock = 0, pulse = 0;
  const billboard = (m, at) => { m.position.copy(at); m.quaternion.copy(camera.quaternion); };
  let emberHop = 0, emberLookX = 0, emberLookY = 0, emberK = 0;

  function animateStream(t, dt, act) {
    const want = act === 'collapse' ? 1 : act === 'orbit' ? 0.25 : 0.12;
    streamK += (want - streamK) * (1 - Math.exp(-dt * 2.5));
    const shown = Math.round(STREAM * streamK);
    let take = 0;
    for (let i = 0; i < STREAM; i++) {
      const s = streamSeeds[i];
      if (i >= shown) { M4.makeScale(0, 0, 0); stream.setMatrixAt(i, M4); continue; }
      const u = (t * 0.07 + s.off) % 1, q = u * u;
      const r = lerp(s.r0, STAR_R * 0.6, q), a = s.a + u * Math.PI * 2.4;
      orbitAt(r, a, P).addScaledVector(ON, s.z * (1 - q));
      const sc = u > 0.8 ? 1 - (u - 0.8) / 0.2 : cl(u / 0.08);
      if (u > 0.9) take = Math.max(take, 1 - (u - 0.9) / 0.1);
      Q.copy(camera.quaternion).multiply(ZQ.setFromAxisAngle(tmpV.set(0, 0, 1), Math.sin(t * 0.8 + s.spin) * 0.4 + u * 1.5));
      M4.compose(P, Q, S.setScalar(sc)); stream.setMatrixAt(i, M4);
    }
    stream.instanceMatrix.needsUpdate = true;
    // each document taken in makes the star flare a little
    pulse += (take * streamK - pulse) * (1 - Math.exp(-dt * 8));
    starCoreMat.uniforms.uPulse.value = pulse;
  }

  function animateWorld(t, dt, act) {
    for (const n in k) k[n] += ((act === n ? 1 : 0) - k[n]) * (1 - Math.exp(-dt * 3));
    // the orbit clock runs only while the components are seen going round
    ot += dt * 0.11 * k.orbit;
    homeK += ((act === 'born' || act === 'refused' ? 1 : 0) - homeK) * (1 - Math.exp(-dt * 2.5));
    const showAll = ease(cl(k.orbit * 1.3));
    const showCounter = Math.max(showAll, ease(cl((k.born + k.refused) * 1.3)));
    orbitLines.forEach((m) => { m.material.uniforms.uA.value = 0.06 + 0.4 * showAll + 0.15 * showCounter; });
    shield.material.uniforms.uA.value = 0.15 * k.refused;
    sparkMat.uniforms.uA.value = 0; stopMark.visible = false; flashRed.material.uniforms.uA.value = 0; flashWarm.material.uniforms.uA.value = 0;
    birthStar.material.uniforms.uA.value = 0;
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    let lookAt = null;

    for (const c of COMPS) {
      const r = ORBITS[c.orbit];
      let a = c.a0 + ot * (1.35 - c.orbit * 0.3);
      if (c === COUNTER) a = lerp(a, A_HOME, homeK);
      orbitAt(r, a, c.pos);
      let s = c === COUNTER ? showCounter : showAll;
      // the counter is born out of the star the first time the story reaches it
      if (c === COUNTER && s < 1) c.pos.lerpVectors(ORIGIN, c.pos, ease(s));
      c.g.position.copy(c.pos); c.g.scale.setScalar(Math.max(0.001, s)); c.g.visible = s > 0.01;
      c.ball.rotation.y += dt * 0.4;
      c.tag.position.set(0, c.size + 0.42, 0); c.tag.quaternion.copy(camera.quaternion);
      c.tag.material.uniforms.uFade.value = c === COUNTER ? cl(showAll * 1.2 + k.refused) : 1;
    }

    // ---- born: the window beside the counter, and Ember pressing its button
    card.visible = k.born > 0.02;
    if (card.visible) {
      bornClock += dt;
      const L = 8, u = bornClock % L, apex = [1.5, 3.7, 5.9];
      let n = 0, hop = 0, pressed = false;
      apex.forEach((x) => { if (u >= x) n++; const d = Math.abs(u - x); if (d < 0.37) hop = Math.max(hop, Math.cos(d / 0.37 * Math.PI / 2)); if (u >= x && u < x + 0.22) pressed = true; });
      let flip = 1;
      if (u > 7.3) { const f = (u - 7.3) / 0.7; flip = Math.abs(Math.cos(f * Math.PI)); if (f > 0.5) n = 0; }
      card.material.uniforms.uMap.value = pressed && n > 0 ? pressedTexs[n - 1] : counterTexs[n];
      billboard(card, tmpV.copy(COUNTER.pos).addScaledVector(camRight, -1.75).addScaledVector(UP, 0.95));
      card.scale.set(flip * ease(k.born), ease(k.born), 1);
      card.material.uniforms.uFade.value = cl(k.born * 1.06);
      // where the button is, in the world
      const btn = P.copy(card.position).addScaledVector(camRight, BUTTON_AT.x * CARD_W).addScaledVector(UP, BUTTON_AT.y * CARD_H);
      if (pressed) {
        const f = cl((u - apex.find((x) => u >= x && u < x + 0.22)) / 0.22);
        billboard(flashWarm, btn); flashWarm.position.addScaledVector(fwd, -0.05);
        flashWarm.scale.setScalar(0.6 + f); flashWarm.material.uniforms.uA.value = 1.4 * k.born;
      }
      emberK = k.born;
      ember.position.copy(btn).addScaledVector(fwd, -0.35).addScaledVector(camRight, -0.25).addScaledVector(UP, -0.95 + hop * 0.5);
      ember.scale.setScalar(0.36 * ease(k.born));
      lookAt = btn.clone();
      // a glint where the component left the star
      birthStar.position.copy(COUNTER.pos).addScaledVector(fwd, -0.3); birthStar.quaternion.copy(camera.quaternion);
      birthStar.material.uniforms.uA.value = (1 - cl(showCounter * 1.4 - 0.2)) * 1.2 * k.born;
    }

    // ---- refused: the misspelt document meets the shell and is thrown back
    typo.visible = k.refused > 0.02;
    shield.material.uniforms.uRed.value = 0;
    if (typo.visible) {
      const c = (t % 6.5) / 6.5, hit = 0.42, m = typo, u = m.material.uniforms;
      const stand = HIT.clone().addScaledVector(HDIR, DOC_H * 0.55);
      let d, roll = 0, dim = 1;
      if (c < hit) d = lerp(3.6, 0, ease(cl((c - 0.04) / (hit - 0.04))));
      else if (c < 0.58) d = Math.sin((c - hit) * 240) * 0.04 * (1 - (c - hit) / 0.16);
      else { const b = ease(cl((c - 0.58) / 0.34)); d = b * 4.2; roll = b * 2.4; dim = 1 - 0.45 * b; }
      m.position.copy(stand).addScaledVector(HDIR, d);
      m.quaternion.copy(camera.quaternion).multiply(ZQ.setFromAxisAngle(tmpV.set(0, 0, 1), -0.12 + roll));
      u.uFade.value = cl(k.refused * 1.06) * cl(c / 0.05) * (1 - cl((c - 0.88) / 0.08)); u.uDim.value = dim;
      const f = cl((c - hit) / 0.16);
      const red = c > hit ? 1 - cl((c - hit - 0.08) / 0.32) : 0;
      shield.material.uniforms.uHit.value.copy(HDIR);
      shield.material.uniforms.uRed.value = red * k.refused;
      shield.material.uniforms.uRip.value = c > hit ? (c - hit) * 4.5 : 0;
      billboard(flashRed, HIT); flashRed.scale.setScalar(0.5 + f * 1.4);
      flashRed.material.uniforms.uA.value = f > 0 && f < 1 ? (1 - f) * 1.6 * k.refused : 0;
      if (c > hit && c < 0.86) {
        billboard(stopMark, tmpV.copy(m.position).addScaledVector(camRight, DOC_W * 0.55).addScaledVector(UP, DOC_H * 0.42).addScaledVector(fwd, -0.1));
        stopMark.scale.setScalar(Math.min(1, (c - hit) * 18) * (1 + 0.15 * Math.sin(t * 9)));
        stopMark.material.uniforms.uFade.value = k.refused; stopMark.visible = true;
      }
      if (c > hit && c < hit + 0.15) burst(HIT, (c - hit) * 6.5, k.refused);
      if (c > hit && c < hit + 0.06) emberHop = 1;
      lookAt = m.position;
    }

    // ---- orbit: the app going round, and a component that does not fit turned away at its orbit
    intruder.visible = k.orbit > 0.02;
    if (intruder.visible) {
      const c = (t % 7) / 7, hit = 0.45, R = ORBITS[1];
      let r, dim = 1;
      if (c < hit) r = lerp(13, R + 0.55, ease(cl(c / hit)));
      else if (c < 0.58) r = R + 0.55 + Math.sin((c - hit) * 240) * 0.05;
      else r = lerp(R + 0.55, 14, ease(cl((c - 0.58) / 0.36)));
      orbitAt(r, A_INTRUDE + (c > 0.58 ? (c - 0.58) * 0.6 : 0), intruder.position);
      intruder.scale.setScalar(k.orbit * (c < 0.05 ? c / 0.05 : 1) * (c > 0.9 ? 1 - (c - 0.9) / 0.1 : 1));
      intruderTag.position.set(0, 1.05, 0); intruderTag.quaternion.copy(camera.quaternion);
      const gate = orbitAt(R, A_INTRUDE, new T.Vector3());
      const f = cl((c - hit) / 0.16);
      billboard(flashRed, gate); flashRed.scale.setScalar(0.5 + f * 1.4);
      flashRed.material.uniforms.uA.value = f > 0 && f < 1 ? (1 - f) * 1.6 * k.orbit : flashRed.material.uniforms.uA.value;
      if (c > hit && c < 0.8) {
        billboard(stopMark, tmpV.copy(intruder.position).addScaledVector(UP, 1.15).addScaledVector(camRight, 1.15));
        stopMark.scale.setScalar(Math.min(1, (c - hit) * 18)); stopMark.material.uniforms.uFade.value = k.orbit; stopMark.visible = true;
      }
      if (c > hit && c < hit + 0.15) burst(gate, (c - hit) * 6.5, k.orbit);
      if (c > hit && c < hit + 0.05) emberHop = 1;
      if (!lookAt) lookAt = intruder.position;
    }

    // Ember: at the counter's button while it is born, otherwise riding on the counter
    if (!card.visible) {
      emberK += ((showCounter > 0.5 ? 1 : 0) - emberK) * (1 - Math.exp(-dt * 3));
      ember.position.copy(COUNTER.pos).addScaledVector(UP, COUNTER.size + 0.36 * 1.03 + Math.sin(Math.min(1, emberHop) * Math.PI) * 0.35);
      ember.scale.setScalar(Math.max(0.001, 0.36 * emberK));
      COUNTER.tag.position.set(COUNTER.size + 0.75, 0.1, 0);
    }
    ember.visible = emberK > 0.02;
    emberHop = Math.max(0, emberHop - dt * 2.5);
    ember.quaternion.copy(camera.quaternion);
    let lx = 0, ly = 0;
    if (lookAt) {
      tmpV.copy(lookAt).sub(ember.position);
      lx = Math.max(-1, Math.min(1, tmpV.dot(camRight) * 0.8)); ly = Math.max(-1, Math.min(1, tmpV.dot(UP) * 0.6));
    } else { lx = Math.sin(t * 0.5) * 0.6; ly = 0.2; }
    emberLookX += (lx - emberLookX) * (1 - Math.exp(-dt * 6)); emberLookY += (ly - emberLookY) * (1 - Math.exp(-dt * 6));
    look(emberLookX, emberLookY);
    if (blinkT < 0 && t > nextBlink) blinkT = 0;
    let open = 1;
    if (blinkT >= 0) { blinkT += dt; open = Math.max(0.08, Math.abs(1 - blinkT / 0.06)); if (blinkT > 0.12) { blinkT = -1; nextBlink = t + 2 + Math.random() * 3.5; } }
    for (const e of eyes) e.scale.y = open;
  }

  // ---- the frame loop -------------------------------------------------------------------------
  const clock = new T.Clock();
  let running = false, raf = 0, t = 0;
  const onScreen = new Set();
  function render() {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, clock.getDelta());
    t += dt; time.value = t;
    const act = activeScene();
    if (act && pose[act.name]) pose[act.name](act.p);
    const kk = 1 - Math.exp(-dt * 2.2);
    camera.position.lerp(wantPos, kk);
    curLook.lerp(wantLook, kk);
    camera.lookAt(curLook);
    camera.updateMatrixWorld();
    fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate();

    star.rotation.y += dt * 0.08; disk.rotation.z += dt * 0.03;
    // the halo hangs behind the star, so paper in front of the star is never washed by it
    starHalo.position.copy(fwd).multiplyScalar(9); starHalo.quaternion.copy(camera.quaternion); starSpikes.quaternion.copy(camera.quaternion);
    starSpikes.scale.setScalar(1 + 0.05 * Math.sin(t * 1.3) + pulse * 0.25);
    animateStream(t, dt, act ? act.name : '');
    animateWorld(t, dt, act ? act.name : '');

    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    brightMat.uniforms.tIn.value = rt.texture; run(brightMat, rtA);
    const px = 1 / rtA.width, py = 1 / rtA.height;
    for (const s of [1, 2.2]) {
      blurMat.uniforms.tIn.value = rtA.texture; blurMat.uniforms.uDir.value.set(px * s, 0); run(blurMat, rtB);
      blurMat.uniforms.tIn.value = rtB.texture; blurMat.uniforms.uDir.value.set(0, py * s); run(blurMat, rtA);
    }
    run(postMat, null);
    raf = requestAnimationFrame(render);
  }
  function update() {
    const want = onScreen.size > 0 && !document.hidden;
    canvas.classList.toggle('is-on', onScreen.size > 0);
    if (want && !running) { running = true; clock.getDelta(); if (!raf) raf = requestAnimationFrame(render); }
    if (!want) running = false;
  }
  const io = new IntersectionObserver((es) => {
    for (const e of es) { if (e.isIntersecting) onScreen.add(e.target); else onScreen.delete(e.target); }
    update();
  });
  document.querySelectorAll('.sw-story').forEach((n) => io.observe(n));
  document.addEventListener('visibilitychange', update);

  // first pose without easing, so the first frame is not a long swoop
  const first = activeScene();
  if (first && pose[first.name]) pose[first.name](first.p); else pose.collapse(0);
  camera.position.copy(wantPos); curLook.copy(wantLook);
  document.documentElement.classList.add('sw-on');
}
