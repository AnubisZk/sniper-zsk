import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* Statik dünya: gökyüzü, ışıklar, arazi, samanlık, çiftlik.
   solids: ışın testine giren geometri havuzu. */

export const solids = [];
const windCrowns = [], clouds = [], smokePuffs = [], birds = [], forestMist = [];

export function updateWorld(dt, t){
  windCrowns.forEach(w => {
    w.o.rotation.z = w.baseZ + Math.sin(t*0.65 + w.phase)*0.025;
    w.o.rotation.x = w.baseX + Math.cos(t*0.48 + w.phase)*0.012;
  });
  clouds.forEach((c, i) => {
    c.position.x += dt*(0.7 + i*0.08);
    if(c.position.x > 250) c.position.x = -250;
  });
  smokePuffs.forEach((p, i) => {
    const k = (t*0.075 + p.phase) % 1;
    p.o.position.set(p.x + Math.sin(t*0.45+i)*k*1.2, p.y + k*12, p.z);
    p.o.scale.setScalar(0.55 + k*2.8);
    p.o.material.opacity = (1-k)*0.2;
  });
  birds.forEach((b, i) => {
    b.position.x += dt*(4.5 + i*0.35);
    if(b.position.x > 180) b.position.x = -180;
    b.position.y = b.userData.baseY + Math.sin(t*1.2 + i)*0.8;
    b.rotation.z = Math.sin(t*5 + i)*0.12;
  });
  forestMist.forEach((m,i) => {
    m.position.x += dt*(.10+i*.012);
    if(m.position.x>191) m.position.x=141;
    m.material.opacity=.035+Math.sin(t*.24+i)*.012;
  });
}

export function terrainH(x, z){
  const fade = Math.min(Math.max((-z - 8) / 25, 0), 1);
  return fade * ( Math.sin(x*0.030)*1.4 + Math.cos(z*0.024 + x*0.011)*1.1
                + Math.sin((x+z)*0.05)*0.4 );
}

/* ---- prosedürel dokular ---- */
function noiseTex(base, spots, dens, size = 128){
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for(let i = 0; i < dens; i++){
    g.fillStyle = spots[(Math.random()*spots.length)|0];
    g.globalAlpha = 0.14 + Math.random()*0.3;
    const w = 1 + Math.random()*5;
    g.fillRect(Math.random()*size, Math.random()*size, w, w*(0.3+Math.random()*3));
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const matWood  = new THREE.MeshStandardMaterial({
  map: noiseTex('#6e4a2c', ['#5a3a20','#7d5836','#4a2f18'], 700), roughness: 0.9 });
export const matWoodD = new THREE.MeshStandardMaterial({ color: 0x3f2b18, roughness: 0.95 });
export const matHay   = new THREE.MeshStandardMaterial({
  map: noiseTex('#c99a3f', ['#e0b45a','#a87c2c','#8f6a24'], 1400), roughness: 1.0 });
export const matMetal = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.45, metalness: 0.7 });
export const matStock = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 });

function addSolid(scene, mesh, cast = true, receive = true){
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  scene.add(mesh); solids.push(mesh);
  return mesh;
}

function addPath(scene, points, width){
  const verts = [], uvs = [], indices = [];
  points.forEach((p, i) => {
    const prev = points[Math.max(0, i-1)], next = points[Math.min(points.length-1, i+1)];
    const dx = next[0]-prev[0], dz = next[1]-prev[1], len = Math.hypot(dx,dz) || 1;
    const nx = -dz/len, nz = dx/len;
    for(const s of [-1,1]){
      const x = p[0] + nx*width*0.5*s, z = p[1] + nz*width*0.5*s;
      verts.push(x, terrainH(x,z)+0.035, z); uvs.push((s+1)*0.5, i*0.7);
    }
    if(i < points.length-1){
      const n=i*2; indices.push(n,n+2,n+1,n+1,n+2,n+3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices); geo.computeVertexNormals();
  const tex = noiseTex('#76563a',['#5f432c','#92704a','#4d3828'],500);
  tex.repeat.set(2,8);
  const path = new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:tex,roughness:1}));
  path.receiveShadow = true; scene.add(path);
}

