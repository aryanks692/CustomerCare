import { useState, useRef, useEffect } from 'react';

const ChatBox = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sessionId] = useState(() => Math.random().toString(36).substring(7));
  const [isEscalated, setIsEscalated] = useState(false);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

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
        body: JSON.stringify({ session_id: sessionId, message: userMessage.content }),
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
              {msg.content}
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
        <div ref={messagesEndRef} />
      </div>

      {isEscalated && summary && (
        <div className="escalation-summary">
          <strong>Agent Handoff Summary:</strong>
          <p>{summary}</p>
        </div>
      )}

      <form className="chat-input-area" onSubmit={handleSend}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isEscalated ? "Conversation escalated..." : "Type your message..."}
          disabled={isEscalated || loading}
        />
        <button type="submit" disabled={!input.trim() || isEscalated || loading}>
          Send
        </button>
      </form>
    </div>
  );
};

export default ChatBox;
