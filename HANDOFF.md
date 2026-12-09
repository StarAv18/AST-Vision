# AST Vision handoff

- Open the [public workspace](https://ast-vision.vercel.app/workspace).
- Clone the [GitHub repository](https://github.com/StarAv18/AST-Vision).
- Confirm the [public API health and engine version](https://ast-vision-api.onrender.com/health).
- Read the [acceptance evidence](reports/VERIFICATION.md), [learning notebook](learning/LEARNING_NOTEBOOK.md), [code walkthrough](learning/CODE_WALKTHROUGH.md), and [interview preparation](learning/INTERVIEW_PREPARATION.md).

## Demo

1. Choose **Amber grid**, leave **Pixel only** selected, and run analysis.
2. Inspect the loaded photograph and select a disk row. Toggle Original and Overlay, then open radial evidence. Explain that a disk can be visible while the engine abstains from estimating a zone.
3. Enter a revised center or radius, add a brief review note, and save. Compare the original estimate with the displayed revision. Reject a provisional measurement separately.
4. Download CSV, JSON and PDF. Show the original and revised values in JSON and the image overlay and denominator in the PDF.
5. Open Benchmark. Explain that four real development photographs were analyzed but no independently matched held-out reference diameters were obtained. Show the [actual preprocessing and overlay panels](reports/figures) and the [rim bug fix](docs/BUGS_AND_SOLUTIONS.md).

## Remaining limits

- The Dryad archives were inaccessible even though metadata and the publisher README were available. The included photographs are licensed alternatives.
- Public gallery photos support pixel-only results. Verified millimetres require a caller-supplied physical scale. One scalar does not correct tilt or spatial distortion.
- Disk reflections and unusual geometry can cause false candidates or misses. Zones can be absent, clipped, overlapping or incorrectly circularized. Manual editing works on existing detected disks.
- No held-out accuracy claims, clinical classifications, batch workflows, persistent history or learned models are included.
- The free Render service has one worker. Additional concurrent analysis or PDF work can receive a retryable 429. Free-tier idle wake timing was not measured.
- The deployed frontend uses a direct Vercel build. Git-linked automatic frontend deploys depend on the GitHub Login Connection.