let truckAssetPromise = null;
const environmentAssetPromises = new Map();

function addEnvironmentPack(scene, file, name, x, z, rotation=0, yOffset=0){
  if(!environmentAssetPromises.has(file)){
    environmentAssetPromises.set(file,new GLTFLoader().loadAsync(
      import.meta.env.BASE_URL + `models/${file}`));
  }
  environmentAssetPromises.get(file).then(gltf => {
    const model=gltf.scene.clone(true);
    model.name=name;
    model.position.set(x,terrainH(x,z)+yOffset,z);
    model.rotation.y=rotation;
    model.traverse(o => {
      if(!o.isMesh) return;
      o.castShadow=true; o.receiveShadow=true; o.frustumCulled=true;
      if(o.material){
        o.material.envMapIntensity=.72;
        o.material.needsUpdate=true;
      }
    });
    scene.add(model); solids.push(model);
  }).catch(err => console.warn(`${name} yüklenemedi.`,err));
}

function addWWIITruck(scene, x, z, rotation = 0){
  truckAssetPromise ||= new GLTFLoader().loadAsync(
    import.meta.env.BASE_URL + 'models/WWIITruck.glb');
  truckAssetPromise.then(gltf => {
    const model = gltf.scene.clone(true);
    model.name = 'BlenderWWIITransportTruck';
    model.position.set(x, terrainH(x, z), z);
    model.rotation.y = rotation;
    model.traverse(o => {
      if(!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    });
    scene.add(model);
    solids.push(model);
  }).catch(err => console.warn('Blender kamyon modeli yüklenemedi.', err));
}

function addForestCheckpoint(scene){
  const wood = new THREE.MeshStandardMaterial({ color:0x43301f, roughness:1 });
  const canvas = new THREE.MeshStandardMaterial({ color:0x6b704d, roughness:.98 });
  const sand = new THREE.MeshStandardMaterial({ color:0x8b7655, roughness:1 });
  const wire = new THREE.MeshStandardMaterial({ color:0x282a27, metalness:.65, roughness:.55 });

  addPath(scene, [[154,-118],[158,-140],[166,-160],[174,-181],[182,-205]], 6.5);
  addPath(scene, [[166,-160],[146,-174],[132,-196]], 3.2);
  addEnvironmentPack(scene,'MeshyForestPassQuest.glb','MeshyForestPassQuest',166,-176,0,.05);
  addWWIITruck(scene, 171, -174, -0.33);
  addWWIITruck(scene, 180, -192, -0.26);

  const mistCv=document.createElement('canvas'); mistCv.width=128; mistCv.height=48;
  const mistG=mistCv.getContext('2d');
  const mistGrad=mistG.createRadialGradient(64,24,2,64,24,62);
  mistGrad.addColorStop(0,'rgba(205,218,214,.65)');
  mistGrad.addColorStop(1,'rgba(185,201,199,0)');
  mistG.fillStyle=mistGrad; mistG.fillRect(0,0,128,48);
  const mistTex=new THREE.CanvasTexture(mistCv);
  for(let i=0;i<12;i++){
    const mist=new THREE.Sprite(new THREE.SpriteMaterial({
      map:mistTex,transparent:true,opacity:.04,depthWrite:false,fog:true }));
    const x=145+Math.random()*42,z=-145-Math.random()*68;
    mist.position.set(x,terrainH(x,z)+1.5+Math.random()*2.5,z);
    mist.scale.set(15+Math.random()*15,3.5+Math.random()*3,1);
    scene.add(mist); forestMist.push(mist);
  }

  // Gözetleme kulesi ve çevresindeki kontrol noktası.
  const tx=145, tz=-182, ty=terrainH(tx,tz);
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    const leg=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(.28,6,.28),wood));
    leg.position.set(tx+sx*1.7,ty+3,tz+sz*1.7);
  }
  const deck=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(4.2,.28,4.2),wood));
  deck.position.set(tx,ty+5.65,tz);
  for(const [x,z,ry] of [[tx, tz-2,0],[tx-2,tz,Math.PI/2],[tx+2,tz,Math.PI/2]]){
    const wall=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(4,.9,.16),wood));
    wall.position.set(x,ty+6.15,z); wall.rotation.y=ry;
  }
  const roof=addSolid(scene,new THREE.Mesh(new THREE.ConeGeometry(3.3,1.35,4),canvas));
  roof.position.set(tx,ty+7.2,tz); roof.rotation.y=Math.PI/4;
  const ladder=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(.16,5.5,.16),wood));
  ladder.position.set(tx+2.25,ty+2.8,tz+1.7); ladder.rotation.z=-.12;

  for(let i=0;i<16;i++){
    const a=-1.2+i*.16, r=8.4+Math.sin(i*.8)*.4;
    const x=159+Math.cos(a)*r, z=-176+Math.sin(a)*r;
    const bag=addSolid(scene,new THREE.Mesh(new THREE.CapsuleGeometry(.28,.75,3,8),sand));
    bag.position.set(x,terrainH(x,z)+.34,z); bag.rotation.z=Math.PI/2; bag.rotation.y=-a;
  }
  for(let i=0;i<3;i++){
    const barrier=new THREE.Group();
    const poleA=new THREE.Mesh(new THREE.BoxGeometry(.16,1.7,.16),wood);
    const poleB=poleA.clone(); poleA.position.x=-2.2; poleB.position.x=2.2;
    const beam=new THREE.Mesh(new THREE.BoxGeometry(4.8,.18,.18),wire); beam.position.y=.8;
    barrier.add(poleA,poleB,beam);
    const x=166+i*5,z=-160-i*12;
    barrier.position.set(x,terrainH(x,z),z); barrier.rotation.y=-.22;
    barrier.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    scene.add(barrier); solids.push(barrier);
  }

  // Bu bölgeyi çiftlikten görsel olarak ayıran sık çam kuşağı.
  const trunkG=new THREE.CylinderGeometry(.22,.38,3.8,7);
  const crownG=new THREE.ConeGeometry(1.9,5.4,8);
  const trunkM=new THREE.MeshStandardMaterial({color:0x38291e,roughness:1});
  const pineM=new THREE.MeshStandardMaterial({color:0x263d2b,roughness:1});
  for(let i=0;i<58;i++){
    const a=Math.random()*Math.PI*2, r=19+Math.random()*39;
    const x=160+Math.cos(a)*r, z=-176+Math.sin(a)*r;
    // Nişancı mevzisinden konvoya uzanan ateş koridorunu açık tut.
    if(x>143 && x<191 && z>-216 && z<-114) continue;
    const y=terrainH(x,z), s=.8+Math.random()*.55;
    const tr=new THREE.Mesh(trunkG,trunkM); tr.position.set(x,y+1.9*s,z); tr.scale.y=s;
    const cr=new THREE.Mesh(crownG,pineM); cr.position.set(x,y+4.4*s,z); cr.scale.setScalar(s);
    addSolid(scene,tr); addSolid(scene,cr);
    windCrowns.push({o:cr,baseX:0,baseZ:0,phase:Math.random()*Math.PI*2});
  }
}

