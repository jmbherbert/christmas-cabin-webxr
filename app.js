import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

// ==============================================================================
// Christmas Log Cabin — Adaptive Quest 3 WebXR + Mobile AR (<model-viewer>) App
// ==============================================================================

const GLB_URL = './assets/christmas_cabin.glb';

// Exact 1:1 cabin coordinates in Three.js space (Blender X -> +X, Blender Z -> +Y, Blender Y -> -Z)
const BOOKMARKS = {
  yard:   { pos: new THREE.Vector3( 0.6, 0.00, 11.4), yaw: 0.05,  pitch:  0.04, label: 'Snowy Yard' },
  porch:  { pos: new THREE.Vector3( 0.0, 0.60,  4.1), yaw: 0.00,  pitch:  0.00, label: 'Front Porch' },
  hearth: { pos: new THREE.Vector3(-1.2, 0.62,  0.3), yaw: -1.48, pitch:  0.00, label: 'Cozy Hearth' },
  dining: { pos: new THREE.Vector3( 1.9, 0.62, -0.2), yaw:  1.56, pitch:  0.00, label: 'Dining & Kitchen' },
  loft:   { pos: new THREE.Vector3(-2.1, 3.12, -0.5), yaw: -1.52, pitch: -0.22, label: 'Sleeping Loft' },
};

const QUICK_JUMP_ORDER = ['yard', 'hearth', 'loft'];

// DOM Elements
const deviceBadge = document.getElementById('device-badge');
const btnModeXR = document.getElementById('btn-mode-xr');
const btnModeAR = document.getElementById('btn-mode-ar');
const xrStage = document.getElementById('xr-stage');
const arStage = document.getElementById('ar-stage');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingBar = document.getElementById('loading-bar');
const loadingStatus = document.getElementById('loading-status');
const btnEnterVR = document.getElementById('btn-enter-vr');
const btnDoor = document.getElementById('btn-door');
const btnHelp = document.getElementById('btn-help');
const btnCloseHelp = document.getElementById('btn-close-help');
const helpModal = document.getElementById('help-modal');
const modelViewer = document.getElementById('cabin-model-viewer');
const btnArTabletop = document.getElementById('btn-ar-tabletop');
const btnArFullscale = document.getElementById('btn-ar-fullscale');

// Global App State
let activeMode = 'xr';
let vrSupported = false;
let xrInitialized = false;
let currentSession = null;

// Three.js Globals
let renderer, scene, camera, cameraRig, clock;
let doorHinge = null;
let fireplaceFlames = null;
let chimneySmoke = null;
let fireLightCore = null;
let indoorTreeLight = null;
let snowPoints = null;
let snowGeo = null;
let snowVelocities = null;

// Door state
let doorManualOverride = null; // null = auto proximity, true = forced open, false = forced closed
let doorCurrentAngle = 0.0;
const DOOR_OPEN_RAD = THREE.MathUtils.degToRad(104);

// Desktop / Mobile-3D navigation state
const EYE_HEIGHT = 1.65;
let lookYaw = BOOKMARKS.yard.yaw;
let lookPitch = BOOKMARKS.yard.pitch;
let isDragging = false;
let lastPtrX = 0;
let lastPtrY = 0;
const keys = {};

// VR Locomotion & Teleport State
let controllerL = null;
let controllerR = null;
let teleportCurve = null;
let teleportReticle = null;
let isAimingTeleport = false;
let teleportTargetPos = new THREE.Vector3();
let teleportValid = false;
let snapTurnReady = true;
let quickJumpIdx = 0;
let prevBtnX = false;

// Reusable vectors
const _vFwd = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vMove = new THREE.Vector3();
const _vCamWorld = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _rayMat = new THREE.Matrix4();

