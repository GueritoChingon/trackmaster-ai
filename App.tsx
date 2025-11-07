import React, { useState } from 'react';
import { AppFeature } from './types';
import FeatureTabs from './components/FeatureTabs';
import TrackGuideFeature from './components/TrackGuideFeature';
import VideoAnalysisFeature from './components/VideoAnalysisFeature';
import VoiceAssistantFeature from './components/VoiceAssistantFeature';
import ChatBot from './components/ChatBot';

function App() {
  const [activeFeature, setActiveFeature] = useState<AppFeature>(AppFeature.TrackGuide);

  const renderFeature = () => {
    switch (activeFeature) {
      case AppFeature.TrackGuide:
        return <TrackGuideFeature />;
      case AppFeature.VideoAnalysis:
        return <VideoAnalysisFeature />;
      case AppFeature.VoiceAssistant:
        return <VoiceAssistantFeature />;
      default:
        return <TrackGuideFeature />;
    }
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 md:p-8">
      <div className="container mx-auto">
        <header className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 font-heading tracking-widest uppercase">
            TrackMaster AI
          </h1>
          <p className="mt-2 text-lg text-gray-400">Your Personal AI Sim Racing Coach</p>
        </header>

        <main>
          <FeatureTabs activeFeature={activeFeature} setActiveFeature={setActiveFeature} />
          <div className="mt-8">
            {renderFeature()}
          </div>
        </main>
        
        <ChatBot />

      </div>
    </div>
  );
}

export default App;