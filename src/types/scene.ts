export type Ambiance = 'day' | 'sunset' | 'night' | 'snow';

export type Locale = 'fr' | 'en';

export type PhotoMode = 'jour' | 'crepuscule' | 'nuit' | 'hiver';

export type Vec3 = [number, number, number];

export interface PhotoItem {
  url: string;
  caption: string;
  mode?: PhotoMode;
}

export interface HotspotConfig {
  id: string;
  title: string;
  shortTitle: string;
  category: 'exterieur' | 'interieur' | 'nuit';
  position: Vec3;
  cameraPos: Vec3;
  cameraTarget: Vec3;
  description: string;
  instructions?: string[];
  images: PhotoItem[];
}

export interface CameraDefaultConfig {
  position: Vec3;
  target: Vec3;
  fov: number;
}

export interface BoatMetaConfig {
  name: string;
  subtitle: string;
  airbnbUrl: string;
  location: string;
}

export interface SceneConfig {
  boat: BoatMetaConfig;
  camera: CameraDefaultConfig;
  hotspots: HotspotConfig[];
}
