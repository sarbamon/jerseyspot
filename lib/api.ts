const isServer = typeof window === "undefined";
const isDev = process.env.NODE_ENV === "development";
export const DEFAULT_BACKEND_URL = "https://firebrick-gnat-591688.hostingersite.com/api";
export const DEFAULT_DEV_URL = "http://localhost:5000/api";

export function resolveApiUrl(): string {
  let envUrl = (process.env.NEXT_PUBLIC_API_URL || process.env.BACKEND_URL || "").trim();

  // In development mode, allow localhost / 127.0.0.1 or fallback to local backend (http://localhost:5000/api)
  if (isDev) {
    if (!envUrl) {
      return DEFAULT_DEV_URL;
    }
    if (!envUrl.startsWith("http://") && !envUrl.startsWith("https://")) {
      envUrl = `http://${envUrl}`;
    }
    envUrl = envUrl.replace(/\/+$/, "");
    return envUrl.endsWith("/api") ? envUrl : `${envUrl}/api`;
  }

  // In production mode:
  // If unset, or pointing to local / render / frontend domain, use canonical backend
  if (
    !envUrl ||
    envUrl.includes("localhost") ||
    envUrl.includes("127.0.0.1") ||
    envUrl.includes("render.com") ||
    envUrl.includes("jerseyspot.online")
  ) {
    return DEFAULT_BACKEND_URL;
  }

  // Ensure protocol is present
  if (!envUrl.startsWith("http://") && !envUrl.startsWith("https://")) {
    envUrl = `https://${envUrl}`;
  }

  // Strip trailing slashes
  envUrl = envUrl.replace(/\/+$/, "");

  // Ensure /api suffix
  return envUrl.endsWith("/api") ? envUrl : `${envUrl}/api`;
}

export const SERVER_API_URL = resolveApiUrl();
export const API_URL = isServer ? SERVER_API_URL : "/api";

export function isTokenExpired(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64));
    if (typeof payload.exp !== "number") return false;
    return Date.now() >= payload.exp * 1000;
  } catch {
    return false;
  }
}

export function clearUserSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("jerseyspot-auth");
  localStorage.removeItem("jerseyspot-token");
  localStorage.removeItem("jerseyspot-user");
  window.dispatchEvent(new Event("jerseyspot-auth-expired"));
}

export function clearAdminSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("jerseyspot-admin-auth");
  localStorage.removeItem("jerseyspot-admin-token");
  localStorage.removeItem("jerseyspot-admin-user");
  window.dispatchEvent(new Event("jerseyspot-admin-auth-expired"));
}

async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (response.status === 401 && typeof window !== "undefined") {
    const headers = init?.headers as Record<string, string> | undefined;
    const authHeader = headers?.Authorization || headers?.authorization;
    const sentToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (sentToken) {
      if (sentToken === localStorage.getItem("jerseyspot-token")) {
        clearUserSession();
      }
      if (sentToken === localStorage.getItem("jerseyspot-admin-token")) {
        clearAdminSession();
      }
    }
  }
  return response;
}

export async function getProducts(params = "", noCache = false) {
  const fetchOptions: RequestInit = noCache ? { cache: "no-store" } : { next: { revalidate: 60 } };

  try {
    const response = await fetch(`${API_URL}/products${params}`, {
      ...fetchOptions,
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn("Failed to fetch products:", response.status);
      return { products: [], pages: 1, page: 1, total: 0 };
    }

    return await response.json();
  } catch (error) {
    console.warn("Error connecting to backend for getProducts:", error);
    return { products: [], pages: 1, page: 1, total: 0 };
  }
}

export async function getProduct(slug: string, noCache = true) {
  const fetchOptions: RequestInit = noCache ? { cache: "no-store" } : { next: { revalidate: 60 } };

  try {
    const response = await fetch(`${API_URL}/products/${slug}`, {
      ...fetchOptions,
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn("Failed to fetch product:", slug, response.status);
      return null;
    }

    return await response.json();
  } catch (error) {
    console.warn("Error connecting to backend for getProduct:", slug, error);
    return null;
  }
}

export async function createProduct(productData: any) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(productData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to create product");
  }

  return response.json();
}

export async function loginUser(credentials: any) {
  const response = await apiFetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(credentials),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to login");
  }

  return response.json();
}

