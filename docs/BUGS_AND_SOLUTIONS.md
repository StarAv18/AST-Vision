# Bugs, bottlenecks and fixes

## Multipart POST failed with HTTP 500

**Reproduction.** The first API integration test opened a gallery JPEG and posted multipart bytes. The initial suite reported eight failing integration tests. The error was `TypeError: 'FormData' object does not support the asynchronous context manager protocol`.

**Cause.** The application called Starlette's multipart parser directly to enforce streaming limits. `parse()` returns `FormData`. The context manager behavior belongs to the higher-level request helper.

**Fix.** Read the bounded form and close it explicitly in a `finally` block, including early error responses. Only hand validated parameters and bounded bytes to the worker. Regression coverage includes real samples, format and size errors, calibration, no disks and PDF.

## The landing bundle pulled in chart code

**Reproduction.** Vite built the first frontend into a single 645.31 kB JavaScript bundle and warned that the chunk exceeded 500 kB.

**Cause.** The benchmark imported Recharts at module load, even when no chart could render on a visit.

**Fix.** Move plots to a lazy-loaded component and request it only for an available run. A subsequent production build emitted a 223.09 kB initial JavaScript chunk and a separate 422.06 kB chart chunk before dependency refresh. The current verified sizes are in the build transcript.

## Plate rim reflections produced extra disk candidates

**Reproduction.** The initial amber-grid screenshot showed 20 disk candidates. Four marks fell on the plate rim while the visible grid had 16 white disks.

**Cause.** The plate region was only used when an ellipse fit. This rounded rectangular plate fell back to a full-image mask, leaving bright rim reflections in the candidate pool.

**Fix.** Add a compact, convex rounded-rectangle branch and inset its region by morphology. Require the candidate's outer validation ring to lie mostly inside the usable region. The regression uses a reviewed disk center tolerance, and the actual development overlay illustrates the remaining errors and abstentions.

## Archive and host integration blockers

Dryad metadata and its inline README were accessible. The archive download returned 403 on the public route and 401 through the unauthenticated file API. The bundled, licensed alternative preserves the real-image workflow. Vercel's Git import returned HTTP 400 with “You need to add a Login Connection to your GitHub account first.” The production release uses explicitly uploaded, versioned frontend source files in the same Vercel project.

## Development container could not initially verify PyPI TLS

The executor's trusted session CA was available on the shell and absent from the base image during the first local Docker build. Pip reported CERTIFICATE_VERIFY_FAILED. A temporary copy of the Dockerfile installs with that existing bundle mounted as a BuildKit secret. Certificate verification stays enabled and the mounted bundle is separate from the original repository and image layers. The hosted Render build used its normal trust environment.

## Full workspace and upload-input builds had different asset names

The first byte comparison built from the full local frontend directory, while the Vercel source deployment only included its build inputs. Tailwind's scanned source scope can change generated CSS, which also changes emitted asset names. Rebuilding with the exact uploaded source subset and production API configuration produced byte-identical HTML, CSS, both JavaScript chunks and the preview image. The evidence contains the checked digests.

## Non-root container could not read source after a restrictive checkout

A local image built successfully after the CA fix, but its server exited with PermissionError on /service/backend/app/__init__.py. The workspace checks out regular files with mode 0600. Docker preserved the permissions on copy while giving files root ownership. The Render checkout allowed reads, which hid the issue in the hosted build. The Dockerfile now explicitly assigns runtime sources, sample assets and metrics to the non-root vision account. The image continues to run without root privileges.
