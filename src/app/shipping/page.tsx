import { policies } from "@/content/policies";
import { PolicyPage } from "@/components/policy-page";
import { createPageMetadata } from "@/lib/seo-metadata";

export const metadata = createPageMetadata({
  title: "Shipping & Returns",
  description: "Shipping, delivery, returns and exchange information for Exuma Yacht Club merchandise orders.",
  path: "/shipping",
});

export default function ShippingPage() {
  return <PolicyPage policy={policies.shipping} />;
}
