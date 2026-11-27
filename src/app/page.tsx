import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin, Phone, Radio, ShoppingBag } from "lucide-react";
import { site } from "@/lib/site";
import { getActiveProducts } from "@/lib/products";
import { ButtonLink, Container, SectionHeading } from "@/components/ui";
import { Reveal } from "@/components/reveal";
import { AnchorMark } from "@/components/logo";
import { getHomepageMerchandise } from "@/lib/product-utils";
import { HomepageMerchandiseShowcase } from "@/components/homepage-merchandise-showcase";
import { DifferenceCardGrid } from "@/components/difference-card-grid";
import { EditorialGallery } from "@/components/editorial-gallery";
import { getPublicAssetPath } from "@/lib/public-assets";

export const dynamic = "force-dynamic";

const differenceCards = [
  {
    icon: "waves",
    title: "Waterfront Accommodation",
    highlight: "Stay by Elizabeth Harbour",
    description: "Comfortable rooms in the heart of George Town.",
    detail: "Comfortable waterfront rooms in the heart of George Town.",
  },
  {
    icon: "ship",
    title: "Marina & Dockage",
    highlight: "Arrive by water",
    description: "A working marina on the edge of Elizabeth Harbour.",
    detail: "A working marina with dockage and waterfront services.",
  },
  {
    icon: "dining",
    title: "Dining",
    highlight: "Waterfront restaurant coming soon",
    description:
      "A newly renovated restaurant and bar is expected in December 2026.",
    detail: "Restaurant and bar expected to open in December 2026.",
  },
  {
    icon: "compass",
    title: "Exuma Experiences",
    highlight: "Island life just beyond the dock",
    description: "Explore Stocking Island and the wider Exumas.",
    detail: "Set out from EYC for beaches, harbour life and island adventures.",
  },
] as const;

const exploreCards = [
  {
    overline: "The Location",
    title: "George Town at Your Door",
    text: "Stay in the heart of George Town, with the harbour, shops and local island life all within easy reach.",
    image: getPublicAssetPath("/images/Marina/marina-docks.jpg"),
    imageAlt: "Sailboats and yachts moored along the docks at Exuma Yacht Club",
    href: "/stay",
    cta: "Discover the Location",
  },
  {
    overline: "The Island Beyond",
    title: "Stocking Island Beaches",
    text: "Take a five-minute boat taxi from the EYC dock and spend the day on Stocking Island's famous beaches.",
    image: getPublicAssetPath("/images/destination-hero.jpg"),
    imageAlt: "Turquoise water and a sandy beach in the Exuma islands",
    href: "/attractions",
    cta: "Explore Exuma",
  },
];

