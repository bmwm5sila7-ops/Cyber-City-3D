export type DistrictId = 'panorama' | 'center' | 'neon' | 'industrial' | 'skyway';

export type TimeMode = 'night' | 'day';

export type QualityPreference = 'auto' | 'high' | 'medium' | 'low';

export type ResolvedQuality = 'high' | 'medium' | 'low';

export interface DistrictPreset {
  id: DistrictId;
  name: string;
  subtitle: string;
  cameraPos: [number, number, number];
  target: [number, number, number];
  stats: string;
}

export interface LandmarkInfo {
  id: string;
  name: string;
  district: DistrictId;
  heightMeters: number;
  category: string;
  description: string;
  focusPos: [number, number, number];
  focusTarget: [number, number, number];
}

export interface EngineTelemetry {
  fps: number;
  resolvedQuality: ResolvedQuality;
  isSoftwareGl: boolean;
  isMobileDevice: boolean;
  activeVehicles: number;
}

export const DISTRICTS: DistrictPreset[] = [
  {
    id: 'panorama',
    name: 'Panorama',
    subtitle: 'To‘liq shahar manzarasi',
    cameraPos: [108, 66, 118],
    target: [0, 12, 0],
    stats: '360° umumiy ko‘rinish · 4 asosiy sektor',
  },
  {
    id: 'center',
    name: 'Markaziy Tuman',
    subtitle: 'Nexus bosh minorasi va moliya markazi',
    cameraPos: [34, 32, 46],
    target: [0, 22, 0],
    stats: 'Balandligi 420 m · Markaziy energiya yadrosi',
  },
  {
    id: 'neon',
    name: 'Neon Ko‘cha',
    subtitle: 'Savdo xiyoboni va gologramma ekranlar',
    cameraPos: [-36, 16, 48],
    target: [-32, 10, -8],
    stats: 'Neon arkalar · Kecha-kunduz tirbandlik',
  },
  {
    id: 'industrial',
    name: 'Sanoat Sektor',
    subtitle: 'Termoyadro stansiyasi va kiber-port',
    cameraPos: [76, 28, -22],
    target: [46, 10, -34],
    stats: 'Sovutish minoralari · Geksagonal reaktorlar',
  },
  {
    id: 'skyway',
    name: 'Osmon Yo‘li',
    subtitle: 'Ko‘p qavatli estakada va havo transporti',
    cameraPos: [-52, 34, -56],
    target: [-14, 16, -24],
    stats: 'Havo yo‘laklari · Avtonom transport',
  },
];
