/** What is drawn anew for every picture: sky, clouds, land in its light, plants, people and fire. */
import { AIR, HEAD, NOISE, VIEW, WIND } from "./common";
import { SHADE } from "./bake";

/** Clouds with a real thickness, at a low resolution. A few steps each time; time adds them up. */
export const CLOUDS_FRAGMENT = `${HEAD}${NOISE}${VIEW}
uniform sampler3D cloudy;
uniform sampler2D before;
uniform float keep;      // how much of the last picture stays
uniform float turnNumber;
uniform vec2 full;       // pixels of this picture
out vec4 paint;
const float LOW = 66., HIGH = 170.;
float thick(vec3 p, bool fine) {
  float h = (p.y - LOW) / (HIGH - LOW);
  if (h < 0. || h > 1.) return 0.;
  vec3 q = vec3(p.x, p.y, p.z) / 300. - vec3(time * .0042, 0., time * .0011);
  float v = texture(cloudy, q).r * .72 + texture(cloudy, q * 2.13 + .4).r * .28;
  v = v * smoothstep(0., .16, h) * smoothstep(1., .35, h) - (look == 0 ? .505 : .49);
  if (fine && v > -.1) v -= texture(cloudy, q * 6.3 + time * .004).r * .22;
  return clamp(v * 7., 0., 1.);
}
void main() {
  vec2 s = vec2(gl_FragCoord.x, full.y - gl_FragCoord.y) / full * size;
  vec4 old = texelFetch(before, ivec2(gl_FragCoord.xy), 0);
  vec3 v = normalize(rayAt(s));
  if (v.y < .035) { paint = vec4(0); return; }
  vec3 moon = normalize(rayAt(disc.xy));
  float from = (LOW - lens.w) / v.y, step_ = min((HIGH - LOW) / v.y, 640.) / 26.;
  float t = from + step_ * fract(hash(gl_FragCoord.xy) + turnNumber * .618);
  float c = max(dot(v, moon), 0.);
  float forward = .75 + 1.5 * pow(c, 40.) + 1.1 * pow(c, 7.);
  float side = exp(-pow(v.x / max(v.z, .2) + .2, 2.) * 2.6);
  vec3 sum = vec3(0);
  float left = 1.;
  for (int i = 0; i < 26; i++, t += step_) {
    vec3 p = eye() + v * t;
    float d = thick(p, true);
    if (d <= 0.) continue;
    float h = (p.y - LOW) / (HIGH - LOW);
    vec3 to = look == 2 ? vec3(.4, .85, -.3) : normalize(moon + vec3(0, .25, 0));
    float over = thick(p + to * 7., false) + thick(p + to * 18., false) * 1.6 + thick(p + to * 36., false) * 2.;
    float light = exp(-over * 1.15);
    float under = exp(-thick(p + vec3(-14., -9., 10.), false) * 2.2) * (1. - h * .75);
    vec3 colour = look == 0
      ? vec3(.11, .085, .27) + vec3(.4, .5, .95) * light * forward + mix(vec3(.9, .22, .4), vec3(2.3, .85, .28), side) * under * (.08 + side * .55) * exp(-v.y * 3.) + mix(vec3(.3, .36, .75), vec3(1.5, .62, .3), side) * exp(-d * 5.) * light * .9
      : look == 2 ? mix(vec3(.72, .78, .92), vec3(1.05, 1.02, .97), light * .8 + .2 * h) : vec3(mix(.55, 1.05, light));
    float a = 1. - exp(-d * step_ * .085);
    sum += left * a * colour;
    left *= 1. - a;
    if (left < .02) break;
  }
  float seen = smoothstep(.035, .12, v.y) * mix(1., look == 1 ? 0. : .12, smoothstep(2.6, .9, length(s - disc.xy) / disc.z / 1.6));
  paint = mix(vec4(sum, 1. - left) * seen, old, keep);
}`;

