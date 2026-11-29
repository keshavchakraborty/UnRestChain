# Launch UnrestChain Backend (FastAPI) and Frontend (React/Vite) on localhost
Write-Host "Starting UnrestChain FastAPI backend on http://127.0.0.1:8000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "python -m uvicorn app.backend.main:app --reload --port 8000"

if (Get-Command npm -ErrorAction SilentlyContinue) {
    Set-Location app/frontend
    if (-not (Test-Path node_modules)) {
        Write-Host "Installing React frontend dependencies..."
        npm install
    }
    Write-Host "Starting React frontend on http://localhost:5173 ..."
    npm run dev
} else {
    Write-Warning "Node.js / npm is not installed. Install Node.js LTS (https://nodejs.org/) or run: winget install OpenJS.NodeJS.LTS"
    Write-Host "FastAPI backend is running at http://127.0.0.1:8000/docs"
}
