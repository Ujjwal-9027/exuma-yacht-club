import { policies } from "@/content/policies";
import { PolicyPage } from "@/components/policy-page";
import { createPageMetadata } from "@/lib/seo-metadata";

export const metadata = createPageMetadata({
  title: "Privacy Policy",
  description: "How Exuma Yacht Club Resort and Marina uses information submitted through its website, enquiries and merchandise orders.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return <PolicyPage policy={policies.privacy} />;
}