/** Everything that stands still, in the light of this moment, with the sky behind and the air in front. */
export const LAND_FRAGMENT = `${HEAD}${NOISE}${VIEW}${AIR}${WIND}
uniform sampler2D material, form, warm, place, corners, clouds;
out vec4 paint;    // alpha: how much light of the moon comes through here

float stars(vec2 at) {
  vec2 cell = floor(at / 6.);
  float r = hash(cell);
  float blink = .65 + .35 * sin(time * (1. + 3. * hash(cell + 5.)) + r * 99.);
  return step(.965, r) * smoothstep(1.3, .1, length(at - (cell + .2 + .6 * vec2(hash(cell + 3.), hash(cell + 4.))) * 6.)) * (.25 + 1.3 * pow(hash(cell + 9.), 3.)) * blink;
}
vec3 skyBase(vec3 v) {
  float e = max(v.y, 0.);
  if (look == 1) return vec3(1);
  if (look == 2) return mix(vec3(1., .94, .8), vec3(.42, .7, .93), smoothstep(-.02, .34, e));
  vec3 c = mix(vec3(.3, .13, .36), vec3(.075, .1, .4), smoothstep(.02, .15, e));
  c = mix(c, vec3(.018, .045, .22), smoothstep(.11, .27, e));
  float g = toGlow(v);
  c += vec3(2.3, .82, .16) * g * exp(-e * 9.5) * 1.7 + vec3(.8, .2, .22) * (.2 + g * .8) * exp(-e * 9.) * .6;
  return c;
}
vec3 sky(vec2 s, vec3 v, out float through) {
  vec3 c = skyBase(v);
  vec4 cloud = texture(clouds, vec2(s.x, size.y - s.y) / size);
  float d = length(s - disc.xy) / disc.z;
  float body = smoothstep(1.03, .97, d);
  through = 0.;
  if (look == 0) {
    c += stars(s) * smoothstep(.1, .3, v.y);
    c += vec3(.36, .46, .85) * (.5 * exp(-max(d - 1., 0.) * .55) + .16 * exp(-d * .13));
    vec2 q = (s - disc.xy) / disc.z;
    float seas = fbm(q * 1.6 + 4.), craters = fbm(q * 5. + 9.);
    vec3 face = vec3(1.25, 1.3, 1.5) * (.55 + .8 * smoothstep(.72, .32, seas) + .2 * craters) * (1. - .28 * d * d);
    c = mix(c, face, body);
    through = (body + .5 * exp(-d * .5)) * (1. - cloud.a);
  } else if (look == 1) {
    c = mix(c, vec3(1), smoothstep(1.06, 1., d));
    c = mix(c, vec3(0), smoothstep(.07, .02, abs(d - 1.)));
    float rays = abs(fract(atan(s.y - disc.y, s.x - disc.x) / 6.2832 * 28.) - .5);
    c = mix(c, vec3(.1), smoothstep(.09, .05, rays) * smoothstep(1.35, 1.4, d) * smoothstep(2.2 + .7 * step(.5, fract(atan(s.y - disc.y, s.x - disc.x) / 6.2832 * 14.)), 1.9, d));
  } else {
    c = mix(c, vec3(1., .82, .38), smoothstep(1.06, .95, d));
    c += vec3(.22, .13, 0.) * exp(-d * .55);
  }
  if (look == 1) return mix(c, vec3(clamp(cloud.r / max(cloud.a, .01) * 1.05, .25, 1.)), smoothstep(.35, .6, cloud.a));
  return c * (1. - cloud.a) + cloud.rgb;
}
/** Light of the fires that hangs in the damp air between here and there. */
vec3 inAir(vec3 v, float d) {
  float l = length(v);
  vec3 r = v / l;
  float reach = d * l;
  vec3 sum = vec3(0);
  for (int i = 0; i < fireCount; i++) {
    vec3 q = eye() - fires[i].xyz;
    float b = dot(r, q), c = 1. / sqrt(dot(q, q) - b * b + .35);
    sum += groupOf(i) * (atan((reach + b) * c) - atan(b * c)) * c * fires[i].w;
  }
  return FIRE * dot(sum, flicker) * .0048;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec2 s = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  vec3 v = rayAt(s);
  vec4 l = texelFetch(place, at, 0);
  float d = (l.x + l.y / 255.) * 256.;
  if (d < .5) {
    gl_FragDepth = .99999;
    float through;
    vec3 c = sky(s, normalize(v), through);
    if (look == 0) c += inAir(v, 200.);
    paint = vec4(c, through);
    return;
  }
  gl_FragDepth = toDepth(d);
  vec3 p = eye() + v * d;
  vec4 a = texelFetch(material, at, 0), f = texelFetch(form, at, 0), w = texelFetch(warm, at, 0);
  vec3 body = a.rgb * a.rgb;
  vec2 xz = f.xy * 2. - 1.;
  vec3 n = vec3(xz.x, sqrt(max(1. - dot(xz, xz), 0.)) * (l.w > .5 ? 1. : -1.), xz.y);
  float corner = texelFetch(corners, at, 0).r;
  float moon = f.z * f.z * (look == 1 ? 1. : cloudShade(p.xz));
  // Gusts turn the grass, and its light side shows.
  float wave = a.a * gust(p.xz) * (look == 1 ? 0. : 1.);
  body *= 1. + wave * wave * (look == 0 ? .8 : .22);
  vec3 reach = w.rgb * w.rgb * 5.;
  vec3 light = keyLight() * moon + ambient(n) * corner;
  if (look == 0) light += FIRE * dot(reach, flicker) * (.45 + .55 * corner);
  vec3 c = body * light;
  if (look == 0) {
    vec3 r = normalize(v), back = reflect(r, n);
    float edge = pow(1. - max(dot(-r, n), 0.), 4.);
    // Puddles and wet stone show the sky and the light of the gate.
    vec3 shine = skyBase(vec3(back.x, abs(back.y), back.z)) * 1.1 + FIRE * (reach.z * flicker.z * .75 + dot(reach.xy, flicker.xy) * .3);
    float ripple = .75 + .5 * noise(p.xz * 3. + time * vec2(.5, .2));
    c = mix(c, shine * ripple, f.w * (.16 + .74 * edge));
    c += MOON * f.w * pow(max(dot(back, normalize(rayAt(disc.xy))), 0.), 30.) * .3;
    float own = w.a * w.a;
    c += vec3(3.4, 1.2, .2) * own * (own > .2 ? .82 + .18 * sin(time * 2.3 + floor(p.x / 2.35) * 7. + floor(p.y / 3.5) * 3.) : 1.);
  }
  // Mist that drifts through the valley.
  float mist = 0.;
  if (look != 1) for (int i = 0; i < 3; i++) {
    vec3 q = eye() + v * d * (.55 + .22 * float(i));
    float puff = texture(cloudy, vec3(q.x * .011 - time * .012, q.y * .03, q.z * .016 - time * .004)).g;
    mist += smoothstep(.42, .8, puff) * exp(-max(q.y - 1.5, 0.) * .21) * smoothstep(24., 60., d);
  }
  vec3 air = airColour(normalize(v));
  float veil = airAt(d, p.y);
  if (look == 1) veil *= .8;
  c = mix(c, air, clamp(veil + mist * (look == 0 ? .2 : .1), 0., .96));
  if (look == 0) c += inAir(v, d);
  paint = vec4(c, 0.);
}`;