export default async function HomePage() {
  const products = await getActiveProducts();
  const merchandise = getHomepageMerchandise(products);

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative flex h-[72svh] min-h-[580px] max-h-[700px] items-center overflow-hidden bg-navy-950">
        <video
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/test/hero-poster.webp"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center"
        >
          <source src="/videos/EYC-Hero.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-black/5" aria-hidden="true" />
        <div
          className="absolute inset-0 bg-gradient-to-r from-navy-950/70 via-navy-950/35 to-transparent"
          aria-hidden="true"
        />
        <Container className="relative w-full py-20 sm:py-24">
          <Reveal className="max-w-2xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.3)]">
            <p className="overline-label !text-gold-400">
              GEORGE TOWN · GREAT EXUMA · THE BAHAMAS
            </p>
            <h1 className="mt-5 max-w-2xl font-display text-xl leading-[1.04] font-medium text-ivory-50 sm:text-3xl lg:text-5xl">
              Exuma Yacht Club — More Than Just a Marina.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ivory-100/90 sm:text-lg">
              Stay in the heart of George Town, with the waterfront at your door
              and Stocking Island beaches just a five-minute boat taxi away.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/stay" variant="gold">
                Plan Your Stay
              </ButtonLink>
              <ButtonLink href="/attractions" variant="outlineLight">
                Explore Exuma
              </ButtonLink>
            </div>
            <div className="mt-9 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-ivory-100/75">
              <AnchorMark className="h-4 w-4 text-gold-400" />
              <span>ELIZABETH HARBOUR · EXUMA, BAHAMAS</span>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* ── Main offerings ──────────────────────────────────── */}
      <section
        aria-labelledby="offerings-heading"
        className="border-b border-sand-200 bg-ivory-100 py-12 lg:py-16"
      >
        <Container>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="overline-label">Make It Your Base</p>
              <h2
                id="offerings-heading"
                className="mt-2 font-display text-3xl leading-tight text-navy-900 sm:text-4xl"
              >
                Everything starts at EYC
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-ink-500">
              Stay, shop and arrive by water in the heart of George Town.
            </p>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                title: "BOOK A ROOM",
                description:
                  "Discover waterfront accommodation in the heart of George Town.",
                cta: "EXPLORE ROOMS",
                href: "/stay",
                image: getPublicAssetPath("/images/stay-room.jpg"),
                imageAlt: "Waterfront accommodation room at Exuma Yacht Club",
              },
              {
                title: "ONLINE SHOP",
                description:
                  "Shop EYC apparel, accessories and island-inspired merchandise.",
                cta: "SHOP NOW",
                href: "/shop",
                image: getPublicAssetPath("/images/Shop/hero1.jpg"),
                imageAlt: "Exuma Yacht Club merchandise",
              },
              {
                title: "MARINA & DOCKAGE",
                description:
                  "Discover the marina and waterfront services at Exuma Yacht Club.",
                cta: "EXPLORE MARINA",
                href: "/marina",
                image: getPublicAssetPath("/images/Marina/marina-docks.jpg"),
                imageAlt: "Boats moored at Exuma Yacht Club marina",
              },
            ].map((card) => (
              <div key={card.title} className="h-full">
                <Link
                  href={card.href}
                  className="group flex h-full transform-gpu flex-col overflow-hidden border border-sand-300 bg-white transition-[box-shadow,border-color,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform hover:-translate-y-1 hover:border-gold-500 hover:shadow-[0_18px_35px_rgba(12,39,51,0.18)] motion-reduce:transform-none motion-reduce:transition-none"
                >
                  <div className="relative aspect-[4/3]">
                    <Image
                      src={card.image}
                      alt={card.imageAlt}
                      fill
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <h3 className="font-display text-xl text-navy-900">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-500">
                      {card.description}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-navy-900 transition-colors group-hover:text-gold-600">
                      {card.cta}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ── EYC highlights ──────────────────────────────────── */}
      <section
        aria-labelledby="difference-heading"
        className="border-b border-sand-200 bg-ivory-100 py-12 lg:py-14"
      >
        <Container>
          <div className="max-w-3xl">
            <p className="overline-label">The EYC Difference</p>
            <h2
              id="difference-heading"
              className="mt-2 font-display text-2xl leading-tight text-navy-900 sm:text-3xl"
            >
              A waterfront base for your Exuma days
            </h2>
          </div>
          <DifferenceCardGrid cards={differenceCards} layout="compact" />
        </Container>
      </section>

      {/* ── The EYC Collection ──────────────────────────────── */}
      <section
        aria-labelledby="collection-heading"
        className="border-y border-navy-800 bg-navy-950 py-20 lg:py-28"
      >
        <Container>
          <div className="max-w-3xl">
            <p className="overline-label !text-gold-400">The EYC Collection</p>
            <h2
              id="collection-heading"
              className="mt-3 font-display text-3xl leading-tight text-ivory-50 sm:text-4xl lg:text-5xl"
            >
              A Little Piece of Exuma to Take With You
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-ivory-100/70 sm:text-lg">
              Explore Exuma Yacht Club merchandise and island-inspired
              essentials, available through our online shop.
            </p>
          </div>
          <div className="mt-11">
            <div className="min-w-0">
              {merchandise.featured ? (
                <>
                  <HomepageMerchandiseShowcase
                    featured={merchandise.featured}
                    featuredReason={merchandise.featuredReason!}
                    supporting={merchandise.supporting}
                  />
                  <Reveal delay={160} className="mt-10 flex justify-center">
                    <ButtonLink href="/shop" variant="gold">
                      <ShoppingBag
                        className="h-4 w-4"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      Shop the Collection
                    </ButtonLink>
                  </Reveal>
                </>
              ) : (
                <div className="flex h-full flex-col justify-center border border-white/15 bg-white/5 p-8">
                  <p className="text-sm leading-relaxed text-ivory-100/70">
                    The collection is being prepared for the online shop. Visit
                    the store for current merchandise and availability.
                  </p>
                </div>
              )}
            </div>
          </div>
        </Container>
      </section>

      {/* ── Exuma experiences ──────────────────────────────── */}
      <section aria-labelledby="explore-heading" className="py-16 lg:py-20">
        <Container>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <SectionHeading
              overline="Explore Exuma"
              title="Step beyond the waterfront"
              lede="Make the most of George Town and the beaches of Stocking Island from your EYC base."
            />
            <Reveal delay={120}>
              <ButtonLink
                href="/attractions"
                variant="outline"
                className="shrink-0"
              >
                Explore Exuma
              </ButtonLink>
            </Reveal>
          </div>

          <h2 id="explore-heading" className="sr-only">
            Explore Exuma Yacht Club
          </h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {exploreCards.map((card, i) => (
              <Reveal key={card.title} delay={i * 80}>
                <article className="flex h-full flex-col border border-sand-300 bg-white">
                  <Link href={card.href} className="group block">
                    <div className="relative aspect-[4/3] border-b border-sand-200">
                      <Image
                        src={card.image}
                        alt={card.imageAlt}
                        fill
                        sizes="(min-width: 640px) 50vw, 100vw"
                        className="object-cover transition-none"
                      />
                    </div>
                    <div className="p-6">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">
                        {card.overline}
                      </p>
                      <h3 className="mt-2 font-display text-xl text-navy-900">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-500">
                        {card.text}
                      </p>
                    </div>
                  </Link>
                  <div className="mt-auto px-6 pb-6">
                    <Link
                      href={card.href}
                      className="group inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-navy-900 transition-colors hover:text-gold-600"
                    >
                      <span className="underline decoration-transparent decoration-1 underline-offset-4 transition-[decoration-color,color] group-hover:decoration-gold-600">
                        {card.cta}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* ── Gallery strip ────────────────────────────────────── */}
      <section aria-labelledby="gallery-heading" className="py-20 lg:py-24">
        <Container>
          <h2 id="gallery-heading" className="sr-only">
            Gallery
          </h2>
          <EditorialGallery />
        </Container>
      </section>

      {/* ── Location & contact ───────────────────────────────── */}
      <section
        aria-labelledby="location-heading"
        className="border-t border-sand-200 bg-ivory-100 py-20 lg:py-28"
      >
        <Container>
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <SectionHeading
                overline="Location & Contact"
                title="Find us on Queen's Highway"
                lede="On the waterfront in George Town, Great Exuma — across from the grocery and liquor stores, minutes from the airport by taxi."
              />
              <h2 id="location-heading" className="sr-only">
                Location & Contact
              </h2>
              <div className="mt-9 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    icon: MapPin,
                    label: "Address",
                    value: `${site.address.street}, ${site.address.locality}, ${site.address.country}`,
                    href: null,
                  },
                  {
                    icon: Phone,
                    label: "Dock Office",
                    value: site.phone.label,
                    href: site.phone.href,
                  },
                  {
                    icon: Phone,
                    label: "WhatsApp",
                    value: site.whatsapp.label,
                    href: site.whatsapp.href,
                  },
                  {
                    icon: Radio,
                    label: "Channel",
                    value: site.vhf,
                    href: null,
                  },
                ].map((item) => (
                  <Reveal key={item.label}>
                    <div className="lift-card flex h-full items-start gap-4 rounded-xl border border-sand-300 bg-white p-5">
                      <item.icon
                        className="mt-0.5 h-5 w-5 shrink-0 text-gold-600"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">
                          {item.label}
                        </p>
                        {item.href ? (
                          <a
                            href={item.href}
                            target={
                              item.href.startsWith("http")
                                ? "_blank"
                                : undefined
                            }
                            rel={
                              item.href.startsWith("http")
                                ? "noopener noreferrer"
                                : undefined
                            }
                            className="mt-1 block text-[15px] font-medium leading-snug text-navy-900 hover:text-gold-600"
                          >
                            {item.value}
                          </a>
                        ) : (
                          <p className="mt-1 text-[15px] font-medium leading-snug text-navy-900">
                            {item.value}
                          </p>
                        )}
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
              <Reveal delay={140} className="mt-8">
                <ButtonLink href="/contact" variant="primary">
                  Contact the Team
                </ButtonLink>
              </Reveal>
            </div>
            <Reveal delay={100}>
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center border border-sand-300 bg-ivory-100 p-8 text-center">
                <MapPin className="h-8 w-8 text-gold-700" aria-hidden="true" />
                <h3 className="mt-4 font-display text-2xl text-navy-900">
                  Find Us on Elizabeth Harbour
                </h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-700">
                  Queen&apos;s Highway, George Town, Great Exuma, The Bahamas
                </p>
                <p className="mt-2 text-xs font-medium text-ink-700">
                  {site.coordinates.display}
                </p>
                <ButtonLink
                  href={site.googleMapsReviewsUrl}
                  variant="primary"
                  external
                  className="mt-6"
                >
                  Open Google Maps
                </ButtonLink>
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* ── Closing band ─────────────────────────────────────── */}
      <section
        aria-label="Google reviews"
        className="bg-navy-900 py-16 lg:py-20"
      >
        <Container className="flex flex-col items-center text-center">
          <Reveal>
            <AnchorMark className="h-9 w-9 text-gold-400" />
            <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold-400">
              Google Reviews
            </p>
            <h2 className="mt-4 max-w-2xl font-display text-3xl leading-[1.15] font-medium text-ivory-50 sm:text-4xl">
              Hear from guests who have visited Exuma Yacht Club.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-ivory-100/70">
              Read the latest guest feedback, ratings and visit details on our
              Google Maps listing.
            </p>
            <div className="mt-9 flex justify-center">
              <ButtonLink
                href={site.googleMapsReviewsUrl}
                variant="gold"
                external
              >
                Read reviews on Google Maps
              </ButtonLink>
            </div>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
