import { SCREEN_GALLERY } from '../data/catalog.js';

/**
 * WebGL2 Real Desktop Preview Gallery — Slyce PRO UI captures with chromatic scanline shaders
 * and instant EN / ES bilingual switcher updates.
 */

const VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 1.0 - (a_pos.y * 0.5 + 0.5));
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform float u_hover;
uniform float u_time;
uniform vec2 u_mouse;
uniform vec2 u_imgRes;
uniform vec2 u_canvasRes;

void main() {
  float canvasAspect = u_canvasRes.x / max(1.0, u_canvasRes.y);
  float imgAspect = u_imgRes.x / max(1.0, u_imgRes.y);
  vec2 scale = vec2(1.0);
  if (canvasAspect > imgAspect) {
    scale.y = imgAspect / canvasAspect;
  } else {
    scale.x = canvasAspect / imgAspect;
  }

  vec2 uv = (v_uv - 0.5) * scale + 0.5;
  uv = (uv - 0.5) * mix(1.0, 0.96, u_hover) + 0.5;
  float wave = sin(uv.y * 22.0 + u_time * 3.2) * 0.0022 * u_hover;
  uv.x += wave;

  float shift = 0.0028 * u_hover;
  float r = texture(u_tex, uv + vec2(shift, 0.0)).r;
  float g = texture(u_tex, uv).g;
  float b = texture(u_tex, uv - vec2(shift, 0.0)).b;
  vec3 col = vec3(r, g, b);

  float scanY = fract(u_time * 0.28);
  float scanBeam = exp(-abs(v_uv.y - scanY) * 28.0) * 0.14 * u_hover;
  col += vec3(0.220, 0.741, 0.973) * scanBeam; // #38BDF8 Slyce Sky Blue

  float d = distance(v_uv, u_mouse);
  col += vec3(0.10, 0.18, 0.28) * exp(-d * d * 9.0) * u_hover * 0.35;

  outColor = vec4(col, 1.0);
}`;

function getLang() {
  return window.__slyceWebLang === 'es' ? 'es' : 'en';
}

function getSlideCopy(item) {
  const isEs = getLang() === 'es';
  return {
    title: isEs ? item.titleEs : item.title,
    tag: isEs ? item.tagEs : item.tag,
    copy: isEs ? item.copyEs : item.copy,
    alt: isEs ? item.altEs : item.alt,
    cursor: isEs ? 'INSPECCIONAR' : 'INSPECT',
  };
}

export function initWebGLGallery(stageEl, options = {}) {
  if (!stageEl) return null;

  const cards = SCREEN_GALLERY.map((item, idx) => {
    const t = getSlideCopy(item);
    const article = document.createElement('article');
    article.className = 'gallery-card';
    article.dataset.cursor = t.cursor;
    article.dataset.id = item.id;

    article.innerHTML = `
      <div class="gallery-media">
        <img src="${item.src}" alt="${t.alt}" class="gallery-fallback-img" />
        <canvas class="gallery-gl-canvas" aria-hidden="true"></canvas>
        <div class="gallery-index">${item.num}</div>
      </div>
      <div class="gallery-meta">
        <div>
          <span class="gallery-tag">${t.tag}</span>
          <h3 class="gallery-title">${t.title}</h3>
        </div>
        <p class="gallery-copy">${t.copy}</p>
      </div>
    `;

    article.addEventListener('click', () => {
      options.onSelectSlide?.(item, idx);
    });

    stageEl.appendChild(article);
    return { item, el: article };
  });

  function syncGalleryLanguage() {
    for (const c of cards) {
      const t = getSlideCopy(c.item);
      c.el.dataset.cursor = t.cursor;
      const img = c.el.querySelector('.gallery-fallback-img');
      if (img) img.alt = t.alt;
      const tag = c.el.querySelector('.gallery-tag');
      if (tag) tag.textContent = t.tag;
      const title = c.el.querySelector('.gallery-title');
      if (title) title.textContent = t.title;
      const copy = c.el.querySelector('.gallery-copy');
      if (copy) copy.textContent = t.copy;
    }
  }

  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) {
    return {
      refreshLanguage: syncGalleryLanguage,
      destroy() {},
    };
  }

  const instances = cards.map(({ item, el }) => {
    const canvas = el.querySelector('.gallery-gl-canvas');
    const imgEl = el.querySelector('.gallery-fallback-img');
    const gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) return null;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const uniforms = {
      hover: gl.getUniformLocation(prog, 'u_hover'),
      time: gl.getUniformLocation(prog, 'u_time'),
      mouse: gl.getUniformLocation(prog, 'u_mouse'),
      imgRes: gl.getUniformLocation(prog, 'u_imgRes'),
      canvasRes: gl.getUniformLocation(prog, 'u_canvasRes'),
    };

    const st = {
      el,
      canvas,
      gl,
      prog,
      vao,
      tex,
      uniforms,
      ready: false,
      imgW: 2160,
      imgH: 1350,
      hover: 0,
      targetHover: 0,
      mouseX: 0.5,
      mouseY: 0.5,
    };

    const img = new Image();
    img.decoding = 'async';
    img.src = item.src;
    img.onload = () => {
      st.imgW = img.naturalWidth || 2160;
      st.imgH = img.naturalHeight || 1350;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      st.ready = true;
      imgEl.style.opacity = '0';
    };

    const onEnter = () => { st.targetHover = 1; };
    const onLeave = () => { st.targetHover = 0; };
    const onMove = (ev) => {
      const r = canvas.getBoundingClientRect();
      st.mouseX = (ev.clientX - r.left) / Math.max(1, r.width);
      st.mouseY = (ev.clientY - r.top) / Math.max(1, r.height);
    };

    el.addEventListener('mouseenter', onEnter);
    el.addEventListener('mouseleave', onLeave);
    el.addEventListener('mousemove', onMove);
    return st;
  }).filter(Boolean);

  let rafId = 0;
  let visible = true;
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
  }, { rootMargin: '200px' });
  io.observe(stageEl);

  function tick(now) {
    if (visible) {
      const t = now * 0.001;
      for (const st of instances) {
        if (!st.ready) continue;
        const rect = st.canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(2, Math.round(rect.width * dpr));
        const h = Math.max(2, Math.round(rect.height * dpr));
        if (st.canvas.width !== w || st.canvas.height !== h) {
          st.canvas.width = w;
          st.canvas.height = h;
        }
        st.hover += (st.targetHover - st.hover) * 0.1;

        const { gl, prog, vao, tex, uniforms } = st;
        gl.viewport(0, 0, w, h);
        gl.useProgram(prog);
        gl.bindVertexArray(vao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1f(uniforms.hover, st.hover);
        gl.uniform1f(uniforms.time, t);
        gl.uniform2f(uniforms.mouse, st.mouseX, st.mouseY);
        gl.uniform2f(uniforms.imgRes, st.imgW, st.imgH);
        gl.uniform2f(uniforms.canvasRes, w, h);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  return {
    refreshLanguage: syncGalleryLanguage,
    destroy() {
      cancelAnimationFrame(rafId);
      io.disconnect();
    },
  };
}