export async function googleLoginUser(idToken: string) {
  const response = await apiFetch(`${API_URL}/auth/google`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ idToken }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to login with Google");
  }

  return response.json();
}

export async function registerUser(credentials: any) {
  const response = await apiFetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(credentials),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to register");
  }

  return response.json();
}

export async function getUsers() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/auth/users`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to fetch users");
  }

  return response.json();
}

export async function adminResetUserPassword(userId: string, newPassword: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/auth/users/${userId}/reset-password`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ newPassword }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to reset user password");
  }

  return response.json();
}

export async function updateAdminProfile(data: any) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/auth/profile`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update profile");
  }

  return response.json();
}

export async function updateProduct(id: string, productData: any) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/products/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(productData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update product");
  }

  return response.json();
}

export async function deleteProduct(id: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/products/${id}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to delete product");
  }

  return response.json();
}

export async function restoreProduct(id: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/products/${id}/restore`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to restore product");
  }

  return response.json();
}

export async function uploadImages(files: FileList | File[]) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const formData = new FormData();
  
  const fileArray = Array.from(files);
  for (let i = 0; i < fileArray.length; i++) {
    formData.append("images", fileArray[i]);
  }

  const uploadBase = isDev ? SERVER_API_URL : API_URL;
  const response = await apiFetch(`${uploadBase}/upload`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to upload images");
  }

  return response.json();
}

// ----------------------------------------------------
// ORDERS & PAYMENT
// ----------------------------------------------------

export async function getRazorpayKey() {
  const response = await apiFetch(`${API_URL}/orders/config/razorpay`);
  if (!response.ok) throw new Error("Failed to fetch Razorpay key");
  const data = await response.json();
  return data.clientId;
}

export async function placeOrder(orderData: any) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-token') : null;
  const response = await apiFetch(`${API_URL}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(orderData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to create order");
  }

  return response.json();
}

export async function verifyPayment(paymentData: any) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-token') : null;
  const response = await apiFetch(`${API_URL}/orders/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(paymentData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to verify payment");
  }

  return response.json();
}

export async function verifyOrderStatus(orderId: string) {
  const token = typeof window !== 'undefined' ? (localStorage.getItem('jerseyspot-token') || localStorage.getItem('jerseyspot-admin-token')) : null;
  const response = await fetch(`${API_URL}/orders/${orderId}/verify-status`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to verify order status");
  }

  return response.json();
}

export async function syncRazorpayOrders() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/orders/sync-razorpay-orders`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to sync Razorpay orders");
  }

  return response.json();
}

export async function markOrderPaid(orderId: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/orders/${orderId}/mark-paid`, {
    method: "PUT",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to mark order as paid");
  }

  return response.json();
}

export async function getOrders(noCache = false) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }
  
  const fetchOptions: RequestInit = noCache ? { cache: "no-store" } : { next: { revalidate: 60 } };
  
  const response = await apiFetch(`${API_URL}/orders`, {
    ...fetchOptions,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch orders");
  }

  return response.json();
}

export async function getSiteConfig(noCache = true) {
  const fetchOptions: RequestInit = noCache ? { cache: "no-store" } : { next: { revalidate: 60 } };
  
  try {
    const response = await apiFetch(`${API_URL}/config/site`, {
      ...fetchOptions,
      signal: AbortSignal.timeout(15000),
    });
    
    if (!response.ok) {
      return { config: { deliveryCharge: 150 } };
    }

    return await response.json();
  } catch (error: any) {
    if (error?.digest === 'DYNAMIC_SERVER_USAGE' || error?.name === 'DynamicServerError' || error?.message?.includes('DYNAMIC_SERVER_USAGE')) {
      throw error;
    }
    return { config: { deliveryCharge: 150 } };
  }
}

