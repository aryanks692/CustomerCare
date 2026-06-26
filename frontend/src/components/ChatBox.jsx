import { useState, useRef, useEffect } from 'react';

const ChatBox = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sessionId] = useState(() => Math.random().toString(36).substring(7));
  const [isEscalated, setIsEscalated] = useState(false);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [activeModes, setActiveModes] = useState([]);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const csvInputRef = useRef(null);
  const menuRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading, uploadStatus]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleMode = (mode) => {
    setActiveModes(prev => 
      prev.includes(mode) ? prev.filter(m => m !== mode) : [...prev, mode]
    );
    setIsMenuOpen(false);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || isEscalated) return;

    const userMessage = { sender: 'user', content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message: userMessage.content, modes: activeModes }),
      });

      const data = await response.json();
      
      setMessages((prev) => [...prev, { sender: 'bot', content: data.reply }]);
      
      if (data.escalated) {
        setIsEscalated(true);
        if (data.summary) {
            setSummary(data.summary);
        }
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setMessages((prev) => [...prev, { sender: 'bot', content: 'Sorry, there was an error connecting to the server.' }]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsMenuOpen(false);
    setUploadStatus({ type: 'info', message: `Uploading ${file.name}...` });

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:8000/api/upload_doc', {
        method: 'POST',
        body: formData,
      });
      
      let data = {};
      try {
        data = await response.json();
      } catch (e) {
        // Handle non-JSON responses (e.g. 413 payload too large, 502 bad gateway)
      }

      if (response.ok) {
        setUploadStatus({ type: 'success', message: data.message || `${file.name} uploaded successfully!` });
        // Optionally clear status after a few seconds
        setTimeout(() => setUploadStatus(null), 5000);
      } else {
        const errorMsg = typeof data.detail === 'string' ? data.detail : 
                         (data.detail ? JSON.stringify(data.detail) : `HTTP Error ${response.status}`);
        setUploadStatus({ type: 'error', message: `Failed to upload: ${errorMsg}` });
      }
    } catch (error) {
      console.error('Upload error:', error);
      setUploadStatus({ type: 'error', message: `Upload error: ${error.message}` });
    }
    
    // Reset file input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsMenuOpen(false);
    setUploadStatus({ type: 'info', message: `Processing CSV: ${file.name}...` });

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:8000/api/upload_csv', {
        method: 'POST',
        body: formData,
      });

      let data = {};
      try { data = await response.json(); } catch (_) {}

      if (response.ok) {
        setUploadStatus({
          type: 'success',
          message: data.message || `${file.name} processed successfully!`,
        });
        setTimeout(() => setUploadStatus(null), 6000);
      } else {
        const errorMsg = typeof data.detail === 'string' ? data.detail
          : (data.detail ? JSON.stringify(data.detail) : `HTTP Error ${response.status}`);
        setUploadStatus({ type: 'error', message: `CSV upload failed: ${errorMsg}` });
      }
    } catch (error) {
      setUploadStatus({ type: 'error', message: `CSV upload error: ${error.message}` });
    }

    if (csvInputRef.current) csvInputRef.current.value = '';
  };

  const renderMessage = (content) => {
    let rawContent = content;
    const elements = [];
    let keyCounter = 0;

    // Parse <thought>
    const thoughtRegex = /<thought>([\s\S]*?)<\/thought>/g;
    let thoughtMatch;
    while ((thoughtMatch = thoughtRegex.exec(rawContent)) !== null) {
      elements.push(
        <details key={`thought-${keyCounter++}`} className="rich-block thought-block">
          <summary>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9 18H15M12 22V18M9 22H15M10.4 12.6C9.6 12 9 11 9 9.9C9 8.3 10.3 7 12 7C13.7 7 15 8.3 15 9.9C15 11 14.4 12 13.6 12.6C12.9 13.1 12.5 13.9 12.5 14.8V15H11.5V14.8C11.5 13.9 11.1 13.1 10.4 12.6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z" stroke="currentColor" strokeWidth="2"/></svg>
            Thought Process
          </summary>
          <div className="rich-block-content">{thoughtMatch[1].trim()}</div>
        </details>
      );
    }
    rawContent = rawContent.replace(thoughtRegex, '');

    // Parse <research>
    const researchRegex = /<research>([\s\S]*?)<\/research>/g;
    let researchMatch;
    while ((researchMatch = researchRegex.exec(rawContent)) !== null) {
      elements.push(
        <details key={`research-${keyCounter++}`} className="rich-block research-block">
          <summary>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M21 21L16.65 16.65" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Deep Dive Research
          </summary>
          <div className="rich-block-content">{researchMatch[1].trim()}</div>
        </details>
      );
    }
    rawContent = rawContent.replace(researchRegex, '');

    // Parse <search_results>
    const searchRegex = /<search_results>([\s\S]*?)<\/search_results>/g;
    let searchMatch;
    while ((searchMatch = searchRegex.exec(rawContent)) !== null) {
      elements.push(
        <div key={`search-${keyCounter++}`} className="rich-block search-block">
          <div className="search-header">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/><path d="M2 12H22" stroke="currentColor" strokeWidth="2"/><path d="M12 2C14.5013 4.73835 15.9228 8.29203 16 12C15.9228 15.708 14.5013 19.2616 12 22C9.49872 19.2616 8.07725 15.708 8 12C8.07725 8.29203 9.49872 4.73835 12 2Z" stroke="currentColor" strokeWidth="2"/></svg>
            Sources Analyzed
          </div>
          <div className="rich-block-content">{searchMatch[1].trim()}</div>
        </div>
      );
    }
    rawContent = rawContent.replace(searchRegex, '');

    // Parse [IMAGE_PROMPT]
    const imageRegex = /\[IMAGE_PROMPT\]([\s\S]*?)\[\/IMAGE_PROMPT\]/g;
    let imageMatch;
    while ((imageMatch = imageRegex.exec(rawContent)) !== null) {
      const promptText = imageMatch[1].trim();
      const encodedPrompt = encodeURIComponent(promptText);
      elements.push(
        <div key={`image-${keyCounter++}`} className="rich-block image-block">
          <img src={`https://image.pollinations.ai/prompt/${encodedPrompt}`} alt={promptText} loading="lazy" />
          <div className="image-caption">{promptText}</div>
        </div>
      );
    }
    rawContent = rawContent.replace(imageRegex, '');

    if (rawContent.trim()) {
      elements.push(<div key={`text-${keyCounter++}`} className="text-content">{rawContent.trim()}</div>);
    }

    return elements.length > 0 ? elements : content;
  };

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h2>Intelligent Support Assistant</h2>
        <div className="status-indicator">
          <span className={`dot ${isEscalated ? 'escalated' : 'active'}`}></span>
          {isEscalated ? 'Escalated to Human Agent' : 'Online'}
        </div>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="welcome-message">
            Hi! I'm your AI Support Assistant. How can I help you today?
          </div>
        )}
        {messages.map((msg, index) => (
          <div key={index} className={`message-wrapper ${msg.sender}`}>
            <div className={`message-bubble ${msg.sender}`}>
              {msg.sender === 'bot' ? renderMessage(msg.content) : msg.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="message-wrapper bot">
            <div className="message-bubble bot typing-indicator">
              <span></span><span></span><span></span>
            </div>
          </div>
        )}
        {uploadStatus && (
          <div className={`upload-status-toast ${uploadStatus.type}`}>
            {uploadStatus.message}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {isEscalated && summary && (
        <div className="escalation-summary">
          <strong>Agent Handoff Summary:</strong>
          <p>{summary}</p>
        </div>
      )}

      <div className="chat-input-wrapper">
        {activeModes.length > 0 && (
          <div className="active-modes-container">
            {activeModes.map(mode => (
              <span key={mode} className="active-mode-chip" onClick={() => toggleMode(mode)}>
                {mode} &times;
              </span>
            ))}
          </div>
        )}
        <form className="gemini-input-area" onSubmit={handleSend}>
          <div className="plus-menu-container" ref={menuRef}>
            <button 
              type="button" 
              className="plus-button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              disabled={isEscalated}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            {isMenuOpen && (
              <div className="dropdown-menu">
                <button type="button" className="menu-item" onClick={() => fileInputRef.current?.click()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M21.44 11.05L12.25 20.24C11.1242 21.3658 9.59727 21.9983 8.005 21.9983C6.41273 21.9983 4.88585 21.3658 3.76 20.24C2.63415 19.1142 2.00168 17.5873 2.00168 15.995C2.00168 14.4027 2.63415 12.8758 3.76 11.75L12.95 2.56001C13.7006 1.80946 14.7185 1.3878 15.78 1.3878C16.8415 1.3878 17.8594 1.80946 18.61 2.56001C19.3606 3.31055 19.7822 4.32845 19.7822 5.39001C19.7822 6.45156 19.3606 7.46946 18.61 8.22001L9.42 17.41C9.04473 17.7853 8.53578 17.9961 8.005 17.9961C7.47422 17.9961 6.96527 17.7853 6.59 17.41C6.21473 17.0347 6.0039 16.5258 6.0039 15.995C6.0039 15.4642 6.21473 14.9553 6.59 14.58L15.07 6.10001" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Add photos & files
                </button>
                <button type="button" className="menu-item" onClick={() => csvInputRef.current?.click()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M3 9H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    <path d="M9 21V9" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  Upload CSV / FAQ Sheet
                  <span className="badge-new">Pandas</span>
                </button>
                <button type="button" className="menu-item has-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M14 2V8H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M16 13H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M16 17H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M10 9H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Recent files
                  <span className="arrow">›</span>
                </button>
                <div className="menu-divider"></div>
                <button type="button" className={`menu-item ${activeModes.includes('Create image') ? 'active-mode' : ''}`} onClick={() => toggleMode('Create image')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
                    <polyline points="21 15 16 10 5 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Create image
                </button>
                <button type="button" className={`menu-item ${activeModes.includes('Thinking') ? 'active-mode' : ''}`} onClick={() => toggleMode('Thinking')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M9 18H15M12 22V18M9 22H15M10.4 12.6C9.6 12 9 11 9 9.9C9 8.3 10.3 7 12 7C13.7 7 15 8.3 15 9.9C15 11 14.4 12 13.6 12.6C12.9 13.1 12.5 13.9 12.5 14.8V15H11.5V14.8C11.5 13.9 11.1 13.1 10.4 12.6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z" stroke="currentColor" strokeWidth="2"/>
                  </svg>
                  Thinking
                </button>
                <button type="button" className={`menu-item ${activeModes.includes('Deep research') ? 'active-mode' : ''}`} onClick={() => toggleMode('Deep research')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M21 21L16.65 16.65" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Deep research
                </button>
                <button type="button" className={`menu-item ${activeModes.includes('Web search') ? 'active-mode' : ''}`} onClick={() => toggleMode('Web search')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                    <path d="M2 12H22" stroke="currentColor" strokeWidth="2"/>
                    <path d="M12 2C14.5013 4.73835 15.9228 8.29203 16 12C15.9228 15.708 14.5013 19.2616 12 22C9.49872 19.2616 8.07725 15.708 8 12C8.07725 8.29203 9.49872 4.73835 12 2Z" stroke="currentColor" strokeWidth="2"/>
                  </svg>
                  Web search
                </button>
                <div className="menu-divider"></div>
                <button type="button" className="menu-item has-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="5" cy="12" r="1" fill="currentColor" stroke="currentColor"/>
                    <circle cx="12" cy="12" r="1" fill="currentColor" stroke="currentColor"/>
                    <circle cx="19" cy="12" r="1" fill="currentColor" stroke="currentColor"/>
                  </svg>
                  More
                  <span className="arrow">›</span>
                </button>
                <div className="menu-divider"></div>
                <button type="button" className="menu-item has-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22 19C22 19.5304 21.7893 20.0391 21.4142 20.4142C21.0391 20.7893 20.5304 21 20 21H4C3.46957 21 2.96086 20.7893 2.58579 20.4142C2.21071 20.0391 2 19.5304 2 19V6C2 5.46957 2.21071 4.96086 2.58579 4.58579C2.96086 4.21071 3.46957 4 4 4H9.5L12 7H20C20.5304 7 21.0391 7.21071 21.4142 7.58579C21.7893 7.96086 22 8.46957 22 9V19Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Projects
                  <span className="arrow">›</span>
                </button>
              </div>
            )}
            
            <input 
              type="file" 
              ref={fileInputRef} 
              hidden 
              accept=".pdf,.txt,.docx,.md"
              onChange={handleFileUpload} 
            />
            <input
              type="file"
              ref={csvInputRef}
              hidden
              accept=".csv"
              onChange={handleCsvUpload}
            />
          </div>

          <input
            type="text"
            className="gemini-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isEscalated ? "Conversation escalated..." : "Ask anything"}
            disabled={isEscalated || loading}
          />
          <button type="submit" className="gemini-send-button" disabled={!input.trim() || isEscalated || loading}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatBox;
