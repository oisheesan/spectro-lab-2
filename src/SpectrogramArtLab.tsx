import React, { useEffect, useMemo, useRef, useState } from 'react'

// ----------------------- Utility: Seeded RNG + Noise ----------------------- //
function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeRng(seed: string | number) {
  let s = 0;
  if (typeof seed === 'number') s = seed >>> 0;
  else for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  if (s === 0) s = 123456789;
  return mulberry32(s);
}
function spectralNoise(x: number, y: number, rng: () => number) {
  const j = (rng() - 0.5) * 0.08;
  const v =
    0.52 * Math.sin(3.1 * x + 0.7 * y + j) +
    0.32 * Math.cos(2.0 * x + 1.7 * y) +
    0.16 * Math.sin(6.0 * x + 2.7 * y) +
    0.1 * Math.cos(10.0 * x + 0.9 * y);
  return (v + 1.2) / 2.4;
}

// ----------------------- Utility: Color Palettes (7 distinct schemes) --------------- //
type RGB = [number, number, number]

// 1. Electronic Blue - Synth/techno/electronic/digital
const CMAP_ELECTRONIC_BLUE: RGB[] = [
  [0.0, 0.0, 0.0], [0.0, 0.02, 0.08], [0.0, 0.05, 0.15], [0.0, 0.1, 0.25],
  [0.0, 0.15, 0.4], [0.0, 0.25, 0.55], [0.0, 0.4, 0.7], [0.1, 0.55, 0.85],
  [0.2, 0.7, 0.95], [0.3, 0.85, 1.0], [0.4, 0.95, 1.0], [0.5, 1.0, 0.95],
  [0.6, 1.0, 0.85], [0.7, 1.0, 0.7], [0.85, 1.0, 0.5], [0.95, 1.0, 0.3]
]

// 2. Energetic Pink - Pop/dance/EDM/upbeat/euphoric
const CMAP_ENERGETIC_PINK: RGB[] = [
  [0.0, 0.0, 0.0], [0.05, 0.0, 0.08], [0.12, 0.0, 0.15], [0.2, 0.0, 0.25],
  [0.3, 0.0, 0.35], [0.45, 0.0, 0.5], [0.6, 0.0, 0.65], [0.75, 0.05, 0.7],
  [0.9, 0.15, 0.75], [1.0, 0.3, 0.7], [1.0, 0.45, 0.6], [1.0, 0.6, 0.5],
  [1.0, 0.75, 0.4], [1.0, 0.85, 0.3], [1.0, 0.95, 0.5], [1.0, 1.0, 0.8]
]

// 3. Fire Red - Rock/metal/aggressive/intense
const CMAP_FIRE_RED: RGB[] = [
  [0.0, 0.0, 0.0], [0.08, 0.0, 0.0], [0.15, 0.0, 0.0], [0.25, 0.0, 0.0],
  [0.4, 0.0, 0.0], [0.55, 0.05, 0.0], [0.7, 0.1, 0.0], [0.85, 0.15, 0.0],
  [0.95, 0.25, 0.0], [1.0, 0.4, 0.0], [1.0, 0.55, 0.0], [1.0, 0.7, 0.1],
  [1.0, 0.85, 0.3], [1.0, 0.95, 0.5], [1.0, 1.0, 0.7], [1.0, 1.0, 0.9]
]

// 4. Organic Green - Folk/indie/acoustic/natural
const CMAP_ORGANIC_GREEN: RGB[] = [
  [0.0, 0.0, 0.0], [0.0, 0.05, 0.02], [0.0, 0.1, 0.05], [0.0, 0.15, 0.08],
  [0.0, 0.25, 0.12], [0.05, 0.35, 0.15], [0.1, 0.5, 0.2], [0.2, 0.65, 0.25],
  [0.3, 0.8, 0.3], [0.45, 0.9, 0.4], [0.6, 0.95, 0.5], [0.75, 1.0, 0.6],
  [0.85, 1.0, 0.7], [0.95, 1.0, 0.8], [1.0, 1.0, 0.9], [1.0, 1.0, 0.95]
]

// 5. Atmospheric Purple - Ambient/chill/dreamy/spacious
const CMAP_ATMOSPHERIC_PURPLE: RGB[] = [
  [0.0, 0.0, 0.0], [0.05, 0.0, 0.08], [0.1, 0.0, 0.15], [0.15, 0.0, 0.25],
  [0.25, 0.05, 0.35], [0.35, 0.1, 0.5], [0.45, 0.2, 0.65], [0.55, 0.35, 0.75],
  [0.65, 0.5, 0.85], [0.7, 0.65, 0.9], [0.75, 0.75, 0.95], [0.8, 0.85, 0.98],
  [0.85, 0.9, 1.0], [0.9, 0.95, 1.0], [0.95, 0.98, 1.0], [0.98, 0.99, 1.0]
]

// 6. Urban Gold - Hip-hop/funk/soul/R&B/groovy
const CMAP_URBAN_GOLD: RGB[] = [
  [0.0, 0.0, 0.0], [0.08, 0.05, 0.02], [0.15, 0.1, 0.04], [0.25, 0.15, 0.05],
  [0.35, 0.2, 0.05], [0.5, 0.3, 0.08], [0.65, 0.4, 0.1], [0.8, 0.5, 0.12],
  [0.95, 0.65, 0.15], [1.0, 0.75, 0.25], [1.0, 0.85, 0.4], [1.0, 0.9, 0.55],
  [1.0, 0.95, 0.7], [1.0, 0.97, 0.8], [1.0, 0.98, 0.9], [1.0, 1.0, 0.95]
]

