import React from 'react';
import { AppFeature } from '../types';
import { GuideIcon, VideoIcon, MicIcon } from './Icons';

interface FeatureTabsProps {
  activeFeature: AppFeature;
  setActiveFeature: (feature: AppFeature) => void;
}

const FeatureTabs: React.FC<FeatureTabsProps> = ({ activeFeature, setActiveFeature }) => {
  const tabs = [
    { id: AppFeature.TrackGuide, label: 'Track Guide', icon: <GuideIcon className="w-5 h-5 mr-2" /> },
    { id: AppFeature.VideoAnalysis, label: 'Video Analysis', icon: <VideoIcon className="w-5 h-5 mr-2" /> },
    { id: AppFeature.VoiceAssistant, label: 'Voice Assistant', icon: <MicIcon className="w-5 h-5 mr-2" /> },
  ];

  return (
    <div className="flex justify-center mb-8 border-b border-gray-700/50">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => setActiveFeature(tab.id)}
          className={`flex items-center justify-center px-4 py-3 -mb-px text-sm font-heading uppercase tracking-wider transition-all duration-300 ease-in-out border-b-2
            ${
              activeFeature === tab.id
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-gray-400 hover:text-white hover:border-gray-500/50'
            }
          `}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
};

export default FeatureTabs;