import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { buildWorld, updateWorld } from './world.js';
import { loadSoldierAsset, updateEnemies } from './soldiers.js';
import { initGame, updateGame, radioArrived, state, startGame, setXRPresenting, renderXRScope } from './game.js';

/* ---------- renderer: gölge + ACES tone mapping ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth/innerHeight, 0.05, 900);
camera.rotation.order = 'YXZ';
const playerRig = new THREE.Group();
playerRig.position.set(0, 2.75, 0);
camera.position.set(0, 1.6, 0);
playerRig.add(camera);
scene.add(playerRig);

/* ---------- post-processing: bloom + vinyet/grain ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.6, 0.85);
composer.addPass(bloom);

const VignetteGrain = {
  uniforms: {
    tDiffuse: { value: null },
    uTime:    { value: 0 },
    uVig:     { value: 0.55 },
    uGrain:   { value: 0.035 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVig, uGrain;
    varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
    void main(){
      vec4 col = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      col.rgb *= smoothstep(0.85, 0.35, d * uVig * 2.0);   // vinyet
      col.rgb += (rand(vUv) - 0.5) * uGrain;                // film grain
      gl_FragColor = col;
    }`
};
const vigPass = new ShaderPass(VignetteGrain);
composer.addPass(vigPass);
composer.addPass(new OutputPass());

/* ---------- dünya + varlıklar ---------- */
buildWorld(scene);

const clock = new THREE.Clock();

loadSoldierAsset()
  .then(async () => {
    await initGame(scene, camera, renderer.domElement, renderer, playerRig);
    const btn = document.getElementById('ovlBtn');
    btn.disabled = false;
    btn.textContent = 'GÖREVE BAŞLA';

    const vrButton = VRButton.createButton(renderer, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
    });
    document.body.appendChild(vrButton);
    renderer.xr.addEventListener('sessionstart', () => {
      setXRPresenting(true);
      startGame();
    });
    renderer.xr.addEventListener('sessionend', () => setXRPresenting(false));
  })
  .catch(err => {
    console.error('Model yüklenemedi:', err);
    document.getElementById('ovlText').textContent =
      'Asker modeli yüklenemedi. Bağlantını kontrol edip sayfayı yenile.';
  });

/* ---------- döngü ---------- */
function animate(){
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if(state.missionIdx >= 0){
    updateGame(dt, t);
    updateEnemies(dt, state.playing, radioArrived);
  }
  updateWorld(dt, t);
  if(renderer.xr.isPresenting) renderXRScope(dt);
  vigPass.uniforms.uTime.value = t;
  // dürbünde grain hafif artar — mercek hissi
  vigPass.uniforms.uGrain.value = state.scoped ? 0.06 : 0.03;

  if(renderer.xr.isPresenting) renderer.render(scene, camera);
  else composer.render();
}
renderer.setAnimationLoop(animate);

addEventListener('resize', () => {
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