// 7. Monochrome Dark - Dark/moody/minimal/melancholic
const CMAP_MONOCHROME_DARK: RGB[] = [
  [0.0, 0.0, 0.0], [0.03, 0.03, 0.05], [0.06, 0.06, 0.1], [0.1, 0.1, 0.15],
  [0.15, 0.15, 0.2], [0.2, 0.2, 0.28], [0.28, 0.28, 0.35], [0.35, 0.35, 0.42],
  [0.42, 0.42, 0.5], [0.5, 0.5, 0.58], [0.58, 0.58, 0.65], [0.65, 0.65, 0.72],
  [0.72, 0.72, 0.78], [0.78, 0.78, 0.85], [0.85, 0.85, 0.92], [0.92, 0.92, 0.98]
]

const PALETTES = {
  electronic_blue: CMAP_ELECTRONIC_BLUE,
  energetic_pink: CMAP_ENERGETIC_PINK,
  fire_red: CMAP_FIRE_RED,
  organic_green: CMAP_ORGANIC_GREEN,
  atmospheric_purple: CMAP_ATMOSPHERIC_PURPLE,
  urban_gold: CMAP_URBAN_GOLD,
  monochrome_dark: CMAP_MONOCHROME_DARK,
}
function lerp(a: number, b: number, t: number){ return a + (b - a) * t }
function sampleCmap(cmap: RGB[], t: number): RGB {
  const n = cmap.length; const x = Math.max(0, Math.min(1, t)) * (n - 1);
  const i = Math.floor(x); const f = x - i;
  const A = cmap[i], B = cmap[Math.min(i+1, n-1)]
  return [lerp(A[0],B[0],f), lerp(A[1],B[1],f), lerp(A[2],B[2],f)]
}

// RGB <-> HSL helpers
function rgbToHsl(r:number,g:number,b:number):[number,number,number]{ 
  const max=Math.max(r,g,b), min=Math.min(r,g,b); 
  let h=0,s=0,l=(max+min)/2; 
  if (max!==min){ const d=max-min; s=l>0.5?d/(2-max-min):d/(max+min);
    switch(max){ case r:h=(g-b)/d+(g<b?6:0);break; case g:h=(b-r)/d+2;break; case b:h=(r-g)/d+4;break; }
    h/=6; 
  } 
  return [h,s,l]; 
}
function hslToRgb(h:number,s:number,l:number):RGB{ 
  let r:number,g:number,b:number; 
  if (s===0){ r=g=b=l; } else { 
    const hue2rgb=(p:number,q:number,t:number)=>{ if(t<0)t+=1; if(t>1)t-=1; if(t<1/6)return p+(q-p)*6*t; if(t<1/2)return q; if(t<2/3)return p+(q-p)*(2/3-t)*6; return p; };
    const q=l<0.5?l*(1+s):l+s-l*s; const p=2*l-q;
    r=hue2rgb(p,q,h+1/3); g=hue2rgb(p,q,h); b=hue2rgb(p,q,h-1/3);
  } 
  return [r,g,b]; 
}
function hueShiftRGB(rgb:[number,number,number], deg:number):[number,number,number]{ 
  let [r,g,b]=rgb.map(v=>v/255) as [number,number,number];
  let [h,s,l]=rgbToHsl(r,g,b); h=(h+(deg/360))%1; if(h<0)h+=1;
  const [rr,gg,bb]=hslToRgb(h,s,l);
  return [Math.round(rr*255), Math.round(gg*255), Math.round(bb*255)];
}
function applyContrast(v:number, contrast:number){ return Math.max(0, Math.min(1, Math.pow(v, 1/contrast))) }

// ----------------------- Palette Selection Logic ----------------------- //
function selectPalette(prompt: string, attrs: any): string {
  const t = prompt.toLowerCase()
  const { energy, valence, acousticness, danceability, speechiness } = attrs
  
  // Check for explicit color/mood keywords first
  if (t.includes('blue') || t.includes('cyan') || t.includes('ocean')) return 'electronic_blue'
  if (t.includes('pink') || t.includes('magenta') || t.includes('rose')) return 'energetic_pink'
  if (t.includes('red') || t.includes('orange') || t.includes('fire') || t.includes('flame')) return 'fire_red'
  if (t.includes('green') || t.includes('forest') || t.includes('nature') || t.includes('earth')) return 'organic_green'
  if (t.includes('purple') || t.includes('violet') || t.includes('lavender')) return 'atmospheric_purple'
  if (t.includes('gold') || t.includes('golden') || t.includes('amber') || t.includes('bronze')) return 'urban_gold'
  if (t.includes('grey') || t.includes('gray') || t.includes('monochrome') || t.includes('black and white')) return 'monochrome_dark'
  
  // Check for genre/style keywords
  if (t.includes('electronic') || t.includes('synth') || t.includes('techno') || t.includes('trance') || t.includes('edm') || t.includes('electro')) {
    return 'electronic_blue'
  }
  if (t.includes('pop') || t.includes('dance') || t.includes('house') || t.includes('disco') || t.includes('euphoric') || t.includes('upbeat') || t.includes('party')) {
    return 'energetic_pink'
  }
  if (t.includes('rock') || t.includes('metal') || t.includes('punk') || t.includes('aggressive') || t.includes('distorted') || t.includes('heavy') || t.includes('intense')) {
    return 'fire_red'
  }
  if (t.includes('folk') || t.includes('indie') || t.includes('acoustic') || t.includes('guitar') || t.includes('natural') || t.includes('organic') || t.includes('singer-songwriter')) {
    return 'organic_green'
  }
  if (t.includes('ambient') || t.includes('atmospheric') || t.includes('chill') || t.includes('dreamy') || t.includes('ethereal') || t.includes('downtempo') || t.includes('lofi') || t.includes('lo-fi')) {
    return 'atmospheric_purple'
  }
  if (t.includes('hip-hop') || t.includes('hip hop') || t.includes('rap') || t.includes('funk') || t.includes('soul') || t.includes('r&b') || t.includes('rnb') || t.includes('groove') || t.includes('jazz')) {
    return 'urban_gold'
  }
  if (t.includes('dark') || t.includes('moody') || t.includes('melanchol') || t.includes('minimal') || t.includes('industrial') || t.includes('goth') || t.includes('sad')) {
    return 'monochrome_dark'
  }
  
  // Mood-based keywords
  if (t.includes('warm') || t.includes('sunny') || t.includes('summer') || t.includes('tropical')) return 'energetic_pink'
  if (t.includes('cold') || t.includes('winter') || t.includes('ice') || t.includes('frozen')) return 'electronic_blue'
  if (t.includes('autumn') || t.includes('fall') || t.includes('harvest')) return 'urban_gold'
  if (t.includes('spring') || t.includes('fresh') || t.includes('garden')) return 'organic_green'
  
  // Fallback to attribute-based selection
  if (valence < 0.3) return 'monochrome_dark'
  if (acousticness > 0.7) return 'organic_green'
  if (energy < 0.3) return 'atmospheric_purple'
  if (danceability > 0.7 && energy > 0.6) return 'energetic_pink'
  if (energy > 0.75) return 'fire_red'
  if (speechiness > 0.3) return 'urban_gold'
  if (acousticness < 0.3) return 'electronic_blue'
  
  // Default to energetic pink for neutral cases
  return 'energetic_pink'
}

