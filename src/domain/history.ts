export interface HistoryCursor {
  createdAt: string
  id: string
}
export interface HistoryPage<T> {
  items: T[]
  nextCursor: HistoryCursor | null
}
