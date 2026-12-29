/** From the finished scene to the picture on the page: glow, light shafts and colours, or paper. */
import { HEAD, NOISE } from "./common";

export const DOWN_FRAGMENT = `${HEAD}
uniform sampler2D from;
uniform bool first;
out vec4 paint;
void main() {
  vec2 t = 1. / vec2(textureSize(from, 0)), uv = gl_FragCoord.xy * 2. * t;
  vec4 c = vec4(0);
  for (int i = 0; i < 4; i++) {
    vec4 s = texture(from, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * t);
    if (first) { s.rgb = min(s.rgb, 6.); s.rgb *= smoothstep(.45, 1.4, max(s.r, max(s.g, s.b))); }
    c += s * .25;
  }
  paint = c;
}`;

export const UP_FRAGMENT = `${HEAD}
uniform sampler2D from;
uniform vec2 to;     // pixels of what is drawn into
out vec4 paint;
void main() {
  vec2 t = 1. / vec2(textureSize(from, 0)), uv = gl_FragCoord.xy / to;
  vec4 c = texture(from, uv) * .25;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5708;
    c += texture(from, uv + vec2(cos(a), sin(a)) * t) * .125 + texture(from, uv + vec2(cos(a + .785), sin(a + .785)) * t * 1.41) * .0625;
  }
  paint = vec4(c.rgb, 0.);
}`;

/** The moon shines past the clouds and towers. */
export const SHAFTS_FRAGMENT = `${HEAD}${NOISE}
uniform sampler2D from;
uniform vec2 to;
out vec4 paint;
void main() {
  vec2 uv = gl_FragCoord.xy / to, moon = vec2(disc.x, size.y - disc.y) / size;
  vec2 way = (moon - uv) * .9 / 28.;
  float sum = 0., fade = 1.;
  uv += way * hash(gl_FragCoord.xy);
  for (int i = 0; i < 28; i++) { sum += texture(from, uv).a * fade; uv += way; fade *= .965; }
  paint = vec4(0., 0., 0., sum / 28.);
}`;

export const FINISH_FRAGMENT = `${HEAD}${NOISE}
uniform sampler2D scene, glow, shafts;
out vec4 paint;
vec3 tone(vec3 c) { // soft in the bright parts, without losing the colour of a flame
  c *= .86;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  return pow(clamp(c, 0., 1.), vec3(1. / 1.3));
}
vec3 get(vec2 uv) { return tone(texture(scene, uv).rgb); }
float bright(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
void main() {
  vec2 t = 1. / vec2(textureSize(scene, 0)), uv = gl_FragCoord.xy * t;
  // Smooth the stairs along edges.
  float a = bright(get(uv + t * vec2(-1, 1))), b = bright(get(uv + t)), c = bright(get(uv - t)), d = bright(get(uv + t * vec2(1, -1)));
  vec3 middle = texture(scene, uv).rgb;
  float m = bright(tone(middle)), low = min(m, min(min(a, b), min(c, d))), high = max(m, max(max(a, b), max(c, d)));
  vec3 colour = middle;
  if (high - low > .05) {
    vec2 way = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
    way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + c + d) * .03, .008)), -6., 6.) * t;
    vec3 one = (texture(scene, uv - way * .167).rgb + texture(scene, uv + way * .167).rgb) * .5;
    vec3 two = one * .5 + (texture(scene, uv - way * .5).rgb + texture(scene, uv + way * .5).rgb) * .25;
    float l = bright(tone(two));
    colour = l < low || l > high ? one : two;
  }
  colour += texture(glow, uv).rgb * .075;
  colour += vec3(.42, .56, 1.) * texture(shafts, uv).a * .6;
  vec3 g = tone(colour);
  // Deep blue in the dark, gold in the light.
  float v = bright(g);
  g = mix(g, g * vec3(.9, .96, 1.16), smoothstep(.45, 0., v) * .6);
  g = mix(g, g * vec3(1.06, 1., .92), smoothstep(.45, 1., v) * .7);
  g = mix(g, g * g * (3. - 2. * g), .35);
  g = mix(vec3(bright(g)), g, 1.1);
  vec2 q = uv - .5;
  g *= 1. - dot(q, q) * .8;
  paint = vec4(g + (hash(gl_FragCoord.xy + fract(time) * 61.) - .5) * .016, 1.);
}`;

