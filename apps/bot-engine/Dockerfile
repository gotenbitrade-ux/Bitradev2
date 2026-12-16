FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app
COPY apps/bot-engine/bot-engine-source.zip /tmp/bot-engine-source.zip
RUN python -c "import zipfile; zipfile.ZipFile('/tmp/bot-engine-source.zip').extractall('/app')" \
    && pip install --no-cache-dir -r /app/requirements.txt

EXPOSE 8080
CMD ["python", "-u", "/app/main.py"]
