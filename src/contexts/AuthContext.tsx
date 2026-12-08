import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { subscribeToAuthChanges } from '@/services/auth';
import { FOUNDER_ADMIN_EMAIL } from '@/constants/admin';

// Firestore is large (over 1 MB of code), so it loads only once someone is signed in. Visitors on
// the landing page or a store link don't download it for the sign-in check.
const loadFirestore = () => Promise.all([import('firebase/firestore'), import('@/services/firestore')])
  .then(([fs, mod]) => ({ ...fs, db: mod.db }));

export interface Business {
  id: string;
  name: string;
  [key: string]: any;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  business: Business | null;
  businessLoading: boolean;
  isAdmin: boolean;
  userRole: string;
}

const AuthContext = createContext<AuthContextType>({ 
  user: null, 
  loading: true,
  business: null,
  businessLoading: true,
  isAdmin: false,
  userRole: 'Merchant'
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [business, setBusiness] = useState<Business | null>(null);
  const [businessLoading, setBusinessLoading] = useState(true);
  const [userRole, setUserRole] = useState<string>('Merchant');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribeAuth = subscribeToAuthChanges(async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const { doc, getDoc, setDoc, serverTimestamp, db } = await loadFirestore();
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userDocRef);
          // Only a verified sign-in to the founder's email counts (matches isAdmin() in firestore.rules).
          const isFounderEmail = currentUser.email === FOUNDER_ADMIN_EMAIL && currentUser.emailVerified;
          
          if (!userSnap.exists()) {
            const role = isFounderEmail ? 'Admin' : 'Merchant';
            await setDoc(userDocRef, {
              email: currentUser.email,
              role,
              createdAt: serverTimestamp()
            });
            setUserRole(role);
            setIsAdmin(role === 'Admin' || isFounderEmail);
          } else {
            const data = userSnap.data();
            const role = isFounderEmail ? 'Admin' : (data?.role || 'Merchant');
            setUserRole(role);
            setIsAdmin(role === 'Admin' || isFounderEmail);
          }
        } catch (err) {
          console.warn("Offline or network issue accessing user role document, falling back to local determination:", err);
          // Only a verified sign-in to the founder's email counts (matches isAdmin() in firestore.rules).
          const isFounderEmail = currentUser.email === FOUNDER_ADMIN_EMAIL && currentUser.emailVerified;
          setUserRole(isFounderEmail ? 'Admin' : 'Merchant');
          setIsAdmin(isFounderEmail);
        }
      } else {
        setUserRole('Merchant');
        setIsAdmin(false);
        setBusiness(null);
      }
      setLoading(false);
    });
    
    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!user) return;
    
    setBusinessLoading(true);
    let cancelled = false;
    let unsubscribeBusiness: (() => void) | null = null;

    loadFirestore().then(({ collection, query, where, limit, onSnapshot, db }) => {
      if (cancelled) return;
      const q = query(
        collection(db, 'businesses'),
        where('userId', '==', user.uid),
        limit(1)
      );

      unsubscribeBusiness = onSnapshot(q, (snapshot) => {
        if (!snapshot.empty) {
          const doc = snapshot.docs[0];
          setBusiness({ id: doc.id, ...doc.data() } as Business);
        } else {
          setBusiness(null);
        }
        setBusinessLoading(false);
      }, (error) => {
        console.error("Error fetching business:", error);
        setBusiness(null);
        setBusinessLoading(false);
      });
    }).catch((error) => {
      console.error("Could not load the database:", error);
      if (!cancelled) {
        setBusiness(null);
        setBusinessLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribeBusiness?.();
    };
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, loading, business, businessLoading, isAdmin, userRole }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
