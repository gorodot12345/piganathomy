import * as THREE from 'three';
import { DIGESTION_STAGES, FEEDS } from './anatomy-data.js';
import { blob } from './geometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class DigestionSim {
  constructor(pig, farm, hooks = {}) {
    this.pig = pig;
    this.farm = farm;
    this.hooks = hooks;
    this.active = false;
    this.playing = false;
    this.finished = false;
    this.speed = 1;
    this.elapsed = 0;
    this.total = 40;
    this.feed = FEEDS[0];
    this.stageIndex = -1;
    this.completedCount = 0;
    this.nutrientsAbsorbed = 0;
    this.droppings = [];

    // Bolus / chyme marker
    this.bolusMat = new THREE.MeshStandardMaterial({
      color: '#d9b063', roughness: 0.65, emissive: '#3a1c08', emissiveIntensity: 0.15
    });
    this.bolus = new THREE.Mesh(blob(0.022, 0.020, 0.020, {
      warp: (x, y, z) => [x * (1 + 0.12 * Math.sin(y * 12)), y, z]
    }), this.bolusMat);
    this.bolus.castShadow = true;
    this.bolus.visible = false;
    pig.root.add(this.bolus);

    // Glowing absorption particles
    this.particles = [];
    const pGeo = new THREE.SphereGeometry(0.0055, 8, 6);
    for (let i = 0; i < 26; i++) {
      const isNutrient = i < 18;
      const mat = new THREE.MeshBasicMaterial({
        color: isNutrient ? '#ffd66b' : '#79c8ff',
        transparent: true, opacity: 0.9
      });
      const s = new THREE.Mesh(pGeo, mat);
      s.visible = false;
      pig.root.add(s);
      this.particles.push({ mesh: s, isNutrient, phase: i / 26, offset: (i % 5 - 2) * 0.02 });
    }

    const droppingMat = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.9 });
    this.droppingMat = droppingMat;
    this.droppingGeo = blob(0.035, 0.024, 0.032, {
      warp: (x, y, z) => [x * (1 + 0.15 * Math.cos(z * 20)), y, z]
    });
  }

  start(feedId = 'grain') {
    this.feed = FEEDS.find(f => f.id === feedId) || FEEDS[0];
    this.active = true;
    this.playing = true;
    this.finished = false;
    this.elapsed = 0;
    this.total = this.feed.timings[5] + 2.6;
    this.stageIndex = -1;
    this.bolus.visible = true;
    this.farm.feedSurface.visible = true;
    this.farm.feedSurface.material = this.farm.feedSurface.material.clone();
    this.farm.feedSurface.material.color.set(this.feed.color);
    this.farm.pellets.visible = true;
    this.farm.pellets.material = this.farm.pellets.material.clone();
    this.farm.pellets.material.color.set(this.feed.color);
    this.bolusMat.color.set(this.feed.color);
    this.bolus.scale.setScalar(1);
    this.hooks.onStart?.(this.feed);
  }

  stop() {
    this.active = false;
    this.playing = false;
    this.bolus.visible = false;
    this.particles.forEach(p => p.mesh.visible = false);
    this.farm.feedSurface.visible = false;
    this.farm.pellets.visible = false;
    this.pig.headPivot.rotation.z = 0;
    this.pig.jawPivot.rotation.z = 0;
    this.pig.stomachGroup.scale.setScalar(1);
    this.hooks.onStop?.();
  }

  setSpeed(s) { this.speed = s; }

  togglePause() {
    if (!this.active) return;
    if (this.finished) { this.finished = false; this.elapsed = 0; this.playing = true; }
    else this.playing = !this.playing;
    this.hooks.onState?.(this.getState());
  }

  seek(fraction) {
    if (!this.active) return;
    this.elapsed = THREE.MathUtils.clamp(fraction, 0, 1) * this.total;
    this.finished = false;
    this.stageIndex = -1;
    this.update(0);
    this.hooks.onState?.(this.getState());
  }

  currentStage(elapsed = this.elapsed) {
    const T = this.feed.timings;
    if (elapsed < T[1]) return 0;
    if (elapsed < T[2]) return 1;
    if (elapsed < T[3]) return 2;
    if (elapsed < T[4]) return 3;
    if (elapsed < T[5]) return 4;
    return 5;
  }

  getState() {
    const stage = Math.max(0, this.currentStage());
    const T = this.feed.timings;
    const starts = [T[0], T[1], T[2], T[3], T[4], T[5]];
    const ends = [T[1], T[2], T[3], T[4], T[5], this.total];
    const stageProgress = THREE.MathUtils.clamp((this.elapsed - starts[stage]) / (ends[stage] - starts[stage]), 0, 1);
    return {
      active: this.active, playing: this.playing, speed: this.speed,
      elapsed: this.elapsed, total: this.total, fraction: this.elapsed / this.total,
      stage, stageProgress, stageInfo: DIGESTION_STAGES[stage],
      simHours: (this.elapsed / this.total) * 24,
      feed: this.feed,
      completedCount: this.completedCount,
      nutrientsAbsorbed: this.nutrientsAbsorbed
    };
  }

  spawnDroppings() {
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const lump = new THREE.Mesh(this.droppingGeo, this.droppingMat);
      lump.castShadow = true; lump.receiveShadow = true;
      lump.position.set(
        -0.86 + (Math.random() - 0.5) * 0.14,
        0.022,
        (Math.random() - 0.5) * 0.14
      );
      lump.scale.setScalar(0.001);
      lump.userData.targetScale = 0.7 + Math.random() * 0.45;
      this.pig.root.add(lump);
      this.droppings.push(lump);
    }
    // keep the pen tidy
    while (this.droppings.length > 18) {
      const old = this.droppings.shift();
      old.parent?.remove(old);
    }
    this.completedCount++;
    this.hooks.onComplete?.(this.feed, this.getState());
  }

  update(dt) {
    // animate droppings pop-in
    for (const lump of this.droppings) {
      const s = lump.scale.x;
      if (s < lump.userData.targetScale) {
        lump.scale.setScalar(Math.min(lump.userData.targetScale, s + dt * 3));
      }
    }
    if (!this.active || this.finished) return;

    if (this.playing) this.elapsed += dt * this.speed;
    if (this.elapsed >= this.total) {
      this.elapsed = this.total;
      this.playing = false;
      this.finished = true;
      this.spawnDroppings();
      this.bolus.visible = false;
      this.particles.forEach(p => p.mesh.visible = false);
      this.pig.headPivot.rotation.z = 0;
      this.pig.jawPivot.rotation.z = 0;
      this.pig.stomachGroup.scale.setScalar(1);
      this.hooks.onState?.(this.getState());
      return;
    }

    const st = this.getState();
    const stage = st.stage, u = st.stageProgress;
    const T = this.feed.timings;
    const starts = [T[0], T[1], T[2], T[3], T[4], T[5]];
    const ends = [T[1], T[2], T[3], T[4], T[5], this.total];
    const segU = THREE.MathUtils.clamp((this.elapsed - starts[stage]) / (ends[stage] - starts[stage]), 0, 1);
    const tr = this.pig.tracts;

    if (stage !== this.stageIndex) {
      this.stageIndex = stage;
      this.hooks.onStage?.(stage, DIGESTION_STAGES[stage]);
    }

    // head & jaw animation
    let targetHeadRot = 0, jawAmp = 0;
    if (stage === 0) {
      const dip = Math.sin(Math.PI * Math.min(1, segU * 1.15));
      targetHeadRot = -0.30 * dip;
      jawAmp = 0.14 * Math.min(1, segU * 3);
    }
    this.pig.headPivot.rotation.z += (targetHeadRot - this.pig.headPivot.rotation.z) * Math.min(1, dt * 6);
    this.pig.jawPivot.rotation.z = -jawAmp * (0.5 + 0.5 * Math.sin(this.elapsed * 12));

    // feed in trough disappears gradually while chewing
    if (stage === 0) {
      const remain = 1 - segU;
      this.farm.pellets.scale.setScalar(Math.max(0.001, remain));
      this.farm.feedSurface.scale.set(1, Math.max(0.05, remain), 1);
    } else {
      this.farm.pellets.visible = false;
      this.farm.feedSurface.visible = false;
    }

    // bolus position, size and color along the digestive tract
    this.bolus.visible = true;
    let p;
    const absColor = new THREE.Color(this.feed.color);
    const chymeColor = new THREE.Color('#e0b96f');
    const fecesColor = new THREE.Color('#6b4a30');
    if (stage === 0) {
      p = V(1.05 - segU * 0.07, 0.592 + Math.sin(this.elapsed * 12) * 0.006, 0);
      this.bolus.scale.setScalar(0.9 + 0.15 * Math.sin(this.elapsed * 12));
      this.bolusMat.color.copy(absColor);
    } else if (stage === 1) {
      p = tr.esophagus.getPointAt(segU);
      const wave = 1 + 0.16 * Math.sin(segU * 24 - this.elapsed * 8);
      this.bolus.scale.setScalar(wave);
      this.bolusMat.color.copy(absColor).lerp(chymeColor, segU * 0.2);
    } else if (stage === 2) {
      // gentle churning in the stomach
      const uu = 0.12 + 0.75 * segU + 0.04 * Math.sin(this.elapsed * 4);
      p = tr.stomach.getPointAt(THREE.MathUtils.clamp(uu, 0, 1));
      this.bolus.scale.setScalar(1.25 + 0.18 * Math.sin(this.elapsed * 5));
      this.bolusMat.color.copy(absColor).lerp(chymeColor, 0.3 + segU * 0.7);
      this.pig.stomachGroup.scale.setScalar(1 + 0.035 * Math.sin(this.elapsed * 4));
    } else {
      this.pig.stomachGroup.scale.setScalar(1);
    }
    if (stage === 3) {
      p = tr.small.getPointAt(segU);
      this.bolus.scale.setScalar(0.75 + 0.1 * Math.sin(this.elapsed * 6));
      this.bolusMat.color.copy(chymeColor);
    } else if (stage === 4) {
      p = tr.large.getPointAt(segU);
      this.bolus.scale.setScalar(0.9 + segU * 0.2);
      this.bolusMat.color.copy(chymeColor).lerp(fecesColor, segU);
    } else if (stage === 5) {
      p = tr.exit.getPointAt(segU);
      this.bolus.scale.setScalar(1.1);
      this.bolusMat.color.copy(fecesColor);
    }
    this.bolus.position.copy(p);

    // Absorption particles in the small intestine
    const showNutrients = stage === 3;
    const showWater = stage === 4;
    for (const part of this.particles) {
      const show = part.isNutrient ? showNutrients : showWater;
      part.mesh.visible = show;
      if (!show) continue;
      const cycle = (this.elapsed * 0.42 + part.phase) % 1;
      const curveU = THREE.MathUtils.clamp(segU - 0.05 + part.offset, 0.02, 0.98);
      const origin = (part.isNutrient ? tr.small : tr.large).getPointAt(curveU);
      const target = part.isNutrient ? V(origin.x, origin.y + 0.16, origin.z * 0.25) : V(origin.x, origin.y + 0.07, origin.z * 0.4);
      part.mesh.position.lerpVectors(origin, target, cycle);
      part.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.95;
      if (part.isNutrient && cycle > 0.92) this.nutrientsAbsorbed++;
    }

    this.hooks.onState?.(st);
  }
}