// ----------------------- Core: Build artistic spectrogram ------------------ //
function buildSpectralMatrix(params: { bands:number, steps:number, seed:string|number, tempo:number, energy:number, acousticness:number, instrumentalness:number, speechiness:number, liveness:number, danceability:number }){
  const {bands, steps, seed, tempo, energy, acousticness, instrumentalness, speechiness, liveness, danceability} = params
  const rng = makeRng(String(seed))
  const M: number[][] = Array.from({length:bands}, ()=> new Array(steps).fill(0))
  const mel = (i:number)=> Math.log(1+700*(i/bands))/Math.log(1+700)
  const tempoFactor = (tempo - 40)/160
  const transientness = 0.35 + 0.4*energy + 0.1*(1-acousticness)
  const vocalLo = Math.floor(bands*0.28), vocalHi = Math.floor(bands*0.55)
  const bassRange = Math.floor(bands*0.15)

  for(let t=0;t<steps;t++){ 
    const x = (t/steps)*(2.2 + 6.0*tempoFactor)
    const beatPhase = (t/steps)*Math.PI*(2+6*tempoFactor)
    const beatPulse = 0.5 + 0.5*Math.sin(beatPhase)
    
    // Add transient bursts for percussive music
    const transientBurst = energy > 0.5 && Math.abs(Math.sin(beatPhase)) > 0.95 ? 0.3 : 0
    
    for(let f=0; f<bands; f++){
      const y = mel(f)
      let v = spectralNoise(x, 7.0*y, rng)
      
      // Base energy with beat pulse
      v *= (0.7 + 0.6*transientness*beatPulse)
      
      // Add vertical transients for high-energy tracks
      if (transientBurst > 0 && danceability > 0.5) {
        v += transientBurst * (1 - y*0.5) // More prominent in lower frequencies
      }
      
      // Harmonic stacks for melodic content
      if (instrumentalness < 0.5 && !speechiness) {
        const harmonicBoost = Math.sin(f * 0.3 + t * 0.1) * 0.15
        if (f >= vocalLo && f <= vocalHi) {
          v += Math.abs(harmonicBoost) * (1 - instrumentalness)
        }
      }
      
      // Strong bass presence for electronic/hip-hop
      if (f < bassRange && (acousticness < 0.4 || speechiness > 0.3)) {
        v *= 1.2 + 0.3*energy
        // Pulsing bass for dance music
        if (danceability > 0.6) {
          v *= 0.8 + 0.4*beatPulse
        }
      }
      
      // High frequency attenuation for acoustic
      const hiAtten = 1 - 0.7*(1-acousticness)*Math.pow(y,2.5)
      v *= hiAtten
      
      // Vocal formants - more organic blobs
      if (instrumentalness < 0.5 && f>=vocalLo && f<=vocalHi) {
        const vocalModulation = Math.sin(t*0.2) * Math.cos(f*0.15) * 0.2
        v += Math.abs(vocalModulation) * (1 - instrumentalness)
      }
      
      // Speech articulation
      if (speechiness > 0.3 && f > bands*0.35) {
        v *= 0.75 + 0.25*Math.sign(Math.sin(t*0.6))*Math.sign(Math.cos(f*0.9))
      }
      
      // Liveness - add sparkle and variation
      v += (rng()-0.5)*0.25*liveness
      
      // Texture density variation
      const textureDensity = 0.6 + 0.4*energy + 0.2*(1-acousticness)
      v *= textureDensity
      
      M[f][t] = Math.max(0, Math.min(1, v))
    }
  }
  return M
}

