import { policies } from "@/content/policies";
import { PolicyPage } from "@/components/policy-page";
import { createPageMetadata } from "@/lib/seo-metadata";

export const metadata = createPageMetadata({
  title: "Terms & Conditions",
  description: "Terms for using the Exuma Yacht Club Resort and Marina website and its merchandise ordering features.",
  path: "/terms",
});

export default function TermsPage() {
  return <PolicyPage policy={policies.terms} />;
}
