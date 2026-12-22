const B = BABYLON;
import { canvas } from "./art";
let engine: BABYLON.Engine,
  scene: BABYLON.Scene,
  cam: BABYLON.ArcRotateCamera,
  key: BABYLON.DirectionalLight;
export const stage = document.querySelector<HTMLCanvasElement>("#gl")!;
export function dispose() {
  scene?.dispose();
}
export function resize() {
  if (engine && stage.clientWidth)
    engine.setSize(
      Math.round(stage.clientWidth * Math.min(devicePixelRatio, 1.5)),
      Math.round(stage.clientHeight * Math.min(devicePixelRatio, 1.5)),
    );
}
export function render() {
  if (scene && !scene.isDisposed) scene.render();
}
export function play(action: string, live: boolean) {
  for (let g of scene.animationGroups) {
    if (g.name !== action) g.stop();
    else if (live) g.play(true);
    else g.pause();
  }
}
export function angle(a: number) {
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
  resize();
  dispose();
  scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0, 0, 0, 0);
  cam = new B.ArcRotateCamera("orbit", -1.34, 1.39, 4, B.Vector3.Zero(), scene);
  cam.attachControl(stage, false);
  cam.minZ = 0.01;
  cam.panningSensibility = 0;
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
