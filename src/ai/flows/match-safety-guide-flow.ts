'use server';
/**
 * @fileoverview An AI flow to match a user's emergency query to safety guide keywords.
 *
 * Exports:
 * - matchSafetyGuide (function): The main function to interpret a panic query.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { SearchMatchSchema, type SearchMatch } from '@/lib/models';

export async function matchSafetyGuide(query: string): Promise<SearchMatch> {
  try {
    return await matchSafetyGuideFlow(query);
  } catch (error) {
    console.warn('Safety guide matching failed, using fallback keywords:', error);
    return {
      relevantKeywords: ['safety', 'emergency', 'help', 'first aid'],
      category: 'Personal Safety',
      urgencyLevel: 'Medium',
    };
  }
}

const matchPrompt = ai.definePrompt({
  name: 'matchSafetyGuidePrompt',
  input: { schema: z.string() },
  output: { schema: SearchMatchSchema },
  prompt: `
    You are an emergency dispatcher intelligence unit. A user has provided a potentially panic-stricken query: "{{{this}}}"

    Your goal is to extract structured search parameters to find the most relevant "Safety Guide" from a database.

    1. Extract exactly 3-5 high-impact keywords (e.g., if query is "house fire", keywords: fire, building, smoke, exit).
    2. Classify the situation into one of these categories: "Natural Disasters", "Personal Safety", "Medical Emergencies", "Travel Emergencies", "Crime", "Accidents".
    3. Determine the urgency of the query.

    Be fast and accurate. If the query is vague, focus on broad safety terms.
  `,
});

const matchSafetyGuideFlow = ai.defineFlow(
  {
    name: 'matchSafetyGuideFlow',
    inputSchema: z.string(),
    outputSchema: SearchMatchSchema,
  },
  async (input) => {
    const { output } = await matchPrompt(input);
    if (!output) {
      throw new Error('AI failed to interpret the query.');
    }
    return output;
  }
);
