import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StripePaymentSuccess } from "@/components/stripe-payment-success";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Payment Confirmation",
  robots: { index: false },
};

export default async function StripeSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  if (!order || !/^EYC-[A-Z0-9]+$/.test(order)) notFound();
  return <StripePaymentSuccess orderNumber={order} />;
}
