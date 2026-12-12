import * as THREE from "three";
import { PlanarReflection } from "@/ocean/engine/PlanarReflection.js";
import { PostFX } from "@/ocean/engine/PostFX.js";
import { FloaterShadow } from "@/ocean/scene/floaterShadow.js";
import { islandHeight, setIslandShape } from "@/ocean/scene/islandHeight.js";
import { SkySystem } from "@/ocean/scene/sky.js";
import { createTerrain, heroRock } from "@/ocean/scene/terrain.js";
import { bakeWaterTextures } from "@/ocean/water/bakeTextures.js";
import { WaveCaustics } from "@/ocean/water/Caustics.js";
import { defaultOceanParams, OceanSim, type OceanParams } from "@/ocean/water/OceanSim.js";
import { OceanSurface } from "@/ocean/water/OceanSurface.js";
import { bakeShoreMap } from "@/ocean/water/shoreMap.js";
import { WaterQuery } from "@/ocean/water/WaterQuery.js";
import { textureUrl } from "../assetUrl";
import { horizonRange } from "./horizon";
import { compileEverything } from "../warm";

const REFLECT_LAYER = 1;
export const UI_LAYER = 2;
const SHORE_EXTENT = 1800;
const SHORE_TEXELS = 512;
const SUN_DISTANCE = 2000;
const SHADOW_HALF = 900;
const ABSORPTION: [number, number, number] = [0.46, 0.085, 0.055];
const SCATTER: [number, number, number] = [0.0, 0.032, 0.048];
const CHOPPINESS = 0.7;
const SWELL = 0.18;
const WAVES = 0.75;
const GLINT = 0.3;

export interface SeaWeather {
  readonly elevation: number;
  readonly azimuth: number;
  readonly clouds: number;
  readonly wind: number;
  readonly exposure: number;
}

export interface Placement {
  readonly origin: THREE.Vector3;
  readonly scale: number;
  readonly yaw: number;
}

export interface WorldShape {
  readonly height: (x: number, z: number) => number;
  readonly size: number;
  readonly segments: number;
  readonly shoreTexels: number;
}

export interface EngineQuality {
  readonly msaa: number;
  readonly reflectionScale: number;
  readonly bloom: number;
}

export const DESKTOP: EngineQuality = { msaa: 4, reflectionScale: 0.5, bloom: 0.05 };
export const PHONE: EngineQuality = { msaa: 2, reflectionScale: 0.3, bloom: 0 };
export const LITE: EngineQuality = { msaa: 2, reflectionScale: 0.2, bloom: 0 };

const DETAIL = { sand: "coast_sand_01", grass: "aerial_grass_rock", rock: "aerial_rocks_02", cliff: "cliff_side" } as const;

function detailTextures(gl: THREE.WebGLRenderer): { sand: THREE.Texture; grass: THREE.Texture; rock: THREE.Texture; cliff: THREE.Texture } {
  const loader = new THREE.TextureLoader();
  const load = (name: string): THREE.Texture => {
    const t = loader.load(textureUrl(`terrain/${name}_diff`));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return t;
  };
  return { sand: load(DETAIL.sand), grass: load(DETAIL.grass), rock: load(DETAIL.rock), cliff: load(DETAIL.cliff) };
}

const WATER_PROBES = 256;

let shoreCache: { readonly key: unknown; readonly extent: number; readonly texels: number; readonly map: ReturnType<typeof bakeShoreMap> } | null = null;

function cachedShore(key: unknown, extent: number, texels: number): ReturnType<typeof bakeShoreMap> {
  if (shoreCache && shoreCache.key === key && shoreCache.extent === extent && shoreCache.texels === texels) return shoreCache.map;
  const map = bakeShoreMap(islandHeight, extent, texels, null);
  shoreCache = { key, extent, texels, map };
  return map;
}

export class UltraEngine {
  readonly sky: SkySystem;
  readonly world = new THREE.Scene();
  readonly water = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  readonly #gl: THREE.WebGLRenderer;
  readonly #ocean: OceanSim;
  readonly #surface: OceanSurface;
  readonly #caustics: WaveCaustics;
  readonly #reflection: PlanarReflection;
  readonly #post: PostFX;
  readonly #camera = new THREE.PerspectiveCamera();
  readonly #seaLevel = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
  readonly #quality: EngineQuality;
  #hdr: THREE.WebGLRenderTarget | null = null;
  #sunDirty = true;
  readonly #patchProp: (m: THREE.Material) => void;
  #time = 0;
  readonly #query: WaterQuery;
  readonly #depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
  #probe: { points: Float32Array; count: number; tag: number } | null = null;

