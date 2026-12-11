// Draggable Clawd: a port of the official Claude Code web build's `dragClawd` (assets-proxy.anthropic.com/claude-ai/v2
// assets/v1/c3b9c6b9b-*.js, served to Claude Desktop's Code tab on 2026-12-09; it is lazily loaded by code-pack-68641
// SkP, tag "clawd_drag"). Lift Clawd off the start card, carry it anywhere in the window and let go: depending on where
// and how fast it is thrown it returns home by a hop, a parachute, a jetpack or a wingsuit glide, drawn as pixel art on a
// fixed canvas while the start card's own Clawd is hidden.
//
// The body below is the official module verbatim. Only its three imports are answered here:
//   c  (vendor-frame-start Qe)  react-dom flushSync
//   eN (shared-l-p-m-w-971)     an element's window
//   G3 / hQ (shared-140)        the drag gesture (grabbing cursor + no text selection) and the lost-pointer watch
import { flushSync as e } from "react-dom";

function t(node) {
  if (!node) return null;
  if (node.defaultView !== undefined) return node.defaultView;
  return node.ownerDocument?.defaultView ?? null;
}

// shared-140 hQ, verbatim: when the button comes up without a pointerup reaching us (released outside the window), end
// the carry 200 ms later; moves after that are "awaited" and ignored.
function n(e, t2, n2 = "mouse", r = !0) {
  let i,
    a = !1,
    o = r,
    s = (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== n2) return;
      let r = !!(e.buttons & 1);
      ((o ||= r), i === void 0 ? o && !r && (i = setTimeout(t2, 200)) : (a = !0));
    },
    c = () => {
      o || t2();
    },
    l = t(e);
  return (
    e.addEventListener("pointermove", s),
    l?.addEventListener("blur", c),
    {
      awaited: () => a,
      stop: () => {
        (e.removeEventListener("pointermove", s), l?.removeEventListener("blur", c), clearTimeout(i));
      },
    }
  );
}

// shared-140 G3 as dragClawd uses it ({doc, downEvent} -> showCursor / end): a document-wide cursor while carrying and no
// text selection for the gesture's lifetime.
function r({ doc, downEvent } = {}) {
  let ended = !1,
    cursorStyle;
  const view = doc?.defaultView;
  const blockSelect = (event) => event.preventDefault();
  doc?.addEventListener("selectstart", blockSelect, { capture: !0 });
  for (const node of downEvent?.composedPath?.() ?? [])
    if (view && node instanceof view.ShadowRoot) node.addEventListener("selectstart", blockSelect, { capture: !0 });
  return {
    showCursor(kind) {
      if (ended || cursorStyle || !doc) return;
      cursorStyle = doc.createElement("style");
      cursorStyle.dataset.clawdDragCursor = "";
      cursorStyle.textContent = `*,*::before,*::after{cursor:${kind}!important}`;
      doc.head.append(cursorStyle);
    },
    end() {
      if (ended) return;
      ended = !0;
      cursorStyle?.remove();
      cursorStyle = void 0;
      doc?.removeEventListener("selectstart", blockSelect, { capture: !0 });
      for (const node of downEvent?.composedPath?.() ?? [])
        if (view && node instanceof view.ShadowRoot) node.removeEventListener("selectstart", blockSelect, { capture: !0 });
    },
  };
}

