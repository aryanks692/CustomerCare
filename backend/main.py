import os
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.db import engine, Base
from api.routes import router
# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Intelligent Customer Support API")

# Setup CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5175", "http://127.0.0.1:5175"], # Vite default ports
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")

@app.get("/")
def read_root():
    return {"message": "Welcome to Intelligent Customer Support Assistant API"}

if __name__ == "__main__":
    import uvicorn
    # Ensure Chroma DB directory exists
    if not os.path.exists("./chroma_db"):
        os.makedirs("./chroma_db")
        
    uvicorn.run(app, host="0.0.0.0", port=8000)
