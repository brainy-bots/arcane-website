/** What never changes: materials, directions, distances, the moon's shadows and where the fires reach. */
import { HEAD, NOISE, VIEW } from "./common";

export const SHADOW_VERTEX = `${HEAD}
layout(location=0) in vec3 at;
uniform mat4 sun;
void main() { gl_Position = sun * vec4(at, 1.); }`;
export const SHADOW_FRAGMENT = `${HEAD}
void main() {}`;

/** Needs \`shade\` and \`sun\`. */
export const SHADE = `
uniform mat4 sun;
uniform sampler2DShadow shade;
float shadow(vec3 p, int taps, float turned) {
  vec3 s = (sun * vec4(p, 1.)).xyz * .5 + .5;
  if (any(lessThan(s.xy, vec2(.01))) || any(greaterThan(s.xy, vec2(.99)))) return 1.;
  float v = 0.;
  for (int i = 0; i < taps; i++) {
    float a = turned + float(i) * 2.4, l = sqrt((float(i) + .5) / float(taps)) * .0019;
    v += texture(shade, vec3(s.xy + vec2(cos(a), sin(a)) * l, s.z - .0022));
  }
  return v / float(taps);
}`;

export const BAKE_VERTEX = `${HEAD}${VIEW}
layout(location=0) in vec3 at;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 more;   // kind, sway, tint
out vec3 p;
out vec3 n;
flat out float k;
out float far;
void main() { p = at; n = normal; k = more.x; gl_Position = project(at); far = gl_Position.w; }`;

