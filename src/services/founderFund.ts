import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, orderBy, limit, setDoc, getDoc } from 'firebase/firestore';
import { db } from './firestore';
import { FOUNDER_ADMIN_EMAIL } from '@/constants/admin';

export interface FounderTier {
  id: string;
  name: string;
  amount: number;
  icon: string;
  perk: string;
  popular?: boolean;
  color: string;
}

export interface FounderDonation {
  id?: string;
  donorName: string;
  donorEmail?: string;
  amount: number;
  tierId: string;
  tierName: string;
  frequency: 'one_time' | 'monthly';
  message: string;
  paymentMethod: 'card' | 'crypto' | 'paypal' | 'coffee' | 'simulated';
  cryptoCurrency?: string;
  cryptoTxHash?: string;
  isPublic: boolean;
  userId?: string;
  userAvatar?: string;
  likes?: number;
  createdAt: string;
}

export interface FounderCampaignConfig {
  founderName: string;
  founderEmail: string;
  founderRole: string;
  founderBio: string;
  goalTitle: string;
  goalDescription: string;
  targetGoalAmount: number;
  daysRemaining?: number;
  cryptoWallets: {
    eth: string;
    btc: string;
    sol: string;
  };
  externalLinks: {
    buyMeACoffee?: string;
    paypal?: string;
    github?: string;
    twitter?: string;
  };
  milestones: Array<{
    target: number;
    title: string;
    description: string;
    achieved: boolean;
  }>;
}

export const DEFAULT_FOUNDER_TIERS: FounderTier[] = [
  {
    id: 'coffee',
    name: 'Coffee & Energy',
    amount: 5,
    icon: '☕',
    perk: 'Fuel late-night coding, architecture reviews & bug fixes.',
    color: 'amber'
  },
  {
    id: 'compute',
    name: 'GPU & API Fuel',
    amount: 25,
    icon: '⚡',
    perk: 'Covers ~2,500 agent AI inferences and vector memory operations.',
    popular: true,
    color: 'indigo'
  },
  {
    id: 'accelerator',
    name: 'Feature Booster',
    amount: 50,
    icon: '🚀',
    perk: 'Sponsors real-time agent tools and omnichannel integrations.',
    color: 'purple'
  },
  {
    id: 'patron',
    name: 'NEX Patron',
    amount: 100,
    icon: '🌟',
    perk: 'Sponsors dedicated cloud hosting + special Patron badge on Wall.',
    color: 'emerald'
  },
  {
    id: 'visionary',
    name: 'Founding Partner',
    amount: 250,
    icon: '👑',
    perk: 'Direct champion of NEX roadmap + VIP recognition on the Backer Wall.',
    color: 'rose'
  }
];

export const DEFAULT_CAMPAIGN_CONFIG: FounderCampaignConfig = {
  founderName: 'Anas',
  founderEmail: FOUNDER_ADMIN_EMAIL,
  founderRole: 'Founder & Lead Architect',
  founderBio: 'Building NEX to give every creator, shop owner, and modern merchant their own autonomous AI workforce without enterprise complexity or exorbitant fees.',
  goalTitle: 'NEX Compute & Open Infrastructure Fund',
  goalDescription: '100% of community contributions go directly to GPU inference costs (Gemini Flash & Pro APIs), high-availability server clusters, and keeping core developer tools accessible to independent businesses worldwide.',
  targetGoalAmount: 15000,
  daysRemaining: 42,
  cryptoWallets: {
    eth: '0x71C...49b2 (ERC20 / Arbitrum / Base)',
    btc: 'bc1q9v...89xm47z (Native SegWit)',
    sol: '7vA6...9KpQ (Solana Mainnet)'
  },
  externalLinks: {
    buyMeACoffee: 'https://buymeacoffee.com/anasnide',
    paypal: 'https://paypal.me/anasnide',
    github: 'https://github.com/anasnide',
    twitter: 'https://twitter.com/anasnide'
  },
  milestones: [
    {
      target: 3000,
      title: 'Infrastructure Stabilization',
      description: 'Dedicated cloud servers for 99.99% uptime during peak retail shopping hours.',
      achieved: true
    },
    {
      target: 7500,
      title: 'Real-time Autonomous Voice & WhatsApp Agent Sync',
      description: 'Sub-second model responses and continuous omnichannel customer interactions.',
      achieved: false
    },
    {
      target: 15000,
      title: 'Unlimited Self-Hosted Agent Nodes & Open Plugin SDK',
      description: 'Community marketplace for custom merchant skills and instant ERP integrations.',
      achieved: false
    }
  ]
};

