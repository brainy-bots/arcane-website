/** What all shaders of the painted side share. Units are those of the land; the screen is in CSS pixels. */
export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
precision highp sampler3D;
uniform vec2 size;      // of the screen
uniform float scale;    // drawn pixels per CSS pixel
uniform vec4 lens;      // left, top, zoom, height of the eye
uniform vec4 turn;      // cos, sin, z of the eye
uniform vec4 disc;      // the moon or the sun: x, y, radius on the screen
uniform float time;     // in seconds
uniform int look;       // 0 evening, 1 ink drawing, 2 picture book
/* two groups of fires, then the gate with its torches */
vec3 groupOf(int i) { return i > 4 ? vec3(0, 0, 1) : (i & 1) == 1 ? vec3(0, 1, 0) : vec3(1, 0, 0); }
const vec3 KEY = vec3(.832, .52, -.19);   // where the light on the land comes from
`;

export const NOISE = `
float hash(vec2 q) { vec3 a = fract(vec3(q.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 q) {
  float v = 0., a = .5;
  for (int i = 0; i < 5; i++) { v += a * noise(q); q = mat2(1.6, 1.2, -1.2, 1.6) * q + 7.3; a *= .5; }
  return v;
}`;

/** From the land to the screen and back. */
export const VIEW = `
vec4 project(vec3 p) {
  float ry = p.y - lens.w, rz = p.z - turn.z;
  float up = ry * turn.x + rz * turn.y, d = rz * turn.x - ry * turn.y;
  return vec4(2. * (lens.x * d + lens.z * p.x) / size.x - d, d - 2. * (lens.y * d - lens.z * up) / size.y, d * 1.0025 - 1.00125, d);
}
float toDepth(float d) { return (1.0025 - 1.00125 / d) * .5 + .5; }
vec3 rayAt(vec2 s) { // for one unit of depth
  vec2 q = vec2(s.x - lens.x, lens.y - s.y) / lens.z;
  return vec3(q.x, q.y * turn.x - turn.y, q.y * turn.y + turn.x);
}
vec3 eye() { return vec3(0., lens.w, turn.z); }`;

/** Gusts that run across the land. x is how far things bend to the side, y how far towards the back. */
export const WIND = `
float gust(vec2 q) {
  float a = sin(dot(q, vec2(.16, .07)) - time * 1.55 + 1.4 * sin(q.y * .09 + time * .21));
  float b = sin(dot(q, vec2(.055, -.1)) - time * .8);
  return clamp(.5 + .38 * a + .24 * b, 0., 1.);
}
vec2 wind(vec2 q) {
  float g = gust(q);
  return vec2(.95, .3) * (.12 + g * g) + .07 * sin(time * vec2(5.1, 4.3) + q * 2.7) * (.4 + g);
}`;

/** Light, air and shadow of clouds, for everything that stands on the land. */
export const AIR = `
uniform sampler3D cloudy;
uniform vec4 fires[10];     // x, y, z and power
uniform int fireCount;
uniform vec3 flicker;       // two groups of fires, and the gate with its torches
const vec3 FIRE = vec3(2.1, .82, .2);
const vec3 MOON = vec3(.5, .74, 1.4) * 1.5;
float cloudShade(vec2 q) { return mix(.3, 1.15, smoothstep(.36, .62, texture(cloudy, vec3(q * .0052 - time * vec2(.011, .003), .37)).g)); }
float toGlow(vec3 v) { float a = v.x / max(v.z, .2) + .17; return exp(-a * a * 9.); }
vec3 ambient(vec3 n) {
  return look == 0 ? mix(vec3(.075, .045, .085), vec3(.1, .15, .42), n.y * .5 + .5) + vec3(.2, .07, .09) * max(-n.x * .6 + n.z * .3, 0.)
       : look == 2 ? mix(vec3(.5, .47, .42), vec3(.48, .56, .7), n.y * .5 + .5) + vec3(.26, .2, .13) * max(-n.z, 0.) : vec3(.42);
}
vec3 keyLight() { return look == 0 ? MOON : look == 2 ? vec3(1.05, .92, .68) : vec3(.75); }
vec3 airColour(vec3 v) {
  return look == 0 ? mix(vec3(.085, .1, .32), vec3(.8, .32, .22), toGlow(v) * .7) : look == 2 ? vec3(.8, .87, .95) : vec3(1);
}
/** How much of the air is in front of something, by distance. */
float airAt(float d, float y) {
  float far = 1. - exp(-max(d - 44., 0.) * (look == 0 ? .0088 : .0105));
  return clamp(far * (look == 0 ? mix(1., .8, clamp(y * .03, 0., 1.)) : .85), 0., .95);
}`;

export const FULL = `${HEAD}
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(q, 0., 1.); }`;
