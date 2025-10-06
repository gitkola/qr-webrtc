// src/components/ConnectionStatus.tsx
import { type ConnectionState } from '../types/webrtc';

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