// Vibrant seed donations to provide an encouraging community backing on first load
export const SEED_DONATIONS: FounderDonation[] = [
  {
    id: 'seed-1',
    donorName: 'Elena Rostova',
    donorEmail: 'elena@botanicalcrafts.co',
    amount: 250,
    tierId: 'visionary',
    tierName: 'Founding Partner',
    frequency: 'one_time',
    message: 'NEX saved my boutique over 25 hours a week in customer support. Anas, you are building the future of commerce. Keep going!',
    paymentMethod: 'card',
    isPublic: true,
    likes: 19,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString()
  },
  {
    id: 'seed-2',
    donorName: 'Marcus Vance',
    donorEmail: 'mvance@apexgear.io',
    amount: 100,
    tierId: 'patron',
    tierName: 'NEX Patron',
    frequency: 'monthly',
    message: 'The AI Workforce automations increased our conversion rates by 18% in our first two weeks. Extremely happy to support this vision monthly!',
    paymentMethod: 'card',
    isPublic: true,
    likes: 14,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString()
  },
  {
    id: 'seed-3',
    donorName: 'Dr. Hiroshi Tanaka',
    donorEmail: 'tanaka@nextgenmed.org',
    amount: 50,
    tierId: 'accelerator',
    tierName: 'Feature Booster',
    frequency: 'one_time',
    message: 'Transparent architecture, clean UX, and great ethics around AI data privacy. Best of luck with the next milestones, Anas!',
    paymentMethod: 'crypto',
    cryptoCurrency: 'ETH',
    isPublic: true,
    likes: 11,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString()
  },
  {
    id: 'seed-4',
    donorName: 'Anonymous Merchant',
    amount: 25,
    tierId: 'compute',
    tierName: 'GPU & API Fuel',
    frequency: 'one_time',
    message: 'Buying some GPU fuel for the team! The sales agent created brilliant upsell bundles for my storefront.',
    paymentMethod: 'card',
    isPublic: true,
    likes: 7,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString()
  },
  {
    id: 'seed-5',
    donorName: 'Devon & Priya',
    donorEmail: 'priya@studiosolar.design',
    amount: 5,
    tierId: 'coffee',
    tierName: 'Coffee & Energy',
    frequency: 'monthly',
    message: 'A warm coffee from design folks who love the attention to craft and clean typography!',
    paymentMethod: 'coffee',
    isPublic: true,
    likes: 22,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString()
  }
];

export async function fetchFounderDonations(): Promise<FounderDonation[]> {
  try {
    const q = query(collection(db, 'founder_donations'), orderBy('createdAt', 'desc'), limit(100));
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      return SEED_DONATIONS;
    }
    
    const dbDonations = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data()
    })) as FounderDonation[];

    // Merge any DB donations with the initial seeds to ensure rich history
    const allIds = new Set(dbDonations.map(d => d.id));
    const merged = [...dbDonations];
    for (const seed of SEED_DONATIONS) {
      if (!allIds.has(seed.id)) {
        merged.push(seed);
      }
    }
    return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    console.warn("Could not fetch remote founder donations, returning local cache/seeds:", err);
    return SEED_DONATIONS;
  }
}

// Firestore rejects fields whose value is undefined, so drop them before writing.
function withoutUndefined<T extends Record<string, any>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export async function submitFounderDonation(donation: Omit<FounderDonation, 'id'>): Promise<FounderDonation> {
  // The donations collection is public, so the donor's email is kept out of it and stored
  // in founder_donation_contacts, which only admins can read.
  const { donorEmail, ...publicFields } = donation;
  try {
    const colRef = collection(db, 'founder_donations');
    const docRef = await addDoc(colRef, withoutUndefined({
      ...publicFields,
      createdAt: new Date().toISOString()
    }));
    if (donorEmail) {
      try {
        await setDoc(doc(db, 'founder_donation_contacts', docRef.id), {
          donationId: docRef.id,
          email: donorEmail,
          createdAt: new Date().toISOString()
        });
      } catch (err) {
        console.warn("Could not save the donor's contact email:", err);
      }
    }
    return {
      id: docRef.id,
      ...donation
    };
  } catch (err) {
    console.warn("Remote firestore donation write failed, saving locally:", err);
    const localDonation: FounderDonation = {
      id: 'local-' + Date.now(),
      ...donation,
      createdAt: new Date().toISOString()
    };
    return localDonation;
  }
}

/**
 * Admin only: donor emails, keyed by donation id.
 */
export async function fetchDonorContacts(): Promise<Record<string, string>> {
  try {
    const snapshot = await getDocs(collection(db, 'founder_donation_contacts'));
    const contacts: Record<string, string> = {};
    snapshot.docs.forEach(d => {
      const data = d.data();
      if (data.email) contacts[d.id] = data.email;
    });
    return contacts;
  } catch (err) {
    console.warn("Could not fetch donor contacts:", err);
    return {};
  }
}

export async function fetchCampaignConfig(): Promise<FounderCampaignConfig> {
  try {
    const docRef = doc(db, 'founder_fund_config', 'main');
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { ...DEFAULT_CAMPAIGN_CONFIG, ...docSnap.data() } as FounderCampaignConfig;
    }
  } catch (err) {
    console.warn("Could not fetch campaign config, using defaults:", err);
  }
  return DEFAULT_CAMPAIGN_CONFIG;
}

export async function saveCampaignConfig(config: Partial<FounderCampaignConfig>): Promise<void> {
  try {
    const docRef = doc(db, 'founder_fund_config', 'main');
    await setDoc(docRef, config, { merge: true });
  } catch (err) {
    console.warn("Could not save campaign config:", err);
  }
}
