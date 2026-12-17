import './styles.css';
import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PMREMGenerator,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FocusSystem } from './abilities/FocusSystem.js';
import { GrappleSystem } from './abilities/GrappleSystem.js';
import { SilkSystem } from './abilities/SilkSystem.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { FollowCamera } from './camera/FollowCamera.js';
import { GOAL_ELEVATION, SPAWN_POSITION } from './config/constants.js';
import { ImpactParticles } from './fx/ImpactParticles.js';
import { CollisionWorld } from './physics/CollisionWorld.js';
import { createMaterialPalette } from './render/materials.js';
import { FocusPounce } from './spider/FocusPounce.js';
import { HeroSpindle } from './spider/HeroSpindle.js';
import { SpiderController } from './spider/SpiderController.js';
import { SettingsStore } from './state/SettingsStore.js';
import { DemoShell } from './ui/DemoShell.js';
import { Hud } from './ui/Hud.js';
import { createDebugHud } from './ui/debugHud.js';
import { buildClockworkTown } from './world/clockworkTown.js';
import { buildCollectiblesSystem } from './world/collectibles.js';
import { buildMacroWorld } from './world/macroWorld.js';
import { buildMechanicsGym } from './world/mechanicsGym.js';
import { PuzzleSystem } from './world/PuzzleSystem.js';
import { buildZone1Workbench } from './world/zone1Workbench.js';

const _params = new URLSearchParams(window.location.search);
const ACTIVE_SCENE =
  _params.get('gym') === '1'
    ? 'gym'
    : _params.get('valley') === '1'
      ? 'macro'
      : 'workbench'; // 'workbench' | 'macro' | 'gym' | 'town'
