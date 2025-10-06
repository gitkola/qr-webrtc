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