// ==============================================================================
// 1. Smart Capability Detection (Quest 3 VR vs Mobile AR vs Desktop 3D)
// ==============================================================================
function isMobilePhone() {
  const ua = navigator.userAgent || '';
  const isQuest = /OculusBrowser|Quest|Meta Quest/i.test(ua);
  if (isQuest) return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

async function detectAndBoot() {
  const params = new URLSearchParams(window.location.search);
  const forcedMode = params.get('mode');

  if ('xr' in navigator && navigator.xr) {
    try {
      vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch (_) {
      vrSupported = false;
    }
  }

  const mobile = isMobilePhone();

  if (vrSupported) {
    deviceBadge.textContent = 'WebXR Headset Ready — Full-Size 1:1 VR';
    btnEnterVR.textContent = '🥽 Enter Full-Size VR (Quest 3)';
    btnEnterVR.disabled = false;
  } else if (mobile) {
    deviceBadge.textContent = 'Mobile AR Ready (<model-viewer>)';
    btnEnterVR.textContent = 'WebXR Headset Required for VR';
    btnEnterVR.disabled = true;
  } else {
    deviceBadge.textContent = 'Desktop 3D Walk-Around • Open on Quest 3 for VR or Phone for AR';
    btnEnterVR.textContent = 'Open on Quest 3 for Immersive VR';
    btnEnterVR.disabled = true;
  }

  // Decide initial mode cleanly
  if (forcedMode === 'ar' || (!vrSupported && mobile && forcedMode !== 'vr')) {
    switchMode('ar');
  } else {
    switchMode('xr');
  }
}

function switchMode(mode) {
  activeMode = mode;
  const isAR = mode === 'ar';

  xrStage.classList.toggle('active', !isAR);
  arStage.classList.toggle('active', isAR);
  btnModeXR.classList.toggle('active', !isAR);
  btnModeAR.classList.toggle('active', isAR);
  btnModeXR.setAttribute('aria-selected', String(!isAR));
  btnModeAR.setAttribute('aria-selected', String(isAR));

  if (isAR) {
    loadingOverlay.classList.add('hidden');
  } else if (!xrInitialized) {
    initThreeWebXR();
  }
}

// ==============================================================================
// 2. Ground Height & Soft Cabin Collision (Yard, Bridge, Porch Steps, Loft!)
// ==============================================================================
function getGroundY(x, z, currentY) {
  // Sleeping Loft deck (X in [-4.05, -1.48], Z in [-2.85, +2.45]) when already elevated above 2.1m!
  if (currentY > 2.1 && x >= -4.05 && x <= -1.42 && z >= -2.85 && z <= 2.45) {
    return 3.12;
  }

  // Main Cabin Interior Floor (X in [-4.05, +4.05], Z in [-2.85, +2.55])
  if (x >= -4.05 && x <= 4.05 && z >= -2.85 && z <= 2.55) {
    return 0.62;
  }

  // Front Porch Deck (X in [-4.05, +4.05], Z in [2.55, 4.55])
  if (x >= -4.05 && x <= 4.05 && z > 2.55 && z <= 4.62) {
    return 0.60;
  }

  // Centered 4 Wooden Porch Steps (X in [-1.25, +1.25], Z in [4.62, 5.85])
  if (x >= -1.25 && x <= 1.25 && z > 4.62 && z <= 5.88) {
    const t = 1.0 - (z - 4.62) / (5.88 - 4.62);
    return Math.max(0.0, Math.min(0.60, t * 0.60));
  }

  // Rustic Arched Wooden Footbridge (X in [-3.55, -1.35], Z in [7.7, 11.7])
  if (x >= -3.6 && x <= -1.3 && z >= 7.7 && z <= 11.7) {
    const u = (z - 7.7) / 4.0;
    return 0.50 * Math.sin(u * Math.PI);
  }

  // Snowy Yard Clearing (gentle flat ground)
  return 0.0;
}

function resolveMovementCollision(oldPos, newPos, currentY) {
  // Keep user inside the scenic 17.5m snowy clearing
  const distFromCenter = Math.hypot(newPos.x, newPos.z - 2.5);
  if (distFromCenter > 17.2) {
    const s = 17.2 / distFromCenter;
    newPos.x *= s;
    newPos.z = 2.5 + (newPos.z - 2.5) * s;
  }

  // If up on Sleeping Loft, keep safely within loft deck railing
  if (currentY > 2.1) {
    newPos.x = Math.max(-3.82, Math.min(-1.68, newPos.x));
    newPos.z = Math.max(-2.55, Math.min(2.18, newPos.z));
    return newPos;
  }

  const wasInside = oldPos.x > -4.05 && oldPos.x < 4.05 && oldPos.z > -2.85 && oldPos.z < 2.58;
  const nowInside = newPos.x > -4.05 && newPos.x < 4.05 && newPos.z > -2.85 && newPos.z < 2.58;

  // Front doorway pass-through check (X in [-0.46, +0.46], Z crossing 2.58 when door is open!)
  const inDoorwayX = Math.abs(newPos.x) < 0.48;
  const crossingFrontWall = (oldPos.z >= 2.58 && newPos.z < 2.58) || (oldPos.z < 2.58 && newPos.z >= 2.58);

  if (wasInside !== nowInside) {
    if (crossingFrontWall && inDoorwayX && doorCurrentAngle > 0.55) {
      // Smoothly walk right through the open Green Front Door!
      return newPos;
    }
    // Otherwise slide gently along the cabin log wall
    if (wasInside) {
      newPos.x = Math.max(-3.82, Math.min(3.18, newPos.x));
      newPos.z = Math.max(-2.62, Math.min(2.35, newPos.z));
    } else {
      // Stay outside the cabin walls
      if (Math.abs(oldPos.x) < 4.35 && oldPos.z >= 2.58) {
        newPos.z = Math.max(2.85, newPos.z);
      } else {
        newPos.x = oldPos.x;
        newPos.z = oldPos.z;
      }
    }
  } else if (wasInside) {
    // Keep clear of East stone fireplace breast (X > 3.22 near Z in [-1.1, +0.7])
    if (newPos.x > 3.12 && newPos.z > -1.25 && newPos.z < 0.85) {
      newPos.x = 3.12;
    }
  }

  return newPos;
}

// ==============================================================================
// 3. Twilight Sky Dome, Starfield, Crescent Moon & Live GPU Snowfall
// ==============================================================================
function buildTwilightEnvironment(scene) {
  // Subtle alpine winter twilight fog
  scene.fog = new THREE.FogExp2(0x16243d, 0.011);

  // Gradient twilight sky dome (deep navy zenith -> frosty alpine blue horizon)
  const skyGeo = new THREE.SphereGeometry(130, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor:    { value: new THREE.Color(0x091326) },
      midColor:    { value: new THREE.Color(0x1b3054) },
      horizonColor:{ value: new THREE.Color(0x3a547d) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.28, h));
        col = mix(col, topColor, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Distant snowy outer ground skirt blending seamlessly into twilight fog
  const skirtGeo = new THREE.RingGeometry(17.5, 115, 48);
  skirtGeo.rotateX(-Math.PI * 0.5);
  const skirtMat = new THREE.MeshLambertMaterial({ color: 0xb8cae2 });
  const skirt = new THREE.Mesh(skirtGeo, skirtMat);
  skirt.position.set(0, -0.42, 2.5);
  scene.add(skirt);

  // Low-poly alpine mountain silhouette ring around horizon (~180 tris!)
  const mtnGeo = new THREE.CylinderGeometry(86, 98, 32, 36, 1, true);
  const posAttr = mtnGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y > 0) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const ang = Math.atan2(z, x);
      const peak = 10 + 11 * Math.abs(Math.sin(ang * 3.5 + 0.6)) + 7 * Math.sin(ang * 7.0);
      posAttr.setY(i, peak);
    } else {
      posAttr.setY(i, -4);
    }
  }
  mtnGeo.computeVertexNormals();
  const mtnMat = new THREE.MeshLambertMaterial({ color: 0x263b5e, side: THREE.BackSide });
  const mtnRing = new THREE.Mesh(mtnGeo, mtnMat);
  mtnRing.position.set(0, 6, 0);
  scene.add(mtnRing);

  // Crisp twinkling winter stars
  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.18 + Math.random() * 0.82);
    const r = 112;
    starPos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xeaf3ff, size: 0.65, transparent: true, opacity: 0.85, fog: false });
  scene.add(new THREE.Points(starGeo, starMat));

  // Glowing Crescent Moon high above the cabin ridge
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-14, 38, -72);
  const moonMesh = new THREE.Mesh(
    new THREE.CircleGeometry(3.1, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false })
  );
  const moonCut = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x162745, fog: false })
  );
  moonCut.position.set(1.15, 0.35, 0.08);
  moonGroup.add(moonMesh, moonCut);
  scene.add(moonGroup);

  // Live GPU Outdoor Snowfall (1,100 soft radial flakes, strictly skipping the cabin interior!)
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 32;
  flakeCanvas.height = 32;
  const ctx = flakeCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.5, 'rgba(235,245,255,0.65)');
  grad.addColorStop(1, 'rgba(220,238,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const flakeTex = new THREE.CanvasTexture(flakeCanvas);

  const count = 1100;
  const positions = new Float32Array(count * 3);
  snowVelocities = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let x, y, z;
    do {
      x = (Math.random() - 0.5) * 34;
      y = Math.random() * 14.5 + 0.3;
      z = (Math.random() - 0.5) * 34 + 2.0;
    } while (Math.abs(x) < 4.55 && z > -3.2 && z < 3.0 && y < 6.4);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    snowVelocities[i] = 0.55 + Math.random() * 0.55;
  }
  snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: flakeTex,
    size: 0.14,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);
}

