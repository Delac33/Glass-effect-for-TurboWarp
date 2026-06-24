/* * Hybrid UI Lite ( Core for Glass Engine )
 * Copyright (C) 2026 Harry333_
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */
 
(function(Scratch) {
  'use strict';

  class UI {
    constructor() {
      this.elements = {};       
      this.mouseFixEnabled = true;
      this._setupMouseListener();
    }

    _setupMouseListener() {
      document.addEventListener('mousemove', (e) => {
        if (this.mouseFixEnabled && e.target.tagName === 'IMG' && e.target.id && this.elements[e.target.id]) {
          this._relayEvent(e, 'mousemove');
        }
      }, { passive: true });

      document.addEventListener('mousedown', (e) => {
        if (this.mouseFixEnabled && e.target.tagName === 'IMG' && e.target.id && this.elements[e.target.id]) {
          this._relayEvent(e, 'mousedown');
          e.stopPropagation();
        }
      }, { capture: true });
    }

    _relayEvent(e, type) {
      const canvas = Scratch.renderer.canvas;
      if (!canvas) return;
      const relayedEvent = new MouseEvent(type, {
        clientX: e.clientX,
        clientY: e.clientY,
        bubbles: true,
        cancelable: true
      });
      canvas.dispatchEvent(relayedEvent);
    }

    _applyPosition(el, scrX, scrY, scale) {
      const canvas = Scratch.renderer.canvas;
      if (!canvas) return;

      const stageW = canvas.clientWidth || 480;
      const stageH = canvas.clientHeight || 360;

      const baseW = el.naturalWidth || 200;
      const baseH = el.naturalHeight || 100;

      const wPixels = baseW * (scale / 100) * (stageW / 480);
      const hPixels = baseH * (scale / 100) * (stageH / 360);

      const xPixels = ((scrX + 240) / 480) * stageW;
      const yPixels = ((180 - scrY) / 360) * stageH;

      Object.assign(el.style, {
        width: `${wPixels}px`,
        height: `${hPixels}px`,
        left: `${xPixels - (wPixels / 2)}px`,
        top: `${yPixels - (hPixels / 2)}px`
      });

      el.dataset.scrX = scrX;
      el.dataset.scrY = scrY;
      el.dataset.scrSize = scale;
    }

    getInfo() {
      return {
        id: 'hybridUI', 
        name: 'Hybrid UI Lite',
        color1: '#e67e22',
        blocks: [
          {
            opcode: 'createUI',
            blockType: Scratch.BlockType.COMMAND,
            text: 'create UI [ID] from costume [COSTUME]',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              COSTUME: { type: Scratch.ArgumentType.STRING, defaultValue: 'costume1' }
            }
          },
          {
            opcode: 'updateUI',
            blockType: Scratch.BlockType.COMMAND,
            text: 'move UI [ID] to x: [X] y: [Y] scale: [S]%',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              X: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
              Y: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
              S: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 }
            }
          },
          {
            opcode: 'setUILayer',
            blockType: Scratch.BlockType.COMMAND,
            text: 'set UI [ID] z-index to [Z]',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              Z: { type: Scratch.ArgumentType.NUMBER, defaultValue: 2 }
            }
          },
          {
            opcode: 'setUIRadius',
            blockType: Scratch.BlockType.COMMAND,
            text: 'set UI [ID] border radius to [RAD] px',
            arguments: {
              ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' },
              RAD: { type: Scratch.ArgumentType.NUMBER, defaultValue: 12 }
            }
          },
          {
            opcode: 'removeUI',
            blockType: Scratch.BlockType.COMMAND,
            text: 'delete UI [ID]',
            arguments: { ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'ui1' } }
          }
        ]
      };
    }

    createUI(args, util) {
      const id = args.ID;
      const costume = util.target.getCostumes().find(c => c.name === args.COSTUME);
      if (!costume) return;

      if (this.elements[id]) {
        this.elements[id].src = costume.asset.encodeDataURI();
        return;
      }

      const img = document.createElement('img');
      img.id = id;
      img.src = costume.asset.encodeDataURI();
      img.style.position = 'absolute';
      img.style.pointerEvents = 'auto';
      img.style.zIndex = '2';
      
      Scratch.renderer.canvas.parentElement.appendChild(img);
      this.elements[id] = img;

      this._applyPosition(img, 0, 0, 100);

      img.onclick = () => {
        Scratch.vm.runtime.startHats('control_broadcast', { BROADCAST_OPTION: `click_${id}` });
      };
    }

    updateUI(args) {
      const img = this.elements[args.ID];
      if (!img) return;
      this._applyPosition(img, args.X, args.Y, args.S);
    }

    setUIRadius(args) {
      const img = this.elements[args.ID];
      if (!img) return;
      img.style.borderRadius = `${args.RAD}px`;
    }

    setUILayer(args) {
      const img = this.elements[args.ID];
      if (img) {
        img.style.zIndex = args.Z;
      }
    }

    removeUI(args) {
      if (this.elements[args.ID]) { 
        this.elements[args.ID].remove(); 
        delete this.elements[args.ID]; 
      }
    }
  }

  const extensionInstance = new UI();
  window.hybridUI = extensionInstance;
  Scratch.extensions.register(extensionInstance);
})(Scratch);