import { getHeroDemoPattern } from '../data/demo_geom.js';

/**
 * WebGL2 Hero Backdrop for Slyce PRO — Deep obsidian plot bed, subtle cyan precision sweep,
 * crisp wireframe automotive patterns (`PPF` & `Window Tint`), and glowing laser head.
 */

const VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_scroll;
uniform vec2 u_mouse;
uniform float u_mouseActive;
uniform float u_clickPulse;
uniform vec2 u_clickPos;
uniform float u_tintMode;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

float lineGrid(vec2 p, float stepSize, float thickness) {
  vec2 g = abs(fract(p / stepSize - 0.5) - 0.5) * stepSize;
  float d = min(g.x, g.y);
  return 1.0 - smoothstep(0.0, thickness, d);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 mouseP = (u_mouse - 0.5) * vec2(aspect, 1.0);

  vec3 col = mix(vec3(0.015, 0.018, 0.028), vec3(0.030, 0.042, 0.068), smoothstep(-0.6, 0.7, p.y));

  float scrollFade = 1.0 - clamp(u_scroll * 1.15, 0.0, 0.85);
  float t = u_time * 0.14;
  float n1 = fbm(p * 2.1 + vec2(t, -t * 0.6));
  float n2 = fbm(p * 3.8 - vec2(t * 0.7, t * 0.9) + n1 * 0.9);
  float ribbon = exp(-pow(abs(p.y + (n1 - 0.5) * 0.45 + 0.06) * 3.2, 2.0));

  vec3 accentPpf = vec3(0.220, 0.741, 0.973);   // #38BDF8 Slyce Sky Blue
  vec3 accentTint = vec3(0.055, 0.647, 0.914);  // #0EA5E9 Deep Cyan
  vec3 themeAccent = mix(accentPpf, accentTint, u_tintMode);

  col += mix(vec3(0.04, 0.09, 0.16), themeAccent * 0.14, n2) * ribbon * scrollFade;

  vec2 gridP = p + vec2(0.0, u_scroll * 0.25);
  float minorGrid = lineGrid(gridP, 0.045, 0.0014);
  float majorGrid = lineGrid(gridP, 0.225, 0.0022);
  float gridMask = smoothstep(1.15, 0.18, length(p * vec2(0.85, 1.0)));

  col += vec3(0.08, 0.11, 0.16) * minorGrid * 0.18 * gridMask * scrollFade;
  col += themeAccent * majorGrid * 0.055 * gridMask * scrollFade;

  float beamX = fract(u_time * 0.11) * 2.2 - 1.1;
  float beam = exp(-abs(p.x - beamX) * 18.0) * 0.12 * scrollFade;
  col += themeAccent * beam;

  if (u_mouseActive > 0.01) {
    float md = length(p - mouseP);
    float spot = exp(-md * md * 7.5) * 0.12 * u_mouseActive;
    col += themeAccent * spot;
  }

  if (u_clickPulse > 0.001) {
    vec2 cp = (u_clickPos - 0.5) * vec2(aspect, 1.0);
    float ringR = (1.0 - u_clickPulse) * 0.45;
    float rd = abs(length(p - cp) - ringR);
    float ring = exp(-rd * 95.0) * u_clickPulse * 0.35;
    col += vec3(0.49, 0.83, 0.99) * ring;
  }

  float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 60.0) - 0.5) * 0.018;
  col += grain;
  float vig = smoothstep(1.45, 0.3, length(p));
  col *= (0.72 + 0.28 * vig);

  outColor = vec4(col, 1.0);
}`;

function buildShaderProgram(gl, vSrc, fSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile error');
    }
    return sh;
  };
  const prog = gl.createProgram();
  const vs = compile(gl.VERTEX_SHADER, vSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fSrc);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || 'Program link error');
  }
  return prog;
}

const RAW_DEMO_CONFIGS = [
  { itemId: 'p_capo', cx: 0.71, cy: 0.30, targetWidthRatio: 0.42, rot: -0.05, kind: 'PPF' },
  { itemId: 't_pdi', cx: 0.65, cy: 0.56, targetWidthRatio: 0.24, rot: 0.04, kind: 'TINT' },
  { itemId: 't_pde', cx: 0.85, cy: 0.57, targetWidthRatio: 0.24, rot: -0.04, kind: 'TINT' },
  { itemId: 'p_parachoque', cx: 0.72, cy: 0.79, targetWidthRatio: 0.46, rot: 0.02, kind: 'PPF' },
  { itemId: 't_vt', cx: 0.16, cy: 0.72, targetWidthRatio: 0.26, rot: -0.07, kind: 'TINT' },
  { itemId: 'p_faros', cx: 0.40, cy: 0.80, targetWidthRatio: 0.13, rot: 1.54, kind: 'PPF' },
];

const HERO_PATTERNS = RAW_DEMO_CONFIGS
  .map((cfg) => {
    const geom = getHeroDemoPattern(cfg.itemId);
    if (!geom || !geom.ringsCm.length) return null;
    const outer = geom.ringsCm[0];
    return {
      ...cfg,
      name: geom.name,
      cmW: geom.cmW,
      cmH: geom.cmH,
      aspect: geom.cmH / Math.max(0.1, geom.cmW),
      normPts: outer.map(([x, y]) => [x / geom.cmW - 0.5, y / geom.cmH - 0.5]),
      ringsNorm: geom.ringsCm.map((ring) => ring.map(([x, y]) => [x / geom.cmW - 0.5, y / geom.cmH - 0.5])),
    };
  })
  .filter(Boolean);

export function initWebGLHero(glCanvas, overlayCanvas, options = {}) {
  const gl = glCanvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  const ctx2d = overlayCanvas.getContext('2d');
  if (!ctx2d) return null;

  let program = null;
  let vao = null;
  let uniforms = {};

  if (gl) {
    try {
      program = buildShaderProgram(gl, VERT, FRAG);
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      uniforms = {
        res: gl.getUniformLocation(program, 'u_res'),
        time: gl.getUniformLocation(program, 'u_time'),
        scroll: gl.getUniformLocation(program, 'u_scroll'),
        mouse: gl.getUniformLocation(program, 'u_mouse'),
        mouseActive: gl.getUniformLocation(program, 'u_mouseActive'),
        clickPulse: gl.getUniformLocation(program, 'u_clickPulse'),
        clickPos: gl.getUniformLocation(program, 'u_clickPos'),
        tintMode: gl.getUniformLocation(program, 'u_tintMode'),
      };
    } catch (err) {
      console.warn('[WebGL2 Hero fallback]', err.message);
      program = null;
    }
  }

  const state = {
    width: window.innerWidth,
    height: window.innerHeight,
    mouseX: 0.65,
    mouseY: 0.45,
    smoothMouseX: 0.65,
    smoothMouseY: 0.45,
    mouseActive: 0,
    clickPulse: 0,
    clickX: 0.6,
    clickY: 0.5,
    tintMode: 0,
    targetTintMode: 0,
    scrollFrac: 0,
    rafId: 0,
    destroyed: false,
  };

  function resize() {
    const parent = glCanvas.parentElement || document.body;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.width = w;
    state.height = h;

    glCanvas.width = Math.round(w * dpr);
    glCanvas.height = Math.round(h * dpr);
    overlayCanvas.width = Math.round(w * dpr);
    overlayCanvas.height = Math.round(h * dpr);
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  }

  const onMouseMove = (ev) => {
    const rect = overlayCanvas.getBoundingClientRect();
    state.mouseX = (ev.clientX - rect.left) / Math.max(1, rect.width);
    state.mouseY = 1.0 - (ev.clientY - rect.top) / Math.max(1, rect.height);
    state.mouseActive = 1;
  };

  const onMouseLeave = () => {
    state.mouseActive = 0;
  };

  const onClick = (ev) => {
    const rect = overlayCanvas.getBoundingClientRect();
    state.clickX = (ev.clientX - rect.left) / Math.max(1, rect.width);
    state.clickY = 1.0 - (ev.clientY - rect.top) / Math.max(1, rect.height);
    state.clickPulse = 1.0;
  };

  const heroSection = glCanvas.closest('section') || window;
  heroSection.addEventListener('mousemove', onMouseMove);
  heroSection.addEventListener('mouseleave', onMouseLeave);
  heroSection.addEventListener('click', onClick);
  window.addEventListener('resize', resize);
  resize();

  function drawVectorPatterns(timeSec) {
    const w = state.width;
    const h = state.height;
    ctx2d.clearRect(0, 0, w, h);

    const scrollAlpha = 1 - Math.min(1, state.scrollFrac * 1.35);
    if (scrollAlpha <= 0.02 || !HERO_PATTERNS.length) return;

    const isMobile = w < 860;
    const ox = (state.smoothMouseX - 0.5) * -18;
    const oy = (state.smoothMouseY - 0.5) * 14;

    const drawPatternSet = isMobile ? [HERO_PATTERNS[0], HERO_PATTERNS[1], HERO_PATTERNS[3]] : HERO_PATTERNS;

    for (let i = 0; i < drawPatternSet.length; i++) {
      const p = drawPatternSet[i];
      if (!p) continue;
      const isHighlighted = (state.targetTintMode > 0.5 && p.kind === 'TINT')
        || (state.targetTintMode <= 0.5 && p.kind === 'PPF');

      const baseCx = (isMobile ? (i === 0 ? 0.62 : i === 1 ? 0.72 : 0.55) : p.cx) * w;
      const baseCy = (isMobile ? (i === 0 ? 0.24 : i === 1 ? 0.44 : 0.72) : p.cy) * h;

      const scaleW = Math.min(w * (isMobile ? 0.68 : p.targetWidthRatio), 560);
      const scaleH = scaleW * p.aspect;
      const driftX = Math.sin(timeSec * 0.45 + i * 1.4) * 5 + ox * (0.65 + i * 0.14);
      const driftY = Math.cos(timeSec * 0.35 + i * 1.8) * 5 + oy * (0.65 + i * 0.14);

      const cx = baseCx + driftX;
      const cy = baseCy + driftY;

      const distToMouse = Math.hypot((state.smoothMouseX * w) - cx, ((1 - state.smoothMouseY) * h) - cy);
      const hoverBoost = Math.max(0, 1 - distToMouse / 260) * 0.35;

      ctx2d.save();
      ctx2d.translate(cx, cy);
      ctx2d.rotate(p.rot + Math.sin(timeSec * 0.25 + i) * 0.008);

      const alpha = (isHighlighted ? 0.42 : 0.14) + hoverBoost * 0.28;
      ctx2d.globalAlpha = scrollAlpha;
      ctx2d.strokeStyle = isHighlighted
        ? `rgba(56, 189, 248, ${Math.min(0.75, alpha)})`
        : `rgba(186, 210, 238, ${Math.min(0.32, alpha)})`;
      ctx2d.fillStyle = isHighlighted
        ? 'rgba(56, 189, 248, 0.025)'
        : 'rgba(186, 210, 238, 0.012)';
      ctx2d.lineWidth = isHighlighted ? 1.55 : 0.95;

      ctx2d.beginPath();
      for (const ring of p.ringsNorm) {
        if (!ring.length) continue;
        ctx2d.moveTo(ring[0][0] * scaleW, ring[0][1] * scaleH);
        for (let k = 1; k < ring.length; k++) {
          ctx2d.lineTo(ring[k][0] * scaleW, ring[k][1] * scaleH);
        }
        ctx2d.closePath();
      }
      ctx2d.fill('evenodd');
      ctx2d.stroke();

      if (isHighlighted && p.normPts.length > 4) {
        const idx = Math.floor((timeSec * 0.13 + i * 0.3) % 1 * p.normPts.length);
        const pt = p.normPts[idx];
        const kx = pt[0] * scaleW;
        const ky = pt[1] * scaleH;

        const g = ctx2d.createRadialGradient(kx, ky, 0, kx, ky, 15);
        g.addColorStop(0, 'rgba(125, 211, 252, 0.92)');
        g.addColorStop(0.4, 'rgba(56, 189, 248, 0.32)');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx2d.fillStyle = g;
        ctx2d.beginPath();
        ctx2d.arc(kx, ky, 15, 0, Math.PI * 2);
        ctx2d.fill();

        ctx2d.fillStyle = '#38BDF8';
        ctx2d.beginPath();
        ctx2d.arc(kx, ky, 2.3, 0, Math.PI * 2);
        ctx2d.fill();
      }

      if (isHighlighted && !isMobile) {
        ctx2d.font = '500 10px "JetBrains Mono", monospace';
        ctx2d.fillStyle = 'rgba(56, 189, 248, 0.72)';
        const bw = scaleW;
        const bh = scaleH;
        const m = 6;
        ctx2d.beginPath();
        ctx2d.moveTo(-bw * 0.5 - m, -bh * 0.5 + 8);
        ctx2d.lineTo(-bw * 0.5 - m, -bh * 0.5 - m);
        ctx2d.lineTo(-bw * 0.5 + 8, -bh * 0.5 - m);
        ctx2d.moveTo(bw * 0.5 + m, bh * 0.5 - 8);
        ctx2d.lineTo(bw * 0.5 + m, bh * 0.5 + m);
        ctx2d.lineTo(bw * 0.5 - 8, bh * 0.5 + m);
        ctx2d.stroke();
        ctx2d.fillText(`${p.cmW.toFixed(0)} × ${p.cmH.toFixed(0)} cm`, -bw * 0.5 - m, -bh * 0.5 - m - 6);
      }

      ctx2d.restore();
    }
  }

  function frame(now) {
    if (state.destroyed) return;
    const t = now * 0.001;

    state.smoothMouseX += (state.mouseX - state.smoothMouseX) * 0.08;
    state.smoothMouseY += (state.mouseY - state.smoothMouseY) * 0.08;
    state.tintMode += (state.targetTintMode - state.tintMode) * 0.06;
    state.clickPulse = Math.max(0, state.clickPulse - 0.025);
    const heroRect = glCanvas.getBoundingClientRect();
    state.scrollFrac = Math.max(0, Math.min(1.2, -heroRect.top / Math.max(1, heroRect.height)));

    if (gl && program) {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uniforms.res, glCanvas.width, glCanvas.height);
      gl.uniform1f(uniforms.time, t);
      gl.uniform1f(uniforms.scroll, state.scrollFrac);
      gl.uniform2f(uniforms.mouse, state.smoothMouseX, state.smoothMouseY);
      gl.uniform1f(uniforms.mouseActive, state.mouseActive);
      gl.uniform1f(uniforms.clickPulse, state.clickPulse);
      gl.uniform2f(uniforms.clickPos, state.clickX, state.clickY);
      gl.uniform1f(uniforms.tintMode, state.tintMode);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    drawVectorPatterns(t);
    if (options.onTick) options.onTick(state);
    state.rafId = requestAnimationFrame(frame);
  }

  state.rafId = requestAnimationFrame(frame);

  return {
    setMode(mode) {
      state.targetTintMode = mode === 'TINT' ? 1 : 0;
    },
    destroy() {
      state.destroyed = true;
      cancelAnimationFrame(state.rafId);
      heroSection.removeEventListener('mousemove', onMouseMove);
      heroSection.removeEventListener('mouseleave', onMouseLeave);
      heroSection.removeEventListener('click', onClick);
      window.removeEventListener('resize', resize);
    },
  };
}
