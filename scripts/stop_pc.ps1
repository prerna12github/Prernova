Write-Host "Stopping Prernova container..."
docker stop prernova 2>$null
docker rm prernova 2>$null
Write-Host "Prernova container stopped and removed."
