import React, { useState, useRef } from 'react';
import { analyzeVideoFrame } from '../services/geminiService';

const VideoAnalysisFeature: React.FC = () => {
    const [videoSrc, setVideoSrc] = useState<string | null>(null);
    const [prompt, setPrompt] = useState('Analyze my racing line and suggest improvements.');
    const [analysis, setAnalysis] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            setVideoSrc(URL.createObjectURL(file));
            setAnalysis('');
            setError('');
        }
    };

    const handleAnalyze = async () => {
        if (!videoRef.current || !canvasRef.current) {
            setError("Video or canvas element not ready.");
            return;
        }

        setIsLoading(true);
        setError('');
        setAnalysis('');

        try {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error("Could not get canvas context");
            }
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            const base64Image = canvas.toDataURL('image/jpeg').split(',')[1];
            
            const result = await analyzeVideoFrame(base64Image, prompt);
            setAnalysis(result);
        } catch (err) {
            setError('Failed to analyze video frame. Please try again.');
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="w-full max-w-4xl mx-auto">
            <div className="glassmorphism p-6 rounded-xl shadow-lg">
                <h2 className="text-xl font-bold mb-4 text-blue-400 font-heading">Video Lap Analysis</h2>
                <p className="text-gray-400 mb-4">Upload a video of your lap, pause at a specific corner, and get AI analysis.</p>

                <div className="mb-4">
                    <label htmlFor="video-upload" className="block text-sm font-medium text-gray-400 mb-2 font-heading uppercase tracking-wider">Upload Video</label>
                    <input id="video-upload" type="file" accept="video/*" onChange={handleFileChange} className="block w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 file:cursor-pointer file:font-heading file:uppercase file:tracking-wider"/>
                </div>

                {videoSrc && (
                    <div className="mb-4">
                        <video ref={videoRef} src={videoSrc} controls className="w-full rounded-lg" />
                        <canvas ref={canvasRef} className="hidden" />
                    </div>
                )}
                
                <div className="mb-4">
                    <label htmlFor="prompt" className="block text-sm font-medium text-gray-400 mb-2 font-heading uppercase tracking-wider">Analysis Prompt</label>
                    <textarea 
                        id="prompt"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        className="w-full bg-black/30 border border-gray-700/50 rounded-lg py-2 px-4 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                        rows={3}
                    />
                </div>

                <button onClick={handleAnalyze} disabled={isLoading || !videoSrc} className="w-full bg-blue-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-blue-700 transition duration-300 disabled:bg-blue-800/50 disabled:cursor-not-allowed flex items-center justify-center font-heading uppercase tracking-wider shadow-lg hover:shadow-glow-blue disabled:shadow-none">
                    {isLoading ? <Spinner /> : 'Analyze Current Frame'}
                </button>
            </div>

            {error && <div className="mt-6 glassmorphism text-red-300 p-4 rounded-lg">{error}</div>}

            {isLoading && (
                <div className="mt-6 flex flex-col items-center justify-center text-center p-8 glassmorphism rounded-xl">
                    <Spinner size="lg" />
                    <p className="mt-4 text-lg text-gray-300 animate-pulse font-heading">Analyzing your performance...</p>
                    <p className="text-sm text-gray-500">The AI is reviewing the telemetry.</p>
                </div>
            )}
            
            {analysis && (
                <div className="mt-6 glassmorphism p-6 rounded-xl shadow-lg prose prose-invert max-w-none">
                    <h3 className="text-2xl font-bold mb-4 text-green-400 font-heading">AI Analysis</h3>
                    <div dangerouslySetInnerHTML={{ __html: analysis.replace(/\n/g, '<br />') }}></div>
                </div>
            )}
        </div>
    );
};

const Spinner: React.FC<{ size?: 'sm' | 'lg'}> = ({ size = 'sm' }) => (
    <div className={`animate-spin rounded-full border-t-2 border-b-2 border-white ${size === 'sm' ? 'w-5 h-5' : 'w-8 h-8'}`}></div>
);

export default VideoAnalysisFeature;