function addRuinedVillage(scene){
  const stone = new THREE.MeshStandardMaterial({
    map:noiseTex('#777064',['#524d47','#9a9080','#3f3d39'],900), roughness:1 });
  const brick = new THREE.MeshStandardMaterial({ color:0x68463a, roughness:.98 });
  const charred = new THREE.MeshStandardMaterial({ color:0x211f1c, roughness:1 });

  addPath(scene, [[-180,-145],[-180,-170],[-176,-197],[-184,-225],[-198,-246]], 5.5);
  addPath(scene, [[-177,-194],[-154,-207],[-138,-226]], 3.4);
  addEnvironmentPack(scene,'MeshyWarVillageQuest.glb','MeshyWarVillageQuest',-180,-224,.08,.05);

  const wall=(x,z,w,h,ry=0) => {
    const y=terrainH(x,z);
    const m=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(w,h,.48),stone));
    m.position.set(x,y+h/2,z); m.rotation.y=ry;
    return m;
  };
  const ruin=(x,z,rot=0) => {
    const g=new THREE.Group();
    const y=terrainH(x,z);
    const pieces=[
      [-4,-2.8,4.1,4.8,0], [2.8,-2.8,2.4,3.2,0],
      [-4,0,5.8,2.7,Math.PI/2], [4,0,5.8,4.1,Math.PI/2],
      [-2.5,2.8,3.1,2.2,0], [3,2.8,2,4.4,0]
    ];
    for(const [px,pz,w,h,ry] of pieces){
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,.46),stone);
      m.position.set(px,h/2,pz); m.rotation.y=ry; m.castShadow=m.receiveShadow=true; g.add(m);
    }
    for(let i=0;i<9;i++){
      const rubble=new THREE.Mesh(new THREE.DodecahedronGeometry(.35+Math.random()*.45,0),i%3?stone:brick);
      rubble.position.set((Math.random()-.5)*8,.2+Math.random()*.25,(Math.random()-.5)*6);
      rubble.scale.set(1.4,.65,1); rubble.rotation.set(Math.random(),Math.random()*Math.PI,Math.random());
      rubble.castShadow=true; rubble.receiveShadow=true; g.add(rubble);
    }
    g.position.set(x,y,z); g.rotation.y=rot;
    scene.add(g); solids.push(g);
  };
  ruin(-198,-203,.18); ruin(-156,-215,-.28); ruin(-201,-238,-.12); ruin(-158,-248,.22);
  wall(-181,-231,9,2.2,.08);

  // Yıkılmış kilise kulesi, görev hedefinin uzaktan okunmasını sağlar.
  const cx=-180,cz=-218,cy=terrainH(cx,cz);
  const tower=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(5.2,9,5.2),stone));
  tower.position.set(cx,cy+4.5,cz);
  const broken=addSolid(scene,new THREE.Mesh(new THREE.ConeGeometry(3.8,3.5,4),charred));
  broken.position.set(cx+.45,cy+9.8,cz-.2); broken.rotation.set(.12,Math.PI/4,.18);
  for(let i=0;i<3;i++){
    const beam=addSolid(scene,new THREE.Mesh(new THREE.BoxGeometry(.28,6.8,.3),charred));
    beam.position.set(cx-2+i*2,cy+2.2,cz+3); beam.rotation.z=-.65+i*.35;
  }

  const ember=new THREE.PointLight(0xff5f25,10,22,2);
  ember.position.set(-194,terrainH(-194,-225)+1.2,-225); scene.add(ember);
  for(let i=0;i<7;i++){
    const puff=new THREE.Mesh(new THREE.SphereGeometry(.65,7,5),new THREE.MeshBasicMaterial({
      color:0x4b4845,transparent:true,opacity:.14,depthWrite:false }));
    scene.add(puff);
    smokePuffs.push({o:puff,x:-194,y:terrainH(-194,-225)+1,z:-225,phase:i/7});
  }
}

