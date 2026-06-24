/* Glass v10.1 ( Chromatic Aberration )
 * Copyright (C) 2026 Harry333_
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 * * You should have received a copy of the GNU General Public License
 * along with this program. If not, go to <https://www.gnu.org/licenses/gpl-3.0.html>
 */
// Name: Perfect Hybrid Glass (With Chromatic Aberration)
// ID: glassca
// Description: Advanced WebGL Hybrid Glass effect featuring realistic RGB Chromatic Aberration refraction. High-performance, memory-safe, and infinitely smooth ( may crash the rendering engine if create too much contexts )
// Unsandboxed

(function(Scratch) {
  'use strict';

  class PerfectHybridGlassCA {
    constructor() {
      this.activeGlass = {};
      this.renderLoops = {};
      this.glResources = {};
    }

    getInfo() {
      return {
        id: 'glassca',
        name: 'Glass Effect (Chromatic Aberration)',
        color1: '#00b894',
        blocks: [
          {
            opcode: 'applyHybridGlassCA',
            blockType: Scratch.BlockType.COMMAND,
            text: 'Apply Glass to UI [ID] edge size: [EDGE]px stretch power: [POWER] chromatic amount: [CHROMATIC]',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              EDGE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 40 },
              POWER: { type: Scratch.ArgumentType.NUMBER, defaultValue: 2.0 },
              CHROMATIC: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0.5 } 
            }
          },
          {
            opcode: 'removeHybridGlass',
            blockType: Scratch.BlockType.COMMAND,
            text: 'Remove Glass from UI [ID]',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' }
            }
          }
        ]
      };
    }

    applyHybridGlassCA(args) {
      const id = args.ID;
      if (typeof window.hybridUI === 'undefined' || !window.hybridUI.elements[id]) {
        console.error(`[Glass Error] UI element with ID: ${id} not found.`);
        return;
      }

      const uiImg = window.hybridUI.elements[id];
      const stageCanvas = Scratch.renderer.canvas;
      if (!stageCanvas) return;

      if (this.activeGlass[id]) {
        this.activeGlass[id].dataset.edge = args.EDGE;
        this.activeGlass[id].dataset.power = args.POWER;
        this.activeGlass[id].dataset.chromatic = args.CHROMATIC;
        return;
      }

      const glassCanvas = document.createElement('canvas');
      glassCanvas.id = `glass-canvas-${id}`;
      glassCanvas.dataset.edge = args.EDGE;
      glassCanvas.dataset.power = args.POWER;
      glassCanvas.dataset.chromatic = args.CHROMATIC;
      
      Object.assign(glassCanvas.style, {
        position: 'absolute',
        pointerEvents: 'none',
        zIndex: parseInt(uiImg.style.zIndex || 2) + 1
      });

      uiImg.parentElement.appendChild(glassCanvas);
      this.activeGlass[id] = glassCanvas;

      const gl = glassCanvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
      if (!gl) {
        console.error('[Glass Error] WebGL not supported!!!!!!!!!!!');
  return;
}

glassCanvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); 
  if (this.renderLoops[id]) cancelAnimationFrame(this.renderLoops[id]);
}, false);

