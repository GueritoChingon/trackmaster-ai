
export interface ChatMessage {
  sender: 'user' | 'bot';
  text: string;
}

export enum AppFeature {
  TrackGuide = 'TrackGuide',
  VideoAnalysis = 'VideoAnalysis',
  VoiceAssistant = 'VoiceAssistant',
}

export interface GroundingSource {
  web?: {
    uri: string;
    title: string;
  };
}

export interface CornerDetail {
    title: string;
    description: string;
}

export interface Corner {
    name: string;
    details: CornerDetail[];
    paceNote: string;
}