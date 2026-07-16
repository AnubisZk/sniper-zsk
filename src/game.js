import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { solids, terrainH, matMetal, matStock } from './world.js';
import { enemies, spawnEnemy, clearEnemies, killAnim } from './soldiers.js';
import { sndShot, sndClick, sndHit, initAudio, startWind, setWindStrength } from './audio.js';

const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const DEV_SCOPE_PREVIEW = import.meta.env.DEV && new URLSearchParams(location.search).has('scopePreview');
const $ = id => document.getElementById(id);

/* ---------- durum ---------- */
export const state = {
  playing: false,
  yaw: 0, pitch: 0.02,
  scoped: false, fovT: 62,
  ammo: 5, reserve: 30,
  reloading: false, reloadT: 0, boltT: 0,
  breath: 100, holdBreath: false,
  recoil: 0, score: 0,
  missionIdx:-1, targetsLeft:0, wrongShots:0, missionTimer:0,
  windSpeed:0, windX:0, windZ:0, lastDriftCm:0, windageMil:0
};
const YAW_LIM = 0.9, PITCH_MIN = -0.30, PITCH_MAX = 0.30;
const BULLET_SPEED = 760, WIND_DRIFT_FACTOR = 0.48;

let scene, camera, rifle, rifleFallback, muzzle, muzzleLight, flashTex;
let renderer, playerRig, xrHud, xrHudCanvas, xrHudTexture;
let xrScopeCamera, xrScopeTarget, xrScopeLens, xrScopeRing, xrScopeAnchor, xrScopeMaterial;
let xrPresenting = false, windStarted = false;
let xrScopeActive = false, xrScopeAlignment = 0, xrScopeFrame = 0;
let xrRifleController = null;
const xrControllers = [];
const particles = [];
const raycaster = new THREE.Raycaster();
const centerV2 = new THREE.Vector2(0, 0);
const xrEyePos=new THREE.Vector3(),xrEyeA=new THREE.Vector3(),xrEyeB=new THREE.Vector3();
const xrLensPos=new THREE.Vector3(),xrAnchorPos=new THREE.Vector3(),xrToEye=new THREE.Vector3();
const xrScopeBack=new THREE.Vector3(),xrScopeRight=new THREE.Vector3(),xrScopeUp=new THREE.Vector3();
const xrScopeQuat=new THREE.Quaternion();
const xrHomePos=new THREE.Vector3(),xrMoveForward=new THREE.Vector3(),xrMoveRight=new THREE.Vector3();
const xrMoveOffset=new THREE.Vector2(),xrWorldUp=new THREE.Vector3(0,1,0);
const xrEyeMeasureA={score:0,axial:0,lateralX:0,lateralY:0};
const xrEyeMeasureB={score:0,axial:0,lateralX:0,lateralY:0};
const XR_MOVE_RADIUS=3.2, XR_MOVE_SPEED=1.45, XR_STICK_DEADZONE=.18;
let currentRange = 0, xrWindageCooldown = 0;

/* ---------- görevler ---------- */
const LOCATIONS = {
  farm:    { name:'NORMANDİYA ÇİFTLİĞİ', x:0, z:0 },
  forest:  { name:'ORMAN GEÇİDİ', x:166, z:-112 },
  village: { name:'YIKIK KÖY', x:-180, z:-150 }
};

