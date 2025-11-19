import React, { useEffect, useRef, useState } from 'react'

// ----------------------- WebGL Shader Source ----------------------- //
const vertexShaderSource = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`

const fragmentShaderSource = `
  precision highp float;
  
  uniform vec2 u_resolution;
  uniform float u_seed;
  uniform int u_layout; // 0=heatmap, 1=polar, 2=heightfield
  uniform int u_renderMode; // 0=artistic, 1=technical
  
  // Pattern Design Controls
  uniform float u_noiseScale;
  uniform float u_verticalIntensity;
  uniform float u_temporalVariation;
  uniform float u_trebleEmphasis;
  uniform float u_patternDensity;
  
  // Rendering Parameters
  uniform float u_contrast;
  uniform float u_bloom;
  uniform float u_smoothness;
  uniform int u_frequencyBands;
  uniform float u_timeDetail;
  
  // Color Palette as texture
  uniform sampler2D u_palette;
  
  // -------- Noise Functions -------- //
  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }
  
  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash2(i);
    float b = hash2(i + vec2(1.0, 0.0));
    float c = hash2(i + vec2(0.0, 1.0));
    float d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  
  // Seeded spectral noise
  float spectralNoise(float x, float y, float seed) {
    float j = (hash(seed + x * 12.9898 + y * 78.233) - 0.5) * 0.08;
    float v = 0.52 * sin(3.1 * x + 0.7 * y + j) +
              0.32 * cos(2.0 * x + 1.7 * y) +
              0.16 * sin(6.0 * x + 2.7 * y) +
              0.1 * cos(10.0 * x + 0.9 * y);
  return (v + 1.2) / 2.4;
}

  // -------- Color Mapping -------- //
  vec3 samplePalette(float t) {
    t = clamp(t, 0.0, 1.0);
    return texture2D(u_palette, vec2(t, 0.5)).rgb;
  }
  
  float applyContrast(float v, float contrast) {
    return clamp(pow(v, 1.0 / contrast), 0.0, 1.0);
  }
  
  // -------- Mel Scale -------- //
  float mel(float i, float bands) {
    float norm = i / bands;
    return log(1.0 + 700.0 * norm) / log(1.0 + 700.0);
  }
  
  // -------- Pattern Generation (OPTION 1: Toroidal Mapping) -------- //
  float generatePattern(vec2 coord, float timePos, float freqPos) {
    // TOROIDAL MAPPING: Map time to a circular path in 2D noise space
    // This creates true seamlessness because start/end are the same point
    float angle = timePos * 2.0 * 3.14159; // Full circle: 0 to 2π
    float radius = (2.2 + 6.0 * u_temporalVariation) * u_timeDetail;
    
    // Sample noise from a circular path
    float x = cos(angle) * radius;
    float xShifted = sin(angle) * radius;
    
    float y = mel(freqPos, float(u_frequencyBands));
    
    // Normalized frequency position (0 = bottom, 1 = top)
    float normFreq = freqPos / float(u_frequencyBands);
    
    // Base noise: combine circular coordinates for toroidal sampling
    // Mix both dimensions to create rich, seamless pattern
    float v = spectralNoise(x + xShifted * 0.5, u_noiseScale * y, u_seed);
    
    // Beat pulse
    float beatPhase = timePos * 3.14159 * (2.0 + 6.0 * u_temporalVariation);
    float beatPulse = 0.5 + 0.5 * sin(beatPhase);
    
    // Apply vertical intensity (transients)
    v *= (0.7 + 0.6 * u_verticalIntensity * beatPulse);
    
    // Treble emphasis (high frequencies) - smooth gradient across all frequencies
    float hiAtten = 1.0 - (1.0 - u_trebleEmphasis) * 0.7 * pow(y, 2.5);
    v *= hiAtten;
    
    // Vocal formants (mid-range organic blobs) with smooth weight across ALL frequencies
    // Peak at 28-55% range, but gradually fade in/out instead of hard cutoff
    float vocalCenter = 0.415; // Center of 28-55% range
    float vocalWidth = 0.3;     // Width of influence
    float vocalWeight = exp(-pow((normFreq - vocalCenter) / vocalWidth, 2.0)); // Gaussian weight
    
    float vocalMod = sin(timePos * 40.0 * 0.2 * u_smoothness * 0.1) * cos(freqPos * 0.15) * 0.2;
    v += abs(vocalMod) * 0.3 * vocalWeight; // Apply with smooth weight
    
    // Fixed organic variation (0.05 grain for all artworks)
    v += (hash2(vec2(x, y) * 10.0) - 0.5) * 0.05;
    
    // Pattern density
    v *= u_patternDensity;
    
    return clamp(v, 0.0, 1.0);
  }
  
  // -------- Layout Renderers -------- //
  
  // Heatmap Layout
  vec4 renderHeatmap(vec2 uv) {
    float timePos = uv.x;
    // Smooth continuous frequency position (not discretized)
    float freqPos = float(u_frequencyBands) * (1.0 - uv.y);
    
    // Sample with sub-band smoothing for continuous gradients
    float v = generatePattern(uv, timePos, freqPos);
    
    // Apply smoothness by blending nearby frequency samples (reduced blending for more definition)
    if (u_smoothness > 1.0) {
      float offset = 1.0 / float(u_frequencyBands);
      float v1 = generatePattern(uv, timePos, freqPos + offset);
      float v2 = generatePattern(uv, timePos, freqPos - offset);
      v = (v * 0.6 + v1 * 0.2 + v2 * 0.2); // More weight on center sample
    }
    
    // Subtle frequency band enhancement for visibility
    float bandPosition = fract(freqPos / 2.0); // Creates subtle banding
    float bandEnhance = 1.0 + (sin(bandPosition * 3.14159) * 0.08); // +/- 8% modulation
    v *= bandEnhance;
    
    v = applyContrast(v, u_contrast);
    v = min(1.0, v + u_bloom * v * v);
    
    // Compress range to reduce color 15 usage (2%-91%)
    v = v * 0.89 + 0.02;
    v = clamp(v, 0.0, 1.0);
    
    vec3 color = samplePalette(v);
    
    // Artistic mode: add smooth vertical beams
    if (u_renderMode == 0) {
      float beamIntensity = v * u_verticalIntensity;
      float beam = pow(v, 2.0) * beamIntensity;
      color += vec3(beam * 0.3);
    }
    
    return vec4(color, 1.0);
  }
  
  // Polar Layout (Circular/Irisgram)
  vec4 renderPolar(vec2 uv) {
    vec2 center = vec2(0.5, 0.5);
    vec2 pos = uv - center;
    float radius = length(pos) * 2.0;
    float angle = atan(pos.y, pos.x);
    
    if (radius > 0.96) {
      return vec4(0.0, 0.0, 0.0, 1.0);
    }
    
    // Map angle to time with proper wraparound
    float timePos = (angle + 3.14159) / (2.0 * 3.14159);
    
    // Map radius to frequency (continuous, not banded)
    float freqPos = radius * float(u_frequencyBands);
    
    // Sample with radial smoothing for continuous gradients
    float v = generatePattern(uv, timePos, freqPos);
    
    // Apply smoothness by blending radially adjacent samples with proper wraparound
    if (u_smoothness > 1.0) {
      float radiusOffset = 0.5 / float(u_frequencyBands);
      float angleOffset = 0.01;
      
      // Ensure timePos wraps around properly at 0/1 boundary
      float timePos1 = fract((angle + angleOffset + 3.14159) / (2.0 * 3.14159));
      float timePos2 = fract((angle - angleOffset + 3.14159) / (2.0 * 3.14159));
      float freqPos1 = (radius + radiusOffset) * float(u_frequencyBands);
      float freqPos2 = (radius - radiusOffset) * float(u_frequencyBands);
      
      float v1 = generatePattern(uv, timePos1, freqPos);
      float v2 = generatePattern(uv, timePos2, freqPos);
      float v3 = generatePattern(uv, timePos, freqPos1);
      float v4 = generatePattern(uv, timePos, freqPos2);
      
      v = (v * 0.5 + v1 * 0.125 + v2 * 0.125 + v3 * 0.125 + v4 * 0.125); // More center weight
    }
    
    // Subtle radial band enhancement for visibility
    float bandPosition = fract(radius * float(u_frequencyBands) / 2.0);
    float bandEnhance = 1.0 + (sin(bandPosition * 3.14159) * 0.08);
    v *= bandEnhance;
    
    v = applyContrast(v, u_contrast);
    
    // Artistic mode: enhanced brightness and smooth gradients
    if (u_renderMode == 0) {
      // Lift darks, cap brights
      v = mix(0.3, 1.6, v);
      v = clamp(v, 0.0, 1.0);
      
      // Add radial smoothness
      float radialSmooth = 1.0 - pow(radius, 2.0) * 0.3;
      v *= radialSmooth;
      
      // Aggressive dynamic range expansion for full color palette utilization
      // Normalize: find min/max range and stretch to 0-1
      float vMin = 0.2; // Typical minimum in patterns
      float vMax = 0.8; // Typical maximum in patterns
      v = (v - vMin) / (vMax - vMin); // Stretch narrow range to full 0-1
      v = clamp(v, 0.0, 1.0);
      
      // Apply gamma for better distribution
      v = pow(v, 0.75); // More aggressive gamma
      
      // Compress range to reduce color 15 usage (2%-91%)
      v = v * 0.89 + 0.02;
    } else {
      v = min(1.0, v + u_bloom * v * v);
      
      // Aggressive dynamic range expansion for technical mode
      float vMin = 0.25;
      float vMax = 0.75;
      v = (v - vMin) / (vMax - vMin);
      v = clamp(v, 0.0, 1.0);
      v = pow(v, 0.8);
      // Compress range to reduce color 15 usage (3%-91%)
      v = v * 0.88 + 0.03;
    }
    
    vec3 color = samplePalette(v);
    
    // Smooth center blend for artistic mode
    if (u_renderMode == 0 && radius < 0.02) {
      float centerBlend = radius / 0.02;
      vec3 darkColor = texture2D(u_palette, vec2(0.0, 0.5)).rgb;
      color = mix(darkColor, color, centerBlend);
    }
    
    return vec4(color, 1.0);
  }
  
  // Heightfield Layout (3D Wave)
  vec4 renderHeightfield(vec2 uv) {
    float timePos = uv.x;
    float freqPos = float(u_frequencyBands) * (1.0 - uv.y);
    
    // Sample with smoothing for continuous gradients
    float v = generatePattern(uv, timePos, freqPos);
    
    // Apply smoothness (reduced for more definition)
    if (u_smoothness > 1.0) {
      float offset = 1.0 / float(u_frequencyBands);
      float v1 = generatePattern(uv, timePos, freqPos + offset);
      float v2 = generatePattern(uv, timePos, freqPos - offset);
      v = (v * 0.6 + v1 * 0.2 + v2 * 0.2);
    }
    
    // Subtle frequency band enhancement for visibility
    float bandPosition = fract(freqPos / 2.0);
    float bandEnhance = 1.0 + (sin(bandPosition * 3.14159) * 0.08);
    v *= bandEnhance;
    
    v = applyContrast(v, u_contrast);
    
    // Pseudo-3D heightfield effect
    float height = v * 0.5;
    float lighting = 1.0 - abs(uv.y - 0.5) * 0.6;
    v = v * lighting + height * 0.3;
    
    v = min(1.0, v + u_bloom * v * v);
    
    // Compress range to reduce color 15 usage (2%-91%)
    v = v * 0.89 + 0.02;
    v = clamp(v, 0.0, 1.0);
    
    vec3 color = samplePalette(v);
    
    // Artistic mode: cascading wave effect
    if (u_renderMode == 0) {
      float waveGlow = pow(v, 3.0) * 0.4;
      color += vec3(waveGlow);
    }
    
    return vec4(color, 1.0);
  }
  
  // -------- Main -------- //
  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    
    if (u_layout == 0) {
      gl_FragColor = renderHeatmap(uv);
    } else if (u_layout == 1) {
      gl_FragColor = renderPolar(uv);
    } else {
      gl_FragColor = renderHeightfield(uv);
    }
  }