glassCanvas.addEventListener('webglcontextrestored', () => {
  this.removeHybridGlass({ ID: id }); 
  this.applyHybridGlass(args); 
}, false);

      const vsSource = `
        attribute vec2 a_position;
        varying vec2 v_texCoord;
        void main() {
          gl_Position = vec4(a_position, 0.0, 1.0);
          v_texCoord = a_position * 0.5 + 0.5;
          v_texCoord.y = 1.0 - v_texCoord.y;
        }
      `;

      const fsSource = `
        precision mediump float;
        varying vec2 v_texCoord;
        uniform sampler2D u_stageTexture;
        uniform vec4 u_cropRect;
        uniform vec2 u_scale;
        uniform float u_edge;
        uniform float u_power;
        uniform float u_chromatic;
        uniform vec2 u_snapResolution;

        void main() {
          float dLeft = v_texCoord.x;
          float dRight = 1.0 - v_texCoord.x;
          float dTop = v_texCoord.y;
          float dBottom = 1.0 - v_texCoord.y;

          float minD = min(min(dLeft, dRight), min(dTop, dBottom));
          float edgeWidthInTex = u_edge / (u_cropRect.z * u_snapResolution.x);
          
          float distortion = 0.0;
          vec2 normGrad = vec2(0.0);

          if (minD < edgeWidthInTex && minD > 0.0) {
            float t = minD / edgeWidthInTex;
            distortion = pow(1.0 - t, u_power);

            if (minD == dLeft) normGrad.x = 1.0;
            else if (minD == dRight) normGrad.x = -1.0;
            else if (minD == dTop) normGrad.y = 1.0;
            else if (minD == dBottom) normGrad.y = -1.0;
          }

          vec2 offset = normGrad * distortion * 0.05;

          vec2 offsetR = offset * (1.0 + u_chromatic);
          vec2 offsetG = offset;
          vec2 offsetB = offset * (1.0 - u_chromatic);

          vec2 uvR = u_cropRect.xy + (v_texCoord + offsetR) * u_cropRect.zw;
          vec2 uvG = u_cropRect.xy + (v_texCoord + offsetG) * u_cropRect.zw;
          vec2 uvB = u_cropRect.xy + (v_texCoord + offsetB) * u_cropRect.zw;

          uvR = clamp(uvR, u_cropRect.xy, u_cropRect.xy + u_cropRect.zw);
          uvG = clamp(uvG, u_cropRect.xy, u_cropRect.xy + u_cropRect.zw);
          uvB = clamp(uvB, u_cropRect.xy, u_cropRect.xy + u_cropRect.zw);

          float r = texture2D(u_stageTexture, uvR).r;
          float g = texture2D(u_stageTexture, uvG).g;
          float b = texture2D(u_stageTexture, uvB).b;
          float a = texture2D(u_stageTexture, uvG).a;

          float lighting = distortion * 0.12;
          
          gl_FragColor = vec4(vec3(r, g, b) + lighting, a);
        }
      `;

      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, vsSource);
      gl.compileShader(vs);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, fsSource);
      gl.compileShader(fs);

      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);

      const attribs = { position: gl.getAttribLocation(program, 'a_position') };
      const uniforms = {
        stageTexture: gl.getUniformLocation(program, 'u_stageTexture'),
        cropRect: gl.getUniformLocation(program, 'u_cropRect'),
        scale: gl.getUniformLocation(program, 'u_scale'),
        edge: gl.getUniformLocation(program, 'u_edge'),
        power: gl.getUniformLocation(program, 'u_power'),
        chromatic: gl.getUniformLocation(program, 'u_chromatic'),
        snapResolution: gl.getUniformLocation(program, 'u_snapResolution')
      };

      const positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,  1, -1, -1,  1,
        -1,  1,  1, -1,  1,  1
      ]), gl.STATIC_DRAW);

      const texture = gl.createTexture();

      this.glResources[id] = { program, attribs, uniforms, positionBuffer, texture };

      const render = () => {
        if (!this.activeGlass[id] || !window.hybridUI.elements[id]) {
          this.removeHybridGlass({ ID: id });
          return;
        }

        if (glassCanvas.style.left !== uiImg.style.left || glassCanvas.style.top !== uiImg.style.top) {
          Object.assign(glassCanvas.style, {
            left: uiImg.style.left,
            top: uiImg.style.top,
            width: uiImg.style.width,
            height: uiImg.style.height,
            transform: uiImg.style.transform,
            borderRadius: uiImg.style.borderRadius
          });
        }

        const rect = uiImg.getBoundingClientRect();
        const stageRect = stageCanvas.getBoundingClientRect();

        if (glassCanvas.width !== glassCanvas.clientWidth || glassCanvas.height !== glassCanvas.clientHeight) {
          glassCanvas.width = glassCanvas.clientWidth;
          glassCanvas.height = glassCanvas.clientHeight;
          gl.viewport(0, 0, glassCanvas.width, glassCanvas.height);
        }

        const srcX = (rect.left - stageRect.left) / stageRect.width;
        const srcY = (rect.top - stageRect.top) / stageRect.height;
        const srcW = rect.width / stageRect.width;
        const srcH = rect.height / stageRect.height;

        const E = parseFloat(glassCanvas.dataset.edge);
        const P = parseFloat(glassCanvas.dataset.power);
        const C = parseFloat(glassCanvas.dataset.chromatic);
        const scaleX = parseFloat(uiImg.dataset.scrSize || 100) / 100;

        gl.useProgram(program);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stageCanvas);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(uniforms.stageTexture, 0);

        gl.uniform4f(uniforms.cropRect, srcX, srcY, srcW, srcH);
        gl.uniform2f(uniforms.scale, scaleX, scaleX);
        gl.uniform1f(uniforms.edge, E);
        gl.uniform1f(uniforms.power, P);
        gl.uniform1f(uniforms.chromatic, C);
        gl.uniform2f(uniforms.snapResolution, stageCanvas.width, stageCanvas.height);

        gl.enableVertexAttribArray(attribs.position);
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.vertexAttribPointer(attribs.position, 2, gl.FLOAT, false, 0, 0);

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        this.renderLoops[id] = requestAnimationFrame(render);
      };

      this.renderLoops[id] = requestAnimationFrame(render);
    }

    removeHybridGlass(args) {
      const id = args.ID;
      if (this.renderLoops[id]) {
        cancelAnimationFrame(this.renderLoops[id]);
        delete this.renderLoops[id];
      }
      if (this.activeGlass[id]) {
        const canvas = this.activeGlass[id];
        const gl = canvas.getContext('webgl');
        if (gl && this.glResources[id]) {
          const res = this.glResources[id];
          gl.deleteTexture(res.texture);
          gl.deleteBuffer(res.positionBuffer);
          gl.deleteShader(gl.getAttachedShaders(res.program, gl.VERTEX_SHADER)[0]);
          gl.deleteShader(gl.getAttachedShaders(res.program, gl.FRAGMENT_SHADER)[0]);
          gl.deleteProgram(res.program);
          delete this.glResources[id];
        }
        canvas.remove();
        delete this.activeGlass[id];
      }
    }
  }

  const glassInstance = new PerfectHybridGlassCA();
  Scratch.extensions.register(glassInstance);
})(Scratch);