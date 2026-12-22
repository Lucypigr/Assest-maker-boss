const B = BABYLON;
import { canvas } from "./art";
let engine: BABYLON.Engine,
  scene: BABYLON.Scene,
  cam: BABYLON.ArcRotateCamera,
  key: BABYLON.DirectionalLight;
export const stage = document.querySelector<HTMLCanvasElement>("#gl")!;
export function dispose() {
  contacts.clear();
  pinching = false;
  for (const h of skeletons) h.dispose();
  skeletons = [];
  original.clear();
  neutral = undefined;
  grid = undefined;
  pan = false;
  baking = false;
  displayRadius = 0;
  scene?.dispose();
}
// Keep the capture at least as large as the 1024 × 760 M00 reference viewport.
// Match that reference aspect for model inspection shots, independent of the inspector width.
let studio = false;
let captureRadius = 1,
  displayRadius = 0;
export function captureSize() {
  if (!displayRadius) displayRadius = cam.radius;
  cam.radius = captureRadius;
  const scale = studio
    ? 1
    : Math.max(
        1,
        engine.getRenderWidth() / 584,
        engine.getRenderHeight() / 426,
      );
  engine.setSize(Math.round(584 * scale), Math.round(426 * scale));
  render();
}
export function resize() {
  if (displayRadius) {
    cam.radius = displayRadius;
    displayRadius = 0;
  }
  if (engine && stage.clientWidth)
    engine.setSize(
      Math.round(
        stage.clientWidth * Math.min(devicePixelRatio, studio ? 1.15 : 1.5),
      ),
      Math.round(
        stage.clientHeight * Math.min(devicePixelRatio, studio ? 1.15 : 1.5),
      ),
    );
}
export function orbit() {
  cam.alpha += 0.012;
}
export function render() {
  if (scene && !scene.isDisposed) {
    ortho();
    scene.render();
  }
}
export function play(action: string, live: boolean) {
  for (let g of scene.animationGroups) {
    if (g.name !== action) g.stop();
    else if (live) g.play(true);
    else g.pause();
  }
}
export function angle(a: number) {
  cam.beta = scene.getMeshByName("floor") ? 1.24 : 1.39;
  cam.alpha = a + Math.PI / 2;
  render();
}
export function light(a: number) {
  key.direction = new B.Vector3(a, -1, -0.9).normalize();
  render();
}
export async function open(file?: Blob, maps?: HTMLCanvasElement[], kind = 1) {
  engine ??= new B.Engine(stage, true, {
    preserveDrawingBuffer: true,
    stencil: true,
  });
  studio = kind === 9;
  resize();
  dispose();
  scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0, 0, 0, 0);
  cam = new B.ArcRotateCamera("orbit", -1.34, 1.39, 4, B.Vector3.Zero(), scene);
  cam.attachControl(stage, false);
  cam.minZ = 0.01;
  cam.panningSensibility = 260;
  cam.wheelDeltaPercentage = 0.013;
  cam.pinchDeltaPercentage = 0.006;
  const hemi = new B.HemisphericLight("sky", new B.Vector3(0.2, 1, 0), scene);
  hemi.groundColor = new B.Color3(0.6, 0.56, 0.7);
  hemi.intensity = 1.42;
  key = new B.DirectionalLight("key", new B.Vector3(0.55, -0.69, -0.82), scene);
  key.intensity = 3.2;
  const rim = new B.DirectionalLight(
    "rim",
    new B.Vector3(-0.72, -0.29, 0.73),
    scene,
  );
  rim.diffuse = new B.Color3(0.56, 0.73, 1);
  rim.intensity = 4;
  if (file) {
    const url = URL.createObjectURL(file);
    try {
      await B.SceneLoader.ImportMeshAsync(
        "",
        "",
        url,
        scene,
        undefined,
        ".glb",
      );
    } finally {
      URL.revokeObjectURL(url);
    }
    scene.stopAllAnimations();
  } else if (maps) {
    const mat = new B.PBRMaterial("Surface", scene);
    const tex = (i: number) => {
      const t = new B.DynamicTexture("map", maps![i], scene, true);
      t.update();
      return t;
    };
    mat.albedoTexture = tex(0);
    mat.bumpTexture = tex(1);
    mat.invertNormalMapY = true;
    mat.metallic = 1;
    mat.roughness = 1;
    let packed = canvas(maps[0].width),
      ctx = packed.getContext("2d")!,
      d = maps.map((m) =>
        m.getContext("2d")!.getImageData(0, 0, m.width, m.height),
      );
    for (let i = 0; i < d[0].data.length; i += 4) {
      d[0].data[i + 1] = d[2].data[i];
      d[0].data[i + 2] = d[3].data[i];
    }
    ctx.putImageData(d[0], 0, 0);
    maps = [...maps, packed];
    mat.metallicTexture = tex(4);
    mat.useMetallnessFromMetallicTextureBlue = true;
    mat.useRoughnessFromMetallicTextureGreen = true;
    mat.useRoughnessFromMetallicTextureAlpha = false;
    const ball = B.MeshBuilder.CreateSphere(
      "sphere",
      { segments: 48, diameter: 2 },
      scene,
    );
    ball.material = mat;
  }
  const box = scene.getWorldExtends(),
    center = box.max.add(box.min).scale(0.5),
    size = box.max.subtract(box.min);
  const h = Math.max(size.y, size.x / engine.getAspectRatio(cam), size.z * 0.6);
  captureRadius = Math.max(size.y, size.x / (584 / 426), size.z * 0.6) * 1.59;
  cam.target = center;
  cam.radius = h * 1.59;
  cam.lowerRadiusLimit = h * 0.37;
  cam.upperRadiusLimit = h * 4;
  if (kind === 2) {
    cam.beta = 1.24;
    cam.alpha = -1.02;
    const shadow = new B.ShadowGenerator(512, key);
    key.position.set(-5, 9, 6);
    shadow.bias = 0.001;
    shadow.usePoissonSampling = true;
    for (let m of scene.meshes) {
      shadow.addShadowCaster(m, false);
      m.receiveShadows = true;
    }
    const ground = B.MeshBuilder.CreateGround(
      "floor",
      { width: 14, height: 12 },
      scene,
    );
    ground.position.y = -0.19;
    ground.receiveShadows = true;
    let mat = new B.StandardMaterial("stone", scene);
    mat.diffuseColor = new B.Color3(0.09, 0.09, 0.13);
    mat.specularColor = B.Color3.Black();
    ground.material = mat;
  }
  await scene.whenReadyAsync();
  render();
  return {
    materials: scene.materials.filter(
      (m) => m.name !== "floor" && m.name !== "stone",
    ).length,
    triangles: scene.meshes.reduce(
      (n, m) => n + (m.name === "floor" ? 0 : m.getTotalIndices() / 3),
      0,
    ),
  };
}
export const actions = ["Idle", "Walk", "Attack"];
export async function bake(
  n: number,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const sheet = canvas(n * 8, n * 12),
    ctx = sheet.getContext("2d", { willReadFrequently: true })!;
  baking = true;
  engine.setSize(n, n);
  cam.mode = B.Camera.ORTHOGRAPHIC_CAMERA;
  cam.target.set(0, 0.92, 0);
  cam.orthoLeft = -1.45;
  cam.orthoRight = 1.45;
  cam.orthoTop = 1.45;
  cam.orthoBottom = -1.45;
  cam.beta = n === 192 ? Math.acos(1 / Math.sqrt(3)) : 1.34;
  cam.detachControl();
  for (let j = 0; j < 3; j++) {
    const g = scene.animationGroups.find((g) => g.name === actions[j])!;
    g.start(true);
    g.pause();
    for (let d = 0; d < 4; d++) {
      cam.alpha =
        Math.PI / 2 + (d * Math.PI) / 2 + (n === 192 ? Math.PI / 4 : 0);
      progress(actions[j] + " · " + (d + 1) + "/4");
      for (let i = 0; i < 8; i++) {
        signal.throwIfAborted();
        g.goToFrame(g.from + ((g.to - g.from) * i) / 8);
        render();
        ctx.drawImage(stage, i * n, (j * 4 + d) * n, n, n);
        if (i % 4 === 0) await new Promise((ok) => setTimeout(ok, 0));
      }
    }
    g.stop();
  }
  if (n === 64) {
    let img = ctx.getImageData(0, 0, sheet.width, sheet.height),
      a = img.data;
    for (let i = 0; i < a.length; i += 4) {
      a[i + 3] = a[i + 3] < 126 ? 0 : 255;
      for (let k = 0; k < 3; k++) a[i + k] = Math.round(a[i + k] / 24) * 24;
    }
    ctx.putImageData(img, 0, 0);
  }
  return sheet;
}
let grid: BABYLON.LinesMesh | undefined;
let skeletons: BABYLON.Debug.SkeletonViewer[] = [];
export function info() {
  return {
    bones: scene.skeletons.reduce((n, s) => n + s.bones.length, 0),
    clips: scene.animationGroups.map((g) => g.name),
    skeleton: scene.skeletons.length > 0,
  };
}
export function view(which: string) {
  if (which === "頂視") {
    cam.alpha = Math.PI / 2;
    cam.beta = 0.001;
  }
  if (which === "正交") {
    cam.mode =
      cam.mode === B.Camera.ORTHOGRAPHIC_CAMERA
        ? B.Camera.PERSPECTIVE_CAMERA
        : B.Camera.ORTHOGRAPHIC_CAMERA;
  }
  if (which === "網格") {
    if (grid) {
      grid.setEnabled(!grid.isEnabled());
    } else {
      const lines = [],
        r = cam.radius * 0.62,
        y = scene.getWorldExtends().min.y - 0.001;
      for (let i = -10; i <= 10; i++) {
        const n = (i * r) / 10;
        lines.push(
          [new B.Vector3(-r, y, n), new B.Vector3(r, y, n)],
          [new B.Vector3(n, y, -r), new B.Vector3(n, y, r)],
        );
      }
      grid = B.MeshBuilder.CreateLineSystem("grid", { lines }, scene);
      grid.color = new B.Color3(0.31, 0.39, 0.49);
      grid.alpha = 0.6;
      grid.isPickable = false;
    }
  }
  if (which === "線框") scene.forceWireframe = !scene.forceWireframe;
  if (which === "骨架") {
    if (!skeletons.length)
      for (const sk of scene.skeletons) {
        const mesh = scene.meshes.find((m) => m.skeleton === sk);
        if (mesh) {
          const helper = new B.Debug.SkeletonViewer(sk, mesh, scene, true, 3, {
            returnToRest: false,
          });
          helper.isEnabled = true;
          skeletons.push(helper);
        }
      }
    else for (const h of skeletons) h.isEnabled = !h.isEnabled;
  }
  if (which === "材質") {
    if (original.size) {
      for (const [mesh, m] of original) mesh.material = m;
      original.clear();
    } else {
      neutral ??= new B.StandardMaterial("Inspection", scene);
      neutral.diffuseColor = studio
        ? new B.Color3(0.135, 0.145, 0.16)
        : new B.Color3(0.48, 0.5, 0.53);
      if (studio) neutral.specularColor = new B.Color3(0.05, 0.05, 0.05);
      for (const mesh of scene.meshes)
        if (mesh.material && mesh !== grid && mesh.name !== "floor") {
          original.set(mesh, mesh.material);
          mesh.material = neutral;
        }
    }
  }
  if (which === "平移") {
    pan = !pan;
    cam.detachControl();
    cam.attachControl(false, false, pan ? 0 : 2);
  }
  if (which === "補光") key.intensity = key.intensity === 3.2 ? 6 : 3.2;
  if (which === "放大") cam.radius *= 0.82;
  if (which === "縮小") cam.radius *= 1.2;
  render();
}
const original = new Map<BABYLON.AbstractMesh, BABYLON.Material>();
let neutral: BABYLON.StandardMaterial | undefined;
let pan = false,
  baking = false;
