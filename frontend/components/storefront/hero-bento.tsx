import { Link } from "react-router"
import { ArrowRightIcon, ImageIcon, SparklesIcon } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import watchLuxuryImg from "../../src/assets/hero/watch-luxury.png"
import watchSmartImg from "../../src/assets/hero/watch-smart.png"
import watchSportImg from "../../src/assets/hero/watch-sport.png"

export type HeroBentoConfig = {
  card1: {
    title: string
    description: string
    ctaLabel: string
    targetCategory?: string
    image: string | null
    imageAlt: string
  }
  card2: {
    title: string
    description: string
    ctaLabel: string
    targetCategory?: string
    image: string | null
    imageAlt: string
  }
  card3: {
    title: string
    ctaLabel: string
    targetCategory?: string
    image: string | null
    imageAlt: string
  }
  card4: {
    title: string
    ctaLabel: string
  }
}

export const HERO_BENTO_CONFIG: HeroBentoConfig = {
  card1: {
    title: "Luxury Chronograph",
    description:
      "Desain presisi, material tahan lama, dan karakter horologi ikonik untuk melengkapi gaya istimewa Anda.",
    ctaLabel: "Beli Sekarang",
    targetCategory: "Jam Tangan Luxury",
    image: watchLuxuryImg,
    imageAlt: "Jam tangan Luxury Chronograph transparan",
  },
  card2: {
    title: "Smartwatch Series",
    description:
      "Pantau kebugaran, notifikasi pintar, dan gaya modern dalam satu perangkat ringan berlayar jernih.",
    ctaLabel: "Lihat Koleksi",
    targetCategory: "Smartwatch",
    image: watchSmartImg,
    imageAlt: "Jam tangan Smartwatch Series transparan",
  },
  card3: {
    title: "Sport & Rugged Series",
    ctaLabel: "Jelajahi",
    targetCategory: "Jam Tangan Pria",
    image: watchSportImg,
    imageAlt: "Jam tangan Sport & Rugged transparan",
  },
  card4: {
    title: "Temukan Jam Ideal dengan Pakar",
    ctaLabel: "Konsultasi ES",
  },
}

type PngPlacementProps = {
  image: string | null
  alt: string
  slotLabel: string
  className?: string
  imageClassName?: string
}

function PngPlacement({
  image,
  alt,
  slotLabel,
  className,
  imageClassName,
}: PngPlacementProps) {
  if (image) {
    return (
      <div className={cn("pointer-events-none select-none", className)}>
        <img
          src={image}
          alt={alt}
          className={cn(
            "size-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.18)]",
            imageClassName
          )}
        />
      </div>
    )
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-foreground/20 bg-background/45 p-3 text-center text-muted-foreground backdrop-blur-xs",
        className
      )}
    >
      <ImageIcon className="size-5 opacity-70" />
      <span className="text-[11px] font-medium leading-tight">{slotLabel}</span>
    </div>
  )
}

type HeroBentoProps = {
  onSelectCategory?: (category: string) => void
  config?: HeroBentoConfig
}

export function HeroBento({
  onSelectCategory,
  config = HERO_BENTO_CONFIG,
}: HeroBentoProps) {
  function scrollToCatalog(category?: string) {
    if (category && onSelectCategory) {
      onSelectCategory(category)
    }
    document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <section
      aria-label="Sorotan utama"
      className="grid gap-4 lg:h-[520px] lg:grid-cols-3 lg:grid-rows-2"
    >
      {/* Card 1 (Kiri, Full Height): Teks di atas, PNG transparan di kanan-bawah */}
      <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-2xl border bg-muted/60 p-7 lg:row-span-2 lg:min-h-0">
        <div className="relative z-10 flex max-w-xs flex-col items-start gap-3">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {config.card1.title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {config.card1.description}
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-1 bg-background"
            onClick={() => scrollToCatalog(config.card1.targetCategory)}
          >
            {config.card1.ctaLabel}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>

        <PngPlacement
          image={config.card1.image}
          alt={config.card1.imageAlt}
          slotLabel="Slot PNG #1 (Transparan)"
          className="mt-6 h-48 w-4/5 self-end lg:absolute lg:right-4 lg:bottom-4 lg:mt-0 lg:h-[52%] lg:w-[78%]"
          imageClassName="object-right-bottom"
        />
      </div>

      {/* Card 2 (Tengah, Full Height): PNG transparan di atas-tengah, teks di bawah */}
      <div className="relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-2xl border border-amber-500/15 bg-amber-500/8 p-7 lg:row-span-2 lg:min-h-0">
        <PngPlacement
          image={config.card2.image}
          alt={config.card2.imageAlt}
          slotLabel="Slot PNG #2 (Transparan)"
          className="mb-6 h-48 w-4/5 self-center lg:absolute lg:inset-x-6 lg:top-4 lg:mb-0 lg:h-[54%] lg:w-auto"
          imageClassName="object-top"
        />

        <div className="relative z-10 flex flex-col items-start gap-3">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {config.card2.title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {config.card2.description}
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-1 bg-background"
            onClick={() => scrollToCatalog(config.card2.targetCategory)}
          >
            {config.card2.ctaLabel}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>

      {/* Card 3 (Kanan Atas, Half Height): Judul + CTA di kiri, PNG transparan di kanan-bawah */}
      <div className="relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-2xl border border-sky-500/15 bg-sky-500/8 p-6 lg:min-h-0">
        <div className="relative z-10 flex max-w-[62%] flex-col items-start gap-3">
          <h2 className="text-xl font-bold leading-snug tracking-tight sm:text-2xl">
            {config.card3.title}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-background"
            onClick={() => scrollToCatalog(config.card3.targetCategory)}
          >
            {config.card3.ctaLabel}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>

        <PngPlacement
          image={config.card3.image}
          alt={config.card3.imageAlt}
          slotLabel="Slot PNG #3 (Transparan)"
          className="mt-4 h-28 w-40 self-end lg:absolute lg:right-3 lg:bottom-3 lg:mt-0 lg:h-[68%] lg:w-[44%]"
          imageClassName="object-right-bottom"
        />
      </div>

      {/* Card 4 (Kanan Bawah, Half Height): Khusus tombol ke Konsultan ES */}
      <div className="relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-2xl border bg-muted/60 p-6 lg:min-h-0">
        <div className="relative z-10 flex max-w-[66%] flex-col items-start gap-3">
          <h2 className="text-xl font-bold leading-snug tracking-tight sm:text-2xl">
            {config.card4.title}
          </h2>
          <Button
            variant="outline"
            size="sm"
            className="bg-background"
            render={<Link to="/advisor" />}
          >
            {config.card4.ctaLabel}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>

        <div className="pointer-events-none mt-4 flex size-24 items-center justify-center self-end rounded-2xl border bg-background/70 text-foreground/80 lg:absolute lg:right-4 lg:bottom-4 lg:mt-0 lg:size-28">
          <SparklesIcon className="size-10" />
        </div>
      </div>
    </section>
  )
}
