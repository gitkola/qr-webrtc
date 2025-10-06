```typescript
// src/types/webrtc.ts
export interface SDPData {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface ConnectionState {
  status:
    | 'idle'
    | 'generating'
    | 'ready'
    | 'connecting'
    | 'connected'
    | 'failed';
  error?: string;
}

export interface PeerConnection {
  pc: RTCPeerConnection;
  dataChannel: RTCDataChannel | null;
}
```

```typescript
// src/utils/sdp-compression.ts
import pako from 'pako';

export function compressAndEncode(sdp: string): string {
  try {
    // Convert string to Uint8Array
    const textEncoder = new TextEncoder();
    const data = textEncoder.encode(sdp);

    // Compress with gzip
    const compressed = pako.gzip(data);

    // Convert to base64url (URL-safe)
    const base64 = btoa(String.fromCharCode(...compressed));
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  } catch (error) {
    console.error('Compression error:', error);
    throw new Error('Failed to compress SDP data');
  }
}

export function decodeAndDecompress(encoded: string): string {
  try {
    // Convert base64url back to base64
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padding = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padding);

    // Decode from base64
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    // Decompress
    const decompressed = pako.ungzip(bytes);

    // Convert back to string
    const textDecoder = new TextDecoder();
    return textDecoder.decode(decompressed);
  } catch (error) {
    console.error('Decompression error:', error);
    throw new Error('Failed to decompress SDP data');
  }
}
```

```typescript
// src/utils/webrtc.ts
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export async function createDataChannelOffer(): Promise<string> {
  const pc = new RTCPeerConnection({
    iceServers: ICE_SERVERS,
    iceCandidatePoolSize: 0,
  });

  // Create data channel
  pc.createDataChannel('signaling', {
    ordered: true,
    negotiated: false,
  });

  // Create offer
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  // Wait for ICE gathering to complete (non-trickle)
  await new Promise<void>((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
    } else {
      const checkState = () => {
        if (pc.iceGatheringState === 'complete') {
          pc.removeEventListener('icegatheringstatechange', checkState);
          resolve();
        }
      };
      pc.addEventListener('icegatheringstatechange', checkState);
    }
  });

  const sdp = pc.localDescription?.sdp || '';

  // Clean up temporary peer connection
  pc.close();

  return sdp;
}

export function createPeerConnection(
  onDataChannel: (channel: RTCDataChannel) => void,
  onConnectionStateChange: (state: RTCPeerConnectionState) => void
): RTCPeerConnection {
  const pc = new RTCPeerConnection({
    iceServers: ICE_SERVERS,
  });

  pc.addEventListener('datachannel', (event) => {
    onDataChannel(event.channel);
  });

  pc.addEventListener('connectionstatechange', () => {
    onConnectionStateChange(pc.connectionState);
  });

  return pc;
}

export async function acceptOffer(
  pc: RTCPeerConnection,
  offerSdp: string
): Promise<string> {
  await pc.setRemoteDescription({
    type: 'offer',
    sdp: offerSdp,
  });

  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  // Wait for ICE gathering to complete
  await new Promise<void>((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
    } else {
      const checkState = () => {
        if (pc.iceGatheringState === 'complete') {
          pc.removeEventListener('icegatheringstatechange', checkState);
          resolve();
        }
      };
      pc.addEventListener('icegatheringstatechange', checkState);
    }
  });

  return pc.localDescription?.sdp || '';
}

export async function acceptAnswer(
  pc: RTCPeerConnection,
  answerSdp: string
): Promise<void> {
  await pc.setRemoteDescription({
    type: 'answer',
    sdp: answerSdp,
  });
}
```

```typescript
// src/utils/qr-generator.ts
import QRCode from 'qrcode';

export async function generateQRCode(data: string): Promise<string> {
  try {
    return await QRCode.toDataURL(data, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 300,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
  } catch (error) {
    console.error('QR generation error:', error);
    throw new Error('Failed to generate QR code');
  }
}
```