// ----------------------- Renderers ---------------------------------------- //
function drawHeatmap(ctx:CanvasRenderingContext2D, M:number[][], opts:any){
  const { width, height, cmap, contrast, bloom, grain } = opts
  const bands = M.length, steps = M[0].length
  const img = ctx.createImageData(width, height)
  const data = img.data
  for (let y=0;y<height;y++){
    const f = Math.floor(((bands-1)*(height-1-y))/(height-1))
    for (let x=0;x<width;x++){
      const t = Math.floor(((steps-1)*x)/(width-1))
      let v = applyContrast(M[f][t], contrast)
      v = Math.min(1, v + bloom*v*v)
      const [r,g,b] = sampleCmap(cmap, v).map(c=>Math.round(c*255)) as RGB
      const idx = (y*width + x)*4
      data[idx]=r; data[idx+1]=g; data[idx+2]=b; data[idx+3]=255
    }
  }
  if (grain>0){
    for (let i=0;i<data.length;i+=4){
      const n = (Math.random()-0.5)*255*grain*0.3
      data[i]+=n; data[i+1]+=n; data[i+2]+=n
    }
  }
  ctx.putImageData(img,0,0)
}
function drawPolar(ctx:CanvasRenderingContext2D, M:number[][], opts:any){
  const { width, height, cmap, contrast, bloom, grain } = opts
  const cx = width/2, cy = height/2; const rMax = Math.min(cx, cy)*0.96
  ctx.clearRect(0,0,width,height); ctx.globalCompositeOperation='source-over'
  ctx.fillStyle='black'; ctx.fillRect(0,0,width,height)
  const bands = M.length, steps = M[0].length
  for (let t=0;t<steps;t++){
    const a = (t/steps)*Math.PI*2
    for (let f=0; f<bands; f++){
      let v = Math.min(1, applyContrast(M[f][t], contrast) + bloom*M[f][t]*M[f][t])
      const rr = (f/bands)*rMax
      const r1=rr, r2=rr + (rMax/bands)*(0.85 + 0.35*v)
      const [r,g,b] = sampleCmap(cmap, v).map(x=>Math.round(x*255)) as RGB
      ctx.strokeStyle = `rgba(${r},${g},${b},${0.8*v})`
      ctx.lineWidth = Math.max(1, (rMax/bands)*(0.15 + 0.6*v))
      ctx.beginPath()
      ctx.arc(cx, cy, (r1+r2)/2, a, a + Math.PI/steps*2)
      ctx.stroke()
    }
  }
  if (grain>0){
    const img = ctx.getImageData(0,0,width,height); const d = img.data
    for (let i=0;i<d.length;i+=4){
      const n=(Math.random()-0.5)*255*grain*0.25; d[i]+=n; d[i+1]+=n; d[i+2]+=n
    }
    ctx.putImageData(img,0,0)
  }
}
function drawHeightfield(ctx:CanvasRenderingContext2D, M:number[][], opts:any){
  const { width, height, cmap, contrast, bloom, grain } = opts
  ctx.clearRect(0,0,width,height); ctx.fillStyle='black'; ctx.fillRect(0,0,width,height)
  const bands = M.length, steps = M[0].length
  const colW = width/steps; const zScale = height*0.65
  for (let t=0;t<steps;t++){
    for (let f=0;f<bands;f++){
      let v = Math.min(1, applyContrast(M[f][t], contrast) + bloom*M[f][t]*M[f][t])
      const h = (v*zScale)/(1 + 0.015*(bands - f))
      const x = Math.floor(t*colW); const y = Math.floor(height - h - (f*height)/(bands*1.15))
      const [r,g,b] = sampleCmap(cmap, v).map(x=>Math.round(x*255)) as RGB
      ctx.fillStyle = `rgba(${r},${g},${b},0.9)`
      ctx.fillRect(x,y, Math.ceil(colW+1), Math.ceil(h))
    }
  }
  if (grain>0){
    const img = ctx.getImageData(0,0,width,height); const d = img.data
    for (let i=0;i<d.length;i+=4){ const n=(Math.random()-0.5)*255*grain*0.25; d[i]+=n; d[i+1]+=n; d[i+2]+=n }
    ctx.putImageData(img,0,0)
  }
}

// ----------------------- Artistic Renderers (Smooth & Crisp) -------------------- //
function drawHeatmapArtistic(ctx: CanvasRenderingContext2D, M: number[][], opts: any) {
  const { width, height, cmap, contrast, bloom } = opts
  const bands = M.length, steps = M[0].length
  
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, width, height)
  
  // Draw smooth vertical light streams - CRISP, no blur
  const colW = width / steps
  
  for (let t = 0; t < steps; t++) {
    for (let f = 0; f < bands; f++) {
      const x = (t / steps) * width
      const y = ((bands - 1 - f) / (bands - 1)) * height
      let v = applyContrast(M[f][t], contrast)
      v = Math.min(1, v + bloom * v * v * 1.5)
      
      if (v < 0.02) continue
      
      const [r, g, b] = sampleCmap(cmap, v).map(c => Math.round(c * 255)) as RGB
      
      // Crisp vertical light beam with smooth gradients
      const beamHeight = 20 + v * 30
      const gradient = ctx.createLinearGradient(x, y - beamHeight/2, x, y + beamHeight/2)
      gradient.addColorStop(0, `rgba(${r},${g},${b},0)`)
      gradient.addColorStop(0.3, `rgba(${r},${g},${b},${v * 0.6})`)
      gradient.addColorStop(0.5, `rgba(${r},${g},${b},${v})`)
      gradient.addColorStop(0.7, `rgba(${r},${g},${b},${v * 0.6})`)
      gradient.addColorStop(1, `rgba(${r},${g},${b},0)`)
      
      ctx.fillStyle = gradient
      ctx.fillRect(x - colW/2, y - beamHeight/2, colW * 1.5, beamHeight)
      
      // Add glow halo (crisp, no blur)
      if (v > 0.5) {
        const glowGrad = ctx.createRadialGradient(x, y, 0, x, y, colW * 2)
        glowGrad.addColorStop(0, `rgba(${r},${g},${b},${v * 0.3})`)
        glowGrad.addColorStop(1, `rgba(${r},${g},${b},0)`)
        ctx.fillStyle = glowGrad
        ctx.fillRect(x - colW * 2, y - colW * 2, colW * 4, colW * 4)
      }
    }
  }
  
  // Subtle reflection at bottom (crisp)
  const reflectionHeight = height * 0.2
  const gradient = ctx.createLinearGradient(0, height - reflectionHeight, 0, height)
  gradient.addColorStop(0, 'rgba(0,0,0,0)')
  gradient.addColorStop(1, 'rgba(0,0,0,0.6)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, height - reflectionHeight, width, reflectionHeight)
}