function ortho() {
  if (cam.mode === B.Camera.ORTHOGRAPHIC_CAMERA && !baking) {
    const h = cam.radius * Math.tan(cam.fov / 2),
      w = h * engine.getAspectRatio(cam);
    cam.orthoTop = h;
    cam.orthoBottom = -h;
    cam.orthoLeft = -w;
    cam.orthoRight = w;
  }
}

// Handle a two-finger pinch independently of Babylon's primary-pointer rotation.
// Ignore the remaining finger until release so it can't produce an orbit jump.
const contacts = new Map<number, PointerEvent>();
let pinching = false;
function distance() {
  const [a, b] = contacts.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
stage.addEventListener(
  "pointerdown",
  (e) => {
    if (!studio || e.pointerType !== "touch" || !scene || scene.isDisposed)
      return;
    contacts.set(e.pointerId, e);
    if (contacts.size > 1) {
      pinching = true;
      cam.inertialAlphaOffset =
        cam.inertialBetaOffset =
        cam.inertialRadiusOffset =
          0;
      e.stopImmediatePropagation();
    }
  },
  true,
);
stage.addEventListener(
  "pointermove",
  (e) => {
    if (!contacts.has(e.pointerId)) return;
    const d = contacts.size === 2 ? distance() : 0;
    contacts.set(e.pointerId, e);
    if (!pinching) return;
    e.stopImmediatePropagation();
    const next = contacts.size === 2 ? distance() : 0;
    if (d > 4 && next > 4) {
      cam.radius = Math.min(
        cam.upperRadiusLimit!,
        Math.max(cam.lowerRadiusLimit!, (cam.radius * d) / next),
      );
      render();
    }
  },
  true,
);
function release(e: PointerEvent) {
  if (!contacts.delete(e.pointerId)) return;
  if (!contacts.size) pinching = false;
}
for (const type of [
  "pointerup",
  "pointercancel",
  "lostpointercapture",
] as const)
  stage.addEventListener(type, release, true);
