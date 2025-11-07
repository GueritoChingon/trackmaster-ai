import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob as GenAI_Blob } from '@google/genai';
import { MicIcon } from './Icons';

// Audio Encoding/Decoding utilities
function encode(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function decode(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
}

async function decodeAudioData(
    // FIX: Corrected typo from Uint8_tArray to Uint8Array.
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number,
    numChannels: number
): Promise<AudioBuffer> {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
        const channelData = buffer.getChannelData(channel);
        for (let i = 0; i < frameCount; i++) {
            channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
        }
    }
    return buffer;
}

// FIX: Added createBlob function as per API guidelines for creating audio blobs.
function createBlob(data: Float32Array): GenAI_Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}


const VoiceAssistantFeature: React.FC = () => {
    const [isSessionActive, setIsSessionActive] = useState(false);
    const [transcript, setTranscript] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const sessionPromiseRef = useRef<Promise<any> | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const inputAudioContextRef = useRef<AudioContext | null>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const mediaStreamSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

    const stopSession = useCallback(() => {
        if (sessionPromiseRef.current) {
            sessionPromiseRef.current.then(session => session.close());
            sessionPromiseRef.current = null;
        }

        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        
        if (scriptProcessorRef.current) {
            scriptProcessorRef.current.disconnect();
            scriptProcessorRef.current = null;
        }
        
        if (mediaStreamSourceRef.current) {
            mediaStreamSourceRef.current.disconnect();
            mediaStreamSourceRef.current = null;
        }

        if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
            inputAudioContextRef.current.close();
            inputAudioContextRef.current = null;
        }
        if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
            outputAudioContextRef.current.close();
            outputAudioContextRef.current = null;
        }

        setIsSessionActive(false);
    }, []);
    
    useEffect(() => {
        return () => {
            stopSession();
        };
    }, [stopSession]);
    
    const startSession = async () => {
        if (isSessionActive) return;
        setError(null);
        setTranscript([]);

        try {
            if (!process.env.API_KEY) {
                throw new Error("API key not configured.");
            }
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            
            streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            
            let nextStartTime = 0;
            const sources = new Set<AudioBufferSourceNode>();
            
            let currentInputTranscription = '';
            let currentOutputTranscription = '';

            sessionPromiseRef.current = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
                    systemInstruction: 'You are a professional race engineer. Address the driver directly. Provide clear, concise, and technical advice using common racing terminology. For example, "Focus on your exit at turn 5, you\'re losing time there." or "Watch your temps, the fronts are getting hot."',
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                },
                callbacks: {
                    onopen: () => {
                        setIsSessionActive(true);
                        const source = inputAudioContextRef.current!.createMediaStreamSource(streamRef.current!);
                        mediaStreamSourceRef.current = source;

                        const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
                        scriptProcessorRef.current = scriptProcessor;

                        scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const pcmBlob = createBlob(inputData);
                            sessionPromiseRef.current.then(session => {
                                session.sendRealtimeInput({ media: pcmBlob });
                            });
                        };
                        source.connect(scriptProcessor);
                        scriptProcessor.connect(inputAudioContextRef.current!.destination);
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
                        if (base64Audio) {
                            nextStartTime = Math.max(nextStartTime, outputAudioContextRef.current!.currentTime);
                            const audioBuffer = await decodeAudioData(decode(base64Audio), outputAudioContextRef.current!, 24000, 1);
                            const sourceNode = outputAudioContextRef.current!.createBufferSource();
                            sourceNode.buffer = audioBuffer;
                            sourceNode.connect(outputAudioContextRef.current!.destination);
                            sourceNode.addEventListener('ended', () => sources.delete(sourceNode));
                            sourceNode.start(nextStartTime);
                            nextStartTime += audioBuffer.duration;
                            sources.add(sourceNode);
                        }
                        
                        if (message.serverContent?.interrupted) {
                            for (const source of sources.values()) {
                                // FIX: Pass 0 to stop() for compatibility with older browsers that require an argument.
                                source.stop(0);
                                sources.delete(source);
                            }
                            nextStartTime = 0;
                        }

                        if (message.serverContent?.outputTranscription) {
                            currentOutputTranscription += message.serverContent.outputTranscription.text;
                        }
                        if (message.serverContent?.inputTranscription) {
                             currentInputTranscription += message.serverContent.inputTranscription.text;
                        }
                        if(message.serverContent?.turnComplete) {
                            const finalInput = currentInputTranscription.trim();
                            const finalOutput = currentOutputTranscription.trim();
                             if (finalInput) setTranscript(prev => [...prev, `You: ${finalInput}`]);
                             if (finalOutput) setTranscript(prev => [...prev, `AI: ${finalOutput}`]);
                             currentInputTranscription = '';
                             currentOutputTranscription = '';
                        }
                    },
                    onclose: () => stopSession(),
                    onerror: (e) => {
                        console.error('Session error:', e);
                        setError('A session error occurred. Please try again.');
                        stopSession();
                    },
                },
            });
        } catch (err) {
            console.error(err);
            setError('Failed to start session. Please check microphone permissions and API key.');
            stopSession();
        }
    };
    

    return (
        <div className="w-full max-w-2xl mx-auto flex flex-col items-center">
            <div className="w-full glassmorphism p-6 rounded-xl shadow-lg">
                <h2 className="text-xl font-bold mb-2 text-center text-blue-400 font-heading">Voice Assistant</h2>
                <p className="text-gray-400 mb-6 text-center">Talk to your AI race engineer in real-time.</p>
                
                <div className="flex justify-center mb-6">
                    <button 
                        onClick={isSessionActive ? stopSession : startSession}
                        className={`w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 border-4
                            ${isSessionActive 
                                ? 'bg-red-500/50 border-red-400 shadow-[0_0_20px_theme(colors.red.500)] animate-pulse' 
                                : 'bg-green-500/50 border-green-400 hover:shadow-[0_0_20px_theme(colors.green.500)]'}`}
                    >
                        <MicIcon className="w-10 h-10 text-white" />
                    </button>
                </div>

                <div className="h-48 bg-black/30 rounded-lg p-4 overflow-y-auto border border-gray-700/50">
                    {transcript.length > 0 ? (
                        transcript.map((line, index) => (
                            <p key={index} className={`mb-2 ${line.startsWith('You:') ? 'text-gray-300' : 'text-blue-300 font-semibold'}`}>
                                <span className={line.startsWith('AI:') ? 'font-heading' : ''}>{line.startsWith('You:') ? 'YOU' : 'AI'}: </span>
                                {line.substring(line.indexOf(':') + 2)}
                            </p>
                        ))
                    ) : (
                        <p className="text-gray-500 text-center mt-16">
                            {isSessionActive ? 'Listening...' : 'Press the mic to start.'}
                        </p>
                    )}
                </div>

                {error && <div className="mt-4 glassmorphism text-red-300 p-3 rounded-lg text-sm">{error}</div>}
            </div>
        </div>
    );
};

export default VoiceAssistantFeature;