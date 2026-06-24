import { useState } from 'react';

const DocumentUpload = () => {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
      setStatus(null); // Reset status on new file selection
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    setLoading(true);
    setStatus({ type: 'info', message: 'Uploading and processing document...' });

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:8000/api/upload_doc', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setStatus({ type: 'success', message: data.message || 'Document uploaded successfully!' });
        setFile(null); // Clear file after successful upload
        // Clear file input visually
        document.getElementById('file-upload').value = '';
      } else {
        setStatus({ type: 'error', message: data.detail || 'Failed to upload document.' });
      }
    } catch (error) {
      console.error('Upload error:', error);
      setStatus({ type: 'error', message: 'An error occurred while uploading.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="document-upload-container">
      <h3>Train AI Assistant</h3>
      <p>Upload FAQs, manuals, or policy files to expand the AI's knowledge.</p>
      
      <form onSubmit={handleUpload} className="upload-form">
        <div className="file-input-wrapper">
          <input
            type="file"
            id="file-upload"
            accept=".pdf,.txt,.docx,.md"
            onChange={handleFileChange}
            disabled={loading}
          />
          <label htmlFor="file-upload" className={`file-label ${file ? 'has-file' : ''}`}>
            {file ? file.name : 'Click to select a document'}
          </label>
        </div>
        
        <button 
          type="submit" 
          className="upload-button"
          disabled={!file || loading}
        >
          {loading ? 'Processing...' : 'Upload & Train'}
        </button>
      </form>

      {status && (
        <div className={`upload-status ${status.type}`}>
          {status.message}
        </div>
      )}
    </div>
  );
};

export default DocumentUpload;