/** Trees, grass, flowers and cloth: whatever the wind moves. */
export const MOVING_VERTEX = `${HEAD}${NOISE}${VIEW}${AIR}${WIND}
layout(location=0) in vec3 at;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 more;   // kind, sway, tint
out vec3 p;
out vec3 n;
out vec3 fire;
out float far;
out float up;
flat out vec2 k;
void main() {
  p = at; n = normal; k = more.xz;
  float sway = more.y;
  up = sway;
  vec2 w = wind(at.xz);
  if (more.x < 2.5) { // trees
    p.xz += w * sway * sway * .1;
    p.xz += sin(time * 2.6 + at.zy * 1.7 + at.x) * .025 * sway;
  } else if (more.x < 3.5 || more.x > 7.5) { // grass and flowers
    p.xz += w * sway * .62;
    p.y -= dot(w, w) * sway * .16;
    up = gust(at.xz);
  } else if (more.x < 6.5) { // cloth that hangs on a wall
    float b = sway * (.3 + gust(at.xz));
    p.z -= .08 + (.5 + .5 * sin(time * 2.7 - sway * 5. + at.x * 1.1)) * .5 * b;
    p.x += sin(time * 1.9 - sway * 3. + at.x) * .16 * b;
  } else { // flags on a pole
    float b = .55 + .6 * gust(at.xz);
    p.z += sin(sway * 5.5 - time * 7. + at.x) * .42 * sway * b;
    p.y += sin(sway * 4. - time * 5.4 + at.x) * .24 * sway - sway * sway * (1.2 - b) * .9;
    p.x -= sway * sway * (1.2 - b) * .5;
  }
  fire = vec3(0);
  for (int i = 0; i < fireCount; i++) {
    vec3 to = fires[i].xyz - p;
    float d2 = dot(to, to);
    fire += groupOf(i) * fires[i].w * (max(dot(n, to) / sqrt(d2 + .01), 0.) * .65 + .35) / (1. + d2 * .055) * exp(-d2 * .0035);
  }
  gl_Position = project(p);
  far = gl_Position.w;
}`;

