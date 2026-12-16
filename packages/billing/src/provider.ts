export type CheckoutResult = {
  provider: "manual" | "stripe";
  status: "unavailable";
  reason: string;
};

/**
 * A billing provider may create a checkout session later.
 * It must not mark a transaction paid. Manual assignment of a plan is an
 * administrator action, separate from payment.
 */
export interface BillingProvider {
  readonly kind: "manual" | "stripe";
  startCheckout(input: { organizationId: string; planCode: string }): Promise<CheckoutResult>;
}

export class ManualBillingProvider implements BillingProvider {
  readonly kind = "manual" as const;

  startCheckout(): Promise<CheckoutResult> {
    return Promise.resolve({
      provider: "manual",
      status: "unavailable",
      reason: "No payment provider is connected.",
    });
  }
}

export class StripeBillingProvider implements BillingProvider {
  readonly kind = "stripe" as const;

  startCheckout(): Promise<CheckoutResult> {
    return Promise.resolve({
      provider: "stripe",
      status: "unavailable",
      reason: "Stripe is not connected.",
    });
  }
}

export function billingProvider(): BillingProvider {
  return new ManualBillingProvider();
}