/** Drawn again by hand: with ink, or with a wet brush. */
export const PAPER_FRAGMENT = `${HEAD}${NOISE}
uniform sampler2D scene, form, place;
out vec4 paint;
float bright(vec2 uv) { return dot(texture(scene, uv).rgb, vec3(.34)); }
float distanceAt(vec2 uv) { vec4 s = texture(place, uv); return s.x + s.y / 255.; }
void main() {
  vec2 t = 1. / vec2(textureSize(scene, 0)), px = gl_FragCoord.xy, at = px / scale;
  vec2 border = min(at, size - at);
  float margin = min(border.x, border.y) + (fbm(at * .03) - .5) * 34.;
  float grain = fbm(at * .8) * .6 + noise(at * 1.9) * .4;
  float again = floor(time * 4.) * 7.; // the hand never draws the same line twice
  if (look == 1) {
    vec2 q = px + (vec2(noise(at * .06 + again), noise(at * .06 + 40. + again)) - .5) * 2.2 * scale;
    float w = (.5 + .6 * noise(at * .05 + 8.)) * scale;
    vec2 A = (q + w) * t, B = (q - w) * t, C = (q + vec2(w, -w)) * t, D = (q + vec2(-w, w)) * t;
    float here = distanceAt(q * t);
    float jump = abs(distanceAt(A) - distanceAt(B)) + abs(distanceAt(C) - distanceAt(D));
    float bend = length(texture(form, A).xy - texture(form, B).xy) + length(texture(form, C).xy - texture(form, D).xy);
    float step_ = abs(bright(A) - bright(B)) + abs(bright(C) - bright(D));
    float ink = max(smoothstep(.03, .08, jump / max(here, .02)), smoothstep(.36, .8, bend) * .8 * smoothstep(.4, .2, here));
    ink = max(ink, smoothstep(.45, .95, step_));
    float tone = clamp(bright(q * t) + (grain - .5) * .1, 0., 1.);
    vec2 s = at + (vec2(noise(at * .05), noise(at * .05 + 9.)) - .5) * 5.;
    float t1 = abs(fract((s.x * .74 + s.y * .67) / 4.8) - .5) * 2.;
    float t2 = abs(fract((s.x * .8 - s.y * .6) / 5.) - .5) * 2.;
    float broken = .12 * (noise(at * .25) - .5);
    ink = max(ink, smoothstep(.12, -.12, t1 + broken - (.7 - tone) * 1.35));
    ink = max(ink, smoothstep(.12, -.12, t2 + broken - (.42 - tone) * 1.9));
    ink = max(ink, smoothstep(.12, .04, tone));
    vec4 person = texture(scene, px * t);
    ink = mix(ink, smoothstep(.75, .3, person.r), step(.6, person.a));
    ink *= smoothstep(3., 20., margin);
    vec3 paper = vec3(.972, .965, .945) - (grain - .5) * .05;
    paint = vec4(mix(paper, vec3(.05, .048, .06), ink * (.86 + .14 * noise(at * 1.3))), 1.);
    return;
  }
  // Watercolour: patches of one colour with soft, slightly wrong edges.
  vec2 q = px + (vec2(fbm(at * .05 + again), fbm(at * .05 + 30. + again)) - .5) * 5. * scale;
  vec3 best = vec3(0), all = vec3(0);
  float least = 1e9;
  for (int k = 0; k < 4; k++) {
    vec2 way = vec2(k % 2 == 0 ? 1. : -1., k < 2 ? 1. : -1.);
    vec3 sum = vec3(0), square = vec3(0);
    for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
      vec3 s = min(texture(scene, (q + way * vec2(i, j) * .95 * scale) * t).rgb, 1.);
      sum += s; square += s * s;
    }
    sum /= 16.;
    all += sum / 4.;
    vec3 v = square / 16. - sum * sum;
    float spread = v.r + v.g + v.b;
    if (spread < least) { least = spread; best = sum; }
  }
  vec3 c = best * (1. - clamp(length(best - all) * 2.4, 0., 1.) * .35); // colour gathers at the edges
  float wash = fbm(at * .012 + 3.);
  c = mix(c, vec3(1), .04 + .2 * smoothstep(.4, .75, wash));
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.25);
  c *= 1. - (1. - grain) * .12;
  vec3 paper = vec3(.992, .985, .965) - (grain - .5) * .035;
  paint = vec4(mix(paper, min(c, paper), smoothstep(2., 18., margin)), 1.);
}`;