// ==============================================================================
// 4. Quest 3-Optimized Scene Lighting
// ==============================================================================
function buildSceneLighting(scene) {
  // Cool blue-white winter twilight hemisphere + crisp moonlight key
  const hemi = new THREE.HemisphereLight(0x8eb8f0, 0x26324a, 1.05);
  scene.add(hemi);

  const moonDir = new THREE.DirectionalLight(0xc6ddff, 1.25);
  moonDir.position.set(-12, 26, 18);
  scene.add(moonDir);

  // Warm hearth firelight inside cabin (flickers live!)
  fireLightCore = new THREE.PointLight(0xff7824, 11.5, 11.5, 1.5);
  fireLightCore.position.set(3.05, 1.32, -0.20);
  scene.add(fireLightCore);

  // Warm chandelier & great room ceiling light
  const chandLight = new THREE.PointLight(0xffb862, 9.5, 13.0, 1.4);
  chandLight.position.set(1.25, 3.85, -0.20);
  scene.add(chandLight);

  // West dining nook, kitchenette & sleeping loft warm fill
  const westLight = new THREE.PointLight(0xffb45c, 7.2, 11.0, 1.5);
  westLight.position.set(-2.35, 2.55, 0.05);
  scene.add(westLight);

  // Indoor Christmas tree twinkle accent
  indoorTreeLight = new THREE.PointLight(0xffca6e, 3.8, 6.5, 1.6);
  indoorTreeLight.position.set(2.55, 1.85, -1.75);
  scene.add(indoorTreeLight);

  // Welcoming front porch carriage lantern glow + outdoor tree glow
  const porchLight = new THREE.PointLight(0xffae4a, 7.5, 10.5, 1.5);
  porchLight.position.set(0.0, 2.25, 3.35);
  scene.add(porchLight);

  const outdoorTreeLight = new THREE.PointLight(0xffc05c, 8.5, 12.0, 1.5);
  outdoorTreeLight.position.set(-7.1, 2.8, 5.8);
  scene.add(outdoorTreeLight);
}

