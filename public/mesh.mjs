const VS = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
uniform vec4 uCamera, uProject;
uniform float uPersp, uEyeZ, uAspect;
out vec3 vColor;
out vec2 vUV;
out vec2 vWorld;
out float vFog;
void main() {
  vec2 p = aPosition.xy - uCamera.xy;
  // uCamera.zw = (cos(angle), sin(angle))
  float rx = uCamera.z * p.x - uCamera.w * p.y;
  float ry = uCamera.w * p.x + uCamera.z * p.y;
  // 正交俯视（上帝视角）
  float depth = .694 * ry + .72 * aPosition.z;
  vec4 ortho = vec4(rx * uProject.x, (.694 * aPosition.z - .72 * ry) * uProject.y,
                    (depth - uProject.w) * uProject.z, 1.);
  // 真 3D 透视（标准齐次裁剪：GPU 自动裁剪镜头背后的房屋与顶点，彻底杜绝闪屏与穿墙拉伸）
  float near = 6.0, far = 1600.0;
  float fwd = -ry + 44.0;
  float side = rx;
  float up = aPosition.z - uEyeZ + fwd * 0.16;
  float fov = 1.65;
  float zClip = fwd * (far + near) / (far - near) - 2.0 * far * near / (far - near);
  vec4 persp = vec4((side * fov) / uAspect, up * fov, zClip, fwd);
  // 用真实 w 分量混合正交与透视，平滑切换且不产生背向畸变
  gl_Position = uPersp > 0.99 ? persp : uPersp < 0.01 ? ortho : mix(ortho, persp / max(fwd, 12.0), uPersp);
  vFog = uPersp * clamp((fwd - 220.0) / 860.0, 0.0, 0.82);
  vColor = aColor;
  vWorld = aPosition.xy;
  vUV = (aPosition.xy + vec2(3200., 2200.)) / vec2(7800., 5600.);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUV;
in vec2 vWorld;
in float vFog;
uniform sampler2D uTexture;
uniform bool uGround;
uniform float uLight;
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
void main() {
  bool inTex = vUV.x > 0.002 && vUV.x < 0.998 && vUV.y > 0.002 && vUV.y < 0.998;
  vec4 base = uGround ? (inTex ? texture(uTexture, vUV) : vec4(0.655, 0.745, 0.475, 1.0)) : vec4(vColor, 1.);
  vec3 col = base.rgb;
  if (uGround) {
    // 多尺度程序化地表 PBR 肌理：大尺度草甸明暗斑块 + 近景草叶/沥青砂粒细节（全图 19200×13600 无缝一致！）
    float n0 = vnoise(vWorld * 0.008);
    float n1 = vnoise(vWorld * 0.12);
    float n2 = vnoise(vWorld * 0.45);
    float n3 = hash21(floor(vWorld * 1.6));
    if (!inTex) {
      // 给外围片区补上与核心城区草地完全一致的微草丛与小花点缀，彻底消除内外边界感
      float sp = hash21(floor(vWorld * 0.06));
      if (sp > 0.965) col = mix(col, vec3(0.45, 0.65, 0.30), 0.45);
      else if (sp < 0.015) col = mix(col, vec3(0.95, 0.88, 0.62), 0.35);
    }
    bool isGrass = col.g > col.r + 0.04 && col.g > col.b + 0.06;
    if (isGrass) {
      float patchTint = (n0 - 0.5) * 0.085;
      float detail = (n1 - 0.5) * 0.095 + (n2 - 0.5) * 0.085 + (n3 - 0.5) * 0.045;
      col += vec3(patchTint * 0.8 + detail * 0.65, patchTint * 0.95 + detail * 1.15, patchTint * 0.35 + detail * 0.45);
    } else {
      float grit = (n2 - 0.5) * 0.055 + (n3 - 0.5) * 0.04;
      col += vec3(grit);
    }
  }
  vec3 lit = mix(col * uLight, uSky, vFog);
  outColor = vec4(lit, base.a);
}`;

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2');
  if (!gl) throw new Error('WebGL2 unavailable');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const camera = gl.getUniformLocation(program, 'uCamera'), project = gl.getUniformLocation(program, 'uProject');
  const light = gl.getUniformLocation(program, 'uLight'), groundPass = gl.getUniformLocation(program, 'uGround');
  const perspLoc = gl.getUniformLocation(program, 'uPersp'), eyeZLoc = gl.getUniformLocation(program, 'uEyeZ');
  const aspectLoc = gl.getUniformLocation(program, 'uAspect'), skyLoc = gl.getUniformLocation(program, 'uSky');
  const texture = gl.createTexture();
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
    // 半球环境光 + 主太阳光方向：暖色受光面与偏冷背光面，立体感显著增强
    const sunDot = Math.max(0, (-.38 * nx - .42 * ny + .82 * nz) / len);
    const skyHemi = 0.5 + 0.5 * (nz / len);
    const shadeR = (0.58 + 0.34 * sunDot + 0.08 * skyHemi) / 255;
    const shadeG = (0.60 + 0.32 * sunDot + 0.09 * skyHemi) / 255;
    const shadeB = (0.66 + 0.25 * sunDot + 0.11 * skyHemi) / 255;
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
      const { cx, cy, scale, width, height, angle, persp = 0, eyeZ = 22, sky = [0.76, 0.87, 0.96] } = view;
      const c = Math.cos(angle), s = Math.sin(angle);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (persp > 0.02) gl.clearColor(sky[0], sky[1], sky[2], 1.0);
      else gl.clearColor(0.655, 0.745, 0.475, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!(width > 0 && height > 0)) return;
      // 世界坐标的最大绝对值乘以 2，涵盖任意旋转下的深度范围。
      const depthRange = 2 * Math.max(1, floor.radius, fixed.radius, moving.radius);
      gl.uniform4f(camera, cx, cy, c, s);
      gl.uniform4f(project, 2 * scale / width, 2 * scale / height, -1 / depthRange, -.694 * (s * cx + c * cy));
      gl.uniform1f(light, view.light);
      gl.uniform1f(perspLoc, persp);
      gl.uniform1f(eyeZLoc, eyeZ);
      gl.uniform1f(aspectLoc, width / height);
      gl.uniform3f(skyLoc, sky[0], sky[1], sky[2]);
      for (const mesh of [floor, fixed, moving]) {
        if (!mesh.count) continue;
        gl.uniform1i(groundPass, mesh === floor);
        // 仅给地面增加深度偏移，避免贴地网格闪烁。
        if (mesh === floor) gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.bindVertexArray(mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        if (mesh === floor) gl.disable(gl.POLYGON_OFFSET_FILL);
      }
    },
  };
}
