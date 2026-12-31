(function () {
  "use strict";

  document.documentElement.classList.add("js");

  function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vecScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function vecDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vecCross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function vecLen(a) { return Math.hypot(a[0], a[1], a[2]); }
  function vecNorm(a) {
    var l = vecLen(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function vecLerp(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rotateAroundAxis(pt, origin, axisUnit, angle) {
    var p = vecSub(pt, origin);
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    var d = vecDot(axisUnit, p);
    var cr = vecCross(axisUnit, p);
    var rot = [
      p[0] * c + cr[0] * s + axisUnit[0] * d * (1 - c),
      p[1] * c + cr[1] * s + axisUnit[1] * d * (1 - c),
      p[2] * c + cr[2] * s + axisUnit[2] * d * (1 - c)
    ];
    return vecAdd(origin, rot);
  }

  function readTokens() {
    var st = getComputedStyle(document.documentElement);
    function get(name, fallback) {
      var v = st.getPropertyValue(name);
      return v ? v.trim() : fallback;
    }
    return {
      paper: get("--color-paper", "#d2d6dc"),
      sheet: get("--color-sheet", "#eceff3"),
      ink: get("--color-ink", "#1e242c"),
      ink2: get("--color-ink-2", "#2f3844"),
      muted: get("--color-muted", "#596270"),
      accent: get("--color-accent", "#9d174d"),
      aux: get("--color-geo-aux", "#1e5684"),
      axis: get("--color-geo-axis", "#6b7380"),
      hidden: get("--color-geo-hidden", "#7b838f"),
      faceFront: get("--color-geo-face-front", "rgba(216,222,232,0.35)"),
      faceHi: get("--color-geo-face-hi", "rgba(157,23,77,0.16)"),
      faceAlt: get("--color-geo-face-alt", "rgba(30,86,132,0.16)"),
      fontDisplay: get("--font-display", "sans-serif"),
      fontMath: get("--font-math", "serif"),
      fontMono: get("--font-outlier", "monospace")
    };
  }

  function GeoViewer(canvas, sceneBuilder, initialState) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sceneBuilder = sceneBuilder;
    this.tokens = readTokens();
    this.state = Object.assign({
      yaw: 0.68,
      pitch: 0.42,
      zoom: 1.0,
      param: 0.3333
    }, initialState || {});
    this.defaultView = {
      yaw: this.state.yaw,
      pitch: this.state.pitch,
      zoom: this.state.zoom
    };
    this.pointers = new Map();
    this.pinchDist = 0;
    this.bindEvents();
    this.resize();
    this.render();
  }

  GeoViewer.prototype.bindEvents = function () {
    var self = this;
    var el = this.canvas;

    el.addEventListener("pointerdown", function (e) {
      el.setPointerCapture(e.pointerId);
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (self.pointers.size === 2) {
        var pts = Array.from(self.pointers.values());
        self.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    el.addEventListener("pointermove", function (e) {
      if (!self.pointers.has(e.pointerId)) return;
      var prev = self.pointers.get(e.pointerId);
      var dx = e.clientX - prev.x;
      var dy = e.clientY - prev.y;
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (self.pointers.size === 1) {
        self.state.yaw -= dx * 0.011;
        self.state.pitch = Math.max(-1.42, Math.min(1.42, self.state.pitch + dy * 0.011));
        self.render();
      } else if (self.pointers.size === 2) {
        var pts = Array.from(self.pointers.values());
        var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (self.pinchDist > 10) {
          var factor = dist / self.pinchDist;
          self.state.zoom = Math.max(0.65, Math.min(1.85, self.state.zoom * factor));
          self.pinchDist = dist;
          self.render();
        }
      }
    });

    function endPtr(e) {
      self.pointers.delete(e.pointerId);
      if (self.pointers.size < 2) self.pinchDist = 0;
    }
    el.addEventListener("pointerup", endPtr);
    el.addEventListener("pointercancel", endPtr);

    el.addEventListener("wheel", function (e) {
      e.preventDefault();
      var delta = e.deltaY < 0 ? 1.08 : 0.92;
      self.state.zoom = Math.max(0.65, Math.min(1.85, self.state.zoom * delta));
      self.render();
    }, { passive: false });

    window.addEventListener("resize", function () {
      self.resize();
      self.render();
    });
  };

  GeoViewer.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = Math.max(280, rect.width);
    this.h = Math.max(210, rect.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  GeoViewer.prototype.setView = function (yaw, pitch, zoom) {
    this.state.yaw = yaw;
    this.state.pitch = pitch;
    if (typeof zoom === "number") this.state.zoom = zoom;
    this.render();
  };

  GeoViewer.prototype.resetView = function () {
    this.state.yaw = this.defaultView.yaw;
    this.state.pitch = this.defaultView.pitch;
    this.state.zoom = this.defaultView.zoom;
    this.render();
  };

  GeoViewer.prototype.update = function (patch) {
    Object.assign(this.state, patch);
    this.render();
  };

  GeoViewer.prototype.render = function () {
    var ctx = this.ctx;
    var w = this.w;
    var h = this.h;
    var tk = this.tokens;
    var scene = this.sceneBuilder(this.state);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = tk.paper;
    ctx.fillRect(0, 0, w, h);

    // Subtle measurement frame corner ticks
    ctx.strokeStyle = tk.axis;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.globalAlpha = 1;

    var center = scene.center || [0, 0, 0];
    var scale = (Math.min(w, h) * 0.36 * (scene.scale || 1)) * this.state.zoom;
    var cy = Math.cos(this.state.yaw);
    var sy = Math.sin(this.state.yaw);
    var cp = Math.cos(this.state.pitch);
    var sp = Math.sin(this.state.pitch);

    // Right-handed Z-up coordinate system projected to screen
    var camDir = [
      Math.cos(this.state.pitch) * Math.sin(this.state.yaw),
      -Math.cos(this.state.pitch) * Math.cos(this.state.yaw),
      Math.sin(this.state.pitch)
    ];

    function project(pt) {
      var rel = vecSub(pt, center);
      // Rotate around Z by yaw so camera looks toward origin from camDir
      var rx = rel[0] * cy + rel[1] * sy;
      var ry = -rel[0] * sy + rel[1] * cy;
      var rz = rel[2];
      // Pitch > 0 views from above: farther (+ry) projects higher on screen, closer (-ry) projects lower
      var syScreen = rz * cp + ry * sp;
      var depth = ry * cp - rz * sp; // larger depth means farther from camera
      var persp = 1 / (1 + depth * 0.045);
      return {
        x: w * 0.5 + rx * scale * persp,
        y: h * 0.54 - syScreen * scale * persp,
        depth: depth
      };
    }

    var ptsMap = scene.points;
    var projMap = {};
    Object.keys(ptsMap).forEach(function (k) {
      projMap[k] = project(ptsMap[k]);
    });

    // Compute face orientations for solid visibility (standard solid/dashed edge logic)
    var faceFacing = {};
    var faces = scene.faces || [];
    faces.forEach(function (f, idx) {
      var p0 = ptsMap[f.verts[0]];
      var p1 = ptsMap[f.verts[1]];
      var p2 = ptsMap[f.verts[2]];
      var n = vecCross(vecSub(p1, p0), vecSub(p2, p0));
      // Ensure outward normal points away from solid center if convex outward flag set
      if (f.outwardFrom) {
        var fc = [0, 0, 0];
        f.verts.forEach(function (v) { fc = vecAdd(fc, ptsMap[v]); });
        fc = vecScale(fc, 1 / f.verts.length);
        if (vecDot(n, vecSub(fc, f.outwardFrom)) < 0) {
          n = vecScale(n, -1);
        }
      }
      var facing = vecDot(n, camDir) > -0.02;
      faceFacing[f.id || ("f" + idx)] = facing;
      f._facing = facing;
      var dsum = 0;
      f.verts.forEach(function (v) { dsum += projMap[v].depth; });
      f._depth = dsum / f.verts.length;
    });

    // Draw filled faces back-to-front
    var sortedFaces = faces.slice().sort(function (a, b) { return b._depth - a._depth; });
    sortedFaces.forEach(function (f) {
      if (!f.fill) return;
      ctx.beginPath();
      f.verts.forEach(function (v, i) {
        var p = projMap[v];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      if (f.fill === "base") ctx.fillStyle = tk.faceFront;
      else if (f.fill === "accent") ctx.fillStyle = tk.faceHi;
      else if (f.fill === "alt") ctx.fillStyle = tk.faceAlt;
      else ctx.fillStyle = f.fill;
      ctx.fill();
    });

    // Draw optional coordinate axes
    if (scene.axes) {
      var orig = project(scene.axes.origin);
      scene.axes.dirs.forEach(function (ax) {
        var tip = project(vecAdd(scene.axes.origin, ax.vec));
        ctx.save();
        ctx.strokeStyle = tk.axis;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(orig.x, orig.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
        // Arrowhead
        var ang = Math.atan2(tip.y - orig.y, tip.x - orig.x);
        ctx.fillStyle = tk.axis;
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(tip.x - 8 * Math.cos(ang - 0.35), tip.y - 8 * Math.sin(ang - 0.35));
        ctx.lineTo(tip.x - 8 * Math.cos(ang + 0.35), tip.y - 8 * Math.sin(ang + 0.35));
        ctx.closePath();
        ctx.fill();
        ctx.font = "italic 600 14px " + tk.fontMath;
        ctx.fillStyle = tk.ink2;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ax.label, tip.x + 12 * Math.cos(ang), tip.y + 12 * Math.sin(ang));
        ctx.restore();
      });
    }

    // Draw right-angle markers
    (scene.rightAngles || []).forEach(function (ra) {
      var v = ptsMap[ra.vertex];
      var u1 = vecNorm(vecSub(ptsMap[ra.p1], v));
      var u2 = vecNorm(vecSub(ptsMap[ra.p2], v));
      var sz = ra.size || 0.25;
      var q1 = project(vecAdd(v, vecScale(u1, sz)));
      var q2 = project(vecAdd(v, vecScale(u2, sz)));
      var q12 = project(vecAdd(v, vecAdd(vecScale(u1, sz), vecScale(u2, sz))));
      ctx.save();
      ctx.strokeStyle = ra.color === "accent" ? tk.accent : (ra.color === "aux" ? tk.aux : tk.ink2);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(q1.x, q1.y);
      ctx.lineTo(q12.x, q12.y);
      ctx.lineTo(q2.x, q2.y);
      ctx.stroke();
      ctx.restore();
    });

    // Draw solid edges with automatic hidden-line dashing
    (scene.edges || []).forEach(function (e) {
      var a = projMap[e.a];
      var b = projMap[e.b];
      var visible = true;
      if (e.faces && e.faces.length) {
        visible = e.faces.some(function (fid) { return faceFacing[fid]; });
      }
      if (e.dashed === true) visible = false;
      if (e.dashed === false) visible = true;

      ctx.save();
      if (e.style === "accent") {
        ctx.strokeStyle = tk.accent;
        ctx.lineWidth = e.width || 2.5;
      } else if (e.style === "aux") {
        ctx.strokeStyle = tk.aux;
        ctx.lineWidth = e.width || 2.0;
      } else {
        ctx.strokeStyle = visible ? tk.ink : tk.hidden;
        ctx.lineWidth = visible ? (e.width || 2.0) : 1.3;
      }
      if (!visible) {
        ctx.setLineDash([6, 4]);
      }
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();

      if (e.label) {
        var mx = (a.x + b.x) * 0.5;
        var my = (a.y + b.y) * 0.5;
        ctx.save();
        ctx.font = "500 12px " + tk.fontMono;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var tw = ctx.measureText(e.label).width;
        ctx.fillStyle = tk.sheet;
        ctx.fillRect(mx - tw * 0.5 - 4, my - 9, tw + 8, 18);
        ctx.fillStyle = e.style === "accent" ? tk.accent : (e.style === "aux" ? tk.aux : tk.ink);
        ctx.fillText(e.label, mx, my);
        ctx.restore();
      }
    });

    // Draw highlighted points and vertex labels
    var centerProj = project(center);
    (scene.labels || []).forEach(function (lb) {
      var p = projMap[lb.key];
      if (!p) return;

      if (lb.dot) {
        ctx.save();
        ctx.fillStyle = lb.style === "accent" ? tk.accent : (lb.style === "aux" ? tk.aux : tk.ink);
        ctx.beginPath();
        ctx.arc(p.x, p.y, lb.radius || 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      var dx = p.x - centerProj.x;
      var dy = p.y - centerProj.y;
      var dlen = Math.hypot(dx, dy) || 1;
      var off = lb.offset || 16;
      var lx = p.x + (dx / dlen) * off + (lb.dx || 0);
      var ly = p.y + (dy / dlen) * off + (lb.dy || 0);

      ctx.save();
      ctx.font = "italic 600 15px " + tk.fontMath;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = tk.paper;
      ctx.lineJoin = "round";
      var text = lb.text || lb.key;
      if (lb.sub) {
        ctx.strokeText(text, lx - 3, ly);
        ctx.fillStyle = lb.style === "accent" ? tk.accent : (lb.style === "aux" ? tk.aux : tk.ink);
        ctx.fillText(text, lx - 3, ly);
        ctx.font = "500 10px " + tk.fontMono;
        ctx.strokeText(lb.sub, lx + 6, ly + 5);
        ctx.fillText(lb.sub, lx + 6, ly + 5);
      } else {
        ctx.strokeText(text, lx, ly);
        ctx.fillStyle = lb.style === "accent" ? tk.accent : (lb.style === "aux" ? tk.aux : tk.ink);
        ctx.fillText(text, lx, ly);
      }
      ctx.restore();
    });
  };

  // ==================== Four Exact Exam Scenes ====================
  var S3 = Math.sqrt(3);

  function buildQ1(st) {
    var t = typeof st.param === "number" ? st.param : 1 / 3;
    var A = [0, 0, 0];
    var B = [4, 0, 0];
    var C = [2, 2, 0];
    var D = [0, 2, 0];
    var P = [0, 1, S3];
    var O = [0, 1, 0];
    var E = vecLerp(P, B, 0.5);
    var F = vecLerp(P, A, 0.5);
    var Q = vecLerp(P, B, t);

    // Foot H of Q onto plane PCD: n1 = (0, S3, 1), plane: S3*y + z = 2*S3
    var distSigned = (S3 * Q[1] + Q[2] - 2 * S3) / 4;
    var H = [Q[0], Q[1] - distSigned * S3, Q[2] - distSigned];

    var points = { A: A, B: B, C: C, D: D, P: P, O: O, E: E, F: F, Q: Q, H: H };
    var interior = [1.5, 0.9, 0.45];

    var faces = [
      { id: "base", verts: ["A", "B", "C", "D"], outwardFrom: interior, fill: "base" },
      { id: "pab", verts: ["P", "A", "B"], outwardFrom: interior, fill: st.showAux ? "alt" : "base" },
      { id: "pbc", verts: ["P", "B", "C"], outwardFrom: interior, fill: st.showPlanes ? "alt" : "base" },
      { id: "pcd", verts: ["P", "C", "D"], outwardFrom: interior, fill: (st.showPlanes || st.showQ) ? "accent" : "base" },
      { id: "pad", verts: ["P", "D", "A"], outwardFrom: interior, fill: "base" }
    ];

    var edges = [
      { a: "A", b: "B", faces: ["base", "pab"], label: st.showLen ? "4" : null },
      { a: "B", b: "C", faces: ["base", "pbc"] },
      { a: "C", b: "D", faces: ["base", "pcd"], label: st.showLen ? "2" : null },
      { a: "D", b: "A", faces: ["base", "pad"], label: st.showLen ? "2" : null },
      { a: "P", b: "A", faces: ["pab", "pad"] },
      { a: "P", b: "B", faces: ["pab", "pbc"] },
      { a: "P", b: "C", faces: ["pbc", "pcd"] },
      { a: "P", b: "D", faces: ["pcd", "pad"] },
      { a: "C", b: "E", style: "aux", dashed: false, width: 2.2 }
    ];

    var labels = [
      { key: "A" }, { key: "B" }, { key: "C" }, { key: "D" }, { key: "P" },
      { key: "E", dot: true, style: "aux" }
    ];
    var rightAngles = [{ vertex: "A", p1: "B", p2: "D", size: 0.32 }];

    if (st.showAux) {
      edges.push(
        { a: "E", b: "F", style: "aux", dashed: true, width: 1.8 },
        { a: "D", b: "F", style: "aux", dashed: false, width: 2.2 },
        { a: "P", b: "O", style: "aux", dashed: true, width: 1.6 }
      );
      labels.push(
        { key: "F", dot: true, style: "aux" },
        { key: "O", dot: true, style: "aux", offset: 14 }
      );
      rightAngles.push(
        { vertex: "F", p1: "P", p2: "D", size: 0.24, color: "aux" },
        { vertex: "O", p1: "P", p2: "D", size: 0.22, color: "aux" }
      );
    }

    if (st.showQ) {
      edges.push(
        { a: "A", b: "Q", style: "accent", dashed: false, width: 2.6 },
        { a: "Q", b: "H", style: "accent", dashed: true, width: 1.7 }
      );
      labels.push({ key: "Q", dot: true, style: "accent", radius: 5, offset: 18 });
    }

    var axes = st.showAxes ? {
      origin: A,
      dirs: [
        { vec: [4.8, 0, 0], label: "x" },
        { vec: [0, 3.0, 0], label: "y" },
        { vec: [0, 0, 2.5], label: "z" }
      ]
    } : null;

    return {
      center: [1.5, 1.0, 0.75],
      scale: 0.56,
      points: points,
      faces: faces,
      edges: edges,
      labels: labels,
      rightAngles: rightAngles,
      axes: axes
    };
  }

  function buildQ2(st) {
    var s = typeof st.param === "number" ? st.param : 0.5;
    var C = [0, 0, 0];
    var B = [2, 0, 0];
    var A = [1, S3, 0];
    var C1 = [0, 0, 2];
    var B1 = [2, 0, 2];
    var A1 = [1, S3, 2];
    var D = [1, S3, 1];
    var M = [1.5, S3 / 2, 2];
    var Q = [1, 0, 2];
    var N = [0, 0, 1];
    var P = vecLerp(Q, N, s);
    var P0 = [0.5, 0, 1.5];
    var Pp = [P[0], P[1], 0];
    var Dp = [D[0], D[1], 0];

    var points = { A: A, B: B, C: C, A1: A1, B1: B1, C1: C1, D: D, M: M, Q: Q, N: N, P: P, P0: P0, Pp: Pp, Dp: Dp };
    var interior = [1, S3 / 3, 1];

    var faces = [
      { id: "bot", verts: ["A", "B", "C"], outwardFrom: interior, fill: "base" },
      { id: "top", verts: ["A1", "B1", "C1"], outwardFrom: interior, fill: "base" },
      { id: "f_ab", verts: ["A", "B", "B1", "A1"], outwardFrom: interior, fill: "base" },
      { id: "f_bc", verts: ["B", "C", "C1", "B1"], outwardFrom: interior, fill: "base" },
      { id: "f_ca", verts: ["C", "A", "A1", "C1"], outwardFrom: interior, fill: "base" }
    ];

    if (st.showTargetPlane) {
      faces.push({ id: "ab1c", verts: ["A", "B1", "C"], fill: "alt" });
    }
    if (st.showParallelPlane) {
      faces.push({ id: "dmqn", verts: ["D", "M", "Q", "N"], fill: "accent" });
    }

    var edges = [
      { a: "A", b: "B", faces: ["bot", "f_ab"] },
      { a: "B", b: "C", faces: ["bot", "f_bc"], label: st.showLen ? "2" : null },
      { a: "C", b: "A", faces: ["bot", "f_ca"] },
      { a: "A1", b: "B1", faces: ["top", "f_ab"] },
      { a: "B1", b: "C1", faces: ["top", "f_bc"] },
      { a: "C1", b: "A1", faces: ["top", "f_ca"] },
      { a: "A", b: "A1", faces: ["f_ab", "f_ca"] },
      { a: "B", b: "B1", faces: ["f_ab", "f_bc"], label: st.showLen ? "2" : null },
      { a: "C", b: "C1", faces: ["f_bc", "f_ca"] }
    ];

    if (st.showTargetPlane) {
      edges.push(
        { a: "A", b: "B1", style: "aux", dashed: true, width: 1.8 },
        { a: "B1", b: "C", style: "aux", dashed: false, width: 2.0 }
      );
    }

    if (st.showParallelPlane) {
      edges.push(
        { a: "D", b: "M", style: "aux", dashed: true, width: 1.7 },
        { a: "M", b: "Q", style: "aux", dashed: false, width: 1.7 },
        { a: "D", b: "N", style: "aux", dashed: true, width: 1.7 }
      );
    }

    // Locus QN and moving segment DP
    edges.push(
      { a: "Q", b: "N", style: "accent", dashed: false, width: 2.8 },
      { a: "D", b: "P", style: "accent", dashed: false, width: 2.4 }
    );

    if (st.showIso) {
      edges.push(
        { a: "D", b: "Q", style: "aux", dashed: true, width: 1.6 },
        { a: "D", b: "N", style: "aux", dashed: true, width: 1.6 }
      );
    }

    var labels = [
      { key: "A" }, { key: "B" }, { key: "C" },
      { key: "A1", text: "A", sub: "1" },
      { key: "B1", text: "B", sub: "1" },
      { key: "C1", text: "C", sub: "1" },
      { key: "D", dot: true, style: "aux" },
      { key: "Q", dot: true, style: "accent" },
      { key: "N", dot: true, style: "accent" },
      { key: "P", dot: true, style: "accent", radius: 5, offset: 18 }
    ];
    if (st.showParallelPlane) {
      labels.push({ key: "M", dot: true, style: "aux" });
    }

    return {
      center: [1, S3 / 3, 1.05],
      scale: 0.74,
      points: points,
      faces: faces,
      edges: edges,
      labels: labels,
      rightAngles: []
    };
  }

  function buildQ3(st) {
    // Right triangular prism ABC-A1B1C1, angle ABC = 90, AB = 3, BC = 4, AA1 = 4, D mid AC
    var B = [0, 0, 0];
    var A = [3, 0, 0];
    var C = [0, 4, 0];
    var B1 = [0, 0, 4];
    var A1 = [3, 0, 4];
    var C1 = [0, 4, 4];
    var D = [1.5, 2, 0];
    var O = [1.5, 0, 2];

    var points = { A: A, B: B, C: C, A1: A1, B1: B1, C1: C1, D: D, O: O };
    var interior = [1, 1.3, 2];

    var faces = [
      { id: "bot", verts: ["A", "B", "C"], outwardFrom: interior, fill: "base" },
      { id: "top", verts: ["A1", "B1", "C1"], outwardFrom: interior, fill: "base" },
      { id: "f_ab", verts: ["A", "B", "B1", "A1"], outwardFrom: interior, fill: "base" },
      { id: "f_bc", verts: ["B", "C", "C1", "B1"], outwardFrom: interior, fill: "base" },
      { id: "f_ca", verts: ["C", "A", "A1", "C1"], outwardFrom: interior, fill: "base" }
    ];

    var edges = [
      { a: "A", b: "B", faces: ["bot", "f_ab"], label: st.showLen ? "3" : null },
      { a: "B", b: "C", faces: ["bot", "f_bc"], label: st.showLen ? "4" : null },
      { a: "C", b: "A", faces: ["bot", "f_ca"] },
      { a: "A1", b: "B1", faces: ["top", "f_ab"] },
      { a: "B1", b: "C1", faces: ["top", "f_bc"] },
      { a: "C1", b: "A1", faces: ["top", "f_ca"] },
      { a: "A", b: "A1", faces: ["f_ab", "f_ca"], label: st.showLen ? "4" : null },
      { a: "B", b: "B1", faces: ["f_ab", "f_bc"] },
      { a: "C", b: "C1", faces: ["f_bc", "f_ca"] }
    ];

    var labels = [
      { key: "A" }, { key: "B" }, { key: "C" },
      { key: "A1", text: "A", sub: "1" },
      { key: "B1", text: "B", sub: "1" },
      { key: "C1", text: "C", sub: "1" },
      { key: "D", dot: true, style: "aux" }
    ];

    var rightAngles = [{ vertex: "B", p1: "A", p2: "C", size: 0.42 }];

    if (st.mode === "parallel" || st.mode === "all") {
      faces.push({ id: "a1bd", verts: ["A1", "B", "D"], fill: "alt" });
      edges.push(
        { a: "A1", b: "B", style: "aux", dashed: false, width: 2.0 },
        { a: "A1", b: "D", style: "aux", dashed: true, width: 1.9 },
        { a: "B", b: "D", style: "aux", dashed: true, width: 1.9 },
        { a: "A", b: "B1", style: "aux", dashed: true, width: 1.6 },
        { a: "O", b: "D", style: "accent", dashed: false, width: 2.5 },
        { a: "B1", b: "C", style: "accent", dashed: false, width: 2.5 }
      );
      labels.push({ key: "O", dot: true, style: "accent" });
    }

    if (st.mode === "volume") {
      faces.push(
        { id: "vol_base", verts: ["B", "C", "D"], fill: "accent" },
        { id: "vol_s1", verts: ["A1", "B", "C"], fill: "alt" }
      );
      edges.push(
        { a: "B", b: "D", style: "accent", dashed: false, width: 2.2 },
        { a: "A1", b: "B", style: "accent", dashed: false, width: 2.2 },
        { a: "A1", b: "C", style: "accent", dashed: false, width: 2.2 },
        { a: "A1", b: "D", style: "accent", dashed: true, width: 2.0 }
      );
    }

    if (st.mode === "angle") {
      faces.push({ id: "tri_ang", verts: ["A1", "A", "C"], fill: "accent" });
      edges.push(
        { a: "A1", b: "C", style: "accent", dashed: false, width: 2.6 },
        { a: "A", b: "C", style: "aux", dashed: false, width: 2.2, label: "5" },
        { a: "A", b: "A1", style: "aux", dashed: false, width: 2.4, label: "4" }
      );
      rightAngles.push({ vertex: "A", p1: "A1", p2: "C", size: 0.45, color: "accent" });
    }

    return {
      center: [1.1, 1.5, 1.75],
      scale: 0.35,
      points: points,
      faces: faces,
      edges: edges,
      labels: labels,
      rightAngles: rightAngles
    };
  }

  function buildQ4(st) {
    // Regular square pyramid P-ABCD, side = 6, height PO = 4, OE = 3, slant PE = 5
    // Supports smooth net unfolding u in [0, 1]
    var u = typeof st.param === "number" ? st.param : 0;
    var A = [-3, -3, 0];
    var B = [3, -3, 0];
    var C = [3, 3, 0];
    var D = [-3, 3, 0];
    var O = [0, 0, 0];
    var P = [0, 0, 4];
    var E = [3, 0, 0]; // midpoint of BC

    // Dihedral angle between face and base is atan(4/3). Unfolding angle outward is pi - atan(4/3)
    var dihedral = Math.atan2(4, 3);
    var unfoldAngle = (Math.PI - dihedral) * u;

    // 4 triangular flaps rotating outward around edges AB, BC, CD, DA
    var P_ab = rotateAroundAxis(P, A, [1, 0, 0], unfoldAngle);
    var P_bc = rotateAroundAxis(P, B, [0, 1, 0], unfoldAngle);
    var P_cd = rotateAroundAxis(P, C, [-1, 0, 0], unfoldAngle);
    var P_da = rotateAroundAxis(P, D, [0, -1, 0], unfoldAngle);

    var points = {
      A: A, B: B, C: C, D: D, O: O, P: P, E: E,
      P1: P_ab, P2: P_bc, P3: P_cd, P4: P_da
    };

    var isFolded = u < 0.02;
    var interior = [0, 0, 1.2];
    var faces, edges, labels, rightAngles = [];

    if (isFolded) {
      faces = [
        { id: "base", verts: ["A", "B", "C", "D"], outwardFrom: interior, fill: "base" },
        { id: "f_ab", verts: ["P", "A", "B"], outwardFrom: interior, fill: "base" },
        { id: "f_bc", verts: ["P", "B", "C"], outwardFrom: interior, fill: st.showTri ? "alt" : "base" },
        { id: "f_cd", verts: ["P", "C", "D"], outwardFrom: interior, fill: "base" },
        { id: "f_da", verts: ["P", "D", "A"], outwardFrom: interior, fill: "base" }
      ];
      edges = [
        { a: "A", b: "B", faces: ["base", "f_ab"], label: st.showLen ? "6" : null },
        { a: "B", b: "C", faces: ["base", "f_bc"], label: st.showLen ? "6" : null },
        { a: "C", b: "D", faces: ["base", "f_cd"] },
        { a: "D", b: "A", faces: ["base", "f_da"] },
        { a: "P", b: "A", faces: ["f_ab", "f_da"] },
        { a: "P", b: "B", faces: ["f_ab", "f_bc"] },
        { a: "P", b: "C", faces: ["f_bc", "f_cd"] },
        { a: "P", b: "D", faces: ["f_cd", "f_da"] },
        { a: "P", b: "O", style: "aux", dashed: true, width: 1.8, label: st.showLen ? "4" : null }
      ];
      labels = [
        { key: "A" }, { key: "B" }, { key: "C" }, { key: "D" },
        { key: "P" },
        { key: "O", dot: true, style: "aux", offset: 14 }
      ];
      if (st.showTri) {
        faces.push({ id: "poe", verts: ["P", "O", "E"], fill: "accent" });
        edges.push(
          { a: "O", b: "E", style: "accent", dashed: true, width: 2.2, label: "3" },
          { a: "P", b: "E", style: "accent", dashed: false, width: 2.6, label: "5" }
        );
        labels.push({ key: "E", dot: true, style: "accent" });
        rightAngles.push(
          { vertex: "O", p1: "P", p2: "E", size: 0.52, color: "accent" },
          { vertex: "E", p1: "P", p2: "C", size: 0.45, color: "aux" }
        );
      }
    } else {
      faces = [
        { id: "base", verts: ["A", "B", "C", "D"], fill: "alt" },
        { id: "f1", verts: ["A", "B", "P1"], fill: "accent" },
        { id: "f2", verts: ["B", "C", "P2"], fill: "accent" },
        { id: "f3", verts: ["C", "D", "P3"], fill: "accent" },
        { id: "f4", verts: ["D", "A", "P4"], fill: "accent" }
      ];
      edges = [
        { a: "A", b: "B", dashed: false, label: "6" },
        { a: "B", b: "C", dashed: false, label: "6" },
        { a: "C", b: "D", dashed: false },
        { a: "D", b: "A", dashed: false },
        { a: "A", b: "P1", dashed: false }, { a: "B", b: "P1", dashed: false },
        { a: "B", b: "P2", dashed: false }, { a: "C", b: "P2", dashed: false },
        { a: "C", b: "P3", dashed: false }, { a: "D", b: "P3", dashed: false },
        { a: "D", b: "P4", dashed: false }, { a: "A", b: "P4", dashed: false },
        { a: "E", b: "P2", style: "accent", dashed: true, width: 2.2, label: "5" }
      ];
      labels = [
        { key: "A" }, { key: "B" }, { key: "C" }, { key: "D" },
        { key: "E", dot: true, style: "accent" },
        { key: "P2", text: "P", style: "accent" }
      ];
    }

    return {
      center: [0, 0, 1.15 * (1 - u)],
      scale: 0.29 - 0.16 * u,
      points: points,
      faces: faces,
      edges: edges,
      labels: labels,
      rightAngles: rightAngles
    };
  }

  window.SolidGeo = {
    GeoViewer: GeoViewer,
    scenes: {
      q1: buildQ1,
      q2: buildQ2,
      q3: buildQ3,
      q4: buildQ4
    }
  };
})();