// ==============================================================================
// 5. Quest 3 WebXR Controllers & Parabolic Teleport Arc
// ==============================================================================
function setupXRControllers() {
  const modelFactory = new XRControllerModelFactory();

  const makeRay = (color) => {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -3.5),
    ]);
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.65 }));
  };

  controllerL = renderer.xr.getController(0);
  controllerR = renderer.xr.getController(1);
  cameraRig.add(controllerL, controllerR);

  controllerL.add(makeRay(0x88ccff));
  controllerR.add(makeRay(0xffcc66));

  const gripL = renderer.xr.getControllerGrip(0);
  gripL.add(modelFactory.createControllerModel(gripL));
  const gripR = renderer.xr.getControllerGrip(1);
  gripR.add(modelFactory.createControllerModel(gripR));
  cameraRig.add(gripL, gripR);

  // Right Trigger / Select -> Hold to aim glowing parabolic teleport arc, release to teleport!
  controllerR.addEventListener('selectstart', () => {
    isAimingTeleport = true;
    teleportCurve.visible = true;
  });
  controllerR.addEventListener('selectend', () => {
    if (isAimingTeleport && teleportValid) {
      cameraRig.position.copy(teleportTargetPos);
    }
    isAimingTeleport = false;
    teleportCurve.visible = false;
    teleportReticle.visible = false;
  });

  // Left Trigger -> Toggle front door manually anytime!
  controllerL.addEventListener('selectstart', () => {
    toggleDoorManual();
  });

  // Glowing golden parabolic teleport arc & ring reticle
  const arcPts = new Array(24).fill(0).map(() => new THREE.Vector3());
  const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
  const arcMat = new THREE.LineBasicMaterial({ color: 0xffcf6b, linewidth: 2 });
  teleportCurve = new THREE.Line(arcGeo, arcMat);
  teleportCurve.visible = false;
  teleportCurve.frustumCulled = false;
  scene.add(teleportCurve);

  const retGeo = new THREE.RingGeometry(0.18, 0.27, 28);
  retGeo.rotateX(-Math.PI * 0.5);
  const retMat = new THREE.MeshBasicMaterial({ color: 0xffcf6b, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  teleportReticle = new THREE.Mesh(retGeo, retMat);
  teleportReticle.visible = false;
  scene.add(teleportReticle);
}

function updateTeleportArc() {
  if (!isAimingTeleport || !controllerR) return;

  _rayMat.identity().extractRotation(controllerR.matrixWorld);
  _rayOrigin.setFromMatrixPosition(controllerR.matrixWorld);
  _rayDir.set(0, 0, -1).applyMatrix4(_rayMat).normalize();

  const speed = 7.8;
  const grav = -9.8;
  const vx = _rayDir.x * speed;
  const vy = _rayDir.y * speed;
  const vz = _rayDir.z * speed;

  const posAttr = teleportCurve.geometry.attributes.position;
  teleportValid = false;
  let hitPt = null;

  for (let i = 0; i < 24; i++) {
    const t = i * 0.068;
    const px = _rayOrigin.x + vx * t;
    const py = _rayOrigin.y + vy * t + 0.5 * grav * t * t;
    const pz = _rayOrigin.z + vz * t;

    if (!hitPt) {
      // Check loft landing first if ray descends onto the loft deck (Y ≈ 3.12)
      const isOverLoft = px >= -3.85 && px <= -1.62 && pz >= -2.55 && pz <= 2.20;
      const groundH = (isOverLoft && py >= 2.85 && py <= 3.55 && vy + grav * t < 0)
        ? 3.12
        : getGroundY(px, pz, 0.0);

      if (py <= groundH + 0.04) {
        const clampedX = Math.max(-16.5, Math.min(16.5, px));
        const clampedZ = Math.max(-14.0, Math.min(18.5, pz));
        hitPt = new THREE.Vector3(clampedX, groundH, clampedZ);
        teleportTargetPos.copy(hitPt);
        teleportValid = true;
      }
    }

    const pOut = hitPt || new THREE.Vector3(px, py, pz);
    posAttr.setXYZ(i, pOut.x, pOut.y, pOut.z);
  }
  posAttr.needsUpdate = true;

  teleportReticle.visible = teleportValid;
  if (teleportValid) {
    teleportReticle.position.set(teleportTargetPos.x, teleportTargetPos.y + 0.03, teleportTargetPos.z);
  }
}

function updateVRLocomotion(dt) {
  const session = renderer.xr.getSession();
  if (!session) return;

  for (const src of session.inputSources) {
    if (!src.gamepad) continue;
    const axes = src.gamepad.axes;
    const buttons = src.gamepad.buttons;

    // Quest 3 thumbsticks are axes[2] (X) and axes[3] (Y)
    const sx = axes.length >= 4 ? axes[2] : (axes[0] || 0);
    const sy = axes.length >= 4 ? axes[3] : (axes[1] || 0);

    if (src.handedness === 'left') {
      // Smooth head-oriented walking
      if (Math.hypot(sx, sy) > 0.14) {
        const xrCam = renderer.xr.getCamera();
        xrCam.getWorldDirection(_vFwd);
        _vFwd.y = 0;
        _vFwd.normalize();
        _vRight.crossVectors(_vFwd, THREE.Object3D.DEFAULT_UP).normalize();

        const speed = 2.65 * dt;
        _vMove.copy(_vFwd).multiplyScalar(-sy * speed).addScaledVector(_vRight, sx * speed);

        const oldPos = cameraRig.position.clone();
        const nextPos = oldPos.clone().add(_vMove);
        resolveMovementCollision(oldPos, nextPos, oldPos.y);
        nextPos.y = THREE.MathUtils.lerp(oldPos.y, getGroundY(nextPos.x, nextPos.z, oldPos.y), Math.min(1, dt * 10));
        cameraRig.position.copy(nextPos);
      }

      // Left X/Y button (buttons[4] or [5]) -> Quick jump Yard -> Hearth -> Loft!
      const btnX = Boolean((buttons[4] && buttons[4].pressed) || (buttons[5] && buttons[5].pressed));
      if (btnX && !prevBtnX) {
        quickJumpIdx = (quickJumpIdx + 1) % QUICK_JUMP_ORDER.length;
        jumpToBookmark(QUICK_JUMP_ORDER[quickJumpIdx]);
      }
      prevBtnX = btnX;
    } else if (src.handedness === 'right') {
      // Comfort 30-degree snap turn
      if (Math.abs(sx) > 0.65 && snapTurnReady) {
        cameraRig.rotation.y -= Math.sign(sx) * THREE.MathUtils.degToRad(30);
        snapTurnReady = false;
      } else if (Math.abs(sx) < 0.25) {
        snapTurnReady = true;
      }
    }
  }
}

// ==============================================================================
// 6. Initialize Three.js WebXR Engine & Load Optimized GLB
// ==============================================================================
function initThreeWebXR() {
  xrInitialized = true;
  const container = document.getElementById('three-container');
  clock = new THREE.Clock();

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.08, 220);
  camera.position.set(0, EYE_HEIGHT, 0);

  cameraRig = new THREE.Group();
  cameraRig.position.copy(BOOKMARKS.yard.pos);
  cameraRig.add(camera);
  scene.add(cameraRig);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.xr.enabled = true;
  if (renderer.xr.setFoveation) {
    renderer.xr.setFoveation(0.5); // Quest 3 fixed foveated rendering for crisp 72/90fps!
  }
  container.appendChild(renderer.domElement);

  buildTwilightEnvironment(scene);
  buildSceneLighting(scene);
  setupXRControllers();

  // Load Draco-compressed GLB
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader();
  loader.setDRACOLoader(dracoLoader);

  loader.load(
    GLB_URL,
    (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if (obj.name === 'Front_Door_Hinge') doorHinge = obj;
        if (obj.name === 'Fireplace_Flames') fireplaceFlames = obj;
        if (obj.name === 'Chimney_Woodsmoke') chimneySmoke = obj;
        if (obj.isMesh && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            // Ensure alpha-masked spruce frond cards render cleanly double-sided!
            if (m.name && m.name.includes('Spruce')) {
              m.alphaTest = 0.42;
              m.transparent = false;
              m.side = THREE.DoubleSide;
            }
          }
        }
      });
      scene.add(root);
      loadingBar.style.width = '100%';
      loadingStatus.textContent = 'Welcome to the Cabin!';
      setTimeout(() => loadingOverlay.classList.add('hidden'), 260);
    },
    (xhr) => {
      if (xhr.total > 0) {
        const pct = Math.min(96, Math.round((xhr.loaded / xhr.total) * 100));
        loadingBar.style.width = `${pct}%`;
        loadingStatus.textContent = `Loading 3D Cabin… ${pct}%`;
      }
    },
    (err) => {
      console.error('GLB load failed:', err);
      loadingStatus.textContent = 'Could not load 3D scene — please refresh.';
    }
  );

  // Desktop / Touch 3D Input
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => {
    isDragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  });
  window.addEventListener('pointerup', () => { isDragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!isDragging || renderer.xr.isPresenting) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    lookYaw -= dx * 0.0042;
    lookPitch = Math.max(-1.15, Math.min(1.15, lookPitch - dy * 0.0038));
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyE') toggleDoorManual();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  renderer.setAnimationLoop(renderLoop);
}