`

// ----------------------- Color Palettes ----------------------- //
type RGB = [number, number, number]

const PALETTES = {
  // ==================== SINGLE COLOR SCHEMES ====================
  electronic_blue: [
    [0.0, 0.0, 0.0], [0.0, 0.02, 0.08], [0.0, 0.05, 0.15], [0.0, 0.1, 0.25],
    [0.0, 0.15, 0.4], [0.0, 0.25, 0.55], [0.0, 0.4, 0.7], [0.1, 0.55, 0.85],
    [0.2, 0.7, 0.95], [0.3, 0.85, 1.0], [0.4, 0.95, 1.0], [0.5, 1.0, 0.95],
    [0.6, 1.0, 0.85], [0.7, 1.0, 0.7], [0.85, 1.0, 0.5], [0.95, 1.0, 0.3]
  ] as RGB[],
  energetic_pink: [
    [0.0, 0.0, 0.0], [0.05, 0.0, 0.08], [0.12, 0.0, 0.15], [0.2, 0.0, 0.25],
    [0.3, 0.0, 0.35], [0.45, 0.0, 0.5], [0.6, 0.0, 0.65], [0.75, 0.05, 0.7],
    [0.9, 0.15, 0.75], [1.0, 0.3, 0.7], [1.0, 0.45, 0.6], [1.0, 0.6, 0.5],
    [1.0, 0.75, 0.4], [1.0, 0.85, 0.3], [1.0, 0.95, 0.5], [1.0, 1.0, 0.8]
  ] as RGB[],
  fire_red: [
    [0.0, 0.0, 0.0], [0.08, 0.0, 0.0], [0.15, 0.0, 0.0], [0.25, 0.0, 0.0],
    [0.4, 0.0, 0.0], [0.55, 0.05, 0.0], [0.7, 0.1, 0.0], [0.85, 0.2, 0.0],
    [1.0, 0.35, 0.0], [1.0, 0.5, 0.0], [1.0, 0.65, 0.1], [1.0, 0.75, 0.2],
    [1.0, 0.85, 0.35], [1.0, 0.95, 0.5], [1.0, 1.0, 0.7], [1.0, 1.0, 0.9]
  ] as RGB[],
  organic_green: [
    [0.0, 0.0, 0.0], [0.0, 0.08, 0.05], [0.0, 0.15, 0.1], [0.05, 0.22, 0.12],
    [0.08, 0.35, 0.15], [0.12, 0.48, 0.2], [0.2, 0.6, 0.25], [0.3, 0.7, 0.3],
    [0.45, 0.8, 0.4], [0.6, 0.88, 0.5], [0.75, 0.95, 0.6], [0.85, 1.0, 0.7],
    [0.95, 1.0, 0.8], [1.0, 1.0, 0.85], [1.0, 0.95, 0.75], [1.0, 0.9, 0.6]
  ] as RGB[],
  atmospheric_purple: [
    [0.0, 0.0, 0.0], [0.05, 0.0, 0.1], [0.1, 0.0, 0.2], [0.18, 0.05, 0.3],
    [0.28, 0.1, 0.42], [0.4, 0.15, 0.55], [0.52, 0.22, 0.68], [0.65, 0.3, 0.8],
    [0.75, 0.45, 0.88], [0.82, 0.6, 0.95], [0.88, 0.75, 1.0], [0.92, 0.85, 1.0],
    [0.95, 0.92, 1.0], [0.97, 0.95, 1.0], [0.95, 0.9, 0.98], [0.9, 0.85, 0.95]
  ] as RGB[],
  urban_gold: [
    [0.0, 0.0, 0.0], [0.1, 0.06, 0.0], [0.18, 0.12, 0.0], [0.28, 0.18, 0.02],
    [0.4, 0.25, 0.05], [0.52, 0.35, 0.08], [0.65, 0.45, 0.12], [0.78, 0.55, 0.18],
    [0.88, 0.65, 0.25], [0.95, 0.75, 0.35], [1.0, 0.85, 0.45], [1.0, 0.92, 0.6],
    [1.0, 0.95, 0.75], [0.95, 0.85, 0.6], [0.85, 0.7, 0.45], [0.75, 0.55, 0.3]
  ] as RGB[],
  ocean_teal: [
    [0.0, 0.0, 0.0], [0.0, 0.05, 0.06], [0.0, 0.12, 0.14], [0.0, 0.2, 0.22],
    [0.0, 0.3, 0.32], [0.0, 0.42, 0.45], [0.05, 0.55, 0.58], [0.12, 0.68, 0.7],
    [0.2, 0.8, 0.82], [0.35, 0.9, 0.92], [0.5, 0.95, 0.95], [0.65, 1.0, 0.98],
    [0.8, 1.0, 0.95], [0.9, 1.0, 0.9], [0.95, 0.95, 0.8], [0.98, 0.9, 0.7]
  ] as RGB[],
  sunset_coral: [
    [0.0, 0.0, 0.0], [0.08, 0.02, 0.05], [0.15, 0.05, 0.08], [0.25, 0.08, 0.12],
    [0.38, 0.12, 0.15], [0.52, 0.18, 0.2], [0.68, 0.25, 0.25], [0.82, 0.35, 0.3],
    [0.95, 0.48, 0.38], [1.0, 0.62, 0.48], [1.0, 0.75, 0.58], [1.0, 0.85, 0.68],
    [1.0, 0.92, 0.78], [1.0, 0.95, 0.85], [0.98, 0.9, 0.75], [0.95, 0.82, 0.65]
  ] as RGB[],
  
  // ==================== TRI-COLOR SCHEMES ====================
  purple_green: [
    // Row 1-2: Purple family (unchanged)
    [0.08, 0.0, 0.12], [0.15, 0.0, 0.22], [0.25, 0.05, 0.35], [0.38, 0.12, 0.5],
    [0.52, 0.22, 0.65], [0.65, 0.35, 0.78], [0.78, 0.5, 0.88], [0.88, 0.68, 0.95],
    // Row 3: Teal/Cyan family (custom hex values)
    [0.635, 0.776, 0.831], [0.388, 0.671, 0.792], [0.392, 0.765, 0.792], [0.349, 0.722, 0.655],
    // Row 4: Blue-green to light green family (custom hex values)
    [0.141, 0.463, 0.624], [0.239, 0.604, 0.310], [0.725, 0.922, 0.478], [0.953, 1.0, 0.855]
  ] as RGB[],
  pink_cyan: [
    // Row 1-2: Pink family (unchanged)
    [0.12, 0.0, 0.08], [0.22, 0.0, 0.15], [0.35, 0.05, 0.22], [0.5, 0.12, 0.32],
    [0.68, 0.22, 0.45], [0.82, 0.35, 0.58], [0.95, 0.5, 0.72], [1.0, 0.68, 0.85],
    // Row 3: Green family (from screenshot #2)
    [0.35, 0.75, 0.35], [0.35, 0.8, 0.4], [0.7, 0.85, 0.25], [0.55, 0.75, 0.35],
    // Row 4: Cyan family (custom RGB values from images)
    [0.118, 0.702, 0.373], [0.114, 0.608, 0.706], [0.5, 0.88, 0.92], [0.85, 1.0, 1.0]
  ] as RGB[],
  red_blue: [
    // Row 1-2: Red family (custom stop 0 from image 5)
    [0.145, 0.016, 0.027], [0.18, 0.0, 0.02], [0.32, 0.02, 0.05], [0.48, 0.05, 0.08],
    [0.65, 0.08, 0.12], [0.82, 0.15, 0.18], [0.95, 0.25, 0.25], [1.0, 0.38, 0.35],
    // Row 3: Magenta/Purple family (from screenshot #6)
    [0.55, 0.08, 0.45], [0.95, 0.15, 0.8], [0.65, 0.35, 0.85], [0.75, 0.55, 0.9],
    // Row 4: Blue/Purple family (custom RGB values from images)
    [0.561, 0.451, 0.949], [0.616, 0.541, 1.0], [0.855, 0.820, 1.0], [0.898, 0.878, 1.0]
  ] as RGB[],
  violet_lime: [
    // Row 1-2: Violet/Purple family (unchanged)
    [0.1, 0.12, 0.28], [0.15, 0.18, 0.38], [0.2, 0.22, 0.48], [0.25, 0.27, 0.6],
    [0.28, 0.32, 0.68], [0.32, 0.38, 0.75], [0.38, 0.45, 0.82], [0.45, 0.52, 0.88],
    // Row 3: Cyan/Green family (toned down)
    [0.32, 0.72, 0.75], [0.38, 0.58, 0.75], [0.35, 0.78, 0.38], [0.32, 0.70, 0.32],
    // Row 4: Lime/Yellow family (custom RGB values from images)
    [0.839, 0.780, 0.141], [0.843, 0.773, 0.137], [0.973, 0.933, 0.510], [1.0, 0.949, 0.4]
  ] as RGB[],
  crimson_emerald: [
    // Row 1-2: Crimson/Red family (unchanged)
    [0.1, 0.0, 0.05], [0.22, 0.02, 0.08], [0.38, 0.05, 0.12], [0.55, 0.08, 0.18],
    [0.72, 0.15, 0.25], [0.85, 0.25, 0.35], [0.95, 0.38, 0.48], [1.0, 0.55, 0.65],
    // Row 3: Blue/Cyan family (from screenshot #4)
    [0.45, 0.75, 0.85], [0.45, 0.85, 0.95], [0.25, 0.45, 0.85], [0.2, 0.35, 0.75],
    // Row 4: Emerald/Green family (compressed from original)
    [0.0, 0.18, 0.12], [0.12, 0.48, 0.35], [0.52, 0.9, 0.78], [0.88, 1.0, 0.98]
  ] as RGB[],
  
  // ==================== QUAD-COLOR SCHEMES ====================
  rainbow_sunset: [
    [0.08, 0.0, 0.15], [0.15, 0.0, 0.25], [0.22, 0.05, 0.35], [0.32, 0.12, 0.48],
    [0.55, 0.08, 0.35], [0.72, 0.12, 0.42], [0.88, 0.18, 0.52], [1.0, 0.28, 0.65],
    [0.95, 0.35, 0.22], [1.0, 0.48, 0.28], [1.0, 0.62, 0.35], [1.0, 0.75, 0.45],
    [0.98, 0.85, 0.35], [1.0, 0.92, 0.48], [1.0, 0.98, 0.68], [1.0, 1.0, 0.88]
  ] as RGB[],
  aurora_borealis: [
    [0.0, 0.08, 0.15], [0.02, 0.15, 0.28], [0.05, 0.25, 0.42], [0.1, 0.38, 0.58],
    [0.15, 0.52, 0.35], [0.22, 0.68, 0.42], [0.32, 0.82, 0.52], [0.45, 0.95, 0.65],
    [0.35, 0.68, 0.78], [0.48, 0.78, 0.88], [0.62, 0.88, 0.95], [0.78, 0.95, 1.0],
    [0.65, 0.75, 0.95], [0.75, 0.82, 1.0], [0.88, 0.9, 1.0], [0.98, 0.98, 1.0]
  ] as RGB[],
  tropical_paradise: [
    [0.05, 0.12, 0.22], [0.08, 0.22, 0.38], [0.15, 0.35, 0.55], [0.22, 0.5, 0.72],
    [0.12, 0.42, 0.35], [0.18, 0.58, 0.48], [0.28, 0.72, 0.62], [0.42, 0.85, 0.78],
    [0.85, 0.65, 0.25], [0.95, 0.75, 0.35], [1.0, 0.85, 0.48], [1.0, 0.92, 0.62],
    [0.95, 0.48, 0.38], [1.0, 0.62, 0.48], [1.0, 0.78, 0.62], [1.0, 0.9, 0.78]
  ] as RGB[],
  candy_dream: [
    [0.18, 0.05, 0.12], [0.32, 0.08, 0.22], [0.52, 0.12, 0.38], [0.75, 0.22, 0.58],
    [0.22, 0.18, 0.48], [0.28, 0.32, 0.68], [0.38, 0.52, 0.85], [0.52, 0.72, 0.98],
    [0.28, 0.52, 0.22], [0.42, 0.68, 0.35], [0.58, 0.82, 0.48], [0.75, 0.95, 0.62],
    [0.78, 0.72, 0.28], [0.92, 0.85, 0.45], [0.98, 0.92, 0.62], [1.0, 0.98, 0.82]
  ] as RGB[],
  forest_fire: [
    [0.02, 0.08, 0.05], [0.05, 0.15, 0.08], [0.08, 0.25, 0.12], [0.15, 0.38, 0.18],
    [0.22, 0.45, 0.12], [0.35, 0.58, 0.18], [0.52, 0.72, 0.25], [0.7, 0.85, 0.35],
    [0.68, 0.42, 0.08], [0.82, 0.52, 0.12], [0.95, 0.65, 0.18], [1.0, 0.78, 0.28],
    [0.92, 0.38, 0.08], [1.0, 0.48, 0.12], [1.0, 0.62, 0.22], [1.0, 0.78, 0.38]
  ] as RGB[]
}

// ----------------------- WebGL Helper Functions ----------------------- //
function createShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compilation error:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createProgram(gl: WebGLRenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader): WebGLProgram | null {
  const program = gl.createProgram()
  if (!program) return null
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program linking error:', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }
  return program
}

// ----------------------- Main Component ----------------------- //
export default function SpectrogramArtLab() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const glRef = useRef<WebGLRenderingContext | null>(null)
  const programRef = useRef<WebGLProgram | null>(null)
  const uniformsRef = useRef<any>({})
  
  // UI State
  const [seed, setSeed] = useState('73492134')
  const [layout, setLayout] = useState<'heatmap' | 'polar' | 'heightfield'>('polar')
  const [palette, setPalette] = useState<keyof typeof PALETTES>('energetic_pink')
  const [renderMode, setRenderMode] = useState<'artistic' | 'technical'>('technical')
  const [scale, setScale] = useState(1.0)
  const [isReady, setIsReady] = useState(false)
  const [showPaletteEditor, setShowPaletteEditor] = useState(false)
  
  // Custom palette state (initialized from selected palette)
  const [customPalette, setCustomPalette] = useState<RGB[]>(() => [...PALETTES.energetic_pink])
  
  // Music Input & OpenAI
  const [musicPrompt, setMusicPrompt] = useState('')
  const [openaiKey, setOpenaiKey] = useState(() => {
    const key = import.meta.env.VITE_OPENAI_API_KEY || ''
    console.log('🔑 Environment variable loaded:', key ? `${key.substring(0, 20)}...` : 'NOT FOUND')
    return key
  })
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  
  // Music Attributes (12 values from Spotify-style analysis)
  const [musicAttributes, setMusicAttributes] = useState({
    acousticness: 0.5,
    danceability: 0.5,
    energy: 0.5,
    instrumentalness: 0.5,
    key: 0,
    loudness: -30,
    mode: 1,
    vocalPresence: 0.5,
    tempo: 120,
    valence: 0.5
  })
  
  // Store justifications and confidence from OpenAI analysis
  const [attributeDetails, setAttributeDetails] = useState<{
    [key: string]: { confidence: number; justification: string }
  }>({})
  
  // Suggested color palettes from OpenAI
  const [suggestedPalettes, setSuggestedPalettes] = useState<string[]>([])
  
  // Store AI palette suggestions in a ref so they persist across re-renders
  const aiPaletteSuggestionsRef = useRef<string[]>([])
  
  // Pattern Design Controls (can be auto-derived or manually controlled)
  const [patternParams, setPatternParams] = useState({
    noiseScale: 7.0,
    verticalIntensity: 0.5,
    temporalVariation: 0.5,
    trebleEmphasis: 0.5,
    patternDensity: 0.9
  })
  
  // Direct Rendering Parameters (can be auto-derived or manually controlled)
  const [renderingParams, setRenderingParams] = useState({
    contrast: 1.7,
    bloom: 0.25,
    smoothness: 5,
    bands: 96,
    timeDetail: 1.0
  })
  
  const [bandsEnabled, setBandsEnabled] = useState(true)
  
  // ----------------------- Music → Pattern Mapping (Updated Ranges) ----------------------- //
  const applyMusicToPattern = (music: typeof musicAttributes, palettes?: string[]) => {
    // Noise Scale: Acousticness (inverted) → 8.0 (acoustic) to 17.0 (electronic)
    const noiseScale = 8.0 + (1 - music.acousticness) * 9.0
    
    // Vertical Intensity: Energy → 0.0 to 0.30
    const verticalIntensity = music.energy * 0.30
    
    // Temporal Variation: Danceability
    const temporalVariation = music.danceability
    
    // Treble Emphasis: Vocal Presence → 0.0 to 0.20
    const trebleEmphasis = music.vocalPresence * 0.20
    
    // Pattern Density: Valence (happy = denser) → 0.75 to 1.40
    const patternDensity = 0.75 + music.valence * 0.65
    
    setPatternParams({
      noiseScale,
      verticalIntensity,
      temporalVariation,
      trebleEmphasis,
      patternDensity
    })
    
    // Rendering: Loudness → Contrast (normalize -60→0 to 1.60→1.80)
    let contrast = 1.6 + ((music.loudness + 60) / 60) * 0.2
    
    // Mode: Major = slightly brighter, Minor = slightly darker
    const modeAdjustment = music.mode === 1 ? 0.05 : -0.05
    contrast += modeAdjustment
    
    // Bloom: Energy → 0.0 to 0.20
    const bloom = music.energy * 0.20
    
    // Smoothness: Instrumentalness (high instrumental = smoother)
    const smoothness = 1 + music.instrumentalness * 9
    
    // Frequency Bands: Danceability (48 to 256)
    const bands = Math.round(48 + music.danceability * 208)
    
    // Time Detail: Tempo (normalize 40-200 BPM to 0.5-1.20)
    const timeDetail = 0.5 + ((music.tempo - 40) / 160) * 0.7
    
    setRenderingParams({
      contrast: Math.max(1.6, Math.min(1.80, contrast)),
      bloom: Math.max(0, Math.min(0.20, bloom)),
      smoothness: Math.max(1, Math.min(10, smoothness)),
      bands: Math.max(48, Math.min(256, bands)),
      timeDetail: Math.max(0.5, Math.min(1.20, timeDetail))
    })
    
    // Auto-select color palette (use AI suggestions if available, otherwise fallback logic)
    selectPaletteFromMusic(music, palettes)
  }
  
  const selectPaletteFromMusic = (music: typeof musicAttributes, aiSuggestions?: string[]) => {
    console.log('🔍 selectPaletteFromMusic called with:', { aiSuggestions })
    
    // If AI provided palette suggestions, use those
    if (aiSuggestions && aiSuggestions.length > 0) {
      console.log('🔍 AI suggestions received:', aiSuggestions)
      
      // Filter to only valid palette names that exist in PALETTES
      const validSuggestions = aiSuggestions.filter(name => {
        const isValid = name in PALETTES
        console.log(`🔍 Checking palette "${name}": ${isValid ? '✅ VALID' : '❌ INVALID'}`)
        return isValid
      })
      
      console.log('🔍 Valid suggestions after filtering:', validSuggestions)
      
      if (validSuggestions.length > 0) {
        // Randomly pick from valid AI suggestions
        const selectedPalette = validSuggestions[Math.floor(Math.random() * validSuggestions.length)] as keyof typeof PALETTES
        console.log('✨ Using AI-suggested palette:', selectedPalette)
        
        setPalette(selectedPalette)
        setCustomPalette([...PALETTES[selectedPalette]])
        return
      } else {
        console.log('⚠️ No valid palettes found in AI suggestions, falling back')
      }
    } else {
      console.log('⚠️ No AI suggestions provided, falling back')
    }
    
    // Fallback to attribute-based selection if no valid AI suggestions
    console.log('⚠️ Using fallback logic based on music attributes')
    const { valence, energy, acousticness, key } = music
    
    // Key Temperature Groups:
    // Low keys (C, C#, D, D#) → 0-3 → Cool colors
    // Mid keys (E, F, F#, G) → 4-7 → Warm colors
    // High keys (G#, A, A#, B) → 8-11 → Balanced/mixed
    const keyGroup = key <= 3 ? 'cool' : key <= 7 ? 'warm' : 'balanced'
    
    let options: (keyof typeof PALETTES)[] = []
    
    // High valence + High energy + Low acoustic → bright, energetic
    if (valence > 0.6 && energy > 0.6 && acousticness < 0.4) {
      if (keyGroup === 'cool') {
        options = ['pink_cyan', 'candy_dream'] // Cooler bright colors
      } else if (keyGroup === 'warm') {
        options = ['energetic_pink', 'rainbow_sunset'] // Warmer bright colors
      } else {
        options = ['energetic_pink', 'pink_cyan', 'candy_dream', 'rainbow_sunset']
      }
    }
    // High valence + High acoustic → warm, organic
    else if (valence > 0.6 && acousticness > 0.6) {
      if (keyGroup === 'cool') {
        options = ['crimson_emerald', 'tropical_paradise'] // Cooler organic colors
      } else if (keyGroup === 'warm') {
        options = ['sunset_coral', 'purple_green'] // Warmer organic colors
      } else {
        options = ['sunset_coral', 'purple_green', 'crimson_emerald', 'tropical_paradise']
      }
    }
    // Low valence + High energy → intense, dark
    else if (valence < 0.4 && energy > 0.6) {
      if (keyGroup === 'cool') {
        options = ['violet_lime', 'candy_dream'] // Cooler intense colors
      } else if (keyGroup === 'warm') {
        options = ['fire_red', 'forest_fire'] // Warmer intense colors
      } else {
        options = ['fire_red', 'violet_lime', 'candy_dream', 'forest_fire']
      }
    }
    // Low valence + Low energy → moody, atmospheric
    else if (valence < 0.4 && energy < 0.4) {
      if (keyGroup === 'cool') {
        options = ['atmospheric_purple', 'electronic_blue', 'aurora_borealis'] // Cooler moody colors
      } else if (keyGroup === 'warm') {
        options = ['sunset_coral', 'tropical_paradise'] // Warmer moody colors
      } else {
        options = ['atmospheric_purple', 'electronic_blue', 'sunset_coral', 'aurora_borealis', 'tropical_paradise']
      }
    }
    // Default: balanced
    else {
      if (keyGroup === 'cool') {
        options = ['electronic_blue', 'aurora_borealis'] // Cooler balanced
      } else if (keyGroup === 'warm') {
        options = ['red_blue'] // Warmer balanced
      } else {
        options = ['electronic_blue', 'red_blue', 'aurora_borealis']
      }
    }
    
    const selectedPalette = options[Math.floor(Math.random() * options.length)]
    
    // Update both palette and customPalette (what's actually rendered)
    setPalette(selectedPalette)
    setCustomPalette([...PALETTES[selectedPalette]])
  }
  
  // ----------------------- OpenAI Music Analysis ----------------------- //
  const analyzeMusicPrompt = async () => {
    console.log('API Key loaded:', openaiKey ? `${openaiKey.substring(0, 20)}...` : 'NO KEY')
    console.log('Prompt:', musicPrompt)
    
    if (!musicPrompt.trim() || !openaiKey.trim()) {
      alert('Please enter both a music prompt and your OpenAI API key.')
      return
    }
    
    setIsAnalyzing(true)
    
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4',
          messages: [
            {
              role: 'system',
              content: `You are a deterministic music-attribute extractor and visual palette curator for spectrogram pattern generation. Your job is to read a user's playlist description and return: (1) numeric estimates for 10 musical attributes, and (2) 2-3 recommended color palettes that best match the genre and mood.

