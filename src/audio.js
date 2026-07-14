/* WebAudio — örnek dosya olmadan sentezlenmiş sesler.
   Yeni: atış sonrası vadide dönen gecikmeli yankı. */

let AC = null, windGain = null;
export function initAudio(){
  if(!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
  return AC;
}

function noiseBurst(dur, decayPow){
  const ac = initAudio();
  const len = (ac.sampleRate * dur) | 0;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for(let i = 0; i < len; i++) d[i] = (Math.random()*2 - 1) * Math.pow(1 - i/len, decayPow);
  return buf;
}

export function sndShot(){
  const ac = initAudio(), t = ac.currentTime;

  // ana patlama
  const src = ac.createBufferSource(); src.buffer = noiseBurst(0.3, 2.2);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, t);
  lp.frequency.exponentialRampToValueAtTime(220, t + 0.28);
  const gn = ac.createGain();
  gn.gain.setValueAtTime(0.9, t);
  gn.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  src.connect(lp).connect(gn).connect(ac.destination); src.start(t);

  // gövde vuruşu
  const osc = ac.createOscillator(); osc.type = 'sine';
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.18);
  const og = ac.createGain();
  og.gain.setValueAtTime(0.5, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(og).connect(ac.destination); osc.start(t); osc.stop(t + 0.22);

  // vadi yankısı (iki gecikmeli, boğuk kopya)
  [[0.32, 0.16], [0.62, 0.07]].forEach(([delay, vol]) => {
    const e = ac.createBufferSource(); e.buffer = noiseBurst(0.42, 1.6);
    const elp = ac.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 500;
    const eg = ac.createGain();
    eg.gain.setValueAtTime(vol, t + delay);
    eg.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.45);
    e.connect(elp).connect(eg).connect(ac.destination);
    e.start(t + delay);
  });
}

export function sndClick(f = 900){
  const ac = initAudio(), t = ac.currentTime;
  const osc = ac.createOscillator(); osc.type = 'square'; osc.frequency.value = f;
  const gn = ac.createGain();
  gn.gain.setValueAtTime(0.12, t);
  gn.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  osc.connect(gn).connect(ac.destination); osc.start(t); osc.stop(t + 0.07);
}

export function sndHit(){
  const ac = initAudio(), t = ac.currentTime;
  const osc = ac.createOscillator(); osc.type = 'triangle';
  osc.frequency.setValueAtTime(1400, t);
  osc.frequency.exponentialRampToValueAtTime(500, t + 0.12);
  const gn = ac.createGain();
  gn.gain.setValueAtTime(0.2, t);
  gn.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(gn).connect(ac.destination); osc.start(t); osc.stop(t + 0.15);
}

/* hafif rüzgar ambiyansı (döngü) */
export function startWind(){
  const ac = initAudio();
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for(let i = 0; i < len; i++){
    last = last*0.97 + (Math.random()*2 - 1)*0.03;   // kahverengi gürültüye yakın
    d[i] = last * 3;
  }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
  windGain = ac.createGain(); windGain.gain.value = 0.025;
  src.connect(lp).connect(windGain).connect(ac.destination);
  src.start();
}

export function setWindStrength(speed){
  if(!windGain || !AC) return;
  const target = 0.022 + Math.min(1, Math.max(0,speed)/7)*0.075;
  windGain.gain.setTargetAtTime(target,AC.currentTime,0.35);
}
