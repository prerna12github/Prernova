Write-Host "Stopping existing container if running..."
docker stop prernova 2>$null
docker rm prernova 2>$null

Write-Host "Building Docker container for Prernova..."
docker build -t prernova .

Write-Host "Starting Prernova container on port 8000..."
docker run -d --name prernova --env-file .env -p 8000:8000 prernova

Write-Host "Prernova is running at http://localhost:8000 (Admin at http://localhost:8000/admin)"