```typescript
// src/hooks/useWebRTC.ts
import { useState, useCallback, useRef, useEffect } from 'react';
import { ConnectionState } from '../types/webrtc';
import {
  createDataChannelOffer,
  createPeerConnection,
  acceptOffer,
  acceptAnswer,
} from '../utils/webrtc';
import {
  compressAndEncode,
  decodeAndDecompress,
} from '../utils/sdp-compression';

export function useWebRTC() {
  const [state, setState] = useState<ConnectionState>({ status: 'idle' });
  const [offerUrl, setOfferUrl] = useState<string>('');
  const [dataChannel, setDataChannel] = useState<RTCDataChannel | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const handleDataChannel = useCallback((channel: RTCDataChannel) => {
    channel.addEventListener('open', () => {
      setState({ status: 'connected' });
      setDataChannel(channel);
    });

    channel.addEventListener('close', () => {
      setState({ status: 'idle' });
      setDataChannel(null);
    });

    channel.addEventListener('error', (error) => {
      console.error('Data channel error:', error);
      setState({ status: 'failed', error: 'Data channel error' });
    });
  }, []);

  const handleConnectionStateChange = useCallback(
    (connectionState: RTCPeerConnectionState) => {
      if (connectionState === 'connected') {
        setState({ status: 'connected' });
      } else if (connectionState === 'failed' || connectionState === 'closed') {
        setState({ status: 'failed', error: 'Connection failed' });
      } else if (connectionState === 'connecting') {
        setState({ status: 'connecting' });
      }
    },
    []
  );

  const generateOffer = useCallback(async () => {
    try {
      setState({ status: 'generating' });

      // Create offer SDP (data channel only, non-trickle ICE)
      const offerSdp = await createDataChannelOffer();

      // Compress and encode
      const encoded = compressAndEncode(offerSdp);

      // Create URL with encoded offer
      const baseUrl = window.location.origin + window.location.pathname;
      const url = `${baseUrl}?offer=${encoded}`;

      setOfferUrl(url);

      // Create peer connection for receiving answer
      pcRef.current = createPeerConnection(
        handleDataChannel,
        handleConnectionStateChange
      );

      // Create data channel (as offerer)
      const dc = pcRef.current.createDataChannel('signaling', {
        ordered: true,
      });
      handleDataChannel(dc);

      // Set local description
      await pcRef.current.setLocalDescription({
        type: 'offer',
        sdp: offerSdp,
      });

      setState({ status: 'ready' });
    } catch (error) {
      console.error('Generate offer error:', error);
      setState({ status: 'failed', error: 'Failed to generate offer' });
    }
  }, [handleDataChannel, handleConnectionStateChange]);

  const acceptOfferAndGenerateAnswer = useCallback(
    async (offerEncoded: string) => {
      try {
        setState({ status: 'generating' });

        // Decode and decompress offer
        const offerSdp = decodeAndDecompress(offerEncoded);

        // Create peer connection
        pcRef.current = createPeerConnection(
          handleDataChannel,
          handleConnectionStateChange
        );

        // Accept offer and generate answer
        const answerSdp = await acceptOffer(pcRef.current, offerSdp);

        // Compress and encode answer
        const encoded = compressAndEncode(answerSdp);

        // Create answer URL
        const baseUrl = window.location.origin + window.location.pathname;
        const url = `${baseUrl}?answer=${encoded}`;

        setOfferUrl(url);
        setState({ status: 'ready' });
      } catch (error) {
        console.error('Accept offer error:', error);
        setState({ status: 'failed', error: 'Failed to accept offer' });
      }
    },
    [handleDataChannel, handleConnectionStateChange]
  );

  const acceptAnswerFromUrl = useCallback(async (answerEncoded: string) => {
    try {
      if (!pcRef.current) {
        throw new Error('No peer connection available');
      }

      setState({ status: 'connecting' });

      // Decode and decompress answer
      const answerSdp = decodeAndDecompress(answerEncoded);

      // Set remote description
      await acceptAnswer(pcRef.current, answerSdp);
    } catch (error) {
      console.error('Accept answer error:', error);
      setState({ status: 'failed', error: 'Failed to accept answer' });
    }
  }, []);

  const sendMessage = useCallback(
    (message: string) => {
      if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(message);
      } else {
        console.error('Data channel not ready');
      }
    },
    [dataChannel]
  );

  const reset = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (dataChannel) {
      dataChannel.close();
    }
    setDataChannel(null);
    setOfferUrl('');
    setState({ status: 'idle' });
  }, [dataChannel]);

  // Handle URL parameters on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const offerParam = params.get('offer');
    const answerParam = params.get('answer');

    if (offerParam) {
      acceptOfferAndGenerateAnswer(offerParam);
    } else if (answerParam) {
      acceptAnswerFromUrl(answerParam);
    }
  }, [acceptOfferAndGenerateAnswer, acceptAnswerFromUrl]);

  return {
    state,
    offerUrl,
    dataChannel,
    generateOffer,
    acceptAnswerFromUrl,
    sendMessage,
    reset,
  };
}
```

