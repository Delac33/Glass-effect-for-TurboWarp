/* Glass v12.3 ( Chromatic Aberration + Reflection + Presets )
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
// Description: Advanced WebGL Hybrid Glass v12.3 - Chromatic Aberration (per-channel R/G/B dispersion),
//              3-zone profile (capture -> pixel stretch -> mirrored reflection) with smooth blended
//              transitions, soft-nearest-edge normals for rounded corners, and one-click presets.
//              Cropping to the UI's real shape is done ONLY inside the WebGL shader with a hard binary
//              (0/1) alpha - no CSS mask layer.
// Unsandboxed

(function(Scratch) {
  'use strict';

  // ---------- Presets ----------
  // edge = edge band thickness (px) | power = stretch strength | reflection = % of the edge band
  // (max 50) | chromatic = colour dispersion amount | blur = backdrop blur (px, preset-only).
  // These are visual approximations, not official specs.
  const PRESETS = {
    'Default':          { edge: 25, power: 1.0, reflection: 25, chromatic: 0.5,  blur: 0  },
    'iOS 26':           { edge: 28, power: 1.0, reflection: 28, chromatic: 0.3,  blur: 3  },
    'iOS 26 Clear':     { edge: 24, power: 0.9, reflection: 35, chromatic: 0.25, blur: 0  },
    'iOS 26 Tinted':    { edge: 30, power: 0.8, reflection: 22, chromatic: 0.2,  blur: 8  },
    'iOS 27':           { edge: 26, power: 0.9, reflection: 26, chromatic: 0.25, blur: 2  },
    'iOS 27 Clear':     { edge: 22, power: 0.8, reflection: 32, chromatic: 0.2,  blur: 0  },
    'iOS 27 Frosted':   { edge: 28, power: 0.7, reflection: 20, chromatic: 0.15, blur: 12 },
    'visionOS':         { edge: 40, power: 0.6, reflection: 15, chromatic: 0.2,  blur: 16 },
    'Frosted Acrylic':  { edge: 12, power: 0.3, reflection: 10, chromatic: 0.0,  blur: 18 },
    'Subtle Edge':      { edge: 14, power: 0.5, reflection: 20, chromatic: 0.15, blur: 0  },
    'Water Drop':       { edge: 45, power: 1.6, reflection: 40, chromatic: 0.8,  blur: 0  },
    'Thick Crystal':    { edge: 50, power: 1.8, reflection: 50, chromatic: 1.0,  blur: 0  },
    'Prism':            { edge: 35, power: 1.2, reflection: 30, chromatic: 1.5,  blur: 0  }
  };
  // Values the block's own fields start with. A field still sitting on its default is treated
  // as "not edited", so the chosen preset's value is used; any other value overrides the preset.
  const FIELD_DEFAULTS = { EDGE: 25, POWER: 1.0, REFLECTION: 25, CHROMATIC: 0.5 };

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
            text: 'Apply Glass to UI [ID] edge size: [EDGE] stretch power: [POWER] reflection size: [REFLECTION] chromatic amount: [CHROMATIC] Preset [PRESET]',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              EDGE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 25 },
              POWER: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1.0 },
              REFLECTION: { type: Scratch.ArgumentType.NUMBER, defaultValue: 25 },
              CHROMATIC: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0.5 },
              PRESET: { type: Scratch.ArgumentType.STRING, menu: 'presetMenu', defaultValue: 'Default' }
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
        ],
        menus: {
          presetMenu: {
            acceptReporters: true,
            items: Object.keys(PRESETS)
          }
        }
      };
    }

    // Preset supplies the values; any field that was edited away from its default wins over it.
    // Blur has no field in the block, so it always comes from the preset.
    _resolveParams(args) {
      const key = String(args.PRESET);
      const preset = PRESETS[key] || PRESETS['Default'];
      const pick = (raw, def, fromPreset) => {
        const n = Number(raw);
        return (raw === undefined || raw === '' || Number.isNaN(n) || n === def) ? fromPreset : n;
      };
      return {
        edge: pick(args.EDGE, FIELD_DEFAULTS.EDGE, preset.edge),
        power: pick(args.POWER, FIELD_DEFAULTS.POWER, preset.power),
        reflection: pick(args.REFLECTION, FIELD_DEFAULTS.REFLECTION, preset.reflection),
        chromatic: pick(args.CHROMATIC, FIELD_DEFAULTS.CHROMATIC, preset.chromatic),
        blur: preset.blur
      };
    }

    // ---------- small GL helpers ----------

    _compileProgram(gl, vsSrc, fsSrc, uniformNames) {
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, vsSrc);
      gl.compileShader(vs);

      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(fs);

      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);

      const attribs = { position: gl.getAttribLocation(program, 'a_position') };
      const uniforms = {};
      uniformNames.forEach((name) => {
        uniforms[name] = gl.getUniformLocation(program, name);
      });

      return { program, attribs, uniforms };
    }

    _createFBO(gl, width, height) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      return { fbo, tex, width, height };
    }

    _resizeFBOs(gl, res, width, height) {
      width = Math.max(1, width | 0);
      height = Math.max(1, height | 0);

      if (res.sceneFBO) {
        gl.deleteTexture(res.sceneFBO.tex);
        gl.deleteFramebuffer(res.sceneFBO.fbo);
      }
      if (res.blurFBO_A) {
        gl.deleteTexture(res.blurFBO_A.tex);
        gl.deleteFramebuffer(res.blurFBO_A.fbo);
      }

      res.sceneFBO = this._createFBO(gl, width, height);
      res.blurFBO_A = this._createFBO(gl, width, height);
    }

    // ---------- main block ----------

    applyHybridGlassCA(args) {
      const id = args.ID;
      if (typeof window.hybridUI === 'undefined' || !window.hybridUI.elements[id]) {
        console.error(`[Glass Error] UI element with ID: ${id} not found.`);
        return;
      }

      const uiImg = window.hybridUI.elements[id];
      const stageCanvas = Scratch.renderer.canvas;
      if (!stageCanvas) return;

      const params = this._resolveParams(args);

      if (this.activeGlass[id]) {
        this.activeGlass[id].dataset.edge = params.edge;
        this.activeGlass[id].dataset.power = params.power;
        this.activeGlass[id].dataset.reflection = params.reflection;
        this.activeGlass[id].dataset.chromatic = params.chromatic;
        this.activeGlass[id].dataset.blur = params.blur;
        return;
      }

      const glassCanvas = document.createElement('canvas');
      glassCanvas.id = `glass-canvas-${id}`;
      glassCanvas.dataset.edge = params.edge;
      glassCanvas.dataset.power = params.power;
      glassCanvas.dataset.reflection = params.reflection;
      glassCanvas.dataset.chromatic = params.chromatic;
      glassCanvas.dataset.blur = params.blur;

      Object.assign(glassCanvas.style, {
        position: 'absolute',
        pointerEvents: 'none',
        // Glass sits BELOW the UI: same z-index as the UI (or auto) and inserted right before it in
        // the DOM, so the UI image is always painted on top of the glass.
        zIndex: Number.isFinite(parseInt(uiImg.style.zIndex)) ? String(parseInt(uiImg.style.zIndex)) : 'auto'
      });

      uiImg.parentElement.insertBefore(glassCanvas, uiImg);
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
        this.applyHybridGlassCA(args);
      }, false);

      // Shared fullscreen-quad vertex shader
      const vsSource = `
        attribute vec2 a_position;
        varying vec2 v_texCoord;
        void main() {
          gl_Position = vec4(a_position, 0.0, 1.0);
          v_texCoord = a_position * 0.5 + 0.5;
          v_texCoord.y = 1.0 - v_texCoord.y;
        }
      `;

      // This single fragment shader does EVERYTHING: finds the real Costume edge, pulls the
      // thin border band, mirrors the reflection band into it, samples the stage snapshot with
      // no extra processing in the untouched capture zone, and (when u_doCrop is on) performs
      // the hard binary alpha crop itself - all in one WebGL shader, one draw call, when no
      // blur is requested. When blur IS requested this same shader still does all of the above
      // but leaves the crop to the final blur pass (blur needs the full, un-cropped rectangle
      // to avoid bleeding against a hard-cut edge); see the render loop below.
      const fsMainSource = `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif
        varying vec2 v_texCoord;
        uniform sampler2D u_stageTexture;
        uniform sampler2D u_uiTexture;
        uniform int u_hasUiTexture;
        uniform vec4 u_cropRect;
        uniform float u_edge;       // edge band THICKNESS, in Y-pixel-equivalent units (edgePx / canvasHeight) - NOT a percentage
        uniform float u_power;
        uniform float u_reflection; // fraction (0.0 - 0.5) of the edge-band thickness
        uniform float u_aspect;     // canvasWidth / canvasHeight, used to make the radial math isotropic in real pixels
        uniform int u_doCrop;       // 1 = also perform the final binary (0/1) UI-shape crop in this pass
        uniform float u_chromatic;  // chromatic aberration (colour dispersion) amount

        // Given a distance-to-the-true-edge "dte" (0 = right on the border, edgeW = the
        // band's own inner boundary), returns how far to pull the sample point inward.
        // Ramps up quickly just inside the band, then holds near its max for the rest of
        // the way to the true edge - the classic "magnifying pull" look - exactly like the
        // original curve, just re-based on local distance-to-edge instead of distance from
        // a global center.
        float pullAmountFor(float dte, float edgeW, float transW, float power) {
          float dLocal = edgeW - dte;               // 0 at the band's inner edge -> edgeW at the true border
          float t = smoothstep(0.0, transW, dLocal);
          float curveT = pow(t, 1.6);
          return curveT * edgeW * power;
        }

        // Inside / outside test of the UI silhouette (alpha threshold + bounds).
        bool insideShape(vec2 uv) {
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return false;
          return texture2D(u_uiTexture, uv).a >= 0.05;
        }

        // Stage snapshot lookup in the glass canvas' own 0..1 space.
        vec3 stageAt(vec2 uvLocal) {
          vec2 stageUV = clamp(u_cropRect.xy + uvLocal * u_cropRect.zw, vec2(0.001), vec2(0.999));
          return texture2D(u_stageTexture, stageUV).rgb;
        }

        // Chromatic aberration lookup: R, G and B are sampled at slightly different depths along the
        // inward normal (R a bit shallower, B a bit deeper), exactly the per-channel scale split of
        // the original dispersion effect, just expressed in distance-from-edge terms.
        vec3 stageCA(vec2 baseUV, vec2 offUnit, float delta, float shift) {
          if (shift < 0.00001) return stageAt(baseUV + offUnit * delta);
          float r = stageAt(baseUV + offUnit * (delta - shift)).r;
          float g = stageAt(baseUV + offUnit * delta).g;
          float b = stageAt(baseUV + offUnit * (delta + shift)).b;
          return vec3(r, g, b);
        }

        // C2-continuous ease (zero 1st AND 2nd derivative at both ends) - hides seams that a
        // plain smoothstep leaves behind because its curvature jumps at the ends.
        float smootherstep01(float t) {
          t = clamp(t, 0.0, 1.0);
          return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
        }

        void main() {
          // Binary crop (alpha == 0 -> cut, alpha >= 1/255 -> keep fully opaque), no 256-level
          // blending. Done first so pixels outside the UI's real shape skip all the work below.
          if (u_doCrop == 1) {
            float maskAlphaEarly = texture2D(u_uiTexture, v_texCoord).a;
            if (maskAlphaEarly <= 0.0001) discard;
          }

          float edgeWidth = max(u_edge, 0.0001);
          float reflectionWidth = clamp(u_reflection, 0.0, 0.5) * edgeWidth;

          // ---- Distance-to-edge + inward direction from 16 isotropic rays ----
          bool startIn = insideShape(v_texCoord);
          float searchMax = edgeWidth * 1.4;
          float hits[16];
          float dmin = searchMax;

          for (int k = 0; k < 16; k++) {
            float ang = 6.28318530718 * float(k) / 16.0;
            vec2 dirC = vec2(cos(ang), sin(ang));
            vec2 stepUV = vec2(dirC.x / u_aspect, dirC.y);

            float lowT = 0.0;
            float highT = searchMax;
            bool found = false;
            for (int i = 1; i <= 8; i++) {
              float t = searchMax * float(i) / 8.0;
              if (insideShape(v_texCoord + stepUV * t) != startIn) { highT = t; found = true; break; }
              lowT = t;
            }

            float d = searchMax;
            if (found) {
              for (int j = 0; j < 4; j++) {
                float midT = (lowT + highT) * 0.5;
                if (insideShape(v_texCoord + stepUV * midT) != startIn) { highT = midT; } else { lowT = midT; }
              }
              d = (lowT + highT) * 0.5;
            }
            hits[k] = d;
            dmin = min(dmin, d);
          }

          // SOFT nearest-edge blending. Instead of "closest ray wins" (which creates a hard
          // diagonal crease where two edges are equally close - the corners) every ray that hits
          // within ~sigma of the closest one contributes with weight exp(-(d - dmin) / sigma).
          //   * direction = weighted sum of ray directions  -> normal rotates smoothly round corners
          //   * distance  = weighted mean of each hit projected onto that normal (exact on a straight
          //                 edge, and it cross-fades the distance field across the corner ridge)
          float sigma = max(edgeWidth * 0.35, 0.0008);
          vec2 dirSum = vec2(0.0);
          if (dmin < searchMax) {
            for (int k = 0; k < 16; k++) {
              float dk = hits[k];
              if (dk < searchMax) {
                float ang = 6.28318530718 * float(k) / 16.0;
                dirSum += vec2(cos(ang), sin(ang)) * exp(-(dk - dmin) / sigma);
              }
            }
          }

          float dirLen = length(dirSum);
          bool haveEdge = dmin < searchMax && dirLen > 0.0001;
          vec2 toEdge = haveEdge ? dirSum / dirLen : vec2(0.0, 1.0);
          vec2 inwardDirC = startIn ? -toEdge : toEdge;
          float distToEdge = searchMax; // default = "no edge nearby" -> plain pass-through

          if (haveEdge) {
            float dNum = 0.0;
            float dDen = 0.0;
            for (int k = 0; k < 16; k++) {
              float dk = hits[k];
              if (dk < searchMax) {
                float ang = 6.28318530718 * float(k) / 16.0;
                float w = exp(-(dk - dmin) / sigma);
                float c = max(dot(vec2(cos(ang), sin(ang)), toEdge), 0.0);
                dNum += w * dk * c;
                dDen += w;
              }
            }
            distToEdge = startIn ? clamp(dNum / max(dDen, 0.0001), 0.0, searchMax) : 0.0;
          }

          // ---- Zones (d = distToEdge, from the inside of the UI out to its border) ----
          //   d >= edgeWidth                       CAPTURE : untouched stage pixels
          //   reflectionWidth < d < edgeWidth      STRETCH : pixels smeared along the normal
          //   0 <= d <= reflectionWidth            REFLECT : mirror of the scene
          // Every hand-over is smoothed twice: the sample position follows a C2 ease, AND the
          // resulting colours are cross-dissolved (gradient blend) over a band around the seam.
          vec2 offUnit = vec2(inwardDirC.x / u_aspect, inwardDirC.y);
          vec3 colPlain = stageAt(v_texCoord);
          vec3 col = colPlain;

          if (distToEdge < edgeWidth) {
            float stretchLen = max(edgeWidth - reflectionWidth, 0.0001);
            float x = max(distToEdge - reflectionWidth, 0.0);   // 0 at the reflection line
            float wS = smootherstep01(x / stretchLen);          // 0 at the hold, 1 at the capture zone
            // power = stretch strength: 1 = default, bigger = longer/flatter smear, smaller = gentler
            float sStretch = reflectionWidth + x * pow(max(wS, 0.00001), max(u_power, 0.05));
            // capture <-> stretch : dissolve over the outer ~55% of the stretch zone
            float mbStretch = smootherstep01((edgeWidth - distToEdge) / (0.55 * stretchLen));

            // dispersion strength follows the same weight, so it fades to exactly 0 at the border
            // of the capture zone (no coloured seam) and is full strength deeper in the band
            float shift = u_chromatic * 0.2 * edgeWidth * mbStretch;

            vec3 colStretch = stageCA(v_texCoord, offUnit, sStretch - distToEdge, shift);
            col = mix(colPlain, colStretch, mbStretch);

            // stretch <-> reflection : dissolve over a wide band centred on the reflection line
            if (reflectionWidth > 0.0001) {
              float sMirror = max(2.0 * reflectionWidth - distToEdge, 0.0);
              vec3 colMirror = stageCA(v_texCoord, offUnit, sMirror - distToEdge, shift);
              float rb = max(reflectionWidth * 0.6, 0.0008);
              float mbMirror = 1.0 - smootherstep01((distToEdge - (reflectionWidth - rb)) / (2.0 * rb));
              col = mix(col, colMirror, mbMirror);
            }
          }

          float specular = 0.0;
          if (distToEdge < edgeWidth) {
            float tSpec = clamp(1.0 - distToEdge / edgeWidth, 0.0, 1.0);
            specular = pow(tSpec, 4.0) * 0.12 * u_power;
          }

          gl_FragColor = vec4(col + specular, 1.0);
        }
      `;

      // Separable Gaussian blur pass (horizontal OR vertical, chosen via u_direction).
      // Fixed 9-tap kernel for predictable, cheap performance regardless of blur radius;
      // the radius is approximated by spacing the taps further apart.
      const fsBlurSource = `
        precision mediump float;
        varying vec2 v_texCoord;
        uniform sampler2D u_texture;
        uniform vec2 u_direction;
        uniform vec2 u_texelSize;
        uniform float u_blurAmount;

        void main() {
          vec2 step = u_direction * u_texelSize * max(u_blurAmount, 0.0) * 0.5;
          vec4 color = texture2D(u_texture, v_texCoord) * 0.2270270270;
          color += texture2D(u_texture, v_texCoord + step * 1.0) * 0.1945945946;
          color += texture2D(u_texture, v_texCoord - step * 1.0) * 0.1945945946;
          color += texture2D(u_texture, v_texCoord + step * 2.0) * 0.1216216216;
          color += texture2D(u_texture, v_texCoord - step * 2.0) * 0.1216216216;
          color += texture2D(u_texture, v_texCoord + step * 3.0) * 0.0540540541;
          color += texture2D(u_texture, v_texCoord - step * 3.0) * 0.0540540541;
          color += texture2D(u_texture, v_texCoord + step * 4.0) * 0.0162162162;
          color += texture2D(u_texture, v_texCoord - step * 4.0) * 0.0162162162;
          gl_FragColor = color;
        }
      `;

      // Final pass: vertical blur tap + hard binary crop to the UI's real shape.
      // The crop uses the ORIGINAL (sharp, un-blurred) UI alpha mask so the visible
      // silhouette always matches the UI exactly, no matter how much blur is applied.
      // Alpha is binary: 0 (discarded) if the mask pixel is fully transparent, 1 otherwise.
      const fsBlurCropSource = `
        precision mediump float;
        varying vec2 v_texCoord;
        uniform sampler2D u_texture;
        uniform sampler2D u_uiTexture;
        uniform vec2 u_direction;
        uniform vec2 u_texelSize;
        uniform float u_blurAmount;

        void main() {
          float maskAlpha = texture2D(u_uiTexture, v_texCoord).a;
          if (maskAlpha <= 0.0001) discard;

          vec2 step = u_direction * u_texelSize * max(u_blurAmount, 0.0) * 0.5;
          vec4 color = texture2D(u_texture, v_texCoord) * 0.2270270270;
          color += texture2D(u_texture, v_texCoord + step * 1.0) * 0.1945945946;
          color += texture2D(u_texture, v_texCoord - step * 1.0) * 0.1945945946;
          color += texture2D(u_texture, v_texCoord + step * 2.0) * 0.1216216216;
          color += texture2D(u_texture, v_texCoord - step * 2.0) * 0.1216216216;
          color += texture2D(u_texture, v_texCoord + step * 3.0) * 0.0540540541;
          color += texture2D(u_texture, v_texCoord - step * 3.0) * 0.0540540541;
          color += texture2D(u_texture, v_texCoord + step * 4.0) * 0.0162162162;
          color += texture2D(u_texture, v_texCoord - step * 4.0) * 0.0162162162;

          gl_FragColor = vec4(color.rgb, 1.0);
        }
      `;

      // Note: there is no separate "crop-only" shader anymore. When blur is 0px the main
      // shader above does distortion + reflection + the binary crop in one single pass
      // (u_doCrop = 1), straight to the screen - one WebGL shader, one draw call.

      const mainProgram = this._compileProgram(gl, vsSource, fsMainSource, [
        'u_stageTexture', 'u_uiTexture', 'u_hasUiTexture', 'u_cropRect', 'u_edge', 'u_power', 'u_reflection', 'u_aspect', 'u_doCrop', 'u_chromatic'
      ]);
      const blurProgram = this._compileProgram(gl, vsSource, fsBlurSource, [
        'u_texture', 'u_direction', 'u_texelSize', 'u_blurAmount'
      ]);
      const blurCropProgram = this._compileProgram(gl, vsSource, fsBlurCropSource, [
        'u_texture', 'u_uiTexture', 'u_direction', 'u_texelSize', 'u_blurAmount'
      ]);

      const positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,  1, -1, -1,  1,
        -1,  1,  1, -1,  1,  1
      ]), gl.STATIC_DRAW);

      const stageTexture = gl.createTexture();
      const uiTexture = gl.createTexture();

      this.glResources[id] = {
        positionBuffer,
        stageTexture,
        uiTexture,
        mainProgram,
        blurProgram,
        blurCropProgram,
        sceneFBO: null,
        blurFBO_A: null
      };

      const bindQuad = (program) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.enableVertexAttribArray(program.attribs.position);
        gl.vertexAttribPointer(program.attribs.position, 2, gl.FLOAT, false, 0, 0);
      };

      const render = () => {
        if (!this.activeGlass[id] || !window.hybridUI.elements[id]) {
          this.removeHybridGlass({ ID: id });
          return;
        }

        const res = this.glResources[id];

        // No CSS mask-image here on purpose: the Costume's shape is cropped ONLY inside the
        // WebGL shader, with a hard binary (0/1) alpha. A CSS mask would re-apply the
        // Costume's real, continuous alpha on top of that and wash the result back out.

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
          this._resizeFBOs(gl, res, glassCanvas.width, glassCanvas.height);
        }

        if (glassCanvas.width === 0 || glassCanvas.height === 0 || !res.sceneFBO) {
          this.renderLoops[id] = requestAnimationFrame(render);
          return;
        }

        const srcX = (rect.left - stageRect.left) / stageRect.width;
        const srcY = (rect.top - stageRect.top) / stageRect.height;
        const srcW = rect.width / stageRect.width;
        const srcH = rect.height / stageRect.height;

        const EdgePx = Math.max(0, parseFloat(glassCanvas.dataset.edge) || 0);
        const P = parseFloat(glassCanvas.dataset.power);
        const Rraw = parseFloat(glassCanvas.dataset.reflection) || 0;
        const R = Math.max(0, Math.min(Rraw, 50)) / 100.0; // capped at 50% of the edge band's thickness
        const B = Math.max(0, parseFloat(glassCanvas.dataset.blur) || 0);
        const C = Math.max(0, parseFloat(glassCanvas.dataset.chromatic) || 0);

        // EDGE is a real pixel thickness, not a percentage of the shape - convert it into
        // the shader's aspect-corrected (isotropic, Y-normalized) distance units.
        const aspect = glassCanvas.width / Math.max(1, glassCanvas.height);
        const E = EdgePx / Math.max(1, glassCanvas.height);

        // --- shared textures: stage snapshot + UI alpha mask ---
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, res.stageTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stageCanvas);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        let boundSuccess = 0;
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, res.uiTexture);
        if (uiImg.tagName === 'CANVAS' || (uiImg.tagName === 'IMG' && uiImg.complete && uiImg.naturalWidth > 0)) {
          try {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uiImg);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            boundSuccess = 1;
          } catch (e) {
            boundSuccess = 0;
          }
        }

        const setMainUniforms = (doCrop) => {
          gl.uniform1i(mainProgram.uniforms['u_stageTexture'], 0);
          gl.uniform1i(mainProgram.uniforms['u_uiTexture'], 1);
          gl.uniform1i(mainProgram.uniforms['u_hasUiTexture'], boundSuccess);
          gl.uniform4f(mainProgram.uniforms['u_cropRect'], srcX, srcY, srcW, srcH);
          gl.uniform1f(mainProgram.uniforms['u_edge'], E);
          gl.uniform1f(mainProgram.uniforms['u_power'], P);
          gl.uniform1f(mainProgram.uniforms['u_reflection'], R);
          gl.uniform1f(mainProgram.uniforms['u_aspect'], aspect);
          gl.uniform1f(mainProgram.uniforms['u_chromatic'], C);
          gl.uniform1i(mainProgram.uniforms['u_doCrop'], doCrop ? 1 : 0);
        };

        if (B > 0.05) {
          // --- Pass 1: glass distortion + reflection -> sceneFBO, left UNCROPPED on purpose
          // (blur needs the full rectangle so it doesn't bleed against a hard-cut edge) ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, res.sceneFBO.fbo);
          gl.viewport(0, 0, res.sceneFBO.width, res.sceneFBO.height);
          gl.useProgram(mainProgram.program);
          bindQuad(mainProgram);
          setMainUniforms(false);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLES, 0, 6);

          // --- Pass 2: horizontal blur sceneFBO -> blurFBO_A ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, res.blurFBO_A.fbo);
          gl.viewport(0, 0, res.blurFBO_A.width, res.blurFBO_A.height);
          gl.useProgram(blurProgram.program);
          bindQuad(blurProgram);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, res.sceneFBO.tex);
          gl.uniform1i(blurProgram.uniforms['u_texture'], 2);
          gl.uniform2f(blurProgram.uniforms['u_direction'], 1, 0);
          gl.uniform2f(blurProgram.uniforms['u_texelSize'], 1 / res.sceneFBO.width, 1 / res.sceneFBO.height);
          gl.uniform1f(blurProgram.uniforms['u_blurAmount'], B);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLES, 0, 6);

          // --- Pass 3: vertical blur + binary crop -> screen ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, glassCanvas.width, glassCanvas.height);
          gl.useProgram(blurCropProgram.program);
          bindQuad(blurCropProgram);
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, res.blurFBO_A.tex);
          gl.uniform1i(blurCropProgram.uniforms['u_texture'], 3);
          gl.uniform1i(blurCropProgram.uniforms['u_uiTexture'], 1);
          gl.uniform2f(blurCropProgram.uniforms['u_direction'], 0, 1);
          gl.uniform2f(blurCropProgram.uniforms['u_texelSize'], 1 / res.blurFBO_A.width, 1 / res.blurFBO_A.height);
          gl.uniform1f(blurCropProgram.uniforms['u_blurAmount'], B);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        } else {
          // --- Fast path (default, blur = 0px): ONE shader, ONE pass, straight to the screen.
          // Distortion, reflection and the binary UI-shape crop all happen right here. ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, glassCanvas.width, glassCanvas.height);
          gl.useProgram(mainProgram.program);
          bindQuad(mainProgram);
          setMainUniforms(true);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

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
        const res = this.glResources[id];
        if (gl && res) {
          [res.mainProgram, res.blurProgram, res.blurCropProgram].forEach((p) => {
            if (!p) return;
            const shaders = gl.getAttachedShaders(p.program) || [];
            shaders.forEach((s) => gl.deleteShader(s));
            gl.deleteProgram(p.program);
          });
          [res.sceneFBO, res.blurFBO_A].forEach((f) => {
            if (!f) return;
            gl.deleteTexture(f.tex);
            gl.deleteFramebuffer(f.fbo);
          });
          gl.deleteTexture(res.stageTexture);
          gl.deleteTexture(res.uiTexture);
          gl.deleteBuffer(res.positionBuffer);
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
