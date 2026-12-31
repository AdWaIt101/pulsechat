// src/components/chat/CallModal.jsx
import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  PhoneIncoming,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Loader2,
} from 'lucide-react';
import {
  ICE_SERVERS,
  createCallDoc,
  getCallDoc,
  updateCallDoc,
  endCallDoc,
  subscribeToCall,
  addIceCandidateDoc,
  subscribeToIceCandidates,
} from '../../services/callService';

export default function CallModal({ callSession, currentUser, onClose, theme }) {
  const { callId, role, callType, peer } = callSession;
  const isVideo = callType === 'video';

  const [status, setStatus] = useState(role === 'callee' ? 'incoming' : 'calling');
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(!isVideo);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const unsubsRef = useRef([]);
  const pendingIceRef = useRef([]);
  const closedRef = useRef(false);

  const cleanup = () => {
    unsubsRef.current.forEach((fn) => fn && fn());
    unsubsRef.current = [];
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  const attachRemoteStream = (stream) => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = stream;
  };

  const flushPendingIce = async (pc) => {
    while (pendingIceRef.current.length > 0) {
      const candidateData = pendingIceRef.current.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateData));
      } catch {
        // Ignore stale candidates
      }
    }
  };

  const setupPeerConnection = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: isVideo ? { width: { ideal: 640 }, height: { ideal: 480 } } : false,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    const remoteStream = new MediaStream();
    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => remoteStream.addTrack(track));
      attachRemoteStream(remoteStream);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        addIceCandidateDoc(callId, role, event.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setStatus('connected');
      if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
        handleHangUp('ended');
      }
    };

    return pc;
  };

  const handleHangUp = async (endStatus = 'ended') => {
    if (closedRef.current) return;
    closedRef.current = true;
    cleanup();
    await endCallDoc(callId, endStatus);
    onClose();
  };

  // Start outgoing call automatically when role === 'caller'
  useEffect(() => {
    if (role !== 'caller') {
      // Callee listens in case caller cancels before pickup
      const unsubCancel = subscribeToCall(callId, (data) => {
        if (data.status === 'ended' || data.status === 'declined') {
          if (!closedRef.current) {
            closedRef.current = true;
            cleanup();
            onClose();
          }
        }
      });
      unsubsRef.current.push(unsubCancel);
      return () => cleanup();
    }

    let active = true;
    (async () => {
      try {
        const pc = await setupPeerConnection();
        if (!active) return;

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        await createCallDoc(callId, {
          callerId: currentUser.uid,
          callerName: currentUser.name || 'PulseChat User',
          callerAvatar: currentUser.avatar || '',
          calleeId: peer.uid,
          calleeName: peer.name || 'PulseChat User',
          calleeAvatar: peer.avatar || '',
          type: callType,
          status: 'ringing',
          offer: { type: offer.type, sdp: offer.sdp },
          answer: null,
        });

        const unsubCall = subscribeToCall(callId, async (data) => {
          if (!pcRef.current) return;
          if (data.answer && !pcRef.current.currentRemoteDescription) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            await flushPendingIce(pcRef.current);
            setStatus('connected');
          }
          if (data.status === 'declined' || data.status === 'ended') {
            if (!closedRef.current) {
              closedRef.current = true;
              cleanup();
              onClose();
            }
          }
        });

        const unsubIce = subscribeToIceCandidates(callId, 'callee', async (candidateData) => {
          if (!pcRef.current) return;
          if (pcRef.current.currentRemoteDescription) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(candidateData)).catch(() => {});
          } else {
            pendingIceRef.current.push(candidateData);
          }
        });

        unsubsRef.current.push(unsubCall, unsubIce);
      } catch (err) {
        setError(err.message || 'Camera or microphone access denied.');
      }
    })();

    return () => {
      active = false;
      cleanup();
    };
  }, []);

  // Callee accepts incoming call
  const handleAccept = async () => {
    setStatus('connecting');
    try {
      const callDoc = await getCallDoc(callId);
      if (!callDoc?.offer) {
        setError('Call is no longer available.');
        return;
      }

      const pc = await setupPeerConnection();
      await pc.setRemoteDescription(new RTCSessionDescription(callDoc.offer));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await updateCallDoc(callId, {
        answer: { type: answer.type, sdp: answer.sdp },
        status: 'connected',
      });
      setStatus('connected');

      const unsubIce = subscribeToIceCandidates(callId, 'caller', async (candidateData) => {
        if (!pcRef.current) return;
        if (pcRef.current.currentRemoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidateData)).catch(() => {});
        } else {
          pendingIceRef.current.push(candidateData);
        }
      });
      unsubsRef.current.push(unsubIce);
    } catch (err) {
      setError(err.message || 'Could not access microphone/camera.');
    }
  };

  // Call duration timer
  useEffect(() => {
    if (status !== 'connected') return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  const toggleMute = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (!audioTrack) return;
    audioTrack.enabled = !audioTrack.enabled;
    setMuted(!audioTrack.enabled);
  };

  const toggleCamera = () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (!videoTrack) return;
    videoTrack.enabled = !videoTrack.enabled;
    setCamOff(!videoTrack.enabled);
  };

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-xl flex items-center justify-center p-4">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      <div className="w-full max-w-2xl bg-slate-900/90 border border-white/15 rounded-3xl overflow-hidden shadow-2xl animate-modal-in flex flex-col">
        {/* Main Stage */}
        <div className="relative h-[420px] sm:h-[460px] bg-slate-950 flex flex-col items-center justify-center overflow-hidden">
          {isVideo && (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`absolute inset-0 w-full h-full object-cover ${
                status === 'connected' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {/* Avatar / Status Overlay when ringing or audio-only */}
          {(!isVideo || status !== 'connected') && (
            <div className="relative z-10 flex flex-col items-center text-center px-6">
              <div
                className={`w-28 h-28 rounded-full bg-gradient-to-br ${theme.gradient} p-1 shadow-2xl ${
                  status === 'calling' || status === 'incoming' ? 'animate-pulse' : ''
                }`}
              >
                <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center overflow-hidden text-3xl font-bold text-white">
                  {peer.avatar ? (
                    <img src={peer.avatar} alt={peer.name} className="w-full h-full object-cover" />
                  ) : (
                    peer.name?.[0]?.toUpperCase() || '?'
                  )}
                </div>
              </div>
              <h3 className="text-xl font-bold text-white mt-4">{peer.name}</h3>
              <p className="text-sm text-cyan-300 mt-1 flex items-center gap-1.5">
                {status === 'incoming' && (
                  <>
                    <PhoneIncoming className="w-4 h-4 animate-bounce" />
                    Incoming {isVideo ? 'Video' : 'Voice'} Call...
                  </>
                )}
                {status === 'calling' && 'Ringing...'}
                {status === 'connecting' && (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Connecting...
                  </>
                )}
                {status === 'connected' && formatTimer(elapsed)}
              </p>
              {error && <p className="text-xs text-rose-400 mt-3 max-w-sm">{error}</p>}
            </div>
          )}

          {/* Top Timer Badge during Video Call */}
          {isVideo && status === 'connected' && (
            <div className="absolute top-4 left-4 z-10 px-3 py-1 rounded-full bg-black/50 backdrop-blur-md text-xs font-semibold text-white">
              {peer.name} • {formatTimer(elapsed)}
            </div>
          )}

          {/* Local Picture-in-Picture Video */}
          {isVideo && status !== 'incoming' && (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`absolute bottom-4 right-4 z-10 w-32 h-44 rounded-2xl object-cover border-2 border-white/20 shadow-xl bg-slate-900 ${
                camOff ? 'opacity-20' : 'opacity-100'
              }`}
            />
          )}
        </div>

        {/* Call Controls Bar */}
        <div className="p-5 bg-slate-900 border-t border-white/10 flex items-center justify-center gap-4">
          {status === 'incoming' ? (
            <>
              <button
                onClick={() => handleHangUp('declined')}
                className="px-6 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm flex items-center gap-2 transition cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
                Decline
              </button>
              <button
                onClick={handleAccept}
                className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-500/25"
              >
                <Phone className="w-5 h-5" />
                Accept
              </button>
            </>
          ) : (
            <>
              <button
                onClick={toggleMute}
                title={muted ? 'Unmute Mic' : 'Mute Mic'}
                className={`p-3.5 rounded-2xl transition cursor-pointer ${
                  muted
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideo && (
                <button
                  onClick={toggleCamera}
                  title={camOff ? 'Turn Camera On' : 'Turn Camera Off'}
                  className={`p-3.5 rounded-2xl transition cursor-pointer ${
                    camOff
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
              )}

              <button
                onClick={() => handleHangUp('ended')}
                title="End Call"
                className="px-6 py-3.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm flex items-center gap-2 transition cursor-pointer shadow-lg shadow-rose-500/25"
              >
                <PhoneOff className="w-5 h-5" />
                End
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}