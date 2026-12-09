# Decisions

| Decision | Reason | Consequence |
| --- | --- | --- |
| CPU OpenCV and SciPy | Meets the prototype timeline and makes each stage inspectable | Thresholds and the circle assumption need review on new image styles |
| Four licensed alternate photographs | Dryad archives returned authorization or access errors | Gallery provides real image integration, with no claim about Dryad archive performance |
| Full-image pixels in the contract | SVG can share the raster coordinate system | Server handles EXIF before computing coordinates |
| Explicit nulls for abstention and scale | Readers can distinguish absence from zero | Downstream exports preserve nullable fields |
| One capped worker | Protects free-tier memory and prevents queue growth | Concurrent work returns 429 for retry |
| Current manual revision plus immutable baseline | Keeps reports understandable and stateless | No longitudinal session history |
| Recharts lazy loading | The unavailable benchmark should avoid downloading chart code | Charts load on demand for a future genuine numeric run |
| Vercel direct source deployment | The connected Vercel account rejected Git linking until a GitHub login connection is added | Frontend production updates require shipping another source deployment |
