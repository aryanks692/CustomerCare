import ChatBox from './components/ChatBox';
import DocumentUpload from './components/DocumentUpload';

function App() {
  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>TechCorp Support</h1>
      </header>
      
      <main className="main-content">
        <div className="info-section">
          <h2>Welcome to our intelligent support center.</h2>
          <p>
            Our AI assistant can instantly answer common questions about our products, 
            troubleshooting, and policies. If your issue requires a human touch, 
            we will seamlessly transition your case to an available agent along with a 
            summary of your chat.
          </p>
          
          <div className="upload-section">
            <DocumentUpload />
          </div>
        </div>
        
        <div className="chat-section">
          <ChatBox />
        </div>
      </main>
    </div>
  );
}

export default App;
