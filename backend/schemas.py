from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class MessageBase(BaseModel):
    sender: str
    content: str

class MessageCreate(MessageBase):
    pass

class MessageResponse(MessageBase):
    id: int
    timestamp: datetime
    
    class Config:
        from_attributes = True

class ConversationBase(BaseModel):
    session_id: str

class ConversationResponse(ConversationBase):
    id: int
    created_at: datetime
    escalated: bool
    summary: Optional[str] = None
    messages: List[MessageResponse] = []

    class Config:
        from_attributes = True

class ChatRequest(BaseModel):
    session_id: str
    message: str
    modes: Optional[List[str]] = []

class ChatResponse(BaseModel):
    reply: str
    escalated: bool
    summary: Optional[str] = None
