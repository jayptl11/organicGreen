export type FarmAnimal = "heo" | "ga" | "ngan-vit";

export type FarmHabitatSpec = {
  label: string;
  image: string;
  depthMap: string;
  /** CSS object-position & shader cover focal point [x, y] on desktop (>= 781px). */
  focalDesktop: readonly [number, number];
  /** CSS object-position & shader cover focal point [x, y] on mobile (<= 780px), in unflipped image space. */
  focalMobile: readonly [number, number];
  /** Mirror horizontally on narrow mobile screens so subjects stay opposite the left-aligned title. */
  flipOnMobile: boolean;
  /** Depth value (0..1) that acts as the 3D parallax pivot plane (hero animals' mid-plane). */
  pivotDepth: number;
  /** Parallax displacement strength [horizontal, vertical] in UV units. */
  parallax: readonly [number, number];
  /** Warm directional sunlight origin [x, y] in UV space (top-left = 0,0). */
  sunOrigin: readonly [number, number];
  /** Shader habitat mode: 0 = pasture (pigs), 1 = courtyard (chickens), 2 = pond (ducks). */
  mode: 0 | 1 | 2;
};

export const farmHabitats: Record<FarmAnimal, FarmHabitatSpec> = {
  heo: {
    label: "Lợn",
    image: "/assets/pasture/heo.webp",
    depthMap: "/assets/pasture/heo-depth.webp",
    focalDesktop: [0.84, 0.63],
    focalMobile: [0.78, 0.58],
    flipOnMobile: false,
    pivotDepth: 0.58,
    parallax: [0.024, 0.014],
    sunOrigin: [0.22, 0.08],
    mode: 0,
  },
  ga: {
    label: "Gà",
    image: "/assets/pasture/ga.webp",
    depthMap: "/assets/pasture/ga-depth.webp",
    focalDesktop: [0.22, 0.66],
    focalMobile: [0.22, 0.58],
    flipOnMobile: true,
    pivotDepth: 0.58,
    parallax: [0.024, 0.014],
    sunOrigin: [0.16, 0.1],
    mode: 1,
  },
  "ngan-vit": {
    label: "Vịt",
    image: "/assets/pasture/ngan-vit.webp",
    depthMap: "/assets/pasture/ngan-vit-depth.webp",
    focalDesktop: [0.84, 0.53],
    focalMobile: [0.78, 0.54],
    flipOnMobile: false,
    pivotDepth: 0.54,
    parallax: [0.023, 0.013],
    sunOrigin: [0.68, 0.08],
    mode: 2,
  },
};
