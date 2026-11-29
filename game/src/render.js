// ---- render.js
// WebGL2 host renderer for Ink Studio splat worlds.
// Splats keep Ink Studio's 16-float layout. Each is drawn as a screen-space ellipse from its projected covariance into a
// double-resolution target, then Ink Studio's own PixelLook resolve (palette voting, contour ink, Bayer dither) runs on the GPU.
// art pixels per unit of screen: 2 doubles the old density
const DENSITY = 2;
const GFX = (() => {
  let gl, canvas, progSplat, progResolve, progBlit, fbo, colTex, depTex, depthRb, outFbo, outTex;
  let W = 0, H = 0, OW = 0, OH = 0, PX = 3;
  const PALF = new Float32Array(48 * 3);
  const MAXL = 12;

  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
uniform mat4 u_model; uniform mat4 u_view; uniform vec2 u_res; uniform float u_k; uniform float u_time; uniform vec2 u_zr;
uniform float u_scale; uniform float u_grow; uniform float u_bias; uniform float u_lpv; uniform float u_rq; uniform vec3 u_vm0; uniform vec3 u_vm1;
out vec2 v_d; out vec3 v_con; out vec3 v_col; out float v_al; out vec3 v_wp; out float v_em; out float v_dn;
float sst(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
void main(){
  vec3 p=a0.xyz; float al=a0.w; float sc=1.0*u_scale; float add=0.0;
  float kraw=a2.w; float kind=mod(kraw,16.0); float ph=a3.x, sp=a3.y, rg=a3.z, ex=a3.w; float t=u_time;
  if(kind==1.0) al*=0.62+0.38*sin(t*sp+ph);
  else if(kind==2.0){float f=t*sp/rg+ph; float pr=fract(f); p.y-=pr*rg; al*=1.-pr*pr; sc*=1.+pr*ex;}
  else if(kind==3.0){float f=t*sp/rg+ph; float pr=fract(f); p.y+=pr*rg; p.x+=sin(pr*7.+ph*50.)*0.25*pr; al*=(1.-pr)*sst(0.,0.1,pr); sc*=0.6+pr*ex;}
  else if(kind==4.0) add=0.3*sst(0.75,1.,sin(t*sp+ph));
  else if(kind==5.0){float a=t*sp; float c=cos(a), s=sin(a); p.xz=vec2(c*p.x+s*p.z, -s*p.x+c*p.z);}
  else if(kind==6.0) p.y+=sin(t*sp+ph)*rg;
  else if(kind==7.0) al*=0.82+0.18*sin(t*sp+ph);
  else if(kind==11.0){float x0=p.x; p.x+=rg*sin(t*sp+p.y*1.3+p.z*0.9+ph); p.y+=rg*0.6*sin(t*sp*1.3+x0*1.1+ph);}
  else if(kind==14.0){float hg=max(0.,p.y-ex); p.x+=rg*hg*sin(t*sp+ph); p.z+=rg*0.6*hg*sin(t*sp*0.73+ph*1.7);}
  else if(kind==15.0){float f=t*sp/rg+ph; float pr=fract(f); p.y-=pr*rg; p.x+=sin(pr*11.+ph*40.)*ex; p.z+=cos(pr*7.+ph*23.)*ex*0.6; al*=sst(0.,0.05,pr)*(1.-sst(0.92,1.,pr));}
  sc*=u_grow;
  vec4 wp=u_model*vec4(p,1.0); v_wp=wp.xyz;
  vec4 vp=u_view*wp;
  // off screen: skip the rest of the work
  vec2 cs=vp.xy*u_k/(u_res*0.5);
  if(abs(cs.x)>1.25||abs(cs.y)>1.25||al<=0.003){gl_Position=vec4(2.,2.,2.,1.);return;}
  // only the two screen rows of (view * model) are needed to project the covariance
  mat3 C=mat3(a1.x,a1.y,a1.z, a1.y,a2.x,a2.y, a1.z,a2.y,a2.z);
  vec3 r0=u_vm0, r1=u_vm1;
  vec3 t0=C*r0, t1=C*r1;
  float k2=u_k*u_k*sc*sc;
  float A=dot(r0,t0)*k2+u_lpv, B=dot(r0,t1)*k2, Cc=dot(r1,t1)*k2+u_lpv;
  float det=A*Cc-B*B;
  int vid=gl_VertexID; vec2 corner=vec2(float(vid&1)*2.-1., float((vid>>1)&1)*2.-1.);
  if(det<=1e-6){gl_Position=vec4(2.,2.,2.,1.);return;}
  float mid=0.5*(A+Cc); float l1=mid+sqrt(max(0.1,mid*mid-det));
  float r=min(ceil((al<0.999 ? max(u_rq,3.0) : u_rq)*sqrt(l1)),320.0); // the quad reaches only as far as the pass can see; see-through splats keep their whole tail
  vec2 off=corner*r;
  v_d=off; v_con=vec3(Cc,-B,A)/det;
  vec2 sp2=vp.xy*u_k+off;
  vec2 ndc=sp2/(u_res*0.5);
  float dn=clamp((-vp.z-u_zr.x)/(u_zr.y-u_zr.x),0.0,1.0);
  float flags=floor(kraw/16.0);
  if(mod(floor(flags/4.0),2.0)==1.0) dn=0.999; // drawn behind everything
  dn=max(0.0,dn-u_bias);
  v_dn=dn;
  gl_Position=vec4(ndc,dn*2.-1.,1.);
  float pk=a1.w;
  vec3 col=vec3(mod(pk,256.0),mod(floor(pk/256.0),256.0),floor(pk/65536.0))/255.0+add;
  v_col=col; v_al=al; v_em=mod(floor(flags/2.0),2.0);
}`;

  const FS = `#version 300 es
precision highp float;
in vec2 v_d; in vec3 v_con; in vec3 v_col; in float v_al; in vec3 v_wp; in float v_em; in float v_dn;
uniform vec4 u_tint; uniform vec3 u_flash; uniform vec3 u_amb; uniform vec3 u_mul; uniform float u_sd; uniform int u_pass; uniform int u_nl; uniform vec4 u_lp[${MAXL}]; uniform vec4 u_lc[${MAXL}];
uniform float u_fade; uniform int u_soft;
layout(location=0) out vec4 o_col; layout(location=1) out vec4 o_dep;
const float BY[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
void main(){
  float pw=-0.5*(v_con.x*v_d.x*v_d.x+v_con.z*v_d.y*v_d.y)-v_con.y*v_d.x*v_d.y;
  if(pw>0.0) discard;
  float g=v_al*u_fade*exp(pw);
  ivec2 q=ivec2(gl_FragCoord.xy)/int(u_sd);
  float th=(BY[(q.x&3)+((q.y&3)<<2)]+0.5)/16.0;
  if(u_pass==2){ if(g<0.004 || (u_soft==1 && v_al<0.999)) discard; } // gaussian blend: every splat, soft
  else if(u_pass==3){ if(v_al>=0.999 || g<0.01) discard; } // see-through particles, laid over the finished picture
  else if(u_pass==1){ if(v_al*u_fade<0.999 || g<0.3) discard; } // depth pass: opaque cores only
  else if(v_al*u_fade>=0.999){ if(g<0.5) discard; }
  else { if(g<0.08 || g<th*0.9) discard; }
  vec3 c=v_col;
  if(v_em<0.5){
    vec3 li=u_amb;
    for(int i=0;i<${MAXL};i++){ if(i>=u_nl) break;
      vec3 d=v_wp-u_lp[i].xyz; float r=u_lp[i].w; float f=clamp(1.0-dot(d,d)/(r*r),0.0,1.0);
      li+=u_lc[i].rgb*u_lc[i].a*f*f; }
    c*=li;
  }
  c=mix(c*u_mul,u_tint.rgb,u_tint.a)+u_flash;
  if(u_pass==3){ float a=min(v_al*u_fade*exp(pw*1.5)*1.1,0.95); o_col=vec4(c*a*1.15,v_em>0.5?a*0.45:a); o_dep=vec4(0.); return; } // a firmer edge than the scene's gaussians
  if(u_pass==2){ float a=min(g,0.995); float w=a*a*a*(v_em>0.5?3.0:1.0); o_col=vec4(c*w,w); o_dep=vec4(0.); return; } // weight peaks at the splat centre: crisp but seamless
  o_col=vec4(c,1.0); o_dep=vec4(v_dn*0.98,0.,0.,1.);
}`;

  const RS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_scene; uniform sampler2D u_depth; uniform sampler2D u_crispScene;
uniform vec3 u_pal[48]; uniform vec3 u_out[48]; uniform int u_n; uniform float u_grade; uniform float u_dither;
uniform vec3 u_hurt; uniform float u_vig;
const float BAYER[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
#define PIXEL_NATIVE
vec3 pixelNative(ivec2 p){ ivec2 q=p*2; vec3 s=vec3(0.); float n=0.;
  for(int i=0;i<4;i++){ ivec2 r=clamp(q+ivec2(i&1,i>>1),ivec2(0),textureSize(u_scene,0)-1); s+=texelFetch(u_scene,r,0).rgb; }
  vec2 sz=vec2(textureSize(u_scene,0))*0.5; vec2 c=(vec2(p)+0.5)/sz-0.5; c.x*=sz.x/sz.y;
  float v=1.0-u_vig*smoothstep(0.25,0.95,length(c));
  return s*0.25*v + u_hurt; }
__PIXELLOOK__
out vec4 o;
uniform float u_clear; uniform vec3 u_neb[3]; uniform vec2 u_camoff; uniform float u_ntime; uniform float u_nebOn; uniform float u_fine; uniform float u_nscale; uniform sampler2D u_acc; uniform float u_gauss;
float nh(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.0-2.0*f);
  return mix(mix(nh(i),nh(i+vec2(1,0)),f.x),mix(nh(i+vec2(0,1)),nh(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 q){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vn(q); q=q*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
// the abyss: drifting clouds of colour behind everything, dithered to the palette
vec3 abyssRaw(ivec2 p, float dith){
  vec2 q=(vec2(p)+u_camoff*0.45)/u_nscale;
  float n=fbm(q+vec2(u_ntime*0.02,u_ntime*0.012));
  float m=fbm(q*1.9-vec2(u_ntime*0.03,0.0)+5.0);
  float b=(BAYER[(p.x&3)+((p.y&3)<<2)]/16.0-0.47)*dith;
  vec3 c=u_pal[0];
  c=mix(c,u_neb[0],smoothstep(0.38,0.62,n+b*0.18));
  c=mix(c,u_neb[1],smoothstep(0.55,0.78,n*0.6+m*0.5+b*0.16));
  c=mix(c,u_neb[2],smoothstep(0.72,0.9,m+b*0.14)*0.85);
  return c;
}
vec3 abyss(ivec2 p){ return pixelMapped(pixelNearest(abyssRaw(p,1.0),false)); }
// fine mode: the splat picture as it is, with soft depth outlines, no palette
vec3 fineResolve(ivec2 p, out float bg){
  ivec2 sz=textureSize(u_scene,0)-1;
  float d=texelFetch(u_depth,p,0).r;
  bg=d>=0.995?1.0:0.0;
  vec2 sz2=vec2(textureSize(u_scene,0)); vec2 cc=(vec2(p)+0.5)/sz2-0.5; cc.x*=sz2.x/sz2.y;
  float v=1.0-u_vig*smoothstep(0.25,0.95,length(cc));
  vec3 back=(u_nebOn>0.5?abyssRaw(p,0.0):u_pal[0]);
  if(u_gauss>0.5){
    // weighted blend: average colour of the gaussians here, and their coverage over the background
    vec4 A=texelFetch(u_acc,p,0);
    vec3 col=A.a>1e-4?A.rgb/A.a:back;
    float cov=1.0-exp(-A.a*14.0);
    vec3 c=mix(back,col,cov);
    if(bg<0.5){
      float e=0.0;
      for(int i=0;i<4;i++){ ivec2 of=ivec2(i==0?1:i==1?-1:0, i==2?1:i==3?-1:0)*2;
        float dn=texelFetch(u_depth,clamp(p+of,ivec2(0),sz),0).r; e=max(e,dn-d); }
      c=mix(c,u_pal[1]*0.6,smoothstep(0.03,0.08,e)*0.4);
    }
    bg=cov<0.02?1.0:0.0;
    return c*v+u_hurt*(1.0-bg);
  }
  if(bg>0.5) return back*v;
  vec3 c=texelFetch(u_scene,p,0).rgb;
  float e=0.0;
  for(int i=0;i<4;i++){ ivec2 of=ivec2(i==0?1:i==1?-1:0, i==2?1:i==3?-1:0)*2;
    float dn=texelFetch(u_depth,clamp(p+of,ivec2(0),sz),0).r; e=max(e,dn-d); }
  c=mix(c,u_pal[1]*0.6,smoothstep(0.012,0.04,e)*0.75);
  return c*v+u_hurt;
}
void main(){ ivec2 p=ivec2(gl_FragCoord.xy);
  if(u_fine>0.5){ float bg; vec3 c=fineResolve(p,bg); o=vec4(c,bg>0.5?u_clear:1.0); return; }
  if(pixelDepth(p)>=0.995){o=vec4(u_nebOn>0.5?abyss(p):u_pal[0],u_clear);return;} o=vec4(pixelResolve(p),1.0); }`;

  const BS = `#version 300 es
precision mediump float; uniform sampler2D u_t; uniform vec2 u_sz; uniform vec2 u_cv; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy/u_cv; o=texture(u_t,uv); }`;
  const QV = `#version 300 es
void main(){ vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*4.0-1.0; gl_Position=vec4(p,0.,1.); }`;

  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => i + 1 + ': ' + l).join('\n'));
    return s;
  }
  function prog(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    p.u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const nm = info.name.replace(/\[0\]$/, '');
      p.u[nm] = gl.getUniformLocation(p, info.name);
    }
    return p;
  }
  function tex(w, h, fmt, ifmt, type) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function init(cv, palette) {
    canvas = cv;
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    progSplat = prog(VS, FS);
    progResolve = prog(QV, RS.replace('__PIXELLOOK__', PIXELLOOK_GLSL).replace('DENSITY_F', String(DENSITY)));
    progBlit = prog(QV, BS);
    palette.forEach((h, i) => {
      PALF[i * 3] = ((h >> 16) & 255) / 255;
      PALF[i * 3 + 1] = ((h >> 8) & 255) / 255;
      PALF[i * 3 + 2] = (h & 255) / 255;
    });
    GFX.npal = palette.length;
    GFX.bg = [PALF[0], PALF[1], PALF[2]];
    GFX.vaoEmpty = gl.createVertexArray();
    floatOK = !!gl.getExtension('EXT_color_buffer_float');
    GFX.gaussOK = floatOK;
  }

  // a render target: double-resolution colour + depth for the splats, and the resolved art-pixel image
  function makeTarget(ow, oh, old, ss) {
    ss = ss || 2;
    if (old) {
      [old.colTex, old.depTex, old.outTex].forEach(t => gl.deleteTexture(t));
      gl.deleteRenderbuffer(old.depthRb);
    }
    const T = old || { fbo: gl.createFramebuffer(), outFbo: gl.createFramebuffer() };
    T.OW = ow; T.OH = oh; T.W = ow * ss; T.H = oh * ss; T.ss = ss;
    T.colTex = tex(T.W, T.H, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE);
    T.depTex = tex(T.W, T.H, gl.RED, gl.R8, gl.UNSIGNED_BYTE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.colTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, T.depTex, 0);
    T.depthRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, T.depthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, T.W, T.H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.depthRb);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    if (old && old.accTex) { gl.deleteTexture(old.accTex); old.accTex = null; }
    if (ss === 1 && floatOK) {
      T.accTex = tex(T.W, T.H, gl.RGBA, gl.RGBA16F, gl.HALF_FLOAT);
      if (!T.afbo) T.afbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.afbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.accTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.depthRb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteTexture(T.accTex); T.accTex = null; }
    }
    T.outTex = tex(T.OW, T.OH, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.outFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.outTex, 0);
    // at full resolution the output shares the scene's depth, so see-through particles can be laid on top and still hide behind things
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ss === 1 ? T.depthRb : null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return T;
  }
  let mainT = null, curT = null, floatOK = false;
  function useTarget(T) {
    curT = T;
    W = T.W; H = T.H; OW = T.OW; OH = T.OH;
    fbo = T.fbo; colTex = T.colTex; depTex = T.depTex; outFbo = T.outFbo; outTex = T.outTex;
  }
  function resize(cssW, cssH, dpr, q) {
    const cw = Math.round(cssW * dpr), ch = Math.round(cssH * dpr);
    q = q || 1;
    // pixel mode: about 600 art pixels on the shorter side (fewer when the device is struggling)
    PX = Math.max(1, Math.round(Math.min(cw, ch) / (300 * DENSITY * q)));
    if (Math.max(cw, ch) / PX > 640 * DENSITY * q) PX = Math.ceil(Math.max(cw, ch) / (640 * DENSITY * q));
    const refOW = Math.ceil(cw / PX), refOH = Math.ceil(ch / PX);
    let ow = refOW, oh = refOH, ss = 2;
    if (GFX.fine) {
      // fine mode: draw straight at screen resolution, no palette, no supersampling
      const f = Math.min(1, q * 1.15);
      ow = Math.ceil(cw * f); oh = Math.ceil(ch * f); ss = 1; PX = 1 / f;
      canvas.width = ow; canvas.height = oh;
    } else {
      canvas.width = ow * PX;
      canvas.height = oh * PX;
    }
    mainT = makeTarget(ow, oh, mainT, ss);
    useTarget(mainT);
    GFX.W = W; GFX.H = H; GFX.OW = OW; GFX.OH = OH; GFX.PX = PX; GFX.D = DENSITY;
    GFX.refOW = refOW; GFX.refOH = refOH;
    // how many internal pixels this target has for each internal pixel of pixel mode: the camera scales by it
    GFX.kScale = (ow * ss) / (refOW * 2);
    GFX.hudW = Math.ceil(refOW / DENSITY); GFX.hudH = Math.ceil(refOH / DENSITY);
    GFX.hudScale = OW / GFX.hudW;
  }
  // render a small picture of real models with the same pipeline; returns a transparent canvas
  const iconTs = {};
  function icon(size, cam, drawFn, o) {
    const T = iconTs[size] || (iconTs[size] = makeTarget(size, size));
    const saved = cam0();
    useTarget(T);
    setCamera(cam);
    begin(Object.assign({ amb: 1.05, time: 1, lights: [] }, o || {}));
    drawFn();
    end(false, true);
    const px = new Uint8Array(size * size * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.outFbo);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    useTarget(mainT);
    if (saved) setCamera(saved);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const img = x.createImageData(size, size);
    // flip vertically
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    x.putImageData(img, 0, 0);
    return c;
  }
  function cam0() { return cam ? Object.assign({}, cam) : null; }
  // a splat buffer: Float32Array of 16 floats per splat, uploaded once (or every frame when dynamic)
  function buffer(data, count, dynamic) {
    const b = { vbo: gl.createBuffer(), vao: gl.createVertexArray(), count, cap: count };
    gl.bindVertexArray(b.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    if (!dynamic) b.data = data; // kept so a drawn model can be caught splat by splat (bodies breaking apart)
    return b;
  }
  function update(b, data, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo);
    if (count > b.cap) {
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      b.cap = data.length / 16;
    } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * 16);
    b.count = count;
  }
  function free(b) {
    gl.deleteBuffer(b.vbo);
    gl.deleteVertexArray(b.vao);
  }

  let cam = null;
  const view = new Float32Array(16);
  // ortho camera looking at target from yaw/pitch; k = internal pixels per world unit
  function setCamera(c) {
    cam = c;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const f = [cp * Math.sin(c.yaw), sp, cp * Math.cos(c.yaw)]; // from target towards the eye
    const z = f, x = [z[2], 0, -z[0]];
    const xl = Math.hypot(x[0], x[2]);
    x[0] /= xl; x[2] /= xl;
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const k = c.k;
    // snap the target to whole output pixels so the art does not shimmer as the camera follows
    let tx = x[0] * c.target[0] + x[1] * c.target[1] + x[2] * c.target[2];
    let ty = y[0] * c.target[0] + y[1] * c.target[1] + y[2] * c.target[2];
    const tz = z[0] * c.target[0] + z[1] * c.target[1] + z[2] * c.target[2];
    tx = Math.round((tx * k) / 2) * 2 / k + (W % 4 ? 0.5 / k : 0);
    ty = Math.round((ty * k) / 2) * 2 / k + (H % 4 ? 0.5 / k : 0);
    const D = 60;
    view.set([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -tx, -ty, -tz - D, 1]);
    GFX.camX = x; GFX.camY = y; GFX.camZ = z; GFX.camT = [tx, ty, tz];
  }
  // world point to output-pixel coordinates (origin top-left)
  function project(p) {
    const vx = GFX.camX[0] * p[0] + GFX.camX[1] * p[1] + GFX.camX[2] * p[2] - GFX.camT[0];
    const vy = GFX.camY[0] * p[0] + GFX.camY[1] * p[1] + GFX.camY[2] * p[2] - GFX.camT[1];
    // the splat shader places a point vp*k internal pixels from the centre; output pixels are OW/W of those
    const f = cam.k * (OW / W);
    return [OW / 2 + vx * f, OH / 2 - vy * f];
  }
  // output pixel back onto the ground plane y = h
  function unproject(sx, sy, h) {
    const f = cam.k * (OW / W);
    const vx = (sx - OW / 2) / f + GFX.camT[0], vy = -(sy - OH / 2) / f + GFX.camT[1];
    const X = GFX.camX, Y = GFX.camY, Z = GFX.camZ;
    // p = X*vx + Y*vy + Z*s, solve p.y = h
    const s = (h - X[1] * vx - Y[1] * vy) / Z[1];
    return [X[0] * vx + Y[0] * vy + Z[0] * s, h, X[2] * vx + Y[2] * vy + Z[2] * s];
  }

  let lights = [], amb = 1, time = 0, hurt = [0, 0, 0], vig = 0, neb = null;
  const stats = { splats: 0, draws: 0 };
  function begin(o) {
    stats.splats = 0; stats.draws = 0;
    lights = o.lights || [];
    amb = o.amb ?? 1;
    time = o.time || 0;
    hurt = o.hurt || [0, 0, 0];
    vig = o.vig || 0;
    neb = o.neb || null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, W, H);
    gl.clearBufferfv(gl.COLOR, 0, [GFX.bg[0], GFX.bg[1], GFX.bg[2], 1]);
    gl.clearBufferfv(gl.COLOR, 1, [1, 0, 0, 1]);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.useProgram(progSplat);
    const u = progSplat.u;
    gl.uniformMatrix4fv(u.u_view, false, view);
    gl.uniform2f(u.u_res, W, H);
    gl.uniform1f(u.u_k, cam.k);
    gl.uniform1f(u.u_time, time);
    gl.uniform2f(u.u_zr, 30, 90);
    if (amb.length) gl.uniform3f(u.u_amb, amb[0], amb[1], amb[2]);
    else gl.uniform3f(u.u_amb, amb, amb, amb);
    const n = Math.min(MAXL, lights.length);
    const lp = new Float32Array(MAXL * 4), lc = new Float32Array(MAXL * 4);
    for (let i = 0; i < n; i++) {
      const L = lights[i];
      lp.set([L.p[0], L.p[1], L.p[2], L.r], i * 4);
      lc.set([L.c[0], L.c[1], L.c[2], L.i], i * 4);
    }
    gl.uniform1i(u.u_nl, n);
    gl.uniform1i(u.u_pass, 0);
    rec = gaussOn() && !o.icon ? [] : null;
    gl.uniform1f(u.u_sd, GFX.fine ? 1 : 2);
    gl.uniform4fv(u.u_lp, lp);
    gl.uniform4fv(u.u_lc, lc);
  }
  const IDM = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  // o: model (Float32Array 16), tint [r,g,b,a], flash [r,g,b], fade, scale, grow
  // in gaussian mode the frame's draws are recorded, then replayed twice: depth cores, then soft blending
  let rec = null;
  function gaussOn() { return GFX.fine && curT && curT.accTex && GFX.gauss !== false; }
  let cap = null;
  function capture(list) { cap = list; }
  function draw(b, o) {
    if (!b || !b.count) return;
    o = o || {};
    if (cap) { if (b.data) cap.push([b, new Float32Array(o.model || IDM), o]); return; }
    stats.splats += o.count ?? b.count; stats.draws++;
    if (rec) {
      const c = Object.assign({}, o);
      if (o.model) c.model = new Float32Array(o.model);
      c.time = o.time ?? time;
      rec.push([b, c]);
      return;
    }
    drawNow(b, o);
  }
  function drawNow(b, o) {
    const u = progSplat.u;
    const m = o.model || IDM;
    gl.uniformMatrix4fv(u.u_model, false, m);
    // rows 0 and 1 of (view * model), upper 3x3, column-major inputs
    const r0 = [0, 0, 0], r1 = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
      r0[j] = view[0] * m[j * 4] + view[4] * m[j * 4 + 1] + view[8] * m[j * 4 + 2];
      r1[j] = view[1] * m[j * 4] + view[5] * m[j * 4 + 1] + view[9] * m[j * 4 + 2];
    }
    gl.uniform3f(u.u_vm0, r0[0], r0[1], r0[2]);
    gl.uniform3f(u.u_vm1, r1[0], r1[1], r1[2]);
    const t = o.tint || [0, 0, 0, 0];
    gl.uniform4f(u.u_tint, t[0], t[1], t[2], t[3]);
    const mu = o.mul || [1, 1, 1];
    gl.uniform3f(u.u_mul, mu[0], mu[1], mu[2]);
    const f = o.flash || [0, 0, 0];
    gl.uniform3f(u.u_flash, f[0], f[1], f[2]);
    gl.uniform1f(u.u_fade, o.fade ?? 1);
    // in the blend pass each gaussian is widened so neighbours overlap into a continuous surface
    gl.uniform1f(u.u_scale, (o.scale ?? 1) * (passNow === 1 || passNow === 2 ? GSCALE : 1));
    gl.uniform1f(u.u_lpv, passNow === 1 || passNow === 2 ? 0.55 : 0.3);
    gl.uniform1f(u.u_rq, window.__rq0 ? 3.0 : RQ[passNow]);
    gl.uniform1f(u.u_grow, o.grow ?? 1);
    gl.uniform1f(u.u_bias, (o.bias ?? 0) + (passNow === 3 ? 0.008 : passNow === 2 ? 0.0025 : 0)); // see-through particles sit a little in front: a floor splat is one depth across its whole disc
    gl.uniform1i(u.u_soft, o.soft ? 1 : 0);
    if (passNow !== 2) gl.depthMask(!o.noDepth);
    gl.uniform1f(u.u_time, o.time ?? time);
    gl.bindVertexArray(b.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.count ?? b.count);
  }
  let passNow = 0, softList = null;
  // how many standard deviations each pass's quads need: the depth pass keeps only cores (g>0.3), the blend
  // pass weighs by g^3 so its tails vanish by ~2.4σ, the particle pass fades at ~2.5σ; pixel mode cuts at g>0.08
  const RQ = [2.3, 1.65, 2.4, 2.6];
  const GSCALE = 1.08;
  function replay() {
    const list = rec;
    rec = null;
    softList = list.filter(d => d[1].soft);
    const u = progSplat.u;
    // pass 1: opaque cores write depth (and the depth image used for outlines)
    passNow = 1;
    gl.uniform1i(u.u_pass, 1);
    for (const [b, o] of list) if (!o.noDepth) drawNow(b, o);
    // pass 2: every splat as a soft gaussian, summed into the accumulation buffer
    passNow = 2;
    gl.bindFramebuffer(gl.FRAMEBUFFER, curT.afbo);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1i(u.u_pass, 2);
    for (const [b, o] of list) drawNow(b, o);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.uniform1i(u.u_pass, 0);
    passNow = 0;
  }
  function end(toCanvas, clear) {
    if (rec) replay();
    gl.depthMask(true);
    gl.bindVertexArray(GFX.vaoEmpty);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
    gl.viewport(0, 0, OW, OH);
    gl.useProgram(progResolve);
    const u = progResolve.u;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colTex);
    gl.uniform1i(u.u_scene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, depTex);
    gl.uniform1i(u.u_depth, 1);
    if (u.u_crispScene) gl.uniform1i(u.u_crispScene, 0);
    gl.uniform3fv(u.u_pal, PALF);
    if (u.u_out) gl.uniform3fv(u.u_out, PALF);
    gl.uniform1i(u.u_n, GFX.npal);
    gl.uniform1f(u.u_grade, 0);
    gl.uniform1f(u.u_dither, 0.1);
    gl.uniform3f(u.u_hurt, hurt[0], hurt[1], hurt[2]);
    gl.uniform1f(u.u_vig, vig);
    if (u.u_clear) gl.uniform1f(u.u_clear, clear ? 0 : 1);
    gl.uniform1f(u.u_fine, GFX.fine && !clear ? 1 : 0);
    const gz = GFX.fine && !clear && curT.accTex && GFX.gauss !== false;
    gl.uniform1f(u.u_gauss, gz ? 1 : 0);
    if (gz) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, curT.accTex); gl.uniform1i(u.u_acc, 2); gl.activeTexture(gl.TEXTURE0); }
    else if (u.u_acc) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, colTex); gl.uniform1i(u.u_acc, 2); gl.activeTexture(gl.TEXTURE0); }
    gl.uniform1f(u.u_nscale, 70 * DENSITY * (GFX.fine && !clear ? OW / GFX.refOW : 1));
    gl.uniform1f(u.u_nebOn, neb && !clear ? 1 : 0);
    if (neb) {
      const nb = new Float32Array(9);
      neb.forEach((i, k) => nb.set([PALF[i * 3], PALF[i * 3 + 1], PALF[i * 3 + 2]], k * 3));
      gl.uniform3fv(u.u_neb, nb);
      gl.uniform2f(u.u_camoff, (GFX.camT[0] * cam.k) / 2, (GFX.camT[1] * cam.k) / 2);
      gl.uniform1f(u.u_ntime, time);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (softList && softList.length && gz && W === OW) {
      // pass 3: see-through particles blended over the resolved picture, depth-tested against the scene
      gl.useProgram(progSplat);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      passNow = 3;
      gl.uniform1i(progSplat.u.u_pass, 3);
      for (const [b, o] of softList) drawNow(b, o);
      passNow = 0;
      gl.uniform1i(progSplat.u.u_pass, 0);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.bindVertexArray(GFX.vaoEmpty);
    }
    softList = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (toCanvas === false) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(progBlit);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, outTex);
    gl.uniform1i(progBlit.u.u_t, 0);
    gl.uniform2f(progBlit.u.u_cv, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { fine: false, stats, init, resize, icon, buffer, update, free, setCamera, project, unproject, begin, draw, capture, end, get gl() { return gl; } };
})();

