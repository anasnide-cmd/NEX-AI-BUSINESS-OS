import { doc, onSnapshot, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '@/services/firestore';

/**
 * Payout details (bank account, DuitNow ID, wallets, PayPal email) are private. They live in
 * business_private/{businessId}, which only the owner and admins can read. The public
 * businesses/{id} record must never hold them, because anyone can read storefront records.
 */
export interface BankDetails {
  bankName?: string;
  accountHolder?: string;
  accountNumber?: string;
  duitnowId?: string;
  swiftCode?: string;
  cryptoWallet?: string;
  cryptoNetwork?: string;
  paypalEmail?: string;
  updatedAt?: string;
}

const privateRef = (businessId: string) => doc(db, 'business_private', businessId);

/**
 * Listens to the business's private payout details. If older data still sits on the public
 * business record, it is moved into the private record and removed from the public one.
 */
export function subscribeToBankDetails(
  business: { id: string; userId?: string; bankDetails?: BankDetails } | null,
  userId: string | undefined,
  onChange: (details: BankDetails | null) => void
): () => void {
  if (!business?.id || !userId) {
    onChange(null);
    return () => {};
  }
  const legacy = business.bankDetails;
  let migrated = false;

  return onSnapshot(privateRef(business.id), async (snap) => {
    const details = (snap.exists() ? snap.data()?.bankDetails : null) as BankDetails | null;
    if (details) {
      onChange(details);
    } else if (legacy) {
      onChange(legacy);
    } else {
      onChange(null);
    }

    if (legacy && !migrated) {
      migrated = true;
      try {
        if (!details) await saveBankDetails(business.id, userId, legacy);
        await updateDoc(doc(db, 'businesses', business.id), { bankDetails: deleteField() });
      } catch (err) {
        console.warn('Could not move payout details to the private record:', err);
      }
    }
  }, (err) => {
    console.warn('Could not load payout details:', err);
    onChange(legacy || null);
  });
}

export async function saveBankDetails(businessId: string, userId: string, details: BankDetails) {
  await setDoc(privateRef(businessId), {
    businessId,
    userId,
    bankDetails: { ...details, updatedAt: new Date().toISOString() }
  }, { merge: true });
}
