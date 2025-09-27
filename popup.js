class TextSummarizer {
    constructor() {
        this.servers = [
            { url: 'https://summary-production-d21e.up.railway.app', name: 'Railway Cloud' },
            { url: 'http://localhost:5000', name: 'Local Server' }
        ];
        
        this.initializeElements();
        this.attachEventListeners();
        this.initializeExtension();
    }

    initializeElements() {
        this.inputText = document.getElementById('inputText');
        this.analyzeBtn = document.getElementById('analyzeBtn');
        this.clearBtn = document.getElementById('clearBtn');
        this.copyBtn = document.getElementById('copyBtn');
        this.serverSelector = document.getElementById('serverSelector');
        this.resultDiv = document.getElementById('result');
        this.resultContainer = document.getElementById('resultContainer');
        this.statusDiv = document.getElementById('status');
        this.statusText = this.statusDiv.querySelector('.status-text');
        this.statusDot = this.statusDiv.querySelector('.status-dot');
        this.loadingIndicator = document.getElementById('loadingIndicator');
        this.btnText = this.analyzeBtn.querySelector('.btn-text');
        this.btnSpinner = this.analyzeBtn.querySelector('.btn-spinner');
    }

    attachEventListeners() {
        this.analyzeBtn.addEventListener('click', () => this.analyzeText());
        this.clearBtn.addEventListener('click', () => this.clearText());
        this.copyBtn.addEventListener('click', () => this.copyResult());
        this.serverSelector.addEventListener('change', () => this.testCurrentServer());
        
        this.inputText.addEventListener('input', () => {
            this.autoResizeTextarea();
            this.toggleAnalyzeButton();
        });
        
        this.inputText.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                this.analyzeText();
            }
        });

        // Auto-paste from clipboard
        this.inputText.addEventListener('click', async () => {
            if (this.inputText.value === '') {
                try {
                    const text = await navigator.clipboard.readText();
                    if (text && text.length > 10) {
                        this.inputText.value = text;
                        this.autoResizeTextarea();
                        this.toggleAnalyzeButton();
                    }
                } catch (error) {
                    // Clipboard read not allowed, ignore
                }
            }
        });
    }

    async initializeExtension() {
        await this.autoDetectServer();
        this.toggleAnalyzeButton();
    }

    async autoDetectServer() {
        this.setStatus('Testing servers...', 'connecting');
        
        for (const server of this.servers) {
            const isWorking = await this.testServer(server.url);
            if (isWorking) {
                this.serverSelector.value = server.url;
                this.setStatus(`Connected to ${server.name}`, 'connected');
                this.analyzeBtn.disabled = false;
                return;
            }
        }
        
        this.setStatus('No servers available', 'error');
        this.analyzeBtn.disabled = true;
    }

    async testServer(url) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);
            
            const response = await fetch(`${url}/health`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal
            });
            
            clearTimeout(timeoutId);
            return response.ok;
        } catch (error) {
            console.log(`Server ${url} unavailable:`, error.message);
            return false;
        }
    }

    async testCurrentServer() {
        const serverUrl = this.serverSelector.value;
        this.setStatus('Testing connection...', 'connecting');
        
        const isWorking = await this.testServer(serverUrl);
        if (isWorking) {
            const serverName = this.servers.find(s => s.url === serverUrl)?.name || 'Server';
            this.setStatus(`Connected to ${serverName}`, 'connected');
            this.analyzeBtn.disabled = false;
        } else {
            this.setStatus('Server offline', 'error');
            this.analyzeBtn.disabled = true;
        }
    }

    toggleAnalyzeButton() {
        const hasText = this.inputText.value.trim().length > 0;
        const isConnected = this.statusDiv.classList.contains('connected');
        this.analyzeBtn.disabled = !hasText || !isConnected;
    }

    async analyzeText() {
        const text = this.inputText.value.trim();
        const serverUrl = this.serverSelector.value;
        
        if (!text) {
            this.showResult('Please enter some text to summarize.', true);
            return;
        }

        this.setLoadingState(true);
        
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 30000);
            
            const response = await fetch(`${serverUrl}/predict`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ text: text }),
                signal: controller.signal
            });
            
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.success) {
                this.showResult(data.result, false);
            } else {
                throw new Error(data.error || 'Server returned an error');
            }
            
        } catch (error) {
            console.error('Analysis error:', error);
            const errorMessage = error.name === 'AbortError' 
                ? 'Request timeout. Please try again.'
                : `Error: ${error.message}`;
            this.showResult(errorMessage, true);
        } finally {
            this.setLoadingState(false);
        }
    }

    setLoadingState(isLoading) {
        if (isLoading) {
            this.analyzeBtn.disabled = true;
            this.btnText.textContent = 'Analyzing...';
            this.btnSpinner.style.display = 'inline';
            this.loadingIndicator.style.display = 'flex';
            this.resultContainer.classList.remove('visible');
        } else {
            this.analyzeBtn.disabled = false;
            this.btnText.textContent = 'Analyze Text';
            this.btnSpinner.style.display = 'none';
            this.loadingIndicator.style.display = 'none';
            this.toggleAnalyzeButton();
        }
    }

    showResult(message, isError = false) {
        this.resultDiv.textContent = message;
        this.resultDiv.className = `result ${isError ? 'error' : 'success'}`;
        this.resultContainer.classList.add('visible');
        
        // Auto-scroll to result
        setTimeout(() => {
            this.resultDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 100);
    }

    clearText() {
        this.inputText.value = '';
        this.resultContainer.classList.remove('visible');
        this.autoResizeTextarea();
        this.toggleAnalyzeButton();
        this.inputText.focus();
    }

    async copyResult() {
        if (!this.resultDiv.textContent) return;
        
        try {
            await navigator.clipboard.writeText(this.resultDiv.textContent);
            this.showTemporaryMessage('✅ Summary copied to clipboard!');
        } catch (error) {
            console.error('Copy failed:', error);
            this.showTemporaryMessage('❌ Failed to copy summary');
        }
    }

    showTemporaryMessage(message) {
        const tempMsg = document.createElement('div');
        tempMsg.textContent = message;
        tempMsg.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            background: #28a745;
            color: white;
            padding: 10px 15px;
            border-radius: 5px;
            z-index: 1000;
            font-size: 12px;
            font-weight: 600;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        `;
        document.body.appendChild(tempMsg);
        
        setTimeout(() => {
            if (tempMsg.parentNode) {
                document.body.removeChild(tempMsg);
            }
        }, 3000);
    }

    setStatus(message, type) {
        this.statusText.textContent = message;
        this.statusDiv.className = `status ${type}`;
    }

    autoResizeTextarea() {
        this.inputText.style.height = 'auto';
        this.inputText.style.height = Math.min(this.inputText.scrollHeight, 200) + 'px';
    }
}

// Initialize the extension when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TextSummarizer();
});