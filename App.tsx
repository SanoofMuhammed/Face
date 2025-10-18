
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { BoundingBox } from './types';
import { detectPeople, getBoundingBoxColor } from './services/geminiService';

const DETECTION_INTERVAL_MS = 1500; // 1.5 seconds

const App: React.FC = () => {
  const [isDetecting, setIsDetecting] = useState<boolean>(false);
  const [detections, setDetections] = useState<BoundingBox[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Fix: Use ReturnType<typeof setInterval> for browser compatibility instead of NodeJS.Timeout.
  const detectionIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const drawDetections = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !detections) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    detections.forEach((person, index) => {
      const [xmin, ymin, xmax, ymax] = person.box;
      const x = xmin * canvas.width;
      const y = ymin * canvas.height;
      const width = (xmax - xmin) * canvas.width;
      const height = (ymax - ymin) * canvas.height;
      
      const color = getBoundingBoxColor(index);

      // Draw bounding box
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, width, height);

      // Draw label background
      ctx.fillStyle = color;
      const label = person.id;
      const textWidth = ctx.measureText(label).width;
      ctx.fillRect(x, y - 25, textWidth + 10, 25);
      
      // Draw label text
      ctx.fillStyle = '#000000';
      ctx.font = '16px sans-serif';
      ctx.fillText(label, x + 5, y - 8);
    });
  }, [detections]);

  useEffect(() => {
    if (isDetecting) {
      drawDetections();
    }
  }, [detections, isDetecting, drawDetections]);

  const captureFrameAndDetect = useCallback(async () => {
    if (!videoRef.current || videoRef.current.readyState < 2) return;
    setIsProcessing(true);

    const video = videoRef.current;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) {
        setIsProcessing(false);
        return;
    }

    ctx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
    const base64Image = tempCanvas.toDataURL('image/jpeg', 0.5).split(',')[1];
    
    if (base64Image) {
        try {
            const result = await detectPeople(base64Image);
            setDetections(result.people);
        } catch (apiError) {
            console.error("API call failed", apiError);
            setError("Failed to get detections from AI.");
        }
    }
    setIsProcessing(false);
  }, []);

  const startDetection = useCallback(() => {
    if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current);
    captureFrameAndDetect(); // Run once immediately
    detectionIntervalRef.current = setInterval(captureFrameAndDetect, DETECTION_INTERVAL_MS);
  }, [captureFrameAndDetect]);

  const stopDetection = useCallback(() => {
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    setDetections([]);
    const canvas = canvasRef.current;
    if(canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0,0, canvas.width, canvas.height);
    }
  }, []);

  const startCamera = async () => {
    setIsInitializing(true);
    setError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      setError("Could not access camera. Please grant permission and try again.");
    } finally {
        setIsInitializing(false);
    }
  };

  const stopCamera = useCallback(() => {
    stream?.getTracks().forEach(track => track.stop());
    setStream(null);
  }, [stream]);

  const handleToggleDetection = () => {
    if (!stream) {
        startCamera();
        return;
    }

    const nextIsDetecting = !isDetecting;
    setIsDetecting(nextIsDetecting);
    if (nextIsDetecting) {
      startDetection();
    } else {
      stopDetection();
    }
  };

  useEffect(() => {
    return () => {
      stopDetection();
      stopCamera();
    };
  }, [stopDetection, stopCamera]);


  const getButtonState = () => {
    if (isInitializing) {
        return { text: "Initializing Camera...", disabled: true, bg: 'bg-gray-500' };
    }
    if (!stream) {
        return { text: "Start Camera", disabled: false, bg: 'bg-blue-600 hover:bg-blue-700' };
    }
    if (isDetecting) {
        return { text: "Stop Detection", disabled: false, bg: 'bg-red-600 hover:bg-red-700' };
    }
    return { text: "Start Detection", disabled: false, bg: 'bg-green-600 hover:bg-green-700' };
  };

  const buttonState = getButtonState();

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center p-4 font-sans">
      <header className="w-full max-w-5xl text-center mb-4">
        <h1 className="text-4xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
          AI People Counter
        </h1>
        <p className="text-gray-400 mt-2">Live person detection and counting using your camera.</p>
      </header>
      
      <main className="w-full max-w-5xl flex-grow flex flex-col items-center">
        <div className="relative w-full aspect-video bg-black rounded-lg shadow-2xl overflow-hidden border-2 border-gray-700 mb-4">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-contain"
            onLoadedData={() => videoRef.current?.play()}
          />
          <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full" />
          {!stream && !isInitializing && (
            <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-70">
              <div className="text-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="mx-auto h-16 w-16 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.55a2 2 0 01.99 1.67V14a2 2 0 01-2 2h-1.5l-4-4-4 4H4a2 2 0 01-2-2v-.33a2 2 0 01.99-1.67L7.5 10m7.5 0l-3.75-3.75M7.5 10l3.75-3.75M12 18v-2" />
                </svg>
                <p className="mt-2 text-lg font-semibold">Camera is off</p>
                <p className="text-sm text-gray-400">Click "Start Camera" to begin</p>
              </div>
            </div>
          )}
        </div>

        {error && (
            <div className="bg-red-900 border border-red-700 text-red-200 px-4 py-2 rounded-md mb-4 w-full text-center">
                {error}
            </div>
        )}

        <div className="bg-gray-800 p-4 rounded-lg shadow-lg w-full flex items-center justify-between">
            <button
                onClick={handleToggleDetection}
                disabled={buttonState.disabled}
                className={`px-6 py-3 text-lg font-semibold rounded-md transition-all duration-300 transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-opacity-50 ${buttonState.bg} ${buttonState.disabled ? 'cursor-not-allowed opacity-60' : ''}`}
            >
                {buttonState.text}
            </button>
            <div className="text-center">
                <p className="text-gray-400 text-sm">PEOPLE DETECTED</p>
                <div className="flex items-baseline justify-center">
                    <span className="text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-green-300 to-blue-400">
                        {isDetecting ? detections.length : '—'}
                    </span>
                    {isProcessing && (
                         <svg className="animate-spin ml-3 h-6 w-6 text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                    )}
                </div>
            </div>
        </div>
      </main>
    </div>
  );
};

export default App;