export const BAKE_FRAGMENT = `${HEAD}${NOISE}${SHADE}
in vec3 p;
in vec3 n;
flat in float k;
in float far;
uniform vec4 fires[10];
uniform int fireCount;
uniform vec4 door;       // the gate: x, ground, z
layout(location=0) out vec4 material;  // colour, and how much grass grows there
layout(location=1) out vec4 form;      // direction, light of the moon, how wet
layout(location=2) out vec4 warm;      // fires in two groups, the gate, and light of its own
layout(location=3) out vec4 place;     // distance

void main() {
  vec3 m = normalize(n);
  vec3 body = vec3(.2);
  float own = 0., wet = 0., green = 0.;
  if (k < .5) { // land
    float big = fbm(p.xz * .09), small = fbm(p.xz * 1.1), fine = noise(p.xz * 5.);
    float way = p.x - door.x + (fbm(vec2(p.z * .11, 2.)) - .5) * 9. * smoothstep(0., 22., door.z - p.z);
    float path = smoothstep(4.4, 1.4, abs(way) + small * 2.2) * step(p.z, door.z + 2.);
    float rock = smoothstep(.83, .62, m.y + (small - .5) * .3);
    float e = .16;
    vec2 q = p.xz * 1.1;
    vec2 grad = vec2(fbm(q + vec2(e, 0)) - small, fbm(q + vec2(0, e)) - small) / e;
    m = normalize(m - vec3(grad.x, 0., grad.y) * (.5 + rock * .9) * (look == 2 ? .3 : 1.));
    green = (1. - path) * (1. - rock);
    if (look == 0) {
      vec3 turf = mix(vec3(.035, .09, .05), vec3(.12, .15, .055), smoothstep(.3, .7, big)) * (.5 + small + fine * .35);
      vec3 stone = mix(vec3(.13, .12, .16), vec3(.31, .27, .29), fbm(p.xz * vec2(.7, .35) + p.y * .8));
      float cobble = noise(p.xz * 2.6);
      vec3 earth = vec3(.24, .17, .125) * (.4 + .8 * small + .35 * cobble);
      wet = path * smoothstep(.52, .34, small + (cobble - .5) * .25);
      body = mix(mix(turf, stone, rock), earth * (1. - wet * .55), path);
      m = normalize(mix(m, vec3(0, 1, 0), wet * .9));
    } else if (look == 1) body = vec3(mix(mix(.86, .62, rock), 1., path));
    else {
      vec3 field = mix(vec3(.42, .68, .32), vec3(.8, .8, .42), smoothstep(.35, .62, big));
      field = mix(field, vec3(.36, .64, .46), smoothstep(.5, .72, fbm(p.xz * .16 + 30.)) * .75);
      body = mix(mix(field, vec3(.68, .62, .78), rock), vec3(.98, .86, .64), path);
    }
  } else if (k < 1.5) { // buildings
    if (abs(m.y) < .2) {
      vec3 t = normalize(vec3(m.z, 0, -m.x));
      float u = dot(p, t), v = p.y - door.y;
      float row = floor(v / .62), w = 1.25;
      float col = u / w + .5 * mod(row, 2.) + hash(vec2(row, 4.)) * .35;
      vec2 f = vec2(fract(col) * w, fract(v / .62) * .62), id = vec2(floor(col), row);
      vec2 rim = min(f, vec2(w, .62) - f);
      float joint = smoothstep(.015, .085, min(rim.x, rim.y) - noise(vec2(u, v) * 6.) * .035);
      float stain = fbm(vec2(u * .55, v * .13) + 3.), grain = fbm(vec2(u, v) * 3.);
      vec2 c = vec2(u / 2.35, (v - 1.2) / 3.5), cell = floor(c), g = (fract(c) - .5) * vec2(2.35, 3.5);
      bool high = p.z > door.z + 4. && v > 9.5;
      float arch = max(abs(g.x) - .29, max(-g.y - .75, length(vec2(g.x, max(g.y - .35, 0.))) - .38));
      float inside = high ? smoothstep(.03, -.03, arch) : 0.;
      if (look == 0) {
        vec3 stone = mix(vec3(.25, .22, .25), vec3(.52, .44, .4), hash(id) * .7 + hash(id + 31.) * .3) * (.7 + .6 * grain) * mix(.6, 1.15, stain);
        stone *= mix(.55, 1., joint);
        float damp = smoothstep(4.5, -.5, v + stain * 5. - 2.);
        stone = mix(stone, vec3(.09, .12, .05) * (.6 + grain), damp * .75);
        m = normalize(m + t * ((hash(id + 5.) - .5) * .3 + (f.x < .12 ? -.5 : f.x > w - .12 ? .5 : 0.) * (1. - joint)) + vec3(0, (hash(id + 8.) - .5) * .3 + (f.y > .5 ? .6 : f.y < .1 ? -.5 : 0.) * (1. - joint), 0));
        float bars = 1. - .8 * smoothstep(.055, .025, min(abs(g.x), abs(fract(g.y * 1.6) - .5) / 1.6));
        float on = step(.32, hash(cell + 2.));
        body = mix(stone * (high ? mix(1.5, 1., smoothstep(0., .16, arch)) : 1.), vec3(.03, .035, .07), inside);
        own = high ? on * (inside * bars * (.55 + .3 * hash(cell + 7.)) + .05 * exp(-max(arch, 0.) * 2.4) * (1. - inside)) : 0.;
      } else if (look == 1) {
        float some = step(.62, hash(id + 1.)) * step(.35, stain);
        body = vec3(mix(mix(.95, .3, (1. - joint) * some), 0., inside));
      } else {
        vec3 stone = mix(vec3(.98, .86, .68), vec3(.93, .72, .62), hash(id) * .7 + stain * .3);
        body = mix(mix(stone * .82, stone, joint), vec3(.3, .4, .6), inside);
        body = mix(body, vec3(.5, .7, .38), smoothstep(3.4, 0., v + stain * 5. - 1.5) * .85);
      }
    } else if (m.y < .9) { // roofs
      float a = atan(m.x, -m.z), row = floor(p.y / .42);
      vec3 t = normalize(vec3(m.z, 0, -m.x));
      float c = dot(p, t) / .5 + .5 * mod(row, 2.);
      float tile = mix(.35, 1., smoothstep(0., .3, fract(p.y / .42))) * mix(.6, 1., smoothstep(0., .14, .5 - abs(fract(c) - .5)));
      float each = hash(vec2(floor(c), row + a));
      if (look == 0) { body = mix(vec3(.13, .15, .27), vec3(.25, .22, .36), each) * tile; m = normalize(m + vec3(0, .3 * (each - .5), 0)); wet = .35 * tile; }
      else if (look == 1) body = vec3(mix(.1, .45, tile));
      else body = mix(vec3(.8, .3, .28), vec3(.94, .48, .34), each) * mix(.82, 1., tile);
    } else body = look == 0 ? vec3(.32, .29, .32) * (.6 + .5 * fbm(p.xz * 2.)) : look == 1 ? vec3(1) : vec3(1., .92, .78);
  } else if (k < 4.5 && k > 3.5) { // the open gate
    float v = clamp((p.y - door.y) / 6.6, 0., 1.);
    float bars = max(smoothstep(.09, .05, abs(fract(p.x * 1.6 + .5) - .5)), smoothstep(.09, .05, abs(fract(p.y * 1.3) - .5))) * step(.52, v);
    body = look == 1 ? vec3(bars * .85) : look == 2 ? mix(vec3(.5, .36, .44), vec3(.26, .24, .4), v) * (1. - bars * .5) : vec3(.02);
    own = look == 0 ? (.62 - v * .5) * (1. - bars * .95) : 0.;
  } else body = look == 2 ? vec3(.46, .33, .3) : look == 0 ? vec3(.12, .08, .065) : vec3(.05); // wood

  float lit = max(dot(m, KEY), 0.);
  if (lit > 0.) lit *= shadow(p + normalize(n) * .14, 18, hash(gl_FragCoord.xy) * 6.28);
  vec3 reach = vec3(0);
  for (int i = 0; i < fireCount; i++) {
    vec3 to = fires[i].xyz - p;
    float d2 = dot(to, to);
    float v = fires[i].w * (max(dot(m, to) / sqrt(d2 + .01), 0.) * .85 + .15) / (1. + d2 * .055) * exp(-d2 * .0035);
    reach += groupOf(i) * v;
  }
  if (k > 3.5 && k < 4.5) reach = vec3(0);
  material = vec4(sqrt(body), green);
  form = vec4(m.xz * .5 + .5, sqrt(lit), wet);
  warm = vec4(sqrt(reach * .2), sqrt(own));
  float d = clamp(far / 256., 0., .99999);
  place = vec4(floor(d * 255.) / 255., fract(d * 255.), 0., m.y < 0. ? 0. : 1.);
}`;

