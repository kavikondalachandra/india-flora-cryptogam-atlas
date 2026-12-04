FROM python:3.12-slim

WORKDIR /app
COPY atlas/ ./atlas/
COPY web_deploy_launcher.py ./web_deploy_launcher.py

ENV PORT=8080
EXPOSE 8080

CMD ["python", "web_deploy_launcher.py", "--no-open"]
