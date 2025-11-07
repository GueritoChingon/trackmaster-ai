import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { Corner } from '../types';
import { SpeakerOnIcon, SpeakerOffIcon, PlayIcon, PauseIcon } from './Icons';
import { generateSpeech } from '../services/geminiService';

// Audio Decoding Utilities
function decode(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
}
async function decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number): Promise<AudioBuffer> {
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

interface NarrationItem {
    key: string;
    textToSpeak: string;
    displayName: string;
}

interface NarratorPlayerProps {
    guide: Corner[];
}

const NarratorPlayer: React.FC<NarratorPlayerProps> = ({ guide }) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [audioClips, setAudioClips] = useState<Record<string, AudioBuffer>>({});
    const [isAudioLoading, setIsAudioLoading] = useState(true);
    const [currentItemIndex, setCurrentItemIndex] = useState(0);
    const [playbackRate, setPlaybackRate] = useState(1.0);
    const playbackRates = useMemo(() => [1.0, 0.75, 0.5], []);


    const audioContextRef = useRef<AudioContext | null>(null);
    const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
    const gainNodeRef = useRef<GainNode | null>(null);
    const timeoutRef = useRef<number>();

    const narrationPlaylist = useMemo((): NarrationItem[] => {
        const cornersWithPaceNotes = guide.filter(c => c.paceNote);
        if (cornersWithPaceNotes.length === 0) return [];

        const intro: NarrationItem = { key: '__intro', textToSpeak: "Let's begin the lap guide.", displayName: 'Starting Lap...' };
        const cornerItems: NarrationItem[] = cornersWithPaceNotes.map(c => ({
            key: c.name,
            textToSpeak: c.paceNote,
            displayName: c.name,
        }));
        const outro: NarrationItem = { key: '__outro', textToSpeak: "And that completes the lap.", displayName: 'Lap Complete!' };
        
        return [intro, ...cornerItems, outro];
    }, [guide]);

    // Cleanup function
    const cleanup = useCallback(() => {
        clearTimeout(timeoutRef.current);
        if (currentSourceRef.current) {
            try {
                // FIX: The stop() method on an AudioBufferSourceNode requires an argument in some older browsers.
                // Passing 0 stops the playback immediately and ensures compatibility.
                currentSourceRef.current.stop(0);
            } catch (e) {
                // Ignore errors from stopping already-stopped sources
            }
            currentSourceRef.current.disconnect();
            currentSourceRef.current = null;
        }
    }, []);

    // Initialize AudioContext
    useEffect(() => {
        const context = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        audioContextRef.current = context;
        gainNodeRef.current = context.createGain();
        gainNodeRef.current.connect(context.destination);
        
        return () => {
            cleanup();
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                audioContextRef.current.close();
            }
        };
    }, [cleanup]);
    
    // Mute/Unmute logic
    useEffect(() => {
        if (gainNodeRef.current) {
            gainNodeRef.current.gain.setValueAtTime(isMuted ? 0 : 1, audioContextRef.current?.currentTime || 0);
        }
    }, [isMuted]);

    // Generate Audio Clips
    useEffect(() => {
        let isCancelled = false;
        if (narrationPlaylist.length === 0) {
            setIsAudioLoading(false);
            return;
        };
        
        const generateAllAudio = async () => {
            setIsAudioLoading(true);
            setAudioClips({}); // Reset clips
            try {
                const audioPromises = narrationPlaylist.map(async (item) => {
                    const base64Audio = await generateSpeech(item.textToSpeak);
                    if (isCancelled) return null;
                    const decoded = decode(base64Audio);
                    if (audioContextRef.current) {
                        const buffer = await decodeAudioData(decoded, audioContextRef.current, 24000, 1);
                        return { key: item.key, buffer };
                    }
                    return null;
                });

                const results = await Promise.all(audioPromises);
                if (!isCancelled) {
                    const clips: Record<string, AudioBuffer> = {};
                    results.forEach(result => {
                        if (result) clips[result.key] = result.buffer;
                    });
                    setAudioClips(clips);
                }
            } catch (error) {
                console.error("Failed to generate audio for narrator:", error);
            } finally {
                if (!isCancelled) {
                    setIsAudioLoading(false);
                }
            }
        };

        generateAllAudio();
        return () => { isCancelled = true; };
    }, [narrationPlaylist]);

    const playNarrationItem = useCallback((index: number) => {
        cleanup(); // Clean up previous source before playing new one

        if (index >= narrationPlaylist.length || !audioContextRef.current || !gainNodeRef.current) {
            setIsPlaying(false);
            setCurrentItemIndex(0); // Reset for next play
            return;
        }

        const item = narrationPlaylist[index];
        const audioBuffer = audioClips[item.key];

        if (audioBuffer) {
            setCurrentItemIndex(index);
            const source = audioContextRef.current.createBufferSource();
            source.buffer = audioBuffer;
            source.playbackRate.value = playbackRate;
            source.connect(gainNodeRef.current);
            source.start();
            currentSourceRef.current = source;

            source.onended = () => {
                const isLastItem = index === narrationPlaylist.length - 1;
                if (isLastItem) {
                    setIsPlaying(false);
                    setCurrentItemIndex(0);
                    return;
                }
                // Pause between clips for a more natural feel
                timeoutRef.current = window.setTimeout(() => {
                    playNarrationItem(index + 1);
                }, 1000); // 1-second pause between notes
            };
        } else {
            // Skip item if audio is missing and try the next one
            timeoutRef.current = window.setTimeout(() => {
                playNarrationItem(index + 1);
            }, 100);
        }
    }, [audioClips, narrationPlaylist, cleanup, playbackRate]);

    const handlePlayPause = () => {
        if (audioContextRef.current?.state === 'suspended') {
            audioContextRef.current.resume();
        }

        if (isPlaying) {
            cleanup();
        } else {
            playNarrationItem(currentItemIndex);
        }
        setIsPlaying(!isPlaying);
    };

    const handleTogglePlaybackRate = () => {
        const currentIndex = playbackRates.indexOf(playbackRate);
        const nextIndex = (currentIndex + 1) % playbackRates.length;
        setPlaybackRate(playbackRates[nextIndex]);
    };

    if (narrationPlaylist.length <= 2) { // Only intro/outro, no pace notes
        return null;
    }

    if (isAudioLoading) {
        return (
            <div className="w-full p-4 bg-black/20 rounded-xl mb-6 flex items-center justify-center border border-blue-900/50">
                <div className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin mr-3"></div>
                <span className="font-heading text-blue-300">Generating Co-Driver Audio...</span>
            </div>
        );
    }
    
    const currentItem = narrationPlaylist[currentItemIndex];
    const currentDisplayName = isPlaying ? (currentItem?.displayName || "Finishing lap...") : "Ready to start";

    return (
        <div className="w-full p-4 bg-black/20 rounded-xl mb-6 flex items-center justify-between border border-blue-900/50">
            <div className="flex items-center min-w-0">
                <button 
                    onClick={handlePlayPause}
                    disabled={isAudioLoading || Object.keys(audioClips).length === 0}
                    className="bg-blue-600 text-white w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 hover:bg-blue-700 transition disabled:bg-blue-800/50 disabled:cursor-not-allowed mr-4"
                    aria-label={isPlaying ? 'Pause narration' : 'Play narration'}
                >
                    {isPlaying ? <PauseIcon className="w-6 h-6" /> : <PlayIcon className="w-6 h-6" />}
                </button>
                <div className="min-w-0">
                    <p className="text-sm text-gray-400 font-heading uppercase tracking-wider">Narrated Lap Guide</p>
                    <p className="text-lg text-white font-semibold truncate" title={currentDisplayName}>{currentDisplayName}</p>
                </div>
            </div>
            <div className="flex items-center space-x-2 flex-shrink-0">
                {isPlaying && <p className="text-sm text-gray-400 font-mono">{currentItemIndex + 1}/{narrationPlaylist.length}</p>}
                 <button 
                    onClick={handleTogglePlaybackRate}
                    className="w-16 h-10 flex items-center justify-center bg-black/30 text-gray-300 rounded-md hover:bg-black/50 transition-colors font-mono text-sm"
                    aria-label={`Change playback speed. Current speed: ${playbackRate}x`}
                 >
                    {playbackRate.toFixed(2).replace('.00', '')}x
                 </button>
                 <button 
                    onClick={() => setIsMuted(prev => !prev)} 
                    className="p-2 text-gray-300 hover:text-white transition-colors"
                    aria-label={isMuted ? "Unmute" : "Mute"}
                >
                    {isMuted ? <SpeakerOffIcon className="w-6 h-6" /> : <SpeakerOnIcon className="w-6 h-6" />}
                </button>
            </div>
        </div>
    );
};

export default NarratorPlayer;
