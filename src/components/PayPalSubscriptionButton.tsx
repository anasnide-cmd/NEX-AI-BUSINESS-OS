import React, { useEffect, useRef, useState } from 'react';
import { loadPayPalScript } from '@/services/paypalSubscriptions';
import { Loader2, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface PayPalSubscriptionButtonProps {
  planId: string;
  payPalPlanId: string;
  planName: string;
  amount: number;
  currency?: string;
  billingCycle: 'monthly' | 'yearly';
  clientId?: string;
  // Sent to PayPal as custom_id so the server can check the subscription belongs to this business.
  customId?: string;
  // Only in demo mode (no real PayPal keys) is the instant sandbox button shown.
  demoMode?: boolean;
  onSuccess: (subscriptionId: string, payerData?: any) => void;
  onError?: (err: any) => void;
  onCancel?: () => void;
}

export const PayPalSubscriptionButton: React.FC<PayPalSubscriptionButtonProps> = ({
  planId,
  payPalPlanId,
  planName,
  amount,
  currency = 'MYR',
  billingCycle,
  clientId = 'sb',
  customId,
  demoMode = true,
  onSuccess,
  onError,
  onCancel
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sdkLoading, setSdkLoading] = useState(true);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const containerId = `paypal-sub-btn-${planId}-${billingCycle}-${Math.random().toString(36).substring(2, 7)}`;

  useEffect(() => {
    let isMounted = true;
    setSdkLoading(true);
    setSdkError(null);

    loadPayPalScript(clientId, currency)
      .then((paypal) => {
        if (!isMounted) return;

        if (paypal && paypal.Buttons && containerRef.current) {
          // Clear any previous button
          containerRef.current.innerHTML = '';

          try {
            paypal.Buttons({
              style: {
                shape: 'pill',
                color: 'gold',
                layout: 'vertical',
                label: 'subscribe',
                height: 44
              },
              createSubscription: (_data: any, actions: any) => {
                return actions.subscription.create({
                  plan_id: payPalPlanId || 'P-GROWTH-MYR-M',
                  ...(customId ? { custom_id: customId } : {})
                });
              },
              onApprove: (data: any) => {
                console.log('PayPal subscription approved:', data);
                if (!data.subscriptionID) {
                  setSdkError('PayPal did not return a subscription. Please try again.');
                  onError?.(new Error('Missing subscription id'));
                  return;
                }
                onSuccess(data.subscriptionID, {
                  payerEmail: data.payer?.email_address || 'buyer@sandbox.paypal.com',
                  payerId: data.payer?.payer_id || 'PAYER-SANDBOX'
                });
              },
              onCancel: () => {
                console.log('PayPal subscription checkout cancelled');
                onCancel?.();
              },
              onError: (err: any) => {
                console.warn('PayPal button render or execution notice:', err);
                setSdkError(demoMode ? 'PayPal checkout notice: Sandbox simulation is available.' : 'PayPal checkout could not be completed. Please try again.');
                onError?.(err);
              }
            }).render(containerRef.current);
            setSdkLoading(false);
          } catch (err: any) {
            console.warn('Error creating PayPal Buttons:', err);
            setSdkError('Could not render PayPal smart buttons in this frame.');
            setSdkLoading(false);
          }
        } else {
          setSdkLoading(false);
          setSdkError('PayPal SDK unavailable.');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn('PayPal SDK load exception:', err);
        setSdkError('PayPal SDK failed to load.');
        setSdkLoading(false);
      });

    return () => {
      isMounted = false;
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [payPalPlanId, clientId, currency, billingCycle, planId, customId]);

  const handleSimulatedApproval = () => {
    setSimulating(true);
    setTimeout(() => {
      const mockSubId = `I-${Math.random().toString(36).substring(2, 8).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      onSuccess(mockSubId, {
        payerEmail: 'demo.subscriber@paypal.com',
        payerId: 'PAYER-' + Math.random().toString(36).substring(2, 8).toUpperCase()
      });
      setSimulating(false);
    }, 600);
  };

  return (
    <div className="w-full space-y-3">
      {sdkLoading && (
        <div className="flex items-center justify-center py-4 bg-zinc-50 dark:bg-zinc-800/40 rounded-xl border border-zinc-200 dark:border-zinc-700">
          <Loader2 className="w-5 h-5 text-indigo-600 animate-spin mr-2" />
          <span className="text-xs text-zinc-500 font-medium">Connecting to PayPal Subscriptions...</span>
        </div>
      )}

      {/* Official PayPal Buttons Container */}
      <div 
        ref={containerRef} 
        id={containerId} 
        className={sdkLoading ? 'hidden' : 'w-full'}
      />

      {sdkError && !demoMode && (
        <p className="text-xs text-center text-red-600 flex items-center justify-center gap-1">
          <AlertCircle className="w-3.5 h-3.5" /> {sdkError}
        </p>
      )}

      {/* Instant Sandbox Activation Fallback / Fast-Track (demo mode only) */}
      {demoMode && (
      <div className="pt-2 border-t border-dashed border-zinc-200 dark:border-zinc-800">
        <Button
          type="button"
          onClick={handleSimulatedApproval}
          disabled={simulating}
          variant="outline"
          className="w-full text-xs font-semibold py-2 h-auto gap-2 bg-gradient-to-r from-amber-50 to-amber-100 hover:from-amber-100 hover:to-amber-200 text-amber-900 border-amber-300 dark:from-amber-950/40 dark:to-amber-900/30 dark:text-amber-200 dark:border-amber-800"
        >
          {simulating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Simulating PayPal Approval...</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Subscribe via PayPal Instant Checkout (Sandbox)</span>
            </>
          )}
        </Button>
        <p className="text-[10px] text-center text-zinc-400 dark:text-zinc-500 mt-1">
          Supports real PayPal Subscriptions API with instant sandbox validation.
        </p>
      </div>
      )}
    </div>
  );
};