  constructor(gl: THREE.WebGLRenderer, quality: EngineQuality, shape: WorldShape | null = null) {
    setIslandShape(shape?.height ?? null, shape?.size, shape?.segments);
    this.#gl = gl;
    this.#quality = quality;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.capabilities.maxTextures = gl.getContext().getParameter((gl.getContext() as WebGL2RenderingContext).MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    this.sky = new SkySystem(gl);
    const shore = cachedShore(shape?.height ?? null, shape ? shape.size : SHORE_EXTENT, shape ? shape.shoreTexels : SHORE_TEXELS);
    const textures = bakeWaterTextures(gl);
    this.#ocean = new OceanSim(gl, defaultOceanParams());
    this.#caustics = new WaveCaustics(gl, this.#ocean);
    const floatShadow = new FloaterShadow();
    floatShadow.update(gl, new THREE.Scene(), [], this.sky.sunDir);
    this.#surface = new OceanSurface(this.#ocean, shore, this.sky, floatShadow.uniforms);
    const su = this.#surface.uniforms;
    (su.uFoamTex as THREE.IUniform).value = textures.foam;
    (su.uAbsorption as THREE.IUniform<THREE.Vector3>).value.set(...ABSORPTION);
    (su.uScatterColor as THREE.IUniform<THREE.Color>).value.setRGB(...SCATTER);
    this.world.environment = this.sky.cube;
    this.world.add(this.sky.background);
    const terrain = createTerrain({ sky: this.sky, caustics: this.#caustics.uniforms, floatShadow: floatShadow.uniforms, water: su, absorption: (su.uAbsorption as THREE.IUniform<THREE.Vector3>).value, reflectionLayer: REFLECT_LAYER, detail: detailTextures(gl), rocks: false });
    this.world.add(terrain.group);
    this.#patchProp = terrain.patchProp;
    const range = horizonRange();
    this.#patchProp(range.material as THREE.Material);
    this.world.add(range);
    (su.uRock as THREE.IUniform<THREE.Vector4>).value.set(heroRock.x, heroRock.z, 0, 0);
    this.sun = new THREE.DirectionalLight(0xffffff, Math.PI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, near: 10, far: 5000 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.world.add(this.sun, this.sun.target);
    const half = (shape?.size ?? SHORE_EXTENT) / 2;
    Object.assign(this.sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half });
    (su.uShadowMatrix as THREE.IUniform).value = this.sun.shadow.matrix;
    (terrain.uniforms.uSunShadowMatrix as THREE.IUniform).value = this.sun.shadow.matrix;
    (su.uShadowBias as THREE.IUniform).value = 0.05 / (this.sun.shadow.camera.far - this.sun.shadow.camera.near);
    this.#reflection = new PlanarReflection(REFLECT_LAYER);
    this.#reflection.scale = quality.reflectionScale;
    (su.uReflMatrix as THREE.IUniform).value = this.#reflection.textureMatrix;
    this.water.add(this.#surface.mesh);
    this.#query = new WaterQuery(gl, this.#surface, WATER_PROBES);
    this.#post = new PostFX(gl);
    this.#post.params.bloomStrength = quality.bloom;
    this.#post.params.bloomThreshold = 1.5;
  }

  addProp(o: THREE.Object3D): void {
    o.traverse((c) => {
      if (c instanceof THREE.Mesh && !Array.isArray(c.material)) this.#patchProp(c.material as THREE.Material);
    });
    this.world.add(o);
  }

  removeProp(o: THREE.Object3D): void {
    this.world.remove(o);
  }

  setWeather(w: SeaWeather): void {
    Object.assign(this.sky.params, { elevation: w.elevation, azimuth: w.azimuth, cloudCoverage: w.clouds });
    const p: OceanParams = this.#ocean.params;
    p.windSpeed = w.wind;
    p.choppiness = CHOPPINESS;
    p.swellScale = SWELL;
    p.waveScale = WAVES;
    (this.#surface.uniforms.uGlint as THREE.IUniform).value = GLINT;
    this.#ocean.dirty = true;
    this.#post.params.exposure = w.exposure;
    this.#sunDirty = true;
  }

  resize(width: number, height: number): void {
    const size = this.#gl.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, size.x || width);
    const h = Math.max(1, size.y || height);
    this.#hdr?.dispose();
    this.#hdr = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.#quality.msaa,
      generateMipmaps: false,
      depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType),
    });
    const su = this.#surface.uniforms;
    (su.uSceneColor as THREE.IUniform).value = this.#hdr.texture;
    (su.uSceneDepth as THREE.IUniform).value = this.#hdr.depthTexture;
    (su.uResolution as THREE.IUniform<THREE.Vector2>).value.set(w, h);
    this.#reflection.setSize(w, h);
    this.#post.setSize(w, h);
  }

  #applySun(): void {
    this.sky.update();
    const c = this.sky.sunColor;
    this.sun.position.copy(this.sky.sunDir).multiplyScalar(SUN_DISTANCE);
    this.sun.color.setRGB(c.x, c.y, c.z).multiplyScalar(1 / Math.max(c.x, 1e-4));
    this.sun.intensity = Math.PI * Math.max(c.x, 1e-4);
    this.#gl.shadowMap.needsUpdate = true;
    this.#sunDirty = false;
  }