export const MOVING_FRAGMENT = `${HEAD}${NOISE}${VIEW}${AIR}${SHADE}
in vec3 p;
in vec3 n;
in vec3 fire;
in float far;
in float up;
flat in vec2 k;
out vec4 paint;
const vec3 CLOTH[4] = vec3[](vec3(.62, .045, .075), vec3(.85, .5, .08), vec3(.08, .17, .52), vec3(.42, .07, .4));
void main() {
  vec3 m = normalize(n), v = normalize(p - eye()), body;
  float moon, through = 0.;
  bool cloth = k.x > 5.5 && k.x < 7.5;
  if (k.x < 2.5) {
    float s = fbm(vec2(p.x * 4. + p.z * 3., p.y * 5.));
    body = look == 0 ? mix(vec3(.02, .06, .055), vec3(.09, .19, .1), s * s * 1.6) * (.7 + .6 * k.y) : look == 1 ? vec3(.1 + .45 * s)
         : mix(vec3(.16, .44, .4), vec3(.52, .7, .32), s) * mix(vec3(1), vec3(1.2, 1., .7), k.y);
    moon = (max(dot(m, KEY), 0.) * .75 + .25) * shadow(p + m * .35, 5, hash(gl_FragCoord.xy) * 6.28);
    through = pow(1. - abs(dot(m, v)), 3.) * .5;
  } else if (k.x < 3.5) {
    body = look == 0 ? mix(vec3(.045, .115, .055), vec3(.17, .2, .07), k.y) : look == 1 ? vec3(.08) : mix(vec3(.36, .62, .26), vec3(.84, .82, .36), k.y);
    body *= .7 + .9 * up * up;
    moon = .75 * shadow(p + vec3(0, .3, 0), 3, hash(gl_FragCoord.xy) * 6.28);
  } else if (k.x > 7.5) {
    body = look == 1 ? vec3(1) : k.y < .33 ? vec3(.95, .82, .55) : k.y < .66 ? vec3(.92, .22, .3) : vec3(.5, .36, .95);
    if (look == 0) body *= .85;
    moon = .8 * shadow(p + vec3(0, .3, 0), 3, 0.);
  } else {
    vec3 c = cross(dFdx(p), dFdy(p));
    m = normalize(dot(c, v) > 0. ? -c : c);
    int i = int(k.y * 3.99);
    body = look == 1 ? vec3(i == 1 ? 1. : .06) : CLOTH[i] * (look == 2 ? 1.25 : 1.);
    float edge = k.x < 6.5 ? smoothstep(.9, .94, up) + smoothstep(.06, .03, up) : smoothstep(.12, .08, up);
    if (look != 1) body = mix(body, vec3(.9, .62, .18), clamp(edge, 0., 1.));
    moon = (max(dot(m, KEY), 0.) + .35 * max(dot(-m, KEY), 0.)) * shadow(p + KEY * .4, 4, 0.);
  }
  moon *= look == 1 ? 1. : cloudShade(p.xz);
  vec3 light = keyLight() * moon + ambient(m);
  if (look == 0) light += FIRE * dot(fire, flicker);
  vec3 c = body * light;
  if (look == 0) c += (MOON * moon * .16 + vec3(.6, .2, .16) * toGlow(v) * .2) * through;
  c = mix(c, airColour(v), airAt(far, p.y) * (look == 1 ? .8 : 1.));
  paint = vec4(c, 0.);
}`;

