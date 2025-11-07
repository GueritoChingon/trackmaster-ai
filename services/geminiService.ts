import { GoogleGenAI, Type, Modality } from "@google/genai";
import type { ChatMessage } from '../types';

const getAIClient = () => {
    if (!process.env.API_KEY) {
        throw new Error("API_KEY environment variable not set");
    }
    return new GoogleGenAI({ apiKey: "AIzaSyBy8Q1ReE7diABrvoRfcE_LsSNwqZZ0oFw" });
};

export const generateSpeech = async (text: string): Promise<string> => {
    const ai = getAIClient();
    const model = 'gemini-2.5-flash-preview-tts';

    // More contextual prompt for a natural, coach-like tone.
    const prompt = `You are a professional sim racing coach narrating a track guide. Say the following with a calm, focused, and encouraging tone, as if speaking to a driver over the radio: "${text}"`;

    const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: prompt }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' }, // A neutral, coach-like voice
                },
            },
        },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        throw new Error('Failed to generate speech audio.');
    }
    return base64Audio;
};

export const generateTrackGuide = async (track: string, car: string, game: string) => {
    const ai = getAIClient();
    const model = 'gemini-2.5-flash';

    const prompt = `
    You are "TrackMaster", an expert sim racing coach. A user wants a detailed, corner-by-corner track guide for the following combination:
    - Game: ${game}
    - Car: ${car}
    - Track: ${track}

    Generate a comprehensive guide. For EVERY corner and EVERY straight section of the track, you MUST provide the following information in a clear, structured format using Markdown:
    1.  **Corner/Section Name:** (e.g., "Turn 1: La Source", "Kemmel Straight")
    2.  **Braking Point:** Describe a precise visual reference for when to start braking. (e.g., "Brake hard just after the 100m board on the left.")
    3.  **Turn-in Point:** Describe the precise visual reference for when to start turning the car into the corner. (e.g., "Turn in as you pass the end of the striped kerbing on the outside.")
    4.  **Mid-Corner (Apex & Trail-braking):** Describe the apex (e.g., "Clip the inside kerb late") and how to manage the brakes through the corner (trail-braking). Specify brake pressure if possible (e.g., "Ease off the brakes from 100% down to about 20% as you approach the apex.").
    5.  **Throttle Application:** Describe when and how to get back on the power. (e.g., "Start applying throttle gently as you pass the apex, and be at full throttle once the car is straight on exit.").
    6.  **Pace Note:** A concise, co-driver style instruction for this section (max 15 words). (e.g., "**Pace Note:** Hard brake at 100 board, late apex, careful on throttle.")

    Structure your response clearly using Markdown headings (###) for each corner. Ensure every part of the track is covered, from the start/finish line back to the start/finish line.
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            tools: [{ googleSearch: {} }],
        },
    });

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    return { text: response.text, sources: groundingChunks };
};

export const generateCarSetup = async (track: string, car: string, game: string) => {
    const ai = getAIClient();
    const model = 'gemini-2.5-flash';

    const prompt = `
    You are "TrackMaster", an expert sim racing engineer. Based on the track ${track} and car ${car} in the game ${game}, generate a recommended baseline car setup.

    Provide setup details for the following components in a clear list format using Markdown:
    - Aerodynamics (Front and Rear Wings)
    - Transmission/Differential (Acceleration and Deceleration)
    - Suspension Geometry (Camber and Toe)
    - Suspension (Springs, Anti-roll bars, Ride Height)
    - Brakes (Brake Pressure and Bias)
    - Tires (Tire Pressures)

    Give a brief explanation for each setting choice.
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            tools: [{ googleSearch: {} }],
        },
    });
    
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    return { text: response.text, sources: groundingChunks };
};

export const chatWithGemini = async (history: ChatMessage[], newMessage: string) => {
    const ai = getAIClient();
    const model = 'gemini-flash-lite-latest';

    const chat = ai.chats.create({
        model,
        history: history.map(msg => ({
            role: msg.sender === 'user' ? 'user' : 'model',
            parts: [{ text: msg.text }],
        }))
    });

    // FIX: The sendMessage method takes an object with a 'message' property, not a plain string.
    const response = await chat.sendMessage({ message: newMessage });
    return response.text;
};

export const analyzeVideoFrame = async (base64Image: string, prompt: string) => {
    const ai = getAIClient();
    const model = 'gemini-2.5-pro';

    const userPrompt = `
    You are "TrackMaster", an expert sim racing coach. Analyze this single frame from a user's lap. The user's prompt is: "${prompt}".

    Based on the image which shows the car's position, the track, and potentially the HUD, provide detailed analysis and advice. Consider things like:
    - Racing line (is it optimal for this corner?)
    - Car positioning (is it too wide, too tight?)
    - Potential for improvement in braking, turn-in, or exit based on this snapshot.

    Provide actionable feedback for the user to improve their lap time.
    `;

    const imagePart = {
        inlineData: {
            mimeType: 'image/jpeg',
            data: base64Image,
        },
    };

    const textPart = {
        text: userPrompt,
    };

    const response = await ai.models.generateContent({
        model,
        contents: { parts: [imagePart, textPart] },
    });

    return response.text;
};