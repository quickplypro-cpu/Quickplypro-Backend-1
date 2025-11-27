(function() {
  // Get configuration from script tag
  const script = document.currentScript;
  const userId = script.getAttribute('data-user');
  const apiUrl = script.getAttribute('data-api') || 'ws://localhost:5000';

  if (!userId) {
    console.error('QuickPly Pro: data-user attribute is required');
    return;
  }

  // Generate unique session ID
  const sessionId = 'session_' + Math.random().toString(36).substr(2, 9) + Date.now();

  // Create widget HTML
  const widgetHTML = `
    <div id="quickply-widget" style="position: fixed; bottom: 20px; right: 20px; z-index: 10000; font-family: system-ui, -apple-system, sans-serif;">
      <div id="quickply-button" style="width: 60px; height: 60px; background: #0066FF; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
      </div>
      <div id="quickply-chat" style="display: none; width: 350px; height: 500px; background: white; border-radius: 12px; box-shadow: 0 4px 24px rgba(0,0,0,0.15); position: absolute; bottom: 80px; right: 0; flex-direction: column; overflow: hidden;">
        <div style="background: #0066FF; color: white; padding: 16px; font-weight: 600;">Chat with us</div>
        <div id="quickply-messages" style="flex: 1; padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;"></div>
        <div style="padding: 16px; border-top: 1px solid #e5e7eb; display: flex; gap: 8px;">
          <input id="quickply-input" type="text" placeholder="Type a message..." style="flex: 1; padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 6px; outline: none; font-size: 14px;" />
          <button id="quickply-send" style="background: #0066FF; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600;">Send</button>
        </div>
      </div>
    </div>
  `;

  // Inject widget into page
  const widgetContainer = document.createElement('div');
  widgetContainer.innerHTML = widgetHTML;
  document.body.appendChild(widgetContainer);

  // Get elements
  const button = document.getElementById('quickply-button');
  const chat = document.getElementById('quickply-chat');
  const input = document.getElementById('quickply-input');
  const send = document.getElementById('quickply-send');
  const messages = document.getElementById('quickply-messages');

  // Toggle chat
  button.addEventListener('click', () => {
    const isOpen = chat.style.display !== 'none';
    chat.style.display = isOpen ? 'none' : 'flex';
  });

  // Send message function
  function sendMessage() {
    const message = input.value.trim();
    if (!message) return;

    // Add user message to UI
    addMessage('user', message);
    input.value = '';

    // Send to server via HTTP
    fetch(`${apiUrl.replace('ws://', 'http://').replace('wss://', 'https://')}/webhooks/website`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        sessionId,
        message,
        visitorName: 'Website Visitor'
      })
    }).catch(err => {
      console.error('QuickPly Pro: Error sending message', err);
    });
  }

  // Send button click
  send.addEventListener('click', sendMessage);

  // Enter key to send
  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  });

  // Add message to UI
  function addMessage(sender, text) {
    const messageEl = document.createElement('div');
    messageEl.style.cssText = `
      padding: 10px 14px;
      border-radius: 8px;
      max-width: 80%;
      word-wrap: break-word;
      ${sender === 'user' 
        ? 'background: #0066FF; color: white; align-self: flex-end; margin-left: auto;' 
        : 'background: #f3f4f6; color: #111827; align-self: flex-start;'}
    `;
    messageEl.textContent = text;
    messages.appendChild(messageEl);
    messages.scrollTop = messages.scrollHeight;
  }

  // Connect WebSocket to receive messages
  const wsUrl = `${apiUrl}/api/socket?sessionId=${sessionId}`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log('QuickPly Pro: Connected');
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'message') {
        addMessage('agent', data.content);
      }
    } catch (err) {
      console.error('QuickPly Pro: Error parsing message', err);
    }
  };

  ws.onerror = (error) => {
    console.error('QuickPly Pro: WebSocket error', error);
  };

  ws.onclose = () => {
    console.log('QuickPly Pro: Disconnected');
  };
})();