const isGym = ACTIVE_SCENE === 'gym' || ACTIVE_SCENE === 'macro' || ACTIVE_SCENE === 'workbench';
function bootstrap() {
  document.body.classList.toggle('scene-gym', isGym);
  const s = document.getElementById('game-canvas');
  const t = document.getElementById('respawn-overlay');
  const e = new SettingsStore();
  const n = () => (e.get('graphicsProfile') === 'smooth' ? 1 : 1.5);
  const i = new WebGLRenderer({
    canvas: s,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  i.setPixelRatio(Math.min(window.devicePixelRatio || 1, n()));
  i.setSize(window.innerWidth, window.innerHeight, false);
  i.toneMapping = ACESFilmicToneMapping;
  i.toneMappingExposure = 1.08;
  i.outputColorSpace = SRGBColorSpace;
  const r = new Scene();
  const a = new PMREMGenerator(i);
  r.environment = a.fromScene(new RoomEnvironment(), 0.04).texture;
  r.environmentIntensity = 0.62;
  a.dispose();
  const o = new PerspectiveCamera(
    68,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.12,
    420,
  );
  const c = new WebGLRenderTarget(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight), {
    type: HalfFloatType,
  });
  const l = new EffectComposer(i, c);
  l.addPass(new RenderPass(r, o));
  const h = new UnrealBloomPass(
    new Vector2(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight)),
    0.34,
    0.3,
    1.04,
  );
  l.addPass(h);
  l.addPass(new OutputPass());
  let u = e.get('graphicsProfile') !== 'smooth';
  const d = createMaterialPalette();
  const f = new CollisionWorld();
  const puzzleSystem = new PuzzleSystem(r, f);
  const g =
    ACTIVE_SCENE === 'gym'
      ? buildMechanicsGym(r, f, puzzleSystem)
      : ACTIVE_SCENE === 'macro'
        ? buildMacroWorld(r, f, puzzleSystem, i)
        : ACTIVE_SCENE === 'workbench'
          ? buildZone1Workbench(r, f, puzzleSystem, i)
          : buildClockworkTown(r, d, f);
  if (g && g.spawnPoint) {
    SPAWN_POSITION.copy(g.spawnPoint);
  }
  const v = { resetCheckpoints() {}, update() {} };
  const m = { update() {} };
  if (typeof g.setDustDensity == 'function') {
    g.setDustDensity(e.get('graphicsProfile') === 'smooth' ? 0.5 : 1);
  }
  const p = new HeroSpindle();
  r.add(p.root);
  r.add(p.shadowMesh);
  const S = new FocusPounce(r, f);
  const y = new SilkSystem(r, d, f);
  const _ = new GrappleSystem(r, d, f);
  const focusSystem = new FocusSystem(r);
  const C = new SpiderController(p, f, S, y, _);
  C.puzzleSystem = puzzleSystem;
  const applyWorldSpawnForward = () => {
    if (g && g.spawnForward) {
      C.forward.copy(g.spawnForward).normalize();
      C.lastCheckpointForward.copy(C.forward);
      C._orthogonalizeForward();
      C._syncRigTransform(1);
    }
  };
  applyWorldSpawnForward();
  const E = new AudioEngine();
  E.setMasterVolume(e.get('masterVolume'));
  E.setAmbienceVolume(e.get('ambienceVolume'));
  const R = new ImpactParticles(r);
  C.onScuttleStep = (X) => E.playScuttleStep(X);
  C.onPounceLaunch = () => {
    E.playPounceLaunch();
    R.emitBurst(C.pos, 'stone', 6, 1.8, C.surfaceNormal);
  };
  C.onLand = (X, Z) => {
    E.playLand(X, Z);
    R.emitBurst(C.pos, X, Math.round(6 + Z * 6), 2 + Z * 1.4, C.surfaceNormal);
  };
  C.onNonStickSlip = () => E.playNonStickSlip();
  C.onSilkWeave = () => {
    E.playSilkWeave();
    R.emitBurst(C.pos, 'silk', 8, 2.2);
  };
  C.onSwingLaunch = () => {
    E.playSwingLaunch();
    R.emitBurst(C.pos, 'brass', 6, 3.2, null, 0.3);
  };
  C.onCheckpointActivated = () => E.playCheckpointChime();
  C.onPendulumImpact = () => E.playPendulumImpact();
  let collectibles = null;
  const b = new FollowCamera(o, f, {
    cameraMode: e.get('cameraMode'),
  });
  C.onRespawnVisual = (X) => {
    if (t) {
      t.classList.toggle('is-fade', X === 'fade');
      t.classList.toggle('is-impact', X === 'impact');
    }
  };
  C.onCameraReset = (X, Z, ot) => {
    b.snapToStart(X, Z, ot);
  };
  const introObjectiveEl = document.getElementById('intro-objective');
  const btnSkipIntro = document.getElementById('btn-skip-intro');
  const tutorialCardEl = document.getElementById('tutorial-card');
  const tutorialBadgeEl = document.getElementById('tutorial-step-badge');
  const tutorialTextEl = document.getElementById('tutorial-step-text');
  const worldToastEl = document.getElementById('world-toast');
  const worldToastKickerEl = document.getElementById('world-toast-kicker');
  const worldToastTitleEl = document.getElementById('world-toast-title');
  const btnSenseEl = document.getElementById('btn-sense');

  let worldToastTimer = null;
  function showWorldToast(kicker, title, isRestored = false, durationMs = 2800) {
    if (!worldToastEl) return;
    if (worldToastTimer) {
      clearTimeout(worldToastTimer);
      worldToastTimer = null;
    }
    if (worldToastKickerEl) worldToastKickerEl.textContent = kicker;
    if (worldToastTitleEl) worldToastTitleEl.textContent = title;
    worldToastEl.classList.toggle('is-restored', !!isRestored);
    worldToastEl.classList.remove('is-hidden');
    worldToastTimer = setTimeout(() => {
      worldToastEl.classList.add('is-hidden');
      worldToastTimer = null;
    }, durationMs);
  }

  let onboardingStep = 0;
  let wanderIdleSec = 0;
  let lastSparksCount = 0;
  let currentDistrict = 'Town Square';
  let pendingDistrict = 'Town Square';
  let pendingDistrictTimer = 0;

  function setOnboardingStep(step) {
    onboardingStep = step;
    if (!tutorialCardEl) return;
    if (step === 1) {
      if (tutorialBadgeEl) tutorialBadgeEl.textContent = '1/3';
      if (tutorialTextEl) tutorialTextEl.textContent = 'Tap the Compass to pulse Spider-Sense';
      tutorialCardEl.classList.remove('is-hidden');
      if (btnSenseEl) btnSenseEl.classList.add('is-hint-pulse');
    } else if (step === 2) {
      if (tutorialBadgeEl) tutorialBadgeEl.textContent = '2/3';
      if (tutorialTextEl) tutorialTextEl.textContent = 'Hold SWING or Tap to Zip onto the Sundial';
      tutorialCardEl.classList.remove('is-hidden');
      if (btnSenseEl) btnSenseEl.classList.remove('is-hint-pulse');
    } else if (step === 3) {
      if (tutorialBadgeEl) tutorialBadgeEl.textContent = '3/3';
      if (tutorialTextEl) tutorialTextEl.textContent = 'Collect the Luminous Spark on the Sundial';
      tutorialCardEl.classList.remove('is-hidden');
      if (btnSenseEl) btnSenseEl.classList.remove('is-hint-pulse');
    } else {
      tutorialCardEl.classList.add('is-hidden');
      if (btnSenseEl) btnSenseEl.classList.remove('is-hint-pulse');
    }
  }

  let x = 0;
  let P = 0;
  let F = 0;
  let N = false;
  let q = null;
  collectibles =
    isGym
      ? {
          getCounts: () => ({ clocksRestored: 0, totalClocks: 4, sparksCollected: 0, totalSparks: 24 }),
          getDistrictAt: () =>
            ACTIVE_SCENE === 'workbench'
              ? "Clockmaker's Workbench"
              : ACTIVE_SCENE === 'macro'
                ? 'Spindle Valley'
                : 'Mechanics Gym',
          showIntroBeacon: () => null,
          hideIntroBeacon() {},
          triggerSense: () => null,
          isSenseActive: () => false,
          resetAll() {},
          update() {},
        }
      : buildCollectiblesSystem({
          scene: r,
          palette: d,
          collisionWorld: f,
          settingsStore: e,
          audio: E,
          particles: R,
          onMainspringRestored: (m, counts) => {
            wanderIdleSec = 0;
            if (btnSenseEl) btnSenseEl.classList.remove('is-hint-pulse');
            const rem = counts.totalClocks - counts.clocksRestored;
            if (rem > 0) {
              showWorldToast(
                'CLOCK RESTORED',
                `${m.district.toUpperCase()} — ${rem} REMAINING`,
                true,
                3600,
              );
            }
          },
          onAllClocksRestored: () => {
            if (q && q.state === 'PLAYING') {
              q.showVictory({
                elapsedSec: x,
                silkWoven: C.silkWovenCount,
                falls: C.fallCount,
              });
            }
          },
        });
  const debugHud = createDebugHud({
    spider: C,
    grappleSystem: _,
    scene: r,
    walkables: g.walkables || [],
    onReset: () => {
      C.reset();
      applyWorldSpawnForward();
      puzzleSystem.reset();
      focusSystem.reset();
      $.setFocusActive(false);
      $.hideMemoryLine();
      $.clearInputs();
      b.snapToStart(C.pos, C.surfaceNormal, C.forward);
    },
  });
  const D = collectibles;
  const $ = new Hud({
    canvas: s,
    onPounceDown: () => C.triggerJump(),
    onPounceUp: () => C.releasePounce(),
    onPounceCancel: () => C.cancelPounceAim(),
    onTargetedPounceDown: () => C.beginTargetedPounce(),
    onTargetedPounceUp: () => C.releaseTargetedPounce(),
    onTargetedPounceCancel: () => C.cancelTargetedPounce(),
    onSilkTap: () => C.triggerSilk(),
    onSilkHold: () => y.cancelOrDissolve(),
    onSwingTap: () => C.triggerSwing(),
    onSwingDown: () => C.beginSwing(),
    onSwingUp: () => C.endSwing(),
    onWebZip: () => C.triggerWebZip(),
    onFocusToggle: () => {
      const on = focusSystem.toggle(C.pos);
      $.setFocusActive(on);
    },
    onSenseTap: () => {
      if (isGym) return;
      wanderIdleSec = 0;
      if (btnSenseEl) btnSenseEl.classList.remove('is-hint-pulse');
      const res = collectibles.triggerSense(C.pos);
      if (onboardingStep === 1) {
        setOnboardingStep(2);
      } else if (res) {
        showWorldToast('SPIDER-SENSE', `${res.district.toUpperCase()} · ${res.distance}m`, false, 2200);
      }
    },
    onOrbitDelta: (X, Z) => b.orbitBy(X, Z),
    onToggleMute: () => E.toggleMute(),
    onPauseTap: () => {
      if (q) {
        q.handlePauseOrBack();
      }
    },
  });
  $.setMutedState(E.isMuted);
  $.setTouchLayout(e.get('touchLayout'));
  $.setGameplayVisible(false);
  $.setEnabled(false);
  $.setCollectibleCount(puzzleSystem.collectedCount, puzzleSystem.collectibles.length, false);
  puzzleSystem.onCollect = (collected, total, item) => {
    $.setCollectibleCount(collected, total, collected > 0);
    if (collected > 0 && item) {
      if (item.id && typeof e.markZoneEchoCollected === 'function') {
        e.markZoneEchoCollected(ACTIVE_SCENE, item.id);
      }
      if (g && Array.isArray(g.memoryLines) && collected <= g.memoryLines.length) {
        $.showMemoryLine(g.memoryLines[collected - 1]);
      }
    }
  };
  E._onMuteSync = (X) => $.setMutedState(X);
  const U = document.getElementById('game-root');
  const Y = () => {
    const X = Math.max(1, U ? U.clientWidth : window.innerWidth);
    const Z = Math.max(1, U ? U.clientHeight : window.innerHeight);
    i.setPixelRatio(Math.min(window.devicePixelRatio || 1, n()));
    i.setSize(X, Z, false);
    l.setSize(X, Z);
    h.resolution.set(X, Z);
    b.applyViewport(X, Z);
  };
  const B = () => {
    C.reset();
    applyWorldSpawnForward();
    puzzleSystem.reset();
    focusSystem.reset();
    $.setFocusActive(false);
    $.hideMemoryLine();
    v.resetCheckpoints();
    x = 0;
    $.clearInputs();
    const counts = collectibles.getCounts();
    $.update({
      elevation: C.pos.y,
      elapsedSec: 0,
      silkCount: y.activeCount,
      silkReady: y.isReady,
      swingReady: _.isReady,
      focusActive: false,
      clocksRestored: counts.clocksRestored,
      totalClocks: counts.totalClocks,
      sparksCollected: counts.sparksCollected,
      totalSparks: counts.totalSparks,
    });
  };
  q = new DemoShell({
    settingsStore: e,
    audio: E,
    onAscend: () => {
      B();
      N = false;
      wanderIdleSec = 0;
      lastSparksCount = collectibles.getCounts().sparksCollected;
      currentDistrict = 'Town Square';
      pendingDistrict = 'Town Square';
      pendingDistrictTimer = 0;
      setOnboardingStep(0);
      $.setGameplayVisible(false);
      $.setEnabled(false);
      const isFresh = !isGym && !e.getProgress().onboardingCompleted;
      const introTarget = isFresh ? collectibles.showIntroBeacon(C.pos) : null;
      if (introObjectiveEl) {
        introObjectiveEl.classList.toggle('is-hidden', !isFresh);
      }
      b.startEntryGlide(C.pos, C.surfaceNormal, C.forward, {
        cinematicPan: isFresh,
        beaconPos: introTarget ? introTarget.pos : null,
      });
    },
    onPauseChange: (X) => {
      if (X) {
        S.cancel();
        _.detach();
        y.cancelPending();
        $.setEnabled(false);
      } else {
        $.setGameplayVisible(true);
        $.setEnabled(true);
      }
    },
    onLastCheckpoint: () => {
      C.respawnAtLastCheckpoint();
      $.setGameplayVisible(true);
      $.setEnabled(true);
    },
    onRestartAscent: () => {
      B();
      wanderIdleSec = 0;
      lastSparksCount = collectibles.getCounts().sparksCollected;
      currentDistrict = 'Town Square';
      pendingDistrict = 'Town Square';
      pendingDistrictTimer = 0;
      setOnboardingStep(0);
      if (introObjectiveEl) introObjectiveEl.classList.add('is-hidden');
      collectibles.hideIntroBeacon();
      b.snapToStart(C.pos, C.surfaceNormal, C.forward);
      $.setGameplayVisible(true);
      $.setEnabled(true);
    },
    onReturnToTitle: () => {
      B();
      setOnboardingStep(0);
      if (introObjectiveEl) introObjectiveEl.classList.add('is-hidden');
      collectibles.hideIntroBeacon();
      $.setGameplayVisible(false);
      $.setEnabled(false);
      P = 0;
      if (typeof g.updateTitleCamera === 'function') g.updateTitleCamera(0, b);
      else b.updateTitleOrbit(0);
    },
    onSettingsChange: (X, Z) => {
      if (X === 'cameraMode') {
        b.setMode(Z);
        $.setRollComfort(b.rollComfortIntensity);
      } else if (X === 'masterVolume') {
        E.setMasterVolume(Z);
      } else if (X === 'ambienceVolume') {
        E.setAmbienceVolume(Z);
      } else if (X === 'graphicsProfile') {
        u = Z !== 'smooth';
        if (typeof g.setDustDensity == 'function') {
          g.setDustDensity(Z === 'smooth' ? 0.5 : 1);
        }
        Y();
      } else if (X === 'touchLayout') {
        $.setTouchLayout(Z);
      }
    },
  });
  C.onTowerCompleted = () => {
    e.markTowerCompleted();
    E.playSummitBell();
  };
  if (btnSkipIntro) {
    btnSkipIntro.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (q && q.state === 'ENTRY_GLIDE') {
        b.skipEntryGlide();
        collectibles.hideIntroBeacon();
        if (introObjectiveEl) introObjectiveEl.classList.add('is-hidden');
        q.completeEntryGlide();
        $.setGameplayVisible(true);
        $.setEnabled(true);
        if (!isGym && !e.getProgress().onboardingCompleted) {
          setOnboardingStep(1);
        }
      }
    });
  }
  window.addEventListener('resize', Y);
  window.addEventListener('orientationchange', () => setTimeout(Y, 80));
  if (typeof ResizeObserver !== 'undefined' && U) {
    new ResizeObserver(Y).observe(U);
  }
  Y();
  if (typeof g.updateTitleCamera === 'function') g.updateTitleCamera(0, b);
  else b.updateTitleOrbit(0);
  window.__SPINDLE__ = {
    scene: r,
    camera: o,
    renderer: i,
    spider: C,
    spiderController: C,
    collisionWorld: f,
    focusPounce: S,
    focusSystem,
    puzzleSystem,
    silkSystem: y,
    grappleSystem: _,
    followCamera: b,
    hud: $,
    debugHud,
    world: g,
    walkables: g.walkables || [],
    tower: g,
    level: v,
    exterior: m,
    expansion: D,
    collectibles,
    audio: E,
    settingsStore: e,
    demoShell: q,
    GOAL_ELEVATION: GOAL_ELEVATION,
    getRunElapsedSec: () => x,
  };
  let tt = performance.now();
  function nt(X) {
    requestAnimationFrame(nt);
    const Z = Math.min(0.05, Math.max(0.001, (X - tt) / 1e3));
    tt = X;
    const ot = q.state;
    const isActivePlay = ot === 'PLAYING' && !q.activeModal;
    _.setCrosshairVisible(isActivePlay);
    debugHud.setVisible(isActivePlay);
    if (ot === 'TITLE') {
      P += Z;
      f.stepGears(Z);
      g.update(Z);
      v.update(Z);
      if (typeof g.updateTitleCamera === 'function') g.updateTitleCamera(P, b);
      else b.updateTitleOrbit(P);
      E.update(Z, {
        timeScale: 1,
        focusActive: false,
        pendulumDist: 99,
        pendulumSpeed: 0,
      });
    } else if (ot === 'ENTRY_GLIDE') {
      f.stepGears(Z);
      g.update(Z);
      v.update(Z);
      const I = b.stepEntryGlide(Z);
      if (!N && b._entryElapsed >= 0.7) {
        N = true;
        $.setGameplayVisible(true);
      }
      const O = f.pendulumHazard;
      E.update(Z, {
        timeScale: 1,
        focusActive: false,
        pendulumDist: O.active ? C.pos.distanceTo(O.bob) : 99,
        pendulumSpeed: O.active ? O.bobVel.length() : 0,
      });
      const counts = collectibles.getCounts();
      $.update({
        elevation: C.pos.y,
        elapsedSec: 0,
        silkCount: y.activeCount,
        silkReady: y.isReady,
        swingReady: _.isReady,
        focusActive: false,
        clocksRestored: counts.clocksRestored,
        totalClocks: counts.totalClocks,
        sparksCollected: counts.sparksCollected,
        totalSparks: counts.totalSparks,
      });
      if (I) {
        collectibles.hideIntroBeacon();
        if (introObjectiveEl) introObjectiveEl.classList.add('is-hidden');
        q.completeEntryGlide();
        $.setGameplayVisible(true);
        $.setEnabled(true);
        if (!isGym && !e.getProgress().onboardingCompleted) {
          setOnboardingStep(1);
        }
      }
    } else if (ot === 'PLAYING') {
      const rawDt = Math.min(Z, 0.05);
      const effectiveScale = Math.min(S.timeScale, C.hangtimeTimeScale || 1);
      const I = rawDt * effectiveScale;
      x += rawDt;
      f.stepGears(I);
      g.update(I);
      v.update(I);
      m.update(I);
      D.update(I, C.pos);
      C.update(rawDt, I, $.input, b);
      puzzleSystem.update(I, C.pos, _);
      focusSystem.update(I, C.pos, puzzleSystem, o);
      R.update(rawDt);
      b.update(rawDt, C, S, $.isOrbiting);
      const O = f.pendulumHazard;
      E.update(Z, {
        timeScale: S.timeScale,
        focusActive: S.isActive,
        pendulumDist: O.active ? C.pos.distanceTo(O.bob) : 99,
        pendulumSpeed: O.active ? O.bobVel.length() : 0,
      });
      const counts = collectibles.getCounts();
      if (!isGym) {
        if (counts.sparksCollected > lastSparksCount) {
          lastSparksCount = counts.sparksCollected;
          wanderIdleSec = 0;
          if (btnSenseEl) btnSenseEl.classList.remove('is-hint-pulse');
        }
        if (onboardingStep === 2) {
          if (C.isSwinging || (C.pos.y >= 3.5 && Math.hypot(C.pos.x, C.pos.z) < 7.5)) {
            setOnboardingStep(3);
          }
        } else if (onboardingStep === 3) {
          if (counts.sparksCollected > 0 || counts.clocksRestored > 0) {
            setOnboardingStep(0);
            e.markOnboardingCompleted();
            showWorldToast('PLAZA READY', 'EXPLORE FREELY · TAP COMPASS ANYTIME', true, 2600);
          }
        } else if (counts.clocksRestored < counts.totalClocks) {
          wanderIdleSec += Z;
          if (wanderIdleSec >= 25 && btnSenseEl && !btnSenseEl.classList.contains('is-hint-pulse')) {
            btnSenseEl.classList.add('is-hint-pulse');
          }
        }
        const dName = collectibles.getDistrictAt(C.pos);
        if (dName !== currentDistrict) {
          if (dName === pendingDistrict) {
            pendingDistrictTimer += Z;
            if (pendingDistrictTimer >= 1.2) {
              currentDistrict = dName;
              pendingDistrictTimer = 0;
              showWorldToast('DISTRICT', dName.toUpperCase(), false, 2400);
            }
          } else {
            pendingDistrict = dName;
            pendingDistrictTimer = 0;
          }
        } else {
          pendingDistrict = currentDistrict;
          pendingDistrictTimer = 0;
        }
      }
      $.update({
        elevation: C.pos.y,
        elapsedSec: x,
        silkCount: y.activeCount,
        silkReady: y.isReady,
        swingReady: _.isReady,
        focusActive: S.isActive,
        isSprinting: C.isSprinting,
        rollComfort: b.rollComfortIntensity,
        clocksRestored: counts.clocksRestored,
        totalClocks: counts.totalClocks,
        sparksCollected: counts.sparksCollected,
        totalSparks: counts.totalSparks,
      });
    } else {
      if (ot !== 'PAUSED') {
        if (ot === 'VICTORY') {
          F += Z;
          f.stepGears(Z);
          g.update(Z);
          v.update(Z);
          m.update(Z);
          b.updateVictoryOrbit(Z, F, C.pos);
          E.update(Z, {
            timeScale: 1,
            focusActive: false,
            pendulumDist: 99,
            pendulumSpeed: 0,
          });
        }
      }
    }
    debugHud.update();
    if (u) {
      l.render();
    } else {
      i.render(r, o);
    }
  }
  requestAnimationFrame(nt);
}
bootstrap();