/** Corners and cracks get less light from the sky. */
export const CORNERS_FRAGMENT = `${HEAD}${NOISE}${VIEW}
uniform sampler2D form, place;
out vec4 paint;
float distanceAt(ivec2 q) { vec4 s = texelFetch(place, clamp(q, ivec2(0), textureSize(place, 0) - 1), 0); return (s.x + s.y / 255.) * 256.; }
vec3 pointAt(vec2 px, float d) { return eye() + rayAt(vec2(px.x, size.y * scale - px.y) / scale) * d; }
void main() {
  float d = distanceAt(ivec2(gl_FragCoord.xy));
  if (d < .5) { paint = vec4(1); return; }
  vec2 f = texelFetch(form, ivec2(gl_FragCoord.xy), 0).xy * 2. - 1.;
  vec3 n = vec3(f.x, sqrt(max(1. - dot(f, f), 0.)), f.y);
  vec3 p = pointAt(gl_FragCoord.xy, d) + n * .1;
  float reach = 2.6 * lens.z / d * scale, turned = hash(gl_FragCoord.xy) * 6.28, dark = 0.;
  for (int i = 0; i < 24; i++) {
    float a = turned + float(i) * 2.4, l = sqrt((float(i) + .5) / 24.) * reach;
    vec2 q = gl_FragCoord.xy + vec2(cos(a), sin(a)) * l;
    float e = distanceAt(ivec2(q));
    if (e < .5) continue;
    vec3 to = pointAt(q, e) - p;
    float r = length(to) + .001;
    dark += max(dot(to, n) / r - .08, 0.) * smoothstep(4.5, 1., r);
  }
  paint = vec4(vec3(clamp(1. - dark / 24. * 2.1, .12, 1.)), 1.);
}`;
