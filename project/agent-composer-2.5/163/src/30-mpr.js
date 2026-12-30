"use strict";

const MedScanMPR = (() => {
  const { NX, NY, NZ, SPACING } = MedScanCore;
  const R = MedScanRender;

  const PLANE = {
    axial: { label: "轴位", tags: { tr: "A", bl: "R", br: "I" } },
    sagittal: { label: "矢状", tags: { tr: "S", bl: "A", br: "R" } },
    coronal: { label: "冠状", tags: { tr: "S", bl: "L", br: "I" } },
    mip3d: { label: "3D", tags: { bl: "" } },
  };

  class View {
    constructor(root, plane, app) {
      this.root = root;
      this.plane = plane;
      this.app = app;
      this.sliceCanvas = root.querySelector(".slice-canvas");
      this.overlayCanvas = root.querySelector(".overlay-canvas");
      this.sliceCtx = this.sliceCanvas.getContext("2d", { alpha: false });
      this.overlayCtx = this.overlayCanvas.getContext("2d");
      this.tags = {
        tr: root.querySelector('[data-tag="tr"]'),
        bl: root.querySelector('[data-tag="bl"]'),
        br: root.querySelector('[data-tag="br"]'),
      };
      this._bind();
    }

    _bind() {
      const c = this.sliceCanvas;
      c.addEventListener("wheel", (e) => this.app.onWheel(this, e), { passive: false });
      c.addEventListener("mousedown", (e) => this.app.onPointerDown(this, e));
      c.addEventListener("mousemove", (e) => this.app.onPointerMove(this, e));
      c.addEventListener("mouseup", (e) => this.app.onPointerUp(this, e));
      c.addEventListener("mouseleave", (e) => this.app.onPointerUp(this, e));
      c.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    resize() {
      const rect = this.root.getBoundingClientRect();
      const w = Math.max(64, Math.floor(rect.width));
      const h = Math.max(64, Math.floor(rect.height));
      if (this.overlayCanvas.width !== w) {
        this.overlayCanvas.width = w;
        this.overlayCanvas.height = h;
      }
      return { w, h };
    }

    renderSlice() {
      const { w, h } = this.resize();
      const { data } = this.app.volume;
      const { ww, wl } = this.app.state;
      const c = this.app.state.cross;
      let img;
      if (this.plane === "axial") {
        img = R.renderAxialSlice(data, c.z, ww, wl, w, h);
      } else if (this.plane === "sagittal") {
        img = R.renderSagittalSlice(data, c.x, ww, wl, w, h);
      } else if (this.plane === "coronal") {
        img = R.renderCoronalSlice(data, c.y, ww, wl, w, h);
      } else {
        this.app.render3D(this.sliceCtx, w, h);
        this.drawOverlay(w, h);
        this.updateTags();
        return;
      }
      R.putImage(this.sliceCtx, img, w, h);
      this.drawOverlay(w, h);
      this.updateTags();
    }

    voxelFromPixel(px, py, w, h) {
      const c = this.app.state.cross;
      if (this.plane === "axial") {
        return {
          x: (px / w) * NX,
          y: (py / h) * NY,
          z: c.z,
        };
      }
      if (this.plane === "sagittal") {
        return {
          x: c.x,
          y: (px / w) * NY,
          z: ((h - py) / h) * NZ,
        };
      }
      if (this.plane === "coronal") {
        return {
          x: (px / w) * NX,
          y: c.y,
          z: ((h - py) / h) * NZ,
        };
      }
      return { x: c.x, y: c.y, z: c.z };
    }

    pixelFromVoxel(v, w, h) {
      if (this.plane === "axial") {
        return { x: (v.x / NX) * w, y: (v.y / NY) * h };
      }
      if (this.plane === "sagittal") {
        return { x: (v.y / NY) * w, y: h - (v.z / NZ) * h };
      }
      if (this.plane === "coronal") {
        return { x: (v.x / NX) * w, y: h - (v.z / NZ) * h };
      }
      return { x: w / 2, y: h / 2 };
    }

    drawOverlay(w, h) {
      const ctx = this.overlayCtx;
      ctx.clearRect(0, 0, w, h);
      const c = this.app.state.cross;
      if (this.plane === "mip3d") return;

      if (this.plane === "axial") {
        const px = (c.x / NX) * w;
        const py = (c.y / NY) * h;
        this._crosshair(ctx, px, py, w, h, "#22d3ee", "#e879f9");
      } else if (this.plane === "sagittal") {
        const px = (c.y / NY) * w;
        const py = h - (c.z / NZ) * h;
        this._crosshair(ctx, px, py, w, h, "#e879f9", "#fbbf24");
      } else if (this.plane === "coronal") {
        const px = (c.x / NX) * w;
        const py = h - (c.z / NZ) * h;
        this._crosshair(ctx, px, py, w, h, "#22d3ee", "#fbbf24");
      }

      this.app.drawToolOverlay(this, ctx, w, h);
    }

    _crosshair(ctx, px, py, w, h, c1, c2) {
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = c1;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    updateTags() {
      const meta = PLANE[this.plane];
      const c = this.app.state.cross;
      const sl = this.sliceIndex();
      const tr = this.tags.tr;
      const bl = this.tags.bl;
      const br = this.tags.br;
      if (this.plane === "mip3d") {
        if (bl) bl.textContent = this.app.state.mipMode === "mip" ? "MIP" : "VR";
        return;
      }
      if (tr) tr.textContent = meta.tags.tr || "";
      if (bl) {
        bl.textContent = `${meta.tags.bl}  ${SPACING} mm  #${sl + 1}/${this.sliceCount()}`;
      }
      if (br) {
        br.textContent = `X${Math.round(c.x)} Y${Math.round(c.y)} Z${Math.round(c.z)}  ${meta.tags.br}`;
      }
    }

    sliceIndex() {
      const c = this.app.state.cross;
      if (this.plane === "axial") return Math.floor(c.z);
      if (this.plane === "sagittal") return Math.floor(c.x);
      if (this.plane === "coronal") return Math.floor(c.y);
      return 0;
    }

    sliceCount() {
      if (this.plane === "axial") return NZ;
      if (this.plane === "sagittal") return NX;
      if (this.plane === "coronal") return NY;
      return 1;
    }
  }

  return { View, PLANE };
})();