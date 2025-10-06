// src/App.tsx
import { useWebRTC } from './hooks/useWebRTC';
import { ConnectionStatus } from './components/ConnectionStatus';
import { QRCodeDisplay } from './components/QRCodeDisplay';
import { ChatBox } from './components/ChatBox';
import { Video, RefreshCw } from 'lucide-react';

export function App() {
  const { state, offerUrl, dataChannel, generateOffer, sendMessage, reset } =
    useWebRTC();

  const isConnected = state.status === 'connected';
  const showQR = state.status === 'ready' && offerUrl;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-500 p-4">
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
