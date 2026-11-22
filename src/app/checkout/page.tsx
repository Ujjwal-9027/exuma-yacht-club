import type { Metadata } from "next";
import { Container } from "@/components/ui";
import { CheckoutForm } from "@/components/checkout-form";
import { getPaymentProvider } from "@/lib/payments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Checkout",
  description: "Place an order from the Exuma Yacht Club gift shop.",
  robots: { index: false },
};

export default function CheckoutPage() {
  const paymentProvider = getPaymentProvider();
  return (
    <section className="py-14 lg:py-20">
      <Container>
        <p className="overline-label">Gift Shop</p>
        <h1 className="mt-3 font-display text-4xl text-navy-900">Checkout</h1>
        <div className="mt-10">
          <CheckoutForm
            paymentProvider={paymentProvider.id}
            paypalClientId={
              paymentProvider.id === "paypal"
                ? process.env.PAYPAL_CLIENT_ID?.trim()
                : undefined
            }
          />
        </div>
      </Container>
    </section>
  );
}
