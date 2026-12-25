// LuminaTown WebGL2 微缩模型渲染引擎（Diorama Studio Renderer）
// 特性：2048×2048 实时定向 PCF 柔和阴影 + 黄金时刻暖金/冷蓝双半球光照 + 墙角接触 AO + 动态反光水波 + 奶油暖色调映射

const SHADOW_VS = `#version 300 es
layout(location=0) in vec3 aPosition;
uniform vec2 uSunCenter;
uniform float uSunRange;
void main() {
  vec2 p = aPosition.xy - uSunCenter;
  // 与主太阳光方向 (-0.42, -0.45, 0.78) 精准对齐的正交光空间投影
  float lx =  0.73 * p.x - 0.68 * p.y;
  float ly =  0.53 * p.x + 0.57 * p.y + 0.62 * aPosition.z;
  float lz = -0.42 * p.x - 0.45 * p.y + 0.78 * aPosition.z;
  gl_Position = vec4(lx / uSunRange, ly / uSunRange, clamp(-lz / (uSunRange * 1.6), -0.98, 0.98), 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

const VS = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
uniform vec4 uCamera, uProject;
uniform float uPersp, uEyeZ, uAspect;
uniform vec2 uSunCenter;
uniform float uSunRange;
out vec3 vColor;
out vec2 vUV;
out vec2 vWorld;
out float vZ;
out float vFog;
out vec3 vShadowCoord;
void main() {
  vec2 p = aPosition.xy - uCamera.xy;
  float rx = uCamera.z * p.x - uCamera.w * p.y;
  float ry = uCamera.w * p.x + uCamera.z * p.y;
  // 正交俯视（上帝微缩沙盘视角）
  float depth = .694 * ry + .72 * aPosition.z;
  vec4 ortho = vec4(rx * uProject.x, (.694 * aPosition.z - .72 * ry) * uProject.y,
                    (depth - uProject.w) * uProject.z, 1.);
  // 真 3D 第一人称透视
  float near = 6.0, far = 1600.0;
  float fwd = -ry + 44.0;
  float side = rx;
  float up = aPosition.z - uEyeZ + fwd * 0.16;
  float fov = 1.65;
  float zClip = fwd * (far + near) / (far - near) - 2.0 * far * near / (far - near);
  vec4 persp = vec4((side * fov) / uAspect, up * fov, zClip, fwd);
  gl_Position = uPersp > 0.99 ? persp : uPersp < 0.01 ? ortho : mix(ortho, persp / max(fwd, 12.0), uPersp);
  vFog = uPersp * clamp((fwd - 220.0) / 860.0, 0.0, 0.82);
  vColor = aColor;
  vWorld = aPosition.xy;
  vZ = aPosition.z;
  vUV = (aPosition.xy + vec2(3200., 2200.)) / vec2(7800., 5600.);
  // 计算光空间阴影坐标
  vec2 sp = aPosition.xy - uSunCenter;
  float lx =  0.73 * sp.x - 0.68 * sp.y;
  float ly =  0.53 * sp.x + 0.57 * sp.y + 0.62 * aPosition.z;
  float lz = -0.42 * sp.x - 0.45 * sp.y + 0.78 * aPosition.z;
  vShadowCoord = vec3(lx / uSunRange * 0.5 + 0.5, ly / uSunRange * 0.5 + 0.5, clamp(-lz / (uSunRange * 1.6), -0.98, 0.98) * 0.5 + 0.5);
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUV;
in vec2 vWorld;
in float vZ;
in float vFog;
in vec3 vShadowCoord;
uniform sampler2D uTexture;
uniform sampler2D uShadowMap;
uniform bool uGround;
uniform float uLight;
uniform float uTime;
uniform vec3 uSky;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x),
             mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y);
}

// 9-tap PCF 柔和微缩模型阴影采样
float calcShadow(vec3 sc) {
  if (sc.x < 0.01 || sc.x > 0.99 || sc.y < 0.01 || sc.y > 0.99) return 1.0;
  float bias = uGround ? 0.0012 : 0.0022;
  float texel = 1.0 / 2048.0;
  float sum = 0.0;
  for (int dx = -1; dx <= 1; dx++) {
    for (int dy = -1; dy <= 1; dy++) {
      float d = texture(uShadowMap, sc.xy + vec2(float(dx), float(dy)) * texel * 1.45).r;
      sum += (sc.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return sum / 9.0;
}

void main() {
  bool inTex = vUV.x > 0.002 && vUV.x < 0.998 && vUV.y > 0.002 && vUV.y < 0.998;
  // 清新扎实的抹茶草地底色（无缝延展全图）
  vec4 base = uGround ? (inTex ? texture(uTexture, vUV) : vec4(0.575, 0.710, 0.430, 1.0)) : vec4(vColor, 1.);
  vec3 col = base.rgb;

  if (uGround) {
    float n0 = vnoise(vWorld * 0.0075);
    float n1 = vnoise(vWorld * 0.11);
    float n2 = vnoise(vWorld * 0.42);
    float n3 = hash21(floor(vWorld * 1.5));
    if (!inTex) {
      float sp = hash21(floor(vWorld * 0.055));
      if (sp > 0.962) col = mix(col, vec3(0.49, 0.70, 0.36), 0.38);
      else if (sp < 0.016) col = mix(col, vec3(0.98, 0.89, 0.72), 0.42);
    }
    bool isWater = col.b > col.r + 0.12 && col.b > col.g - 0.06;
    bool isGrass = col.g > col.r + 0.035 && col.g > col.b + 0.05;
    if (isWater) {
      // 清澈流动水波 + 黄金时刻暖色镜面高光
      float w1 = vnoise(vWorld * 0.045 + vec2(uTime * 0.35, uTime * 0.55));
      float w2 = vnoise(vWorld * 0.11 - vec2(uTime * 0.25, -uTime * 0.42));
      float wave = (w1 * 0.6 + w2 * 0.4);
      col = mix(vec3(0.24, 0.58, 0.72), vec3(0.42, 0.76, 0.85), wave);
      float glint = smoothstep(0.75, 0.92, wave) * 0.28 * smoothstep(0.50, 0.92, uLight);
      col += vec3(1.0, 0.95, 0.82) * glint;
    } else if (isGrass) {
      float patchTint = (n0 - 0.5) * 0.07;
      float detail = (n1 - 0.5) * 0.075 + (n2 - 0.5) * 0.065 + (n3 - 0.5) * 0.03;
      col += vec3(patchTint * 0.7 + detail * 0.55, patchTint * 0.9 + detail * 0.95, patchTint * 0.35 + detail * 0.4);
    } else {
      float grit = (n2 - 0.5) * 0.035 + (n3 - 0.5) * 0.022;
      col += vec3(grit);
    }
  } else {
    // 地面接触环境光遮蔽（Ground Contact AO）：墙角、树根与车底扎实落地
    float ao = mix(0.80, 1.0, smoothstep(0.0, 8.0, vZ));
    col *= ao;
  }

  // 实时软阴影：白天呈干净柔和的微缩模型冷蓝影，夜晚自然减弱
  float sunStrength = smoothstep(0.50, 0.92, uLight);
  float sh = calcShadow(vShadowCoord);
  vec3 shadowTint = mix(vec3(0.62, 0.67, 0.78), vec3(1.0), sh);
  vec3 warmSun = mix(vec3(0.86, 0.90, 1.02), vec3(1.03, 0.99, 0.92), sunStrength);

  vec3 lit = col * uLight * warmSun * mix(vec3(1.0), shadowTint, 0.78 * sunStrength);
  // 温和饱和度提纯与轻微暖胶片对比度（绝不拉白暗部）
  float lum = dot(lit, vec3(0.299, 0.587, 0.114));
  lit = mix(vec3(lum), lit, 1.12);
  lit = clamp((lit - 0.5) * 1.06 + 0.5, 0.0, 1.0);
  lit = mix(lit, uSky, vFog);
  outColor = vec4(clamp(lit, 0.0, 1.0), base.a);
}`;