function jumpToBookmark(key) {
  const b = BOOKMARKS[key];
  if (!b || !cameraRig) return;
  cameraRig.position.copy(b.pos);
  if (renderer && renderer.xr.isPresenting) {
    cameraRig.rotation.y = b.yaw;
  } else {
    lookYaw = b.yaw;
    lookPitch = b.pitch;
  }
  // Open front door automatically if jumping to porch
  if (key === 'porch') {
    doorManualOverride = true;
    updateDoorButtonUI();
  }
}

function toggleDoorManual() {
  const currentlyOpen = doorCurrentAngle > 0.5;
  doorManualOverride = !currentlyOpen;
  updateDoorButtonUI();
}

function updateDoorButtonUI() {
  const open = doorCurrentAngle > 0.5 || doorManualOverride === true;
  btnDoor.textContent = open ? 'Door: Open' : 'Door: Closed';
}

// ==============================================================================
// 7. Real-Time Frame Loop (72/90Hz Quest 3 Stereo + Desktop 60Hz)
// ==============================================================================
function renderLoop() {
  if (activeMode !== 'xr' && !renderer.xr.isPresenting) return;

  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  if (renderer.xr.isPresenting) {
    // True 1:1 VR eye height comes from headset tracking directly!
    camera.position.y = 0;
    updateVRLocomotion(dt);
    updateTeleportArc();
  } else {
    // Desktop / Non-VR Walk-Around
    camera.position.y = EYE_HEIGHT;
    camera.rotation.order = 'YXZ';
    camera.rotation.y = lookYaw;
    camera.rotation.x = lookPitch;
    cameraRig.rotation.y = 0;

    const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const str = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (fwd !== 0 || str !== 0) {
      _vFwd.set(-Math.sin(lookYaw), 0, -Math.cos(lookYaw));
      _vRight.set(Math.cos(lookYaw), 0, -Math.sin(lookYaw));
      const spd = (keys.ShiftLeft ? 5.0 : 3.0) * dt;
      _vMove.copy(_vFwd).multiplyScalar(fwd * spd).addScaledVector(_vRight, str * spd);

      const oldPos = cameraRig.position.clone();
      const nextPos = oldPos.clone().add(_vMove);
      resolveMovementCollision(oldPos, nextPos, oldPos.y);
      nextPos.y = THREE.MathUtils.lerp(oldPos.y, getGroundY(nextPos.x, nextPos.z, oldPos.y), Math.min(1, dt * 10));
      cameraRig.position.copy(nextPos);
    }
  }

  // Auto-open Front Green Door when user approaches within 2.4m (unless manually closed)
  if (doorHinge) {
    camera.getWorldPosition(_vCamWorld);
    const doorDist = Math.hypot(_vCamWorld.x - 0.0, _vCamWorld.z - 2.62);
    let wantOpen = doorDist < 2.35 && _vCamWorld.y < 2.6;
    if (doorManualOverride !== null) {
      wantOpen = doorManualOverride;
      // Clear manual override once user walks far away
      if (doorDist > 5.5) doorManualOverride = null;
    }
    const targetAng = wantOpen ? DOOR_OPEN_RAD : 0.0;
    doorCurrentAngle = THREE.MathUtils.lerp(doorCurrentAngle, targetAng, Math.min(1, dt * 4.5));
    doorHinge.rotation.y = doorCurrentAngle;
    if (Math.abs(targetAng - doorCurrentAngle) > 0.05) {
      updateDoorButtonUI();
    }
  }

  // Flickering Hearth Fire & Dancing Firelight
  const flick = 0.55 * Math.sin(t * 9.5) + 0.30 * Math.sin(t * 17.2 + 1.1) + 0.15 * Math.cos(t * 25.0);
  if (fireLightCore) {
    fireLightCore.intensity = 11.5 + 2.2 * flick;
  }
  if (indoorTreeLight) {
    indoorTreeLight.intensity = 3.8 + 0.45 * Math.sin(t * 3.2);
  }
  if (fireplaceFlames) {
    fireplaceFlames.scale.y = 1.0 + 0.10 * flick;
  }
  if (chimneySmoke) {
    chimneySmoke.position.x = 0.06 * Math.sin(t * 0.9);
    chimneySmoke.scale.y = 1.0 + 0.04 * Math.sin(t * 1.4);
  }

  // Gentle outdoor drifting snow (strictly bypassing cabin interior!)
  if (snowGeo) {
    const arr = snowGeo.attributes.position.array;
    const count = arr.length / 3;
    const windX = Math.sin(t * 0.45) * 0.28 * dt;
    for (let i = 0; i < count; i++) {
      let x = arr[i * 3] + windX;
      let y = arr[i * 3 + 1] - snowVelocities[i] * dt;
      let z = arr[i * 3 + 2];
      // Respawn cleanly at top if hitting ground or entering cabin roof footprint
      if (y < 0.15 || (Math.abs(x) < 4.55 && z > -3.2 && z < 3.0 && y < 6.4)) {
        y = 13.5 + Math.random() * 2.0;
        x = (Math.random() - 0.5) * 34;
        z = (Math.random() - 0.5) * 34 + 2.0;
      }
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  renderer.render(scene, camera);
}

// ==============================================================================
// 8. UI Event Wiring (WebXR Session, Mode Toggle, AR Scale & Bookmarks)
// ==============================================================================
btnEnterVR.addEventListener('click', async () => {
  if (!vrSupported || !renderer) return;
  if (currentSession) {
    await currentSession.end();
    return;
  }
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
    currentSession = session;
    session.addEventListener('end', () => {
      currentSession = null;
      btnEnterVR.textContent = '🥽 Enter Full-Size VR (Quest 3)';
    });
    await renderer.xr.setSession(session);
    btnEnterVR.textContent = 'Exit VR Session';
  } catch (err) {
    console.error('Could not start WebXR session:', err);
  }
});

btnModeXR.addEventListener('click', () => switchMode('xr'));
btnModeAR.addEventListener('click', () => switchMode('ar'));
btnDoor.addEventListener('click', toggleDoorManual);
btnHelp.addEventListener('click', () => helpModal.classList.remove('hidden'));
btnCloseHelp.addEventListener('click', () => helpModal.classList.add('hidden'));
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) helpModal.classList.add('hidden');
});

document.querySelectorAll('.bookmark-bar .chip[data-spot]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.bookmark-bar .chip[data-spot]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    jumpToBookmark(btn.dataset.spot);
  });
});

// <model-viewer> AR Scale toggle (Tabletop pinch-zoom vs Fixed 1:1 full size!)
btnArTabletop.addEventListener('click', () => {
  modelViewer.setAttribute('ar-scale', 'auto');
  btnArTabletop.classList.add('active');
  btnArFullscale.classList.remove('active');
});
btnArFullscale.addEventListener('click', () => {
  modelViewer.setAttribute('ar-scale', 'fixed');
  btnArFullscale.classList.add('active');
  btnArTabletop.classList.remove('active');
});

// Boot!
detectAndBoot();