// ---- official module body (c3b9c6b9b) ----
var N;
(function () {
  N = function (i, { box: a, onLift: o, onLand: s }) {
    var c = t(a),
      u = c?.document.createElement("canvas"),
      d = u?.getContext("2d");
    if (!c || !u || !d) return () => void 0;
    var f = c.document.createElement("div"),
      p = c.document.createElement("div"),
      m = () => {
        var { right: e, bottom: t } = a.getBoundingClientRect();
        return { x: e - 38.87, y: t - 144 / 11 };
      },
      h,
      g = 0,
      _,
      v = () => {
        (_?.(),
          c.cancelAnimationFrame(g),
          f.remove(),
          h && ((h = void 0), s()));
      },
      b = (e) => {
        var t = c.devicePixelRatio,
          n = Math.floor(e.at.x * t),
          r = Math.floor(e.at.y * t);
        ((u.width = Math.round(M.width * t)),
          (u.height = Math.round(M.height * t)),
          d.translate(
            M.feetX * t + e.at.x * t - n,
            M.feetY * t + e.at.y * t - r,
          ),
          d.scale(1.4545454545454546 * t, 1.4545454545454546 * t),
          y(d, e));
        var i = e.phase === "starting" || e.phase === "flying",
          a = i && e.gear === "wingsuit" ? 34 : 18;
        ((p.style.left = `${M.feetX - a}px`),
          (p.style.width = `${2 * a}px`),
          (p.style.height = i && e.gear === "parachute" ? "66px" : "28px"),
          (f.style.transform = `translate(${n / t - M.feetX}px, ${r / t - M.feetY}px)`));
      },
      x = () => {
        let t = new l(m(), {
            home: m,
            size: () => ({ width: c.innerWidth, height: c.innerHeight }),
          }),
          n = c.performance.now(),
          r = "",
          i = (o) => {
            var l = Math.min(0.05, (o - n) / 1e3),
              u = Math.ceil(l / 0.008333333333333333);
            for (let e = 0; e < u; e++) t.step(l / u);
            if (
              ((n = o),
              !(
                a.getBoundingClientRect().width > 0 &&
                (t.phase === "carried" || c.document.hasFocus())
              ) || t.isHome)
            ) {
              ((h = void 0), e(s), v());
              return;
            }
            var d = `${Math.floor(t.time * 12)} ${t.at.x} ${t.at.y}`;
            (d !== r && ((r = d), b(t)), (g = c.requestAnimationFrame(i)));
          };
        return (
          (f.ariaHidden = "true"),
          (f.style.cssText =
            "position:fixed;inset:0 auto auto 0;z-index:99;pointer-events:none"),
          (u.style.cssText = `display:block;width:${M.width}px;height:${M.height}px`),
          (p.style.cssText = `position:absolute;bottom:${M.height - M.feetY - 2}px;pointer-events:auto;touch-action:none;cursor:grab`),
          f.append(u, p),
          c.document.body.append(f),
          b(t),
          (g = c.requestAnimationFrame(i)),
          e(o),
          t
        );
      },
      S = (e) => {
        _?.();
        var t = h?.at ?? m();
        h?.carry(t, j);
        var i = [e],
          a = (e) => {
            i = i.filter(({ timeStamp: t }) => e - t < 90);
            var [t, n] = [i[0], i.at(-1)];
            if (!t || !n || t === n) return j;
            var r = Math.max(16, n.timeStamp - t.timeStamp) / 1e3;
            return {
              x: (n.clientX - t.clientX) / r,
              y: (n.clientY - t.clientY) / r,
            };
          },
          o = (e) => {
            (_?.(), h?.release(e));
          },
          s = r({ doc: c.document, downEvent: e }),
          l = n(c.document, () => o(j), e.pointerType),
          u = new AbortController(),
          { signal: d } = u;
        _ = () => {
          ((_ = void 0), u.abort(), l.stop(), s.end());
        };
        var f = (t, n) =>
          c.addEventListener(
            t,
            (t) => {
              t.pointerId === e.pointerId && n(t);
            },
            { signal: d },
          );
        (f("pointermove", (n) => {
          var r = n.clientX - e.clientX,
            o = n.clientY - e.clientY;
          l.awaited() ||
            (!h && Math.hypot(r, o) < 4) ||
            ((h ??= x()),
            s.showCursor("grabbing"),
            i.push(n),
            h.carry({ x: t.x + r, y: t.y + o }, a(n.timeStamp)));
        }),
          f("pointerup", (e) => o(a(e.timeStamp))),
          f("pointercancel", () => o(j)),
          c.addEventListener(
            "keydown",
            ({ key: e }) => {
              e === "Escape" && o(j);
            },
            { signal: d },
          ));
      };
    return (
      p.addEventListener("pointerdown", (e) => {
        e.button === 0 && S(e);
      }),
      p.addEventListener("mousedown", (e) => e.preventDefault()),
      S(i),
      v
    );
  };
  var i = 1500,
    a = { parachute: 0.92, wingsuit: 0.75, jetpack: 0.75, hop: 0.6, ...0 };
  function o(e, t, n) {
    return Math.min(Math.max(e, t), n);
  }
  function s(e, t) {
    return 1 - Math.exp(-e * t);
  }
  function c(e, t, n) {
    var r = t.y - e.y,
      i = Math.abs(t.x - e.x);
    return r < 64
      ? r > -6 && i < 150
        ? "hop"
        : "jetpack"
      : Math.abs(n.x) > 650
        ? "wingsuit"
        : i > 3.5 * r
          ? "jetpack"
          : "parachute";
  }
  var l = class {
      constructor(e, t) {
        ((this.phase = "carried"),
          (this.velocity = { x: 0, y: 0 }),
          (this.time = 0),
          (this.phaseTime = 0),
          (this.lean = 0),
          (this.thrust = 0),
          (this.progress = 0),
          (this.puffs = []),
          (this.leanVelocity = 0),
          (this.startedAt = 0),
          (this.duration = 1),
          (this.from = { x: 0, y: 0 }),
          (this.goal = { x: 0, y: 0 }),
          (this.leave = { x: 0, y: 0 }),
          (this.arrive = { x: 0, y: 0 }),
          (this.lastPuffAt = 0),
          (this.at = e),
          (this.world = t));
      }
      get isHome() {
        return (
          this.phase === "landed" && this.phaseTime > a[this.gear ?? "hop"]
        );
      }
      carry(e, t) {
        (this.phase !== "carried" &&
          (this.enter("carried"), (this.gear = void 0)),
          (this.at = this.inWindow(e)),
          (this.velocity = t));
      }
      release(e) {
        var t = this.world.home(),
          n = -Math.sqrt(2 * i * Math.max(0, this.at.y - 72));
        ((this.velocity = {
          x: o(e.x, -1600, 1600),
          y: o(e.y, Math.max(n, -1100), 300),
        }),
          (this.gear = c(this.at, t, this.velocity)));
        var r = Math.hypot(t.x - this.at.x, t.y - this.at.y);
        switch (this.gear) {
          case "parachute":
            this.enter("falling");
            break;
          case "jetpack":
            this.enter("starting");
            break;
          case "hop":
            (this.startCurve(t, o(0.32 + r / 600, 0.34, 0.6)),
              this.enter("flying"));
            break;
          case "wingsuit":
            (this.startCurve(t, o(0.9 + r / 520, 1.3, 2.8)),
              this.aimGlide(),
              this.enter("flying"));
        }
      }
      step(e) {
        ((this.time += e), (this.phaseTime += e));
        var t = this.world.home();
        if (this.phase === "landed")
          this.at = {
            x: this.at.x + (t.x - this.at.x) * s(18, e),
            y: this.at.y + (t.y - this.at.y) * s(18, e),
          };
        else if (this.phase === "carried") {
          let t = Math.exp(-12 * e);
          this.velocity = { x: this.velocity.x * t, y: this.velocity.y * t };
        } else this.fly(t, e);
        (this.swing(t, e), this.drift(e));
      }
      enter(e) {
        ((this.phase = e), (this.phaseTime = 0));
      }
      inWindow({ x: e, y: t }) {
        var { width: n, height: r } = this.world.size(),
          i = this.world.home();
        return {
          x: o(e, Math.min(34, i.x), Math.max(n - 34, i.x)),
          y: o(t, Math.min(28, i.y - 36), Math.max(r - 4, i.y)),
        };
      }
      fly(e, t) {
        switch (this.gear) {
          case "parachute":
            this.flyParachute(e, t);
            break;
          case "jetpack":
            this.flyJetpack(e, t);
            break;
          default:
            this.followCurve(e, t);
        }
      }
      move(e) {
        this.at = this.inWindow({
          x: this.at.x + this.velocity.x * e,
          y: this.at.y + this.velocity.y * e,
        });
      }
      land(e) {
        ((this.velocity = { x: 0, y: 0 }),
          (this.lean = 0),
          (this.leanVelocity = 0),
          this.enter("landed"));
        for (let t of [-1, 1])
          for (let n of [1, 2])
            this.puff(
              { x: e.x + t * 9 * 1.4545454545454546, y: e.y - 2 },
              { x: t * 55 * n, y: -14 * n },
              0.3 + 0.08 * n,
            );
      }
      flyParachute(e, t) {
        if (this.phase !== "falling") {
          (this.phase === "starting" &&
            this.phaseTime > 0.34 &&
            this.enter("flying"),
            this.followCurve(e, t));
          return;
        }
        ((this.velocity.y += i * t),
          (this.velocity.x *= Math.exp(-2.5 * t)),
          this.move(t));
        var n = Math.max(1, e.y - this.at.y);
        if ((this.velocity.y > 0 && this.phaseTime > 0.2) || n < 70) {
          let t = Math.abs(e.x - this.at.x);
          (this.startCurve(e, o(Math.max(n / 120, t / 300), 1.2, 4)),
            (this.leave = {
              x: 0.5 * this.velocity.x * this.duration,
              y: o(this.velocity.y * this.duration, 0, 1.2 * n),
            }),
            (this.arrive = { x: 0, y: 0.8 * n }),
            this.enter("starting"));
        }
      }
      flyJetpack(e, t) {
        if (this.phase === "starting") {
          ((this.thrust = 0.2),
            (this.velocity.x *= Math.exp(-9 * t)),
            (this.velocity.y = this.velocity.y * Math.exp(-9 * t) + 900 * t),
            this.move(t),
            this.phaseTime > 0.25 && this.enter("flying"));
          return;
        }
        var n = this.phase === "settling",
          r = { x: e.x, y: n ? e.y + 3 : e.y - 36 },
          [i, a] = n ? [44, 11] : [20, 7.2],
          s = {
            x: i * (r.x - this.at.x) - a * this.velocity.x,
            y: i * (r.y - this.at.y) - a * this.velocity.y,
          },
          c = Math.hypot(s.x, s.y),
          l = Math.min(1, 2600 / Math.max(c, 1));
        ((this.velocity.x += s.x * l * t), (this.velocity.y += s.y * l * t));
        var u = Math.hypot(r.x - this.at.x, r.y - this.at.y),
          d = Math.hypot(this.velocity.x, this.velocity.y),
          f = Math.min(1, (40 + 30 * Math.sqrt(u)) / d);
        ((this.velocity.x *= f),
          (this.velocity.y *= f),
          (this.thrust = n
            ? 0.35
            : o(
                Math.max(
                  0.55 - (s.y * l) / 1400,
                  Math.hypot(this.velocity.x, this.velocity.y) / 800,
                ),
                0.4,
                1,
              )),
          this.move(t));
        var p =
          Math.abs(r.x - this.at.x) < 6 &&
          (n
            ? this.at.y >= e.y - 1
            : Math.abs(r.y - this.at.y) < 10 &&
              Math.hypot(this.velocity.x, this.velocity.y) < 140);
        n && p ? this.land(e) : p && this.enter("settling");
      }
      curveAt(e) {
        var [t, n, r, i] = [
            2 * e ** 3 - 3 * e ** 2 + 1,
            e ** 3 - 2 * e ** 2 + e,
            3 * e ** 2 - 2 * e ** 3,
            e ** 3 - e ** 2,
          ],
          a = (e) =>
            t * this.from[e] +
            n * this.leave[e] +
            r * this.goal[e] +
            i * this.arrive[e];
        return { x: a("x"), y: a("y") };
      }
      startCurve(e, t) {
        ((this.from = this.at),
          (this.goal = e),
          (this.startedAt = this.time),
          (this.duration = t));
      }
      aimGlide() {
        var { width: e } = this.world.size(),
          { goal: t, from: n, duration: r, velocity: i } = this;
        for (let a = 1; a > 0.05; a *= 0.82) {
          this.leave = { x: i.x * r * a, y: o(i.y * r, -1400, t.y - n.y) * a };
          let s = Math.sign(t.x - n.x - this.leave.x * 0.3) || 1;
          if (
            ((this.arrive = { x: s * 190 * r * a, y: 0.9 * (t.y - n.y) * a }),
            Array.from({ length: 25 }, (e, t) => this.curveAt(t / 25)).every(
              ({ x: r, y: i }) =>
                r > 34 &&
                r < Math.max(e - 34, t.x + 1) &&
                i > Math.min(72, n.y - 1) &&
                i <= t.y + 1,
            ))
          )
            return;
        }
      }
      followCurve(e, t) {
        ((this.goal = {
          x: this.goal.x + (e.x - this.goal.x) * s(8, t),
          y: this.goal.y + (e.y - this.goal.y) * s(8, t),
        }),
          (this.progress = o(
            (this.time - this.startedAt) / this.duration,
            0,
            1,
          )));
        var n = this.progress,
          r = this.at;
        ((this.at =
          this.gear === "hop"
            ? {
                x: this.from.x + (this.goal.x - this.from.x) * n,
                y:
                  this.from.y +
                  (this.goal.y - this.from.y) * n * n -
                  52 * n * (1 - n),
              }
            : this.inWindow(
                this.curveAt(
                  this.gear === "wingsuit" ? 1 - (1 - n) ** 1.25 : n,
                ),
              )),
          (this.velocity = {
            x: (this.at.x - r.x) / Math.max(t, 0.001),
            y: (this.at.y - r.y) / Math.max(t, 0.001),
          }),
          n === 1 && this.land(e));
      }
      swing(e, t) {
        if (this.phase === "landed") return;
        var n = o(-this.velocity.x * 0.009, -4, 4);
        if (this.gear === "parachute" && this.phase !== "falling") {
          let t = o((e.y - this.at.y) / 90, 0, 1);
          n =
            o(-this.velocity.x * 0.006, -3, 3) +
            Math.sin(this.time * 3.4) * 2.4 * t;
        }
        ((this.leanVelocity +=
          ((n - this.lean) * 130 - this.leanVelocity * 9) * t),
          (this.lean += this.leanVelocity * t));
      }
      puff({ x: e, y: t }, n, r) {
        this.puffs.push({ x: e, y: t, vx: n.x, vy: n.y, life: r, age: 0 });
      }
      drift(e) {
        if (
          this.gear === "jetpack" &&
          this.phase !== "carried" &&
          this.phase !== "landed" &&
          this.time - this.lastPuffAt > 1 / 36
        ) {
          this.lastPuffAt = this.time;
          for (let e of [-1, 1])
            this.puff(
              { x: this.at.x + e * 11 * 1.4545454545454546, y: this.at.y + 8 },
              { x: e * 8, y: 70 },
              0.28,
            );
        }
        for (let t of this.puffs)
          ((t.age += e),
            (t.vx *= Math.exp(-6 * e)),
            (t.vy *= Math.exp(-6 * e)),
            (t.x += t.vx * e),
            (t.y += t.vy * e));
        this.puffs = this.puffs.filter(({ age: e, life: t }) => e < t);
      }
    },
    u = "#d87656",
    d = "#000000",
    f = "#8b8b8b",
    p = "#5f5e5a",
    m = "#c6613f",
    h = "#ebdbbc",
    g = "#dcdad2",
    _ = "#e8743b";
  function v(e, t, n) {
    return Math.min(Math.max(e, t), n);
  }
  function y(e, t) {
    var n,
      r = "",
      i = () => {
        n &&= ((e.fillStyle = r), e.fill(n), void 0);
      },
      a = (e, t, a, o, s) => {
        (e !== r && (i(), (r = e)), (n ??= new Path2D()), n.rect(t, a, o, s));
      };
    for (let { x: e, y: n, age: r, life: o } of t.puffs) {
      let s = 3 - Math.floor((r / o) * 3);
      (a(
        f,
        Math.round((e - t.at.x) / 1.4545454545454546 - s / 2),
        Math.round((n - t.at.y) / 1.4545454545454546 - s / 2),
        s,
        s,
      ),
        i());
    }
    ((e.globalAlpha = 1),
      t.phase === "landed"
        ? w(a, t)
        : t.phase === "flying" && t.gear === "wingsuit"
          ? O(a, t)
          : C(a, t),
      i());
  }
  function b(e) {
    return Math.floor(e * 12);
  }
  function x(e, t, n, r) {
    for (let i of [n - 6, n + 4])
      switch (t) {
        case "open":
          e(d, i, r, 2, 2);
          break;
        case "wide":
          e(d, i, r - 1, 2, 3);
          break;
        case "shut":
          e(d, i, r + 1, 2, 1);
          break;
        case "happy":
          (e(d, i - 1, r + 1, 1, 1),
            e(d, i, r, 2, 1),
            e(d, i + 2, r + 1, 1, 1));
      }
  }
  function S(e, t, n) {
    var r = t < -16 ? 6 : 4;
    (e(u, -8, -16, 16, 12),
      e(u, -12, t, 4, r),
      e(u, 8, t, 4, r),
      [-8, -4, 2, 6].forEach((t, r) => e(u, t, -4, 2, n[r])));
  }
  function C(e, t) {
    let { gear: n, phase: r, velocity: i } = t,
      a = b(t.time),
      o = Math.round(t.lean),
      s = (t, n, r, i, a) => {
        for (let s = 0; s < a; s++) {
          let a = v(Math.floor((r + s - -16) / 4) / 3, 0, 1);
          e(t, n + Math.round(o * a), r + s, i, 1);
        }
      },
      c = v(Math.round(i.x / 350), -1, 1),
      l = Math.round(o / 8);
    if (r === "carried") {
      let t = Math.abs(i.x) + Math.abs(i.y) > 120,
        n = t || a % 14 < 2,
        r = a % 2;
      (S(
        s,
        t ? [-12, -19][r] : -12,
        n
          ? [
              [5, 3, 5, 3],
              [3, 5, 3, 5],
            ][r]
          : [4, 5, 5, 4],
      ),
        x(e, t ? "wide" : "open", l + c, -14));
    } else if (n === "jetpack")
      (D(s, t.thrust, a % 2),
        S(s, -12, r === "starting" ? [1, 1, 1, 1] : [3, 3, 3, 3]),
        x(e, r === "starting" ? "wide" : "open", l + c, -14));
    else if (n === "parachute" && r !== "falling") {
      let n = [0.25, 0.55, 1.08][b(t.phaseTime)] ?? 1;
      (E(e, -o, r === "starting" ? n : 1),
        S(s, -20, a % 8 < 4 ? [4, 3, 4, 3] : [3, 4, 3, 4]),
        x(e, r === "starting" ? "wide" : "happy", l, -14));
    } else (S(s, [-18, -20][a % 2], [3, 4, 4, 3]), x(e, "wide", l + c, -14));
  }
  function w(e, t) {
    var { gear: n } = t,
      r = b(t.phaseTime),
      i = () =>
        T(
          e,
          -7 * Math.max(0, r - 3),
          [-34, -25, -22, -21, -17, -10, -3][r],
          [18, 17, 14, 14, 15, 16, 17][r],
          [9, 9, 8, 7, 6, 4, 3][r],
        ),
      a = n === "parachute" && r < 7,
      o = a && r < 4;
    if (
      (a && !o && i(),
      n === "jetpack" &&
        r < 3 &&
        D(
          (t, n, i, a, o) =>
            e(t, n - Math.sign(n) * 3 * r, i + [4, 3, 0][r], a, o),
          0,
          0,
        ),
      r < 2)
    ) {
      let t = 3 - r;
      (n === "wingsuit" &&
        A((n, r, i, a, o) => e(n, r, i + t, a, o), [9, 4][r], 0, 0),
        e(u, -9, t - 15, 18, 13 - t),
        e(u, -13, t - 11, 4, 4),
        e(u, 9, t - 11, 4, 4),
        [-9, -4, 2, 7].forEach((t) => e(u, t, -2, 2, 2)),
        x(e, "shut", 0, t - 13));
    } else {
      let t = r - (n === "parachute" ? 4 : 2),
        i = t >= 0 && t < 5,
        a = [2, 3, 2][t] ?? 0,
        s = (t, n, r, i, o) => e(t, n, r - a, i, o);
      (S(s, i ? -20 : -12, [4, 4, 4, 4]),
        o ? x(s, "wide", 0, -12) : x(s, i ? "happy" : "open", 0, -14),
        n === "wingsuit" && i && k(s, -18));
    }
    o && i();
  }
  function T(e, t, n, r, i) {
    for (let a of [!1, !0])
      for (let o = 0; o < i; o++) {
        let s = (i - 1 - o) / i,
          c = Math.round(r * Math.sqrt(1 - s ** 2)),
          l = (2 * c) / 5;
        for (let r of a ? [1, 3] : [0]) {
          let i = Math.round(r * l),
            s = a ? Math.round((r + 1) * l) : 2 * c;
          e(a ? h : m, t - c + i, n + o, s - i, 1);
        }
      }
  }
  function E(e, t, n) {
    var r = Math.max(3, Math.round(18 * n)),
      i = [
        [1 - r, -11],
        [-Math.round(r * 0.35), -9],
        [Math.round(r * 0.35), 8],
        [r - 2, 10],
      ];
    for (let [n, r] of i)
      for (let i = 0; i <= 11; i++) {
        let a = t + n + ((r - t - n) * i) / 11;
        e(f, Math.round(a), -31 + i, 1, 1);
      }
    let a = Math.round(12 * Math.min(1, 0.45 + n * 0.6));
    T(e, t, -31 - a, r, a);
  }
  function D(e, t, n) {
    for (let r of [-13, 9]) {
      if (
        (e(m, r, -18, 4, 1),
        e(f, r, -17, 4, 11),
        e(p, r < 0 ? r : r + 3, -17, 1, 11),
        e(p, r + 1, -6, 2, 1),
        !t)
      )
        continue;
      let i = Math.round(t * 8) + n;
      (e("#f2b84b", r + 1, -5, 2, i),
        e(_, r + 3 * (1 - n), -5, 1, Math.ceil(i / 2)),
        e(_, r + 1 + n, i - 5, 1, 2));
    }
  }
  function O(e, t) {
    var n = t.progress > 0.84,
      r = b(t.time) % 2,
      i = n ? 0 : v(t.velocity.x / 90, -6, 6),
      a = (t, r, a, o, s) => {
        for (let c = r; c < r + o; c++) {
          let r = Math.max(0, Math.abs(c + 0.5) - 8) / 15,
            o = Math.round(i * r) * Math.sign(c + 0.5);
          e(t, c, a + o - (n ? 2 : 0), 1, s);
        }
      };
    A(a, Math.min(15, 5 + 5 * b(t.phaseTime)), n ? 7 : 4, r);
    for (let e = 0; e < 5; e++) {
      let t = Math.max(0, e - 1);
      (a(m, -7 - Math.floor(e / 2), e - 4, 7 - t + Math.floor(e / 2), 1),
        a(m, t, e - 4, 7 - t + Math.floor(e / 2), 1));
    }
    (a(u, -8, -16, 16, 12),
      a("#be684d", -8, -5, 16, 1),
      a(u, -10, -1, 3, 3),
      a(u, 7, -1, 3, 3),
      a(p, -8, -14, 16, 1));
    var o = v(Math.round(t.velocity.x / 300), -1, 1);
    for (let e of [-7, 1])
      (a(p, e, -15, 6, 4), a(g, e + 1, -14, 4, 2), a(d, e + 2 + o, -14, 2, 2));
  }
  function k(e, t) {
    e(p, -8, t + 1, 16, 1);
    for (let n of [-7, 1]) (e(p, n, t, 6, 3), e(g, n + 1, t + 1, 4, 1));
  }
  function A(e, t, n, r) {
    for (let i of [m, h, u])
      for (let a = 8; a < 8 + t; a++) {
        if (i === h && (a + 3) % 7 > 2) continue;
        let t = (a - 8) / 15,
          o = Math.round(-15 - n * t),
          s = +(a % 5 === r),
          c = Math.round(-4 - 9 * Math.sqrt(t)) - s;
        for (let t of [a, -a - 1])
          e(i, t, o, 1, i === u ? 2 : Math.max(2, c - o));
      }
  }
  var j = { x: 0, y: 0 },
    M = { width: 300, height: 250, feetX: 150, feetY: 165, ...0 };
})();

export { N as dragClawd };