const MISSIONS = [
  {
    location:'farm',
    ad: 'NÖBETÇİLER',
    brief: 'Çiftlik çevresinde devriye gezen 3 nöbetçiyi etkisiz hale getir.',
    timed: 0,
    wind:{ speed:0, gust:0, dir:0 },
    setup(){
      spawnEnemy(scene, { kind:'sentry', isTarget:true, x:-14, z:-42, speed:1.1,
        wp:[[-14,-42],[-4,-48],[-16,-52]] });
      spawnEnemy(scene, { kind:'sentry', isTarget:true, x:8, z:-70, speed:1.0,
        wp:[[8,-70],[0,-78],[14,-80]] });
      spawnEnemy(scene, { kind:'sentry', isTarget:true, x:-28, z:-92, speed:1.2,
        wp:[[-28,-92],[-38,-86],[-24,-80]] });
      return 3;
    }
  },
  {
    location:'farm',
    ad: 'SUBAY',
    brief: 'SİPERLİ ŞAPKALI, KIRMIZI KOL BANTLI ve altın apoletli subayı vur. Erlere ateş ETME.',
    timed: 0,
    wind:{ speed:2.8, gust:.7, dir:0 },
    setup(){
      const officerSpot=[-5,-48];
      const spots = [[-20,-55],[-6,-72],[16,-86],[-30,-70],[24,-64]];
      for(let i = spots.length-1; i > 0; i--){
        const j = (Math.random()*(i+1))|0;
        const t = spots[i]; spots[i] = spots[j]; spots[j] = t;
      }
      spawnEnemy(scene, { kind:'officer', isTarget:true, x:officerSpot[0], z:officerSpot[1], speed:0.7,
        wp:[[officerSpot[0],officerSpot[1]],[3,-53],[-9,-57]] });
      for(let i = 0; i < 4; i++){
        spawnEnemy(scene, { kind:'grunt', isTarget:false, x:spots[i][0], z:spots[i][1],
          speed:0.6 + Math.random()*0.6,
          wp:[[spots[i][0],spots[i][1]],[spots[i][0]-5,spots[i][1]-6],[spots[i][0]+4,spots[i][1]+3]] });
      }
      return 1;
    }
  },
  {
    location:'farm',
    ad: 'TELSİZCİ',
    brief: 'Sırtında anten olan telsizci karargâha koşuyor. Kamyona ulaşmadan vur! Erlere dokunma.',
    timed: 45,
    timeoutReason:'Süre doldu — telsizci konumunu bildirdi.',
    arrivalReason:'Telsizci kamyona ulaştı ve konumunu bildirdi.',
    wind:{ speed:5.0, gust:1.25, dir:Math.PI },
    setup(){
      spawnEnemy(scene, { kind:'radio', isTarget:true, x:-42, z:-98, speed:2.1,
        wp:[[-42,-98],[-20,-84],[-2,-72],[8,-62],[11,-58]] });
      spawnEnemy(scene, { kind:'grunt', isTarget:false, x:-10, z:-46, speed:0.9,
        wp:[[-10,-46],[-2,-52],[-14,-56]] });
      spawnEnemy(scene, { kind:'grunt', isTarget:false, x:20, z:-74, speed:0.8,
        wp:[[20,-74],[28,-68],[16,-66]] });
      return 1;
    }
  },
  {
    location:'forest',
    ad:'KONVOY KOMUTANI',
    brief:'Orman geçidindeki Blender kamyon konvoyunu durdur. Siperli şapkalı komutanı vur; erlere ateş etme.',
    timed:60,
    timeoutReason:'Konvoy kontrol noktasını geçti ve takviye birliklerine ulaştı.',
    wind:{ speed:3.8, gust:1.0, dir:.35 },
    setup(){
      spawnEnemy(scene,{kind:'officer',isTarget:true,x:169,z:-176,speed:.72,
        wp:[[169,-176],[159,-174],[174,-184]]});
      spawnEnemy(scene,{kind:'grunt',isTarget:false,x:151,z:-181,speed:.75,
        wp:[[151,-181],[145,-185],[154,-190]]});
      spawnEnemy(scene,{kind:'grunt',isTarget:false,x:179,z:-194,speed:.85,
        wp:[[179,-194],[171,-189],[184,-202]]});
      spawnEnemy(scene,{kind:'grunt',isTarget:false,x:162,z:-159,speed:.72,
        wp:[[162,-159],[170,-166],[157,-170]]});
      return 1;
    }
  },
  {
    location:'village',
    ad:'İLERİ GÖZCÜ',
    brief:'Yıkık köydeki antenli ileri gözcü topçu koordinatlarını gönderiyor. Kilise kulesine ulaşmadan vur.',
    timed:75,
    timeoutReason:'İleri gözcü topçu koordinatlarını iletti; mevzi ateş altında.',
    arrivalReason:'İleri gözcü kuleye ulaştı ve topçu koordinatlarını iletti.',
    wind:{ speed:6.0, gust:1.6, dir:-.25 },
    setup(){
      spawnEnemy(scene,{kind:'radio',isTarget:true,x:-198,z:-245,speed:1.65,
        wp:[[-198,-245],[-193,-233],[-185,-226],[-180,-218]]});
      spawnEnemy(scene,{kind:'grunt',isTarget:false,x:-158,z:-216,speed:.8,
        wp:[[-158,-216],[-168,-222],[-153,-230]]});
      spawnEnemy(scene,{kind:'grunt',isTarget:false,x:-201,z:-204,speed:.78,
        wp:[[-201,-204],[-190,-211],[-205,-218]]});
      spawnEnemy(scene,{kind:'grunt',isTarget:false,x:-178,z:-238,speed:.9,
        wp:[[-178,-238],[-168,-246],[-184,-252]]});
      return 1;
    }
  }
];

/* ---------- UI ---------- */
function showMsg(txt, color = 'var(--amber)', ms = 1800){
  const m = $('msg');
  m.textContent = txt; m.style.color = color; m.style.opacity = 1;
  clearTimeout(showMsg._t);
  showMsg._t = setTimeout(() => { m.style.opacity = 0; }, ms);
}
function feed(txt){
  const d = document.createElement('div');
  d.textContent = txt;
  $('feed').prepend(d);
  setTimeout(() => d.remove(), 4200);
}
function updateHUD(){
  $('ammoTxt').textContent = state.reloading ? '––' : state.ammo;
  $('resTxt').textContent = state.reserve;
  $('score').textContent = 'PUAN ' + state.score;
  const M = MISSIONS[state.missionIdx];
  if(M) $('mProg').textContent = 'HEDEF ' + (M._n - state.targetsLeft) + '/' + M._n;
  $('breathBar').style.width = state.breath + '%';
  updateWindHUD(currentRange);
  updateXRHUD();
}

function windVector(){ return new THREE.Vector3(state.windX,0,state.windZ); }
function windDeflection(distance, direction){
  if(distance <= 0 || state.windSpeed < .05) return new THREE.Vector3();
  const wind = windVector();
  wind.addScaledVector(direction,-wind.dot(direction));
  return wind.multiplyScalar((distance/BULLET_SPEED)*WIND_DRIFT_FACTOR);
}
function updateWindHUD(distance){
  if(!$('windTxt')) return;
  $('windageTxt').textContent=`DÜRBÜN AYARI ${state.windageMil.toFixed(1)} MIL`;
  if(state.windSpeed < .15){
    $('windTxt').textContent='SAKİN'; $('driftTxt').textContent='TAHMİNİ SAPMA 0 cm';
    $('windRecTxt').textContent='ÖNERİ 0.0 MIL'; return;
  }
  const forward=camera.getWorldDirection(new THREE.Vector3());
  const right=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0)).normalize();
  const lateral=windVector().dot(right);
  const arrow=Math.abs(lateral)<.2?'↑':lateral>0?'→':'←';
  $('windTxt').textContent=`${arrow} ${state.windSpeed.toFixed(1)} m/s`;
  const d=distance>0?distance:100;
  const cm=Math.round(windDeflection(d,forward).length()*100);
  $('driftTxt').textContent=`${Math.round(d)} m SAPMA ≈ ${cm} cm`;
  const signed=windDeflection(d,forward).dot(right);
  const recommended=-signed/Math.max(1,d)*1000;
  $('windRecTxt').textContent=`ÖNERİ ${recommended.toFixed(1)} MIL`;
}

