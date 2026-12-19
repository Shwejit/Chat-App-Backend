import { keyOf, type Message, type Receipt } from './api'

export const PAGE_SIZE = 30

export type Feed = { messages: Message[]; pages: number; hasOlder: boolean; error: string }
export type Notice = { room: string; message: Message; read: boolean }
export type Receipts = Record<string, Record<string, Receipt>>

export function mergeMessages(previous: Message[], messages: Message[]) {
  const merged = new Map(previous.map((message) => [keyOf(message.id), message]))
  for (const message of messages) {
    const id = keyOf(message.id)
    merged.set(id, { ...merged.get(id), ...message })
  }
  return Array.from(merged.values()).sort((a, b) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      || keyOf(a.id).localeCompare(keyOf(b.id), undefined, { numeric: true }))
}

const rank = { sent: 0, delivered: 1, seen: 2 }

export function mergeReceipts(previous: Receipts, updates: Receipt[]): Receipts {
  const result = { ...previous }
  for (const receipt of updates) {
    const message = keyOf(receipt.message_id)
    const user = keyOf(receipt.user_id)
    const current = result[message]?.[user]
    if (current && rank[current.status] >= rank[receipt.status]) continue
    result[message] = { ...result[message], [user]: receipt }
  }
  return result
}

export function receiptLabel(receipts: Record<string, Receipt> | undefined) {
  const list = Object.values(receipts || {})
  const seen = list.filter((receipt) => receipt.status === 'seen').length
  const delivered = list.filter((receipt) => receipt.status === 'delivered').length
  if (seen) return { kind: 'seen', label: `Seen by ${seen}${delivered ? ` · Delivered to ${delivered} more` : ''}` }
  if (delivered) return { kind: 'delivered', label: `Delivered to ${delivered}` }
  return { kind: 'sent', label: 'Sent' }
}