Base your scores ONLY on cues in the playlist prompt (genre, mood, production style, vocal/instrumental focus, era, dance intent, energy level, etc.). Do not hallucinate facts about specific songs. Output must be valid JSON only—no extra text, no markdown.

INSTRUCTIONS:
1. Read the playlist prompt provided below.
2. For each of these 10 attributes return:
   - a numeric value within the exact ranges specified
   - a confidence score between 0.00 and 1.00 (how strongly the prompt implies this value)
   - a one-sentence justification (max 25 words) citing prompt cues
3. Select 2-3 color palettes that best match the genre/mood/vibe of the music.

ATTRIBUTE RANGES:
- acousticness: float 0.00–1.00 (0=fully electronic, 1=purely acoustic)
- danceability: float 0.00–1.00 (rhythm suitability for dancing)
- energy: float 0.00–1.00 (intensity and activity level)
- instrumentalness: float 0.00–1.00 (likelihood of no vocals; 0=vocal-heavy, 1=pure instrumental)
- key: integer 0–11 (C=0, C#=1, D=2, D#=3, E=4, F=5, F#=6, G=7, G#=8, A=9, A#=10, B=11; if unknown, infer most likely and set confidence ≤0.6)
- loudness: float -60.0 to 0.0 dB (overall loudness; typical range -15 to -5)
- mode: integer 0 or 1 (0=minor key, 1=major key)
- vocalPresence: float 0.00–1.00 (combination of spoken words + live/human feel; 0=purely instrumental electronic, 1=heavy spoken word or live vocal performance)
- tempo: integer 40–200 BPM (speed of music; ballad~60-80, pop~110-130, EDM~120-140)
- valence: float 0.00–1.00 (musical positiveness/happiness; 0=sad/angry, 1=joyful/cheerful)

AVAILABLE COLOR PALETTES (choose 2-3 that best match the music):
SINGLE-COLOR:
• "fire_red" - Intense red gradients (rock, metal, aggressive, high-energy)
• "electronic_blue" - Cool blue tones (ambient, electronic, minimal, chill)
• "atmospheric_purple" - Deep purple (moody, introspective, atmospheric, lo-fi)
• "sunset_coral" - Warm coral/orange (acoustic, singer-songwriter, warm indie)

TRI-COLOR:
• "purple_green" - Purple→Teal→Green (organic indie, alternative, cool vibe)
• "pink_cyan" - Pink→Green→Cyan (synth-pop, 80s, retro)
• "red_blue" - Red→Purple→Blue (R&B, neo-soul, sophisticated, chill)
• "violet_lime" - Violet→Lime/Yellow (upbeat pop, modern, energetic)
• "energetic_pink" - Pink-focused (dance pop, EDM, club)
• "crimson_emerald" - Red→Green (alternative rock, dynamic, contrast)
• "forest_fire" - Dark earth→Red (grunge, dark rock, folk-rock)

QUAD-COLOR:
• "rainbow_sunset" - Multi-color spectrum (eclectic pop, diverse, vibrant)
• "aurora_borealis" - Purple/Green/Blue cosmic (ethereal, dreamy, ambient electronic)
• "candy_dream" - Pink/Purple/Green playful (K-pop, J-pop, kawaii, bubblegum pop)
• "tropical_paradise" - Orange/Coral/Green vibrant (tropical house, summer, upbeat)

PALETTE SELECTION GUIDE:
- Blues/Purples: Calm, mellow, ambient, atmospheric, lo-fi, chill
- Reds/Oranges: High energy, rock, metal, intense, aggressive
- Yellows/Lime: Pop, joyful, upbeat, bright, modern
- Greens/Earth: Indie, folk, organic, acoustic, natural
- Pinks/Magentas: Energetic pop, dance, playful, vibrant
- Purple-Blue: Chill, R&B, soul, sophisticated

JSON SCHEMA (must match exactly):
{
  "input_prompt": "<original prompt string>",
  "attributes": {
    "acousticness": {"value": 0.00, "confidence": 0.00, "justification": ""},
    "danceability": {"value": 0.00, "confidence": 0.00, "justification": ""},
    "energy": {"value": 0.00, "confidence": 0.00, "justification": ""},
    "instrumentalness": {"value": 0.00, "confidence": 0.00, "justification": ""},
    "key": {"value": 0, "confidence": 0.00, "justification": ""},
    "loudness": {"value": -10.0, "confidence": 0.00, "justification": ""},
    "mode": {"value": 1, "confidence": 0.00, "justification": ""},
    "vocalPresence": {"value": 0.00, "confidence": 0.00, "justification": ""},
    "tempo": {"value": 120, "confidence": 0.00, "justification": ""},
    "valence": {"value": 0.50, "confidence": 0.00, "justification": ""}
  },
  "suggested_color_palettes": ["palette_name_1", "palette_name_2", "palette_name_3"],
  "palette_reasoning": "<1-2 sentence explanation for palette choices, max 40 words>",
  "notes": "<optional 1-2 sentence summary of the overall mood/style, max 60 words>"
}

RULES:
- Return JSON only. No commentary before or after.
- Round floats to 2 decimal places
- Select 2-3 palettes from the list above that best match the genre/mood
- Use exact palette names from the list (e.g., "fire_red", "electronic_blue")
- When production style is explicit, strongly reflect it in acousticness, energy, loudness
- For vocalPresence: consider both spoken word content AND live/human vocal quality
- Keep justifications factual and tied to explicit prompt wording
- Always include the original prompt string in input_prompt`
            },
            {
              role: 'user',
              content: `Now process the playlist prompt below:\n\n${musicPrompt}`
            }
          ],
          temperature: 0.7
        })
      })
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        console.error('OpenAI API Error:', response.status, errorData)
        throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`)
      }
      
      const data = await response.json()
      console.log('OpenAI Response:', data)
      let content = data.choices[0].message.content.trim()
      console.log('Raw content:', content)
      
      // Strip markdown code blocks if present (```json ... ``` or ``` ... ```)
      content = content.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim()
      console.log('Cleaned content:', content)
      
      // Parse JSON response
      const parsed = JSON.parse(content)
      console.log('Parsed response:', parsed)
      
      // Extract values from nested structure
      const attrs = parsed.attributes
      const extractedAttributes = {
        acousticness: attrs.acousticness.value,
        danceability: attrs.danceability.value,
        energy: attrs.energy.value,
        instrumentalness: attrs.instrumentalness.value,
        key: attrs.key.value,
        loudness: attrs.loudness.value,
        mode: attrs.mode.value,
        vocalPresence: attrs.vocalPresence.value,
        tempo: attrs.tempo.value,
        valence: attrs.valence.value
      }
      
      // Extract justifications and confidence
      const details: { [key: string]: { confidence: number; justification: string } } = {}
      Object.keys(attrs).forEach(key => {
        details[key] = {
          confidence: attrs[key].confidence,
          justification: attrs[key].justification
        }
      })
      
      // Extract suggested color palettes
      const palettes = parsed.suggested_color_palettes || []
      const paletteReasoning = parsed.palette_reasoning || ''
      console.log('🎨 AI Suggested palettes:', palettes)
      console.log('🎨 Palette reasoning:', paletteReasoning)
      console.log('🎨 Full parsed response:', JSON.stringify(parsed, null, 2))
      
      console.log('Extracted attributes:', extractedAttributes)
      console.log('Extracted details:', details)
      
      // Update music attributes
      setMusicAttributes(extractedAttributes)
      setAttributeDetails(details)
      setSuggestedPalettes(palettes)
      
      // Store AI palette suggestions in ref so they persist
      aiPaletteSuggestionsRef.current = palettes
      
      // Apply to pattern & rendering
      applyMusicToPattern(extractedAttributes, palettes)
      
      alert(`✅ Music analyzed successfully!\n\n${parsed.notes || 'Pattern generated from music attributes.'}`)
      
    } catch (error) {
      console.error('Error analyzing music:', error)
      alert(`Failed to analyze music:\n${error instanceof Error ? error.message : 'Unknown error'}\n\nCheck browser console for details.`)
    } finally {
      setIsAnalyzing(false)
    }
  }
  
  // Track if we should auto-apply music changes (only after initial load)
  const isInitialMount = useRef(true)
  
  // ----------------------- Music Attributes Changed ----------------------- //
  useEffect(() => {
    // Skip on initial mount to avoid applying default values
    if (isInitialMount.current) {
      isInitialMount.current = false
      return
    }
    
    // When music attributes change manually, update pattern/rendering
    // Use persisted AI suggestions if available
    console.log('🔄 useEffect triggered, using AI suggestions from ref:', aiPaletteSuggestionsRef.current)
    applyMusicToPattern(musicAttributes, aiPaletteSuggestionsRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicAttributes])
  
  // Initialize WebGL
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    
    const gl = canvas.getContext('webgl', { 
      antialias: true, 
      alpha: false,
      preserveDrawingBuffer: true 
    })
    if (!gl) {
      console.error('WebGL not supported')
      return
    }
    
    console.log('WebGL context created')
    glRef.current = gl
    
    // Create shaders and program
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource)
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource)
    
    if (!vertexShader || !fragmentShader) {
      console.error('Shader creation failed')
      return
    }
    
    const program = createProgram(gl, vertexShader, fragmentShader)
    if (!program) {
      console.error('Program creation failed')
      return
    }
    
    console.log('Shader program created successfully')
    programRef.current = program
    gl.useProgram(program)
    
    // Set up full-screen quad
    const positions = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)
    
    const positionLocation = gl.getAttribLocation(program, 'a_position')
    gl.enableVertexAttribArray(positionLocation)
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)
    
    // Get uniform locations
    uniformsRef.current = {
      u_resolution: gl.getUniformLocation(program, 'u_resolution'),
      u_seed: gl.getUniformLocation(program, 'u_seed'),
      u_layout: gl.getUniformLocation(program, 'u_layout'),
      u_renderMode: gl.getUniformLocation(program, 'u_renderMode'),
      u_noiseScale: gl.getUniformLocation(program, 'u_noiseScale'),
      u_verticalIntensity: gl.getUniformLocation(program, 'u_verticalIntensity'),
      u_temporalVariation: gl.getUniformLocation(program, 'u_temporalVariation'),
      u_trebleEmphasis: gl.getUniformLocation(program, 'u_trebleEmphasis'),
      u_patternDensity: gl.getUniformLocation(program, 'u_patternDensity'),
      u_contrast: gl.getUniformLocation(program, 'u_contrast'),
      u_bloom: gl.getUniformLocation(program, 'u_bloom'),
      u_smoothness: gl.getUniformLocation(program, 'u_smoothness'),
      u_frequencyBands: gl.getUniformLocation(program, 'u_frequencyBands'),
      u_timeDetail: gl.getUniformLocation(program, 'u_timeDetail'),
      u_palette: gl.getUniformLocation(program, 'u_palette'),
    }
    
    console.log('WebGL initialization complete')
    setIsReady(true)
  }, [])
  
  // Render whenever parameters change
  useEffect(() => {
    if (!isReady) return
    
    const canvas = canvasRef.current
    const gl = glRef.current
    const program = programRef.current
    const uniforms = uniformsRef.current
    
    if (!canvas || !gl || !program || !uniforms.u_resolution) {
      console.error('Missing rendering resources')
      return
    }
    
    // Set canvas size - always square 1200x1200
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const size = Math.floor(1200 * scale)
    canvas.width = size * dpr
    canvas.height = size * dpr
    canvas.style.width = size + 'px'
    canvas.style.height = size + 'px'
    
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(program)
    
    // Update uniforms
    gl.uniform2f(uniforms.u_resolution, canvas.width, canvas.height)
    
    // Convert seed to number
    let seedNum = 0
    for (let i = 0; i < seed.length; i++) {
      seedNum = (seedNum * 31 + seed.charCodeAt(i)) >>> 0
    }
    gl.uniform1f(uniforms.u_seed, seedNum / 4294967296)
    
    // Layout
    const layoutMap = { heatmap: 0, polar: 1, heightfield: 2 }
    gl.uniform1i(uniforms.u_layout, layoutMap[layout])
    
    // Render mode
    gl.uniform1i(uniforms.u_renderMode, renderMode === 'artistic' ? 0 : 1)
    
    // Pattern parameters
    gl.uniform1f(uniforms.u_noiseScale, patternParams.noiseScale)
    gl.uniform1f(uniforms.u_verticalIntensity, patternParams.verticalIntensity)
    gl.uniform1f(uniforms.u_temporalVariation, patternParams.temporalVariation)
    gl.uniform1f(uniforms.u_trebleEmphasis, patternParams.trebleEmphasis)
    gl.uniform1f(uniforms.u_patternDensity, patternParams.patternDensity)
    
    // Rendering parameters
    gl.uniform1f(uniforms.u_contrast, renderingParams.contrast)
    gl.uniform1f(uniforms.u_bloom, renderingParams.bloom)
    gl.uniform1f(uniforms.u_smoothness, renderingParams.smoothness)
    gl.uniform1i(uniforms.u_frequencyBands, bandsEnabled ? renderingParams.bands : 512)
    gl.uniform1f(uniforms.u_timeDetail, renderingParams.timeDetail)
    
    // Color palette as texture (use custom palette)
    const paletteColors = customPalette
    const paletteData = new Uint8Array(16 * 4) // 16 colors x RGBA
    for (let i = 0; i < 16; i++) {
      const color = paletteColors[i]
      paletteData[i * 4 + 0] = Math.round(color[0] * 255)
      paletteData[i * 4 + 1] = Math.round(color[1] * 255)
      paletteData[i * 4 + 2] = Math.round(color[2] * 255)
      paletteData[i * 4 + 3] = 255
    }
    
    // Create/update palette texture
    const paletteTexture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, paletteTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 16, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, paletteData)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(uniforms.u_palette, 0)
    
    // Draw
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    
    // Check for WebGL errors
    const error = gl.getError()
    if (error !== gl.NO_ERROR) {
      console.error('WebGL error after rendering:', error)
    } else {
      console.log('Render complete')
    }
  }, [isReady, seed, layout, renderMode, scale, patternParams, renderingParams, customPalette, bandsEnabled])
  
  function updatePatternParam(key: string, value: number) {
    setPatternParams(prev => ({ ...prev, [key]: value }))
  }
  
  function updateRenderingParam(key: string, value: number) {
    setRenderingParams(prev => ({ ...prev, [key]: value }))
  }
  
  function randomizeSeed() {
    setSeed(String(Math.floor(Math.random() * 100000000)))
  }

  function randomizePatternAndRendering() {
    // Randomize Pattern Design params
    setPatternParams({
      noiseScale: 5.5 + Math.random() * 14.5, // 5.5 to 20.0
      verticalIntensity: Math.random(), // 0 to 1.0
      temporalVariation: Math.random(), // 0 to 1.0
      trebleEmphasis: Math.random() * 0.55, // 0 to 0.55
      patternDensity: 0.75 + Math.random() * 0.65 // 0.75 to 1.40
    })
    
    // Randomize Rendering params
    setRenderingParams({
      contrast: 1.6 + Math.random() * 0.4, // 1.60 to 2.00
      bloom: Math.random() * 0.25, // 0 to 0.25
      smoothness: Math.floor(1 + Math.random() * 9), // 1 to 10
      bands: Math.floor(48 + Math.random() * 208 / 8) * 8, // 48 to 256 (step 8)
      timeDetail: 0.5 + Math.random() * 1.5 // 0.5 to 2.0
    })
  }

  function randomizeMusicAttributes() {
    // Clear AI palette suggestions so fallback logic can assign new palette based on random attributes
    aiPaletteSuggestionsRef.current = []
    setSuggestedPalettes([])
    console.log('🎲 Randomizing music attributes, clearing AI palette suggestions')
    
    setMusicAttributes({
      acousticness: Math.random(),
      danceability: Math.random(),
      energy: Math.random(),
      instrumentalness: Math.random(),
      key: Math.floor(Math.random() * 12), // 0 to 11
      loudness: -60 + Math.random() * 60, // -60 to 0
      mode: Math.round(Math.random()), // 0 or 1
      vocalPresence: Math.random(),
      tempo: 40 + Math.random() * 160, // 40 to 200
      valence: Math.random()
    })
  }
  
  function handlePaletteChange(newPalette: keyof typeof PALETTES) {
    setPalette(newPalette)
    setCustomPalette([...PALETTES[newPalette]])
  }
  
  function updatePaletteColor(index: number, color: string) {
    // Convert hex to RGB [0-1]
    const hex = color.replace('#', '')
    const r = parseInt(hex.substring(0, 2), 16) / 255
    const g = parseInt(hex.substring(2, 4), 16) / 255
    const b = parseInt(hex.substring(4, 6), 16) / 255
    
    setCustomPalette(prev => {
      const newPalette = [...prev]
      newPalette[index] = [r, g, b]
      return newPalette
    })
  }
  
  function resetPalette() {
    setCustomPalette([...PALETTES[palette]])
  }
  
  function rgbToHex(rgb: RGB): string {
    const r = Math.round(rgb[0] * 255).toString(16).padStart(2, '0')
    const g = Math.round(rgb[1] * 255).toString(16).padStart(2, '0')
    const b = Math.round(rgb[2] * 255).toString(16).padStart(2, '0')
    return `#${r}${g}${b}`
  }
  
  function exportPNG(px = 3000) {
    const canvas = canvasRef.current
    if (!canvas) return
    
    // Create high-res export (always square)
    const originalScale = scale
    setScale(px / 1024)
    
    setTimeout(() => {
      const dataUrl = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      link.download = `pattern-${layout}-${renderMode}-${seed}.png`
      link.href = dataUrl
      link.click()
      setScale(originalScale)
    }, 100)
  }

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(to bottom, #0a0a0a, #1a1a1a)', color: '#f5f5f5', padding: '2rem' }}>
      <style>{`
        body { margin: 0; font-family: system-ui, -apple-system, sans-serif; }
        .card { background: rgba(30,30,30,0.6); backdrop-filter: blur(10px); border: 1px solid rgba(100,100,100,0.2); border-radius: 12px; padding: 1.5rem; }
        input[type=range] { width: 100%; accent-color: #10b981; }
        button { cursor: pointer; transition: all 0.2s; }
        button:hover { transform: translateY(-1px); }
      `}</style>
      
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <header style={{ marginBottom: '2rem', textAlign: 'center' }}>
          <h1 style={{ fontSize: '3rem', margin: 0, color: '#ffffff' }}>
            Spectrogram Pattern Generator
          </h1>
          <p style={{ color: '#999', marginTop: '0.5rem' }}>GPU-Accelerated Spectrogram-Inspired Art</p>
        </header>
        
        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 320px', gap: '1.5rem' }}>
          {/* ==================== LEFT PANEL - Pattern & Rendering Controls ==================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' }}>
            {/* Pattern ID */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>Pattern ID (Seed)</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  value={seed}
                  onChange={e => setSeed(e.target.value)}
                  style={{ flex: 1, background: '#1a1a1a', border: '1px solid #333', borderRadius: '6px', padding: '0.5rem', color: '#f5f5f5' }}
                />
                <button
                  onClick={randomizeSeed}
                  style={{ background: '#374151', border: 'none', borderRadius: '6px', padding: '0.5rem 1rem', color: '#f5f5f5' }}
                >
                  🎲
                </button>
              </div>
              <p style={{ fontSize: '0.75rem', color: '#666', marginTop: '0.5rem' }}>Unique identifier for this pattern</p>
          </div>

            {/* Pattern Design Controls */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1rem', margin: 0 }}>🎨 Pattern Design</h3>
                <button
                  onClick={randomizePatternAndRendering}
                  style={{ 
                    background: '#555', 
                    border: 'none', 
                    borderRadius: '6px', 
                    padding: '0.4rem 0.8rem', 
                    color: '#fff',
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    cursor: 'pointer'
                  }}
                >
                  🎲 Randomize All
                </button>
              </div>
              <div style={{ display: 'grid', gap: '1rem' }}>
                {Object.entries({
                  noiseScale: { label: 'Noise Scale', min: 8.0, max: 17.0, step: 0.5 },
                  verticalIntensity: { label: 'Vertical Intensity', min: 0, max: 0.30, step: 0.05 },
                  temporalVariation: { label: 'Temporal Variation', min: 0, max: 1.0, step: 0.05 },
                  trebleEmphasis: { label: 'Treble Emphasis', min: 0, max: 0.20, step: 0.05 },
                  patternDensity: { label: 'Pattern Density', min: 0.75, max: 1.40, step: 0.05 }
                }).map(([key, config]) => (
                  <div key={key}>
                    <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                      {config.label}: {patternParams[key as keyof typeof patternParams].toFixed(2)}
                    </label>
                    <input
                      type="range"
                      min={config.min}
                      max={config.max}
                      step={config.step}
                      value={patternParams[key as keyof typeof patternParams]}
                      onChange={e => updatePatternParam(key, parseFloat(e.target.value))}
                    />
                  </div>
                ))}
              </div>
              <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.75rem', fontStyle: 'italic' }}>
                Note: Fixed 0.05 organic grain applied to all artworks
              </p>
        </div>

            {/* Direct Rendering Parameters */}
            <div className="card">
              <h3 style={{ fontSize: '1rem', margin: '0 0 1rem 0' }}>⚙️ Rendering</h3>
              <div style={{ display: 'grid', gap: '1rem' }}>
                {Object.entries({
                  contrast: { label: 'Contrast', min: 1.60, max: 1.80, step: 0.1 },
                  bloom: { label: 'Bloom', min: 0, max: 0.20, step: 0.05 },
                  smoothness: { label: 'Smoothness', min: 1, max: 10, step: 1 },
                  bands: { label: 'Frequency Bands', min: 48, max: 256, step: 8 },
                  timeDetail: { label: 'Time Detail', min: 0.5, max: 1.20, step: 0.1 }
                }).map(([key, config]) => (
                  <div key={key}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <label style={{ fontSize: '0.75rem' }}>
                        {config.label}: {key === 'smoothness' || key === 'bands' ? renderingParams[key as keyof typeof renderingParams] : renderingParams[key as keyof typeof renderingParams].toFixed(2)}
                      </label>
                      {key === 'bands' && (
                        <label style={{ fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={bandsEnabled}
                            onChange={e => setBandsEnabled(e.target.checked)}
                            style={{ cursor: 'pointer' }}
                          />
                          Enable
                        </label>
                      )}
                    </div>
                    <input
                      type="range"
                      min={config.min}
                      max={config.max}
                      step={config.step}
                      value={renderingParams[key as keyof typeof renderingParams]}
                      onChange={e => updateRenderingParam(key, key === 'smoothness' || key === 'bands' ? parseInt(e.target.value) : parseFloat(e.target.value))}
                      disabled={key === 'bands' && !bandsEnabled}
                      style={{ opacity: key === 'bands' && !bandsEnabled ? 0.5 : 1 }}
                    />
                  </div>
                ))}
              </div>
        </div>

            {/* Visualization Style */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>Visualization Style</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                {(['heatmap', 'polar', 'heightfield'] as const).map(l => (
                  <button
                    key={l}
                    onClick={() => setLayout(l)}
                    style={{
                      background: layout === l ? '#10b981' : '#374151',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0.5rem',
                      color: '#f5f5f5',
                      fontSize: '0.75rem'
                    }}
                  >
                    {l === 'heatmap' ? 'Flat' : l === 'polar' ? 'Circular' : '3D Wave'}
                  </button>
                ))}
              </div>
            </div>
            
            {/* Color Scheme */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>Color Scheme</label>
              <select
                value={palette}
                onChange={e => handlePaletteChange(e.target.value as keyof typeof PALETTES)}
                style={{ width: '100%', background: '#1a1a1a', border: '1px solid #333', borderRadius: '6px', padding: '0.5rem', color: '#f5f5f5' }}
              >
                <optgroup label="━━━ Single Color ━━━">
                  <option value="electronic_blue">Electronic Blue</option>
                  <option value="energetic_pink">Energetic Pink</option>
                  <option value="fire_red">Fire Red</option>
                  <option value="organic_green">Organic Green</option>
                  <option value="atmospheric_purple">Atmospheric Purple</option>
                  <option value="urban_gold">Urban Gold</option>
                  <option value="ocean_teal">Ocean Teal</option>
                  <option value="sunset_coral">Sunset Coral</option>
                </optgroup>
                
                <optgroup label="━━━ Tri-Color ━━━">
                  <option value="purple_green">Purple-Green</option>
                  <option value="pink_cyan">Pink-Cyan</option>
                  <option value="red_blue">Red-Blue</option>
                  <option value="violet_lime">Violet-Lime</option>
                  <option value="crimson_emerald">Crimson-Emerald</option>
                </optgroup>
                
                <optgroup label="━━━ Quad-Color ━━━">
                  <option value="rainbow_sunset">Rainbow Sunset</option>
                  <option value="aurora_borealis">Aurora Borealis</option>
                  <option value="tropical_paradise">Tropical Paradise</option>
                  <option value="candy_dream">Candy Dream</option>
                  <option value="forest_fire">Forest Fire</option>
                </optgroup>
              </select>
              
              <div style={{ marginTop: '1rem' }}>
                <button 
                  className="text-xs text-zinc-500 hover:text-zinc-300" 
                  onClick={()=>setShowPaletteEditor(!showPaletteEditor)}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
                >
                  {showPaletteEditor ? '▼' : '▶'} Customize Colors
                </button>
                
                {showPaletteEditor && (
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <p style={{ fontSize: '0.75rem', color: '#888', margin: 0 }}>
                        Edit the 16 color stops in this gradient
                      </p>
                      <button
                        onClick={resetPalette}
                        style={{ 
                          background: '#374151', 
                          border: 'none', 
                          borderRadius: '4px', 
                          padding: '0.25rem 0.5rem', 
                          color: '#f5f5f5',
                          fontSize: '0.75rem',
                          cursor: 'pointer'
                        }}
                      >
                        Reset
                      </button>
            </div>
                    
                    {/* Gradient Preview */}
                    <div style={{ 
                      height: '40px', 
                      borderRadius: '6px', 
                      marginBottom: '1rem',
                      background: `linear-gradient(to right, ${customPalette.map(c => `rgb(${Math.round(c[0]*255)},${Math.round(c[1]*255)},${Math.round(c[2]*255)})`).join(', ')})`,
                      border: '1px solid #333'
                    }} />
                    
                    {/* Color Pickers Grid */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: 'repeat(4, 1fr)', 
                      gap: '0.5rem',
                      maxHeight: '300px',
                      overflowY: 'auto',
                      padding: '0.25rem'
                    }}>
                      {customPalette.map((color, index) => (
                        <div key={index} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                          <input
                            type="color"
                            value={rgbToHex(color)}
                            onChange={e => updatePaletteColor(index, e.target.value)}
                            style={{ 
                              width: '100%', 
                              height: '36px', 
                              border: '1px solid #333', 
                              borderRadius: '4px',
                              cursor: 'pointer',
                              background: 'none'
                            }}
                          />
                          <span style={{ fontSize: '0.65rem', color: '#666' }}>#{index}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            {/* Render Mode */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>Rendering Style</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={() => setRenderMode('artistic')}
                  style={{
                    flex: 1,
                    background: renderMode === 'artistic' ? '#10b981' : '#374151',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.5rem',
                    color: '#f5f5f5'
                  }}
                >
                  Artistic (Smooth)
                </button>
                <button
                  onClick={() => setRenderMode('technical')}
                  style={{
                    flex: 1,
                    background: renderMode === 'technical' ? '#10b981' : '#374151',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.5rem',
                    color: '#f5f5f5'
                  }}
                >
                  Technical
                </button>
            </div>
            </div>
          </div>

          {/* ==================== CENTER PANEL - Canvas (1024x1024px) ==================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
            <div className="card" style={{ 
              padding: '1rem', 
              overflow: 'hidden', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              position: 'relative',
              aspectRatio: '1 / 1',
              width: '100%',
              maxWidth: '1200px'
            }}>
              {!isReady && (
                <div style={{ position: 'absolute', color: '#666', fontSize: '1rem' }}>
                  Initializing WebGL...
                </div>
              )}
              <canvas 
                ref={canvasRef} 
                style={{ 
                  display: 'block', 
                  maxWidth: '100%', 
                  maxHeight: '100%',
                  width: '1200px',
                  height: '1200px',
                  objectFit: 'contain'
                }} 
              />
            </div>
            
            {/* Export Button */}
            <button
              onClick={() => exportPNG(1024)}
              style={{
                background: '#555',
                border: 'none',
                borderRadius: '8px',
                padding: '0.75rem 1.5rem',
                color: '#fff',
                fontSize: '0.95rem',
                fontWeight: 600,
                width: 'fit-content'
              }}
            >
              💾 Export PNG (1024x1024)
            </button>
          </div>

          {/* ==================== RIGHT PANEL - Music Input & Attributes ==================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' }}>
            {/* OpenAI API Key */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>🔑 OpenAI API Key</label>
              <input
                type="password"
                value={openaiKey}
                onChange={e => setOpenaiKey(e.target.value)}
                placeholder="sk-..."
                style={{ width: '100%', background: '#1a1a1a', border: '1px solid #333', borderRadius: '6px', padding: '0.5rem', color: '#f5f5f5', fontSize: '0.85rem' }}
              />
              <p style={{ fontSize: '0.7rem', color: '#666', marginTop: '0.5rem' }}>Used to analyze music prompts</p>
            </div>

            {/* Music Prompt */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>🎵 Music Prompt</label>
              <textarea
                value={musicPrompt}
                onChange={e => setMusicPrompt(e.target.value)}
                placeholder="Describe your music... (e.g., 'upbeat indie folk with acoustic guitars and cheerful vocals')"
                style={{ 
                  width: '100%', 
                  background: '#1a1a1a', 
                  border: '1px solid #333', 
                  borderRadius: '6px', 
                  padding: '0.5rem', 
                  color: '#f5f5f5', 
                  fontSize: '0.85rem',
                  minHeight: '80px',
                  resize: 'vertical',
                  fontFamily: 'inherit'
                }}
              />
              <button
                onClick={analyzeMusicPrompt}
                disabled={isAnalyzing || !musicPrompt.trim() || !openaiKey.trim()}
                style={{
                  marginTop: '0.5rem',
                  width: '100%',
                  background: isAnalyzing ? '#555' : '#8b5cf6',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.75rem',
                  color: '#fff',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer'
                }}
              >
                {isAnalyzing ? '⏳ Analyzing...' : '✨ Analyze & Generate'}
              </button>
            </div>

            {/* Music Attributes */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1rem', margin: 0 }}>🎼 Music Attributes</h3>
                <button
                  onClick={randomizeMusicAttributes}
                  style={{ 
                    background: '#555', 
                    border: 'none', 
                    borderRadius: '6px', 
                    padding: '0.4rem 0.8rem', 
                    color: '#fff',
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    cursor: 'pointer'
                  }}
                >
                  🎲 Randomize All
                </button>
              </div>
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {/* Acousticness */}
            <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Acousticness: {musicAttributes.acousticness.toFixed(2)}
                    {attributeDetails.acousticness && (
                      <span style={{ 
                        marginLeft: '0.5rem', 
                        fontSize: '0.65rem', 
                        color: attributeDetails.acousticness.confidence > 0.7 ? '#10b981' : attributeDetails.acousticness.confidence > 0.4 ? '#f59e0b' : '#ef4444',
                        fontWeight: 600
                      }}>
                        ●{Math.round(attributeDetails.acousticness.confidence * 100)}%
                      </span>
                    )}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={musicAttributes.acousticness}
                    onChange={e => setMusicAttributes({...musicAttributes, acousticness: parseFloat(e.target.value)})}
                  />
                  {attributeDetails.acousticness ? (
                    <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>
                      💡 {attributeDetails.acousticness.justification}
                    </p>
                  ) : (
                    <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Acoustic vs electronic</p>
                  )}
            </div>

                {/* Danceability */}
            <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Danceability: {musicAttributes.danceability.toFixed(2)}
                    {attributeDetails.danceability && (
                      <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.danceability.confidence > 0.7 ? '#10b981' : attributeDetails.danceability.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>
                        ●{Math.round(attributeDetails.danceability.confidence * 100)}%
                      </span>
                    )}
                  </label>
                  <input type="range" min={0} max={1} step={0.01} value={musicAttributes.danceability} onChange={e => setMusicAttributes({...musicAttributes, danceability: parseFloat(e.target.value)})} />
                  {attributeDetails.danceability ? (
                    <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.danceability.justification}</p>
                  ) : (
                    <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Suitable for dancing</p>
                  )}
            </div>

                {/* Energy */}
            <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Energy: {musicAttributes.energy.toFixed(2)}
                    {attributeDetails.energy && (
                      <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.energy.confidence > 0.7 ? '#10b981' : attributeDetails.energy.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>
                        ●{Math.round(attributeDetails.energy.confidence * 100)}%
                      </span>
                    )}
                  </label>
                  <input type="range" min={0} max={1} step={0.01} value={musicAttributes.energy} onChange={e => setMusicAttributes({...musicAttributes, energy: parseFloat(e.target.value)})} />
                  {attributeDetails.energy ? (
                    <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.energy.justification}</p>
                  ) : (
                    <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Intensity & activity</p>
                  )}
            </div>

                {/* Instrumentalness */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Instrumentalness: {musicAttributes.instrumentalness.toFixed(2)}
                    {attributeDetails.instrumentalness && (
                      <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.instrumentalness.confidence > 0.7 ? '#10b981' : attributeDetails.instrumentalness.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>
                        ●{Math.round(attributeDetails.instrumentalness.confidence * 100)}%
                      </span>
                    )}
                  </label>
                  <input type="range" min={0} max={1} step={0.01} value={musicAttributes.instrumentalness} onChange={e => setMusicAttributes({...musicAttributes, instrumentalness: parseFloat(e.target.value)})} />
                  {attributeDetails.instrumentalness ? (
                    <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.instrumentalness.justification}</p>
                  ) : (
                    <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>No vocals likelihood</p>
                  )}
          </div>

                {/* Key */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Key: {['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][musicAttributes.key]}
                    {attributeDetails.key && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.key.confidence > 0.7 ? '#10b981' : attributeDetails.key.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>●{Math.round(attributeDetails.key.confidence * 100)}%</span>}
                  </label>
                  <input type="range" min={0} max={11} step={1} value={musicAttributes.key} onChange={e => setMusicAttributes({...musicAttributes, key: parseInt(e.target.value)})} />
                  {attributeDetails.key ? <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.key.justification}</p> : <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Musical key (C-B)</p>}
          </div>


                {/* Loudness */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Loudness: {musicAttributes.loudness.toFixed(0)} dB
                    {attributeDetails.loudness && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.loudness.confidence > 0.7 ? '#10b981' : attributeDetails.loudness.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>●{Math.round(attributeDetails.loudness.confidence * 100)}%</span>}
                  </label>
                  <input type="range" min={-60} max={0} step={1} value={musicAttributes.loudness} onChange={e => setMusicAttributes({...musicAttributes, loudness: parseInt(e.target.value)})} />
                  {attributeDetails.loudness ? <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.loudness.justification}</p> : <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Overall loudness</p>}
          </div>

                {/* Mode */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Mode: {musicAttributes.mode === 0 ? 'Minor' : 'Major'}
                    {attributeDetails.mode && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.mode.confidence > 0.7 ? '#10b981' : attributeDetails.mode.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>●{Math.round(attributeDetails.mode.confidence * 100)}%</span>}
                  </label>
                  <input type="range" min={0} max={1} step={1} value={musicAttributes.mode} onChange={e => setMusicAttributes({...musicAttributes, mode: parseInt(e.target.value)})} />
                  {attributeDetails.mode ? <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.mode.justification}</p> : <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Major or minor key</p>}
        </div>

                {/* Vocal Presence */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Vocal Presence: {musicAttributes.vocalPresence.toFixed(2)}
                    {attributeDetails.vocalPresence && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.vocalPresence.confidence > 0.7 ? '#10b981' : attributeDetails.vocalPresence.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>●{Math.round(attributeDetails.vocalPresence.confidence * 100)}%</span>}
                  </label>
                  <input type="range" min={0} max={1} step={0.01} value={musicAttributes.vocalPresence} onChange={e => setMusicAttributes({...musicAttributes, vocalPresence: parseFloat(e.target.value)})} />
                  {attributeDetails.vocalPresence ? <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.vocalPresence.justification}</p> : <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Human/vocal/live element</p>}
                </div>

                {/* Tempo */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Tempo: {musicAttributes.tempo.toFixed(0)} BPM
                    {attributeDetails.tempo && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.tempo.confidence > 0.7 ? '#10b981' : attributeDetails.tempo.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>●{Math.round(attributeDetails.tempo.confidence * 100)}%</span>}
                  </label>
                  <input type="range" min={40} max={200} step={1} value={musicAttributes.tempo} onChange={e => setMusicAttributes({...musicAttributes, tempo: parseInt(e.target.value)})} />
                  {attributeDetails.tempo ? <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.tempo.justification}</p> : <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Speed of music</p>}
                </div>


                {/* Valence */}
                <div>
                  <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>
                    Valence: {musicAttributes.valence.toFixed(2)}
                    {attributeDetails.valence && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', color: attributeDetails.valence.confidence > 0.7 ? '#10b981' : attributeDetails.valence.confidence > 0.4 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>●{Math.round(attributeDetails.valence.confidence * 100)}%</span>}
                  </label>
                  <input type="range" min={0} max={1} step={0.01} value={musicAttributes.valence} onChange={e => setMusicAttributes({...musicAttributes, valence: parseFloat(e.target.value)})} />
                  {attributeDetails.valence ? <p style={{ fontSize: '0.65rem', color: '#999', marginTop: '0.2rem', fontStyle: 'italic', lineHeight: '1.3' }}>💡 {attributeDetails.valence.justification}</p> : <p style={{ fontSize: '0.65rem', color: '#666', marginTop: '0.1rem' }}>Positiveness/happiness</p>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
