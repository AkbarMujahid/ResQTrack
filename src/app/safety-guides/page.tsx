
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { AppLayout } from "@/components/app-layout";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { 
  Car, Activity, Flame, HeartPulse, Search, Mic, MicOff, Volume2, 
  VolumeX, Play, Pause, Square, AlertCircle, Sparkles, Loader2,
  Navigation, Zap, ShieldAlert, Waves, Ghost, Siren, BrainCircuit, Database
} from "lucide-react";
import { useFirebase, useCollection, useMemoFirebase } from "@/firebase";
import { collection, doc, writeBatch } from "firebase/firestore";
import type { SafetyGuide, VoiceAssistantOutput } from "@/lib/models";
import { matchSafetyGuide } from "@/ai/flows/match-safety-guide-flow";
import { processVoiceEmergency } from "@/ai/flows/voice-assistant-flow";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import Image from "next/image";
import guidesData from "@/app/lib/safety-guides-data.json";

const ICON_MAP: Record<string, any> = {
  medical: HeartPulse,
  fire: Flame,
  disaster: Waves,
  personal_safety: ShieldAlert,
  travel: Car,
  survival: Activity
};

export default function SafetyGuidesPage() {
  const { firestore } = useFirebase();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeVoiceGuideId, setActiveVoiceGuideId] = useState<string | null>(null);
  const [isSearchingAI, setIsSearchingAI] = useState(false);
  const [filteredGuides, setFilteredGuides] = useState<SafetyGuide[]>([]);
  const [dynamicAiGuide, setDynamicAiGuide] = useState<VoiceAssistantOutput | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  
  const guidesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, "safetyGuides");
  }, [firestore]);

  const { data: allGuides, isLoading } = useCollection<SafetyGuide>(guidesQuery);

  useEffect(() => {
    if (!isLoading && allGuides) {
        setFilteredGuides(allGuides);
    }
  }, [allGuides, isLoading]);

  useEffect(() => {
    if (!allGuides) return;
    const term = searchTerm.toLowerCase();
    const results = allGuides.filter(g => 
        g.title.toLowerCase().includes(term) || 
        g.keywords?.some(k => k.toLowerCase().includes(term)) ||
        g.category.toLowerCase().includes(term)
    );
    setFilteredGuides(results);
    if (results.length > 0) setDynamicAiGuide(null);
  }, [searchTerm, allGuides]);

  const handleSeedData = async () => {
    if (!firestore) return;
    setIsSeeding(true);
    try {
      const batch = writeBatch(firestore);
      guidesData.forEach((guide) => {
        const newDocRef = doc(collection(firestore, "safetyGuides"));
        batch.set(newDocRef, {
          ...guide,
          icon: guide.category // Mapping category to icon
        });
      });
      await batch.commit();
      toast({
        title: "Database Seeded",
        description: "100 safety guides have been added to your collection.",
      });
    } catch (error) {
      console.error("Seeding failed:", error);
      toast({
        variant: "destructive",
        title: "Seeding Failed",
        description: "Could not populate safety guides.",
      });
    } finally {
      setIsSeeding(false);
    }
  };

  const toggleVoiceSearch = () => {
    if (isListening) {
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ variant: "destructive", title: "Not Supported", description: "Voice recognition is not available in this browser." });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onresult = async (event: any) => {
      const transcript = event.results[0][0].transcript;
      setSearchTerm(transcript);
      handleSmartSearch(transcript);
    };
    recognition.start();
  };

  const handleSmartSearch = async (queryText: string) => {
    if (!queryText || queryText.length < 3) return;
    setIsSearchingAI(true);
    setDynamicAiGuide(null);
    try {
      const matchData = await matchSafetyGuide(queryText);
      let foundMatches = false;

      if (allGuides) {
        const scored = allGuides.map(guide => {
            const overlap = guide.keywords.filter(k => matchData.relevantKeywords.includes(k)).length;
            const categoryMatch = guide.category === matchData.category ? 2 : 0;
            return { guide, score: overlap + categoryMatch };
        }).filter(item => item.score > 0 || item.guide.title.toLowerCase().includes(queryText.toLowerCase()))
          .sort((a, b) => b.score - a.score);
        
        if (scored.length > 0) {
            setFilteredGuides(scored.map(s => s.guide));
            foundMatches = true;
        }
      }

      if (!foundMatches) {
        const aiGuide = await processVoiceEmergency(queryText);
        setDynamicAiGuide(aiGuide);
        setFilteredGuides([]);
        speakGuidance(aiGuide.reassurance + ". " + aiGuide.steps.join(". "));
      }

    } catch (err) {
      console.error("AI Smart Search Error:", err);
      toast({ variant: "destructive", title: "Search Error", description: "Could not process request." });
    } finally {
      setIsSearchingAI(false);
    }
  };

  const speakGuidance = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopGuidance = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-5xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-black font-headline tracking-tighter">SAFETY AI</h1>
            <p className="text-muted-foreground font-medium">No-fail intelligent emergency guidance system.</p>
          </div>
          <div className="flex gap-2">
             {!isLoading && (!allGuides || allGuides.length === 0) && (
               <Button variant="outline" onClick={handleSeedData} disabled={isSeeding} className="gap-2">
                 {isSeeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
                 Seed 100 Guides
               </Button>
             )}
             <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary py-1.5 px-3">
               <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Generative AI Fallback Active
             </Badge>
          </div>
        </div>

        <div className="relative group">
          <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
          </div>
          <Input
            type="text"
            placeholder="What's your emergency? (e.g. 'I am stuck in a hole')"
            className="w-full h-14 pl-12 pr-32 text-lg rounded-2xl shadow-lg border-2 focus-visible:ring-primary/20"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSmartSearch(searchTerm)}
          />
          <div className="absolute inset-y-0 right-2 flex items-center gap-1">
             <Button 
                variant={isListening ? "destructive" : "secondary"} 
                size="icon" 
                className="h-10 w-10 rounded-xl"
                onClick={toggleVoiceSearch}
             >
                {isListening ? <MicOff className="h-5 w-5 animate-pulse" /> : <Mic className="h-5 w-5" />}
             </Button>
             <Button 
                variant="default" 
                size="sm" 
                className="h-10 px-4 rounded-xl font-bold mr-1"
                onClick={() => handleSmartSearch(searchTerm)}
                disabled={isSearchingAI}
             >
                {isSearchingAI ? <Loader2 className="h-4 w-4 animate-spin" /> : "AI Find"}
             </Button>
          </div>
        </div>

        {isSearchingAI && (
            <div className="flex items-center justify-center py-4 gap-2 text-primary animate-pulse">
                <Sparkles className="h-5 w-5" />
                <span className="font-bold text-sm uppercase tracking-widest text-center">AI is synthesizing dynamic guidance...</span>
            </div>
        )}

        {dynamicAiGuide && (
            <Card className="border-4 border-primary rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
               {dynamicAiGuide.imageUrl && (
                 <div className="relative w-full aspect-video">
                    <Image 
                      src={dynamicAiGuide.imageUrl} 
                      alt={dynamicAiGuide.title} 
                      fill 
                      className="object-cover"
                      unoptimized 
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <div className="absolute bottom-6 left-6 right-6">
                        <Badge className="mb-2 uppercase tracking-widest text-[10px]">{dynamicAiGuide.emergencyType}</Badge>
                        <h2 className="text-3xl font-black text-white uppercase tracking-tighter">{dynamicAiGuide.title}</h2>
                    </div>
                 </div>
               )}
               <CardContent className="p-8 space-y-6">
                  <div className="p-5 bg-primary/10 rounded-2xl border-l-8 border-primary relative">
                     <p className="text-2xl font-bold leading-tight italic">"{dynamicAiGuide.reassurance}"</p>
                     <div className="absolute -top-4 -right-4">
                        <Button variant={isSpeaking ? "destructive" : "secondary"} size="icon" className="rounded-full shadow-lg" onClick={isSpeaking ? stopGuidance : () => speakGuidance(dynamicAiGuide.reassurance + ". " + dynamicAiGuide.steps.join(". "))}>
                           {isSpeaking ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                        </Button>
                     </div>
                  </div>
                  <div className="space-y-4">
                     <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                        <BrainCircuit className="h-4 w-4 text-primary" /> Dynamic Safety Steps
                     </h3>
                     <div className="grid gap-3">
                        {dynamicAiGuide.steps.map((step, i) => (
                          <div key={i} className="flex gap-4 p-5 rounded-2xl bg-card border shadow-sm group hover:border-primary transition-colors">
                             <span className="flex-shrink-0 flex items-center justify-center h-10 w-10 rounded-full bg-primary/10 border border-primary/20 font-black text-lg text-primary">{i+1}</span>
                             <p className="font-semibold text-xl leading-tight">{step}</p>
                          </div>
                        ))}
                     </div>
                  </div>
                  <div className="pt-6 border-t flex flex-col sm:flex-row gap-4">
                    <Button variant="destructive" className="flex-1 font-black h-14 text-xl shadow-lg uppercase" asChild>
                        <Link href="/home">
                            <Siren className="mr-3 h-6 w-6" /> Trigger Emergency SOS
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-1 font-bold h-14 text-lg" onClick={() => setDynamicAiGuide(null)}>
                        Search Again
                    </Button>
                  </div>
               </CardContent>
            </Card>
        )}

        {filteredGuides.length > 0 && !dynamicAiGuide ? (
          <Accordion type="single" collapsible className="w-full space-y-4">
              {filteredGuides.map((guide) => {
                  const Icon = ICON_MAP[guide.icon || "personal_safety"] || ShieldAlert;
                  const isActiveSpeaker = activeVoiceGuideId === guide.id && isSpeaking;
                  
                  return (
                      <AccordionItem key={guide.id} value={guide.id} className="border-b-0 rounded-2xl bg-card shadow-sm border border-border hover:border-primary/50 transition-all overflow-hidden">
                          <AccordionTrigger className="p-6 text-lg hover:no-underline">
                              <div className="flex items-center gap-4 text-left">
                                  <div className={`flex items-center justify-center h-12 w-12 rounded-xl ${guide.severity === 'high' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                                      <Icon className="h-6 w-6" />
                                  </div>
                                  <div className="space-y-1">
                                      <span className="font-bold text-card-foreground leading-none">{guide.title}</span>
                                      <div className="flex gap-2">
                                          <Badge variant="secondary" className="text-[9px] uppercase tracking-widest px-1.5 h-4 bg-muted/50">{guide.category}</Badge>
                                          {guide.severity === 'high' && <Badge variant="destructive" className="text-[9px] uppercase tracking-widest px-1.5 h-4">URGENT</Badge>}
                                      </div>
                                  </div>
                              </div>
                          </AccordionTrigger>
                          <AccordionContent className="p-6 pt-0">
                             <div className="grid lg:grid-cols-12 gap-8 items-start">
                                  <div className="lg:col-span-12 space-y-6">
                                      <div className="flex items-center justify-between">
                                          <h3 className="font-bold text-lg flex items-center gap-2">
                                              <Navigation className="h-4 w-4 text-primary" /> Immediate Steps
                                          </h3>
                                          <Button 
                                            variant={isActiveSpeaker ? "destructive" : "secondary"} 
                                            size="sm" 
                                            className="h-8 gap-2 font-bold text-xs"
                                            onClick={(e) => { 
                                                e.stopPropagation(); 
                                                if (isActiveSpeaker) stopGuidance();
                                                else {
                                                    setActiveVoiceGuideId(guide.id);
                                                    speakGuidance("Stay calm, help is on the way. Step 1: " + guide.steps.join(". Next step: "));
                                                }
                                            }}
                                          >
                                              {isActiveSpeaker ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                                              {isActiveSpeaker ? "Stop Audio" : "Listen to Steps"}
                                          </Button>
                                      </div>
                                      <ol className="space-y-4">
                                          {guide.steps.map((step, index) => (
                                              <li key={index} className="flex gap-4 p-4 rounded-xl bg-muted/30 border border-border/50 group hover:border-primary/30 transition-colors">
                                                  <span className="flex-shrink-0 flex items-center justify-center h-8 w-8 rounded-full bg-background border font-black text-sm group-hover:bg-primary group-hover:text-white transition-colors">{index + 1}</span>
                                                  <p className="text-sm md:text-base font-medium leading-relaxed pt-0.5">{step}</p>
                                              </li>
                                          ))}
                                      </ol>
                                  </div>
                             </div>
                          </AccordionContent>
                      </AccordionItem>
                  )
              })}
          </Accordion>
        ) : !dynamicAiGuide && !isSearchingAI && searchTerm.length > 0 ? (
            <div className="text-center py-20 bg-card rounded-3xl border-2 border-dashed">
                <Ghost className="h-16 w-16 mx-auto mb-4 text-muted-foreground/20" />
                <h3 className="text-2xl font-black tracking-tight">AI Synthesis</h3>
                <p className="text-muted-foreground max-w-sm mx-auto mt-2">Generating personalized guidance for your specific situation...</p>
                <Button className="mt-6 rounded-xl font-bold" onClick={() => handleSmartSearch(searchTerm)}>Generate Guidance Now</Button>
            </div>
        ) : null}
      </div>
    </AppLayout>
  );
}
