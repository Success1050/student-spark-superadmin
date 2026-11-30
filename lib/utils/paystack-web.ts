export function normalizePaystackEmail(email?: string | null): string {
  const cleaned = String(email || "").trim().toLowerCase();
  const normalized = cleaned.endsWith(".spark")
    ? cleaned.replace(/\.spark$/, ".studentspark.ng")
    : cleaned;
  const isValid =
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,10}$/i.test(normalized) &&
    !/\.(spark|local|test|invalid)$/i.test(normalized);
  return isValid ? normalized : "student@studentspark.ng";
}

export async function launchPaystackCheckout(options: {
  key?: string;
  email?: string | null;
  amountKobo: number;
  reference: string;
  subaccountCode?: string;
  splitCode?: string;
  transactionChargeKobo?: number;
  bearer?: "account" | "subaccount";
  metadata?: Record<string, any>;
  onSuccess: (reference: string) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const publicKey =
    options.key || process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || "";

  if (!publicKey) {
    throw new Error(
      "Paystack public key is not configured (NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY).",
    );
  }

  const mod = await import("@paystack/inline-js");
  const PaystackPop = mod.default;
  const popup = new PaystackPop();

  popup.newTransaction({
    key: publicKey,
    email: normalizePaystackEmail(options.email),
    amount: Math.round(options.amountKobo),
    reference: options.reference,
    ...(options.subaccountCode ? { subaccountCode: options.subaccountCode } : {}),
    ...(options.splitCode ? { split_code: options.splitCode } : {}),
    ...(options.subaccountCode && options.transactionChargeKobo
      ? {
          transactionCharge: Math.round(options.transactionChargeKobo),
          bearer: options.bearer || "account",
        }
      : {}),
    ...(options.metadata ? { metadata: options.metadata } : {}),
    onSuccess: (tx: { reference?: string }) => {
      void options.onSuccess(tx?.reference || options.reference);
    },
    onCancel: () => {
      options.onCancel?.();
    },
  });
}
