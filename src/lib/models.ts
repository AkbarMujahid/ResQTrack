
import { z } from "zod";
import type { Timestamp } from "firebase/firestore";

export interface UserProfile {
    id: string;
    firebaseUserId: string;
    name: string;
    email: string;
    phoneNumber?: string;
    photoUrl?: string;
    createdAt: Timestamp;
    role: 'user' | 'responder' | 'admin';
    referralCode?: string;
    lastStatus?: {
        batteryLevel: number;
        latitude: number;
        longitude: number;
        updatedAt: any;
    };
    safetySettings?: {
        fallDetection: boolean;
        crashDetection: boolean;
        shakeToSos: boolean;
        lowBatterySos: boolean;
        lockScreenActivation: boolean;
        voiceActivation: boolean;
    };
}

export interface TrustedContact {
    id: string;
    name: string;
    phone: string;
    email: string;
    photoUrl?: string;
}

export interface Guardian {
    id: string;
    guardianUserId: string;
    name: string;
    email: string;
    connectedAt: any;
}

export interface MonitoredUser {
    id: string;
    userId: string;
    name: string;
    email: string;
    connectedAt: any;
}

export const EmergencyInputSchema = z.object({
  latitude: z.number().describe('The latitude of the emergency event location.'),
  longitude: z.number().describe('The longitude of the emergency event location.'),
  timestamp: z.string().datetime().describe('The UTC timestamp of when the emergency was triggered.'),
  message: z.string().optional().describe('An optional message from the user describing the situation.'),
});
export type EmergencyInput = z.infer<typeof EmergencyInputSchema>;


export const EmergencyDiagnosisSchema = z.object({
  emergencyType: z.enum(['Medical', 'Accident', 'Assault', 'Fire', 'Disaster', 'Other'])
    .describe('The classified type of the emergency.'),
  urgency: z.enum(['Low', 'Medium', 'High', 'Critical'])
    .describe('The assessed urgency level of the situation.'),
  isFalseAlarm: z.boolean()
    .describe('Whether the situation is likely a false alarm.'),
  confidenceScore: z.number().min(0).max(1)
    .describe('The AI\'s confidence in its analysis, from 0.0 to 1.0.'),
  advice: z.string()
    .describe('Actionable advice for the user based on the emergency type and situation.'),
});
export type EmergencyDiagnosis = z.infer<typeof EmergencyDiagnosisSchema>;

export const VoiceAssistantOutputSchema = z.object({
  title: z.string().describe('A clear title for the emergency situation.'),
  reassurance: z.string().describe('A calming, supportive message for the user. MUST start with something like "Stay calm, help is on the way."'),
  steps: z.array(z.string()).describe('A list of immediate, structured safety steps.'),
  severity: z.enum(['Low', 'Medium', 'High', 'Critical']).describe('The urgency level of the situation.'),
  emergencyType: z.string().describe('The category of the emergency (e.g., Fire, Medical, Rescue).'),
  imageUrl: z.string().optional().describe('A data URL of a generated illustration for this scenario.'),
});
export type VoiceAssistantOutput = z.infer<typeof VoiceAssistantOutputSchema>;

export interface EmergencyEvent {
    id: string;
    timestamp: string; // ISO 8601 format
    latitude: number;
    longitude: number;
    status: 'active' | 'resolved';
    message?: string;
    mediaUrl?: string;
    aiAnalysis?: EmergencyDiagnosis;
    triggerType?: 'manual' | 'voice' | 'fall' | 'crash' | 'battery' | 'shake';
    detectedPhrase?: string;
}

export interface SafetyGuide {
    id: string;
    title: string;
    description?: string;
    category: string;
    severity: 'Info' | 'Warning' | 'Critical';
    steps: string[];
    keywords: string[];
    youtubeId?: string;
    icon?: string;
}

export const SearchMatchSchema = z.object({
    relevantKeywords: z.array(z.string()).describe('Keywords extracted from the user panic query.'),
    category: z.string().describe('The primary safety category this query falls into.'),
    urgencyLevel: z.enum(['Low', 'Medium', 'High', 'Critical']).describe('The implied urgency of the request.'),
});
export type SearchMatch = z.infer<typeof SearchMatchSchema>;
