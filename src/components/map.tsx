'use client';

import React from 'react';
import { MapPin, Loader2, Navigation } from 'lucide-react';

interface MapProps {
    userPosition: [number, number];
    zoom?: number;
    searchQuery?: string;
    destinationPosition?: [number, number];
}

/**
 * A robust Map component using Google Maps Embed API in Directions Mode.
 * This provides the professional pathing and movement tracking users expect.
 */
export default function Map({ userPosition, zoom = 15, destinationPosition }: MapProps) {
    const [userLat, userLng] = userPosition;
    
    // Logic for URL Generation
    let mapUrl = "";
    const isDirectionsMode = !!destinationPosition;

    if (isDirectionsMode && destinationPosition) {
        // Directions Mode: Using strictly coordinates to ensure localized accuracy
        const [destLat, destLon] = destinationPosition;
        // The output=embed&t=m mode with saddr/daddr ensures path visualization
        mapUrl = `https://maps.google.com/maps?saddr=${userLat},${userLng}&daddr=${destLat},${destLon}&output=embed&t=m&z=${zoom}`;
    } else {
        // Search/Locate Mode
        mapUrl = `https://maps.google.com/maps?q=${userLat},${userLng}&z=${zoom}&output=embed&t=m`;
    }

    if (!userLat || !userLng) {
        return (
            <div className="flex flex-col items-center justify-center h-full w-full bg-muted/50 rounded-lg border-2 border-dashed">
                <Loader2 className="h-8 w-8 animate-spin text-primary mb-2" />
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest text-[10px]">Connecting to GNSS Network...</p>
            </div>
        );
    }

    return (
        <div className="relative h-full w-full rounded-lg overflow-hidden border shadow-inner">
            <iframe
                title="ResQtrack Navigation"
                width="100%"
                height="100%"
                frameBorder="0"
                style={{ border: 0 }}
                src={mapUrl}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="grayscale-[0.2] contrast-[1.1]"
            ></iframe>
            
            <div className="absolute top-3 left-3 flex flex-col gap-2 pointer-events-none">
                <div className="bg-background/95 backdrop-blur-md px-3 py-1.5 rounded-lg border shadow-lg text-[10px] font-black flex items-center gap-2 text-primary uppercase tracking-tighter">
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse border-2 border-white"></div>
                    GPS: ACTIVE TRACKING
                </div>
                {isDirectionsMode && (
                    <div className="bg-primary text-white px-3 py-1.5 rounded-lg border border-primary shadow-lg text-[10px] font-black flex items-center gap-2 animate-in slide-in-from-left-2 uppercase tracking-tighter">
                        <Navigation className="h-3 w-3 fill-current" />
                        Routing Locked
                    </div>
                )}
            </div>
        </div>
    );
}
