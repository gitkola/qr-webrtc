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
