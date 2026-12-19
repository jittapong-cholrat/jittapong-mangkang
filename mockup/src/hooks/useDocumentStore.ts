import { useCallback, useEffect, useState } from "react"

import {
  expirePendingQuotations,
  getDocumentStore,
  refreshInvoiceStatuses,
  saveDocumentStore,
  type DocumentStore,
} from "@/data/documents"

const DOCUMENTS_UPDATED_EVENT = "charoensap:documents-updated"

export function useDocumentStore() {
  const [store, setStore] = useState<DocumentStore>(() => {
    const loaded = refreshInvoiceStatuses(expirePendingQuotations(getDocumentStore()))
    saveDocumentStore(loaded)
    return loaded
  })

  useEffect(() => {
    const updateFromApp = (event: Event) => {
      const next = (event as CustomEvent<DocumentStore>).detail
      if (next) setStore(next)
    }
    const updateFromStorage = (event: StorageEvent) => {
      if (event.key === "charoensap_documents") {
        const latest = refreshInvoiceStatuses(expirePendingQuotations(getDocumentStore()))
        setStore(latest)
      }
    }
    window.addEventListener(DOCUMENTS_UPDATED_EVENT, updateFromApp)
    window.addEventListener("storage", updateFromStorage)
    return () => {
      window.removeEventListener(DOCUMENTS_UPDATED_EVENT, updateFromApp)
      window.removeEventListener("storage", updateFromStorage)
    }
  }, [])

  const persist = useCallback((next: DocumentStore) => {
    const refreshed = refreshInvoiceStatuses(expirePendingQuotations(next))
    saveDocumentStore(refreshed)
    setStore(refreshed)
    window.dispatchEvent(
      new CustomEvent(DOCUMENTS_UPDATED_EVENT, { detail: refreshed })
    )
  }, [])

  return [store, persist] as const
}
