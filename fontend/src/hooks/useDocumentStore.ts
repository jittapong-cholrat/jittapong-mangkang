import { useCallback, useEffect, useState } from "react"

import {
  expirePendingQuotations,
  getDocumentStore,
  loadDocumentStore,
  DOCUMENT_STORAGE_KEY,
  refreshInvoiceStatuses,
  saveDocumentStore,
  type DocumentStore,
} from "@/data/documents"
import { notifySuccess } from "@/lib/toast"

const DOCUMENTS_UPDATED_EVENT = "charoensap:documents-updated"

function getDocumentChangeMessage(previous: DocumentStore, next: DocumentStore) {
  const collections = [
    ["ใบเสนอราคา", previous.quotations, next.quotations],
    ["ใบส่งของ", previous.deliveries, next.deliveries],
    ["ใบแจ้งหนี้", previous.invoices, next.invoices],
    ["ใบเสร็จรับเงิน", previous.receipts, next.receipts],
    ["ใบลดหนี้", previous.creditNotes, next.creditNotes],
  ] as const

  for (const [label, oldRecords, newRecords] of collections) {
    const changed = newRecords.find((record) => {
      const oldRecord = oldRecords.find((item) => item.id === record.id)
      return !oldRecord || JSON.stringify(oldRecord) !== JSON.stringify(record)
    })
    if (!changed) continue

    const oldRecord = oldRecords.find((item) => item.id === changed.id)
    const oldHistoryLength = oldRecord?.history.length ?? 0
    const latestAction = changed.history[changed.history.length - 1]?.action
    if (latestAction && changed.history.length > oldHistoryLength) {
      return `${latestAction}เรียบร้อยแล้ว`
    }
    return `${label}เปลี่ยนแปลงเรียบร้อยแล้ว`
  }
  return undefined
}

export function useDocumentStore() {
  const [store, setStore] = useState<DocumentStore>(() => {
    const loaded = refreshInvoiceStatuses(expirePendingQuotations(getDocumentStore()))
    return loaded
  })

  useEffect(() => {
    let active = true
    void loadDocumentStore().then((remote) => {
      if (!active) return
      const refreshed = refreshInvoiceStatuses(expirePendingQuotations(remote))
      saveDocumentStore(refreshed)
      setStore(refreshed)
    }).catch((error: unknown) => console.error("Unable to load documents from API", error))
    const updateFromApp = (event: Event) => {
      const next = (event as CustomEvent<DocumentStore>).detail
      if (next) setStore(next)
    }
    const updateFromStorage = (event: StorageEvent) => {
      if (event.key === DOCUMENT_STORAGE_KEY) {
        const latest = refreshInvoiceStatuses(expirePendingQuotations(getDocumentStore()))
        setStore(latest)
      }
    }
    window.addEventListener(DOCUMENTS_UPDATED_EVENT, updateFromApp)
    window.addEventListener("storage", updateFromStorage)
    return () => {
      active = false
      window.removeEventListener(DOCUMENTS_UPDATED_EVENT, updateFromApp)
      window.removeEventListener("storage", updateFromStorage)
    }
  }, [])

  const persist = useCallback((next: DocumentStore) => {
    const successMessage = getDocumentChangeMessage(store, next)
    const refreshed = refreshInvoiceStatuses(expirePendingQuotations(next))
    saveDocumentStore(refreshed)
    setStore(refreshed)
    window.dispatchEvent(
      new CustomEvent(DOCUMENTS_UPDATED_EVENT, { detail: refreshed })
    )
    if (successMessage) notifySuccess(successMessage)
  }, [store])

  return [store, persist] as const
}
