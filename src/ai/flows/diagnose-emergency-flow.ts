'use server';
/**
 * @fileoverview An AI flow to diagnose and classify an emergency situation.
 *
 * Exports:
 * - diagnoseEmergency (function): The main function to call the AI flow.
 */

import { ai } from '@/ai/genkit';
import { 
  EmergencyInputSchema, 
  EmergencyDiagnosisSchema, 
  type EmergencyInput, 
  type EmergencyDiagnosis 
} from '@/lib/models';

export async function diagnoseEmergency(input: EmergencyInput): Promise<EmergencyDiagnosis> {
  try {
    return await diagnoseEmergencyFlow(input);
  } catch (error) {
    console.warn('AI Diagnosis failed (possibly quota), using safety fallback:', error);
    // Return a safe, hardcoded fallback to ensure the SOS process never crashes
    return {
      emergencyType: 'Other',
      urgency: 'High',
      isFalseAlarm: false,
      confidenceScore: 0.5,
      advice: 'Stay calm. Help is being notified. Keep your phone near you and stay in a safe area.',
    };
  }
}

const diagnoseEmergencyPrompt = ai.definePrompt({
  name: 'diagnoseEmergencyPrompt',
  input: { schema: EmergencyInputSchema },
  output: { schema: EmergencyDiagnosisSchema },
  prompt: `
    You are an expert emergency response dispatcher. Your task is to analyze incoming SOS signals and provide a structured assessment.

    Analyze the following emergency data:
    - Location: Latitude {{{latitude}}}, Longitude {{{longitude}}}
    - Timestamp: {{{timestamp}}}
    {{#if message}}
    - User Message: "{{{message}}}"
    {{/if}}

    Based on the data, perform the following actions:
    1.  Classify the emergency into one of the following types: Medical, Accident, Assault, Fire, Disaster, Other.
    2.  Determine the urgency level: Low, Medium, High, or Critical.
    3.  Assess if this is likely a false alarm. Consider the message content (or lack thereof). A test message or an empty message with no other context might indicate a false alarm.
    4.  Provide a confidence score (0.0 to 1.0) for your overall assessment.
    5.  Generate a single, concise sentence of immediate, actionable advice for the user. The advice should be practical for someone in a potential crisis.

    Return your analysis in the specified JSON format.
  `,
});

const diagnoseEmergencyFlow = ai.defineFlow(
  {
    name: 'diagnoseEmergencyFlow',
    inputSchema: EmergencyInputSchema,
    outputSchema: EmergencyDiagnosisSchema,
  },
  async (input) => {
    const { output } = await diagnoseEmergencyPrompt(input);
    if (!output) {
      throw new Error('The AI model did not return a valid diagnosis.');
    }
    return output;
  }
);
