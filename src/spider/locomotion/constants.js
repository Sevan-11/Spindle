import { Vector3 } from 'three';

export const CRAWL_SPEED = 4.6;
export const SILK_CRAWL_SPEED = 5.1;
export const AIR_ACCEL = 8.5;
export const SPIDER_FOOT_RADIUS = 0.13;
export const MAX_SWING_AIR_SPEED = 24;
export const MAX_PHYSICS_DT = 0.05;
export const IMPACT_ROLL_DURATION = 0.3;
export const SWING_RELEASE_COOLDOWN = 0.07;
export const SWING_RELEASE_LIFT = 3.6;
export const SWING_GROUND_CLEARANCE = 1.3;
export const SWING_INPUT_BUFFER = 0.25;

export const WORLD_UP = Object.freeze(new Vector3(0, 1, 0));
export const DEFAULT_FORWARD = Object.freeze(new Vector3(0, 0, -1));
