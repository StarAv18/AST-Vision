FROM python:3.12.14-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1
WORKDIR /service
COPY backend/requirements.lock /service/requirements.lock
RUN pip install --no-cache-dir -r requirements.lock && useradd --create-home --uid 10001 vision
COPY --chown=vision:vision backend/app backend/app
COPY --chown=vision:vision data/manifest.csv data/manifest.csv
COPY --chown=vision:vision data/samples data/samples
COPY --chown=vision:vision reports/metrics.json reports/metrics.json
USER vision
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-10000} --no-access-log"]
