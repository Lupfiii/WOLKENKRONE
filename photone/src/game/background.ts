// Dynamischer, musikreaktiver Hintergrund (WebGL-Fragment-Shader, halbe Auflösung).
// Prismatische Aurora + Lichtstrahlen aus dem Fluchtpunkt + Sternenfeld + Perspektivgitter.
// Fällt ohne WebGL auf einen CSS-Verlauf zurück.

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.0,1.0); }`;

const FRAG = `precision mediump float;
uniform vec2 uRes; uniform float uTime; uniform float uBeat; uniform vec3 uEnergy;
uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uIntensity; uniform float uRush; uniform float uFlash;
uniform vec2 uVanish; uniform float uGrid;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }
vec3 hue(float t){ return 0.5+0.5*cos(6.2831*(t+vec3(0.0,0.33,0.67))); }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; vec2 p = uv; p.x *= uRes.x/uRes.y;
  float t = uTime*0.05*(1.0+uRush*2.0);
  vec3 col = mix(vec3(0.012,0.01,0.05), vec3(0.04,0.02,0.11), uv.y);
  // Aurora (Domain-Warp)
  vec2 q = vec2(fbm(p*1.6+vec2(t,t*0.6)), fbm(p*1.6+vec2(-t*0.8,t)+5.2));
  float a = fbm(p*2.2 + q*2.4 + vec2(0.0, t*1.5));
  float band = smoothstep(0.35, 0.95, a) * (0.35 + 0.65*uv.y);
  vec3 aur = mix(uA, uB, q.x); aur = mix(aur, uC, smoothstep(0.4,0.9,q.y));
  col += aur * band * (0.35 + 0.55*uIntensity + 0.6*uEnergy.y);
  // Strahlen aus dem Fluchtpunkt
  vec2 d = uv - uVanish; d.x *= uRes.x/uRes.y;
  float ang = atan(d.y, d.x); float r = length(d);
  float rays = pow(abs(sin(ang*7.0 + uTime*0.25)), 18.0) + pow(abs(sin(ang*11.0 - uTime*0.18)), 30.0);
  col += mix(uA,uC,0.5+0.5*sin(ang*3.0+uTime*0.3)) * rays * exp(-r*1.6) * (0.07 + 0.32*uEnergy.x*uIntensity + 0.2*uRush);
  // Puls-Glow am Fluchtpunkt
  float beatPulse = exp(-uBeat*5.0);
  col += uB * exp(-r*5.0) * (0.18 + 0.45*beatPulse*uIntensity + uEnergy.x*0.35);
  // Sterne
  vec2 sp = p*vec2(140.0, 140.0); vec2 si = floor(sp);
  float st = h(si); float tw = 0.5+0.5*sin(uTime*2.0 + st*40.0);
  col += vec3(0.8,0.9,1.0) * step(0.9965, st) * tw * (1.0-uv.y*0.3) * smoothstep(0.0,0.12,length(fract(sp)-0.5)*-1.0+0.5);
  // Perspektivgitter am Boden
  if (uGrid > 0.0 && uv.y < uVanish.y) {
    float depth = (uVanish.y - uv.y);
    float z = 0.12 / max(depth, 0.001);
    float gx = (uv.x - uVanish.x) * z * 6.0;
    float gz = z * 2.0 + uTime * (0.6 + uIntensity*1.4 + uRush*3.0);
    float line = smoothstep(0.96, 1.0, abs(fract(gx)-0.5)*2.0) + smoothstep(0.94, 1.0, abs(fract(gz)-0.5)*2.0);
    col += mix(uA, uB, 0.5) * line * uGrid * smoothstep(0.0, 0.25, depth) * 0.35 * (0.5+uEnergy.x);
  }
  // Rush: Regenbogen-Schleier
  col += hue(uTime*0.15 + uv.y*0.6 + uv.x*0.3) * uRush * 0.22 * (0.6+0.4*sin(uTime*6.0));
  col += mix(uC, vec3(1.0), 0.5) * uFlash * 0.35;
  // Vignette
  float v = smoothstep(1.25, 0.35, length((uv-0.5)*vec2(1.0,1.2)));
  col *= mix(0.55, 1.0, v);
  gl_FragColor = vec4(col, 1.0);
}`;

export interface BackgroundParams {
  intensity: number;
  beatPhase: number;
  energy: [number, number, number];
  rush: number;
  flash: number;
  vanish: [number, number];
  grid: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class Background {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private palette: Array<[number, number, number]> = [hexToRgb('#5ff3ff'), hexToRgb('#8b5cff'), hexToRgb('#ff4fd8')];
  private target: Array<[number, number, number]> = this.palette.map(c => [...c] as [number, number, number]);
  private scale = 0.5;
  private lost = false;
  params: BackgroundParams = { intensity: 0.3, beatPhase: 1, energy: [0, 0, 0], rush: 0, flash: 0, vanish: [0.5, 0.86], grid: 0 };

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'bg-canvas';
    host.appendChild(this.canvas);
    this.canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.lost = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
    });
    this.init();
  }

  get ok(): boolean {
    return !!this.gl && !this.lost;
  }

  setQuality(q: 'high' | 'balanced' | 'low'): void {
    this.scale = q === 'high' ? 0.5 : q === 'balanced' ? 0.38 : 0.25;
    this.resize();
  }

  private init(): void {
    const gl = this.canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }) as WebGLRenderingContext | null;
    if (!gl) {
      this.canvas.classList.add('bg-fallback');
      return;
    }
    this.gl = gl;
    const sh = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader');
      return s;
    };
    try {
      const prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'Link');
      this.prog = prog;
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const u of ['uRes', 'uTime', 'uBeat', 'uEnergy', 'uA', 'uB', 'uC', 'uIntensity', 'uRush', 'uFlash', 'uVanish', 'uGrid']) this.loc[u] = gl.getUniformLocation(prog, u);
    } catch (e) {
      console.warn('Hintergrund-Shader deaktiviert:', e);
      this.gl = null;
      this.canvas.classList.add('bg-fallback');
    }
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, Math.round(window.innerWidth * Math.min(2, window.devicePixelRatio || 1) * this.scale));
    const h = Math.max(1, Math.round(window.innerHeight * Math.min(2, window.devicePixelRatio || 1) * this.scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl?.viewport(0, 0, w, h);
    }
  }

  setPalette(colors: [string, string, string]): void {
    this.target = colors.map(hexToRgb);
  }

  render(timeSec: number, dt: number): void {
    // Farbübergang
    const k = Math.min(1, dt * 2.5);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) this.palette[i][j] += (this.target[i][j] - this.palette[i][j]) * k;
    const gl = this.gl;
    if (!gl || this.lost || !this.prog) return;
    const P = this.params;
    gl.uniform2f(this.loc.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.loc.uTime, timeSec % 10000);
    gl.uniform1f(this.loc.uBeat, P.beatPhase);
    gl.uniform3f(this.loc.uEnergy, P.energy[0], P.energy[1], P.energy[2]);
    gl.uniform3fv(this.loc.uA, this.palette[0]);
    gl.uniform3fv(this.loc.uB, this.palette[1]);
    gl.uniform3fv(this.loc.uC, this.palette[2]);
    gl.uniform1f(this.loc.uIntensity, P.intensity);
    gl.uniform1f(this.loc.uRush, P.rush);
    gl.uniform1f(this.loc.uFlash, P.flash);
    gl.uniform2f(this.loc.uVanish, P.vanish[0], P.vanish[1]);
    gl.uniform1f(this.loc.uGrid, P.grid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
