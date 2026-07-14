import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { terrainH } from './world.js';

/* Meshy PBR asker tek parça ve rigsizdir. Yürüme/nefes hareketi, PBR vertex
   shader deformasyonu ve kök hareketiyle gerçek zamanlı üretilir. */

let baseModel = null;
export const enemies = [];

export async function loadSoldierAsset(){
  const gltf = await new GLTFLoader().loadAsync(
    import.meta.env.BASE_URL + 'models/SoldierRealistic.glb');
  baseModel = gltf.scene;
  baseModel.traverse(o => {
    if(!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    if(o.material){
      o.material.side = THREE.FrontSide;
      o.material.needsUpdate = true;
    }
  });
}

const darkM = new THREE.MeshStandardMaterial({ color:0x17191b, roughness:0.48, metalness:0.55 });
const packM = new THREE.MeshStandardMaterial({ color:0x293021, roughness:0.94 });
const officerM = new THREE.MeshStandardMaterial({ color:0x263023, roughness:0.72 });
const officerRedM = new THREE.MeshStandardMaterial({
  color:0xb52020, emissive:0x260000, emissiveIntensity:0.35, roughness:0.68 });
const goldM = new THREE.MeshStandardMaterial({ color:0xc8a34a, metalness:0.65, roughness:0.38 });

function addProps(group, kind){
  if(kind === 'officer'){
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135,0.16,0.105,16),officerM);
    cap.position.set(0,1.78,0); cap.castShadow=true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.161,0.161,0.035,16),officerRedM);
    band.position.set(0,1.75,0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24,0.022,0.14),darkM);
    visor.position.set(0,1.73,0.12);
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.028,10,8),goldM);
    badge.position.set(0,1.79,0.148); badge.scale.z=.35;
    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(.16,.035,.1),goldM);
    shoulderL.position.set(-.18,1.48,.015);
    const shoulderR = shoulderL.clone(); shoulderR.position.x=.18;
    const armL = new THREE.Mesh(new THREE.TorusGeometry(.073,.024,7,18),officerRedM);
    armL.rotation.x=Math.PI/2; armL.position.set(-.29,1.27,0);
    const armR = armL.clone(); armR.position.x=.29;
    const sash = new THREE.Mesh(new THREE.BoxGeometry(.075,.58,.035),officerRedM);
    sash.position.set(.02,1.32,.19); sash.rotation.z=-.48;
    group.add(cap,band,visor,badge,shoulderL,shoulderR,armL,armR,sash);
  }
  if(kind === 'radio'){
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.17), packM);
    pack.position.set(0, 1.15, -0.2); pack.castShadow = true;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.15, 5), darkM);
    ant.position.set(0.11, 1.85, -0.22);
    group.add(pack, ant);
  }
}

