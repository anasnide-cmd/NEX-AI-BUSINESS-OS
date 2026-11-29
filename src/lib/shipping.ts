/**
 * Delivery charges for storefront checkout, shared by the storefront and the server so the
 * price a shopper sees is the price PayPal charges. Sellers set them in the Storefront
 * builder (storefrontConfig.shipping). Stores that haven't set any keep the old behaviour:
 * no delivery charge at checkout, with delivery arranged by the store.
 */
export interface ShippingSettings {
  enabled?: boolean;
  westFee?: number;    // Peninsular Malaysia
  eastFee?: number;    // Sabah, Sarawak, Labuan
  freeOver?: number;   // free delivery when the subtotal reaches this (0 = never)
  pickup?: boolean;    // allow self pickup
}

export type DeliveryOption = 'standard' | 'west' | 'east' | 'pickup';

export interface DeliveryChoice {
  id: DeliveryOption;
  label: string;
  fee: number;
}

const toMoney = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
};

export function deliveryChoices(settings: ShippingSettings | undefined | null, subtotal: number): DeliveryChoice[] {
  if (!settings?.enabled) {
    return [{ id: 'standard', label: 'Delivery arranged by the store', fee: 0 }];
  }
  const freeOver = toMoney(settings.freeOver);
  const free = freeOver > 0 && subtotal >= freeOver;
  const choices: DeliveryChoice[] = [
    { id: 'west', label: 'Delivery to Peninsular Malaysia', fee: free ? 0 : toMoney(settings.westFee) },
    { id: 'east', label: 'Delivery to Sabah / Sarawak / Labuan', fee: free ? 0 : toMoney(settings.eastFee) }
  ];
  if (settings.pickup) choices.push({ id: 'pickup', label: 'Self pickup', fee: 0 });
  return choices;
}

/** The chosen option, or null if it isn't offered by this store. */
export function findDeliveryChoice(settings: ShippingSettings | undefined | null, subtotal: number, id: unknown): DeliveryChoice | null {
  return deliveryChoices(settings, subtotal).find(c => c.id === id) || null;
}
