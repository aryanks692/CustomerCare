from sqlalchemy.orm import Session
from models import Conversation, Message
from services.rag_service import summarize_conversation

def check_escalation(reply: str) -> bool:
    """Checks if the bot's reply indicates a need for human escalation.
    Uses a very specific phrase so the bot only escalates when truly necessary.
    """
    # Only escalate on the exact phrase we instructed the LLM to use
    escalation_trigger = "i need to transfer this to a human agent"
    return escalation_trigger in reply.lower()

def handle_escalation(db: Session, conversation: Conversation):
    """Summarizes the conversation and flags it as escalated."""
    messages = sorted(conversation.messages, key=lambda x: x.timestamp)
    history_text = "\n".join([f"{msg.sender}: {msg.content}" for msg in messages])
    
    summary = summarize_conversation(history_text)
    
    conversation.escalated = True
    conversation.summary = summary
    db.commit()
    db.refresh(conversation)
    
    return summary
