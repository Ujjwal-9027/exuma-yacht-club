import type { Metadata } from "next";
import { PackageSearch } from "lucide-react";
import { Container } from "@/components/ui";
import { OrderLookupForm } from "@/components/order-lookup-form";

export const metadata: Metadata = {
  title: "Find Your Order",
  description: "Securely look up your Exuma Yacht Club shop order by email address or order number.",
  robots: { index: false },
};

export default function OrderLookupPage() {
  return (
    <section className="pt-20 pb-14 lg:py-20">
      <Container className="max-w-5xl">
        <div className="grid gap-10 border border-sand-300 bg-white p-7 sm:p-10 md:grid-cols-[0.8fr_1fr] md:gap-14 md:p-14">
          <div>
            <PackageSearch className="h-10 w-10 text-gold-600" strokeWidth={1.5} aria-hidden="true" />
            <p className="overline-label mt-6">Exuma Yacht Club Shop</p>
            <h1 className="mt-3 font-display text-3xl leading-tight text-navy-900 sm:text-4xl">Find your order</h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-500">
              Enter the email address used at checkout or your order number. We’ll email a one-time code to the address on the order before showing its details.
            </p>
          </div>
          <div>
            <OrderLookupForm />
            <p className="mt-5 text-center text-xs leading-relaxed text-ink-400">
              Can’t access that email? <a href="/contact" className="font-semibold text-navy-900 underline underline-offset-4">Contact the shop</a> for help.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