export function buildWorld(scene){
  scene.fog = new THREE.Fog(0xf0b47a, 70, 420);

  /* ---- gökyüzü + güneş diski ---- */
  {
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 256;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0.00, '#31456b'); gr.addColorStop(0.42, '#8d7d8a');
    gr.addColorStop(0.62, '#f0a45e'); gr.addColorStop(0.80, '#ffd9a0');
    gr.addColorStop(1.00, '#ffe9c4');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    const skyTex = new THREE.CanvasTexture(cv);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(600, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    ));
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(14,48),
      new THREE.MeshBasicMaterial({color:0xffd9a2,fog:false,toneMapped:false,side:THREE.DoubleSide})
    );
    sun.position.set(-140, 42, -560);
    scene.add(sun);

    const ccv = document.createElement('canvas'); ccv.width=256; ccv.height=128;
    const cg = ccv.getContext('2d');
    for(let i=0;i<26;i++){
      const x=30+Math.random()*196, y=45+Math.random()*40, r=18+Math.random()*34;
      const grd=cg.createRadialGradient(x,y,1,x,y,r);
      grd.addColorStop(0,'rgba(255,239,220,.38)'); grd.addColorStop(1,'rgba(255,225,205,0)');
      cg.fillStyle=grd; cg.fillRect(0,0,256,128);
    }
    const cloudTex = new THREE.CanvasTexture(ccv);
    for(let i=0;i<7;i++){
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,opacity:.32,depthWrite:false,fog:true}));
      cloud.position.set(-210+i*70,42+Math.random()*24,-120-Math.random()*260);
      cloud.scale.set(70+Math.random()*50,24+Math.random()*15,1);
      scene.add(cloud); clouds.push(cloud);
    }
  }

  /* ---- ışıklar (gölgeli güneş) ---- */
  const sunLight = new THREE.DirectionalLight(0xffc27d, 2.6);
  sunLight.position.set(-90, 55, -190);
  sunLight.target.position.set(0, 0, -50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far  = 500;
  sunLight.shadow.camera.left = -110; sunLight.shadow.camera.right = 110;
  sunLight.shadow.camera.top  =  110; sunLight.shadow.camera.bottom = -110;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);

  scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x4d3b26, 0.7));
  const coolFill=new THREE.DirectionalLight(0x9eb9d6,.42);
  coolFill.position.set(130,85,90); coolFill.target.position.set(0,0,-150);
  scene.add(coolFill,coolFill.target);
  const warmFill = new THREE.PointLight(0xffb070, 6, 25, 2);
  warmFill.position.set(0, 4.6, -1);
  scene.add(warmFill);

  /* ---- samanlık çatı katı ---- */
  {
    const floor = addSolid(scene,
      new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.24, 8.4), matWood), false, true);
    floor.position.set(0, 2.68, 1);
    floor.material.map.repeat.set(4, 4);

    const rows = [3.05, 3.55, 4.05, 4.55, 5.05, 5.55, 6.05];
    const winRows = { '4.05': 1, '4.55': 1, '5.05': 1 };
    const logGeoX = new THREE.CylinderGeometry(0.26, 0.26, 8.6, 8); logGeoX.rotateZ(Math.PI/2);
    const logGeoZ = new THREE.CylinderGeometry(0.26, 0.26, 8.6, 8); logGeoZ.rotateX(Math.PI/2);
    const segGeo  = new THREE.CylinderGeometry(0.26, 0.26, 2.7, 8); segGeo.rotateZ(Math.PI/2);

    rows.forEach(y => {
      if(winRows[y.toFixed(2)] || winRows[String(y)]){
        addSolid(scene, new THREE.Mesh(segGeo, matWood)).position.set(-2.85, y, -3.2);
        addSolid(scene, new THREE.Mesh(segGeo, matWood)).position.set( 2.85, y, -3.2);
      }else{
        addSolid(scene, new THREE.Mesh(logGeoX, matWood)).position.set(0, y, -3.2);
      }
      addSolid(scene, new THREE.Mesh(logGeoX, matWood)).position.set(0, y, 5.2);
      addSolid(scene, new THREE.Mesh(logGeoZ, matWood)).position.set(-4.2, y, 1);
      addSolid(scene, new THREE.Mesh(logGeoZ, matWood)).position.set( 4.2, y, 1);
    });

    [[-1.55, -3.2], [1.55, -3.2]].forEach(p => {
      addSolid(scene, new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 0.34), matWoodD))
        .position.set(p[0], 4.55, p[1]);
    });
    addSolid(scene, new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.16, 0.4), matWoodD))
      .position.set(0, 3.72, -3.2);

    [-1, 1].forEach(s => {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.14, 9.2), matWoodD);
      roof.position.set(s*2.35, 7.0, 1);
      roof.rotation.z = -s*0.62;
      roof.castShadow = true; roof.receiveShadow = true;
      scene.add(roof);
    });

    const bale = (x, y, z, ry) => {
      const b = addSolid(scene, new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.95), matHay));
      b.position.set(x, y, z); b.rotation.y = ry || 0;
    };
    bale(-2.6, 3.28, -1.4, 0.15); bale(-2.5, 4.24, -1.5, -0.1);
    bale(-3.0, 3.28,  0.4, 0.5);
    bale( 2.7, 3.28, -1.2, -0.3); bale( 2.9, 3.28,  0.6, 0.1);
    bale( 2.6, 4.24, -0.4, 0.35);
    bale(-1.1, 3.25, -2.5, 0.05);
    bale( 1.2, 3.25, -2.55, -0.08);

    const strawMat = new THREE.MeshStandardMaterial({
      map: matHay.map, transparent: true, opacity: 0.9, roughness: 1 });
    for(let i = 0; i < 14; i++){
      const s = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9 + Math.random(), 0.5 + Math.random()*0.5), strawMat);
      s.rotation.x = -Math.PI/2; s.rotation.z = Math.random()*Math.PI;
      s.position.set((Math.random()-0.5)*6.5, 2.815 + i*0.0012, 1 + (Math.random()-0.5)*6.5);
      s.receiveShadow = true;
      scene.add(s);
    }
  }

  /* ---- arazi ---- */
  {
    const W = 560, D = 480, SEG = 90;
    const geo = new THREE.PlaneGeometry(W, D, SEG, SEG);
    geo.rotateX(-Math.PI/2);
    const pos = geo.attributes.position;
    const colors = [];
    const cA = new THREE.Color(0x8a9a4a), cB = new THREE.Color(0xc9b45e), c = new THREE.Color();
    for(let i = 0; i < pos.count; i++){
      const x = pos.getX(i), z = pos.getZ(i) - 160;
      pos.setY(i, terrainH(x, z)); pos.setZ(i, z);
      c.copy(cA).lerp(cB, 0.5 + 0.3*Math.sin(x*0.05 + z*0.04));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const groundTex = noiseTex('#849052',['#526437','#a08f50','#6e793f','#b2a566'],2400,256);
    groundTex.repeat.set(70,60);
    const ground = addSolid(scene, new THREE.Mesh(geo,
      new THREE.MeshStandardMaterial({ map:groundTex, vertexColors:true, roughness:1 })), false, true);
    ground.position.y = 0;

    addPath(scene, [[-2,-20],[2,-38],[9,-55],[20,-66],[28,-90]], 4.2);
    addPath(scene, [[20,-62],[4,-73],[-18,-83],[-40,-98]], 2.6);

    const grassGeo = new THREE.ConeGeometry(0.035,0.38,3);
    const grassMat = new THREE.MeshStandardMaterial({color:0x65773a,roughness:1});
    const grass = new THREE.InstancedMesh(grassGeo,grassMat,750);
    const dummy = new THREE.Object3D();
    for(let i=0;i<750;i++){
      const x=(Math.random()-.5)*260, z=-18-Math.random()*230;
      const h=.55+Math.random()*1.25;
      dummy.position.set(x,terrainH(x,z)+.19*h,z);
      dummy.rotation.set(0,Math.random()*Math.PI,0);
      dummy.scale.set(.7+Math.random(),h,.7+Math.random()); dummy.updateMatrix();
      grass.setMatrixAt(i,dummy.matrix);
    }
    grass.instanceMatrix.needsUpdate=true; grass.receiveShadow=true; scene.add(grass);

    const rockMat = new THREE.MeshStandardMaterial({color:0x69665d,roughness:.96});
    for(let i=0;i<32;i++){
      const x=(Math.random()-.5)*220, z=-30-Math.random()*210;
      const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.25+Math.random()*.45,0),rockMat);
      rock.position.set(x,terrainH(x,z)+.18,z);
      rock.scale.set(1+Math.random(),.45+Math.random()*.5,.7+Math.random());
      rock.rotation.set(Math.random(),Math.random()*Math.PI,Math.random());
      addSolid(scene,rock,true,true);
    }
  }

  /* ---- ağaçlar ---- */
  {
    const trunkG = new THREE.CylinderGeometry(0.25, 0.4, 3, 6);
    const crownG = new THREE.IcosahedronGeometry(2.2, 1);
    const trunkM = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 1 });
    for(let i = 0; i < 46; i++){
      const x = (Math.random()-0.5)*300;
      const z = -30 - Math.random()*260;
      if(Math.abs(x) < 12 && z > -60) continue;
      if(x>143 && x<191 && z>-216 && z<-114) continue;
      if(x>-214 && x<-142 && z>-265 && z<-142) continue;
      const y = terrainH(x, z);
      const crownM = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(0.22 + Math.random()*0.06, 0.45, 0.28 + Math.random()*0.1),
        roughness: 1 });
      const tr = new THREE.Mesh(trunkG, trunkM); tr.position.set(x, y + 1.5, z);
      const cr = new THREE.Mesh(crownG, crownM);
      cr.position.set(x, y + 3.6 + Math.random(), z);
      const s=0.7+Math.random()*0.8;
      cr.scale.set(s*(.8+Math.random()*.35),s*(.9+Math.random()*.35),s*(.8+Math.random()*.3));
      cr.rotation.set(Math.random()*.3,Math.random()*Math.PI,Math.random()*.2);
      addSolid(scene, tr); addSolid(scene, cr);
      windCrowns.push({o:cr,baseX:cr.rotation.x,baseZ:cr.rotation.z,phase:Math.random()*Math.PI*2});
    }

    const birdGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-.7,0,0),new THREE.Vector3(0,.2,0),new THREE.Vector3(.7,0,0)
    ]);
    const birdMat = new THREE.LineBasicMaterial({color:0x24201e,transparent:true,opacity:.75});
    for(let i=0;i<6;i++){
      const bird=new THREE.Line(birdGeo,birdMat);
      bird.position.set(-150+i*45,28+Math.random()*16,-130-Math.random()*170);
      bird.userData.baseY=bird.position.y;
      bird.scale.setScalar(.7+Math.random()*.8);
      scene.add(bird); birds.push(bird);
    }
  }

  /* ---- çiftlik evi + kamyon ---- */
  {
    const hx = 20, hz = -62, hy = terrainH(hx, hz);
    addEnvironmentPack(scene,'MeshyNormandyFarmQuest.glb','MeshyNormandyFarmQuest',5,-66,-.08,.05);
    addWWIITruck(scene,11,-58,.4);

    const smokeCv=document.createElement('canvas'); smokeCv.width=smokeCv.height=64;
    const smokeG=smokeCv.getContext('2d');
    const smokeGrad=smokeG.createRadialGradient(32,32,2,32,32,30);
    smokeGrad.addColorStop(0,'rgba(90,82,76,.45)'); smokeGrad.addColorStop(1,'rgba(80,75,70,0)');
    smokeG.fillStyle=smokeGrad; smokeG.fillRect(0,0,64,64);
    const smokeTex=new THREE.CanvasTexture(smokeCv);
    for(let i=0;i<8;i++){
      const puff=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false,opacity:.18}));
      scene.add(puff);
      smokePuffs.push({o:puff,x:hx+2.6,y:hy+7.8,z:hz,phase:i/8});
    }

    const fenceMat=new THREE.MeshStandardMaterial({color:0x58402a,roughness:1});
    for(let i=0;i<11;i++){
      const x=-32+i*6.5, z=-46;
      const post=new THREE.Mesh(new THREE.BoxGeometry(.16,1.5,.16),fenceMat);
      post.position.set(x,terrainH(x,z)+.75,z); addSolid(scene,post);
    }
    for(const yOff of [.55,1.05]){
      const rail=new THREE.Mesh(new THREE.BoxGeometry(65,.09,.11),fenceMat);
      rail.position.set(.5,terrainH(.5,-46)+yOff,-46); addSolid(scene,rail);
    }
  }

  addForestCheckpoint(scene);
  addRuinedVillage(scene);
}