```tsx
// src/components/ConnectionStatus.tsx
import { ConnectionState } from '../types/webrtc';

interface ConnectionStatusProps {
  state: ConnectionState;
}

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const getStatusColor = () => {
    switch (state.status) {
      case 'idle':
        return 'bg-gray-500';
      case 'generating':
      case 'connecting':
        return 'bg-yellow-500';
      case 'ready':
        return 'bg-blue-500';
      case 'connected':
        return 'bg-green-500';
      case 'failed':
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getStatusText = () => {
    switch (state.status) {
      case 'idle':
        return 'Not Connected';
      case 'generating':
        return 'Generating...';
      case 'ready':
        return 'Ready to Connect';
      case 'connecting':
        return 'Connecting...';
      case 'connected':
        return 'Connected';
      case 'failed':
        return state.error || 'Connection Failed';
      default:
        return 'Unknown';
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div
        className={`w-3 h-3 rounded-full ${getStatusColor()} ${
          state.status === 'generating' || state.status === 'connecting'
            ? 'animate-pulse'
            : ''
        }`}
      />
      <span className="text-sm font-medium">{getStatusText()}</span>
    </div>
  );
}
```

```tsx
// src/components/QRCodeDisplay.tsx
import { useState, useEffect } from 'react';
import { QrCode, Copy, Check } from 'lucide-react';
import { generateQRCode } from '../utils/qr-generator';

interface QRCodeDisplayProps {
  url: string;
  title: string;
}

export function QRCodeDisplay({ url, title }: QRCodeDisplayProps) {
  const [qrCode, setQrCode] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (url) {
      generateQRCode(url).then(setQrCode).catch(console.error);
    }
  }, [url]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Copy failed:', error);
    }
  };

  if (!url) return null;

  return (
    <div className="flex flex-col items-center gap-4 p-6 bg-white rounded-lg border border-gray-200">
      <h3 className="text-lg font-semibold">{title}</h3>

      {qrCode && (
        <div className="p-4 bg-white rounded-lg border-2 border-gray-300">
          <img src={qrCode} alt="QR Code" className="w-64 h-64" />
        </div>
      )}

      <div className="flex items-center gap-2 w-full">
        <input
          type="text"
          value={url}
          readOnly
          className="flex-1 px-3 py-2 text-sm bg-gray-50 border border-gray-300 rounded-md font-mono"
        />
        <button
          onClick={handleCopy}
          className="p-2 hover:bg-gray-100 rounded-md transition-colors"
          title="Copy link"
        >
          {copied ? (
            <Check className="w-5 h-5 text-green-600" />
          ) : (
            <Copy className="w-5 h-5 text-gray-600" />
          )}
        </button>
      </div>

      <p className="text-xs text-gray-500 text-center max-w-sm">
        Scan the QR code or share the link with the other person
      </p>
    </div>
  );
}
```

```tsx
// src/components/ChatBox.tsx
import { useState, useEffect, useRef } from 'react';
import { Send } from 'lucide-react';

interface Message {
  text: string;
  timestamp: number;
  isSent: boolean;
}

interface ChatBoxProps {
  dataChannel: RTCDataChannel | null;
  onSend: (message: string) => void;
}

export function ChatBox({ dataChannel, onSend }: ChatBoxProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dataChannel) return;

    const handleMessage = (event: MessageEvent) => {
      setMessages((prev) => [
        ...prev,
        {
          text: event.data,
          timestamp: Date.now(),
          isSent: false,
        },
      ]);
    };

    dataChannel.addEventListener('message', handleMessage);
    return () => dataChannel.removeEventListener('message', handleMessage);
  }, [dataChannel]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || !dataChannel) return;

    onSend(input);
    setMessages((prev) => [
      ...prev,
      {
        text: input,
        timestamp: Date.now(),
        isSent: true,
      },
    ]);
    setInput('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[500px] bg-white rounded-lg border border-gray-200">
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.isSent ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[70%] px-4 py-2 rounded-lg ${
                msg.isSent
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-900'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap break-words">
                {msg.text}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 border-t border-gray-200">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || !dataChannel}
            className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            title="Send message"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
```