function updateXRHUD(){
  if(!xrHudCanvas || !xrHudTexture) return;
  const ctx = xrHudCanvas.getContext('2d');
  ctx.clearRect(0, 0, xrHudCanvas.width, xrHudCanvas.height);
  ctx.fillStyle = 'rgba(8,12,15,.86)';
  ctx.fillRect(0, 0, xrHudCanvas.width, xrHudCanvas.height);
  ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, xrHudCanvas.width-6, xrHudCanvas.height-6);
  const M = MISSIONS[state.missionIdx];
  ctx.font = 'bold 28px monospace'; ctx.fillStyle = '#46e6ff';
  ctx.fillText(M ? `GÖREV ${state.missionIdx+1}: ${M.ad}` : 'SON ŞAFAK XR', 24, 42);
  if(M){
    ctx.font='16px monospace'; ctx.fillStyle='#ffb454';
    ctx.fillText(LOCATIONS[M.location]?.name || '',405,42);
  }
  ctx.font = '24px monospace'; ctx.fillStyle = '#e8e2d4';
  ctx.fillText(`MERMİ ${state.ammo} / ${state.reserve}`, 24, 82);
  ctx.fillStyle = '#7dff9a';
  ctx.fillText(`HEDEF ${M ? M._n-state.targetsLeft : 0}/${M ? M._n : 0}   PUAN ${state.score}`, 24, 119);
  ctx.fillStyle = '#ffb454';
  ctx.fillText(`RÜZGÂR ${state.windSpeed.toFixed(1)} m/s`, 405, 119);
  ctx.fillStyle = '#46e6ff'; ctx.font='20px monospace';
  ctx.fillText(`DÜRBÜN AYARI ${state.windageMil.toFixed(1)} MIL`,24,158);
  if(xrPresenting){
    ctx.fillStyle=xrScopeActive?'#7dff9a':'#ffb454';
    ctx.fillText(xrScopeActive?'OPTİK 5× AKTİF':'OPTİK 5× HAZIR',410,158);
  }
  if(M?.timed){
    ctx.fillStyle = '#ff5a5a';
    ctx.fillText(`SÜRE ${Math.max(0, Math.ceil(state.missionTimer))}`, 380, 82);
  }
  xrHudTexture.needsUpdate = true;
}
function overlay(sub, title, text, btnLabel, cb, keys){
  $('ovlSub').textContent = sub;
  $('ovlTitle').textContent = title;
  $('ovlText').innerHTML = text;
  $('ovlKeys').style.display = keys ? '' : 'none';
  const btn = $('ovlBtn');
  btn.textContent = btnLabel; btn.disabled = false;
  $('ovl').style.display = 'flex';
  state.playing = false;
  if(document.exitPointerLock) document.exitPointerLock();
  btn.onclick = () => { $('ovl').style.display = 'none'; cb(); };
}

/* ---------- görev akışı ---------- */
export function startMission(i){
  state.missionIdx = i;
  clearEnemies(scene);
  state.wrongShots = 0;
  const M = MISSIONS[i];
  const location = LOCATIONS[M.location] || LOCATIONS.farm;
  playerRig.position.set(location.x, terrainH(location.x, location.z)+2.75, location.z);
  xrHomePos.copy(playerRig.position);
  state.yaw=0; state.pitch=.02;
  M._n = M.setup();
  state.targetsLeft = M._n;
  state.missionTimer = M.timed;
  state.windSpeed=M.wind?.speed||0;
  state.windX=Math.cos(M.wind?.dir||0)*state.windSpeed;
  state.windZ=Math.sin(M.wind?.dir||0)*state.windSpeed;
  state.lastDriftCm=0;
  state.windageMil=0;
  setWindStrength(state.windSpeed);
  $('mNo').textContent = 'GÖREV 0' + (i+1) + ' / 0' + MISSIONS.length;
  $('mName').textContent = `${M.ad} · ${location.name}`;
  $('mBrief').textContent = M.brief;
  $('timer').style.display = M.timed ? '' : 'none';
  state.ammo = 5; state.reserve = 30; state.reloading = false; state.reloadT = 0;
  state.breath = 100; state.holdBreath = false; state.boltT = 0; state.recoil = 0;
  setScoped(false);
  state.playing = true;
  updateHUD();
  const windNote=state.windSpeed>.2?` · RÜZGÂR ${state.windSpeed.toFixed(1)} m/s`:'';
  showMsg('GÖREV ' + (i+1) + ': ' + M.ad + windNote, 'var(--cyan)', 2400);
  if(!IS_TOUCH) document.querySelector('canvas').requestPointerLock();
}
function missionComplete(){
  state.playing = false;
  const last = state.missionIdx === MISSIONS.length - 1;
  const next = MISSIONS[state.missionIdx+1];
  const regionChanges = next && next.location !== MISSIONS[state.missionIdx].location;
  setTimeout(() => {
    if(last){
      overlay('OPERASYON TAMAMLANDI', 'ZAFER',
        'Bölge temizlendi, telsiz sustu. Şafak sökerken samanlıktan sessizce ayrılıyorsun.<br><br>TOPLAM PUAN: <b style="color:var(--amber)">' + state.score + '</b>',
        'TEKRAR OYNA', () => { state.score = 0; startMission(0); });
    }else{
      overlay(regionChanges ? 'YENİ BÖLGE AÇILDI' : 'GÖREV TAMAM',
        regionChanges ? LOCATIONS[next.location].name : MISSIONS[state.missionIdx].ad,
        regionChanges
          ? `Hedefler etkisiz. Birlik yeni mevziye ilerliyor: <b style="color:var(--amber)">${LOCATIONS[next.location].name}</b>.`
          : 'Hedefler etkisiz. Telsizden yeni emir geliyor…',
        'SONRAKİ GÖREV', () => startMission(state.missionIdx + 1));
    }
  }, 1400);
}
function missionFail(reason){
  if(!state.playing) return;
  state.playing = false;
  setTimeout(() => {
    overlay('GÖREV BAŞARISIZ', MISSIONS[state.missionIdx].ad,
      reason + '<br>Pozisyonunu koru ve tekrar dene.',
      'TEKRAR DENE', () => startMission(state.missionIdx));
  }, 1000);
}

