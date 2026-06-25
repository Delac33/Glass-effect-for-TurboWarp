/* Glass v11.1 ( Chromatic Aberration )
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
// Name: Liquid Glass (With Chromatic Aberration)
// ID: glassca
// Description: Advanced WebGL Hybrid Glass v11.1 - Smooth Curved Pixel Stretch with Chromatic Aberration Dispersion.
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
            text: 'Apply Glass to UI [ID] edge size: [EDGE] stretch power: [POWER] chromatic amount: [CHROMATIC]',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              EDGE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 25 },
              POWER: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1.0 },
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
        console.error('[Glass Error] WebGL not supported!');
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
        uniform sampler2D u_uiTexture;
        uniform int u_hasUiTexture;
        uniform vec4 u_cropRect;
        uniform float u_edge;
        uniform float u_power;
        uniform float u_chromatic;

        void main() {
          float originalAlpha = texture2D(u_uiTexture, v_texCoord).a;
          if (originalAlpha < 0.01) { discard; }

          vec2 center = vec2(0.5);
          vec2 toUV = v_texCoord - center;
          float distToUV = length(toUV);
          vec2 dir = (distToUV > 0.0001) ? toUV / distToUV : vec2(1.0, 0.0);

          float lowT = distToUV;
          float highT = 0.707;
          
          for (int i = 1; i <= 24; i++) {
            float sampleT = distToUV + (0.707 - distToUV) * (float(i) / 24.0);
            vec2 sampleUV = center + dir * sampleT;
            if (sampleUV.x < 0.0 || sampleUV.x > 1.0 || sampleUV.y < 0.0 || sampleUV.y > 1.0) {
              highT = sampleT;
              break;
            }
            if (texture2D(u_uiTexture, sampleUV).a > 0.05) {
              lowT = sampleT;
            } else {
              highT = sampleT;
              break;
            }
          }

          for (int j = 0; j < 4; j++) {
            float midT = (lowT + highT) * 0.5;
            vec2 sampleUV = center + dir * midT;
            if (sampleUV.x >= 0.0 && sampleUV.x <= 1.0 && sampleUV.y >= 0.0 && sampleUV.y <= 1.0 && texture2D(u_uiTexture, sampleUV).a > 0.05) {
              lowT = midT;
            } else {
              highT = midT;
            }
          }
          
          float borderT = lowT;
          float baseScale = clamp(1.0 - (u_edge / 100.0), 0.05, 0.99);

          float scaleR = clamp(baseScale - u_chromatic * 0.025, 0.01, 0.99);
          float scaleG = baseScale;
          float scaleB = clamp(baseScale + u_chromatic * 0.025, 0.01, 0.99);

          float snapR = borderT * scaleR;
          float snapG = borderT * scaleG;
          float snapB = borderT * scaleB;

          float transR = max((borderT - snapR) * 0.15, 0.005);
          float transG = max((borderT - snapG) * 0.15, 0.005);
          float transB = max((borderT - snapB) * 0.15, 0.005);

          vec2 uvR = v_texCoord;
          vec2 uvG = v_texCoord;
          vec2 uvB = v_texCoord;

          // Xử lý kéo cong mượt cho kênh Đỏ
          if (distToUV > (snapR - transR)) {
            float t = smoothstep(snapR - transR, snapR + transR, distToUV);
            uvR = center + dir * mix(distToUV, snapR, pow(t, 1.6) * u_power);
          }
          // Xử lý kéo cong mượt cho kênh Xanh lá
          if (distToUV > (snapG - transG)) {
            float t = smoothstep(snapG - transG, snapG + transG, distToUV);
            uvG = center + dir * mix(distToUV, snapG, pow(t, 1.6) * u_power);
          }
          // Xử lý kéo cong mượt cho kênh Xanh dương
          if (distToUV > (snapB - transB)) {
            float t = smoothstep(snapB - transB, snapB + transB, distToUV);
            uvB = center + dir * mix(distToUV, snapB, pow(t, 1.6) * u_power);
          }

          vec2 stageUvR = clamp(u_cropRect.xy + uvR * u_cropRect.zw, vec2(0.001), vec2(0.999));
          vec2 stageUvG = clamp(u_cropRect.xy + uvG * u_cropRect.zw, vec2(0.001), vec2(0.999));
          vec2 stageUvB = clamp(u_cropRect.xy + uvB * u_cropRect.zw, vec2(0.001), vec2(0.999));

          float r = texture2D(u_stageTexture, stageUvR).r;
          float g = texture2D(u_stageTexture, stageUvG).g;
          float b = texture2D(u_stageTexture, stageUvB).b;

          float specular = 0.0;
          if (distToUV > snapG) {
            float tStretch = (distToUV - snapG) / max(borderT - snapG, 0.001);
            specular = pow(tStretch, 4.0) * 0.12 * u_power;
          }

          gl_FragColor = vec4(vec3(r, g, b) + specular, originalAlpha);
        }
      `;

      // Khởi tạo WebGL Boilerplate giữ nguyên...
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
        uiTexture: gl.getUniformLocation(program, 'u_uiTexture'),
        hasUiTexture: gl.getUniformLocation(program, 'u_hasUiTexture'),
        cropRect: gl.getUniformLocation(program, 'u_cropRect'),
        edge: gl.getUniformLocation(program, 'u_edge'),
        power: gl.getUniformLocation(program, 'u_power'),
        chromatic: gl.getUniformLocation(program, 'u_chromatic')
      };

      const positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,  1, -1, -1,  1,
        -1,  1,  1, -1,  1,  1
      ]), gl.STATIC_DRAW);

      const stageTexture = gl.createTexture();
      const uiTexture = gl.createTexture();

      this.glResources[id] = { program, attribs, uniforms, positionBuffer, stageTexture, uiTexture };

      const render = () => {
        if (!this.activeGlass[id] || !window.hybridUI.elements[id]) {
          this.removeHybridGlass({ ID: id });
          return;
        }

        if (uiImg.tagName === 'IMG' && uiImg.src) {
          const currentMaskUrl = `url("${uiImg.src}")`;
          if (glassCanvas.style.webkitMaskImage !== currentMaskUrl) {
            Object.assign(glassCanvas.style, {
              webkitMaskImage: currentMaskUrl,
              maskImage: currentMaskUrl,
              webkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              webkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat'
            });
          }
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

        if (glassCanvas.width === 0 || glassCanvas.height === 0) {
          this.renderLoops[id] = requestAnimationFrame(render);
          return;
        }

        const srcX = (rect.left - stageRect.left) / stageRect.width;
        const srcY = (rect.top - stageRect.top) / stageRect.height;
        const srcW = rect.width / stageRect.width;
        const srcH = rect.height / stageRect.height;

        const E = parseFloat(glassCanvas.dataset.edge);
        const P = parseFloat(glassCanvas.dataset.power);
        const C = parseFloat(glassCanvas.dataset.chromatic);

        gl.useProgram(program);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, stageTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stageCanvas);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(uniforms.stageTexture, 0);

        let boundSuccess = 0;
        if (uiImg.tagName === 'CANVAS' || (uiImg.tagName === 'IMG' && uiImg.complete && uiImg.naturalWidth > 0)) {
          try {
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, uiTexture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uiImg);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.uniform1i(uniforms.uiTexture, 1);
            boundSuccess = 1;
          } catch (e) {
            boundSuccess = 0;
          }
        }

        gl.uniform1i(uniforms.hasUiTexture, boundSuccess);
        gl.uniform4f(uniforms.cropRect, srcX, srcY, srcW, srcH);
        gl.uniform1f(uniforms.edge, E);
        gl.uniform1f(uniforms.power, P);
        gl.uniform1f(uniforms.chromatic, C);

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
          gl.deleteTexture(res.stageTexture);
          gl.deleteTexture(res.uiTexture);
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
