export type View = 'side' | 'front';

/** One landmark in IMAGE PIXELS (x right, y down). z is MediaPipe's relative depth (smaller = closer). */
export interface Landmark {
  x: number;
  y: number;
  z: number;
  /** MediaPipe visibility 0..1 */
  v: number;
  /** Set by clean-up: 'interp' = filled across a short gap, 'low' = low confidence, not filled */
  flag?: 'interp' | 'low';
}

export interface PoseFrame {
  /** Index within the track (0-based, in time order) */
  index: number;
  /** Media timestamp in ms (from the video file for full analysis; from recording start for live tracks) */
  tMs: number;
  /** 33 landmarks of the main person, or null when no person was detected */
  landmarks: Landmark[] | null;
  /** Number of people detected in the frame */
  poseCount: number;
}

export interface PoseTrack {
  view: View;
  /** Pixel dimensions the landmarks refer to */
  width: number;
  height: number;
  /** 'live' = lite model during recording; 'full' = frame-by-frame analysis of the kept video */
  source: 'live' | 'full';
  model: string;
  frames: PoseFrame[];
}

export interface Point {
  x: number;
  y: number;
}
