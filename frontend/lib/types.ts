export type Role = 'CUSTOMER' | 'ADMIN'

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PRINTING' | 'READY' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'

export type RequestStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'QUOTED' | 'ACCEPTED' | 'REJECTED' | 'IN_PRODUCTION' | 'COMPLETED' | 'CANCELLED'

export type Category = { id: number; name: string; description: string | null }

export type Product = {
  id: number
  name: string
  description: string
  price: number
  stockQuantity: number
  material: string
  color: string
  imageUrl: string | null
  category: string
  active: boolean
  /** Changes whenever the photo changes; pass to productImageUrl for cache-safe URLs. */
  imageVersion: string
  /** Bumped by every admin save or archive; sent back on update to detect concurrent edits. */
  editVersion: number
  /** Mean of the visible review ratings (1-5); null when the product has no reviews. */
  averageRating: number | null
  reviewCount: number
}

/** The signed-in user. No token: the session is an httpOnly cookie page scripts cannot read. */
export type AuthResponse = { id: number; name: string; email: string; role: Role }

export type OrderItem = { productId: number; name: string; quantity: number; unitPrice: number; subtotal: number }

export type OrderIssue = { reportedAt: string; note: string | null; resolvedAt: string | null; resolution: string | null; open: boolean }

export type OrderEventType = 'PLACED' | 'STATUS_CHANGED' | 'RECEIVED' | 'ISSUE_REPORTED' | 'ISSUE_RESOLVED' | 'RESHIPPED'

/** One history entry. For customers, staff appear as "PrintForge studio" with no email. */
export type OrderEvent = {
  type: OrderEventType
  status: OrderStatus | null
  actorName: string | null
  actorEmail: string | null
  actorRole: Role | null
  note: string | null
  createdAt: string
}

/** A code that works on the cart, from POST /discount-codes/check. */
export type DiscountCheck = { code: string; description: string; discountAmount: number }

/** A discount code as the studio manages it. expiresOn is the last day it works (YYYY-MM-DD). */
export type DiscountCode = {
  id: number
  code: string
  type: 'PERCENT' | 'AMOUNT'
  value: number
  minSubtotal: number | null
  expiresOn: string | null
  maxUses: number | null
  usedCount: number
  oncePerCustomer: boolean
  active: boolean
  expired: boolean
  createdAt: string
}

/** An extra gallery photo, shown after the main photo. */
export type ProductPhoto = { id: number; createdAt: string }

export type Order = {
  id: number
  orderNumber: string
  subtotal: number
  deliveryFee: number
  totalAmount: number
  status: OrderStatus
  shippingName: string
  shippingPhone: string
  shippingAddress: string
  shippingCity: string
  shippingPostalCode: string
  createdAt: string
  updatedAt: string
  customerName: string
  customerEmail: string
  items: OrderItem[]
  /** Statuses the server will accept as the next move for this order. */
  nextStatuses: OrderStatus[]
  /** True while the customer may still cancel this order themselves. */
  canCancel: boolean
  /** Required before an order can be delivered; shown to the customer. */
  trackingNumber: string | null
  deliveredAt: string | null
  receivedAt: string | null
  /** For DELIVERED orders: confirmed by the customer, counted as received after 14 days, or still awaiting. */
  receipt: 'CONFIRMED' | 'AUTO' | 'AWAITING' | null
  /** Last moment the customer can report that the order never arrived. */
  receiptDeadline: string | null
  canConfirmReceipt: boolean
  canReportIssue: boolean
  issue: OrderIssue | null
  /** Every recorded change, oldest first. */
  history: OrderEvent[]
  /** The customer's rating of the whole order, once given. */
  feedback: OrderFeedback | null
  /** The customer may rate the order now: it has arrived and has not been rated. */
  canGiveFeedback: boolean
  /** Admin: the customer reported it missing, so it can be sent again with a new tracking number. */
  canReship: boolean
  /** The discount code used, if any, and what it took off the items (0 without one). */
  discountCode: string | null
  discountAmount: number
}

export type OrderFeedback = { rating: number; comment: string | null; createdAt: string }

/** A product review. In the shop the author is shortened to "Jane D." and has no email. */
export type Review = {
  id: number
  productId: number
  /** Admin view only. */
  productName: string | null
  rating: number
  comment: string | null
  authorName: string
  /** Admin view only. */
  authorEmail: string | null
  /** Hidden by the studio: not shown in the shop or counted in the rating. */
  hidden: boolean
  createdAt: string
  updatedAt: string
}

/** Whether the signed-in customer may review a product (they received it), and their review. */
export type MyReview = { canReview: boolean; review: Review | null }

export type CustomPrintRequest = {
  id: number
  requestNumber: string
  fileName: string
  fileType: string
  material: string
  color: string
  quantity: number
  notes: string | null
  status: RequestStatus
  adminQuote: number | null
  adminNotes: string | null
  createdAt: string
  updatedAt: string
  customerName: string
  customerEmail: string
  /** Statuses an admin may set directly via the status endpoint (never QUOTED/ACCEPTED/REJECTED). */
  nextStatuses: RequestStatus[]
  /** Whether a quote can still be sent or revised (only until the customer answers). */
  canQuote: boolean
  /** True while the customer may still withdraw this request themselves. */
  canCancel: boolean
  /** False once the model file of this closed request has been deleted by the retention job. */
  fileAvailable: boolean
}

/** One page of a server-paged list (admin orders, products, custom prints). `page` is zero-based. */
export type Page<T> = { content: T[]; page: number; size: number; totalElements: number; totalPages: number }

/** One day of sales; cancelled orders are not counted. */
export type DailySales = { date: string; orders: number; revenue: number }

export type TopProduct = { productId: number; name: string; unitsSold: number; revenue: number }

export type DashboardSummary = {
  totalProducts: number
  totalOrders: number
  pendingOrders: number
  /** Delivered orders the customer reported as not received, not yet resolved. */
  deliveryIssues: number
  customRequests: number
  revenue: number
  /** Average 1-5 order rating from customers; null until one is given. */
  orderRating: number | null
  orderRatings: number
  /** Visible product reviews in the shop. */
  productReviews: number
  /** The last 30 days in the shop's time zone, oldest first, quiet days included. */
  salesByDay: DailySales[]
  /** Best sellers by units over the same 30 days. */
  topProducts: TopProduct[]
  recentOrders: Order[]
  recentCustomRequests: CustomPrintRequest[]
}

export const ORDER_STEPS: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PRINTING', 'READY', 'SHIPPED', 'DELIVERED']

export const money = (value: number) => `Rs. ${Number(value ?? 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