/** People: painted figures that always look at the viewer, lit where they stand. */
export const PEOPLE_VERTEX = `${HEAD}${NOISE}${VIEW}${AIR}${SHADE}
layout(location=0) in vec4 at;      // feet, and height
layout(location=1) in vec4 which;   // column and row in the sheet, facing 1 or -1, lean
layout(location=2) in vec4 warmth;  // direction and strength of the light of the fires
uniform vec2 sheet;                 // columns and rows
out vec2 uv;
out vec2 inside;
out vec4 fire;
out float moon, far;
out vec3 p;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  inside = c;
  float side = (c.x - .5) * which.z * at.w * .75;
  p = at.xyz + vec3(side + which.w * c.y * at.w, (c.y * 1.0 - .055) * at.w, 0.);
  uv = (which.xy + vec2(c.x, 1. - c.y)) / sheet;
  fire = warmth;
  moon = shadow(at.xyz + vec3(0, at.w * .6, -.3), 6, 0.) * (look == 1 ? 1. : cloudShade(at.xz));
  gl_Position = project(p);
  far = gl_Position.w;
}`;

export const PEOPLE_FRAGMENT = `${HEAD}${NOISE}${VIEW}${AIR}
in vec2 uv;
in vec2 inside;
in vec4 fire;
in float moon, far;
in vec3 p;
uniform sampler2D figures;
uniform vec2 sheet;
out vec4 paint;
void main() {
  vec4 a = texture(figures, uv);
  if (a.a < .35) discard;
  vec3 body = a.rgb / a.a;
  if (look == 0) body *= body * .72;
  if (look == 2) body = mix(body, vec3(1), .14) * 1.12;
  // Where the figure ends, light from the side and from behind catches the edge.
  vec2 e = vec2(.05, .035) / sheet;
  float flip = sign(dFdx(uv.x) + 1e-9);
  float right = 1. - texture(figures, uv + vec2(e.x * flip, -e.y * .5)).a;
  float left = 1. - texture(figures, uv - vec2(e.x * flip, e.y * .3)).a;
  float top = 1. - texture(figures, uv - vec2(0., e.y)).a;
  float x = clamp((right - left) * .8 + ((flip > 0. ? inside.x : 1. - inside.x) - .5) * 1.6, -1., 1.);
  vec3 n = normalize(vec3(x, .25 + top * .7, -.65));
  vec3 light = keyLight() * moon * max(dot(n, KEY), 0.) + ambient(n) * mix(.5, 1., inside.y);
  if (look == 1) light = vec3(1);
  vec3 c = body * light;
  if (look == 0) {
    float toFire = max(dot(n, fire.xyz), 0.);
    c += body * FIRE * fire.w * (.16 + toFire);
    c += MOON * (right * .32 + top * .22) * (.2 + .8 * moon) * (.12 + body);
    c += FIRE * fire.w * (fire.x > 0. ? right : left) * .16 * abs(fire.x);
  }
  vec3 v = normalize(p - eye());
  if (look != 1) c = mix(c, airColour(v), airAt(far, p.y));
  paint = vec4(c, look == 1 ? 1. : 0.); // in ink they have their own lines already
}`;

