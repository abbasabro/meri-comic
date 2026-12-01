FROM python:3.14-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt \
    && groupadd --gid 10001 meri \
    && useradd --uid 10001 --gid meri --no-create-home meri \
    && mkdir -p /app/runtime /app/evaluation/results \
    && chown -R meri:meri /app/runtime /app/evaluation
COPY app ./app
COPY docker-start.py ./docker-start.py
USER 10001:10001
EXPOSE 8000
# /health returns 200 even on DB failure: inspect its body as well.
HEALTHCHECK --interval=30s --timeout=15s --start-period=20s --retries=3 CMD python -c "import json,urllib.request; r=json.load(urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=10)); raise SystemExit(0 if r.get('status')=='healthy' else 1)"
CMD ["python", "docker-start.py"]