export async function updateSiteConfig(configData: any) {
  const token = typeof window !== 'undefined' ? localStorage.getItem("jerseyspot-admin-token") : null;
  const response = await apiFetch(`${API_URL}/config/site`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(configData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update site config");
  }

  return response.json();
}

export async function getMyOrders(noCache = false) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-token");
  }
  
  const fetchOptions: RequestInit = noCache ? { cache: "no-store" } : { next: { revalidate: 60 } };
  
  const response = await apiFetch(`${API_URL}/orders/myorders`, {
    ...fetchOptions,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch user orders");
  }

  return response.json();
}

export async function getMyOrderById(id: string, noCache = false) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-token");
  }
  
  const fetchOptions: RequestInit = noCache ? { cache: "no-store" } : { next: { revalidate: 60 } };
  
  const response = await apiFetch(`${API_URL}/orders/myorders/${id}`, {
    ...fetchOptions,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch order details");
  }

  return response.json();
}

export async function updateDeliveryStatus(orderId: string, status: string, otp?: string, cancelReason?: string) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }
  
  const response = await apiFetch(`${API_URL}/orders/${orderId}/deliverystatus`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ status, otp, cancelReason }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Failed to update order status");
  }

  return response.json();
}

export async function fetchICarryPickupAddresses() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/orders/icarry-pickup-addresses`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });
  if (!response.ok) return { success: false, pickupAddresses: [] };
  return response.json();
}

// ==========================================
// ADS API
// ==========================================

export async function getAds(activeOnly = false, position?: string) {
  let url = `${API_URL}/ads?`;
  if (activeOnly) url += `activeOnly=true&`;
  if (position) url += `position=${position}&`;
  
  try {
    const response = await fetch(url, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(15000),
    });
    
    if (!response.ok) {
      return { success: false, ads: [] };
    }
    return await response.json();
  } catch (err) {
    return { success: false, ads: [] };
  }
}

export async function createAd(adData: any) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }
  
  const response = await apiFetch(`${API_URL}/ads`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(adData),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Failed to create ad");
  }

  return response.json();
}

export async function updateAd(id: string, adData: any) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }
  
  const response = await apiFetch(`${API_URL}/ads/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(adData),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Failed to update ad");
  }

  return response.json();
}

export async function deleteAd(id: string) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }
  
  const response = await apiFetch(`${API_URL}/ads/${id}`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Failed to delete ad");
  }

  return response.json();
}

export async function deleteOrder(id: string) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }

  const response = await apiFetch(`${API_URL}/orders/${id}`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to delete order");
  }

  return response.json();
}

export async function cancelOrder(id: string, cancelReason?: string) {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }

  const response = await apiFetch(`${API_URL}/orders/${id}/cancel`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ cancelReason }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to cancel order");
  }

  return response.json();
}

export const bookShipment = async (orderId: string, pickupAddressId: string, shipmentDetails?: any) => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }

  const res = await apiFetch(`${API_URL}/orders/${orderId}/book-shipment`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ pickupAddressId, shipmentDetails }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to book shipment");
  }
  return res.json();
};

export const getOrderTracking = async (orderId: string) => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token") || localStorage.getItem("jerseyspot-token");
  }

  const res = await apiFetch(`${API_URL}/orders/${orderId}/tracking`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to fetch tracking");
  }
  return res.json();
};

export const updateOrderTracking = async (
  orderId: string,
  data: { trackingNumber: string; courierName?: string; trackingUrl?: string }
) => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token");
  }

  const res = await apiFetch(`${API_URL}/orders/${orderId}/tracking`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update tracking details");
  }
  return res.json();
};

export const deleteOrderTracking = async (orderId: string) => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token");
  }

  const res = await apiFetch(`${API_URL}/orders/${orderId}/tracking`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to delete tracking details");
  }
  return res.json();
};

export const syncICarryStatuses = async () => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token");
  }

  const res = await apiFetch(`${API_URL}/orders/sync-icarry-statuses`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to sync iCarry statuses");
  }
  return res.json();
};

export const syncSingleICarryStatus = async (orderId: string) => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token");
  }

  const res = await apiFetch(`${API_URL}/orders/${orderId}/sync-icarry-status`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to sync order status");
  }
  return res.json();
};

