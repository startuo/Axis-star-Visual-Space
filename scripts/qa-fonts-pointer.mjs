import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';

const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = 'output/playwright/fonts-pointer';
const shader = await readFile('src/experience/particles/shaders/pointer.glsl', 'utf8');
const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const report = { browser: browser.version(), failures: [], errors: [], fonts: [], lateFonts: null, gpuField: null };
const check = (value, message) => { if (!value) report.failures.push(message); };
await mkdir(output, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) report.errors.push(message.text()); });
  let release;
  const fontGate = new Promise(resolve => { release = resolve; });
  await page.route('**/fonts/*.woff2', async route => { await fontGate; await route.continue(); });
  await page.goto(`${base}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__AXIS_DEBUG__?.ready);
  const before = await page.evaluate(() => ({ revision: window.__AXIS_DEBUG__.glyphRevision, versions: window.__AXIS_DEBUG__.glyphBufferVersions, memory: { ...window.__AXIS_DEBUG__.memory } }));
  check(before.revision === 0, 'The scene must initialize while font requests are held');
  release();
  await page.waitForFunction(() => window.__AXIS_DEBUG__.glyphRevision === 1);
  const after = await page.evaluate(() => ({ revision: window.__AXIS_DEBUG__.glyphRevision, versions: window.__AXIS_DEBUG__.glyphBufferVersions, memory: { ...window.__AXIS_DEBUG__.memory } }));
  report.lateFonts = { before, after };
  check(after.versions.every((version, index) => version === before.versions[index] + 1), 'Late fonts must update both existing glyph attributes');
  check(after.memory.geometries === before.memory.geometries && after.memory.textures === before.memory.textures, 'Late font sampling must preserve geometry and texture counts');
  report.fonts = await page.evaluate(async () => {
    await document.fonts.load('400 20px Inter', 'Personal Universe');
    return [...document.fonts].map(font => ({ family: font.family, weight: font.weight, status: font.status }));
  });
  for (const [family, weight] of [['LXGW WenKai TC', '400'], ['Amiri', '400'], ['Amiri', '700'], ['Inter', '100 900']]) {
    check(report.fonts.some(font => font.family.includes(family) && font.weight === weight && font.status === 'loaded'), `${family} ${weight} must be an actual loaded face`);
  }
  await page.addStyleTag({ content: '#debug{display:none!important}' });
  await page.evaluate(() => scrollTo(0, .35 * (document.documentElement.scrollHeight - innerHeight)));
  await page.waitForFunction(() => Math.abs(window.__AXIS_DEBUG__.progress - .35) < .0002);
  await page.mouse.move(5, 5);
  await page.waitForFunction(() => window.__AXIS_DEBUG__.greetingLanguage < .02);
  await page.screenshot({ path: `${output}/greeting-english.png` });
  await page.mouse.move(720, 480);
  await page.waitForFunction(() => window.__AXIS_DEBUG__.greetingLanguage > .98);
  await page.screenshot({ path: `${output}/greeting-chinese.png` });

  // Execute the production field on the GPU, inspecting transform-feedback output.
  // These behavioral assertions do not reimplement the field's equations in JS.
  report.gpuField = await page.evaluate(source => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) throw new Error('WebGL2 is required for field verification');
    const compile = (type, code) => {
      const shader = gl.createShader(type); gl.shaderSource(shader, code); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, `#version 300 es
      precision highp float;
      in vec3 aPosition; out vec3 fieldPosition;
      uniform float uTime, uReduced, uMobile; uniform mat4 viewMatrix;
      ${source}
      void main(){ vec4 p=vec4(aPosition,1.); float alpha=1.; applyPointerField(p,alpha); fieldPosition=p.xyz; gl_Position=p; }
    `);
    const fragment = compile(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;out vec4 color;void main(){color=vec4(1.);}');
    const program = gl.createProgram(); gl.attachShader(program, vertex); gl.attachShader(program, fragment);
    gl.transformFeedbackVaryings(program, ['fieldPosition'], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const input = new Float32Array([.1, 0, -1, .5, 0, -1, 1.1, 0, -1]);
    const positions = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, positions); gl.bufferData(gl.ARRAY_BUFFER, input, gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program, 'aPosition'); gl.enableVertexAttribArray(attribute); gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 0, 0);
    const feedback = gl.createBuffer(); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, feedback); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, input.byteLength, gl.STREAM_READ);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, feedback);
    const uniform = name => gl.getUniformLocation(program, name);
    gl.uniformMatrix4fv(uniform('viewMatrix'), false, [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    gl.uniform3f(uniform('uPointer'), 0, 0, -1); gl.uniform1f(uniform('uPointerRadius'), 1);
    gl.uniform1f(uniform('uTime'), 0); gl.uniform1f(uniform('uPointerStrength'), 1);
    const sample = (mobile, reduced, velocity) => {
      gl.uniform1f(uniform('uMobile'), mobile); gl.uniform1f(uniform('uReduced'), reduced); gl.uniform2f(uniform('uPointerVelocity'), ...velocity);
      gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, 3); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
      const values = new Float32Array(input.length); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, values); return [...values];
    };
    const result = { input: [...input], resting: sample(0, 0, [0, 0]), fast: sample(0, 0, [6, 6]), mobile: sample(1, 0, [6, 6]), reduced: sample(0, 1, [6, 6]) };
    gl.deleteBuffer(positions); gl.deleteBuffer(feedback); gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(fragment);
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return result;
  }, shader);
  const field = report.gpuField;
  check(Math.hypot(...field.resting.slice(0, 2)) > .1, 'Core particles must be repelled');
  check(Math.hypot(...field.resting.slice(3, 5)) < .5, 'Outer particles must be attracted');
  check(field.resting.slice(6).every((value, index) => Math.abs(value - field.input[index + 6]) < 1e-6), 'Particles outside the radius must remain unchanged');
  for (const key of ['mobile', 'reduced']) check(field[key].every((value, index) => Math.abs(value - field.input[index]) < 1e-6), `${key} must suppress the field`);
  for (let index = 0; index < 3; index++) check(Math.hypot(field.fast[index * 3] - field.input[index * 3], field.fast[index * 3 + 1] - field.input[index * 3 + 1]) <= .20001, 'High pointer velocity must remain within the displacement bound');
  await page.close();
} catch (error) { report.failures.push(error.stack || String(error)); }
finally { await browser.close(); await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2)); }
console.log(JSON.stringify(report, null, 2));
if (report.failures.length || report.errors.length) process.exitCode = 1;
