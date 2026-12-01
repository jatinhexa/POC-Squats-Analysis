// Raw track -> clean track: fill short gaps, flag long ones, zero-phase smoothing (pure).
import type { PoseTrack } from '../types/pose';
import { MOVEMENT_CONFIG } from '../config/movement';
import { fillGaps } from './gaps';
import { smoothTrack } from './smoothing';

export function cleanTrack(raw: PoseTrack, cfg = MOVEMENT_CONFIG): { clean: PoseTrack; longGapCount: number; interpolatedCount: number } {
  const g = fillGaps(raw, cfg.minVisibility, cfg.maxGapFrames);
  const clean = cfg.smoothingWindow ? smoothTrack(g.track, cfg.smoothingWindow) : g.track;
  return { clean, longGapCount: g.longGapCount, interpolatedCount: g.interpolatedCount };
}
