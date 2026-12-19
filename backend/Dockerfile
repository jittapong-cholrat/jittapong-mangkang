FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
RUN pip install --no-cache-dir "fastapi[standard]>=0.115.0" "pymysql>=1.1.1" "sqlalchemy>=2.0.0"
COPY main.py api.py database.py ./

EXPOSE 8000
CMD ["fastapi", "run", "main.py", "--host", "0.0.0.0", "--port", "8000"]
