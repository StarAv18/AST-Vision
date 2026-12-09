# Boundary reliability update

The `classical-1.1.0` engine applies two checks to the existing radial edge estimator. A candidate ray now needs a same-direction intensity change across farther samples on either side of the edge. This reduces responses to narrow bright reflections whose intensity soon returns to the background. For automatic acceptance, edge support must also cover at least 30% of every sliding quarter-circle window, in addition to the existing overall support requirement. An incomplete boundary can still yield a provisional estimate for manual review.

## Synthetic regression checks

The baseline column was measured on the live `classical-1.0.0` API before release. The new column was measured on the same dummy images. Diameters here are image pixels.

| Dummy image | Old engine | New engine |
| --- | --- | --- |
| Clear 124 px step | 124 px | 124 px |
| 124 px step missing a quarter arc | 124 px, no local boundary flag | 124 px, uncertain boundary |
| Thin reflection with no sustained edge | 80 px candidate | Abstained, no diameter |
| 152 px step with a competing thin reflection | 80 px candidate | 152 px |

The prior measurements in these dummy examples had global image-quality review flags. The change removes or flags misleading local geometry in the tested cases. Angular gap tests also rotate the missing arc to several positions.

## Observed coverage trade-off

The four gallery images retained their disk counts. The red grid went from six provisional zone estimates to one. The reflective image went from eight provisional estimates to abstaining on all 16 disk candidates. Amber grid kept five accepted and one provisional estimate, and the round plate kept two provisional estimates. These are development-gallery observations without matched reference geometry. The synthetic checks demonstrate behavior on specific failure modes. Real-world accuracy remains unmeasured.

```sh
python -m pytest -q
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:e2e
AST_E2E_URL=https://ast-vision.vercel.app npm --prefix frontend run test:e2e
```

## Verification and release

- 27 pytest tests and five Vitest tests passed. The Vite production build completed.
- Five Playwright flows passed locally and again on the public Vercel site against Render. The public run included the developer credit, both dummy reflection uploads, the blank upload, the gallery workflow, verified scale, invalid-file recovery, and CSV, JSON and PDF downloads. [Public browser transcript](evidence/reliability-playwright-production.txt)
- The deployed application commit is `997fe0c29c4fcd1e2082139b8138491535d10d77`. [API health response](evidence/reliability-production-health.json) and [GitHub Actions run](https://github.com/StarAv18/AST-Vision/actions/runs/48245238066).