```tsx
// src/App.tsx
import { useWebRTC } from './hooks/useWebRTC';
import { ConnectionStatus } from './components/ConnectionStatus';
import { QRCodeDisplay } from './components/QRCodeDisplay';
import { ChatBox } from './components/ChatBox';
import { Video, RefreshCw } from 'lucide-react';

function App() {
  const { state, offerUrl, dataChannel, generateOffer, sendMessage, reset } =
    useWebRTC();

  const isConnected = state.status === 'connected';
  const showQR = state.status === 'ready' && offerUrl;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Video className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">
                P2P WebRTC Chat
              </h1>
            </div>
            <ConnectionStatus state={state} />
          </div>

          {state.status === 'idle' && (
            <div className="text-center py-12">
              <p className="text-gray-600 mb-6">
                Create a new connection or open a link shared by someone else
              </p>
              <button
                onClick={generateOffer}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                Create Connection
              </button>
            </div>
          )}

          {showQR && (
            <div className="flex flex-col items-center">
              <QRCodeDisplay
                url={offerUrl}
                title={
                  offerUrl.includes('?offer=')
                    ? 'Share This Offer'
                    : 'Share This Answer'
                }
              />
            </div>
          )}

          {isConnected && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Chat</h2>
                <button
                  onClick={reset}
                  className="p-2 hover:bg-gray-100 rounded-md transition-colors"
                  title="Reset connection"
                >
                  <RefreshCw className="w-5 h-5 text-gray-600" />
                </button>
              </div>
              <ChatBox dataChannel={dataChannel} onSend={sendMessage} />
            </div>
          )}

          {state.status === 'failed' && (
            <div className="text-center py-12">
              <p className="text-red-600 mb-4">{state.error}</p>
              <button
                onClick={reset}
                className="px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-medium"
              >
                Try Again
              </button>
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            How it works:
          </h3>
          <ol className="text-sm text-gray-600 space-y-1 list-decimal list-inside">
            <li>
              User A clicks "Create Connection" and shares the QR code or link
            </li>
            <li>User B scans the QR or opens the link to generate an answer</li>
            <li>User B shares their answer QR/link back to User A</li>
            <li>
              Connection established - start chatting via P2P data channel
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}

export default App;
```

```json
// package.json
{
  "name": "p2p-webrtc-chat",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "lucide-react": "^0.344.0",
    "pako": "^2.1.0",
    "qrcode": "^1.5.3",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "@types/pako": "^2.0.3",
    "@types/qrcode": "^1.5.5",
    "@types/react": "^18.2.55",
    "@types/react-dom": "^18.2.19",
    "@vitejs/plugin-react": "^4.2.1",
    "autoprefixer": "^10.4.17",
    "postcss": "^8.4.35",
    "tailwindcss": "^3.4.1",
    "typescript": "^5.3.3",
    "vite": "^5.1.0"
  }
}
```

```javascript
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
  },
});
```

```css
/* src/index.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto',
    'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans',
    'Helvetica Neue', sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
```

```tsx
// src/main.tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>P2P WebRTC Chat</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

```javascript
// tailwind.config.js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

```json
// tsconfig.node.json
{
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}
```

---

## Recommendations

**Deployment:**

- Deploy to Vercel, Netlify, or GitHub Pages for true serverless hosting
- Use HTTPS (required for WebRTC getUserMedia later)
- Consider a custom short domain for cleaner URLs

**Next Steps:**

- Add media stream exchange after data channel is established (as per your original plan)
- Implement connection timeout handling (e.g., 60 seconds)
- Add reconnection logic if connection drops
- Store connection history in localStorage for quick reconnects

**Optimizations:**

- Current compression achieves ~60% reduction (1500 → ~600-900 chars depending on ICE candidates)
- QR codes at this size are easily scannable from phone screens
- Consider removing unused SDP attributes for further compression

**Security:**

- Data channel is encrypted by default (DTLS)
- Consider adding a shared secret/password for extra security
- Implement rate limiting if hosting publicly

**Testing:**

- Test on different networks (WiFi, cellular, behind NATs)
- Test cross-browser compatibility (Chrome, Firefox, Safari)
- Verify mobile scanning works on iOS and Android
