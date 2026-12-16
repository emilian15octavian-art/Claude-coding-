// Live .cube LUT preview on the phone: WebGL2 3D texture applied to the <video> every frame.
// The PC does the real render; this is a zero-latency look preview while choosing a grade.
const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2((p.x + 1.0) * 0.5, 1.0 - (p.y + 1.0) * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 o;
uniform sampler2D img; uniform sampler3D lut; uniform float size; uniform float amount;
void main() {
  vec3 c = texture(img, uv).rgb;
  vec3 g = texture(lut, c * ((size - 1.0) / size) + 0.5 / size).rgb;
  o = vec4(mix(c, g, amount), 1.0);
}`;

export class LutPreview {
  constructor(video, canvas) {
    this.video = video; this.canvas = canvas; this.amount = 1; this.on = false;
    const gl = (this.gl = canvas.getContext('webgl2', { premultipliedAlpha: false }));
    if (!gl) throw new Error('WebGL2 not available on this browser');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = (this.prog = gl.createProgram());
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.imgTex = gl.createTexture(); this.lutTex = gl.createTexture();
    gl.uniform1i(gl.getUniformLocation(pr, 'img'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'lut'), 1);
    this.uSize = gl.getUniformLocation(pr, 'size'); this.uAmt = gl.getUniformLocation(pr, 'amount');
  }
  /** bytes: Uint8Array RGB, .cube order (red fastest) = width r, height g, depth b. */
  setLut(bytes, size) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, size, size, size, 0, gl.RGB, gl.UNSIGNED_BYTE, bytes);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    gl.uniform1f(this.uSize, size); this.ready = true;
  }
  start() {
    this.on = true; this.canvas.hidden = false;
    const tick = () => {
      if (!this.on) return;
      const v = this.video, gl = this.gl;
      if (this.ready && v.videoWidth) {
        if (this.canvas.width !== v.videoWidth) { this.canvas.width = v.videoWidth; this.canvas.height = v.videoHeight; }
        const r = v.getBoundingClientRect(); this.canvas.style.width = `${r.width}px`; this.canvas.style.height = `${r.height}px`;
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); } catch { /* cross-origin frame: needs same-origin worker */ }
        gl.uniform1f(this.uAmt, this.amount);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (v.requestVideoFrameCallback && !v.paused) v.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
    };
    tick();
  }
  stop() { this.on = false; this.canvas.hidden = true; }
}
