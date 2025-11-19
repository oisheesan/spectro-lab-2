// ==================== ARCHIVED COLOR PALETTES ====================
// These palettes were removed from the main tool but preserved for future reference
// Date archived: 2025-11-14

type RGB = [number, number, number]

export const ARCHIVED_PALETTES = {
  // ==================== DUAL-COLOR SCHEMES ====================
  blue_orange: [
    // Row 1-2: Blue family (unchanged)
    [0.0, 0.0, 0.05], [0.0, 0.05, 0.15], [0.0, 0.12, 0.28], [0.05, 0.22, 0.42],
    [0.12, 0.35, 0.58], [0.22, 0.5, 0.75], [0.35, 0.65, 0.88], [0.5, 0.8, 0.98],
    // Row 3: Blue/Purple/Magenta family (from screenshot #7)
    [0.3, 0.45, 0.85], [0.05, 0.02, 0.12], [0.65, 0.25, 0.85], [0.55, 0.75, 0.95],
    // Row 4: Orange family (compressed from original)
    [0.55, 0.35, 0.05], [0.82, 0.55, 0.12], [1.0, 0.88, 0.45], [1.0, 0.98, 0.85]
  ] as RGB[],
  
  magenta_green: [
    // Row 1-2: Magenta family (unchanged)
    [0.05, 0.0, 0.04], [0.18, 0.01, 0.15], [0.36, 0.02, 0.31], [0.52, 0.05, 0.46],
    [0.66, 0.08, 0.58], [0.82, 0.12, 0.72], [0.96, 0.18, 0.85], [0.99, 0.1, 0.87],
    // Row 3: Yellow/Orange/Brown family (from screenshot #8)
    [0.95, 0.85, 0.15], [0.95, 0.35, 0.15], [0.95, 0.35, 0.15], [0.35, 0.15, 0.08],
    // Row 4: Green family (compressed from original)
    [0.02, 0.12, 0.02], [0.08, 0.42, 0.1], [0.15, 0.94, 0.25], [0.48, 1.0, 0.58]
  ] as RGB[],
  
  blue_green: [
    // Row 1-2: Blue family (unchanged)
    [0.055, 0.047, 0.1], [0.063, 0.059, 0.1], [0.12, 0.1, 0.28], [0.18, 0.15, 0.45],
    [0.24, 0.18, 0.62], [0.3, 0.22, 0.75], [0.36, 0.28, 0.88], [0.42, 0.35, 0.95],
    // Row 3: Maroon/Pink/Orange family (from screenshot #3)
    [0.45, 0.08, 0.08], [0.95, 0.1, 0.55], [0.95, 0.55, 0.65], [0.75, 0.25, 0.2],
    // Row 4: Green family (compressed from original)
    [0.08, 0.1, 0.02], [0.22, 0.25, 0.07], [0.64, 0.67, 0.35], [0.88, 0.92, 0.7]
  ] as RGB[],
  
  // ==================== QUAD-COLOR SCHEMES ====================
  cosmic_nebula: [
    [0.08, 0.0, 0.15], [0.15, 0.02, 0.28], [0.25, 0.05, 0.45], [0.38, 0.1, 0.65],
    [0.05, 0.22, 0.48], [0.08, 0.38, 0.68], [0.15, 0.58, 0.85], [0.25, 0.78, 0.98],
    [0.55, 0.35, 0.05], [0.75, 0.48, 0.08], [0.92, 0.62, 0.12], [1.0, 0.78, 0.22],
    [0.65, 0.08, 0.35], [0.82, 0.12, 0.52], [0.95, 0.22, 0.72], [1.0, 0.38, 0.88]
  ] as RGB[],
  
  ocean_depths: [
    [0.02, 0.0, 0.15], [0.05, 0.02, 0.25], [0.08, 0.05, 0.38], [0.12, 0.08, 0.55],
    [0.0, 0.22, 0.28], [0.02, 0.38, 0.42], [0.05, 0.58, 0.58], [0.12, 0.78, 0.75],
    [0.22, 0.08, 0.38], [0.38, 0.12, 0.58], [0.58, 0.18, 0.78], [0.78, 0.28, 0.95],
    [0.48, 0.52, 0.62], [0.62, 0.68, 0.78], [0.78, 0.82, 0.92], [0.92, 0.95, 1.0]
  ] as RGB[],
  
  desert_oasis: [
    [0.18, 0.08, 0.02], [0.32, 0.15, 0.05], [0.48, 0.22, 0.08], [0.65, 0.32, 0.12],
    [0.75, 0.32, 0.05], [0.88, 0.45, 0.08], [0.98, 0.58, 0.12], [1.0, 0.72, 0.22],
    [0.55, 0.08, 0.35], [0.72, 0.12, 0.52], [0.88, 0.18, 0.68], [0.98, 0.28, 0.85],
    [0.15, 0.38, 0.65], [0.22, 0.55, 0.82], [0.35, 0.72, 0.95], [0.52, 0.88, 1.0]
  ] as RGB[]
}

// Color scheme metadata
export const ARCHIVED_PALETTE_INFO = {
  blue_orange: {
    type: 'Tri-Color',
    description: 'Cool blues transitioning through purples to warm oranges',
    archived_reason: 'Simplified palette selection'
  },
  magenta_green: {
    type: 'Tri-Color',
    description: 'Vibrant magenta through yellows to bright greens',
    archived_reason: 'Simplified palette selection'
  },
  blue_green: {
    type: 'Tri-Color',
    description: 'Deep blues through maroons/pinks to earthy greens',
    archived_reason: 'Simplified palette selection'
  },
  cosmic_nebula: {
    type: 'Quad-Color',
    description: 'Purple, cyan, gold, and magenta like a cosmic nebula',
    archived_reason: 'Simplified palette selection'
  },
  ocean_depths: {
    type: 'Quad-Color',
    description: 'Deep blues, teals, purples, and silvers like ocean depths',
    archived_reason: 'Simplified palette selection'
  },
  desert_oasis: {
    type: 'Quad-Color',
    description: 'Warm desert tans through magentas to cool oasis blues',
    archived_reason: 'Simplified palette selection'
  }
}

