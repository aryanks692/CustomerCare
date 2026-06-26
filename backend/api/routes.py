from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session
from database.db import get_db
import models
import schemas
from services.rag_service import generate_answer, process_and_store_document
from services.escalation_service import check_escalation, handle_escalation
import os
import tempfile
import pandas as pd
from langchain_core.documents import Document
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceEmbeddings

router = APIRouter()

@router.post("/chat", response_model=schemas.ChatResponse)
def chat_endpoint(request: schemas.ChatRequest, db: Session = Depends(get_db)):
    # 1. Get or create conversation
    conversation = db.query(models.Conversation).filter(models.Conversation.session_id == request.session_id).first()
    if not conversation:
        conversation = models.Conversation(session_id=request.session_id)
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
    
    # Check if already escalated
    if conversation.escalated:
        return schemas.ChatResponse(
            reply="This conversation has been escalated to a human agent. Please wait for someone to assist you.",
            escalated=True,
            summary=conversation.summary
        )

    # 2. Save user message
    user_msg = models.Message(conversation_id=conversation.id, sender="user", content=request.message)
    db.add(user_msg)
    db.commit()

    # 3. Build chat history from previous messages (excluding the current one just added)
    all_messages = sorted(conversation.messages, key=lambda x: x.timestamp)
    # Exclude the last message (the one we just added) since it's the current query
    history = [{"sender": msg.sender, "content": msg.content} for msg in all_messages[:-1]]

    # 4. Generate Answer using RAG with full history and modes
    bot_reply = generate_answer(request.message, chat_history=history, modes=request.modes)

    # 5. Save bot message
    bot_msg = models.Message(conversation_id=conversation.id, sender="bot", content=bot_reply)
    db.add(bot_msg)
    db.commit()

    # 6. Check for escalation (only on very specific trigger phrase)
    is_escalated = check_escalation(bot_reply)
    summary = None
    if is_escalated:
        summary = handle_escalation(db, conversation)

    return schemas.ChatResponse(
        reply=bot_reply,
        escalated=is_escalated,
        summary=summary
    )

@router.post("/upload_doc")
async def upload_document(file: UploadFile = File(...)):
    """Upload a document (PDF, TXT, DOCX, MD) to expand the AI's knowledge base."""
    try:
        suffix = os.path.splitext(file.filename)[1]
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            contents = await file.read()
            tmp.write(contents)
            tmp_path = tmp.name
        
        # Process and store document
        num_chunks = process_and_store_document(tmp_path)
        
        # Cleanup
        os.remove(tmp_path)
        
        return {"message": f"Successfully processed '{file.filename}' into {num_chunks} chunks. The AI can now answer questions about this document."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/upload_csv")
async def upload_csv(file: UploadFile = File(...)):
    """Upload a CSV file of FAQs/Q&A pairs using Pandas to expand the AI's knowledge base.
    
    Expected CSV columns (flexible — any two of these combos work):
      - 'question' + 'answer'
      - 'query'   + 'response'
      - 'q'       + 'a'
    Any other text columns will be concatenated as plain context documents.
    """
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are supported by this endpoint.")
    
    try:
        contents = await file.read()
        
        # Write to a temp file so pandas can read it
        with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
            tmp.write(contents)
            tmp_path = tmp.name
        
        # --- Pandas processing ---
        df = pd.read_csv(tmp_path)
        os.remove(tmp_path)
        
        # Normalise column names to lowercase
        df.columns = [c.strip().lower() for c in df.columns]
        df.dropna(how="all", inplace=True)  # Drop fully empty rows
        
        # Detect Q&A column pairs
        q_col, a_col = None, None
        for q_candidate, a_candidate in [("question", "answer"), ("query", "response"), ("q", "a")]:
            if q_candidate in df.columns and a_candidate in df.columns:
                q_col, a_col = q_candidate, a_candidate
                break
        
        docs = []
        if q_col and a_col:
            # Structured Q&A: combine into labelled text chunks
            for _, row in df[[q_col, a_col]].dropna().iterrows():
                text = f"Question: {row[q_col]}\nAnswer: {row[a_col]}"
                docs.append(Document(page_content=text, metadata={"source": file.filename, "type": "faq"}))
        else:
            # Unstructured: concatenate all text columns row by row
            text_cols = df.select_dtypes(include=["object"]).columns.tolist()
            if not text_cols:
                raise HTTPException(status_code=422, detail="CSV has no text columns to process.")
            for _, row in df[text_cols].dropna(how="all").iterrows():
                text = " | ".join(str(v) for v in row.dropna().values)
                docs.append(Document(page_content=text, metadata={"source": file.filename, "type": "csv"}))
        
        if not docs:
            raise HTTPException(status_code=422, detail="No valid rows found in the CSV after processing.")
        
        # --- Store in ChromaDB ---
        _embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
        vectorstore = Chroma(
            persist_directory="./chroma_db",
            embedding_function=_embeddings
        )
        vectorstore.add_documents(docs)
        vectorstore.persist()
        
        return {
            "message": f"Successfully processed '{file.filename}' using Pandas — "
                       f"{len(docs)} FAQ entries ingested into the knowledge base.",
            "rows_processed": len(docs),
            "columns_detected": list(df.columns),
            "mode": "Q&A pairs" if q_col else "raw text columns"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"CSV processing error: {str(e)}")


@router.get("/conversations/{session_id}", response_model=schemas.ConversationResponse)
def get_conversation(session_id: str, db: Session = Depends(get_db)):
    conversation = db.query(models.Conversation).filter(models.Conversation.session_id == session_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation
