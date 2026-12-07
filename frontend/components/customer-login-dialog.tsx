import { useNavigate } from "react-router"
import { ShoppingBagIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type CustomerLoginDialogProps = {
  open: boolean
  from: string
  onClose: () => void
}

export function CustomerLoginDialog({
  open,
  from,
  onClose,
}: CustomerLoginDialogProps) {
  const navigate = useNavigate()

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="items-center text-center">
          <div className="mb-1 flex size-11 items-center justify-center rounded-full bg-muted text-foreground">
            <ShoppingBagIcon className="size-5" />
          </div>
          <DialogTitle>Masuk untuk Melanjutkan</DialogTitle>
          <DialogDescription>
            Masuk atau daftar sebagai customer untuk menyimpan keranjang dan melanjutkan checkout.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            onClick={() => {
              onClose()
              navigate("/signup", { state: { from } })
            }}
          >
            Daftar Akun
          </Button>
          <Button
            onClick={() => {
              onClose()
              navigate("/login", { state: { from } })
            }}
          >
            Masuk Sekarang
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
