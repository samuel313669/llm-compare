import { GRAVITY, SUBSTEPS_PER_FRAME, FIXED_SUB_DT } from './config.js';
import { MATERIALS } from './materials.js';
import { VEHICLE_SPECS } from './vehicles.js';
import { wrapAngle } from './math.js';

/* ======================================================================
 * 3. CORE FINITE ELEMENT / XPBD TRUSS + VEHICLE PHYSICS ENGINE
 * ====================================================================== */
export class PhysicsWorld {
  constructor(level, blueprintNodes, blueprintMembers, vehicleOverride, sound) {
    this.level = level;
    this.sound = sound;
    this.time = 0;
    this.status = "running"; // "running" | "won" | "failed"
    this.outcomeTimer = 0;
    this.outcomeShown = false;
    this.peakStressPct = 0;
    this.peakForceN = 0;
    this.firstFracture = null; // { idx, matName, mode, pct, forceKN, time }
    this.breakCount = 0;

    // Particles & water ripples
    this.particles = [];
    this.ripples = [];
    this.splashedSet = new Set();

    // Build simulation nodes from anchors + user nodes
    this.nodeMap = new Map();
    this.nodes = [];

    const addNode = (n, fixed) => {
      const simNode = {
        id: n.id,
        x: n.x,
        y: n.y,
        prevX: n.x,
        prevY: n.y,
        vx: 0,
        vy: 0,
        fixed: Boolean(fixed),
        mass: 0,
        invMass: 0,
        fx: 0,
        fy: 0,
        splashed: false
      };
      this.nodeMap.set(n.id, simNode);
      this.nodes.push(simNode);
    };

    for (const a of level.anchors) addNode(a, true);
    for (const n of blueprintNodes) addNode(n, false);

    // Build simulation members
    this.members = [];
    this.roadMembers = [];

    blueprintMembers.forEach((m, idx) => {
      const n1 = this.nodeMap.get(m.a);
      const n2 = this.nodeMap.get(m.b);
      if (!n1 || !n2) return;
      const mat = MATERIALS[m.mat];
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const restLen = Math.hypot(dx, dy);
      if (restLen < 0.05) return;

      const halfMass = 0.5 * mat.density * restLen;
      if (!n1.fixed) n1.mass += halfMass;
      if (!n2.fixed) n2.mass += halfMass;

      const compMax = mat.tensionOnly
        ? 0
        : mat.maxComp / (1 + mat.buckleFactor * restLen * restLen);

      const member = {
        idx: idx + 1,
        n1,
        n2,
        mat,
        restLen,
        currentLen: restLen,
        compliance: restLen / mat.ea, // alpha = L0 / (EA)
        maxTension: mat.maxTension,
        maxComp: compMax,
        lambda: 0,
        forceN: 0,
        smoothForceN: 0,
        stressPct: 0,
        peakPct: 0,
        isSlack: false,
        broken: false,
        brokenStubs: null, // [ { n1, n2, len }, { n1, n2, len } ]
        overloadAccum: 0,
        bendStressPct: 0
      };
      this.members.push(member);
      if (mat.isRoad) {
        this.roadMembers.push(member);
      }
    });

    // Ensure every free node has sensible minimum nodal mass for solver stability
    for (const n of this.nodes) {
      if (!n.fixed) {
        n.mass = Math.max(n.mass, 18); // minimum gusset plate + joint mass 18 kg
        n.invMass = 1 / n.mass;
      }
    }

    // Build flexural joint angle pairs for rigid (non-cable) members to catch unbraced quad racking & deck kinks
    this.jointPairs = [];
    const nodeRigidMembers = new Map();
    for (const m of this.members) {
      if (m.mat.tensionOnly) continue;
      if (!nodeRigidMembers.has(m.n1)) nodeRigidMembers.set(m.n1, []);
      if (!nodeRigidMembers.has(m.n2)) nodeRigidMembers.set(m.n2, []);
      nodeRigidMembers.get(m.n1).push(m);
      nodeRigidMembers.get(m.n2).push(m);
    }
    const angleOf = (node, m) => {
      const other = m.n1 === node ? m.n2 : m.n1;
      return Math.atan2(other.y - node.y, other.x - node.x);
    };
    for (const [node, list] of nodeRigidMembers.entries()) {
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const m1 = list[i];
          const m2 = list[j];
          const restDiff = wrapAngle(angleOf(node, m2) - angleOf(node, m1));
          const bothRoad = m1.mat.isRoad && m2.mat.isRoad;
          const bothSteel = m1.mat.id === "steel" && m2.mat.id === "steel";
          const failRad = bothRoad ? 0.19 : bothSteel ? 0.26 : 0.21; // ~11-15 deg flexural failure
          this.jointPairs.push({ node, m1, m2, restDiff, failRad });
        }
      }
    }

    // Terrain profile (left bank + right bank)
    this.terrainSegs = this.buildTerrainSegments(level);

    // Spawn vehicle fleet
    this.fleetQueue = [];
    this.vehicles = [];
    const override = vehicleOverride && vehicleOverride !== "level" ? vehicleOverride : null;
    const fleetPlan = override
      ? [{ type: override, delay: 0.12 }]
      : level.fleet;

    for (const item of fleetPlan) {
      this.fleetQueue.push({ type: item.type, delay: item.delay, spawned: false });
    }
    // Pre-spawn immediate vehicles with delay <= 0.2
    this.checkSpawns();
  }

  buildTerrainSegments(level) {
    const segs = [];
    // Left cliff approach (flat at leftDeckY from -20 to leftSpanX)
    segs.push({ x1: -22, y1: level.leftDeckY, x2: level.leftSpanX, y2: level.leftDeckY, isTerrain: true });
    // Right cliff exit (flat at rightDeckY from rightSpanX to +22)
    segs.push({ x1: level.rightSpanX, y1: level.rightDeckY, x2: 22, y2: level.rightDeckY, isTerrain: true });
    return segs;
  }

  checkSpawns() {
    for (const item of this.fleetQueue) {
      if (!item.spawned && this.time >= item.delay) {
        item.spawned = true;
        this.vehicles.push(this.createVehicle(item.type));
      }
    }
  }

  createVehicle(typeId) {
    const spec = VEHICLE_SPECS[typeId] || VEHICLE_SPECS.sedan;
    const startX = this.level.spawnX;
    const deckY = this.level.leftDeckY;
    const chassisY = deckY + spec.wheelRadius + spec.suspensionRest + 0.12;
    const wheels = [];
    const count = spec.axleCount;
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      wheels.push({
        lx: frac * (spec.wheelbase * 0.5),
        ly: -spec.suspensionRest,
        comp: 0,
        prevComp: 0,
        angle: 0,
        grounded: false,
        contactNormalX: 0,
        contactNormalY: 1,
        contactMember: null,
        contactT: 0,
        loadN: 0
      });
    }
    return {
      spec,
      x: startX,
      y: chassisY,
      vx: spec.targetSpeed * 0.55,
      vy: 0,
      angle: 0,
      omega: 0,
      mass: spec.mass,
      inertia: (spec.mass * (spec.wheelbase * spec.wheelbase + spec.bodyHeight * spec.bodyHeight)) / 10,
      wheels,
      finished: false,
      crashed: false,
      splashed: false
    };
  }

  stepSubstep(h) {
    this.time += h;
    this.checkSpawns();

    // 1. Reset external forces & apply gravity + tiny realistic lateral wind perturbation
    //    (Ensures pin-jointed unbraced quadrilaterals cannot balance artificially on a knife-edge!)
    const swayDir = Math.sin(this.time * 2.4 + 0.7) * 0.015 + 0.035;
    for (const n of this.nodes) {
      if (n.fixed) continue;
      n.fx = n.mass * swayDir * GRAVITY;
      n.fy = -n.mass * GRAVITY;
    }

    // 2. Step vehicle suspension, contacts, and transfer real wheel loads onto Road members
    this.stepVehicles(h);

    // 3. Explicit velocity & position prediction
    const airDrag = Math.exp(-0.22 * h);
    for (const n of this.nodes) {
      if (n.fixed) continue;
      n.vx = (n.vx + (n.fx * n.invMass) * h) * airDrag;
      n.vy = (n.vy + (n.fy * n.invMass) * h) * airDrag;
      n.prevX = n.x;
      n.prevY = n.y;
      n.x += n.vx * h;
      n.y += n.vy * h;

      // Water immersion physics (drag + buoyancy + splash)
      if (n.y < this.level.waterY) {
        if (!n.splashed && Math.abs(n.vy) > 1.0) {
          n.splashed = true;
          this.spawnSplash(n.x, this.level.waterY, Math.min(1.3, Math.abs(n.vy) / 5));
        }
        const speed = Math.hypot(n.vx, n.vy);
        const waterDrag = Math.exp(-4.5 * h);
        n.vx *= waterDrag;
        n.vy *= waterDrag;
        n.vy += 4.2 * h; // gentle buoyancy
        const bedY = this.level.waterY - 1.3;
        if (n.y < bedY) {
          n.y = bedY;
          if (n.vy < 0) n.vy = 0;
          n.vx *= 0.9;
        }
      }
    }

    // 4. XPBD Multi-pass constraint resolution (4 Gauss-Seidel passes per substep)
    const invH2 = 1 / (h * h);
    for (const m of this.members) m.lambda = 0;

    for (let iter = 0; iter < 4; iter++) {
      for (const m of this.members) {
        if (m.broken) {
          // Dangling broken stub halves stay constrained to their remaining end node
          if (m.brokenStubs) {
            for (const stub of m.brokenStubs) {
              this.solveRigidDistance(stub.n1, stub.n2, stub.len, 1e-6);
            }
          }
          continue;
        }

        const n1 = m.n1;
        const n2 = m.n2;
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;

        const C = len - m.restLen;
        // Unilateral tension-only cable constraint: slack if L <= L0
        if (m.mat.tensionOnly && C <= 0) {
          m.isSlack = true;
          continue;
        }
        m.isSlack = false;

        const wSum = n1.invMass + n2.invMass;
        if (wSum === 0) continue;

        const alphaTilde = m.compliance * invH2;
        const dLambda = (-C - alphaTilde * m.lambda) / (wSum + alphaTilde);
        m.lambda += dLambda;

        const nx = dx / len;
        const ny = dy / len;
        if (!n1.fixed) {
          n1.x -= n1.invMass * dLambda * nx;
          n1.y -= n1.invMass * dLambda * ny;
        }
        if (!n2.fixed) {
          n2.x += n2.invMass * dLambda * nx;
          n2.y += n2.invMass * dLambda * ny;
        }
      }
    }

    // 5. Recover velocities from XPBD position deltas & apply axial structural damping
    const invH = 1 / h;
    for (const n of this.nodes) {
      if (n.fixed) continue;
      n.vx = (n.x - n.prevX) * invH;
      n.vy = (n.y - n.prevY) * invH;
    }

    // Axial damping along each active member kills high-frequency ringing without damping fall/rotation
    for (const m of this.members) {
      if (m.broken || m.isSlack) continue;
      const n1 = m.n1;
      const n2 = m.n2;
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const nx = dx / len;
      const ny = dy / len;
      const wSum = n1.invMass + n2.invMass;
      if (wSum === 0) continue;
      const vRel = (n2.vx - n1.vx) * nx + (n2.vy - n1.vy) * ny;
      const dampCoeff = m.mat.id === "steel" ? 0.14 : 0.10;
      const imp = (vRel * dampCoeff) / wSum;
      if (!n1.fixed) {
        n1.vx += n1.invMass * imp * nx;
        n1.vy += n1.invMass * imp * ny;
      }
      if (!n2.fixed) {
        n2.vx -= n2.invMass * imp * nx;
        n2.vy -= n2.invMass * imp * ny;
      }
    }

    // 6. Compute physical axial stress & trigger real brittle fracture / buckling collapse
    this.evaluateStressAndFracture(h, invH2);

    // 7. Check victory / failure progression
    this.evaluateOutcome(h);
  }

  solveRigidDistance(n1, n2, targetLen, alphaTilde) {
    const dx = n2.x - n1.x;
    const dy = n2.y - n1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const wSum = n1.invMass + n2.invMass;
    if (wSum === 0) return;
    const C = len - targetLen;
    const dLambda = -C / (wSum + alphaTilde);
    const nx = dx / len;
    const ny = dy / len;
    if (!n1.fixed) {
      n1.x -= n1.invMass * dLambda * nx;
      n1.y -= n1.invMass * dLambda * ny;
    }
    if (!n2.fixed) {
      n2.x += n2.invMass * dLambda * nx;
      n2.y += n2.invMass * dLambda * ny;
    }
  }

  stepVehicles(h) {
    for (const v of this.vehicles) {
      let totalFx = 0;
      let totalFy = -v.mass * GRAVITY;
      let totalTorque = 0;

      const cosA = Math.cos(v.angle);
      const sinA = Math.sin(v.angle);
      const wheelR = v.spec.wheelRadius;
      let groundedCount = 0;

      for (const w of v.wheels) {
        // Mount position on chassis in world space
        const rx = w.lx * cosA - (-0.18) * sinA;
        const ry = w.lx * sinA + (-0.18) * cosA;
        const mountX = v.x + rx;
        const mountY = v.y + ry;

        // Full extended wheel center along chassis local down (-sinA, -cosA)?
        // Local (0, -rest) rotated by angle: (rest * sinA, -rest * cosA)
        const rest = v.spec.suspensionRest;
        const extX = mountX + rest * sinA;
        const extY = mountY - rest * cosA;

        // Query closest drivable surface beneath wheel
        const hit = this.queryRoadSurface(extX, extY, wheelR, v.vy);
        w.grounded = false;
        w.loadN = 0;
        w.contactMember = null;

        if (hit && hit.penetration > 0) {
          w.grounded = true;
          groundedCount++;
          const pen = Math.min(hit.penetration, rest * 1.45);
          w.comp = Math.min(rest * 0.95, pen);
          const compVel = (w.comp - w.prevComp) / h;
          w.prevComp = w.comp;

          let fn = v.spec.suspK * pen + v.spec.suspDamp * Math.max(-0.5, compVel);
          fn = Math.max(0, Math.min(fn, v.mass * GRAVITY * 2.2));
          w.loadN = fn;

          const fx = fn * hit.nx;
          const fy = fn * hit.ny;

          // Tangent direction along road surface (rightward)
          const tx = hit.ny;
          const ty = -hit.nx;
          const speedAlong = v.vx * tx + v.vy * ty;
          let ft = 0;
          if (!v.crashed && !v.finished) {
            const speedErr = v.spec.targetSpeed - speedAlong;
            ft = (v.mass / v.wheels.length) * Math.max(-4.5, Math.min(v.spec.driveAccel, speedErr * 5.0));
          } else if (v.finished) {
            // Gentle brake after crossing finish line
            ft = -(v.mass / v.wheels.length) * Math.max(-4.0, Math.min(4.0, speedAlong * 3.0));
          }

          const totalWheelFx = fx + ft * tx;
          const totalWheelFy = fy + ft * ty;

          totalFx += totalWheelFx;
          totalFy += totalWheelFy;
          totalTorque += rx * totalWheelFy - ry * totalWheelFx;

          // Spin wheel visually according to road speed
          w.angle -= (speedAlong / wheelR) * h;

          // Newton's 3rd Law: apply equal and opposite force to Road member nodes!
          if (hit.member && !hit.member.broken) {
            const m = hit.member;
            const t = hit.t;
            w.contactMember = m;
            w.contactT = t;
            if (!m.n1.fixed) {
              m.n1.fx -= (1 - t) * totalWheelFx;
              m.n1.fy -= (1 - t) * totalWheelFy;
            }
            if (!m.n2.fixed) {
              m.n2.fx -= t * totalWheelFx;
              m.n2.fy -= t * totalWheelFy;
            }
          }
        } else {
          w.comp *= 0.85;
          w.prevComp = w.comp;
          w.angle -= (v.vx / wheelR) * h * 0.4;
        }
      }

      // Integrate chassis motion
      const drag = v.y < this.level.waterY ? Math.exp(-3.8 * h) : Math.exp(-0.18 * h);
      v.vx = (v.vx + (totalFx / v.mass) * h) * drag;
      v.vy = (v.vy + (totalFy / v.mass) * h) * drag;
      v.omega = (v.omega + (totalTorque / v.inertia) * h) * (v.y < this.level.waterY ? Math.exp(-4.0 * h) : Math.exp(-1.5 * h));

      // Keep gentle upright stability on flat approach before bridge
      if (groundedCount > 0 && Math.abs(v.angle) > 0.7) {
        v.crashed = true;
      }

      // Water splash for vehicle
      if (v.y < this.level.waterY) {
        v.crashed = true;
        if (!v.splashed) {
          v.splashed = true;
          this.spawnSplash(v.x, this.level.waterY, 2.2);
          this.sound.playSplash(1.6);
        }
        v.vy += 4.5 * h; // buoyancy
        const bedY = this.level.waterY - 1.1;
        if (v.y < bedY) {
          v.y = bedY;
          if (v.vy < 0) v.vy = 0;
        }
      }

      v.x += v.vx * h;
      v.y += v.vy * h;
      v.angle += v.omega * h;

      if (!v.crashed && !v.finished && v.x >= this.level.finishX && v.y > this.level.waterY + 0.5) {
        v.finished = true;
      }
    }
  }

  queryRoadSurface(wx, wy, wheelR, vy) {
    let best = null;
    let bestPen = -1;

    const checkSegment = (x1, y1, x2, y2, member) => {
      // Ensure left-to-right orientation for upward normal
      let ax = x1, ay = y1, bx = x2, by = y2, swapped = false;
      if (bx < ax) {
        ax = x2; ay = y2; bx = x1; by = y1; swapped = true;
      }
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) return;
      const len = Math.sqrt(lenSq);

      // Project wheel onto segment
      let t = ((wx - ax) * dx + (wy - ay) * dy) / lenSq;
      if (t < -0.05 || t > 1.05) return;
      t = Math.max(0, Math.min(1, t));

      const cx = ax + t * dx;
      const cy = ay + t * dy;
      // Upward normal (-dy/len, dx/len)
      const nx = -dy / len;
      const ny = dx / len;
      if (ny < 0.28) return; // steeply flipped road cannot hold car!

      const signedDist = (wx - cx) * nx + (wy - cy) * ny;
      // Only collide if wheel is near/above deck (don't teleport car from deep below deck)
      if (signedDist < -wheelR * 1.6 || signedDist > wheelR) return;

      const pen = wheelR - signedDist;
      if (pen > bestPen) {
        bestPen = pen;
        best = {
          penetration: pen,
          nx,
          ny,
          member,
          t: swapped ? 1 - t : t
        };
      }
    };

    for (const seg of this.terrainSegs) {
      checkSegment(seg.x1, seg.y1, seg.x2, seg.y2, null);
    }
    for (const m of this.roadMembers) {
      if (m.broken) continue;
      checkSegment(m.n1.x, m.n1.y, m.n2.x, m.n2.y, m);
    }
    return best;
  }

  evaluateStressAndFracture(h, invH2) {
    for (const m of this.members) {
      m.bendStressPct = 0;
    }

    // Compute joint flexural / racking distortion on rigid member pairs
    if (this.jointPairs && this.jointPairs.length > 0) {
      const angleOf = (node, m) => {
        const other = m.n1 === node ? m.n2 : m.n1;
        return Math.atan2(other.y - node.y, other.x - node.x);
      };
      for (const jp of this.jointPairs) {
        if (jp.m1.broken || jp.m2.broken) continue;
        const currDiff = wrapAngle(angleOf(jp.node, jp.m2) - angleOf(jp.node, jp.m1));
        const delta = Math.abs(wrapAngle(currDiff - jp.restDiff));
        const bendPct = (delta / jp.failRad) * 100;
        if (bendPct > 45) {
          if (bendPct > jp.m1.bendStressPct) jp.m1.bendStressPct = bendPct;
          if (bendPct > jp.m2.bendStressPct) jp.m2.bendStressPct = bendPct;
        }
      }
    }

    for (const m of this.members) {
      if (m.broken) continue;

      const dx = m.n2.x - m.n1.x;
      const dy = m.n2.y - m.n1.y;
      const len = Math.hypot(dx, dy);
      m.currentLen = len;

      let rawForce = 0;
      if (m.mat.tensionOnly && len <= m.restLen) {
        rawForce = 0;
        m.isSlack = true;
      } else {
        // Exact Hookean axial force (positive = tension, negative = compression)
        rawForce = m.mat.ea * ((len - m.restLen) / m.restLen);
        // Blend slightly with XPBD multiplier when available for rigid members
        const xpbdForce = -m.lambda * invH2;
        if (Math.abs(xpbdForce) > 1 && Math.sign(xpbdForce) === Math.sign(rawForce)) {
          rawForce = 0.65 * rawForce + 0.35 * xpbdForce;
        }
      }

      // Smooth over ~6ms to prevent 1-substep wheel-seam jitter while catching real peaks
      m.smoothForceN = m.smoothForceN * 0.86 + rawForce * 0.14;
      m.forceN = m.smoothForceN;

      let axialPct = 0;
      let mode = "safe";
      if (m.forceN >= 0) {
        axialPct = (m.forceN / m.maxTension) * 100;
        mode = "受拉";
      } else if (!m.mat.tensionOnly) {
        axialPct = (Math.abs(m.forceN) / m.maxComp) * 100;
        mode = "受压";
      }

      const combinedPct = m.bendStressPct > 45
        ? Math.max(axialPct, axialPct * 0.45 + m.bendStressPct)
        : axialPct;
      if (m.bendStressPct > axialPct && m.bendStressPct >= 80) {
        mode = "弯折失稳";
      }

      m.stressPct = Math.max(0, combinedPct);
      if (m.stressPct > m.peakPct) m.peakPct = m.stressPct;
      if (m.stressPct > this.peakStressPct) {
        this.peakStressPct = m.stressPct;
      }
      if (Math.abs(m.forceN) > this.peakForceN) {
        this.peakForceN = Math.abs(m.forceN);
      }

      if (m.stressPct >= 100) {
        m.overloadAccum += h;
        // Snap once sustained for ~4ms (or immediately at >125%)
        if (m.overloadAccum >= 0.004 || m.stressPct >= 125) {
          this.fractureMember(m, mode);
        }
      } else {
        m.overloadAccum = Math.max(0, m.overloadAccum - h * 2);
      }
    }
  }

  fractureMember(m, mode) {
    m.broken = true;
    this.breakCount++;
    const n1 = m.n1;
    const n2 = m.n2;
    const mx = (n1.x + n2.x) * 0.5;
    const my = (n1.y + n2.y) * 0.5;
    const mvx = (n1.vx + n2.vx) * 0.5;
    const mvy = (n1.vy + n2.vy) * 0.5;

    const dx = n2.x - n1.x;
    const dy = n2.y - n1.y;
    const len = Math.max(0.1, Math.hypot(dx, dy));
    const nx = dx / len;
    const ny = dy / len;
    const px = -ny;
    const py = nx;

    const halfMass = Math.max(8, 0.25 * m.mat.density * m.restLen);
    const snapKick = 1.6;

    const createStubEnd = (ox, oy, kickSign) => {
      const sn = {
        id: `brk_${m.idx}_${kickSign}_${this.nodes.length}`,
        x: mx + nx * kickSign * 0.04,
        y: my + ny * kickSign * 0.04,
        prevX: mx + nx * kickSign * 0.04,
        prevY: my + ny * kickSign * 0.04,
        vx: mvx + px * kickSign * snapKick + nx * kickSign * 0.9,
        vy: mvy + py * kickSign * snapKick + ny * kickSign * 0.9,
        fixed: false,
        mass: halfMass,
        invMass: 1 / halfMass,
        fx: 0,
        fy: 0,
        splashed: false,
        isDebris: true
      };
      this.nodes.push(sn);
      return sn;
    };

    const endA = createStubEnd(mx, my, -1);
    const endB = createStubEnd(mx, my, 1);

    m.brokenStubs = [
      { n1: n1, n2: endA, len: m.restLen * 0.46 },
      { n1: endB, n2: n2, len: m.restLen * 0.46 }
    ];

    if (!this.firstFracture) {
      this.firstFracture = {
        idx: m.idx,
        matName: m.mat.name,
        matId: m.mat.id,
        mode,
        pct: Math.round(m.stressPct),
        forceKN: (m.forceN / 1000).toFixed(1),
        time: this.time
      };
    }

    // Spawn splinters / sparks at exact fracture point
    this.spawnFractureParticles(mx, my, m.mat.id);
    this.sound.playSnap(m.mat.id);
  }

  spawnFractureParticles(x, y, matId) {
    const count = matId === "steel" ? 18 : 14;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.5;
      this.particles.push({
        kind: matId === "steel" ? "spark" : matId === "cable" ? "spark" : "splinter",
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 1.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
        size: 0.08 + Math.random() * 0.14,
        color: matId === "steel" ? "#fbbf24" : matId === "road" ? "#475569" : "#d97706"
      });
    }
  }

  spawnSplash(x, waterY, power = 1) {
    this.ripples.push({ x, radius: 0.15, alpha: 0.9, speed: 2.2 + power * 0.8 });
    const count = Math.round(14 * power);
    for (let i = 0; i < count; i++) {
      const ang = Math.PI * (0.2 + Math.random() * 0.6);
      const spd = (2.0 + Math.random() * 3.8) * Math.min(1.6, power);
      this.particles.push({
        kind: "water",
        x: x + (Math.random() - 0.5) * 0.5,
        y: waterY + 0.05,
        vx: Math.cos(ang) * spd * (Math.random() < 0.5 ? -1 : 1),
        vy: Math.sin(ang) * spd,
        rot: 0,
        vrot: 0,
        life: 0.6 + Math.random() * 0.45,
        maxLife: 1.05,
        size: 0.06 + Math.random() * 0.09,
        color: i % 3 === 0 ? "#ffffff" : "#bae6fd"
      });
    }
  }

  stepVisualEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += r.speed * dt;
      r.alpha -= 0.75 * dt;
      if (r.alpha <= 0) this.ripples.splice(i, 1);
    }
  }

  evaluateOutcome(h) {
    if (this.status !== "running") {
      this.outcomeTimer += h;
      return;
    }

    const allSpawned = this.fleetQueue.every(q => q.spawned);
    const anyCrashed = this.vehicles.some(v => v.crashed);
    const allFinished = allSpawned && this.vehicles.length > 0 && this.vehicles.every(v => v.finished);

    if (anyCrashed) {
      this.status = "failed";
      this.outcomeTimer = 0;
      return;
    }

    if (allFinished) {
      this.status = "won";
      this.outcomeTimer = 0;
      this.sound.playWin();
      return;
    }

    // Timeout safety if vehicle is stuck on broken/sagging bridge for too long (> 22s)
    if (this.time > 22) {
      this.status = "failed";
      this.outcomeTimer = 0;
    }
  }
}
