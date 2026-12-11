// A 3D mannequin drawn on a canvas, no libraries.
// Axes: x = sideways, y = up, z = the way the person faces. Units are metres.
(function (root) {
  'use strict';

  const LEN = { shin: 0.43, thigh: 0.43, torso: 0.52, upperArm: 0.30, forearm: 0.29 };
  const ARM = 0.575; // comfortable straight-arm reach
  const SIDES = [[-1, 'L'], [1, 'R']];

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const size = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => mul(a, 1 / (size(a) || 1));
  const mix = (a, b, t) => add(a, mul(sub(b, a), t));
  const lerp = (a, b, t) => a + (b - a) * t;
  const turn = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], v[2] * Math.cos(a) - v[0] * Math.sin(a)];
  const along = (from, dir, length) => add(from, mul(unit(dir), length));

  // Where the elbow or knee goes, given both ends. `pole` is the direction the joint bends.
  // Returns [joint, end]; the end is pulled in if it is out of reach.
  function bend(start, end, a, b, pole) {
    const line = sub(end, start);
    const d = Math.max(Math.abs(a - b) + 1e-3, Math.min(size(line), a + b - 1e-4));
    const dir = unit(line);
    const x = (a * a - b * b + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, a * a - x * x));
    const side = unit(sub(pole, mul(dir, dot(pole, dir))));
    return [add(add(start, mul(dir, x)), mul(side, out)), add(start, mul(dir, d))];
  }

  // Build a whole body.
  //   hip, spine (direction hips to chest), twist (shoulder turn)
  //   leg(s) -> { ankle, toe, pole } or { knee, ankle, toe }
  //   arm(s, shoulder) -> { hand, pole } or { elbow, hand }
  // s is -1 for the left side, 1 for the right.
  function body({ hip, spine = [0, 1, 0], twist = 0, leg, arm, headLift = 0 }) {
    const up = unit(spine);
    const j = { hip, chest: add(hip, mul(up, LEN.torso)) };
    j.head = along(j.chest, add(up, [0, headLift, 0]), 0.23);
    for (const [s, k] of SIDES) {
      j['hip' + k] = add(hip, [s * 0.1, 0, 0]);
      const L = leg(s);
      if (L.knee) {
        j['knee' + k] = L.knee;
        j['ankle' + k] = L.ankle;
      } else {
        [j['knee' + k], j['ankle' + k]] = bend(j['hip' + k], L.ankle, LEN.thigh, LEN.shin, L.pole || [s * 0.15, 0, 1]);
      }
      j['toe' + k] = L.toe || add(j['ankle' + k], [s * 0.03, -0.045, 0.17]);
      const shoulder = add(j.chest, turn([s * 0.2, -0.02, 0], twist));
      j['shoulder' + k] = shoulder;
      const A = arm(s, shoulder);
      if (A.elbow) {
        j['elbow' + k] = A.elbow;
        j['hand' + k] = A.hand;
      } else {
        [j['elbow' + k], j['hand' + k]] = bend(shoulder, A.hand, LEN.upperArm, LEN.forearm, A.pole || [s, -0.3, -0.5]);
      }
    }
    return j;
  }

  const standLeg = (width = 0.14, splay = 0.03) => (s) => ({
    ankle: [s * width, 0.08, 0], toe: [s * (width + splay), 0.035, 0.17], pole: [s * (0.15 + splay * 5), 0, 1],
  });
  const leanSpine = (a) => [0, Math.cos(a), Math.sin(a)];
  // An arm pointing in a direction from the shoulder.
  const point = (shoulder, dir, reach = ARM) => along(shoulder, dir, reach);
  const hanging = (s, shoulder) => ({ hand: point(shoulder, [s * 0.12, -1, 0.04]) });
  const wave = (p) => Math.sin(p * Math.PI * 2);

  // ---------- standing moves ----------
  function squat(p, hipY = 0.52, hipZ = -0.27, leanTo = 0.68) {
    return body({
      hip: [0, lerp(0.93, hipY, p), lerp(0, hipZ, p)],
      spine: leanSpine(lerp(0.04, leanTo, p)),
      leg: standLeg(0.17, 0.04),
      arm: (s, sh) => {
        const swing = lerp(0.06, 1.5, p);
        return { hand: point(sh, [s * 0.05, -Math.cos(swing), Math.sin(swing)]), pole: [s, -0.4, -0.6] };
      },
    });
  }

  // Whole body rising by `lift`, with the toes rising by `toeLift`.
  function rise(lift, toeLift, knees = 0) {
    return body({
      hip: [0, 0.93 + lift - knees, 0],
      leg: (s) => ({
        ankle: [s * 0.13, 0.08 + lift, 0.02],
        toe: [s * 0.15, 0.035 + toeLift, 0.17],
      }),
      arm: hanging,
    });
  }

  function bodyWaves(p) {
    const sweep = (1 - Math.cos(p * Math.PI * 2)) / 2; // 0 = arms up, 1 = folded forward
    const angle = lerp(-0.1, 3.7, sweep); // arms: overhead -> front -> down -> back
    const windUp = Math.max(0, 1 - sweep / 0.25); // elbows bend, hands behind the head
    return body({
      hip: [0, lerp(0.93, 0.8, sweep), lerp(0, -0.14, sweep)],
      spine: leanSpine(lerp(-0.1, 0.85, sweep)),
      headLift: 0.5 * sweep,
      leg: standLeg(0.18),
      arm: (s, sh) => ({
        hand: mix(point(sh, [s * 0.2, Math.cos(angle), Math.sin(angle)]), add(sh, [-s * 0.08, 0.2, -0.12]), windUp),
        pole: mix([s, 0, -0.4], [s, 0.4, 0.5], windUp),
      }),
    });
  }

  // elbows out, forearms level at chest height
  function trunkTwists(p) {
    const twist = wave(p) * 0.95;
    return body({
      hip: [0, 0.91, 0], twist, leg: standLeg(0.22),
      arm: (s, sh) => ({ hand: add(sh, turn([-s * 0.12, -0.04 - s * 0.03, 0.26], twist)), pole: turn([s, -0.05, -0.1], twist) }),
    });
  }

  function armWaves(p) {
    return body({
      hip: [0, 0.92, 0], leg: standLeg(0.18),
      arm: (s, sh) => {
        const a = lerp(0.15, 2.95, (1 + s * wave(p)) / 2); // 0 = down, pi = overhead, via the front
        return { hand: point(sh, [s * 0.1, -Math.cos(a), Math.sin(a)], 0.56), pole: [s, 0, -0.3] };
      },
    });
  }

  // one hand wraps to the mid section as the other wraps to the small of the back
  function deadArms(p) {
    const w = wave(p);
    const twist = w * 0.75;
    const amount = Math.abs(w);
    const hip = [0, 0.91, 0];
    return body({
      hip, twist, leg: standLeg(0.22),
      arm: (s, sh) => {
        const rest = point(sh, turn([s * 0.32, -1, 0], twist), 0.55);
        const inFront = s * w < 0;
        const target = add(hip, turn(inFront ? [-s * 0.03, 0.22, 0.18] : [s * 0.02, 0.17, -0.17], twist));
        const around = turn([s * 0.12, 0, inFront ? 0.1 : -0.1], twist);
        return {
          hand: add(mix(rest, target, amount), mul(around, Math.sin(amount * Math.PI))),
          pole: turn([s, 0, inFront ? -0.2 : -0.6], twist),
        };
      },
    });
  }

  // arms wide apart: one reaches out and up while the other crosses the chest
  function golfSwings(p) {
    const w = wave(p); // -1 one side, 1 the other
    const twist = w * 0.8;
    const amount = Math.abs(w);
    return body({
      hip: [w * 0.06, 0.89, 0], spine: leanSpine(0.15 * (1 - amount)), twist,
      leg: standLeg(0.24),
      arm: (s, sh) => {
        const wide = point(sh, turn([s * 0.85, -0.5, 0.2], twist));
        const leading = s * w > 0;
        const end = leading
          ? point(sh, turn([s * 0.8, 0.55, -0.1], twist))
          : add(sh, turn([-s * 0.22, 0, 0.3], twist));
        return {
          hand: mix(wide, end, amount),
          pole: turn(leading ? [0, -1, -0.3] : [s * 0.5, -1, 0], twist),
        };
      },
    });
  }

  function marches(p) {
    const w = wave(p);
    const clap = Math.abs(w);
    const hip = [0, 0.93, 0];
    const raised = w > 0 ? 1 : -1;
    const thigh = (up) => mix([0, -1, 0], [0, 0.1, 1], up);
    const knee = along([raised * 0.1, hip[1], hip[2]], thigh(clap), LEN.thigh);
    return body({
      hip, spine: leanSpine(0.42 * clap),
      leg: (s) => {
        const up = Math.max(0, s * w);
        const k = along([s * 0.1, hip[1], hip[2]], thigh(up), LEN.thigh);
        const a = along(k, [0, -1, 0.02], LEN.shin);
        return { knee: k, ankle: a, toe: add(a, [s * 0.02, -0.045 - 0.05 * up, 0.17]) };
      },
      arm: (s, sh) => {
        const open = point(sh, [s, -0.35, 0.05], 0.56);
        const onKnee = add(knee, [s * 0.075, 0.03, 0]);
        return { hand: mix(open, onKnee, clap * clap * (3 - 2 * clap)), pole: [s, -0.3, -0.3] };
      },
    });
  }

  // arms circle from overhead, out wide, to crossed low in front of the pelvis
  function balletSquat(p) {
    return body({
      hip: [0, lerp(0.88, 0.62, p), -0.03],
      leg: standLeg(0.32, 0.12),
      arm: (s, sh) => {
        const high = [-s * 0.4, 1, 0.08];
        const wide = [s, 0, 0.1];
        const low = [-s * 0.56, -0.76, s > 0 ? 0.44 : 0.34];
        const dir = p < 0.5 ? mix(high, wide, p * 2) : mix(wide, low, p * 2 - 1);
        return { hand: point(sh, dir, 0.57), pole: [s, -0.2, -0.4] };
      },
    });
  }

  function horseStance(p) {
    return body({
      hip: [0, 0.6 - 0.015 * Math.sin(p * Math.PI * 2), -0.04],
      leg: standLeg(0.42, 0.12),
      arm: (s, sh) => ({ hand: [s * 0.025, sh[1] - 0.13, sh[2] + 0.27], pole: [s, -0.5, 0] }),
    });
  }

  function lunge(p) {
    return body({
      hip: [0, lerp(0.93, 0.53, p), lerp(0, -0.25, p)],
      spine: leanSpine(lerp(0.02, 0.15, p)),
      leg: (s) => (s < 0
        ? { ankle: [-0.12, 0.08, 0], toe: [-0.13, 0.035, 0.17] }
        : {
          ankle: [0.12, 0.08 + 0.06 * p + 0.06 * Math.sin(p * Math.PI), -0.66 * p],
          toe: [0.12, 0.035 + 0.03 * Math.sin(p * Math.PI), -0.66 * p + 0.15],
          pole: [0, -p, 1],
        }),
      arm: hanging,
    });
  }

  function getUp(p) {
    const q = 1 - p; // p 0 = on one knee, 1 = standing
    return body({
      hip: [0, lerp(0.93, 0.5, q), lerp(0.05, -0.05, q)],
      spine: leanSpine(0.3 * Math.sin(p * Math.PI)),
      leg: (s) => (s < 0
        ? { ankle: [-0.13, 0.08, lerp(0.08, 0.36, q)] }
        : {
          ankle: [0.12, lerp(0.08, 0.1, q) + 0.05 * Math.sin(p * Math.PI), lerp(0.05, -0.48, q)],
          toe: [0.12, 0.035, lerp(0.22, -0.4, q)],
          pole: [0, -0.2 * q, 1],
        }),
      arm: hanging,
    });
  }

  function deadlift(p) {
    return body({
      hip: [0, lerp(0.92, 0.8, p), lerp(0, -0.23, p)],
      spine: leanSpine(lerp(0.04, 1.15, p)),
      headLift: 0.35 * p,
      leg: standLeg(0.14),
      arm: (s, sh) => ({ hand: add(sh, [s * 0.04, -0.57, 0.03]) }),
    });
  }

  function deepSquat(p) {
    return body({
      hip: [0, 0.34 + 0.01 * Math.sin(p * Math.PI * 2), -0.22],
      spine: leanSpine(0.5),
      leg: standLeg(0.24, 0.1),
      arm: (s, sh) => ({ hand: [s * 0.03, sh[1] - 0.14, sh[2] + 0.3], pole: [s, -0.6, 0] }),
    });
  }

  // ---------- bench moves ----------
  const sitToStand = (p) => squat(p, 0.56, -0.38, 0.55);

  function row(p) {
    return body({
      hip: [0, 0.76, -0.22], spine: [0, 0.34, 0.94], headLift: 0.2,
      leg: (s) => ({ ankle: [s * 0.17, 0.08, s < 0 ? -0.02 : -0.32] }),
      arm: (s) => (s < 0
        ? { hand: [-0.2, 0.51, 0.45], pole: [-1, 0, -0.3] }
        : { hand: mix([0.25, 0.4, 0.32], [0.27, 0.78, 0.04], p), pole: [0.3, 0.7, -1] }),
    });
  }

  function press(p) {
    return body({
      hip: [0, 0.58, 0],
      leg: (s) => ({ ankle: [s * 0.2, 0.08, 0.42], pole: [s * 0.2, 1, 1] }),
      arm: (s, sh) => ({ hand: add(sh, mix([s * 0.17, 0.14, 0.08], [s * -0.02, 0.57, 0.03], p)), pole: [s, -0.6, 0] }),
    });
  }

  // ---------- floor moves ----------
  function pushUp(p) {
    const length = LEN.shin + LEN.thigh + LEN.torso;
    const ankle = [0, 0.13, -0.72];
    const tilt = Math.asin((lerp(0.6, 0.22, p) - ankle[1]) / length);
    const line = [0, Math.sin(tilt), Math.cos(tilt)]; // heels to shoulders stays straight
    const knee = along(ankle, line, LEN.shin);
    return body({
      hip: along(knee, line, LEN.thigh), spine: line, headLift: 0.15,
      leg: (s) => ({
        knee: add(knee, [s * 0.09, 0, 0]),
        ankle: add(ankle, [s * 0.09, 0, 0]),
        toe: [s * 0.09, 0.03, -0.76],
      }),
      arm: (s) => ({ hand: [s * 0.27, 0.035, 0.6], pole: [s * 0.7, 0.2, -1] }),
    });
  }

  const kneePushUp = ({ width, back = 0, flare }) => (p) => {
    const knee = [0, 0.07, -0.35];
    const length = LEN.thigh + LEN.torso;
    const tilt = Math.asin((lerp(0.57, 0.22, p) - knee[1]) / length);
    const line = [0, Math.sin(tilt), Math.cos(tilt)];
    const shin = unit([0, 0.55, -1]);
    return body({
      hip: along(knee, line, LEN.thigh), spine: line, headLift: 0.15,
      leg: (s) => {
        const k = add(knee, [s * 0.1, 0, 0]);
        const a = along(k, shin, LEN.shin);
        return { knee: k, ankle: a, toe: add(a, [0, 0.07, -0.12]) };
      },
      arm: (s) => ({ hand: [s * width, 0.035, 0.49 - back], pole: [s * flare, 0.2, -1] }),
    });
  };

  function pikePushUp(p) {
    const ankle = [0, 0.12, -0.5];
    const legs = LEN.thigh + LEN.shin;
    const hipY = lerp(0.85, 0.72, p);
    const hip = [0, hipY, ankle[2] + Math.sqrt(legs * legs - (hipY - ankle[1]) ** 2)];
    const drop = (lerp(0.54, 0.31, p) - hipY) / LEN.torso;
    const knee = mix(ankle, hip, LEN.shin / legs);
    return body({
      hip, spine: [0, drop, Math.sqrt(1 - drop * drop)],
      leg: (s) => ({
        knee: add(knee, [s * 0.1, 0, 0]),
        ankle: add(ankle, [s * 0.1, 0, 0]),
        toe: [s * 0.1, 0.03, ankle[2] + 0.12],
      }),
      arm: (s) => ({ hand: [s * 0.25, 0.035, 0.66], pole: [s, 0.4, -0.5] }),
    });
  }

  function plank(p) {
    const length = LEN.shin + LEN.thigh + LEN.torso;
    const ankle = [0, 0.13, -0.72];
    const tilt = Math.asin((0.37 + 0.006 * Math.sin(p * Math.PI * 2) - ankle[1]) / length);
    const line = [0, Math.sin(tilt), Math.cos(tilt)];
    const knee = along(ankle, line, LEN.shin);
    return body({
      hip: along(knee, line, LEN.thigh), spine: line, headLift: 0.1,
      leg: (s) => ({ knee: add(knee, [s * 0.09, 0, 0]), ankle: add(ankle, [s * 0.09, 0, 0]), toe: [s * 0.09, 0.03, -0.76] }),
      arm: (s, sh) => {
        const elbow = along(sh, [0, -1, 0.05], LEN.upperArm);
        return { elbow, hand: along(elbow, [-s * 0.15, -0.02, 1], LEN.forearm) };
      },
    });
  }

  function gluteBridge(p) {
    const y = lerp(0.13, 0.37, p);
    const chest = [0, 0.13, -0.52];
    const hip = [0, y, chest[2] + Math.sqrt(LEN.torso ** 2 - (y - chest[1]) ** 2)];
    return body({
      hip, spine: sub(chest, hip), headLift: p * 0.35,
      leg: (s) => ({ ankle: [s * 0.15, 0.08, 0.44], toe: [s * 0.16, 0.035, 0.61], pole: [0, 1, 0.2] }),
      arm: (s) => ({ hand: [s * 0.3, 0.05, 0.03], pole: [s, 0, 0] }),
    });
  }

  function deadBug(p) {
    const w = wave(p);
    return body({
      hip: [0, 0.13, 0], spine: [0, 0, -1],
      leg: (s) => {
        const out = Math.max(0, s * w);
        const k = along([s * 0.1, 0.13, 0], mix([0, 1, 0], [0, 0.3, 1], out), LEN.thigh);
        const a = along(k, mix([0, 0, 1], [0, 0.1, 1], out), LEN.shin);
        return { knee: k, ankle: a, toe: add(a, [0, 0.12, 0.1]) };
      },
      arm: (s, sh) => {
        const out = Math.max(0, -s * w); // opposite arm to leg
        return { hand: point(sh, mix([0, 1, 0], [0, 0.04, -1], out)), pole: [s, 0, 0] };
      },
    });
  }

  function birdDog(p) {
    const w = wave(p);
    const hip = [0, 0.5, -0.26];
    return body({
      hip, spine: [0, 0.18, 0.98], headLift: 0.1,
      leg: (s) => {
        const out = Math.max(0, s * w);
        const k = along([s * 0.1, hip[1], hip[2]], mix([0, -1, 0], [0, 0.04, -1], out), LEN.thigh);
        const a = along(k, [0, 0, -1], LEN.shin);
        return { knee: k, ankle: a, toe: add(a, [0, -0.02, -0.14]) };
      },
      arm: (s, sh) => {
        const out = Math.max(0, -s * w);
        return out > 0.02
          ? { hand: point(sh, mix([0, -1, 0], [0, 0.08, 1], out), lerp(sh[1] - 0.04, ARM, out)), pole: [s, 0, -0.4] }
          : { hand: [s * 0.2, 0.04, sh[2]], pole: [s * 0.4, 0, -1] };
      },
    });
  }

  // ---------- bar moves ----------
  const BAR = 1.92;
  // shoulderY: how high the body is pulled. The bar is high, so the feet never reach the floor;
  // one knee rests in the band.
  function onBar(shoulderY) {
    const hip = [0, shoulderY - 0.5, 0];
    return body({
      hip,
      leg: (s) => ({ ankle: [s * 0.11, hip[1] - 0.62, -0.36], pole: [0, -0.3, 1] }),
      arm: (s) => ({ hand: [s * 0.3, BAR, 0], pole: [s, -0.5, 0.35] }),
    });
  }
  const bandHang = (p) => onBar(1.34 + 0.008 * Math.sin(p * Math.PI * 2));
  const shoulderPulls = (p) => onBar(lerp(1.34, 1.42, p));
  const slowLowering = (p) => onBar(lerp(1.82, 1.38, p));
  const bandPullUp = (p) => onBar(lerp(1.38, 1.82, p));

  // ---------- jumps ----------
  function squatHop(p) {
    // p 0 = standing, rising to 1: dip, hop, land
    if (p < 0.5) return squat(Math.sin(p * 2 * Math.PI) * 0.55);
    const air = Math.sin((p - 0.5) * 2 * Math.PI);
    return rise(Math.max(0, air) * 0.2, Math.max(0, air) * 0.18);
  }

  // ---------- equipment ----------
  const GEAR = [128, 140, 152];
  const WEIGHT = [70, 78, 88];
  const bench = (x, z, wide = true) => {
    const a = wide ? [x - 0.32, 0.42, z] : [x, 0.42, z - 0.22];
    const b = wide ? [x + 0.32, 0.42, z] : [x, 0.42, z + 0.22];
    return () => [[a, b, 0.055, 0.055, GEAR], [a, [a[0], 0.02, a[2]], 0.025, 0.025, GEAR], [b, [b[0], 0.02, b[2]], 0.025, 0.025, GEAR]];
  };
  const dumbbell = (hand, along_ = [0.09, 0, 0]) => [
    [sub(hand, along_), add(hand, along_), 0.025, 0.025, GEAR],
    [sub(hand, along_), sub(hand, along_), 0.058, 0.058, WEIGHT],
    [add(hand, along_), add(hand, along_), 0.058, 0.058, WEIGHT],
  ];
  const twoDumbbells = (j) => dumbbell(j.handL).concat(dumbbell(j.handR));
  // A bar fixed to an overhead beam, with the assistance band looped round one knee.
  const WOOD = [150, 118, 84];
  const band = (j) => [
    [[-0.7, BAR + 0.2, 0], [0.7, BAR + 0.2, 0], 0.05, 0.05, WOOD],
    [[-0.5, BAR, 0], [0.5, BAR, 0], 0.022, 0.022, GEAR],
    [[-0.5, BAR, 0], [-0.5, BAR + 0.2, 0], 0.018, 0.018, GEAR],
    [[0.5, BAR, 0], [0.5, BAR + 0.2, 0], 0.018, 0.018, GEAR],
    [[0, BAR, 0], j.kneeR, 0.012, 0.012, [235, 120, 90]],
  ];

  // ---------- catalogue ----------
  // kind: 'rep' goes there and back with pauses, 'cycle' loops smoothly.
  const rep = (pose, cues, extra) => Object.assign({ pose, kind: 'rep', period: 3.2, cues }, extra);
  const cycle = (pose, period, cues, extra) => Object.assign({ pose, kind: 'cycle', period, cues: [cues] }, extra);

  const MOVES = {
    'Heel lifts': rep((p) => rise(p * 0.08, 0), ['Rise onto your toes', 'Lower gently'], { period: 2.2 }),
    'Body waves': cycle(bodyWaves, 4, 'Reach up, then sweep through'),
    'Trunk twists': cycle(trunkTwists, 2.8, 'Turn side to side'),
    'Arm waves': cycle(armWaves, 2.8, 'One up, one down'),
    'Dead arms': cycle(deadArms, 2.2, 'Let your arms be heavy'),
    'Golf swings': cycle(golfSwings, 3.2, 'Swing shoulder to shoulder'),
    'Marches': cycle(marches, 2.2, 'Clap your knee'),
    'Ballet squats': rep(balletSquat, ['Dip and cross low', 'Rise, arms overhead']),
    'Horse stance': cycle(horseStance, 4, 'Hold and breathe'),
    'Close knee push-up': rep(kneePushUp({ width: 0.09, flare: 0.8 }), ['Lower your chest', 'Push away']),
    'Knee chaturanga': rep(kneePushUp({ width: 0.22, back: 0.14, flare: 0.1 }), ['Elbows by your ribs', 'Push away']),
    'Knee push-up': rep(kneePushUp({ width: 0.27, flare: 0.7 }), ['Lower your chest', 'Push away']),
    'Wide knee push-up': rep(kneePushUp({ width: 0.44, flare: 1.4 }), ['Lower your chest', 'Push away']),
    'Pike push-up': rep(pikePushUp, ['Head toward your hands', 'Push away']),
    'Push-up': rep(pushUp, ['Lower your chest', 'Push away']),
    'Plank': cycle(plank, 4, 'Hold and breathe'),
    'Bench sit-to-stand': rep(sitToStand, ['Sit back slowly', 'Stand tall'], { gear: bench(0, -0.47) }),
    'Bodyweight squat': rep(squat, ['Sit back and down', 'Stand tall']),
    'One-arm dumbbell row': rep(row, ['Pull to your hip', 'Lower slowly'], {
      gear: (j) => bench(-0.22, 0.5, false)().concat(dumbbell(j.handR, [0, 0, 0.09])),
    }),
    'Glute bridge': rep(gluteBridge, ['Lift your hips', 'Lower slowly']),
    'Dead bug': cycle(deadBug, 6, 'Reach long, then switch'),
    'Bird dog': cycle(birdDog, 6, 'Reach long, then switch'),
    'Reverse lunge': rep(lunge, ['Step back and lower', 'Return']),
    'Seated dumbbell press': rep(press, ['Press up', 'Lower slowly'], {
      gear: (j) => bench(0, -0.04, false)().concat(twoDumbbells(j)),
    }),
    'Dumbbell deadlift': rep(deadlift, ['Tip from the hips', 'Stand tall'], { gear: twoDumbbells }),
    'Deep squat hold': cycle(deepSquat, 4, 'Sink and breathe'),
    'Band hang': cycle(bandHang, 4, 'Let the band help', { gear: band }),
    'Shoulder pulls': rep(shoulderPulls, ['Shoulders down', 'Relax'], { gear: band }),
    'Slow lowering': rep(slowLowering, ['Lower as slowly as you can', 'Step back up'], { gear: band, period: 5 }),
    'Band-assisted pull-up': rep(bandPullUp, ['Pull up', 'Lower slowly'], { gear: band }),
    'Gentle bounces': cycle((p) => rise(Math.abs(Math.sin(p * Math.PI * 2)) * 0.05, Math.abs(Math.sin(p * Math.PI * 2)) * 0.015), 1.2, 'Light and easy'),
    'Small hops': cycle((p) => {
      const h = Math.sin(p * Math.PI * 2);
      return h > 0 ? rise(h * 0.13, h * 0.12) : rise(0, 0, -h * 0.07);
    }, 1.1, 'Land softly'),
    'Squat hop': cycle(squatHop, 3, 'Dip, hop, land softly'),
    'Floor get-up': rep(getUp, ['Stand up', 'Back down slowly'], { period: 5 }),
  };

  // One side at a time. The right-side version is drawn here; the left is its mirror image.
  const ONE_SIDE = {
    'One-arm dumbbell row': MOVES['One-arm dumbbell row'],
    'Reverse lunge': MOVES['Reverse lunge'],
    'Dead bug': rep((p) => deadBug(p / 4), ['Reach long', 'Return'], { period: 4 }),
    'Bird dog': rep((p) => birdDog(p / 4), ['Reach long', 'Return'], { period: 4 }),
  };

  const flip = (v) => [-v[0], v[1], v[2]];
  const swap = (key) => key.replace(/[LR]$/, (k) => (k === 'L' ? 'R' : 'L'));
  const flipJoints = (j) => Object.fromEntries(Object.entries(j).map(([k, v]) => [swap(k), flip(v)]));

  function sided(name, side) {
    const move = ONE_SIDE[name];
    if (side === 'R') return move;
    return Object.assign({}, move, {
      box: null,
      pose: (p) => flipJoints(move.pose(p)),
      gear: move.gear && ((j) => move.gear(flipJoints(j))
        .map(([a, b, ...rest]) => [flip(a), flip(b), ...rest])),
    });
  }

  // Where we are in the animation after `seconds`: p from 0 to 1, and which cue to show.
  function phase(seconds, move = { kind: 'rep', period: 3.2 }) {
    const t = (seconds % move.period) / move.period;
    if (move.kind === 'cycle') return { p: t, cue: 0 };
    const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
    if (t < 0.43) return { p: ease(t / 0.43), cue: 0 };
    if (t < 0.53) return { p: 1, cue: 0 };
    if (t < 0.9) return { p: 1 - ease((t - 0.53) / 0.37), cue: 1 };
    return { p: 0, cue: 1 };
  }

  const SKIN = [214, 224, 232];
  const SHIRT = [198, 242, 78];
  const SHORTS = [92, 108, 124];

  // [from, to, radius at start, radius at end, colour]
  function parts(j) {
    const waist = mix(j.hip, j.chest, 0.3);
    const list = [
      [j.hip, waist, 0.115, 0.1, SHORTS],
      [waist, j.chest, 0.1, 0.135, SHIRT],
      [j.shoulderL, j.shoulderR, 0.085, 0.085, SHIRT],
      [j.hipL, j.hipR, 0.095, 0.095, SHORTS],
      [j.chest, mix(j.chest, j.head, 0.7), 0.05, 0.045, SKIN],
      [j.head, mix(j.head, j.chest, -0.15), 0.11, 0.1, SKIN],
    ];
    for (const k of ['L', 'R']) {
      const midThigh = mix(j['hip' + k], j['knee' + k], 0.55);
      const midArm = mix(j['shoulder' + k], j['elbow' + k], 0.5);
      list.push(
        [j['hip' + k], midThigh, 0.092, 0.072, SHORTS],
        [midThigh, j['knee' + k], 0.07, 0.055, SKIN],
        [j['knee' + k], j['ankle' + k], 0.06, 0.036, SKIN],
        [j['ankle' + k], j['toe' + k], 0.045, 0.034, SHORTS],
        [j['shoulder' + k], midArm, 0.068, 0.052, SHIRT],
        [midArm, j['elbow' + k], 0.048, 0.04, SKIN],
        [j['elbow' + k], j['hand' + k], 0.042, 0.027, SKIN],
        [j['hand' + k], j['hand' + k], 0.036, 0.036, SKIN],
      );
    }
    return list;
  }

  // The space a move needs, so it fills the canvas whatever its shape.
  function bounds(move) {
    if (move.box) return move.box;
    const points = [];
    for (let i = 0; i <= 16; i++) {
      const j = move.pose(i / 16);
      points.push(...Object.values(j));
      if (move.gear) for (const g of move.gear(j)) points.push(g[0], g[1]);
    }
    const range = (axis) => [Math.min(...points.map((v) => v[axis])), Math.max(...points.map((v) => v[axis]))];
    const x = range(0);
    const z = range(2);
    const centre = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
    const radius = Math.max(...points.map((v) => Math.hypot(v[0] - centre[0], v[2] - centre[1])));
    move.box = { centre, radius, top: range(1)[1] + 0.12 };
    return move.box;
  }

  function draw(ctx, width, height, move, p, yaw) {
    const pitch = 0.2;
    const box = bounds(move);
    const scale = Math.min(width / (box.radius * 2 + 0.25), height / (box.top + box.radius * 0.4 + 0.1));
    const middle = box.top / 2;
    const project = (v) => {
      const px = v[0] - box.centre[0];
      const pz = v[2] - box.centre[1];
      const x = px * Math.cos(yaw) - pz * Math.sin(yaw);
      const z = px * Math.sin(yaw) + pz * Math.cos(yaw);
      const y = v[1] - middle;
      const y2 = y * Math.cos(pitch) - z * Math.sin(pitch);
      const depth = y * Math.sin(pitch) + z * Math.cos(pitch);
      return [width / 2 + x * scale, height / 2 - y2 * scale, depth];
    };

    ctx.clearRect(0, 0, width, height);

    // floor
    ctx.beginPath();
    const r = Math.max(0.5, box.radius);
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const [x, y] = project([box.centre[0] + Math.cos(a) * r, 0, box.centre[1] + Math.sin(a) * r]);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();

    const joints = move.pose(p);
    const all = parts(joints).concat(move.gear ? move.gear(joints) : []);
    const shapes = all.map(([a, b, ra, rb, colour]) => {
      const A = project(a);
      const B = project(b);
      return { A, B, ra: ra * scale, rb: rb * scale, colour, depth: (A[2] + B[2]) / 2 };
    }).sort((s, t) => s.depth - t.depth); // far parts first

    for (const s of shapes) {
      const shade = Math.max(0.62, Math.min(1.08, 0.9 + s.depth * 0.5));
      const rgb = (f) => `rgb(${s.colour.map((c) => Math.min(255, Math.round(c * f))).join(',')})`;
      const angle = Math.atan2(s.B[1] - s.A[1], s.B[0] - s.A[0]);
      const d = Math.hypot(s.B[0] - s.A[0], s.B[1] - s.A[1]);
      ctx.beginPath();
      if (d <= Math.abs(s.ra - s.rb) + 0.5) {
        const big = s.ra >= s.rb ? s.A : s.B;
        ctx.arc(big[0], big[1], Math.max(s.ra, s.rb), 0, Math.PI * 2);
      } else {
        const lean = Math.acos((s.ra - s.rb) / d);
        ctx.arc(s.A[0], s.A[1], s.ra, angle + lean, angle - lean + Math.PI * 2);
        ctx.arc(s.B[0], s.B[1], s.rb, angle - lean, angle + lean);
      }
      ctx.closePath();
      // light from above: gradient across the limb
      let nx = -Math.sin(angle);
      let ny = Math.cos(angle);
      if (ny > 0) { nx = -nx; ny = -ny; }
      const w = Math.max(s.ra, s.rb);
      const mx = (s.A[0] + s.B[0]) / 2;
      const my = (s.A[1] + s.B[1]) / 2;
      const g = ctx.createLinearGradient(mx + nx * w, my + ny * w, mx - nx * w, my - ny * w);
      g.addColorStop(0, rgb(shade * 1.08));
      g.addColorStop(1, rgb(shade * 0.7));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,20,24,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Moves seen best from nearly the front.
  const FRONT = ['Trunk twists', 'Dead arms', 'Golf swings', 'Ballet squats', 'Horse stance'];

  // Animate on a canvas until it leaves the page. Drag sideways to look from another angle.
  function mount(canvas, name, onCue, side) {
    const move = side ? sided(name, side) : MOVES[name];
    const ctx = canvas.getContext('2d');
    let yaw = FRONT.includes(name) ? 0.35 : ['Arm waves', 'Marches'].includes(name) ? 0.8 : 1.15;
    if (side === 'L') yaw = -yaw;
    let dragX = null;
    let cue = -1;
    const started = performance.now();
    canvas.onpointerdown = (e) => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = (e) => {
      if (dragX === null) return;
      yaw += (e.clientX - dragX) * 0.012;
      dragX = e.clientX;
    };
    canvas.onpointerup = canvas.onpointercancel = () => { dragX = null; };

    const frame = (now) => {
      if (!canvas.isConnected) return;
      const ratio = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const at = phase(Math.max(0, now - started) / 1000, move);
      if (at.cue !== cue && onCue) { cue = at.cue; onCue(move.cues[cue]); }
      draw(ctx, w, h, move, at.p, yaw);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  const api = { MOVES, LEN, sided, has: (name) => Object.prototype.hasOwnProperty.call(MOVES, name), mount, phase };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Figure = api;
})(this);