  worldCamera(camera: THREE.PerspectiveCamera, at: Placement): THREE.PerspectiveCamera {
    const cam = this.#camera;
    cam.fov = camera.fov;
    cam.aspect = camera.aspect;
    cam.near = camera.near * at.scale;
    cam.far = camera.far * at.scale;
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), at.yaw);
    cam.position.copy(camera.position).applyQuaternion(yaw).multiplyScalar(at.scale).add(at.origin);
    cam.quaternion.copy(yaw).multiply(camera.quaternion);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    return cam;
  }

  probeWater(points: Float32Array, count: number, tag: number): void {
    this.#probe = { points, count, tag };
  }

  get waterHeights(): { readonly data: Float32Array; readonly count: number; readonly tag: number } {
    return { data: this.#query.result, count: this.#query.resultCount, tag: this.#query.resultTag };
  }

  warm(scene: THREE.Scene, camera: THREE.PerspectiveCamera, at: Placement): Promise<unknown> {
    const cam = this.worldCamera(camera, at);
    const gl = this.#gl;
    return Promise.all([compileEverything(gl, this.world, cam), compileEverything(gl, this.water, cam), compileEverything(gl, scene, camera)]);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, at: Placement, dt: number, depthTested = false): void {
    const gl = this.#gl;
    const hdr = this.#hdr;
    if (!hdr) return;
    if (this.#sunDirty) this.#applySun();
    this.#time += dt;
    const cam = this.worldCamera(camera, at);
    this.#ocean.update(dt);
    this.#caustics.update(this.sky.sunDir);
    this.#surface.update(cam, this.#time % 3600);
    const probe = this.#probe;
    if (probe) this.#query.submit(probe.points, probe.count, probe.tag, this.#time);
    this.#reflection.render(gl, this.world, cam);
    (this.#surface.uniforms.uReflection as THREE.IUniform).value = this.#reflection.target.texture;
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(hdr);
    gl.setClearColor(0x000000, 1);
    gl.clear(true, true, false);
    gl.render(this.world, cam);
    const shadow = (this.sun.shadow.map as THREE.WebGLRenderTarget | null)?.depthTexture ?? null;
    (this.#surface.uniforms.uShadowMap as THREE.IUniform).value = shadow;
    if (shadow) gl.render(this.water, cam);
    camera.layers.set(UI_LAYER);
    gl.render(scene, camera);
    camera.layers.set(0);
    if (depthTested) gl.render(scene, camera);
    else {
      gl.clearDepth();
      this.world.overrideMaterial = this.#depthOnly;
      gl.render(this.world, cam);
      this.world.overrideMaterial = null;
      gl.clippingPlanes = this.#seaLevel;
      gl.render(scene, camera);
      gl.clippingPlanes = [];
    }
    gl.setRenderTarget(null);
    this.#post.render(hdr.texture, dt);
    gl.autoClear = autoClear;
  }

  dispose(): void {
    this.#depthOnly.dispose();
    this.#hdr?.dispose();
    this.#post.dispose();
  }
}
