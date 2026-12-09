# Deployment record

## Current reliability release

Both production targets use application commit [997fe0c](https://github.com/StarAv18/AST-Vision/tree/997fe0c29c4fcd1e2082139b8138491535d10d77). [GitHub Actions](https://github.com/StarAv18/AST-Vision/actions/runs/48245238066) passed.

| Target | Deployment | Ready |
| --- | --- | --- |
| [Vercel frontend](https://ast-vision.vercel.app) | `dpl_67dre9zMYuR8L2bygcMiKTM9uJFr` | 9 December 2026, 12:08:49 IST |
| [Render API health](https://ast-vision-api.onrender.com/health) | `dep-dccfem5bedkc73e1a9k0` | 9 December 2026, 12:08:53 IST |

The frontend uses the existing direct Vercel release workflow. The public API reports the commit above and engine `classical-1.1.0`. See the [dummy-data results and release checks](../reports/RELIABILITY_UPDATE.md).

## Original release

| Target | Verified value |
| --- | --- |
| Public website | [ast-vision.vercel.app](https://ast-vision.vercel.app) |
| API health | [ast-vision-api.onrender.com/health](https://ast-vision-api.onrender.com/health) |
| Released frontend source | [bd4ff5a36a35a4bd016606a6d81c48cf97b340b0](https://github.com/StarAv18/AST-Vision/tree/bd4ff5a36a35a4bd016606a6d81c48cf97b340b0) |
| Released API source | [022da9703da2a665bc5b8f3bbd5a112381f8b6c5](https://github.com/StarAv18/AST-Vision/tree/022da9703da2a665bc5b8f3bbd5a112381f8b6c5) |
| Render deployment | dep-dcceuk5bedkc73dveuag |
| Render live | 9 December 2026, 11:34:41 IST |
| Vercel deployment | dpl_M2VeGXPVXE5zPpmZ5g8KyBofeJas |
| Vercel production ready | 9 December 2026, 11:27:11 IST |

The service is on Render's free plan in Singapore. It uses the repository-root Docker context and backend/Dockerfile. Vercel's production build uses Node 24, npm ci, npm run build and dist. The frontend uses the canonical website URL above and the API allows that exact origin. The public routes were checked over HTTPS without an account. All four browser flows passed with the production URL. The release backend returned its full Git SHA from /health. See the [CI run](https://github.com/StarAv18/AST-Vision/actions/runs/48240685765) and [live browser transcript](../reports/evidence/playwright-public.txt).

The Render connector's initial creation tool did not configure an HTTP health path. The live service uses platform TCP health checks and the functional /health endpoint was independently probed over HTTPS. The committed Blueprint includes /health for new Blueprint-managed setups. The public Git URL integration did not trigger on pushes during this release, so the tested deploy was triggered explicitly after the release commit reached GitHub.

The Vercel Git connection endpoint rejected linkage because the account does not have a GitHub Login Connection. The production deployment was created from the already public frontend build inputs from the recorded release commit after explicit approval. The frontend is a standalone Vercel project. Later GitHub pushes do not automatically deploy this frontend. The deployment included source, package locks, Vite/TypeScript/Vercel config, index and the licensed application screenshot. It excluded test files and environment files.

The project provisioned a free Render web service and did not purchase paid resources. This run verified warm HTTPS requests and the new container's startup through provider readiness. Idle-to-wake latency on the free tier and account-level hosting charges were not measured.

## Reproduce locally

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.lock
npm ci --prefix frontend
npm --prefix frontend run build
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8009 --no-access-log
```

In another terminal run `npm --prefix frontend run preview`. This uses the checked-in Vite proxy. To verify a split-origin production frontend locally, export VITE_API_BASE_URL before running the frontend build and include the frontend's origin in AST_ALLOWED_ORIGINS on the API.

On a Docker host that already trusts its package registry:

```sh
docker build -t ast-vision-api -f backend/Dockerfile .
docker run --rm -p 8009:10000 ast-vision-api
curl -fsS http://127.0.0.1:8009/health
```

A managed development environment can require its existing CA bundle to be mounted for the pip install build step. The hosted Render build used the committed Dockerfile and normal provider trust. After correcting ownership on a restrictive checkout, the adjusted local image built successfully. The executor ran out of Docker storage while creating a fresh local container. The corrected image ran successfully on Render and was verified through HTTPS and GitHub Actions.

## Release again

1. Run the test and build commands in the README, commit and push. Confirm CI for the target revision.
2. For Render, verify the service, branch, latest revision and exact allowed frontend origin. For a public Git URL service, use **Manual Deploy → Deploy latest commit** when an update has not been triggered. Wait for live and verify /health returns the expected RENDER_GIT_COMMIT.
3. To ship a new Vercel build, set VITE_API_BASE_URL to the API origin in project settings and deploy the public frontend at the intended revision. With authenticated Vercel CLI linked to the existing project, use `cd frontend && vercel --prod`. To enable Git push deployment, complete the Vercel GitHub Login Connection and import with the frontend root.
4. Run the public browser suite and compare the observed API commit, source photo, routes, cross-origin upload, exported PDF and mobile layout.

```sh
curl -fsS https://ast-vision-api.onrender.com/health
AST_E2E_URL=https://ast-vision.vercel.app npm --prefix frontend run test:e2e
```

If browser fetches fail, inspect the canonical frontend origin and the GET and OPTIONS responses. The API's deployment environment needs an allowed origin equal to the browser's scheme and hostname. If the health version is stale, inspect whether the provider queued a new deploy and verify the deployed Git commit. If assets load as HTML, inspect the built index and requested asset names to distinguish a stale path from a valid SPA route.

[Render web services](https://render.com/docs/web-services) · [Render free web services](https://render.com/docs/free) · [Vercel deployments](https://vercel.com/docs/deployments)
