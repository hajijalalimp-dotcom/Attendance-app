
import React, { useRef, useEffect, useState, useCallback } from 'react';

interface CameraProps {
  onCapture: (base64: string) => void;
  onCancel: () => void;
}

const Camera: React.FC<CameraProps> = ({ onCapture, onCancel }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const startCamera = async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user', width: 640, height: 480 } 
        });
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.onloadedmetadata = () => {
            setIsReady(true);
          };
        }
      } catch (err) {
        console.error("Camera error:", err);
        alert("Camera access required for Greensland Attendance. Please allow permissions.");
        onCancel();
      }
    };
    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const capture = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const context = canvasRef.current.getContext('2d');
    if (!context) return;

    canvasRef.current.width = videoRef.current.videoWidth;
    canvasRef.current.height = videoRef.current.videoHeight;
    context.drawImage(videoRef.current, 0, 0);
    
    const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.8);
    onCapture(dataUrl);
  }, [onCapture]);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#08102b] p-4">
      <div className="relative w-full max-w-md aspect-[3/4] overflow-hidden rounded-3xl border-2 border-[#fbb034]/30 bg-black shadow-2xl">
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          className="h-full w-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />
        
        {!isReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#08102b]">
             <div className="h-10 w-10 border-2 border-[#fbb034] border-t-transparent animate-spin rounded-full"></div>
          </div>
        )}

        {/* Framing Guide */}
        <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none">
          <div className="h-full w-full border-2 border-[#fbb034]/40 rounded-[20px] relative">
             <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-[#fbb034]"></div>
             <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-[#fbb034]"></div>
             <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-[#fbb034]"></div>
             <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-[#fbb034]"></div>
          </div>
        </div>

        <div className="absolute bottom-8 left-0 right-0 flex justify-center space-x-12 px-8">
          <button 
            onClick={onCancel}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/20 text-rose-500 border border-rose-500/30 hover:bg-rose-500 hover:text-white transition-all"
          >
             <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          
          <button 
            onClick={capture}
            disabled={!isReady}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fbb034] text-[#08102b] shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
          >
            <div className="h-10 w-10 rounded-full border-2 border-[#08102b]/20" />
          </button>
        </div>

        <div className="absolute top-6 left-0 right-0 flex justify-center">
          <p className="rounded-lg bg-[#08102b]/80 px-4 py-2 text-[10px] font-black text-[#fbb034] uppercase tracking-widest backdrop-blur-md border border-[#fbb034]/20">
            Scanning Face...
          </p>
        </div>
      </div>
    </div>
  );
};

export default Camera;
