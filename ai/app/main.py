from fastapi import FastAPI

app = FastAPI(
    title='MeetPilot AI Service',
    description='Stateless AI processing and RAG answering service',
)


@app.get('/health')
async def health_check():
  return {'status': 'ok', 'service': 'meetpilot-ai'}
