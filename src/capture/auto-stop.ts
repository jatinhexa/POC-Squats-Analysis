// Stops the recording once the participant has squatted and stood still again (pure, incremental).
import type { Landmark } from '../types/pose';
import { dist } from '../geometry/angles';
import { ankleMid, hipMid } from '../movement/signals';

export type AutoStopState = 'waiting' | 'in-rep' | 'returned' | 'done';

export interface AutoStopOptions {
  armDrop: number;
  endDrop: number;
  holdMs: number;
  /** EMA factor for hip height (0..1, higher = less smoothing) */
  alpha?: number;
}

export class AutoStopDetector {
  state: AutoStopState = 'waiting';
  reps = 0;
  private hipY: number | null = null;
  private topY = Infinity;
  private leg = 0;
  private returnedAt = 0;

  constructor(private o: AutoStopOptions) {}

  /** Feed one live frame; returns the current state ('done' = stop now). */
  update(tMs: number, l: Landmark[] | null): AutoStopState {
    if (!l || this.state === 'done') return this.state;
    const a = this.o.alpha ?? 0.5;
    const y = hipMid(l).y;
    this.hipY = this.hipY === null ? y : this.hipY + (y - this.hipY) * a;
    this.leg = Math.max(this.leg, dist(hipMid(l), ankleMid(l)));
    if (this.state === 'waiting') this.topY = Math.min(this.topY, this.hipY);
    if (!(this.leg > 0)) return this.state;
    const drop = (this.hipY - this.topY) / this.leg;

    switch (this.state) {
      case 'waiting':
        if (drop >= this.o.armDrop) this.state = 'in-rep';
        break;
      case 'in-rep':
        if (drop <= this.o.endDrop) {
          this.state = 'returned';
          this.reps++;
          this.returnedAt = tMs;
        }
        break;
      case 'returned':
        if (drop >= this.o.armDrop) this.state = 'in-rep'; // another rep: quality check will flag it
        else if (drop > this.o.endDrop) this.returnedAt = tMs; // not settled yet
        else if (tMs - this.returnedAt >= this.o.holdMs) this.state = 'done';
        break;
    }
    return this.state;
  }
}