function buildProgram(gl, vsSrc, fsSrc) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vsSrc], [gl.FRAGMENT_SHADER, fsSrc]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2');
  if (!gl) throw new Error('WebGL2 unavailable');

  const program = buildProgram(gl, VS, FS);
  const shadowProg = buildProgram(gl, SHADOW_VS, SHADOW_FS);

  // 2048×2048 实时深度阴影贴图
  const SHADOW_SIZE = 2048;
  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shadowFBO = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const sCenterLoc = gl.getUniformLocation(shadowProg, 'uSunCenter');
  const sRangeLoc = gl.getUniformLocation(shadowProg, 'uSunRange');

  gl.useProgram(program);
  const camera = gl.getUniformLocation(program, 'uCamera'), project = gl.getUniformLocation(program, 'uProject');
  const light = gl.getUniformLocation(program, 'uLight'), groundPass = gl.getUniformLocation(program, 'uGround');
  const perspLoc = gl.getUniformLocation(program, 'uPersp'), eyeZLoc = gl.getUniformLocation(program, 'uEyeZ');
  const aspectLoc = gl.getUniformLocation(program, 'uAspect'), skyLoc = gl.getUniformLocation(program, 'uSky');
  const sunCenterLoc = gl.getUniformLocation(program, 'uSunCenter'), sunRangeLoc = gl.getUniformLocation(program, 'uSunRange');
  const timeLoc = gl.getUniformLocation(program, 'uTime');
  gl.uniform1i(gl.getUniformLocation(program, 'uTexture'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'uShadowMap'), 1);

  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.enable(gl.DEPTH_TEST);
  gl.polygonOffset(1, 1);

  function batch() {
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    return { vao, buffer, count: 0, capacity: 0, radius: 0 };
  }
  const floor = batch(), fixed = batch(), moving = batch();
  let vertices = new Float32Array(6144);
  let used = 0, radius = 0;
  function reset() { used = 0; radius = 0; }
  function vertex(p, red, green, blue) {
    if (used + 6 > vertices.length) {
      const larger = new Float32Array(vertices.length * 2);
      larger.set(vertices);
      vertices = larger;
    }
    radius = Math.max(radius, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
    vertices.set(p, used); used += 3;
    vertices[used++] = red; vertices[used++] = green; vertices[used++] = blue;
  }
  function upload(mesh, stream) {
    Object.assign(mesh, { count: used / 6, radius });
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    if (!stream) gl.bufferData(gl.ARRAY_BUFFER, vertices.subarray(0, used), gl.STATIC_DRAW);
    else {
      if (used * 4 > mesh.capacity) {
        mesh.capacity = vertices.byteLength;
        gl.bufferData(gl.ARRAY_BUFFER, mesh.capacity, gl.DYNAMIC_DRAW);
      }
      if (used) gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, used);
    }
  }

  const rgb = color => Number.parseInt(color.slice(1), 16);
  function face(a, b, c, color, d) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    // 黄金时刻暖金主阳光 + 清晰冷蓝背光阴影面（拉开立体明暗对比，不发灰不发白）
    const sunDot = Math.max(0, (-0.42 * nx - 0.45 * ny + 0.78 * nz) / len);
    const skyHemi = 0.5 + 0.5 * (nz / len);
    const shadeR = (0.52 + 0.46 * sunDot + 0.05 * skyHemi) / 255;
    const shadeG = (0.54 + 0.43 * sunDot + 0.06 * skyHemi) / 255;
    const shadeB = (0.61 + 0.34 * sunDot + 0.09 * skyHemi) / 255;
    const red = (color >> 16) * shadeR, green = ((color >> 8) & 255) * shadeG, blue = (color & 255) * shadeB;
    vertex(a, red, green, blue); vertex(b, red, green, blue); vertex(c, red, green, blue);
    if (d) { vertex(a, red, green, blue); vertex(c, red, green, blue); vertex(d, red, green, blue); }
  }
  function prism(bottom, top, color) {
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      face(bottom[i], bottom[j], top[j], color, top[i]);
    }
    for (let i = 1; i < bottom.length - 1; i++) {
      face(bottom[0], bottom[i + 1], bottom[i], color);
      face(top[0], top[i], top[i + 1], color);
    }
  }
  const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const circle = Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4;
    return [Math.cos(a), Math.sin(a)];
  });
  const sphere = Array.from({ length: 4 }, (_, i) => {
    const phi = ((i + 1) / 5 - .5) * Math.PI;
    return circle.map(([u, v]) => [u * Math.cos(phi), v * Math.cos(phi), Math.sin(phi)]);
  });
  const pen = {
    box(x, y, z, w, d, h, color, yaw = 0) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const ring = height => square.map(([i, j]) => {
        const u = i * w / 2, v = j * d / 2;
        return [x + u * c - v * s, y + u * s + v * c, height];
      });
      prism(ring(z - h / 2), ring(z + h / 2), rgb(color));
    },
    ball(x, y, z, rx, ry, rz, color) {
      const rings = sphere.map(ring => ring.map(([u, v, w]) => [x + rx * u, y + ry * v, z + rz * w]));
      const bottom = [x, y, z - rz];
      const top = [x, y, z + rz];
      const tint = rgb(color);
      for (let i = 0; i < circle.length; i++) {
        const j = (i + 1) % circle.length;
        face(bottom, rings[0][j], rings[0][i], tint);
        for (let k = 1; k < rings.length; k++) {
          face(rings[k - 1][i], rings[k - 1][j], rings[k][j], tint, rings[k][i]);
        }
        face(top, rings[3][i], rings[3][j], tint);
      }
    },
    rod(x1, y1, z1, x2, y2, z2, r, color) {
      const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
      const size = Math.hypot(dx, dy, dz);
      if (!size) return;
      const ax = dx / size, ay = dy / size, az = dz / size;
      const cross = Math.abs(az) < .9 ? [-ay, ax, 0] : [az, 0, -ax];
      const len = Math.hypot(...cross);
      const [ux, uy, uz] = cross.map(value => value / len);
      const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
      const ring = (x, y, z) => circle.map(([i, j]) => {
        const u = i * r;
        const v = j * r;
        return [x + u * ux + v * vx, y + u * uy + v * vy, z + u * uz + v * vz];
      });
      prism(ring(x1, y1, z1), ring(x2, y2, z2), rgb(color));
    },
    tri(a, b, c, color) { face(a, b, c, rgb(color)); },
  };

  return {
    bake(ground, build) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ground);
      gl.generateMipmap(gl.TEXTURE_2D);
      reset();
      face([-9200, -6800, 0], [10000, -6800, 0], [10000, 6800, 0], 0xffffff, [-9200, 6800, 0]);
      upload(floor, false);
      reset();
      build(pen);
      upload(fixed, false);
    },
    draw(view, build) {
      reset();
      build(pen);
      upload(moving, true);
      const { cx, cy, scale, width, height, angle, persp = 0, eyeZ = 22, sky = [0.84, 0.90, 0.96] } = view;
      if (!(width > 0 && height > 0)) return;
      const c = Math.cos(angle), s = Math.sin(angle);
      const sunRange = Math.max(700, Math.min(2600, Math.max(width, height) / Math.max(0.35, scale) * 0.95));

      // Pass 1：实时定向阴影贴图渲染（围绕镜头中心动态贴合，近景极度锐利柔和）
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shadowProg);
      gl.uniform2f(sCenterLoc, cx, cy);
      gl.uniform1f(sRangeLoc, sunRange);
      for (const mesh of [fixed, moving]) {
        if (!mesh.count) continue;
        gl.bindVertexArray(mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      // Pass 2：主场景微缩模型着色渲染
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (persp > 0.02) gl.clearColor(sky[0], sky[1], sky[2], 1.0);
      else gl.clearColor(0.665, 0.785, 0.525, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);

      const depthRange = 2 * Math.max(1, floor.radius, fixed.radius, moving.radius);
      gl.uniform4f(camera, cx, cy, c, s);
      gl.uniform4f(project, 2 * scale / width, 2 * scale / height, -1 / depthRange, -.694 * (s * cx + c * cy));
      gl.uniform1f(light, view.light);
      gl.uniform1f(perspLoc, persp);
      gl.uniform1f(eyeZLoc, eyeZ);
      gl.uniform1f(aspectLoc, width / height);
      gl.uniform3f(skyLoc, sky[0], sky[1], sky[2]);
      gl.uniform2f(sunCenterLoc, cx, cy);
      gl.uniform1f(sunRangeLoc, sunRange);
      gl.uniform1f(timeLoc, performance.now() * 0.001);

      for (const mesh of [floor, fixed, moving]) {
        if (!mesh.count) continue;
        gl.uniform1i(groundPass, mesh === floor);
        if (mesh === floor) gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.bindVertexArray(mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        if (mesh === floor) gl.disable(gl.POLYGON_OFFSET_FILL);
      }
    },
  };
}