function drawPolarArtistic(ctx: CanvasRenderingContext2D, M: number[][], opts: any) {
  const { width, height, cmap, contrast, bloom } = opts
  const cx = width / 2, cy = height / 2
  const rMax = Math.min(cx, cy) * 0.9
  
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, width, height)
  
  const bands = M.length, steps = M[0].length
  
  // IRISGRAM APPROACH: Draw continuous radial wedges that blend together
  // Each wedge fills the angular space to create a cohesive circular artwork
  
  const angleStep = (Math.PI * 2) / steps
  
  // Enable smooth rendering
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  
  // Draw filled wedges for each time step to create continuous coverage
  for (let t = 0; t < steps; t++) {
    const angle = t * angleStep
    const nextAngle = angle + angleStep
    
    // Draw from center outward, filling each frequency band as a wedge segment
    for (let f = 0; f < bands; f++) {
      const r1 = (f / bands) * rMax
      const r2 = ((f + 1) / bands) * rMax
      
      let v = applyContrast(M[f][t], contrast)
      v = Math.min(1, v + bloom * v * v * 2)
      
      // Skip very low energy but use a lower threshold for continuity
      if (v < 0.03) continue
      
      // Sample color from palette based on energy
      const [r, g, b] = sampleCmap(cmap, v).map(c => c * 255) as RGB
      
      // Brightness variation with more moderate intensity
      const brightnessMod = 0.4 + v * 0.7
      const finalR = Math.min(255, Math.round(r * brightnessMod))
      const finalG = Math.min(255, Math.round(g * brightnessMod))
      const finalB = Math.min(255, Math.round(b * brightnessMod))
      
      // Use semi-transparent fills to create blending between adjacent wedges
      const alpha = 0.85 + v * 0.15
      
      // Draw filled wedge segment
      ctx.beginPath()
      ctx.arc(cx, cy, r1, angle, nextAngle)
      ctx.arc(cx, cy, r2, nextAngle, angle, true)
      ctx.closePath()
      ctx.fillStyle = `rgba(${finalR},${finalG},${finalB},${alpha})`
      ctx.fill()
    }
  }
  
  // Add smooth gradients along radial lines for the "fiber" effect
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.4
  
  for (let t = 0; t < steps; t++) {
    const angle = t * angleStep
    
    // Build smooth gradient line from center to edge
    let hasEnergy = false
    let maxRadius = 0
    let avgR = 0, avgG = 0, avgB = 0, count = 0
    
    for (let f = 0; f < bands; f++) {
      let v = applyContrast(M[f][t], contrast)
      v = Math.min(1, v + bloom * v * v * 2)
      
      if (v > 0.4) {
        hasEnergy = true
        maxRadius = Math.max(maxRadius, (f / bands) * rMax)
        const [r, g, b] = sampleCmap(cmap, v).map(c => c * 255) as RGB
        avgR += r * v
        avgG += g * v
        avgB += b * v
        count += v
      }
    }
    
    if (hasEnergy && count > 0) {
      avgR = Math.round(avgR / count)
      avgG = Math.round(avgG / count)
      avgB = Math.round(avgB / count)
      
      // Draw smooth radial gradient line
      const x1 = cx + (rMax * 0.1) * Math.cos(angle)
      const y1 = cy + (rMax * 0.1) * Math.sin(angle)
      const x2 = cx + maxRadius * Math.cos(angle)
      const y2 = cy + maxRadius * Math.sin(angle)
      
      const grad = ctx.createLinearGradient(x1, y1, x2, y2)
      grad.addColorStop(0, `rgba(${avgR},${avgG},${avgB},0.1)`)
      grad.addColorStop(0.5, `rgba(${avgR},${avgG},${avgB},0.6)`)
      grad.addColorStop(1, `rgba(${avgR},${avgG},${avgB},0.2)`)
      
      ctx.strokeStyle = grad
      ctx.lineWidth = 2.5
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }
  }
  
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  
  // Tone down center with subtle dark gradient (not bright white)
  const centerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rMax * 0.12)
  centerGrad.addColorStop(0, 'rgba(20,20,20,0.7)')
  centerGrad.addColorStop(0.6, 'rgba(0,0,0,0.4)')
  centerGrad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = centerGrad
  ctx.beginPath()
  ctx.arc(cx, cy, rMax * 0.12, 0, Math.PI * 2)
  ctx.fill()
}

