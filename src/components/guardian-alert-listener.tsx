'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useFirebase, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, onSnapshot, where, doc, getDoc } from 'firebase/firestore';
import type { MonitoredUser, EmergencyEvent, UserProfile } from '@/lib/models';
import { GuardianSOSModal } from './guardian-sos-modal';

/**
 * @fileoverview Background listener that monitors all users a guardian is protecting.
 * If an "active" emergency event is detected for any monitored user, it triggers the modal.
 * Includes persistence to ensure dismissed alerts don't reappear on refresh.
 */
export function GuardianAlertListener() {
  const { firestore, user } = useFirebase();
  const [activeAlert, setActiveAlert] = useState<{ event: EmergencyEvent; profile: UserProfile } | null>(null);
  
  // Track alert IDs that have been dismissed to persist across refreshes
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Load dismissed IDs from local storage on mount
    const saved = localStorage.getItem('resqtrack_dismissed_alerts');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setDismissedIds(new Set(parsed));
        }
      } catch (e) {
        console.warn("Failed to parse dismissed alerts from storage");
      }
    }
  }, []);

  // 1. Get the list of users this guardian is monitoring
  const monitoredUsersQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, `users/${user.uid}/monitoredUsers`);
  }, [firestore, user]);

  const { data: monitoredUsers } = useCollection<MonitoredUser>(monitoredUsersQuery);

  useEffect(() => {
    if (!firestore || !monitoredUsers || monitoredUsers.length === 0) return;

    const unsubscribers: (() => void)[] = [];

    // 2. Start a real-time listener for each monitored user's events
    monitoredUsers.forEach((monUser) => {
      const eventsRef = collection(firestore, 'users', monUser.userId, 'emergencyEvents');
      // Filter for active events
      const q = query(eventsRef, where('status', '==', 'active'));

      const unsub = onSnapshot(q, async (snapshot) => {
        if (!snapshot.empty) {
          // Get all active events for this user
          const activeEvents = snapshot.docs.map(doc => ({ 
            ...doc.data(), 
            id: doc.id 
          } as EmergencyEvent));
          
          // Sort by timestamp to find the most recent
          activeEvents.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          
          const latestEvent = activeEvents[0];
          
          // Check if it's fresh (within last 30 minutes) and not already dismissed
          const alertTime = new Date(latestEvent.timestamp).getTime();
          const isFresh = Date.now() - alertTime < 1800000;

          if (isFresh && !dismissedIds.has(latestEvent.id)) {
            try {
              // Fetch user profile to get their name and phone number for the modal
              const profileSnap = await getDoc(doc(firestore, 'users', monUser.userId));
              if (profileSnap.exists()) {
                const profile = { ...profileSnap.data(), id: profileSnap.id } as UserProfile;
                setActiveAlert({ event: latestEvent, profile });
              }
            } catch (err) {
              console.error("Error fetching monitored user profile:", err);
            }
          }
        }
      }, (error) => {
        console.warn("Guardian Alert Listener Sync Error:", error.message);
      });

      unsubscribers.push(unsub);
    });

    return () => unsubscribers.forEach(unsub => unsub());
  }, [firestore, monitoredUsers, dismissedIds]);

  const handleDismiss = () => {
    if (!activeAlert) return;
    
    const alertId = activeAlert.event.id;
    
    // Add to local state
    const newDismissed = new Set(dismissedIds);
    newDismissed.add(alertId);
    setDismissedIds(newDismissed);
    
    // Persist to local storage
    localStorage.setItem('resqtrack_dismissed_alerts', JSON.stringify(Array.from(newDismissed)));
    
    // Close modal
    setActiveAlert(null);
  };

  if (!activeAlert) return null;

  return (
    <GuardianSOSModal 
      alert={activeAlert.event} 
      userProfile={activeAlert.profile} 
      onDismiss={handleDismiss} 
    />
  );
}
