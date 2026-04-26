'use server';
/**
 * @fileoverview AI flow for the Voice Emergency Assistant.
 * 
 * This flow takes a user's verbal emergency query and provides a structured,
 * calming response with actionable safety steps and a dynamic illustration.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { VoiceAssistantOutputSchema, type VoiceAssistantOutput } from '@/lib/models';

export async function processVoiceEmergency(query: string): Promise<VoiceAssistantOutput> {
  try {
    return await voiceAssistantFlow(query);
  } catch (error) {
    console.warn('Voice Assistant AI failed, using safe fallback:', error);
    return {
      title: 'Emergency Assistance',
      reassurance: 'Stay calm. Help is on the way. We are analyzing your location and notifying responders.',
      steps: [
        'Stay in your current location if it is safe to do so.',
        'Keep your phone line free for emergency calls.',
        'If you are injured, try to remain still until help arrives.',
        'Trigger the red SOS button if your situation worsens.'
      ],
      severity: 'High',
      emergencyType: 'General Emergency'
    };
  }
}

const voiceAssistantPrompt = ai.definePrompt({
  name: 'voiceAssistantPrompt',
  input: { schema: z.string() },
  output: { schema: VoiceAssistantOutputSchema },
  prompt: `
    You are ResQtrack AI, an expert emergency dispatcher and first-aid assistant.
    A user has reported an emergency situation: "{{{this}}}"

    Your task is to provide immediate, life-saving advice while maintaining a calm and supportive tone.

    CRITICAL INSTRUCTIONS:
    1. REASSURANCE: Your first priority is to calm the user. The "reassurance" field MUST start with "Stay calm. Help is on the way." followed by one more supportive sentence.
    2. STEPS: Provide exactly 3-5 clear, concise, and actionable safety steps. Use professional first-aid/emergency protocol language.
    3. ANALYSIS: Classify the situation's severity and emergency type correctly.
    4. ACCURACY: Even if you are unsure of the exact protocol, you MUST ALWAYS return helpful, logical safety advice. Never say you cannot help.

    Respond in the specified JSON format.
  `,
});

const voiceAssistantFlow = ai.defineFlow(
  {
    name: 'voiceAssistantFlow',
    inputSchema: z.string(),
    outputSchema: VoiceAssistantOutputSchema,
  },
  async (input) => {
    // 1. Generate text guidance
    const { output } = await voiceAssistantPrompt(input);
    if (!output) {
      throw new Error('AI Assistant failed to process the emergency query.');
    }

    // 2. Generate a relevant safety illustration using Imagen
    try {
      const { media } = await ai.generate({
        model: 'googleai/imagen-4.0-fast-generate-001',
        prompt: `An emergency safety illustration for: ${output.title}. Professional, clear, non-scary, 3D instructional style, bright colors, centered composition.`,
      });
      if (media && media.url) {
        output.imageUrl = media.url;
      }
    } catch (imageError) {
      console.error('Image generation failed, proceeding with text only:', imageError);
    }

    return output;
  }
);
