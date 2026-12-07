import { CheckIcon } from "lucide-react"
import { cn } from "cn"

type CheckoutStepperProps = {
  currentStep: 1 | 2 | 3
}

const STEPS = [
  { step: 1 as const, label: "Keranjang" },
  { step: 2 as const, label: "Pengiriman & Alamat" },
  { step: 3 as const, label: "Pembayaran" },
]

export function CheckoutStepper({ currentStep }: CheckoutStepperProps) {
  return (
    <nav aria-label="Tahap checkout" className="mb-8">
      <ol className="flex items-center justify-center gap-2 sm:gap-4">
        {STEPS.map((item, index) => {
          const completed = item.step < currentStep
          const active = item.step === currentStep
          return (
            <li key={item.step} className="flex items-center gap-2 sm:gap-4">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors",
                    completed && "border-primary bg-primary text-primary-foreground",
                    active && "border-primary bg-primary text-primary-foreground",
                    !completed && !active && "border-border bg-muted text-muted-foreground"
                  )}
                >
                  {completed ? <CheckIcon className="size-3.5" /> : item.step}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium sm:text-sm",
                    active || completed ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {item.label}
                </span>
              </div>
              {index < STEPS.length - 1 && (
                <div
                  className={cn(
                    "h-px w-6 sm:w-14",
                    completed ? "bg-primary" : "bg-border"
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