export const checkPincode = async (pincode: string) => {
  const res = await apiFetch(`${API_URL}/orders/check-pincode?pincode=${pincode}`);
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Pincode is unserviceable");
  }
  return res.json();
};

export const checkRates = async (shipmentDetails: any) => {
  let token = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem("jerseyspot-admin-token");
  }
  
  const res = await apiFetch(`${API_URL}/orders/check-rates`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ shipmentDetails })
  });
  
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to check rates");
  }
  return res.json();
};

// ==========================================
// COUPON API
// ==========================================

export async function getCoupons() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/coupons`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to fetch coupons");
  }
  return response.json();
}

export async function getPublicCoupons() {
  const response = await apiFetch(`${API_URL}/coupons/public`, {
    cache: "no-store",
  });
  if (!response.ok) {
    return { success: false, coupons: [] };
  }
  return response.json();
}

export async function createCoupon(couponData: {
  code: string;
  discountType: "percentage" | "fixed" | "free_shipping";
  discountValue: number;
  usageLimit?: number;
  isOneTimePerUser?: boolean;
  showToEveryone?: boolean;
  applyToShipping?: boolean;
  minOrderAmount?: number;
  maxDiscountCap?: number;
}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/coupons`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(couponData),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to create coupon");
  }
  return response.json();
}

export async function updateCoupon(
  id: string,
  couponData: {
    code?: string;
    discountType?: "percentage" | "fixed" | "free_shipping";
    discountValue?: number;
    usageLimit?: number | null;
    isOneTimePerUser?: boolean;
    showToEveryone?: boolean;
    applyToShipping?: boolean;
    minOrderAmount?: number;
    maxDiscountCap?: number | null;
    isActive?: boolean;
  }
) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/coupons/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(couponData),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update coupon");
  }
  return response.json();
}

export async function toggleCouponVisibility(id: string, showToEveryone: boolean) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/coupons/${id}/visibility`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ showToEveryone }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update coupon visibility");
  }
  return response.json();
}


export async function bulkDeleteProducts(ids: string[]) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/products/bulk`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ ids }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to bulk delete products");
  }

  return response.json();
}

export async function bulkUpdateStock(ids: string[], stock: number = 0) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await apiFetch(`${API_URL}/products/bulk-stock`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ ids, stock }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update stock");
  }

  return response.json();
}

export async function bulkUpdateCategory(ids: string[], category: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await fetch(`${API_URL}/products/bulk-category`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ ids, category }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update category");
  }

  return response.json();
}

export async function bulkUpdateProducts(updates: any[]) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await fetch(`${API_URL}/products/bulk-update`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ updates }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to bulk update products");
  }

  return response.json();
}

export async function reorderProducts(orderedIds: string[]) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;

  const response = await fetch(`${API_URL}/products/reorder`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ orderedIds }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to reorder products");
  }

  return response.json();
}

export async function deleteCoupon(id: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-admin-token') : null;
  const response = await apiFetch(`${API_URL}/coupons/${id}`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to delete coupon");
  }
  return response.json();
}

export async function validateCoupon(code: string, subtotal?: number) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jerseyspot-token') : null;
  const query = subtotal !== undefined ? `?subtotal=${encodeURIComponent(subtotal)}` : '';
  const response = await apiFetch(`${API_URL}/coupons/validate/${encodeURIComponent(code)}${query}`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Invalid coupon code");
  }
  return response.json();
}

export async function updateUserProfile(profileData: any) {
  const token = typeof window !== 'undefined' ? (localStorage.getItem('jerseyspot-token') || localStorage.getItem('jerseyspot-admin-token')) : null;

  const response = await apiFetch(`${API_URL}/auth/profile`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(profileData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to update profile");
  }

  return response.json();
}

export async function getUserProfile() {
  const token = typeof window !== 'undefined' ? (localStorage.getItem('jerseyspot-token') || localStorage.getItem('jerseyspot-admin-token')) : null;

  const response = await apiFetch(`${API_URL}/auth/profile`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to fetch profile");
  }

  return response.json();
}