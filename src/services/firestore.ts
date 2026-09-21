import { getFirestore, collection, getDocs, limit, query, addDoc } from 'firebase/firestore';
import { app } from '@/lib/firebase';
import config from '../../firebase-applet-config.json';
import { useEffect } from 'react';

let firestoreDb;
try {
  firestoreDb = getFirestore(app, config.firestoreDatabaseId);
} catch (e) {
  console.warn("Failed to initialize named Firestore database, falling back to default:", e);
  firestoreDb = getFirestore(app);
}
export const db = firestoreDb;

/**
 * A test hook to verify the Firestore connection.
 * Call this hook in a top-level component (like App.tsx or DashboardLayout.tsx)
 * to verify that the database is reachable.
 */
export const useFirestoreConnectionTest = () => {
  useEffect(() => {
    const testConnection = async () => {
      try {
        console.log('Testing Firestore connection...');
        // Attempt a simple read query to verify connectivity and rules
        const testQuery = query(collection(db, '_connection_test_'), limit(1));
        await getDocs(testQuery);
        console.log('✅ Firestore connection successful!');
      } catch (error) {
        console.error('❌ Firestore connection failed:', error);
      }
    };

    testConnection();
  }, []);
};

/**
 * Diagnostic utility to verify the payload sent during business creation.
 * Checks if the payload's userId matches the currently authenticated user's UID.
 */
export const diagnoseBusinessCreation = (userUid: string, payload: any) => {
  console.log('--- Diagnostic: Business Creation ---');
  console.log('Current User UID:', userUid);
  console.log('Payload being sent:', payload);
  
  if (!payload.userId) {
    console.error('❌ Diagnostic Error: Payload is missing userId.');
    return false;
  }
  
  if (payload.userId !== userUid) {
    console.error(`❌ Diagnostic Error: Payload userId (${payload.userId}) does not match current user UID (${userUid}).`);
    return false;
  }
  
  console.log('✅ Diagnostic Passed: Payload contains correct userId matching the current user.');
  return true;
};

/**
 * Logs a critical platform event to the 'audit_logs' collection in Firestore.
 */
export async function logPlatformEvent(
  eventType: 'Business Creation' | 'User Role Change' | 'Subscription Update' | 'System Action',
  description: string,
  userId?: string,
  metadata?: any
) {
  try {
    await addDoc(collection(db, 'audit_logs'), {
      eventType,
      description,
      userId: userId || 'system',
      metadata: metadata || {},
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn("Failed to record platform audit log:", err);
  }
}
