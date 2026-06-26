import os
from langchain_community.document_loaders import PyPDFLoader, UnstructuredFileLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_classic.chains import create_retrieval_chain
from langchain_classic.chains.combine_documents import create_stuff_documents_chain
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import HumanMessage, AIMessage

# Setup vector DB directory
CHROMA_DB_DIR = "./chroma_db"

# Embedding model
embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")

# LLM setup (Using Gemini)
# The API key should be set in environment variables as GOOGLE_API_KEY
# Lazy-initialized so dotenv has time to load before the model is constructed.
_llm = None

def get_llm():
    global _llm
    if _llm is None:
        _llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash", temperature=0.3)
    return _llm

# RAG Prompt base
system_prompt_base = (
    "You are an intelligent customer support assistant. "
    "You have access to company documents, FAQs, manuals, policy files, and any other documents the user has uploaded. "
    "Use the retrieved context below to answer the user's question as best you can. "
    "If the user asks follow-up questions, use both the context AND the conversation history to provide a thorough answer. "
    "You are capable of reasoning about and analysing documents — such as rating a resume, summarising a policy, or explaining a manual. "
    "Only say you cannot answer if the topic is genuinely unrelated to any document in context AND unrelated to the conversation. "
    "When you truly cannot help, say EXACTLY: 'I need to transfer this to a human agent.' "
    "Otherwise, always attempt a helpful, detailed answer. Be polite and professional.\n\n"
    "Context from documents:\n{context}"
)

def process_and_store_document(file_path: str):
    """Processes a document and stores its embeddings in Chroma DB."""
    if file_path.endswith('.pdf'):
        loader = PyPDFLoader(file_path)
    else:
        loader = UnstructuredFileLoader(file_path)
    
    documents = loader.load()
    
    text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)
    docs = text_splitter.split_documents(documents)
    
    vectorstore = Chroma.from_documents(documents=docs, embedding=embeddings, persist_directory=CHROMA_DB_DIR)
    vectorstore.persist()
    return len(docs)

def get_vectorstore():
    return Chroma(persist_directory=CHROMA_DB_DIR, embedding_function=embeddings)

def build_chat_history(history: list) -> list:
    """Converts raw message dicts to LangChain message objects."""
    messages = []
    for msg in history:
        if msg["sender"] == "user":
            messages.append(HumanMessage(content=msg["content"]))
        elif msg["sender"] == "bot":
            messages.append(AIMessage(content=msg["content"]))
    return messages

def generate_answer(query: str, chat_history: list = None, modes: list = None):
    """Generates an answer using RAG with full conversation history and active modes."""
    vectorstore = get_vectorstore()
    retriever = vectorstore.as_retriever(search_kwargs={"k": 5})

    dynamic_prompt = system_prompt_base
    if modes:
        if "Thinking" in modes:
            dynamic_prompt += "\n\nProvide a step-by-step reasoning process before giving the final answer. Enclose your reasoning strictly in <thought>...</thought> tags."
        if "Deep research" in modes:
            dynamic_prompt += "\n\nProvide an exceptionally detailed, deep-dive analysis. Enclose your research progress strictly in <research>...</research> tags before answering."
        if "Web search" in modes:
            dynamic_prompt += "\n\nYou are performing a simulated web search. Enclose your search sources strictly in <search_results>...</search_results> tags."
        if "Create image" in modes:
            dynamic_prompt += "\n\nThe user wants to create an image. Instead of a normal answer, respond with a highly detailed descriptive prompt for an image generation model, enclosed strictly in [IMAGE_PROMPT]...[/IMAGE_PROMPT] tags."

    dynamic_chat_prompt = ChatPromptTemplate.from_messages([
        ("system", dynamic_prompt),
        MessagesPlaceholder("chat_history"),
        ("human", "{input}"),
    ])

    question_answer_chain = create_stuff_documents_chain(get_llm(), dynamic_chat_prompt)
    rag_chain = create_retrieval_chain(retriever, question_answer_chain)

    lc_history = build_chat_history(chat_history) if chat_history else []

    response = rag_chain.invoke({"input": query, "chat_history": lc_history})
    return response["answer"]

def summarize_conversation(history_text: str):
    """Summarizes a conversation for human handoff."""
    summary_prompt = f"Summarize the following customer support conversation for a human agent. Focus on the user's main issue and what has been discussed so far.\n\nConversation:\n{history_text}"
    response = get_llm().invoke(summary_prompt)
    return response.content
