# Interview preparation

## Three-minute demo

1. Open the live workspace. Choose **Amber grid** and run analysis.
2. Point out the separate disk geometry, status colors and missing-scale flag. Open radial evidence for a disk.
3. Save a corrected radius with a note. Reject another boundary. Download PDF and JSON and show that the original estimate is preserved.
4. Open Benchmark and explain its zero-reference status. Open the real development comparison and discuss the rim fix.

## Questions to practice

**Why start classical?** There were no audited labels suitable for training and evaluation. A CPU baseline isolated each geometric decision and allowed an end-to-end release within the scope.

**Why two circle stages?** Disk localization seeks small bright objects. Zone estimation tests a separate larger radius via angular agreement in outward brightness changes.

**What's the clearest failure?** Four reflective rim spots initially became disk candidates on the amber plate. A large rounded-rectangle mask and its inset removed those marks on the observed example. Other images retain possible candidates that need review.

**How can accepted be wrong?** Acceptance means a set of hand-tuned checks passed. A strong image artifact can satisfy those checks. There is no calibrated correctness probability or validated accuracy estimate.

**What does the timeout mean?** The user stopped waiting. Native work can continue within the reserved worker so repeated requests cannot accumulate an unbounded job queue.

**Why report abstentions in the denominator?** Excluding misses from the denominator can make a system look more useful than it is. A small MAE matters only with the coverage and reference provenance understood.

**Why is a mask IoU unavailable?** There are no eligible annotated reference masks. A valid output requires reference geometry on the same versioned image and coordinate system.

**What was the largest frontend bottleneck observed?** The first bundled page imported chart code even on the workspace. Initial JavaScript dropped from 645.31 kB to about 224 kB when charts became conditional.

**How would you strengthen the baseline?** Audit diverse independent plate groups and geometry. Freeze the match policy. Report misses, abstentions, review-conditioned coverage and diameter error with per-plate results.
