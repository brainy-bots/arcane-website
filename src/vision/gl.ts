/** Small helpers around WebGL 2. */
export type GL = WebGL2RenderingContext;

export interface Program {
  use(): Program;
  int(name: string, v: number): Program;
  /** One to four numbers. */
  num(name: string, ...v: number[]): Program;
  list(name: string, v: Float32Array): Program;
  matrix(name: string, v: Float32Array): Program;
}

/** Starts the work of the driver, which may take seconds the first time, without waiting for it. */
export function compile(gl: GL, vertex: string, fragment: string) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  return made;
}

/** True once every program is ready to use. Browsers that cannot tell say so at once. */
export function allReady(gl: GL, programs: WebGLProgram[]) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  return !parallel || programs.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));
}

export function program(gl: GL, made: WebGLProgram): Program {
  if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getAttachedShaders(made)!.map((s) => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(made)!);
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(made, name));
    return places.get(name)!;
  };
  const self: Program = {
    use: () => (gl.useProgram(made), self),
    int: (name, v) => (gl.uniform1i(at(name), v), self),
    num: (name, ...v) => {
      if (v.length === 1) gl.uniform1f(at(name), v[0]);
      else if (v.length === 2) gl.uniform2f(at(name), v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(at(name), v[0], v[1], v[2]);
      else gl.uniform4f(at(name), v[0], v[1], v[2], v[3]);
      return self;
    },
    list: (name, v) => (gl.uniform4fv(at(name), v), self),
    matrix: (name, v) => (gl.uniformMatrix4fv(at(name), false, v), self),
  };
  return self;
}

export interface Target {
  frame: WebGLFramebuffer;
  textures: WebGLTexture[];
  width: number;
  height: number;
  /** Draw into it from now on. */
  bind(): void;
  free(): void;
}

/** Textures to draw into. A format is what gl.texStorage2D takes. */
export function target(gl: GL, width: number, height: number, formats: number[], { depth = false, sharp = false } = {}): Target {
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  const textures = formats.map((format, i) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, sharp ? gl.NEAREST : gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
    return texture;
  });
  let buffer: WebGLRenderbuffer | null = null;
  if (depth) {
    buffer = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
  }
  gl.drawBuffers(formats.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  return {
    frame, textures, width, height,
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, width, height);
    },
    free() {
      gl.deleteFramebuffer(frame);
      for (const t of textures) gl.deleteTexture(t);
      gl.deleteRenderbuffer(buffer);
    },
  };
}

/** Put a texture where a program finds it. */
export function show(gl: GL, unit: number, texture: WebGLTexture | null, kind: number = gl.TEXTURE_2D) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(kind, texture);
}

export type Layout = readonly number[];
/** What to do to give the memory back. */
export type Owned = (() => void)[];

/** Numbers for the corners of shapes, or for each copy of a shape. */
export function makeBuffer(gl: GL, owned: Owned, layout: Layout, { first = 0, each = 0 } = {}) {
  const buffer = gl.createBuffer();
  owned.push(() => gl.deleteBuffer(buffer));
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = layout.reduce((a, b) => a + b, 0) * 4;
  let offset = 0;
  layout.forEach((n, i) => {
    gl.enableVertexAttribArray(first + i);
    gl.vertexAttribPointer(first + i, n, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(first + i, each);
    offset += n * 4;
  });
  return (data: Float32Array, usage: number = gl.STATIC_DRAW) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  };
}
