'use client';

import { AppLayout } from "@/components/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFirebase } from "@/firebase";
import { useState, useEffect, useRef } from 'react';
import { MapPin, Loader2, Shield, Hospital, Navigation2, Target, X, Activity, Navigation } from "lucide-react";
import MapWidget from '@/components/map';
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EmergencyPlace {
    id: string;
    name: string;
    type: 'hospital' | 'police';
    lat: number;
    lon: number;
    address?: string;
    distance?: number;
    distanceStr?: string;
}

export default function MapPage() {
    const { user } = useFirebase();
    const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
    const [mapFocusPosition, setMapFocusPosition] = useState<[number, number] | null>(null);
    const [hospitals, setHospitals] = useState<EmergencyPlace[]>([]);
    const [policeStations, setPoliceStations] = useState<EmergencyPlace[]>([]);
    const [isLoadingData, setIsLoadingData] = useState(false);
    const [selectedPlace, setSelectedPlace] = useState<EmergencyPlace | null>(null);
    const [isNavigating, setIsNavigating] = useState(false);
    const [tripStats, setTripProgress] = useState<{ distance: string; time: string } | null>(null);
    const watchIdRef = useRef<number | null>(null);
    const lastUpdatePosRef = useRef<[number, number] | null>(null);

    // Haversine Formula for live distance calculation
    const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371; // km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    // Precise Real-Time Geolocation Tracking with Anti-Glitch Threshold
    useEffect(() => {
        if (typeof window !== 'undefined' && navigator.geolocation) {
            watchIdRef.current = navigator.geolocation.watchPosition(
                (position) => {
                    const newPos: [number, number] = [position.coords.latitude, position.coords.longitude];
                    setUserPosition(newPos);

                    // ANTI-GLITCH LOGIC: Only update the map focus if moved > 30 meters
                    const distMoved = lastUpdatePosRef.current ? calculateDistance(newPos[0], newPos[1], lastUpdatePosRef.current[0], lastUpdatePosRef.current[1]) * 1000 : 999;
                    
                    if (!mapFocusPosition || distMoved > 30) {
                        setMapFocusPosition(newPos);
                        lastUpdatePosRef.current = newPos;
                    }

                    // Update trip stats (text updates smoothly, even if map is stable)
                    if (selectedPlace) {
                        const dist = calculateDistance(newPos[0], newPos[1], selectedPlace.lat, selectedPlace.lon);
                        const timeInMinutes = Math.round((dist / 30) * 60); // Assuming 30km/h avg speed
                        setTripProgress({
                            distance: `${dist.toFixed(2)} km`,
                            time: `${timeInMinutes < 1 ? '< 1' : timeInMinutes} min`
                        });
                    }
                },
                (error) => {
                    console.error("Geolocation error:", error);
                },
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
            );
        }

        return () => {
            if (watchIdRef.current !== null) {
                navigator.geolocation.clearWatch(watchIdRef.current);
            }
        };
    }, [selectedPlace, mapFocusPosition]);

    // Fetch Nearby Emergency Services (10km radius)
    useEffect(() => {
        const fetchNearbyServices = async () => {
            if (!userPosition || isLoadingData) return;
            setIsLoadingData(true);
            const [lat, lon] = userPosition;

            // Strict 10km radius
            const query = `
                [out:json];
                (
                  node["amenity"="hospital"](around:10000, ${lat}, ${lon});
                  node["amenity"="police"](around:10000, ${lat}, ${lon});
                  way["amenity"="hospital"](around:10000, ${lat}, ${lon});
                  way["amenity"="police"](around:10000, ${lat}, ${lon});
                );
                out center;
            `;

            try {
                const response = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`);
                const data = await response.json();
                
                const results: EmergencyPlace[] = data.elements.map((el: any) => {
                    const placeLat = el.lat || el.center?.lat;
                    const placeLon = el.lon || el.center?.lon;
                    const distance = calculateDistance(lat, lon, placeLat, placeLon);

                    return {
                        id: el.id.toString(),
                        name: el.tags.name || (el.tags.amenity === 'hospital' ? 'Medical Center' : 'Police Station'),
                        type: el.tags.amenity,
                        lat: placeLat,
                        lon: placeLon,
                        address: el.tags['addr:street'] ? `${el.tags['addr:street']} ${el.tags['addr:housenumber'] || ''}` : 'Local area',
                        distance: distance,
                        distanceStr: `${distance.toFixed(1)} km`
                    };
                });

                setHospitals(results.filter(r => r.type === 'hospital').sort((a, b) => a.distance! - b.distance!));
                setPoliceStations(results.filter(r => r.type === 'police').sort((a, b) => a.distance! - b.distance!));
            } catch (err) {
                console.error("Failed to fetch nearby services:", err);
            } finally {
                setIsLoadingData(false);
            }
        };

        if (userPosition && hospitals.length === 0) {
            fetchNearbyServices();
        }
    }, [userPosition, hospitals.length, isLoadingData]);

    const handlePlaceClick = (place: EmergencyPlace) => {
        setSelectedPlace(place);
        setIsNavigating(false);
        setMapFocusPosition(userPosition);
        
        const dist = calculateDistance(userPosition![0], userPosition![1], place.lat, place.lon);
        setTripProgress({
            distance: `${dist.toFixed(2)} km`,
            time: `${Math.round((dist / 30) * 60)} min`
        });
    };

    const startInAppNavigation = () => {
        setIsNavigating(true);
    };

    const clearSelection = () => {
        setSelectedPlace(null);
        setIsNavigating(false);
        setTripProgress(null);
    };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold font-headline tracking-tighter uppercase">In-App Navigation</h1>
            <p className="text-muted-foreground font-medium">
              Real-time path tracking to emergency services.
            </p>
          </div>
          <div className="flex gap-2">
            <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 h-10 px-4 flex items-center gap-2 font-bold uppercase text-[10px] tracking-widest">
                <Hospital className="h-4 w-4" /> Near Hospitals: {hospitals.length}
            </Badge>
            <Badge variant="secondary" className="bg-accent/10 text-accent border-accent/20 h-10 px-4 flex items-center gap-2 font-bold uppercase text-[10px] tracking-widest">
                <Shield className="h-4 w-4" /> Local Police: {policeStations.length}
            </Badge>
          </div>
        </div>

        <Card className="overflow-hidden border-primary/20 shadow-xl relative bg-muted h-[500px]">
          <CardContent className="p-0 h-full w-full">
             <div className="relative h-full w-full">
                {mapFocusPosition ? (
                    <MapWidget 
                        userPosition={mapFocusPosition} 
                        zoom={isNavigating ? 16 : 14} 
                        destinationPosition={selectedPlace ? [selectedPlace.lat, selectedPlace.lon] : undefined}
                    />
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-4">
                        <Loader2 className="h-10 w-10 animate-spin text-primary" />
                        <div className="flex items-center">
                            <MapPin className="h-5 w-5 mr-2 text-primary animate-bounce"/> 
                            <span className="font-black uppercase tracking-widest text-xs text-primary">Synchronizing Satellites...</span>
                        </div>
                    </div>
                )}

                {selectedPlace && (
                    <div className="absolute bottom-4 left-4 right-4 z-10 animate-in slide-in-from-bottom-2">
                        <Card className="bg-background/95 backdrop-blur-md border-primary shadow-2xl overflow-hidden">
                            <CardContent className="p-0">
                                <div className="flex flex-col sm:flex-row">
                                    <div className={cn(
                                        "h-1 sm:h-auto sm:w-3",
                                        selectedPlace.type === 'hospital' ? "bg-primary" : "bg-accent"
                                    )} />
                                    <div className="p-4 flex-1 flex flex-col sm:flex-row items-center justify-between gap-4">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                "p-4 rounded-2xl shadow-inner",
                                                selectedPlace.type === 'hospital' ? "bg-primary/10 text-primary" : "bg-accent/10 text-accent"
                                            )}>
                                                {selectedPlace.type === 'hospital' ? <Hospital className="h-7 w-7" /> : <Shield className="h-7 w-7" />}
                                            </div>
                                            <div>
                                                <h4 className="font-black text-lg tracking-tight leading-none">{selectedPlace.name}</h4>
                                                <p className="text-[10px] font-bold text-muted-foreground uppercase mt-1 flex items-center gap-1">
                                                   <Target className="h-3 w-3 text-primary" /> Active Destination Coordinate Locked
                                                </p>
                                            </div>
                                        </div>
                                        
                                        <div className="flex items-center gap-4 w-full sm:w-auto">
                                            {tripStats && (
                                                <div className="flex gap-4 items-center bg-muted/50 px-4 py-2 rounded-xl border">
                                                    <div className="text-center">
                                                        <p className="text-[10px] font-black uppercase text-muted-foreground">Dist</p>
                                                        <p className="text-sm font-black text-primary">{tripStats.distance}</p>
                                                    </div>
                                                    <div className="w-px h-6 bg-border" />
                                                    <div className="text-center">
                                                        <p className="text-[10px] font-black uppercase text-muted-foreground">ETA</p>
                                                        <p className="text-sm font-black text-primary">{tripStats.time}</p>
                                                    </div>
                                                </div>
                                            )}
                                            
                                            {!isNavigating ? (
                                                <Button size="lg" className="flex-1 sm:flex-none font-black uppercase h-12 gap-2 shadow-lg" onClick={startInAppNavigation}>
                                                    <Navigation className="h-5 w-5" /> Start Navigation
                                                </Button>
                                            ) : (
                                                <Badge className="bg-primary text-white px-4 h-12 flex items-center justify-center gap-2 font-black uppercase text-xs animate-pulse">
                                                    <Activity className="h-4 w-4" /> Navigating...
                                                </Badge>
                                            )}
                                            
                                            <Button variant="outline" size="icon" className="rounded-full h-12 w-12 shrink-0 border-2" onClick={clearSelection}>
                                                <X className="h-6 w-6" />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                                <div className="bg-primary/5 px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2">
                                     <span className="text-[10px] font-black uppercase text-primary flex items-center gap-2">
                                        <Activity className="h-3 w-3 animate-pulse" /> Trip Status: {isNavigating ? "Moving to Destination" : "Ready to Start"}
                                     </span>
                                     <span className="text-[10px] font-mono text-muted-foreground">
                                        GPS: {userPosition?.[0].toFixed(5)}, {userPosition?.[1].toFixed(5)}
                                     </span>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                )}
             </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">
            <Card className="border-primary/20 shadow-lg">
                <CardHeader className="pb-3 border-b bg-primary/5">
                    <CardTitle className="text-lg flex items-center gap-2 font-headline uppercase tracking-tight">
                        <Hospital className="h-5 w-5 text-primary" /> Nearby Hospitals (10km)
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <ScrollArea className="h-[400px]">
                        {isLoadingData && hospitals.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-48 gap-2 text-muted-foreground">
                                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                <p className="text-[10px] font-bold uppercase tracking-widest text-center px-4">Scanning medical infrastructure...</p>
                            </div>
                        ) : hospitals.length > 0 ? (
                            <div className="divide-y">
                                {hospitals.map((item) => (
                                    <button 
                                        key={item.id} 
                                        onClick={() => handlePlaceClick(item)}
                                        className={cn(
                                            "w-full text-left p-4 hover:bg-muted/50 transition-all group flex justify-between items-start",
                                            selectedPlace?.id === item.id ? "bg-primary/5 ring-2 ring-inset ring-primary/20" : ""
                                        )}
                                    >
                                        <div className="space-y-1">
                                            <p className="font-bold text-sm leading-none group-hover:text-primary transition-colors">{item.name}</p>
                                            <p className="text-xs text-muted-foreground flex items-center gap-1">
                                                <Navigation2 className="h-3 w-3 text-primary" /> {item.address}
                                            </p>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <Badge variant={selectedPlace?.id === item.id ? "default" : "outline"} className="text-[9px] font-black">
                                                {item.distanceStr}
                                            </Badge>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="p-12 text-center text-muted-foreground italic text-sm">
                                No hospitals found within 10km.
                            </div>
                        )}
                    </ScrollArea>
                </CardContent>
            </Card>

            <Card className="border-accent/20 shadow-lg">
                <CardHeader className="pb-3 border-b bg-accent/5">
                    <CardTitle className="text-lg flex items-center gap-2 font-headline uppercase tracking-tight">
                        <Shield className="h-5 w-5 text-accent" /> Nearest Precincts (10km)
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <ScrollArea className="h-[400px]">
                        {isLoadingData && policeStations.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-48 gap-2 text-muted-foreground">
                                <Loader2 className="h-6 w-6 animate-spin text-accent" />
                                <p className="text-[10px] font-bold uppercase tracking-widest text-center px-4">Locating nearest law enforcement...</p>
                            </div>
                        ) : policeStations.length > 0 ? (
                            <div className="divide-y">
                                {policeStations.map((item) => (
                                    <button 
                                        key={item.id} 
                                        onClick={() => handlePlaceClick(item)}
                                        className={cn(
                                            "w-full text-left p-4 hover:bg-muted/50 transition-all group flex justify-between items-start",
                                            selectedPlace?.id === item.id ? "bg-accent/5 ring-2 ring-inset ring-accent/20" : ""
                                        )}
                                    >
                                        <div className="space-y-1">
                                            <p className="font-bold text-sm leading-none group-hover:text-accent transition-colors">{item.name}</p>
                                            <p className="text-xs text-muted-foreground flex items-center gap-1">
                                                <Navigation2 className="h-3 w-3 text-accent" /> {item.address}
                                            </p>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <Badge variant={selectedPlace?.id === item.id ? "destructive" : "outline"} className="text-[9px] font-black border-accent/20">
                                                {item.distanceStr}
                                            </Badge>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="p-12 text-center text-muted-foreground italic text-sm">
                                No police stations found within 10km.
                            </div>
                        )}
                    </ScrollArea>
                </CardContent>
            </Card>
        </div>
      </div>
    </AppLayout>
  );
}
