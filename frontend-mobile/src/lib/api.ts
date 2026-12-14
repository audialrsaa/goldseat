export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:5000";

export const ENDPOINTS = {
  login: `${API_URL}/api/auth/login`,
  register: `${API_URL}/api/auth/register`,
  me: `${API_URL}/api/auth/me`,

  events: `${API_URL}/api/events/`,
  eventCategories: `${API_URL}/api/admin/event-categories/`,
  artists: `${API_URL}/api/artists/`,
  ticketCategories: `${API_URL}/api/ticket-categories/`,

  orders: `${API_URL}/api/orders`,
  orderVoucher: (orderId: number | string) =>
    `${API_URL}/api/orders/${orderId}/voucher`,
  myOrders: `${API_URL}/api/orders/my`,
  orderItems: `${API_URL}/api/order-items/`,
  payments: `${API_URL}/api/payments`,
  tickets: `${API_URL}/api/tickets/`,

  notifications: `${API_URL}/api/notifications`,
  notificationUnreadCount: `${API_URL}/api/notifications/unread-count`,
  notificationRead: (id: number | string) =>
    `${API_URL}/api/notifications/${id}/read`,
  notificationReadAll: `${API_URL}/api/notifications/read-all`,
  notificationDelete: (id: number | string) =>
    `${API_URL}/api/notifications/${id}`,
};