/** Fire, smoke, sparks and the shadows under people. */
export const SPRITE_VERTEX = `${HEAD}${VIEW}
layout(location=0) in vec3 at;
layout(location=1) in vec3 right;
layout(location=2) in vec3 up;
layout(location=3) in vec4 more;   // kind, seed, age, strength
out vec2 q;
flat out vec4 k;
void main() {
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  k = more;
  gl_Position = project(at + right * q.x + up * q.y);
  gl_Position.z -= .0025 * gl_Position.w;
}`;

export const SPRITE_FRAGMENT = `${HEAD}${NOISE}
uniform sampler3D cloudy;
in vec2 q;
flat in vec4 k;
out vec4 paint;    // with an alpha of 0 it adds light
void main() {
  if (k.x < .5) { // a flame
    float y = q.y * .5 + .5;
    float n = texture(cloudy, vec3(q.x * .32 + k.y, y * .42 - time * .85, k.y + time * .16)).g;
    float m = texture(cloudy, vec3(q.x * .8 + k.y, y * .95 - time * 1.7, k.y * 2.)).g;
    float x = q.x + (n - .5) * 1.5 * y + (m - .5) * .5 * y;
    float shape = 1. - abs(x) / (.6 * pow(1. - y, .7) + .03);
    float v = clamp(shape * .95 + (n - .5) * 2.6 * (y + .15) + (m - .5) * 1.1 - y * .55, 0., 1.) * smoothstep(0., .14, y) * smoothstep(1., .6, y);
    if (look == 1) { float a = smoothstep(.02, .1, v); paint = vec4(vec3(smoothstep(.2, .3, v)) * a, a); return; }
    if (look == 2) { float a = smoothstep(.05, .2, v); paint = vec4(mix(vec3(.93, .42, .2), vec3(1., .82, .35), smoothstep(.3, .7, v)) * a, a); return; }
    vec3 c = vec3(3., .5, .04) * smoothstep(.02, .4, v) + vec3(2.6, 1.9, .3) * smoothstep(.3, .75, v) + vec3(1., 1.6, 1.2) * smoothstep(.75, 1., v);
    paint = vec4(c * k.w, smoothstep(0., .4, v) * .5);
  } else if (k.x < 1.5) { // smoke
    float r = length(q);
    float n = texture(cloudy, vec3(q * .22 + k.y, k.y * 3. + k.z * .35)).r;
    float a = smoothstep(1., .1, r + (n - .5) * .9) * k.w;
    vec3 c = look == 0 ? mix(vec3(1.1, .34, .12), vec3(.11, .1, .2), smoothstep(0., .3, k.z)) + vec3(.1, .13, .24) * smoothstep(-.4, 1., q.x) : look == 1 ? vec3(.62) : vec3(.93, .92, .95);
    paint = vec4(c * a, a);
  } else if (k.x < 2.5) { // a spark
    float v = smoothstep(1., 0., length(q));
    paint = look == 0 ? vec4(vec3(4.5, 1.5, .3) * v * v * k.w, 0.) : vec4(0);
  } else { // a shadow on the ground
    float a = smoothstep(1., .15, length(q)) * k.w;
    paint = vec4((look == 2 ? vec3(.2, .24, .5) : vec3(.0)) * a, a);
  }
}`;
