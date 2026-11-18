import PaginationControls from './PaginationControls'

interface AqPaginationLabels {
  showing?: string
  of?: string
  itemLabel?: string
  previous?: string
  next?: string
  page?: string
  goToPage?: string
  goToPagePlaceholder?: string
  go?: string
  invalidPage?: (totalPages: number) => string
}

interface AqPaginationProps {
  currentPage: number
  pageSize: number
  totalItems: number
  onPageChange: (page: number) => void
  onInvalidPage?: (message: string, attemptedPage?: number) => void
  labels?: AqPaginationLabels
}

export function AqPagination({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onInvalidPage,
}: AqPaginationProps) {
  const totalPages = Math.ceil(totalItems / pageSize)
  const safePage = Math.min(Math.max(currentPage, 1), Math.max(totalPages, 1))

  if (safePage !== currentPage) {
    onInvalidPage?.('The requested page is outside the available results.', currentPage)
  }

  return (
    <PaginationControls
      currentPage={safePage}
      totalPages={totalPages}
      onPageChange={onPageChange}
    />
  )
}