function drawHeightfieldArtistic(ctx: CanvasRenderingContext2D, M: number[][], opts: any) {
  const { width, height, cmap, contrast, bloom } = opts
  
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, width, height)
  
  const bands = M.length, steps = M[0].length
  const colW = width / steps
  const zScale = height * 0.7
  
  // Draw crisp cascading waves with smooth gradients
  for (let t = 0; t < steps; t++) {
    for (let f = 0; f < bands; f++) {
      let v = applyContrast(M[f][t], contrast)
      v = Math.min(1, v + bloom * v * v * 1.8)
      
      if (v < 0.03) continue
      
      const h = (v * zScale) / (1 + 0.015 * (bands - f))
      const x = t * colW
      const y = height - h - (f * height) / (bands * 1.15)
      const [r, g, b] = sampleCmap(cmap, v).map(c => Math.round(c * 255)) as RGB
      
      // Crisp vertical gradient for smooth flow
      const gradient = ctx.createLinearGradient(x, y, x, y + h)
      gradient.addColorStop(0, `rgba(${r},${g},${b},${v * 0.95})`)
      gradient.addColorStop(0.5, `rgba(${r},${g},${b},${v * 0.8})`)
      gradient.addColorStop(1, `rgba(${r},${g},${b},${v * 0.4})`)
      
      ctx.fillStyle = gradient
      ctx.fillRect(x, y, Math.ceil(colW + 1), Math.ceil(h))
      
      // Add glow for bright areas (crisp, no blur)
      if (v > 0.6) {
        const glowGrad = ctx.createRadialGradient(x + colW/2, y, 0, x + colW/2, y, colW * 2)
        glowGrad.addColorStop(0, `rgba(${r},${g},${b},${v * 0.3})`)
        glowGrad.addColorStop(1, `rgba(${r},${g},${b},0)`)
        ctx.fillStyle = glowGrad
        ctx.fillRect(x - colW, y - colW, colW * 3, colW * 2)
      }
    }
  }
}

// ----------------------- OpenAI Integration -------------------- //
async function attributesFromOpenAI(prompt: string, apiKey: string, seed: string|number) {
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4',
        messages: [{
          role: 'system',
          content: 'You are a music analysis expert. Extract musical attributes from descriptions and return ONLY valid JSON with no markdown formatting.'
        }, {
          role: 'user',
          content: `Analyze this music description and return JSON with these exact fields (all values 0-1 except tempo and key):
{
  "tempo": number (40-200 BPM),
  "energy": number,
  "valence": number (0=sad, 1=happy),
  "acousticness": number (0=electronic, 1=acoustic),
  "instrumentalness": number (0=vocal, 1=instrumental),
  "speechiness": number,
  "liveness": number,
  "danceability": number
}

Description: ${prompt}`
        }],
        temperature: 0.3,
        max_tokens: 200
      })
    })
    
    if (!response.ok) throw new Error('OpenAI API error')
    
    const data = await response.json()
    const content = data.choices[0].message.content.trim()
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    const attrs = jsonMatch ? JSON.parse(jsonMatch[0]) : null
    
    if (!attrs) throw new Error('Invalid response format')
    
    const rng = makeRng(String(seed))
    const key = Math.floor(rng()*12)
    const mode = attrs.valence >= 0.5 ? 1 : 0
    const loudness = Math.max(-30, Math.min(-2, -24 + 20*attrs.energy))
    
    const attributes = {
      acousticness: attrs.acousticness || 0.5,
      danceability: attrs.danceability || 0.5,
      energy: attrs.energy || 0.5,
      instrumentalness: attrs.instrumentalness || 0.5,
      key,
      liveness: attrs.liveness || 0.2,
      loudness,
      mode,
      speechiness: attrs.speechiness || 0.1,
      tempo: attrs.tempo || 120,
      time_signature: 4,
      valence: attrs.valence || 0.5
    }
    
    const palette = selectPalette(prompt, attributes)
    
    return {
      attributes,
      style: {
        layout: attributes.danceability>0.6 ? 'polar' : (attributes.energy>0.7 ? 'heightfield' : 'heatmap'),
        palette,
        contrast: (1+0.5*attributes.energy),
        grain: (0.05+0.08*attributes.acousticness),
        bloom: 0.25*attributes.energy,
        seed
      }
    }
  } catch (error) {
    console.error('OpenAI error:', error)
    return null
  }
}

// ----------------------- Prompt parsing with attribute extraction -------------------- //
function attributesFromPrompt(prompt: string, seed: string|number){
  const rng = makeRng(String(seed))
  const t = prompt.toLowerCase()
  const has = (w:string)=> t.includes(w)
  const tempo = has('dnb') || has('drum and bass') || has('rave') || has('workout') || has('fast') ? 160 + Math.floor(rng()*20)
              : has('downtempo') || has('ambient') || has('slow') || has('ballad') ? 65 + Math.floor(rng()*15)
              : 110 + Math.floor(rng()*20)
  const energy = Math.min(1, Math.max(0, 0.5 + (has('intense') || has('banger') || has('anthemic') || has('driving') ? 0.25 : 0) - (has('lofi') || has('lo-fi') || has('soft') || has('gentle') ? 0.2 : 0) + (tempo-110)*0.002 ))
  const valence = Math.min(1, Math.max(0, 0.5 + (has('euphoric') || has('joy') || has('happy') || has('sunny') || has('warm') ? 0.2 : 0) - (has('dark') || has('moody') || has('melancholy') || has('sad') ? 0.2 : 0) ))
  const acousticness = Math.min(1, Math.max(0, 0.5 + (has('acoustic') || has('piano') || has('strings') || has('orchestral') ? 0.3 : 0) - (has('club') || has('synth') || has('techno') || has('electronic') ? 0.3 : 0) ))
  const instrumentalness = Math.min(1, Math.max(0, 0.5 + (has('instrumental') || has('ambient') || has('score') || has('no vocals') ? 0.35 : 0) - (has('vocal') || has('singer') || has('rap') ? 0.3 : 0) ))
  const speechiness = Math.min(1, Math.max(0, 0.12 + (has('rap') || has('spoken') || has('poetry') ? 0.35 : 0) - 0.1*instrumentalness ))
  const liveness = Math.min(1, Math.max(0, 0.2 + (has('live') || has('crowd') || has('festival') || has('session') ? 0.25 : 0) - (has('studio') || has('polished') ? 0.12 : 0) ))
  const danceability = Math.min(1, Math.max(0, 0.5 + (has('groove') || has('disco') || has('funk') || has('house') || has('bounce') || has('dance') ? 0.25 : 0) - (tempo>175 || tempo<60 ? 0.05 : 0) ))
  const loudness = Math.max(-30, Math.min(-2, -24 + 20*energy - (has('lofi') || has('lo-fi') ? 3 : 0)))
  const mode = valence >= 0.5 ? 1 : 0
  const key = Math.floor(rng()*12)
  const time_signature = 4
  
  const attributes = { acousticness, danceability, energy, instrumentalness, key, liveness, loudness, mode, speechiness, tempo, time_signature, valence }
  const palette = selectPalette(prompt, attributes)
  
  return {
    attributes,
    style: { 
      layout: danceability>0.6 ? 'polar' : (energy>0.7 ? 'heightfield' : 'heatmap'), 
      palette, 
      contrast: (1+0.5*energy), 
      grain: (0.05+0.08*acousticness), 
      bloom: 0.25*energy, 
      seed 
    }
  }
}