/* ---------- tüfek viewmodel ---------- */
function buildRifle(){
  rifle = new THREE.Group();
  rifleFallback = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.9, 8), matMetal);
  barrel.rotation.x = Math.PI/2; barrel.position.set(0, 0.02, -0.55);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.75), matStock);
  stock.position.set(0, -0.03, -0.05);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.09), matStock);
  grip.position.set(0, -0.13, 0.22); grip.rotation.x = 0.35;
  const scopeT = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 10), matMetal);
  scopeT.rotation.x = Math.PI/2; scopeT.position.set(0, 0.095, -0.18);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.04, 10),
    new THREE.MeshStandardMaterial({ color: 0x0a2a3a, roughness: 0.2, metalness: 0.4 }));
  lens.rotation.x = Math.PI/2; lens.position.set(0, 0.095, -0.36);
  const mount1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.03), matMetal);
  mount1.position.set(0, 0.055, -0.08);
  const mount2 = mount1.clone(); mount2.position.z = -0.28;
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), matMetal);
  bolt.rotation.z = Math.PI/2 - 0.5; bolt.position.set(0.06, 0.03, 0.02);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), matMetal);
  knob.position.set(0.1, 0.005, 0.02);
  rifleFallback.add(barrel, stock, grip, scopeT, lens, mount1, mount2, bolt, knob);
  rifle.add(rifleFallback);
  rifleFallback.traverse(o => { if(o.isMesh) o.castShadow = false; });
  rifle.position.set(0.26, -0.24, -0.5);
  rifle.rotation.y = 0.04;
  camera.add(rifle);

  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,240,190,1)');
  rg.addColorStop(0.4, 'rgba(255,180,80,.9)');
  rg.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  flashTex = new THREE.CanvasTexture(cv);
  muzzle = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flashTex, depthWrite: false, transparent: true }));
  muzzle.scale.set(0.22, 0.22, 1);
  muzzle.position.set(0, 0.02, -1.02);
  muzzle.visible = false;
  rifle.add(muzzle);
  muzzleLight = new THREE.PointLight(0xffc070, 0, 8);
  muzzleLight.position.copy(muzzle.position);
  rifle.add(muzzleLight);

  buildXRScope();
}

