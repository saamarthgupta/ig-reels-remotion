import { REEL_HEIGHT, REEL_WIDTH } from "../reel/config";

const VERTEX = `#version 300 es
in vec2 corner;
uniform mat4 transform;
uniform vec4 rect;
uniform vec2 pad;
uniform vec2 size;
out vec2 uv;
void main() {
  uv = mix(-pad, 1.0 + pad, corner);
  vec4 p = transform * vec4(rect.xy + uv * rect.zw, 0.0, 1.0);
  gl_Position = vec4(p.x / size.x * 2.0 - p.w, p.w - p.y / size.y * 2.0, 0.0, p.w);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D image;
uniform vec4 tint;
uniform float shade;
uniform vec2 blur;
uniform float bias;
out vec4 color;

vec4 tap(vec2 at) {
  vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
  return texture(image, at, bias) * inside.x * inside.y;
}

void main() {
  vec4 c;
  if (blur.x > 0.0) {
    c = vec4(0.0);
    for (int i = 0; i < 20; i++) {
      float r = sqrt((float(i) + 0.5) / 20.0) * 2.0;
      float a = float(i) * 2.39996;
      c += tap(uv + vec2(cos(a), sin(a)) * r * blur);
    }
    c /= 20.0;
  } else {
    c = texture(image, uv);
  }
  c.rgb = mix(c.rgb, vec3(18.0, 22.0, 28.0) / 255.0 * c.a, shade);
  color = c * tint;
}`;

export type Quad = {
  texture: WebGLTexture;
  transform: Float32Array;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity?: number;
  shade?: number;
  /** Blur radius in the quad's own pixels. */
  blurX?: number;
  blurY?: number;
  color?: [number, number, number];
};

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
  return shader;
}

export class Painter {
  readonly canvas: HTMLCanvasElement;
  readonly white: WebGLTexture;
  private gl: WebGL2RenderingContext;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  /** Draws in the reel's 1080x1920 layout onto a canvas of any 9:16 size. */
  constructor(width: number, height: number, preview = false) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    // At 4K the pixels are small enough that smoothing edges in hardware is not worth its memory.
    const antialias = width < 2160;
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias,
      depth: false,
      preserveDrawingBuffer: !preview,
      powerPreference: preview ? "low-power" : "default",
    });
    if (!gl) throw new Error("WebGL 2 is unavailable");
    this.gl = gl;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Link error");
    gl.useProgram(program);
    for (const name of ["transform", "rect", "pad", "size", "tint", "shade", "blur", "bias"]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    gl.uniform2f(this.uniforms.size, REEL_WIDTH, REEL_HEIGHT);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    this.white = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  }

  /** Uploads a canvas as a texture and frees the canvas. */
  texture(source: HTMLCanvasElement, mipmaps = false): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D);
      const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic");
      if (anisotropic) gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    source.width = 0;
    source.height = 0;
    return texture;
  }

  release(texture: WebGLTexture) {
    this.gl.deleteTexture(texture);
  }

  draw(quad: Quad) {
    const { gl, uniforms } = this;
    const alpha = quad.opacity ?? 1;
    if (alpha <= 0.003) return;
    const [r, g, b] = quad.color ?? [1, 1, 1];
    const blurU = (quad.blurX ?? 0) / quad.width;
    const blurV = (quad.blurY ?? 0) / quad.height;
    gl.bindTexture(gl.TEXTURE_2D, quad.texture);
    gl.uniformMatrix4fv(uniforms.transform, false, quad.transform);
    gl.uniform4f(uniforms.rect, quad.x, quad.y, quad.width, quad.height);
    gl.uniform4f(uniforms.tint, r * alpha, g * alpha, b * alpha, alpha);
    gl.uniform1f(uniforms.shade, quad.shade ?? 0);
    gl.uniform2f(uniforms.blur, blurU, blurV);
    // Sampling a smaller mip level fills the gaps between the taps.
    gl.uniform1f(uniforms.bias, Math.log2(Math.max(1, (quad.blurY ?? 0) * 0.6)));
    gl.uniform2f(uniforms.pad, blurU * 2, blurV * 2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  resize(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);
    if (this.gl.drawingBufferWidth !== width || this.gl.drawingBufferHeight !== height) {
      throw new Error(`This device cannot draw at ${width}x${height}`);
    }
  }

  /** Waits until the graphics chip has finished drawing. */
  finish() {
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  checkAlive() {
    if (this.gl.isContextLost()) throw new Error("The graphics context was lost");
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}
