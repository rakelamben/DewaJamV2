import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { useSearchParams } from "react-router"
import {
  InboxIcon,
  MailOpenIcon,
  RefreshCwIcon,
  ReplyIcon,
  SearchIcon,
  SendIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "cn"
import { formatRoleLabel } from "../../../lib/roles"
import {
  getInternalMessages,
  getInternalPersonnel,
  markInternalMessageRead,
  sendInternalMessage,
  type InternalMessage,
  type InternalPersonnel,
} from "../../../lib/api"
import { useAuth } from "../../auth/AuthContext"

export default function MessagesPage() {
  const { session, profile, can } = useAuth()
  const [searchParams] = useSearchParams()
  const canSend = can("oas.messages.send")

  const [messages, setMessages] = useState<InternalMessage[]>([])
  const [people, setPeople] = useState<InternalPersonnel[]>([])
  const [messagesLoading, setMessagesLoading] = useState(true)
  const [peopleLoading, setPeopleLoading] = useState(true)

  // View & filter
  const [mailbox, setMailbox] = useState<"inbox" | "sent">("inbox")
  const [search, setSearch] = useState("")

  // Compose form
  const [receiver, setReceiver] = useState(() => searchParams.get("to") ?? "")
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [sending, setSending] = useState(false)
  const bodyInputRef = useRef<HTMLTextAreaElement | null>(null)

  // Detail Sheet
  const [selected, setSelected] = useState<InternalMessage | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  useEffect(() => {
    const toParam = searchParams.get("to")
    if (toParam) setReceiver(toParam)
  }, [searchParams])

  const loadMessages = useCallback(async () => {
    if (!session?.access_token) return
    setMessagesLoading(true)
    try {
      setMessages(await getInternalMessages(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Pesan gagal dimuat."
      )
    } finally {
      setMessagesLoading(false)
    }
  }, [session?.access_token])

  const loadPersonnel = useCallback(async () => {
    if (!session?.access_token) return
    setPeopleLoading(true)
    try {
      setPeople(await getInternalPersonnel(session.access_token))
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Direktori personnel gagal dimuat."
      )
    } finally {
      setPeopleLoading(false)
    }
  }, [session?.access_token])

  useEffect(() => {
    void loadMessages()
    void loadPersonnel()
  }, [loadMessages, loadPersonnel])

  const peopleMap = useMemo(() => {
    const map = new Map<string, InternalPersonnel>()
    for (const p of people) map.set(p.personnel_id, p)
    return map
  }, [people])

  const myId = profile?.entity_id ?? ""

  const inboxMessages = useMemo(
    () =>
      messages.filter(
        (m) =>
          m.sender_id !== myId ||
          m.receiver_id === myId ||
          Boolean(m.target_role)
      ),
    [messages, myId]
  )

  const sentMessages = useMemo(
    () => messages.filter((m) => m.sender_id === myId),
    [messages, myId]
  )

  const unreadCount = useMemo(
    () => inboxMessages.filter((m) => !m.is_read && m.sender_id !== myId).length,
    [inboxMessages, myId]
  )

  const visibleMessages = useMemo(() => {
    const base = mailbox === "inbox" ? inboxMessages : sentMessages
    const q = search.toLowerCase().trim()
    if (!q) return base
    return base.filter((m) => {
      const senderName = peopleMap.get(m.sender_id)?.nama ?? ""
      const receiverName = m.receiver_id
        ? peopleMap.get(m.receiver_id)?.nama ?? ""
        : ""
      return [m.subject, m.body, senderName, receiverName].some((val) =>
        val?.toLowerCase().includes(q)
      )
    })
  }, [mailbox, inboxMessages, sentMessages, search, peopleMap])

  function formatPersonName(personnelId: string | null | undefined, fallback = "Sistem") {
    if (!personnelId) return fallback
    if (personnelId === myId) return `${profile?.name || "Anda"} (Anda)`
    const person = peopleMap.get(personnelId)
    return person ? `${person.nama} — ${formatRoleLabel(person.role || person.personnel_type)}` : personnelId
  }

  async function openMessage(message: InternalMessage) {
    setSelected(message)
    setDetailOpen(true)
    if (!session?.access_token || message.is_read || message.sender_id === myId) {
      return
    }
    try {
      await markInternalMessageRead(session.access_token, message.message_id)
      setMessages((current) =>
        current.map((item) =>
          item.message_id === message.message_id
            ? { ...item, is_read: true }
            : item
        )
      )
      setSelected((prev) =>
        prev && prev.message_id === message.message_id
          ? { ...prev, is_read: true }
          : prev
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Status pesan gagal diperbarui."
      )
    }
  }

  function replyToMessage(message: InternalMessage) {
    const replyTarget =
      message.sender_id === myId ? message.receiver_id ?? "" : message.sender_id
    if (replyTarget) setReceiver(replyTarget)
    const rawSubject = message.subject?.trim() || "Pesan internal"
    setSubject(rawSubject.startsWith("Re:") ? rawSubject : `Re: ${rawSubject}`)
    setDetailOpen(false)
    setTimeout(() => bodyInputRef.current?.focus(), 150)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!session?.access_token || !canSend || !receiver || !body.trim()) return
    setSending(true)
    try {
      await sendInternalMessage(session.access_token, {
        receiver_id: receiver,
        subject: subject.trim() || undefined,
        body: body.trim(),
      })
      setReceiver("")
      setSubject("")
      setBody("")
      await loadMessages()
      toast.success("Pesan berhasil dikirim.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Pesan gagal dikirim."
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pesan Internal</h1>
          <p className="text-sm text-muted-foreground">
            Komunikasi dan koordinasi antar-personel toko.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4"
          onClick={() => void loadMessages()}
          disabled={messagesLoading}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={messagesLoading ? "animate-spin" : undefined}
          />
          Refresh
        </Button>
      </div>

      <div
        className={
          canSend
            ? "grid items-start gap-6 lg:grid-cols-[1fr_360px]"
            : "grid gap-6"
        }
      >
        <Card>
          <CardHeader className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ToggleGroup
                value={[mailbox]}
                onValueChange={(values) => {
                  const next = values.find((v) => v !== mailbox) ?? values[0]
                  if (next) setMailbox(next as typeof mailbox)
                }}
                variant="outline"
                className="flex flex-wrap gap-1.5"
              >
                <ToggleGroupItem value="inbox" className="h-10 gap-2 px-3.5 text-sm">
                  <InboxIcon data-icon="inline-start" />
                  Kotak Masuk
                  {unreadCount > 0 && (
                    <Badge variant="secondary" className="tabular-nums">
                      {unreadCount}
                    </Badge>
                  )}
                </ToggleGroupItem>
                <ToggleGroupItem value="sent" className="h-10 gap-2 px-3.5 text-sm">
                  <SendIcon data-icon="inline-start" />
                  Terkirim ({sentMessages.length})
                </ToggleGroupItem>
              </ToggleGroup>

              <div className="w-full sm:w-64">
                <InputGroup className="h-10">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari subjek, isi, pengirim..."
                    aria-label="Cari pesan internal"
                  />
                  {search && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-sm"
                        aria-label="Bersihkan pencarian"
                        onClick={() => setSearch("")}
                      >
                        <XIcon />
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            {messagesLoading ? (
              <div className="flex flex-col gap-3">
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-20 w-full" />
                ))}
              </div>
            ) : visibleMessages.length === 0 ? (
              <Empty className="border-0 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MailOpenIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {search
                      ? "Pesan tidak ditemukan"
                      : mailbox === "inbox"
                        ? "Kotak masuk kosong"
                        : "Belum ada pesan terkirim"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {search
                      ? "Coba ubah kata kunci pencarian Anda."
                      : "Pesan antar-personel akan tampil di sini."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              visibleMessages.map((message) => {
                const isUnread = !message.is_read && message.sender_id !== myId
                return (
                  <button
                    type="button"
                    key={message.message_id}
                    onClick={() => void openMessage(message)}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-lg border p-4 text-left transition-colors hover:bg-accent/40",
                      isUnread ? "border-primary/40 bg-accent/25" : "bg-card"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {message.subject || "Pesan internal"}
                      </p>
                      <div className="flex items-center gap-2">
                        {isUnread && <Badge>Baru</Badge>}
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {new Date(message.created_at).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {mailbox === "inbox"
                        ? `Dari: ${formatPersonName(message.sender_id)}`
                        : `Kepada: ${
                            message.target_role
                              ? formatRoleLabel(message.target_role)
                              : formatPersonName(message.receiver_id)
                          }`}
                    </p>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {message.body}
                    </p>
                  </button>
                )
              })
            )}
          </CardContent>
        </Card>

        {canSend && (
          <Card>
            <CardHeader>
              <CardTitle>Tulis Pesan</CardTitle>
              <CardDescription>
                Kirim pesan langsung ke personel internal lain.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => void submit(event)}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel>Penerima</FieldLabel>
                    <Select
                      value={receiver}
                      onValueChange={(value) => setReceiver(value ?? "")}
                      disabled={peopleLoading || people.length === 0}
                    >
                      <SelectTrigger className="h-10 w-full">
                        <SelectValue
                          placeholder={
                            peopleLoading
                              ? "Memuat personnel..."
                              : people.length === 0
                                ? "Personnel tidak tersedia"
                                : "Pilih personnel"
                          }
                        >
                          {receiver ? formatPersonName(receiver) : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {people.map((person) => (
                            <SelectItem
                              key={person.personnel_id}
                              value={person.personnel_id}
                            >
                              {person.nama} — {formatRoleLabel(person.role || person.personnel_type)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="msg-subject">Subjek</FieldLabel>
                    <Input
                      id="msg-subject"
                      className="h-10"
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      placeholder="Contoh: Permintaan stok etalase"
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="msg-body">Pesan</FieldLabel>
                    <Textarea
                      id="msg-body"
                      ref={bodyInputRef}
                      rows={5}
                      value={body}
                      onChange={(event) => setBody(event.target.value)}
                      placeholder="Tulis isi pesan Anda..."
                      required
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  className="h-11 w-full"
                  disabled={sending || peopleLoading || !receiver || !body.trim()}
                >
                  <SendIcon data-icon="inline-start" />
                  {sending ? "Mengirim..." : "Kirim Pesan"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right-Side Full Message Reader Sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle className="pr-8">
              {selected?.subject || "Pesan internal"}
            </SheetTitle>
            <SheetDescription>
              {selected
                ? new Date(selected.created_at).toLocaleString("id-ID")
                : ""}
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="min-h-0 flex-1">
            {selected && (
              <div className="flex flex-col gap-5 px-6 py-5">
                <div className="grid gap-2 rounded-lg border bg-muted/30 p-3.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Pengirim</span>
                    <span className="text-right font-medium">
                      {formatPersonName(selected.sender_id)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Penerima</span>
                    <span className="text-right font-medium">
                      {selected.target_role
                        ? formatRoleLabel(selected.target_role)
                        : formatPersonName(selected.receiver_id)}
                    </span>
                  </div>
                </div>

                <div className="whitespace-pre-wrap text-sm leading-relaxed">
                  {selected.body}
                </div>
              </div>
            )}
          </ScrollArea>

          {selected && canSend && (
            <SheetFooter className="border-t px-6 py-4">
              <Button
                type="button"
                className="h-11 w-full"
                onClick={() => replyToMessage(selected)}
              >
                <ReplyIcon data-icon="inline-start" />
                Balas Pesan
              </Button>
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
    </main>
  )
}