function buildXRScope(){
  xrScopeTarget = new THREE.WebGLRenderTarget(512,512,{
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
    format:THREE.RGBAFormat,depthBuffer:true,stencilBuffer:false
  });
  xrScopeTarget.texture.colorSpace=THREE.SRGBColorSpace;
  xrScopeTarget.texture.name='QuestScope512';
  xrScopeCamera=new THREE.PerspectiveCamera(11,1,.08,900);
  xrScopeCamera.name='QuestOpticalCamera5x';

  xrScopeMaterial=new THREE.ShaderMaterial({
    uniforms:{
      tScope:{value:xrScopeTarget.texture},
      uAlignment:{value:0},
      uEyeOffset:{value:new THREE.Vector2()}
    },
    vertexShader:/* glsl */`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:/* glsl */`
      uniform sampler2D tScope;
      uniform float uAlignment;
      uniform vec2 uEyeOffset;
      varying vec2 vUv;
      void main(){
        vec2 p=(vUv-.5)*2.0;
        vec2 eyeP=p+uEyeOffset*.58;
        float r=length(eyeP);
        float glassMask=1.0-smoothstep(.88,1.0,r);
        vec3 magnified=texture2D(tScope,vUv-uEyeOffset*.055).rgb;
        vec3 darkGlass=vec3(.008,.018,.022);
        float relief=smoothstep(.05,.72,uAlignment)*glassMask;
        vec3 col=mix(darkGlass,magnified,relief);

        float vertical=(1.0-smoothstep(.005,.013,abs(p.x)))*step(abs(p.y),.72);
        float horizontal=(1.0-smoothstep(.005,.013,abs(p.y)))*step(abs(p.x),.72);
        float reticle=max(vertical,horizontal);
        for(int i=-4;i<=4;i++){
          float d=length(p-vec2(float(i)*.145,0.0));
          reticle=max(reticle,1.0-smoothstep(.012,.025,d));
        }
        float center=1.0-smoothstep(.018,.034,length(p));
        reticle=max(reticle,center);
        col=mix(col,vec3(.035,.018,.012),reticle*relief*.88);
        col*=glassMask*(.52+.48*uAlignment);
        gl_FragColor=vec4(col,1.0);
      }`,
    side:THREE.DoubleSide,
    depthTest:false,
    depthWrite:false,
    toneMapped:false
  });

  xrScopeLens=new THREE.Mesh(new THREE.CircleGeometry(.036,48),xrScopeMaterial);
  xrScopeLens.name='QuestOpticalEyepiece';
  xrScopeLens.position.set(0,.098,-.005);
  xrScopeLens.renderOrder=300;
  xrScopeRing=new THREE.Mesh(
    new THREE.TorusGeometry(.041,.006,10,40),
    new THREE.MeshStandardMaterial({color:0x090b0c,metalness:.72,roughness:.34})
  );
  xrScopeRing.position.copy(xrScopeLens.position);
  xrScopeRing.position.z-=.002;
  xrScopeAnchor=new THREE.Object3D();
  xrScopeAnchor.name='QuestScopeObjectiveAnchor';
  xrScopeAnchor.position.set(0,.098,-.42);
  rifle.add(xrScopeLens,xrScopeRing,xrScopeAnchor);
  xrScopeLens.visible=xrScopeRing.visible=DEV_SCOPE_PREVIEW;
}

async function loadRifleModel(){
  try{
    const gltf = await new GLTFLoader().loadAsync(
      import.meta.env.BASE_URL + 'models/AK47Scope.glb');
    const model = gltf.scene;
    model.name = 'AK47ScopePBR';
    model.scale.setScalar(0.66);
    model.rotation.y = -Math.PI / 2;
    model.position.set(0, -0.015, -0.35);
    model.traverse(o => {
      if(!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = false;
      if(o.material){
        o.material.side = THREE.FrontSide;
        o.material.needsUpdate = true;
      }
    });
    rifle.add(model);
    rifle.remove(rifleFallback);
  }catch(err){
    console.warn('PBR tüfek modeli yüklenemedi; yedek model kullanılıyor.', err);
  }
}

/* ---------- ateş ---------- */
function puff(point){
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flashTex, color: 0xd8c8a8, transparent: true, opacity: 0.8, depthWrite: false }));
  s.position.copy(point); s.scale.set(0.4, 0.4, 1);
  scene.add(s);
  particles.push({ s, life: 0.5, t: 0 });
}

function fire(origin = null, direction = null){
  if(!state.playing || state.reloading || state.boltT > 0) return;
  if(state.ammo <= 0){
    sndClick(300); showMsg('ŞARJÖR BOŞ — [R]', 'var(--red)', 1200); return;
  }
  state.ammo--; state.boltT = 1.15; state.recoil = 1;
  sndShot();
  muzzle.visible = true; muzzleLight.intensity = 30;
  setTimeout(() => { muzzle.visible = false; muzzleLight.intensity = 0; }, 60);

  const spread = (state.scoped || xrScopeActive) ? 0.0012 : 0.02;
  const dir = direction ? direction.clone() : new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  dir.add(new THREE.Vector3((Math.random()-0.5)*spread, (Math.random()-0.5)*spread, 0)).normalize();
  const rayOrigin = origin ? origin.clone() : camera.getWorldPosition(new THREE.Vector3());
  const pool = solids.concat(enemies.filter(e => !e.dead).map(e => e.grp));
  raycaster.set(rayOrigin,dir); raycaster.far=600;
  const probeHits=raycaster.intersectObjects(pool,true);
  const ballisticRange=probeHits.length?probeHits[0].distance:(currentRange||120);
  const drift=windDeflection(ballisticRange,dir);
  const right=new THREE.Vector3().crossVectors(dir,new THREE.Vector3(0,1,0)).normalize();
  const correction=right.clone().multiplyScalar(state.windageMil/1000);
  const residual=drift.clone().addScaledVector(right,state.windageMil/1000*ballisticRange);
  state.lastDriftCm=Math.round(residual.length()*100);
  dir.add(correction).add(drift.multiplyScalar(1/Math.max(1,ballisticRange))).normalize();
  raycaster.set(rayOrigin, dir); raycaster.far = 600;
  const hits = raycaster.intersectObjects(pool, true);
  if(!hits.length){ updateHUD(); return; }

  const hit = hits[0];
  let o = hit.object, enemy = null;
  while(o){
    if(o.userData && o.userData.enemy){ enemy = o.userData.enemy; break; }
    o = o.parent;
  }

  if(enemy && !enemy.dead){
    // kafadan vuruş: isabet yüksekliği askere göre > 1.45 m
    const localY = hit.point.y - enemy.grp.position.y;
    onKill(enemy, hit.distance, localY > 1.45);
  }else{
    puff(hit.point);
  }
  updateHUD();
}

function onKill(e, dist, headshot){
  killAnim(e);
  sndHit();
  const hm = $('hitmark');
  hm.style.opacity = 1;
  setTimeout(() => hm.style.opacity = 0, 220);

  if(e.isTarget){
    const pts = 200 + Math.round(dist) + (headshot ? 150 : 0);
    state.score += pts;
    state.targetsLeft--;
    feed((headshot ? 'KAFADAN! ' : 'İSABET ') + Math.round(dist) + 'm  +' + pts);
    if(state.targetsLeft <= 0){
      showMsg('GÖREV TAMAM', 'var(--green)', 2000);
      missionComplete();
    }
  }else{
    state.wrongShots++;
    state.score = Math.max(0, state.score - 250);
    feed('YANLIŞ HEDEF  −250');
    showMsg('YANLIŞ HEDEF! ' + (state.wrongShots >= 2 ? '' : 'Bir hata daha görevi bitirir.'),
      'var(--red)', 2000);
    if(state.wrongShots >= 2){
      missionFail('Yanlış hedeflere ateş ettin, düşman alarma geçti.');
    }
  }
  updateHUD();
}

function reload(){
  if(state.reloading || state.ammo === 5 || state.reserve <= 0 || !state.playing) return;
  state.reloading = true; state.reloadT = 2.2;
  sndClick(600);
  updateHUD();
}

function setScoped(v){
  if(v === state.scoped) return;
  state.scoped = v;
  state.fovT = v ? 11 : 62;
  rifle.visible = !v;
  $('scope').style.display = v ? 'block' : 'none';
  $('dot').style.display = (state.playing && !v) ? 'block' : 'none';
  sndClick(v ? 1100 : 700);
}

function adjustWindage(delta){
  if(!state.playing) return;
  const next=Math.max(-5,Math.min(5,state.windageMil+delta));
  state.windageMil=Math.round(next*10)/10;
  sndClick(delta<0?620:760);
  updateWindHUD(currentRange); updateXRHUD();
  const marker=state.windageMil<0?'←':state.windageMil>0?'→':'•';
  showMsg(`DÜRBÜN ${marker} ${Math.abs(state.windageMil).toFixed(1)} MIL`,'var(--cyan)',750);
}

function clampAim(){
  state.yaw   = Math.max(-YAW_LIM, Math.min(YAW_LIM, state.yaw));
  state.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, state.pitch));
}

/* ---------- girişler ---------- */
function bindInputs(canvas){
  if(!IS_TOUCH){
    document.addEventListener('mousemove', e => {
      if(!state.playing || document.pointerLockElement !== canvas) return;
      const sens = state.scoped ? 0.00045 : 0.0021;
      state.yaw   -= e.movementX * sens;
      state.pitch -= e.movementY * sens;
      clampAim();
    });
    document.addEventListener('mousedown', e => {
      if(!state.playing) return;
      if(document.pointerLockElement !== canvas){ canvas.requestPointerLock(); return; }
      if(e.button === 0) fire();
      if(e.button === 2) setScoped(true);
    });
    document.addEventListener('mouseup', e => { if(e.button === 2) setScoped(false); });
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('keydown', e => {
      if(e.key === 'Shift') state.holdBreath = true;
      if(e.key === 'r' || e.key === 'R') reload();
      if(e.key === 'q' || e.key === 'Q') adjustWindage(-.1);
      if(e.key === 'e' || e.key === 'E') adjustWindage(.1);
    });
    document.addEventListener('keyup', e => { if(e.key === 'Shift') state.holdBreath = false; });
  }else{
    ['btnFire','btnScope','btnBreath','btnReload','btnWindLeft','btnWindRight'].forEach(id => {
      $(id).style.display = 'flex';
    });
    $('ovlKeys').innerHTML =
      'SÜRÜKLE — Nişan · ATEŞ — Vur<br>DÜRBÜN — Yakınlaş · ←/→ — Rüzgâr düzeltme';

    let aimId = null, lastX = 0, lastY = 0;
    canvas.addEventListener('touchstart', e => {
      for(const t of e.changedTouches){
        if(aimId === null){ aimId = t.identifier; lastX = t.clientX; lastY = t.clientY; }
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
      for(const t of e.changedTouches){
        if(t.identifier === aimId && state.playing){
          const sens = state.scoped ? 0.0012 : 0.005;
          state.yaw   -= (t.clientX - lastX) * sens;
          state.pitch -= (t.clientY - lastY) * sens;
          lastX = t.clientX; lastY = t.clientY;
          clampAim();
        }
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', e => {
      for(const t of e.changedTouches) if(t.identifier === aimId) aimId = null;
    });

    $('btnFire').addEventListener('touchstart', e => { e.preventDefault(); fire(); });
    $('btnScope').addEventListener('touchstart', e => { e.preventDefault(); setScoped(!state.scoped); });
    $('btnBreath').addEventListener('touchstart', e => { e.preventDefault(); state.holdBreath = true; });
    $('btnBreath').addEventListener('touchend',   e => { e.preventDefault(); state.holdBreath = false; });
    $('btnReload').addEventListener('touchstart', e => { e.preventDefault(); reload(); });
    const bindWindHold=(id,delta) => {
      let repeat=null;
      const stop=e => { if(e) e.preventDefault(); clearInterval(repeat); repeat=null; };
      $(id).addEventListener('touchstart',e => {
        e.preventDefault(); adjustWindage(delta);
        clearInterval(repeat); repeat=setInterval(() => adjustWindage(delta),120);
      });
      $(id).addEventListener('touchend',stop);
      $(id).addEventListener('touchcancel',stop);
    };
    bindWindHold('btnWindLeft',-.1); bindWindHold('btnWindRight',.1);
  }
}

function buildXRHUD(){
  xrHudCanvas = document.createElement('canvas');
  xrHudCanvas.width = 640; xrHudCanvas.height = 190;
  xrHudTexture = new THREE.CanvasTexture(xrHudCanvas);
  xrHudTexture.colorSpace = THREE.SRGBColorSpace;
  xrHud = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.215),
    new THREE.MeshBasicMaterial({ map:xrHudTexture, transparent:true, depthTest:false })
  );
  xrHud.position.set(0, -0.36, -1.05);
  xrHud.renderOrder = 1000;
  xrHud.visible = false;
  camera.add(xrHud);
  updateXRHUD();
}

function bindXRInputs(){
  for(let i = 0; i < 2; i++){
    const controller = renderer.xr.getController(i);
    controller.userData.xrIndex=i;
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0,0,-1)]),
      new THREE.LineBasicMaterial({ color:i === 0 ? 0x46e6ff : 0xffb454 })
    );
    ray.scale.z = 35;
    controller.add(ray);
    controller.addEventListener('selectstart', () => {
      const weaponController=controller===xrRifleController && xrScopeAnchor;
      const origin = weaponController
        ? muzzle.getWorldPosition(new THREE.Vector3())
        : controller.getWorldPosition(new THREE.Vector3());
      const direction = new THREE.Vector3(0,0,-1).applyQuaternion(
        weaponController
          ? xrScopeAnchor.getWorldQuaternion(new THREE.Quaternion())
          : controller.getWorldQuaternion(new THREE.Quaternion()));
      fire(origin, direction);
    });
    controller.addEventListener('squeezestart', reload);
    controller.addEventListener('connected',event => {
      controller.userData.xrConnected=true;
      controller.userData.handedness=event.data?.handedness || '';
      if(xrPresenting && (controller.userData.handedness==='right' || !xrRifleController)){
        attachRifleToXRController();
      }
    });
    controller.addEventListener('disconnected',() => {
      controller.userData.xrConnected=false;
      if(xrRifleController===controller) xrRifleController=null;
    });
    playerRig.add(controller);
    xrControllers.push(controller);
  }
}

function preferredXRController(){
  return xrControllers.find(c=>c.userData.xrConnected && c.userData.handedness==='right')
    || xrControllers.find(c=>c.userData.xrConnected)
    || xrControllers[0];
}

function attachRifleToXRController(){
  const controller=preferredXRController();
  if(!controller || !rifle) return;
  xrRifleController=controller;
  controller.add(rifle);
  // Quest Touch tutuşunda namlu -Z, dipçik ve göz merceği +Z yönündedir.
  rifle.position.set(0.03,-0.045,-0.245);
  rifle.rotation.set(-0.08,0,0);
  rifle.visible=true;
}

function xrStick(source){
  const axes=source?.gamepad?.axes;
  if(!axes?.length) return null;
  return axes.length>=4 ? {x:axes[2]||0,y:axes[3]||0} : {x:axes[0]||0,y:axes[1]||0};
}

function updateXRWindage(dt){
  if(!xrPresenting) return;
  xrWindageCooldown=Math.max(0,xrWindageCooldown-dt);
  if(xrWindageCooldown>0) return;
  const session=renderer.xr.getSession();
  if(!session) return;
  for(const source of session.inputSources){
    if(source.handedness==='left') continue;
    const stick=xrStick(source);
    if(!stick) continue;
    const x=stick.x;
    if(Math.abs(x)>.68){
      adjustWindage(Math.sign(x)*.1);
      xrWindageCooldown=.2;
      break;
    }
  }
}

function updateXRLocomotion(dt){
  if(!xrPresenting || !state.playing) return;
  const session=renderer.xr.getSession();
  if(!session) return;
  const sources=Array.from(session.inputSources);
  const source=sources.find(s=>s.handedness==='left') || sources[0];
  const stick=xrStick(source);
  if(!stick) return;
  const magnitude=Math.hypot(stick.x,stick.y);
  if(magnitude<=XR_STICK_DEADZONE) return;

  const xrCam=renderer.xr.getCamera(camera);
  const headCam=xrCam?.isArrayCamera && xrCam.cameras?.length ? xrCam.cameras[0] : (xrCam||camera);
  headCam.getWorldDirection(xrMoveForward);
  xrMoveForward.y=0;
  if(xrMoveForward.lengthSq()<.0001) xrMoveForward.set(0,0,-1);
  else xrMoveForward.normalize();
  xrMoveRight.crossVectors(xrMoveForward,xrWorldUp).normalize();

  const strength=Math.min(1,(magnitude-XR_STICK_DEADZONE)/(1-XR_STICK_DEADZONE));
  const step=XR_MOVE_SPEED*strength*dt;
  playerRig.position.addScaledVector(xrMoveRight,(stick.x/magnitude)*step);
  playerRig.position.addScaledVector(xrMoveForward,(-stick.y/magnitude)*step);

  xrMoveOffset.set(playerRig.position.x-xrHomePos.x,playerRig.position.z-xrHomePos.z);
  if(xrMoveOffset.length()>XR_MOVE_RADIUS){
    xrMoveOffset.setLength(XR_MOVE_RADIUS);
    playerRig.position.x=xrHomePos.x+xrMoveOffset.x;
    playerRig.position.z=xrHomePos.z+xrMoveOffset.y;
  }
  // Oyuncu samanlık/mevzi katında kalır; analog hareket düşey konumu değiştirmez.
  playerRig.position.y=xrHomePos.y;
}

function smoothRange(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

function measureScopeEye(eye,out){
  xrToEye.copy(eye).sub(xrLensPos);
  out.axial=xrToEye.dot(xrScopeBack);
  out.lateralX=xrToEye.dot(xrScopeRight);
  out.lateralY=xrToEye.dot(xrScopeUp);
  const lateral=Math.hypot(out.lateralX,out.lateralY);
  // Quest'te doğal tüfek tutuşu 10–70 cm arasında değişir; göz kutusu tek göze göre ölçülür.
  const eyeRelief=smoothRange(.015,.09,out.axial)*(1-smoothRange(.56,.78,out.axial));
  const centering=1-smoothRange(.025,.11,lateral);
  out.score=out.axial>0 ? eyeRelief*centering : 0;
  return out;
}

export function renderXRScope(dt){
  if(!xrPresenting || !renderer?.xr?.isPresenting || !xrScopeLens || !xrScopeAnchor) return;
  scene.updateMatrixWorld(true);

  const xrCam=renderer.xr.getCamera(camera);
  let measure=xrEyeMeasureA;
  if(xrCam?.isArrayCamera && xrCam.cameras?.length>=2){
    xrCam.cameras[0].getWorldPosition(xrEyeA);
    xrCam.cameras[1].getWorldPosition(xrEyeB);
  }else{
    (xrCam||camera).getWorldPosition(xrEyePos);
  }

  xrScopeLens.getWorldPosition(xrLensPos);
  xrScopeAnchor.getWorldPosition(xrAnchorPos);
  xrScopeLens.getWorldQuaternion(xrScopeQuat);
  // Model dönüşünden bağımsız gerçek optik eksen: objektiften göz merceğine doğru.
  xrScopeBack.copy(xrLensPos).sub(xrAnchorPos).normalize();
  xrScopeRight.set(1,0,0).applyQuaternion(xrScopeQuat).normalize();
  xrScopeUp.set(0,1,0).applyQuaternion(xrScopeQuat).normalize();
  if(xrCam?.isArrayCamera && xrCam.cameras?.length>=2){
    measureScopeEye(xrEyeA,xrEyeMeasureA);
    measureScopeEye(xrEyeB,xrEyeMeasureB);
    measure=xrEyeMeasureA.score>=xrEyeMeasureB.score?xrEyeMeasureA:xrEyeMeasureB;
    xrEyePos.copy(measure===xrEyeMeasureA?xrEyeA:xrEyeB);
  }else{
    measureScopeEye(xrEyePos,xrEyeMeasureA);
  }
  const target=measure.score;
  xrScopeAlignment+=(target-xrScopeAlignment)*Math.min(1,dt*13);
  xrScopeActive=xrScopeAlignment>.22;
  xrScopeMaterial.uniforms.uAlignment.value=xrScopeAlignment;
  xrScopeMaterial.uniforms.uEyeOffset.value.set(
    Math.max(-1,Math.min(1,measure.lateralX/.09)),
    Math.max(-1,Math.min(1,measure.lateralY/.09))
  );

  // Mercek uzaktayken ikinci sahne çizilmez; aktifken Quest yükünü azaltmak için 36 Hz güncellenir.
  if(xrScopeAlignment<.015 || (++xrScopeFrame&1)!==0) return;
  xrScopeAnchor.getWorldQuaternion(xrScopeQuat);
  xrScopeCamera.position.copy(xrAnchorPos);
  xrScopeCamera.quaternion.copy(xrScopeQuat);
  xrScopeCamera.updateMatrixWorld(true);

  const previousTarget=renderer.getRenderTarget();
  const previousXREnabled=renderer.xr.enabled;
  const previousShadowUpdate=renderer.shadowMap.autoUpdate;
  const controllerVisibility=xrControllers.map(c=>c.visible);
  const hudVisibility=xrHud?.visible;
  try{
    xrControllers.forEach(c=>c.visible=false);
    if(xrHud) xrHud.visible=false;
    renderer.xr.enabled=false;
    renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(xrScopeTarget);
    renderer.clear(true,true,true);
    renderer.render(scene,xrScopeCamera);
  }finally{
    renderer.setRenderTarget(previousTarget);
    renderer.xr.enabled=previousXREnabled;
    renderer.shadowMap.autoUpdate=previousShadowUpdate;
    xrControllers.forEach((c,i)=>c.visible=controllerVisibility[i]);
    if(xrHud) xrHud.visible=hudVisibility;
  }
}

export function setXRPresenting(active){
  xrPresenting = active;
  xrScopeActive=false; xrScopeAlignment=0; xrScopeFrame=0;
  xrRifleController=null;
  if(xrHud) xrHud.visible = active;
  if(xrScopeLens) xrScopeLens.visible=active;
  if(xrScopeRing) xrScopeRing.visible=active;
  if(!rifle) return;
  if(active && xrControllers[0]){
    setScoped(false);
    attachRifleToXRController();
    $('dot').style.display = 'none';
  }else{
    camera.add(rifle);
    rifle.position.set(0.26, -0.24, -0.5);
    rifle.rotation.set(0, 0.04, 0);
    rifle.visible = !state.scoped;
  }
}

/* ---------- dışa açık ---------- */
export async function initGame(_scene, _camera, canvas, _renderer, _playerRig){
  scene = _scene; camera = _camera;
  renderer = _renderer; playerRig = _playerRig;
  buildRifle();
  await loadRifleModel();
  buildXRHUD();
  bindInputs(canvas);
  bindXRInputs();

  $('ovlBtn').onclick = startGame;
}

export function startGame(){
  if(!scene || state.missionIdx >= 0) return;
  initAudio();
  if(!windStarted){ startWind(); windStarted = true; }
  $('ovl').style.display = 'none';
  ['hud','score','ammoPanel','rangePanel'].forEach(id => $(id).style.display = 'block');
  $('dot').style.display = xrPresenting ? 'none' : 'block';
  let firstMission=0;
  if(import.meta.env.DEV){
    const requested=Number(new URLSearchParams(location.search).get('mission'));
    if(requested>=1 && requested<=MISSIONS.length) firstMission=requested-1;
  }
  startMission(firstMission);
}

export function radioArrived(){
  const M=MISSIONS[state.missionIdx];
  missionFail(M?.arrivalReason || 'Hedef kaçış noktasına ulaştı.');
}

let rangeAcc = 0;
export function updateGame(dt, t){
  const M = MISSIONS[state.missionIdx];
  if(M?.wind){
    const gust=Math.sin(t*.47+state.missionIdx)*M.wind.gust + Math.sin(t*1.31)*M.wind.gust*.32;
    state.windSpeed=Math.max(0,M.wind.speed+gust);
    state.windX=Math.cos(M.wind.dir)*state.windSpeed;
    state.windZ=Math.sin(M.wind.dir)*state.windSpeed;
  }
  updateXRWindage(dt);
  updateXRLocomotion(dt);
  // nefes / sway
  if(state.holdBreath && state.breath > 0) state.breath = Math.max(0, state.breath - 32*dt);
  else state.breath = Math.min(100, state.breath + 16*dt);
  if(state.breath <= 0) state.holdBreath = false;
  const steady = state.holdBreath && state.breath > 0;
  const amp = state.scoped ? (steady ? 0.0006 : 0.0034) : 0.0016;
  const swX = Math.sin(t*1.7)*amp + Math.sin(t*3.1)*amp*0.4;
  const swY = Math.cos(t*1.3)*amp*0.85 + Math.cos(t*2.6)*amp*0.35;

  state.recoil = Math.max(0, state.recoil - dt*3.2);
  const kick = state.recoil*state.recoil*0.028;

  if(!xrPresenting){
    camera.rotation.y = state.yaw + swX;
    camera.rotation.x = state.pitch + swY + kick;
    camera.fov += (state.fovT - camera.fov) * Math.min(1, dt*10);
    camera.updateProjectionMatrix();

    rifle.position.x = 0.26 + swX*8;
    rifle.position.y = -0.24 + swY*8 + Math.sin(t*1.1)*0.004;
    rifle.position.z = -0.5 + state.recoil*0.09;
  }

  if(state.boltT > 0){
    state.boltT -= dt;
    if(state.boltT <= 0 && state.ammo > 0) sndClick(800);
  }
  if(state.reloading){
    state.reloadT -= dt;
    if(state.reloadT <= 0){
      const need = 5 - state.ammo, take = Math.min(need, state.reserve);
      state.ammo += take; state.reserve -= take; state.reloading = false;
      sndClick(1000); updateHUD();
    }
  }

  if(state.playing && M && M.timed){
    state.missionTimer -= dt;
    $('timer').textContent = 'SÜRE ' + Math.max(0, Math.ceil(state.missionTimer));
    updateXRHUD();
    if(state.missionTimer <= 0) missionFail(M.timeoutReason || 'Süre doldu — hedef kaçtı.');
  }

  // parçacıklar
  for(let i = particles.length-1; i >= 0; i--){
    const p = particles[i];
    p.t += dt;
    const k = p.t / p.life;
    p.s.scale.setScalar(0.4 + k*1.2);
    p.s.material.opacity = 0.8*(1-k);
    if(k >= 1){ scene.remove(p.s); particles.splice(i, 1); }
  }

  // mesafe göstergesi
  rangeAcc += dt;
  if(rangeAcc > 0.1 && state.playing){
    rangeAcc = 0;
    raycaster.setFromCamera(centerV2, camera);
    raycaster.far = 600;
    const pool = solids.concat(enemies.filter(e => !e.dead).map(e => e.grp));
    const hits = raycaster.intersectObjects(pool, true);
    currentRange=hits.length?hits[0].distance:0;
    $('rangeTxt').textContent = currentRange ? Math.round(currentRange) + ' m' : '—';
    updateWindHUD(currentRange);
    setWindStrength(state.windSpeed);
    updateXRHUD();
  }
}