// ----------------------- React Component ---------------------------------- //
export default function SpectrogramArtLab(){
  const [playlistPrompt, setPlaylistPrompt] = useState('Upbeat pop track with catchy hooks, around 120 BPM, summery and energetic')
  const [layoutOverride, setLayoutOverride] = useState('')
  const [paletteOverride, setPaletteOverride] = useState('')
  const [scale, setScale] = useState(1)
  const [seed, setSeed] = useState('73492134')
  const [openaiKey, setOpenaiKey] = useState('')
  const [generated, setGenerated] = useState<any | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [renderMode, setRenderMode] = useState<'artistic' | 'technical'>('artistic')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const doc = useMemo(()=> generated, [generated])

  useEffect(()=>{
    if (!doc) return
    const canvas = canvasRef.current
    if (!canvas) return
    
    try {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.floor(900*scale), h = Math.floor(900*scale)
    canvas.width = w*dpr; canvas.height = h*dpr; canvas.style.width = w+'px'; canvas.style.height = h+'px'
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      
      ctx.setTransform(dpr,0,0,dpr,0,0)

    const a = doc.attributes, s = doc.style
    const steps = Math.max(120, Math.floor((a.tempo/120)*220))
    const bands = 96
      const M = buildSpectralMatrix({ bands, steps, seed: String(s.seed ?? seed), tempo: a.tempo, energy: a.energy, acousticness: a.acousticness, instrumentalness: a.instrumentalness, speechiness: a.speechiness, liveness: a.liveness, danceability: a.danceability })
      const paletteName = paletteOverride || s.palette
      const cmap = PALETTES[paletteName as keyof typeof PALETTES] || PALETTES.energetic_pink
      const drawOpts = { width: w, height: h, cmap, contrast: (s.contrast ?? (1+0.5*a.energy)), bloom: (s.bloom ?? (0.25*a.energy)), grain: (s.grain ?? (0.05+0.08*a.acousticness)) }

    const layout = (layoutOverride || s.layout)
      
      // Choose renderer based on mode
      if (renderMode === 'artistic') {
        if (layout === 'heatmap') drawHeatmapArtistic(ctx, M, drawOpts)
        else if (layout === 'heightfield') drawHeightfieldArtistic(ctx, M, drawOpts)
        else drawPolarArtistic(ctx, M, drawOpts)
      } else {
    if (layout === 'heatmap') drawHeatmap(ctx, M, drawOpts)
    else if (layout === 'heightfield') drawHeightfield(ctx, M, drawOpts)
    else drawPolar(ctx, M, drawOpts)
      }
    } catch (error) {
      console.error('Rendering error:', error)
    }
  }, [doc, layoutOverride, paletteOverride, scale, seed, renderMode])

  async function generateFromPrompt(){
    if (openaiKey && openaiKey.trim() !== '') {
      // Use OpenAI for smarter parsing
      const result = await attributesFromOpenAI(playlistPrompt, openaiKey, seed)
      if (result) {
        setGenerated(result)
      } else {
        // Fallback to keyword-based if OpenAI fails
        setGenerated(attributesFromPrompt(playlistPrompt, seed))
      }
    } else {
      // Use keyword-based parsing
    setGenerated(attributesFromPrompt(playlistPrompt, seed))
    }
  }
  
  function randomizeSeed(){
    setSeed(String(Math.floor(Math.random() * 100000000)))
  }
  
  function exportPNG(px=3000){
    if (!doc) return
    const a = doc.attributes, s = doc.style
    const off = document.createElement('canvas')
    off.width = px; off.height = px; const ctx = off.getContext('2d')!
    const steps = Math.max(180, Math.floor((a.tempo/120)*320))
    const bands = 128
    const M = buildSpectralMatrix({ bands, steps, seed: String(s.seed ?? seed), tempo: a.tempo, energy: a.energy, acousticness: a.acousticness, instrumentalness: a.instrumentalness, speechiness: a.speechiness, liveness: a.liveness, danceability: a.danceability })
    const paletteName = paletteOverride || s.palette
    const cmap = PALETTES[paletteName as keyof typeof PALETTES] || PALETTES.energetic_pink
    const drawOpts = { width: px, height: px, cmap, contrast: (s.contrast ?? (1+0.5*a.energy)), bloom: (s.bloom ?? (0.25*a.energy)), grain: (s.grain ?? (0.05+0.08*a.acousticness)) }
    const layout = (layoutOverride || s.layout)
    
    // Use selected render mode
    if (renderMode === 'artistic') {
      if (layout === 'heatmap') drawHeatmapArtistic(ctx, M, drawOpts)
      else if (layout === 'heightfield') drawHeightfieldArtistic(ctx, M, drawOpts)
      else drawPolarArtistic(ctx, M, drawOpts)
    } else {
    if (layout === 'heatmap') drawHeatmap(ctx, M, drawOpts)
    else if (layout === 'heightfield') drawHeightfield(ctx, M, drawOpts)
    else drawPolar(ctx, M, drawOpts)
    }
    
    const palLabel = paletteName.replace('_', ' ')
    const modeLabel = renderMode === 'artistic' ? 'artistic' : 'technical'
    const link = document.createElement('a'); link.download = `spectrogram_${modeLabel}_${palLabel}_${layout}_${px}.png`; link.href = off.toDataURL('image/png'); link.click()
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">🎨 Spectrogram Art Generator</h1>
      <p className="text-sm text-zinc-400">Describe your music and generate beautiful spectrogram-inspired artwork. Each genre creates unique colors and patterns!</p>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Describe Your Music</label>
            <textarea 
              className="textarea w-full h-[140px]" 
              value={playlistPrompt} 
              onChange={e=>setPlaylistPrompt(e.target.value)}
              placeholder="Example: Upbeat electronic dance track, 128 BPM, euphoric synths, high energy..."
            />
            <p className="text-xs text-zinc-500 mt-1">Try: folk, rock, electronic, hip-hop, ambient, pop, etc.</p>
          </div>

          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" onClick={generateFromPrompt}>✨ Generate Artwork</button>
            <button className="btn btn-ghost" onClick={()=>setGenerated(null)}>Clear</button>
          </div>

          {openaiKey === '' && (
            <div className="card p-3 bg-zinc-900/40 border-zinc-800">
              <p className="text-xs text-zinc-400 mb-2">🔑 Optional: Use OpenAI for smarter parsing</p>
              <input 
                type="password"
                className="input w-full text-xs" 
                placeholder="OpenAI API Key (optional)"
                value={openaiKey}
                onChange={e=>setOpenaiKey(e.target.value)}
              />
            </div>
          )}

          <div>
            <button 
              className="text-xs text-zinc-500 hover:text-zinc-300" 
              onClick={()=>setShowAdvanced(!showAdvanced)}
            >
              {showAdvanced ? '▼' : '▶'} Advanced Controls
            </button>
            
            {showAdvanced && (
              <div className="mt-3 space-y-3 p-3 card bg-zinc-900/40">
                <div>
                  <label className="block text-xs font-medium mb-1">Pattern ID <span className="text-zinc-500">(same number = same pattern)</span></label>
                  <div className="flex gap-2">
                    <input className="input w-full text-sm" value={seed} onChange={e=>setSeed(e.target.value)} />
                    <button className="btn btn-ghost text-sm" onClick={randomizeSeed}>🎲</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Rendering Style</label>
            <div className="flex gap-2">
              <button 
                className={`flex-1 px-4 py-2 rounded-lg transition-colors ${renderMode === 'artistic' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                onClick={() => setRenderMode('artistic')}
              >
                🎨 Artistic (Smooth)
              </button>
              <button 
                className={`flex-1 px-4 py-2 rounded-lg transition-colors ${renderMode === 'technical' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                onClick={() => setRenderMode('technical')}
              >
                📊 Technical (Grainy)
              </button>
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              {renderMode === 'artistic' 
                ? 'Smooth, painterly with vertical light flows and glow effects' 
                : 'Grainy, pixelated data visualization aesthetic'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Visualization Style</label>
              <select className="input w-full" value={layoutOverride} onChange={e=>setLayoutOverride(e.target.value)}>
                <option value="">(auto)</option>
                <option value="heatmap">Classic (flat)</option>
                <option value="polar">Circular</option>
                <option value="heightfield">3D Perspective</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Color Scheme</label>
              <select className="input w-full" value={paletteOverride} onChange={e=>setPaletteOverride(e.target.value)}>
                <option value="">(auto)</option>
                <option value="electronic_blue">⚡ Electronic Blue</option>
                <option value="energetic_pink">💕 Energetic Pink</option>
                <option value="fire_red">🔥 Fire Red</option>
                <option value="organic_green">🌿 Organic Green</option>
                <option value="atmospheric_purple">🌌 Atmospheric Purple</option>
                <option value="urban_gold">👑 Urban Gold</option>
                <option value="monochrome_dark">🌧️ Monochrome Dark</option>
              </select>
            </div>
            </div>

            <div>
            <label className="block text-sm font-medium mb-1">Preview Size: {Math.round(scale*100)}%</label>
            <input 
              type="range" 
              min={0.6} 
              max={1.4} 
              step={0.05} 
              value={scale} 
              onChange={e=>setScale(parseFloat(e.target.value))} 
              className="w-full"
            />
          </div>

          <div className="card p-3">
            {doc ? (
            <canvas ref={canvasRef} className="w-full h-auto rounded-xl" />
            ) : (
              <div className="aspect-square bg-zinc-900/60 rounded-xl flex items-center justify-center text-zinc-600">
                Generate artwork to see preview
              </div>
            )}
          </div>

          {doc && (
            <div className="flex items-center gap-3">
              <button className="btn btn-primary flex-1" onClick={()=>exportPNG(3000)}>💾 Export 3000×3000</button>
              <button className="btn btn-ghost" onClick={()=>exportPNG(2048)}>Export 2048px</button>
          </div>
          )}
        </div>
      </div>
    </div>
  )
}
