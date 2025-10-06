// src/hooks/useWebRTC.ts
import { useState, useCallback, useRef, useEffect } from 'react';
import { type ConnectionState } from '../types/webrtc';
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
