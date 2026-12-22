/* Globo da abertura: desenhado na resolução da tela, sempre a partir do progresso da rolagem (0 a 1). */
window.Globo = window.MAPA && (() => {
  const R = Math.PI / 180, vet = (lon, lat) => {
    const a = lon * R, b = lat * R, c = Math.cos(b);
    return [c * Math.sin(a), Math.sin(b), c * Math.cos(a)];
  };
  const css = getComputedStyle(document.documentElement), cor = (n) => css.getPropertyValue(n).trim();
  const C = { mar: cor("--globo-mar"), borda: cor("--globo-borda"), ponto: cor("--globo-ponto"), costa: cor("--globo-costa"),
    fronteira: cor("--globo-fronteira"), grade: cor("--globo-grade"), acento: cor("--acento"), branco: cor("--texto"), fundo: cor("--fundo") };

  // país (número em mapa.js), lon, lat, momento do clique
  const cliques = [
    [1, -46.6, -23.5, -.3], [1, -49.3, -16.7, -.3], [1, -38.5, -12.9, -.3], [3, -74.1, 4.7, -.3], [2, -58.4, -34.6, -.3],
    [1, -60, -3.1, .05], [4, -77, -12, .1], [5, -70.6, -33.4, .15], [6, -99.1, 19.4, .3], [7, -80.2, 25.8, .38], [7, -74, 40.7, .46],
    [8, -9.1, 38.7, .56], [9, -3.7, 40.4, .64], [10, -7.6, 33.6, .68], [11, 2.35, 48.85, .73], [12, -.1, 51.5, .77],
    [14, 12.5, 41.9, .81], [13, 13.4, 52.5, .85], [9, 2.2, 41.4, .89], [17, 21, 52.2, .92],
  ].map(([pais, lon, lat, t]) => ({ pais, v: vet(lon, lat), t }));
  const origem = vet(-49.3, -16.7);

  const M = window.MAPA, pontos = [], linhas = [];
  for (let i = 0; i < M.pontos.length; i += 3) pontos.push([vet(M.pontos[i] / 10, M.pontos[i + 1] / 10), M.pontos[i + 2]]);
  for (const [tipo, paises, f] of M.linhas) {
    const l = [];
    for (let i = 0; i < f.length; i += 2) l.push(vet(f[i] / 20, f[i + 1] / 20));
    // centro e alcance da linha: permite pular as que estão atrás do globo
    const m = [0, 1, 2].map((n) => l.reduce((s, v) => s + v[n], 0) / l.length), t = Math.hypot(...m) || 1, c = m.map((x) => x / t);
    linhas.push({ tipo, paises, l, c, a: Math.max(...l.map((v) => Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]))) });
  }
  const grade = [];
  for (let lon = -180; lon < 180; lon += 15) { const l = []; for (let a = -75; a <= 75; a += 5) l.push(vet(lon, a)); grade.push(l); }
  for (let lat = -60; lat <= 75; lat += 15) { const l = []; for (let a = -180; a <= 180; a += 5) l.push(vet(a, lat)); grade.push(l); }

  const limite = (x) => Math.max(0, Math.min(1, x)), suave = (x) => { x = limite(x); return x * x * (3 - 2 * x); };
  // progresso, longitude, latitude, zoom
  const camera = [[0, -50, -9, 1], [.28, -54, -3, 1.04], [.54, -44, 18, .96], [.78, -10, 38, 1.35], [1, 2, 45, 1.75]];
  function posicao(p) {
    let i = 0;
    while (i < camera.length - 2 && p > camera[i + 1][0]) i++;
    const a = camera[i], b = camera[i + 1], k = suave((p - a[0]) / (b[0] - a[0]));
    return [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k);
  }

  /* Mapa na placa de vídeo: pontos, grade, fronteiras e costa. Sem WebGL2, desenhar() faz o mesmo em 2D. */
  function criarMapa() {
    const tela = document.createElement("canvas");
    const gl = tela.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return null;
    const comum = `#version 300 es
      precision highp float; uniform vec4 giro; uniform vec3 globo; uniform vec2 tela; uniform float aceso[20];
      vec3 proj(vec3 v) { float x = v.x * giro.y - v.z * giro.x, z = v.x * giro.x + v.z * giro.y;
        return vec3(globo.x + x * globo.z, globo.y - (v.y * giro.w - z * giro.z) * globo.z, v.y * giro.z + z * giro.w); }
      vec4 clip(vec2 p) { return vec4(p.x / tela.x * 2. - 1., 1. - p.y / tela.y * 2., 0., 1.); }`;
    const programa = (v, f) => {
      const p = gl.createProgram();
      for (const [tipo, fonte] of [[gl.VERTEX_SHADER, comum + v], [gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float; out vec4 saida;" + f]]) {
        const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return { p, u: (n) => gl.getUniformLocation(p, n) };
    };
    const pPontos = programa(`
      layout(location=0) in vec3 v; layout(location=1) in float pais; uniform float lado; uniform vec3 corPonto, corAceso; out vec4 cor;
      void main() { vec3 q = proj(v); float a = aceso[int(pais)]; gl_Position = q.z < .03 ? vec4(2., 2., 0., 1.) : clip(q.xy);
        gl_PointSize = lado * (1. + .2 * a); cor = vec4(mix(corPonto, corAceso, a), mix(mix(.3, .9, q.z), .92, a)); }`,
      "in vec4 cor; void main() { saida = vec4(cor.rgb * cor.a, cor.a); }");
    const pLinhas = programa(`
      layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec3 meta;
      uniform vec3 cores[3], corAceso; uniform float dpr; out vec4 cor; out float dist, meia, z;
      void main() { vec3 p = proj(a), q = proj(b); vec2 d = q.xy - p.xy; float t = length(d); d = t > 0. ? d / t : vec2(1., 0.);
        float fim = float(gl_VertexID & 1), lado = float(gl_VertexID >> 1) * 2. - 1., ac = max(aceso[int(meta.y)], aceso[int(meta.z)]);
        int k = int(meta.x); meia = mix(k == 2 ? 1.3 : k == 1 ? .9 : 1., 1.7, ac) * dpr * .5; dist = lado * (meia + 1.);
        z = mix(p.z, q.z, fim); cor = vec4(mix(cores[k], corAceso, ac), 1.);
        gl_Position = max(p.z, q.z) < 0. ? vec4(2., 2., 0., 1.) : clip(mix(p.xy, q.xy, fim) + d * (fim * 2. - 1.) * .4 + vec2(-d.y, d.x) * dist); }`,
      "in vec4 cor; in float dist, meia, z; void main() { if (z < .02) discard; float a = clamp(meia + .5 - abs(dist), 0., 1.); saida = vec4(cor.rgb * a, a); }");

    const buffer = (dados, campos) => {
      const vao = gl.createVertexArray(), passo = campos.reduce((s, n) => s + n, 0) * 4;
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dados), gl.STATIC_DRAW);
      let o = 0;
      campos.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, passo, o); if (campos.length === 3) gl.vertexAttribDivisor(i, 1); o += n * 4; });
      return vao;
    };
    const dp = []; pontos.forEach(([v, pais]) => dp.push(...v, pais));
    const segmentos = (lista, tipo) => {
      const d = [];
      for (const { l, paises = [] } of lista) for (let i = 1; i < l.length; i++) d.push(...l[i - 1], ...l[i], tipo, paises[0] || 0, paises[1] || 0);
      return d;
    };
    const dg = segmentos(grade.map((l) => ({ l })), 0), df = segmentos(linhas.filter((l) => l.tipo === 1), 1), dc = segmentos(linhas.filter((l) => l.tipo === 0), 2);
    const vPontos = buffer(dp, [3, 1]), vGrade = buffer(dg, [3, 3, 3]), vTerra = buffer([...df, ...dc], [3, 3, 3]);
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    return (W, H, giro, globo, aceso, lado, dpr) => {
      if (gl.isContextLost()) return null;
      if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; }
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const luz = new Float32Array(20); aceso.forEach((v, k) => (luz[k] = v));
      const usar = ({ p, u }) => {
        gl.useProgram(p); gl.uniform4fv(u("giro"), giro); gl.uniform3fv(u("globo"), globo); gl.uniform2f(u("tela"), W, H);
        gl.uniform1fv(u("aceso"), luz); gl.uniform3fv(u("corAceso"), rgb(C.acento));
      };
      usar(pLinhas);
      gl.uniform1f(pLinhas.u("dpr"), dpr); gl.uniform3fv(pLinhas.u("cores"), [...rgb(C.grade), ...rgb(C.fronteira), ...rgb(C.costa)]);
      gl.bindVertexArray(vGrade); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dg.length / 9);
      usar(pPontos);
      gl.uniform1f(pPontos.u("lado"), lado); gl.uniform3fv(pPontos.u("corPonto"), rgb(C.ponto));
      gl.bindVertexArray(vPontos); gl.drawArrays(gl.POINTS, 0, pontos.length);
      gl.useProgram(pLinhas.p); gl.bindVertexArray(vTerra); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, (df.length + dc.length) / 9);
      return tela;
    };
  }
  let mapaGL = null;
  try { mapaGL = criarMapa(); } catch (e) { console.warn("WebGL indisponível, usando 2D:", e); }

  function cursor(ctx, x, y, s, alfa) {
    const f = [[0, 0], [1, .38], [.62, .5], [1, .86], [.86, 1], [.5, .62], [.38, 1]];
    ctx.globalAlpha = alfa;
    ctx.beginPath();
    f.forEach(([a, b], i) => ctx[i ? "lineTo" : "moveTo"](x + a * s, y + b * s));
    ctx.closePath();
    ctx.lineWidth = s * .2; ctx.lineJoin = "round"; ctx.strokeStyle = C.fundo; ctx.stroke();
    ctx.fillStyle = C.branco; ctx.fill();
    ctx.globalAlpha = 1;
  }

  function desenhar(ctx, W, H, p) {
    if (!W || !H) return;
    const estreito = W < H * .95, dpr = Math.max(1, ctx.canvas.width / (ctx.canvas.clientWidth || ctx.canvas.width));
    const [lon, lat, zoom] = posicao(p);
    const r = (estreito ? Math.min(H * .33, W * .72) : Math.min(H * .56, W * .36)) * zoom;
    const cx = W * (estreito ? .5 : .33), cy = H * (estreito ? .36 : .53);
    const sa = Math.sin(lon * R), ca = Math.cos(lon * R), sb = Math.sin(lat * R), cb = Math.cos(lat * R);
    const proj = (v) => {
      const x = v[0] * ca - v[2] * sa, z = v[0] * sa + v[2] * ca;
      return [cx + x * r, cy - (v[1] * cb - z * sb) * r, v[1] * sb + z * cb];
    };
    const naTela = (o) => {
      const q = proj(o.c), m = o.a * r;
      return q[2] > -o.a && q[0] > -m && q[0] < W + m && q[1] > -m && q[1] < H + m;
    };
    const traco = (l) => {
      let antes = false;
      for (const v of l) {
        const q = proj(v), vis = q[2] > .02;
        if (vis) ctx[antes ? "lineTo" : "moveTo"](q[0], q[1]);
        antes = vis;
      }
    };
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.fundo; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = C.mar; ctx.fill();
    ctx.lineWidth = dpr; ctx.strokeStyle = C.borda; ctx.stroke();

    // Régua em volta do globo, gira com a câmera
    ctx.beginPath();
    for (let g = 0; g < 360; g += 3) {
      const a = (g - lon * 2) * R, r1 = r + 12 * dpr, r2 = r1 + (g % 15 ? 5 : 12) * dpr;
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    }
    ctx.globalAlpha = .7; ctx.stroke(); ctx.globalAlpha = 1;

    const aceso = new Map(); // país → quanto está aceso
    for (const c of cliques) aceso.set(c.pais, Math.max(aceso.get(c.pais) || 0, suave((p - c.t) / .03)));
    const lado = Math.max(1.4 * dpr, r * .0062);
    const mapa = mapaGL && mapaGL(W, H, [sa, ca, sb, cb], [cx, cy, r], aceso, lado, dpr);
    if (mapa) ctx.drawImage(mapa, 0, 0);
    else mapa2D();
    conexoes();

    function mapa2D() {
    ctx.beginPath(); grade.forEach(traco); ctx.strokeStyle = C.grade; ctx.stroke();

    // Terra em pontos: mais claros no centro, verdes onde houve clique
    const faixas = [[], [], []], verdes = [];
    const fx = sa * cb, fy = sb, fz = ca * cb;
    for (const [v, pais] of pontos) {
      if (v[0] * fx + v[1] * fy + v[2] * fz < .03) continue; // atrás do globo
      const q = proj(v);
      if (q[0] < -9 || q[0] > W + 9 || q[1] < -9 || q[1] > H + 9) continue;
      if (pais && aceso.get(pais) > .5) verdes.push(q);
      else faixas[q[2] > .66 ? 2 : q[2] > .33 ? 1 : 0].push(q);
    }
    ctx.fillStyle = C.ponto;
    faixas.forEach((f, i) => { ctx.globalAlpha = [.35, .6, .85][i]; for (const q of f) ctx.fillRect(q[0] - lado / 2, q[1] - lado / 2, lado, lado); });
    ctx.fillStyle = C.acento; ctx.globalAlpha = .9;
    for (const q of verdes) ctx.fillRect(q[0] - lado * .6, q[1] - lado * .6, lado * 1.2, lado * 1.2);
    ctx.globalAlpha = 1;

    const visiveis = linhas.filter(naTela);
    for (const [tipo, tom, larg] of [[1, C.fronteira, .8], [0, C.costa, 1.3]]) {
      ctx.beginPath(); visiveis.forEach((l) => l.tipo === tipo && traco(l.l));
      ctx.strokeStyle = tom; ctx.lineWidth = larg * dpr; ctx.stroke();
    }
    for (const [pais, a] of aceso) if (a > 0) {
      ctx.beginPath(); visiveis.forEach((l) => l.paises.includes(pais) && traco(l.l));
      ctx.globalAlpha = a; ctx.strokeStyle = C.acento; ctx.lineWidth = 1.5 * dpr; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    }

    function conexoes() {
    // Conexões que saem do Brasil. A linha chega junto com o clique.
    for (const c of cliques) {
      if (c.pais === 1) continue;
      const k = suave((p - c.t + .14) / .14);
      if (!k) continue;
      const ang = Math.acos(limite(origem[0] * c.v[0] + origem[1] * c.v[1] + origem[2] * c.v[2])), s = Math.sin(ang);
      const alto = Math.min(.34, ang * .26), principal = c.t === .64;
      ctx.beginPath();
      let antes = false, fim = null;
      for (let i = 0; i <= 60 * k; i++) {
        const t = Math.min(k, i / 60), a = Math.sin((1 - t) * ang) / s, b = Math.sin(t * ang) / s, h = 1 + alto * Math.sin(Math.PI * t);
        const q = proj([0, 1, 2].map((n) => (origem[n] * a + c.v[n] * b) * h));
        const vis = q[2] > 0 || Math.hypot(q[0] - cx, q[1] - cy) > r;
        if (vis) ctx[antes ? "lineTo" : "moveTo"](q[0], q[1]);
        antes = vis; fim = vis ? q : null;
      }
      ctx.strokeStyle = principal ? C.acento : C.branco; ctx.lineWidth = (principal ? 3 : 1.3) * dpr;
      ctx.globalAlpha = principal ? 1 : .6; ctx.stroke(); ctx.globalAlpha = 1;
      if (fim && k < 1) { ctx.beginPath(); ctx.arc(fim[0], fim[1], 3.5 * dpr, 0, 7); ctx.fillStyle = C.branco; ctx.fill(); }
    }

    // Cliques: o cursor chega, aperta e abre dois anéis
    for (const c of cliques) {
      const q = proj(c.v), chega = suave((p - c.t + .035) / .035), onda = limite((p - c.t) / .07);
      if (q[2] < .12 || !chega) continue;
      if (p >= c.t) {
        ctx.fillStyle = C.fundo; ctx.beginPath(); ctx.arc(q[0], q[1], 6 * dpr, 0, 7); ctx.fill();
        ctx.fillStyle = C.acento; ctx.beginPath(); ctx.arc(q[0], q[1], 4 * dpr, 0, 7); ctx.fill();
        ctx.strokeStyle = C.acento; ctx.lineWidth = 1.5 * dpr;
        for (const [o, tam] of [[onda, 38], [limite(onda * 1.5 - .5), 24]]) {
          ctx.globalAlpha = Math.max(.0, 1 - o); ctx.beginPath(); ctx.arc(q[0], q[1], (6 + tam * o) * dpr, 0, 7); ctx.stroke();
        }
        ctx.globalAlpha = .55; ctx.beginPath(); ctx.arc(q[0], q[1], 11 * dpr, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      const longe = (1 - chega) * 46 * dpr;
      cursor(ctx, q[0] + 2 * dpr + longe, q[1] + 2 * dpr + longe, (estreito ? 17 : 21) * dpr, chega);
    }
    }
  }
  return { desenhar };
})();
