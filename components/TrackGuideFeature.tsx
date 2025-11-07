import React, { useState } from 'react';
import { generateTrackGuide, generateCarSetup } from '../services/geminiService';
import { CarIcon, TrackIcon, GameIcon } from './Icons';
import type { GroundingSource, Corner, CornerDetail } from '../types';
import NarratorPlayer from './TrackVisualization';

/**
 * Parses the raw markdown-like text from the Gemini API into a structured array of objects.
 * This allows for custom rendering instead of using dangerouslySetInnerHTML.
 * @param text The raw text from the API.
 * @returns An array of Corner objects.
 */
const parseGuide = (text: string): Corner[] => {
    if (!text) return [];

    // Split text into blocks for each corner, assuming they start with '###'.
    const cornerBlocks = text.split(/\n(?=###\s)/).filter(block => block.trim());

    return cornerBlocks.map(block => {
        const lines = block.trim().split('\n');
        const name = lines.shift()?.replace(/###\s*/, '').trim() || 'Unnamed Section';
        
        const detailsText = lines.join('\n');
        // Use regex to find all '**Title:** content' pairs. 's' flag allows '.' to match newlines.
        const detailRegex = /\*\*(.*?):\*\*(.*?)(?=\s*\*\*|$)/gs;
        
        const details: CornerDetail[] = [];
        let match;
        while ((match = detailRegex.exec(detailsText)) !== null) {
             if (match[1].toLowerCase().includes('pace note')) continue;
            details.push({
                title: match[1].trim(),
                // Clean up description text
                description: match[2].replace(/^-/, '').replace(/\*/g, '').trim().replace(/\n/g, ' '),
            });
        }

        let paceNote = '';
        const paceNoteRegex = /\*\*(Pace Note|Pace note|pace note):\*\*(.*?)(?=\s*\*\*|$)/s;
        const paceNoteMatch = detailsText.match(paceNoteRegex);
        if (paceNoteMatch && paceNoteMatch[2]) {
            paceNote = paceNoteMatch[2].trim();
        }

        return { name, details, paceNote };
    }).filter(corner => corner.details.length > 0);
};


const TrackGuideFeature: React.FC = () => {
    const [track, setTrack] = useState('Spa-Francorchamps');
    const [car, setCar] = useState('Porsche 911 GT3 R');
    const [game, setGame] = useState('Assetto Corsa Competizione');
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingSetup, setIsLoadingSetup] = useState(false);
    const [parsedGuide, setParsedGuide] = useState<Corner[]>([]);
    const [setup, setSetup] = useState('');
    const [error, setError] = useState('');
    const [guideSources, setGuideSources] = useState<GroundingSource[]>([]);
    const [setupSources, setSetupSources] = useState<GroundingSource[]>([]);

    const handleGenerateGuide = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!track || !car || !game) {
            setError('Please fill in all fields.');
            return;
        }
        setIsLoading(true);
        setError('');
        setParsedGuide([]);
        setSetup('');
        setGuideSources([]);
        setSetupSources([]);

        try {
            const guideResult = await generateTrackGuide(track, car, game);
            setParsedGuide(parseGuide(guideResult.text));
            setGuideSources(guideResult.sources);
        } catch (err) {
            setError('Failed to generate track guide. The AI might not recognize the track, or there was a network issue. Please try again.');
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGenerateSetup = async () => {
        setIsLoadingSetup(true);
        setError('');
        setSetup('');
        setSetupSources([]);
        try {
            const result = await generateCarSetup(track, car, game);
            setSetup(result.text);
            setSetupSources(result.sources);
        } catch (err) {
            setError('Failed to generate car setup. Please try again.');
            console.error(err);
        } finally {
            setIsLoadingSetup(false);
        }
    };

    const SourceList: React.FC<{ sources: GroundingSource[] }> = ({ sources }) => {
        if (!sources || sources.length === 0) return null;
        const webSources = sources.map(s => s.web).filter(Boolean);
        if (webSources.length === 0) return null;

        return (
            <div className="mt-6 p-4 bg-black/20 rounded-lg">
                <h4 className="font-bold text-md text-gray-300 mb-2 font-heading">Sources:</h4>
                <ul className="list-disc list-inside space-y-1">
                    {webSources.map((source, index) => (
                        <li key={index}>
                            <a href={source?.uri} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 underline">
                                {source?.title || source?.uri}
                            </a>
                        </li>
                    ))}
                </ul>
            </div>
        );
    };


    return (
        <div className="w-full max-w-4xl mx-auto">
            <form onSubmit={handleGenerateGuide} className="glassmorphism p-6 rounded-xl shadow-lg mb-8">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    <InputGroup label="Track" icon={<TrackIcon className="w-5 h-5 text-gray-400"/>} value={track} onChange={(e) => setTrack(e.target.value)} />
                    <InputGroup label="Car" icon={<CarIcon className="w-5 h-5 text-gray-400"/>} value={car} onChange={(e) => setCar(e.target.value)} />
                    <InputGroup label="Game" icon={<GameIcon className="w-5 h-5 text-gray-400"/>} value={game} onChange={(e) => setGame(e.target.value)} />
                </div>
                <button type="submit" disabled={isLoading} className="w-full bg-blue-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-blue-700 transition duration-300 disabled:bg-blue-800/50 disabled:cursor-not-allowed flex items-center justify-center font-heading uppercase tracking-wider shadow-lg hover:shadow-glow-blue disabled:shadow-none">
                    {isLoading ? <Spinner /> : 'Generate Track Guide'}
                </button>
            </form>

            {error && <div className="glassmorphism text-red-300 p-4 rounded-lg mb-6">{error}</div>}

            {isLoading && (
                <div className="flex flex-col items-center justify-center text-center p-8 glassmorphism rounded-xl">
                    <Spinner size="lg" />
                    <p className="mt-4 text-lg text-gray-300 animate-pulse font-heading">Generating your personalized track guide...</p>
                    <p className="text-sm text-gray-500">The AI is hitting the apexes for you.</p>
                </div>
            )}

            {parsedGuide.length > 0 && (
                <div className="glassmorphism p-6 rounded-xl shadow-lg">
                    {parsedGuide.some(c => c.paceNote) && <NarratorPlayer guide={parsedGuide} />}
                    <h2 className="text-3xl font-bold mb-6 text-center text-blue-400 font-heading tracking-wide">{track} - {car}</h2>
                    <div className="space-y-6">
                        {parsedGuide.map((corner, index) => (
                             <div key={index} className="bg-black/20 border border-blue-900/50 rounded-xl p-5 shadow-md transition-all hover:border-blue-700 hover:scale-[1.02]">
                                <h3 className="text-xl font-bold text-blue-300 mb-4 font-heading">{corner.name}</h3>
                                {corner.paceNote && <p className="italic text-gray-300 mb-4 pl-4 border-l-2 border-blue-500/50">"{corner.paceNote}"</p>}
                                <div className="space-y-4">
                                    {corner.details.map((detail, dIndex) => (
                                        <div key={dIndex} className="flex items-start">
                                            <span className="text-blue-500 font-bold mr-3 mt-1 text-xl">•</span>
                                            <div>
                                                <h4 className="font-semibold text-gray-100 text-lg leading-tight">{detail.title}</h4>
                                                <p className="text-gray-300">{detail.description}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                    <SourceList sources={guideSources} />
                    {!setup && (
                        <div className="mt-8 pt-6 border-t border-gray-700/50 text-center">
                            <button onClick={handleGenerateSetup} disabled={isLoadingSetup} className="bg-green-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-green-700 transition duration-300 disabled:bg-green-800/50 disabled:cursor-not-allowed flex items-center justify-center mx-auto font-heading uppercase tracking-wider shadow-lg hover:shadow-glow-green disabled:shadow-none">
                                {isLoadingSetup ? <Spinner /> : 'Generate Car Setup'}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {isLoadingSetup && (
                <div className="mt-8 flex flex-col items-center justify-center text-center p-8 glassmorphism rounded-xl">
                    <Spinner size="lg" />
                    <p className="mt-4 text-lg text-gray-300 animate-pulse font-heading">Calculating optimal setup...</p>
                    <p className="text-sm text-gray-500">The AI is in the garage, tweaking your settings.</p>
                </div>
            )}

            {setup && (
                 <div className="mt-8 glassmorphism p-6 rounded-xl shadow-lg max-w-none">
                    <h3 className="text-2xl font-bold mb-4 text-green-400 font-heading">Recommended Car Setup</h3>
                    <div 
                        className="prose prose-invert prose-p:my-1 prose-h4:mb-2 prose-h4:mt-4"
                        dangerouslySetInnerHTML={{ 
                            __html: setup
                                .replace(/\*\*(.*?)\*\*/g, '<h4 class="font-bold text-green-300 font-heading">$1</h4>')
                                .replace(/^- /gm, '<div class="flex items-start"><span class="text-green-400 mr-2 mt-1">•</span><span>')
                                .replace(/\n/g, '</span></div>')
                        }}
                    ></div>
                     <SourceList sources={setupSources} />
                </div>
            )}
        </div>
    );
};

const InputGroup: React.FC<{ label: string, icon: React.ReactNode, value: string, onChange: React.ChangeEventHandler<HTMLInputElement>}> = ({ label, icon, value, onChange }) => (
    <div>
        <label className="block text-sm font-medium text-gray-400 mb-2 font-heading uppercase tracking-wider">{label}</label>
        <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3">{icon}</span>
            <input 
                type="text" 
                value={value}
                onChange={onChange}
                className="w-full bg-black/30 border border-gray-700/50 rounded-lg py-2 pl-10 pr-4 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition placeholder:text-gray-500"
                placeholder={`Enter ${label.toLowerCase()}...`}
            />
        </div>
    </div>
);

const Spinner: React.FC<{ size?: 'sm' | 'lg'}> = ({ size = 'sm' }) => (
    <div className={`animate-spin rounded-full border-t-2 border-b-2 border-white ${size === 'sm' ? 'w-5 h-5' : 'w-8 h-8'}`}></div>
);


export default TrackGuideFeature;