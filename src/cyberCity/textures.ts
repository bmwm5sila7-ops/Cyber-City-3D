import * as THREE from 'three';

export interface ProceduralTextureSet {
  facadeMaps: Array<{
    map: THREE.CanvasTexture;
    emissiveMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  }>;
  roadMap: THREE.CanvasTexture;
  roadRoughnessMap: THREE.CanvasTexture;
  billboardMaps: THREE.CanvasTexture[];
  helipadMap: THREE.CanvasTexture;
  particleMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeFacadeSet(
  seed: number,
  accentHex: string,
  secondaryHex: string,
  rows: number,
  cols: number,
  maxAniso: number
) {
  const rand = createSeededRandom(seed);
  const w = 256;
  const h = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const actx = albedoCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = w;
  emissiveCanvas.height = h;
  const ectx = emissiveCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;

  // Base structural mullions (dark slate concrete/steel)
  actx.fillStyle = '#182133';
  actx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Roughness: mullions are matte (~0.75 -> rgb 191), glass is glossy (~0.12 -> rgb 30)
  rctx.fillStyle = 'rgb(195,195,195)';
  rctx.fillRect(0, 0, w, h);

  const cellW = w / cols;
  const cellH = h / rows;
  const padX = Math.max(2, cellW * 0.16);
  const padY = Math.max(2, cellH * 0.22);

  for (let r = 0; r < rows; r++) {
    const floorLitChance = 0.25 + rand() * 0.55;
    const isBandFloor = r % 8 === 0;

    for (let c = 0; c < cols; c++) {
      const x = c * cellW + padX;
      const y = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      // Glass tint in albedo
      const glassTone = 24 + Math.floor(rand() * 20);
      actx.fillStyle = `rgb(${glassTone}, ${glassTone + 14}, ${glassTone + 30})`;
      actx.fillRect(x, y, ww, wh);

      // Glossy glass roughness
      rctx.fillStyle = 'rgb(34,34,34)';
      rctx.fillRect(x, y, ww, wh);

      // Lit window mask
      if (isBandFloor || rand() < floorLitChance) {
        const useSecondary = rand() < 0.24;
        const warmTint = rand() < 0.18;
        let color = useSecondary ? secondaryHex : accentHex;
        if (warmTint) color = '#ffe5b4';
        const alpha = isBandFloor ? 0.85 : 0.35 + rand() * 0.65;
        ectx.globalAlpha = alpha;
        ectx.fillStyle = color;
        ectx.fillRect(x, y, ww, wh);
      }
    }

    // Horizontal structural spandrel line
    if (r % 4 === 0) {
      actx.fillStyle = '#0f1624';
      actx.fillRect(0, r * cellH, w, 2);
    }
  }
  ectx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { map, emissiveMap, roughnessMap };
}

function makeRoadTextures(maxAniso: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  // Dark asphalt base
  ctx.fillStyle = '#121622';
  ctx.fillRect(0, 0, size, size);

  // Subtle asphalt grain + wet reflection patches
  const rand = createSeededRandom(42);
  rctx.fillStyle = 'rgb(140,140,140)';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const shade = 14 + Math.floor(rand() * 18);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 12})`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Wet specular puddles
  for (let i = 0; i < 24; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 25 + rand() * 55;
    const grad = rctx.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, 'rgba(32,32,32,0.85)');
    grad.addColorStop(1, 'rgba(140,140,140,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  // Side edge cyan/amber lane borders
  ctx.fillStyle = '#2c3d59';
  ctx.fillRect(14, 0, 4, size);
  ctx.fillRect(size - 18, 0, 4, size);

  // Center double yellow/cyan cyber divider
  ctx.fillStyle = '#eab308';
  ctx.fillRect(size / 2 - 5, 0, 3, size);
  ctx.fillRect(size / 2 + 2, 0, 3, size);

  // Dashed lane lines
  ctx.fillStyle = '#94a3b8';
  for (let y = 16; y < size; y += 64) {
    ctx.fillRect(size * 0.26, y, 3, 30);
    ctx.fillRect(size * 0.74 - 3, y, 3, 30);
  }

  const roadMap = new THREE.CanvasTexture(colorCanvas);
  roadMap.colorSpace = THREE.SRGBColorSpace;
  roadMap.wrapS = THREE.RepeatWrapping;
  roadMap.wrapT = THREE.RepeatWrapping;
  roadMap.anisotropy = maxAniso;

  const roadRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  roadRoughnessMap.colorSpace = THREE.NoColorSpace;
  roadRoughnessMap.wrapS = THREE.RepeatWrapping;
  roadRoughnessMap.wrapT = THREE.RepeatWrapping;
  roadRoughnessMap.anisotropy = maxAniso;

  return { roadMap, roadRoughnessMap };
}

function makeBillboardTexture(
  title: string,
  subtitle: string,
  primaryColor: string,
  secondaryColor: string,
  maxAniso: number
) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#060c1f');
  bg.addColorStop(1, '#101b3a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Geometric cyber grid lines
  ctx.strokeStyle = `${primaryColor}33`;
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Border frame
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Accent bar
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(32, 46, 12, h - 92);

  // Main Uzbek / Cyber heading
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px "Chakra Petch", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 64, h * 0.42);

  ctx.fillStyle = primaryColor;
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 64, h * 0.68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeHelipadTexture(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#182030';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 98, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(86, 68, 18, 120);
  ctx.fillRect(152, 68, 18, 120);
  ctx.fillRect(86, 119, 84, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeParticleTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(125,211,252,0.75)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const facadeMaps = [
    makeFacadeSet(101, '#22d3ee', '#38bdf8', 22, 10, maxAniso),
    makeFacadeSet(202, '#38bdf8', '#f59e0b', 18, 8, maxAniso),
    makeFacadeSet(303, '#f43f5e', '#22d3ee', 20, 9, maxAniso),
    makeFacadeSet(404, '#a855f7', '#38bdf8', 24, 12, maxAniso),
  ];

  const { roadMap, roadRoughnessMap } = makeRoadTextures(maxAniso);

  const billboardMaps = [
    makeBillboardTexture('CYBER CITY', 'KELAJAK METROPOLIS 2099', '#22d3ee', '#f43f5e', maxAniso),
    makeBillboardTexture('NEXUS ENERGIYA', 'KVANT TARMOQ MARKAZI', '#f59e0b', '#38bdf8', maxAniso),
    makeBillboardTexture('NEON KO‘CHA', '24/7 AVTONOM SAVDO', '#f43f5e', '#22d3ee', maxAniso),
    makeBillboardTexture('OSMON YO‘LI', 'HAVO TRANSPORTI SEKTORI', '#38bdf8', '#a855f7', maxAniso),
  ];

  const helipadMap = makeHelipadTexture(maxAniso);
  const particleMap = makeParticleTexture();

  return {
    facadeMaps,
    roadMap,
    roadRoughnessMap,
    billboardMaps,
    helipadMap,
    particleMap,
    dispose: () => {
      facadeMaps.forEach((f) => {
        f.map.dispose();
        f.emissiveMap.dispose();
        f.roughnessMap.dispose();
      });
      roadMap.dispose();
      roadRoughnessMap.dispose();
      billboardMaps.forEach((b) => b.dispose());
      helipadMap.dispose();
      particleMap.dispose();
    },
  };
}