function addMotionMaterial(mesh, motionMaterials){
  const material = mesh.material.clone();
  material.onBeforeCompile = shader => {
    shader.uniforms.uWalkPhase = { value:0 };
    shader.uniforms.uMoveAmount = { value:0 };
    shader.uniforms.uBreath = { value:0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uWalkPhase;
        uniform float uMoveAmount;
        uniform float uBreath;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        float side = position.x < 0.0 ? -1.0 : 1.0;
        float legMask = 1.0 - smoothstep(-0.72, -0.08, position.y);
        float armHeight = smoothstep(0.0, 0.24, position.y) * (1.0 - smoothstep(0.66, 0.88, position.y));
        float armMask = smoothstep(0.18, 0.34, abs(position.x)) * armHeight;
        float stride = sin(uWalkPhase + side * 1.5707963);
        transformed.z += stride * 0.075 * legMask * uMoveAmount;
        transformed.z -= stride * 0.055 * armMask * uMoveAmount;
        float torso = smoothstep(-0.05, 0.28, position.y) * (1.0 - smoothstep(0.62, 0.9, position.y));
        transformed.xz *= 1.0 + torso * uBreath * 0.006;
      `);
    material.userData.motionShader = shader;
  };
  material.customProgramCacheKey = () => 'soldier-procedural-motion-v1';
  mesh.material = material;
  motionMaterials.push(material);
}

export function spawnEnemy(scene, opt){
  const group = new THREE.Group();
  const model = baseModel.clone(true);
  const motionMaterials = [];
  model.scale.setScalar(0.95);
  model.position.y = 0.903;
  model.rotation.y = Math.PI;
  model.traverse(o => {
    if(!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    addMotionMaterial(o, motionMaterials);
  });
  group.add(model);
  addProps(group, opt.kind);
  group.position.set(opt.x, terrainH(opt.x, opt.z), opt.z);

  const e = {
    grp:group, model, motionMaterials,
    kind:opt.kind, isTarget:!!opt.isTarget,
    dead:false, dieT:0,
    wp:opt.wp || null, wpI:0, speed:opt.speed || 0,
    animPhase:Math.random()*Math.PI*2, moveBlend:0, baseModelY:0.903,
    waitT:Math.random()*.45, targetYaw:0
  };
  group.userData.enemy = e;
  scene.add(group);
  enemies.push(e);
  return e;
}

export function clearEnemies(scene){
  enemies.forEach(e => {
    scene.remove(e.grp);
    e.motionMaterials.forEach(m => m.dispose());
  });
  enemies.length = 0;
}

export function killAnim(e){
  e.dead = true;
  e.dieT = 0;
  e.moveBlend = 0;
}

function updateMotion(e, dt, moving){
  const cadence = e.speed > 1.6 ? 9.2 : 5.6;
  e.animPhase += dt * (moving ? cadence : 1.5);
  const target = moving ? 1 : 0;
  e.moveBlend += (target - e.moveBlend) * Math.min(1, dt*8);
  const bob = Math.abs(Math.sin(e.animPhase))*0.035*e.moveBlend;
  const breathe = Math.sin(e.animPhase*0.65);
  e.model.position.y = e.baseModelY + bob + breathe*0.006*(1-e.moveBlend);
  e.model.rotation.z = Math.sin(e.animPhase)*0.018*e.moveBlend;
  e.model.rotation.x = e.moveBlend*(e.speed>1.6?-0.075:-0.028);
  e.model.rotation.y = Math.PI + Math.sin(e.animPhase*.22)*.055*(1-e.moveBlend);
  e.motionMaterials.forEach(material => {
    const shader = material.userData.motionShader;
    if(!shader) return;
    shader.uniforms.uWalkPhase.value = e.animPhase;
    shader.uniforms.uMoveAmount.value = e.moveBlend;
    shader.uniforms.uBreath.value = breathe;
  });
}

export function updateEnemies(dt, playing, onRadioArrived){
  for(const e of enemies){
    if(e.dead){
      e.dieT += dt;
      const k = Math.min(1, e.dieT / 0.78);
      const ease = 1 - Math.pow(1-k, 3);
      e.grp.rotation.x = -ease * (Math.PI/2) * 0.92;
      e.grp.rotation.z = Math.sin(k*Math.PI)*0.12;
      e.grp.position.y = terrainH(e.grp.position.x, e.grp.position.z) - ease*0.06;
      updateMotion(e, dt, false);
      continue;
    }

    e.waitT=Math.max(0,e.waitT-dt);
    const moving = !!(e.wp && e.speed > 0 && playing && e.waitT<=0);
    updateMotion(e, dt, moving);
    if(!moving) continue;

    const tgt = e.wp[e.wpI];
    const dx = tgt[0] - e.grp.position.x, dz = tgt[1] - e.grp.position.z;
    const d = Math.hypot(dx, dz);
    if(d < 0.5){
      e.wpI++;
      if(e.wpI >= e.wp.length){
        if(e.kind === 'radio'){ onRadioArrived(); return; }
        e.wpI = 0;
      }
      e.waitT=.35+Math.random()*.9;
    }else{
      e.grp.position.x += (dx/d) * e.speed * dt;
      e.grp.position.z += (dz/d) * e.speed * dt;
      e.targetYaw=Math.atan2(dx,dz);
      const turn=Math.atan2(Math.sin(e.targetYaw-e.grp.rotation.y),Math.cos(e.targetYaw-e.grp.rotation.y));
      e.grp.rotation.y += turn*Math.min(1,dt*5.5);
      e.grp.position.y = terrainH(e.grp.position.x, e.grp.position.z);
    }
  }
}
