"use client";

import { useState, useEffect } from "react";
import { getOrders, updateDeliveryStatus, deleteOrder, getSiteConfig, getOrderTracking, bookShipment, cancelOrder, fetchICarryPickupAddresses, updateOrderTracking, deleteOrderTracking, syncICarryStatuses, syncSingleICarryStatus, syncRazorpayOrders, markOrderPaid } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Trash2, Search, CheckSquare, Eye, X, ExternalLink, RefreshCw, MapPin } from "lucide-react";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("active"); // "active" or "history"
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState("");
  const [pickupPoints, setPickupPoints] = useState<any[]>([]);
  const [selectedPickup, setSelectedPickup] = useState<{ [orderId: string]: string }>({});
  
  const [trackingModalOrder, setTrackingModalOrder] = useState<any>(null);
  const [trackingData, setTrackingData] = useState<any>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [syncingStatuses, setSyncingStatuses] = useState(false);
  const [syncingRazorpay, setSyncingRazorpay] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
  const [syncingSingleId, setSyncingSingleId] = useState<string | null>(null);

  // View Products Modal State
  const [viewProductsModalOrder, setViewProductsModalOrder] = useState<any>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Manual Tracking Modal State
  const [manualTrackingOrder, setManualTrackingOrder] = useState<any>(null);
  const [manualTrackingDetails, setManualTrackingDetails] = useState({
    trackingNumber: "",
    courierName: "",
    trackingUrl: "",
  });
  const [manualTrackingSaving, setManualTrackingSaving] = useState(false);

  // iCarry Booking Modal State
  const [bookingModalOrder, setBookingModalOrder] = useState<any>(null);
  const [bookingDetails, setBookingDetails] = useState({
    contactName: "",
    mobile: "",
    streetAddress: "",
    pincode: "",
    city: "",
    state: "MH",
    weight: 500,
    length: 25,
    breadth: 10,
    height: 9.20,
    parcelType: "Prepaid",
    invoiceValue: 0,
    contents: "Jersey",
    mode: "Surface",
    courier_id: "",
    origin_pincode: "",
    pickupAddressId: "",
    returnAddressId: "",
    rtoAddressId: ""
  });
  const [bookingLoading, setBookingLoading] = useState(false);
  const [couriers, setCouriers] = useState<any[]>([]);
  const [fetchingCouriers, setFetchingCouriers] = useState(false);

  useEffect(() => {
    async function fetchPincodeDetails() {
      if (bookingDetails.pincode && bookingDetails.pincode.length === 6 && /^\d+$/.test(bookingDetails.pincode)) {
        try {
          const res = await fetch(`https://api.postalpincode.in/pincode/${bookingDetails.pincode}`);
          const data = await res.json();
          if (data && data[0] && data[0].Status === "Success" && data[0].PostOffice && data[0].PostOffice.length > 0) {
            const postOffice = data[0].PostOffice[0];
            const stateName = postOffice.State;
            const stateCodeMap: { [key: string]: string } = {
              "Andaman and Nicobar Islands": "AN", "Andaman & Nicobar Islands": "AN", "Andhra Pradesh": "AP", "Arunachal Pradesh": "AR", "Assam": "AS",
              "Bihar": "BR", "Chandigarh": "CH", "Chhattisgarh": "CG", "Dadra and Nagar Haveli": "DN", "Dadra & Nagar Haveli": "DN", "Daman and Diu": "DD", "Daman & Diu": "DD",
              "Delhi": "DL", "Goa": "GA", "Gujarat": "GJ", "Haryana": "HR", "Himachal Pradesh": "HP", "Jammu and Kashmir": "JK", "Jammu & Kashmir": "JK",
              "Jharkhand": "JH", "Karnataka": "KA", "Kerala": "KL", "Ladakh": "LA", "Lakshadweep": "LD", "Madhya Pradesh": "MP",
              "Maharashtra": "MH", "Manipur": "MN", "Meghalaya": "ML", "Mizoram": "MZ", "Nagaland": "NL", "Odisha": "OR",
              "Puducherry": "PY", "Punjab": "PB", "Rajasthan": "RJ", "Sikkim": "SK", "Tamil Nadu": "TN", "Telangana": "TS",
              "Tripura": "TR", "Uttar Pradesh": "UP", "Uttarakhand": "UK", "West Bengal": "WB"
            };
            const code = stateCodeMap[stateName] || "MH";
            setBookingDetails(prev => ({
              ...prev,
              city: postOffice.District || prev.city,
              state: code
            }));
          }
        } catch (err) {
          console.error("Failed to fetch pincode details", err);
        }
      }
    }
    if (bookingModalOrder) {
      fetchPincodeDetails();
    }
  }, [bookingDetails.pincode, bookingModalOrder]);

  useEffect(() => {
    fetchOrders();
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const [configData, icarryRes] = await Promise.all([
        getSiteConfig(true).catch(() => ({})),
        fetchICarryPickupAddresses().catch(() => ({}))
      ]);

      let pts = configData?.config?.pickupPoints || [];

      if (icarryRes && icarryRes.pickupAddresses) {
        let liveList: any[] = [];
        if (Array.isArray(icarryRes.pickupAddresses)) {
          liveList = icarryRes.pickupAddresses;
        } else if (typeof icarryRes.pickupAddresses === 'object') {
          liveList = Object.values(icarryRes.pickupAddresses);
        }

        if (liveList.length > 0) {
          pts = pts.map((pt: any) => {
            const matched = liveList.find(
              (live: any) =>
                String(live.id || live.pickup_address_id || live.warehouse_id || "") === String(pt.icarryId) ||
                (live.name && pt.name && live.name.toLowerCase().trim() === pt.name.toLowerCase().trim())
            );
            const livePincode = matched?.pincode || matched?.pickup_pincode || matched?.zip || matched?.pin || matched?.postal_code || "";
            return {
              ...pt,
              pincode: pt.pincode || livePincode
            };
          });

          if (pts.length === 0 && liveList.length > 0) {
            pts = liveList.map((live: any) => ({
              name: live.name || live.address_name || `Address #${live.id || live.pickup_address_id}`,
              icarryId: String(live.id || live.pickup_address_id || live.warehouse_id || ""),
              pincode: live.pincode || live.pickup_pincode || live.zip || live.pin || live.postal_code || ""
            }));
          }
        }
      }

      setPickupPoints(pts);
    } catch (e) {
      console.error("Failed to load config or pickup addresses:", e);
    }
  };

  const openTrackingModal = async (orderId: string) => {
    setTrackingModalOrder(orderId);
    setTrackingLoading(true);
    setTrackingData(null);
    try {
      const res = await getOrderTracking(orderId);
      if (res.tracking) {
        setTrackingData(res.tracking);
        if (res.orderStatus || res.courierName || res.location) {
          setOrders((prev: any) =>
            prev.map((o: any) =>
              o._id === orderId
                ? {
                    ...o,
                    deliveryStatus: res.orderStatus || o.deliveryStatus,
                    courierName: res.courierName || o.courierName,
                    lastKnownLocation: res.location || o.lastKnownLocation,
                    isDelivered: res.orderStatus === "Delivered" || o.isDelivered,
                  }
                : o
            )
          );
        }
      } else {
        alert("Could not fetch tracking");
      }
    } catch (e: any) {
      alert(e.message || "Failed to fetch tracking");
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleSyncICarryStatuses = async () => {
    try {
      setSyncingStatuses(true);
      const res = await syncICarryStatuses();
      if (res.orders) {
        setOrders(res.orders);
      }
      alert(res.message || "Synced iCarry statuses successfully!");
    } catch (err: any) {
      alert(err.message || "Failed to sync iCarry statuses");
    } finally {
      setSyncingStatuses(false);
    }
  };

  const handleSyncSingleOrder = async (orderId: string) => {
    try {
      setSyncingSingleId(orderId);
      const res = await syncSingleICarryStatus(orderId);
      if (res.order) {
        setOrders((prev: any) =>
          prev.map((o: any) => (o._id === orderId ? { ...o, ...res.order } : o))
        );
      }
      alert(res.message || "Status synced successfully!");
    } catch (err: any) {
      alert(err.message || "Failed to sync order status");
    } finally {
      setSyncingSingleId(null);
    }
  };

  const openManualTrackingModal = (order: any) => {
    setManualTrackingOrder(order);
    setManualTrackingDetails({
      trackingNumber: order.trackingNumber || "",
      courierName: order.courierName || "",
      trackingUrl: order.trackingUrl || "",
    });
  };

  const handleSaveManualTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTrackingOrder) return;
    if (!manualTrackingDetails.trackingNumber.trim()) {
      alert("Tracking Number is required.");
      return;
    }

    try {
      setManualTrackingSaving(true);
      const res = await updateOrderTracking(manualTrackingOrder._id, {
        trackingNumber: manualTrackingDetails.trackingNumber.trim(),
        courierName: manualTrackingDetails.courierName.trim(),
        trackingUrl: manualTrackingDetails.trackingUrl.trim(),
      });

      alert("Tracking details saved successfully!");
      
      setOrders((prevOrders: any) =>
        prevOrders.map((o: any) => {
          if (o._id === manualTrackingOrder._id) {
            return {
              ...o,
              trackingNumber: manualTrackingDetails.trackingNumber.trim(),
              courierName: manualTrackingDetails.courierName.trim() || "Manual Courier",
              trackingUrl: manualTrackingDetails.trackingUrl.trim() || undefined,
              deliveryStatus: res.order?.deliveryStatus || o.deliveryStatus,
            };
          }
          return o;
        })
      );

      setManualTrackingOrder(null);
    } catch (err: any) {
      console.error("Failed to save manual tracking:", err);
      alert(err.message || "Failed to update tracking details");
    } finally {
      setManualTrackingSaving(false);
    }
  };

  const handleDeleteTracking = async (orderId: string) => {
    if (!window.confirm("Are you sure you want to delete tracking information for this order? This will clear the tracking number and allow you to re-book or re-enter tracking.")) {
      return;
    }

    try {
      await deleteOrderTracking(orderId);
      alert("Tracking information deleted successfully!");
      setOrders((prevOrders: any) =>
        prevOrders.map((o: any) => {
          if (o._id === orderId) {
            return {
              ...o,
              trackingNumber: undefined,
              courierName: undefined,
              shipmentId: undefined,
              trackingUrl: undefined,
            };
          }
          return o;
        })
      );
    } catch (err: any) {
      console.error("Failed to delete tracking:", err);
      alert(err.message || "Failed to delete tracking details");
    }
  };

  const handleMarkAsPaid = async (order: any) => {
    const label = order.customOrderId || order._id;
    if (!confirm(`Mark order ${label} (₹${order.totalPrice}) as PAID and move it to Active Orders?`)) {
      return;
    }
    setMarkingPaidId(order._id);
    try {
      await markOrderPaid(order._id);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || "Failed to mark order as paid");
    } finally {
      setMarkingPaidId(null);
    }
  };

  const handleSyncRazorpay = async () => {
    setSyncingRazorpay(true);
    try {
      await syncRazorpayOrders();
      await fetchOrders();
      alert("Razorpay payments synced! Any captured payments have been moved to Active Orders.");
    } catch (err: any) {
      alert(err.message || "Failed to sync Razorpay payments");
    } finally {
      setSyncingRazorpay(false);
    }
  };

  const fetchOrders = async () => {
    try {
      const data = await getOrders(true);
      if (data.orders) {
        setOrders(data.orders);
      }
    } catch (error) {
      console.error("Failed to fetch orders:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      let cancelReason = undefined;

      if (newStatus === "Cancelled") {
        const inputReason = window.prompt("Enter Cancellation Reason (will be shown to customer):");
        if (inputReason === null) return; // Cancelled prompt
        cancelReason = inputReason;
      }

      await updateDeliveryStatus(orderId, newStatus, undefined, cancelReason);
      setOrders((prevOrders: any) => 
        prevOrders.map((o: any) => {
          if (o._id === orderId) {
            return {
              ...o,
              deliveryStatus: newStatus,
              isDelivered: newStatus === "Delivered",
              isCancelled: newStatus === "Cancelled",
              cancelReason: newStatus === "Cancelled" ? cancelReason : ""
            };
          }
          return o;
        })
      );
    } catch (error: any) {
      console.error("Failed to update status:", error);
      alert(error.message || "Failed to update delivery status");
      // Re-fetch to reset the select dropdown if it failed
      fetchOrders();
    }
  };

  const openBookingModal = (order: any) => {
    setBookingModalOrder(order);
    
    // Pre-fill fields
    let contentsStr = order.orderItems?.map((item: any) => `${item.quantity}x ${item.name}`).join(", ") || "";
    if (contentsStr.length > 250) contentsStr = contentsStr.substring(0, 250);

    const initialPickupId = selectedPickup[order._id] || (pickupPoints.length > 0 ? pickupPoints[0].icarryId : "");
    const matchingPt = pickupPoints.find((pt: any) => pt.icarryId === initialPickupId);
    const defaultPincode = matchingPt?.pincode || matchingPt?.name?.match(/\b\d{6}\b/)?.[0] || pickupPoints[0]?.pincode || "";

    setBookingDetails({
      contactName: `${order.shippingAddress?.firstName || ""} ${order.shippingAddress?.lastName || ""}`.trim(),
      mobile: (order.shippingAddress?.phoneNumber || "").replace(/[^0-9]/g, "").slice(-10),
      streetAddress: order.shippingAddress?.houseOrBuilding 
        ? `${order.shippingAddress?.houseOrBuilding}, ${order.shippingAddress?.roadAreaColony}${order.shippingAddress?.landmark ? `, ${order.shippingAddress?.landmark}` : ""}`
        : (order.shippingAddress?.streetAddress || ""),
      pincode: order.shippingAddress?.postalCode || "",
      city: order.shippingAddress?.city || "",
      state: order.shippingAddress?.state || "MH",
      weight: 500,
      length: 25,
      breadth: 10,
      height: 9.20,
      parcelType: "Prepaid",
      invoiceValue: order.totalPrice || 0,
      contents: "Jersey",
      mode: "Surface",
      courier_id: "",
      origin_pincode: defaultPincode,
      pickupAddressId: initialPickupId,
      returnAddressId: "", // Same as pickup
      rtoAddressId: "" // Same as pickup
    });
    setCouriers([]);

    if (initialPickupId) {
      autoFetchPincodeForPickupAddress(initialPickupId);
    }
  };

  const autoFetchPincodeForPickupAddress = async (selectedId: string) => {
    if (!selectedId) return;

    // 1. Check local pickupPoints state first
    const localPt = pickupPoints.find(
      (p: any) => String(p.icarryId) === String(selectedId) || p.name === selectedId || String(p._id) === String(selectedId)
    );
    let foundPincode = localPt?.pincode || localPt?.name?.match(/\b\d{6}\b/)?.[0] || "";

    if (foundPincode) {
      setBookingDetails((prev) => ({
        ...prev,
        pickupAddressId: selectedId,
        origin_pincode: foundPincode,
      }));
    }

    // 2. Fetch live addresses from iCarry API to get exact pincode
    try {
      const res = await fetchICarryPickupAddresses();
      if (res && res.pickupAddresses) {
        let liveList: any[] = [];
        if (Array.isArray(res.pickupAddresses)) {
          liveList = res.pickupAddresses;
        } else if (typeof res.pickupAddresses === 'object') {
          liveList = Object.values(res.pickupAddresses);
        }

        const matched = liveList.find(
          (live: any) =>
            String(live.id || live.pickup_address_id || live.warehouse_id || "") === String(selectedId) ||
            (live.name && selectedId && live.name.toLowerCase().trim() === selectedId.toLowerCase().trim()) ||
            (live.address_name && selectedId && live.address_name.toLowerCase().trim() === selectedId.toLowerCase().trim())
        );

        if (matched) {
          const livePincode =
            matched.pincode ||
            matched.pickup_pincode ||
            matched.zip ||
            matched.pin ||
            matched.postal_code ||
            (typeof matched.address === "string" ? matched.address.match(/\b\d{6}\b/)?.[0] : "") ||
            "";

          if (livePincode) {
            setBookingDetails((prev) => ({
              ...prev,
              pickupAddressId: selectedId,
              origin_pincode: livePincode,
            }));

            // Update local pickupPoints cache
            setPickupPoints((prev) =>
              prev.map((pt: any) =>
                String(pt.icarryId) === String(selectedId) || pt.name === selectedId
                  ? { ...pt, pincode: livePincode }
                  : pt
              )
            );
          }
        }
      }
    } catch (err) {
      console.error("Auto-fetch pincode error:", err);
    }
  };

  const handleGetRates = async () => {
    setFetchingCouriers(true);
    try {
      const { checkRates } = await import("@/lib/api");
      const res = await checkRates({
        length: bookingDetails.length,
        breadth: bookingDetails.breadth,
        height: bookingDetails.height,
        weight: bookingDetails.weight,
        destination_pincode: bookingDetails.pincode,
        origin_pincode: bookingDetails.origin_pincode,
        shipment_mode: bookingDetails.mode === 'Air' ? 'E' : 'S',
        shipment_type: bookingDetails.parcelType === 'COD' ? 'C' : 'P',
        shipment_value: bookingDetails.invoiceValue
      });
      
      if (res.success && res.estimates) {
        // estimates is an object with courier names as keys or array
        let courierList = [];
        if (Array.isArray(res.estimates)) {
           courierList = res.estimates;
        } else {
           courierList = Object.values(res.estimates);
        }
        setCouriers(courierList);
        if (courierList.length > 0) {
           setBookingDetails(prev => ({ ...prev, courier_id: courierList[0].courier_id || courierList[0].courier_group_id }));
        }
      }
    } catch (err) {
      console.error(err);
      alert("Failed to get rates. Please check details.");
    } finally {
      setFetchingCouriers(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModalOrder) return;
    
    setBookingLoading(true);
    try {
      const pId = bookingDetails.pickupAddressId;
      if (!pId) {
        alert("Please configure pickup points in Settings first.");
        setBookingLoading(false);
        return;
      }
      
      await bookShipment(bookingModalOrder._id, pId, bookingDetails);
      alert('Shipment booked successfully!');
      setBookingModalOrder(null);
      fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Failed to book shipment');
    } finally {
      setBookingLoading(false);
    }
  };

  const handleDelete = async (orderId: string) => {
    if (!window.confirm("Are you sure you want to delete this order? This action cannot be undone.")) return;
    
    try {
      await deleteOrder(orderId);
      setOrders((prev) => prev.filter((o: any) => o._id !== orderId));
      setSelectedOrders((prev) => prev.filter(id => id !== orderId));
    } catch (error) {
      console.error("Failed to delete order:", error);
      alert("Failed to delete order");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!window.confirm("Are you sure you want to cancel this order? Stock will be restored.")) return;
    
    const reason = window.prompt("Enter Cancellation Reason (will be shown to customer):");
    if (reason === null) return;

    try {
      await cancelOrder(orderId, reason);
      alert("Order cancelled successfully");
      fetchOrders();
    } catch (error: any) {
      console.error("Failed to cancel order:", error);
      alert(error.message || "Failed to cancel order");
    }
  };

  // Bulk Actions
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>, filteredOrders: any[]) => {
    if (e.target.checked) {
      setSelectedOrders(filteredOrders.map(o => o._id));
    } else {
      setSelectedOrders([]);
    }
  };

  const handleSelectOne = (orderId: string) => {
    setSelectedOrders(prev => 
      prev.includes(orderId) 
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedOrders.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedOrders.length} orders?`)) return;

    setLoading(true);
    try {
      await Promise.all(selectedOrders.map(id => deleteOrder(id)));
      setOrders((prev) => prev.filter((o: any) => !selectedOrders.includes(o._id)));
      setSelectedOrders([]);
    } catch (error) {
      console.error("Bulk delete failed:", error);
      alert("Some orders failed to delete.");
    } finally {
      setLoading(false);
    }
  };

  const handleBulkStatus = async () => {
    if (selectedOrders.length === 0 || !bulkStatus) return;
    if (!window.confirm(`Change status to ${bulkStatus} for ${selectedOrders.length} orders?`)) return;

    setLoading(true);
    try {
      await Promise.all(selectedOrders.map(id => updateDeliveryStatus(id, bulkStatus)));
      setOrders((prevOrders: any) => 
        prevOrders.map((o: any) => {
          if (selectedOrders.includes(o._id)) {
            return {
              ...o,
              deliveryStatus: bulkStatus,
              isDelivered: bulkStatus === "Delivered"
            };
          }
          return o;
        })
      );
      setSelectedOrders([]);
      setBulkStatus("");
    } catch (error) {
      console.error("Bulk status change failed:", error);
      alert("Some orders failed to update.");
    } finally {
      setLoading(false);
    }
  };

  // Filtering
  const filteredOrders = orders.filter((order: any) => {
    // 1. Tab filter
    const isDelivered = order.deliveryStatus === "Delivered" || order.isDelivered;
    const isCancelled = order.deliveryStatus === "Cancelled" || order.isCancelled;
    const isPaymentFailed = !order.isPaid && !isCancelled;

    if (activeTab === "active" && (isDelivered || isCancelled || isPaymentFailed)) return false;
    if (activeTab === "history" && (!isDelivered || !order.isPaid)) return false;
    if (activeTab === "failed" && !isPaymentFailed) return false;
    if (activeTab === "cancelled" && !isCancelled) return false;

    // 2. Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const displayId = (order.customOrderId || order._id).toLowerCase();
      const idMatch = displayId.includes(query);
      const nameMatch = `${order.shippingAddress?.firstName || ""} ${order.shippingAddress?.lastName || ""}`.toLowerCase().includes(query);
      const dateMatch = formatDate(order.createdAt).includes(query);
      const couponMatch = order.couponCode?.toLowerCase().includes(query);
      
      if (!idMatch && !nameMatch && !dateMatch && !couponMatch) return false;
    }

    return true;
  });

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-3xl font-bold tracking-wide text-black">
          Orders
        </h1>
        <button
          type="button"
          onClick={handleSyncRazorpay}
          disabled={syncingRazorpay}
          className="inline-flex items-center gap-2 rounded border border-black bg-black px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#f4c84a] transition hover:bg-gray-800 disabled:opacity-50"
        >
          <RefreshCw size={14} className={syncingRazorpay ? "animate-spin" : ""} />
          {syncingRazorpay ? "Syncing Razorpay..." : "Sync Razorpay Payments"}
        </button>
      </div>

      {/* Controls row */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        
        {/* Tabs */}
        <div className="flex border-b border-gray-200 overflow-x-auto hide-scrollbar">
          <button
            onClick={() => { setActiveTab("active"); setSelectedOrders([]); }}
            className={`px-4 py-2 font-bold uppercase tracking-wider text-xs transition-colors shrink-0 ${
              activeTab === "active" ? "border-b-2 border-black text-black" : "text-gray-400 hover:text-black"
            }`}
          >
            Active Orders
          </button>
          <button
            onClick={() => { setActiveTab("history"); setSelectedOrders([]); }}
            className={`px-4 py-2 font-bold uppercase tracking-wider text-xs transition-colors shrink-0 ${
              activeTab === "history" ? "border-b-2 border-black text-black" : "text-gray-400 hover:text-black"
            }`}
          >
            History (Delivered)
          </button>
          <button
            onClick={() => { setActiveTab("failed"); setSelectedOrders([]); }}
            className={`px-4 py-2 font-bold uppercase tracking-wider text-xs transition-colors shrink-0 ${
              activeTab === "failed" ? "border-b-2 border-amber-600 text-amber-600 font-bold" : "text-gray-400 hover:text-black"
            }`}
          >
            Payment Failed
          </button>
          <button
            onClick={() => { setActiveTab("cancelled"); setSelectedOrders([]); }}
            className={`px-4 py-2 font-bold uppercase tracking-wider text-xs transition-colors shrink-0 ${
              activeTab === "cancelled" ? "border-b-2 border-red-600 text-red-600 font-bold" : "text-gray-400 hover:text-black"
            }`}
          >
            Cancelled Orders
          </button>
        </div>

        {/* Search & Sync Toolbar */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
          <button
            onClick={handleSyncICarryStatuses}
            disabled={syncingStatuses}
            className="flex items-center gap-1.5 rounded bg-black px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#f4c84a] transition-all hover:bg-gray-800 disabled:opacity-50"
            title="Automatically fetch live statuses from iCarry for all orders"
          >
            <RefreshCw size={14} className={syncingStatuses ? "animate-spin" : ""} />
            <span>{syncingStatuses ? "Syncing..." : "Sync iCarry Statuses"}</span>
          </button>

          <div className="relative w-full lg:w-72">
            <input
              type="text"
              placeholder="Search ID, Name, or Date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded border border-gray-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-black"
            />
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedOrders.length > 0 && (
        <div className="mb-4 flex flex-col sm:flex-row items-center gap-4 bg-gray-50 p-3 rounded border border-gray-200">
          <span className="text-sm font-bold text-black">{selectedOrders.length} selected</span>
          
          <div className="flex items-center gap-2">
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="rounded border border-gray-300 px-3 py-1.5 text-xs font-bold text-gray-700 outline-none focus:border-black"
            >
              <option value="">Change Status...</option>
              <option value="Order Received">Order Received</option>
              <option value="Not Picked">Not Picked</option>
              <option value="Order Confirmed & Ready to Ship">Order Confirmed & Ready to Ship</option>
              <option value="Order Picked Up by Delivery Partner">Order Picked Up by Delivery Partner</option>
              <option value="In Transit">In Transit</option>
              <option value="Near You">Near You</option>
              <option value="Out for Delivery">Out for Delivery</option>
              <option value="Delivered">Delivered</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <button
              onClick={handleBulkStatus}
              disabled={!bulkStatus}
              className="rounded bg-black px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-gray-800 disabled:opacity-50"
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="flex h-64 items-center justify-center rounded-lg border border-gray-200 bg-white">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-black"></div>
        </div>
      )}
      
      {!loading && (
        <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-6 py-4 w-12">
                    <input
                      type="checkbox"
                      checked={filteredOrders.length > 0 && selectedOrders.length === filteredOrders.length}
                      onChange={(e) => handleSelectAll(e, filteredOrders)}
                      className="h-4 w-4 rounded border-gray-300 text-black focus:ring-black"
                    />
                  </th>
                  <th className="px-6 py-4">Order ID</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Customer</th>
                  <th className="px-6 py-4">Products</th>
                  <th className="px-6 py-4">Total Amount</th>
                  <th className="px-6 py-4">Payment</th>
                  <th className="px-6 py-4">Tracking</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-8 text-center text-gray-500">
                      No orders found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order: any) => (
                    <tr key={order._id} className={`transition-colors hover:bg-gray-50 ${selectedOrders.includes(order._id) ? 'bg-gray-50' : ''}`}>
                      <td className="px-6 py-4">
                        <input
                          type="checkbox"
                          checked={selectedOrders.includes(order._id)}
                          onChange={() => handleSelectOne(order._id)}
                          className="h-4 w-4 rounded border-gray-300 text-black focus:ring-black"
                        />
                      </td>
                      <td className="px-6 py-4 font-mono text-xs font-bold text-gray-900">
                        {order.customOrderId || order._id}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {formatDate(order.createdAt)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-black">
                          {order.shippingAddress?.firstName} {order.shippingAddress?.lastName}
                        </div>
                        <div className="text-xs text-gray-500">{order.shippingAddress?.phoneNumber}</div>
                        <div className="text-xs text-gray-500">{order.shippingAddress?.email}</div>

                        {order.shippingAddress && (
                          <div className="mt-2 rounded bg-gray-50 p-2 text-xs text-gray-700 border border-gray-200 min-w-[200px] max-w-[260px]">
                            <div className="flex items-center gap-1 font-bold text-gray-900 mb-0.5">
                              <MapPin size={12} className="text-gray-500 shrink-0" />
                              <span>Delivery Address:</span>
                            </div>
                            <div className="leading-snug text-gray-600 text-[11px]">
                              {order.shippingAddress.houseOrBuilding ? `${order.shippingAddress.houseOrBuilding}, ` : ""}
                              {order.shippingAddress.roadAreaColony ? `${order.shippingAddress.roadAreaColony}, ` : ""}
                              {order.shippingAddress.streetAddress && !order.shippingAddress.houseOrBuilding ? `${order.shippingAddress.streetAddress}, ` : ""}
                              {order.shippingAddress.landmark ? `(Near: ${order.shippingAddress.landmark}), ` : ""}
                              <div className="font-semibold text-black mt-0.5">
                                {order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.postalCode}
                              </div>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          {order.orderItems?.slice(0, 2).map((item: any, idx: number) => (
                            <div key={idx} className="flex items-center gap-2">
                              <div className="relative h-8 w-8 flex-shrink-0 overflow-hidden rounded border border-gray-200 bg-gray-100">
                                {item.image ? (
                                  <img
                                    src={item.image}
                                    alt={item.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[8px] text-gray-400">
                                    No img
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-black truncate max-w-[160px]" title={item.name}>
                                  {item.name}
                                </div>
                                <div className="text-[10px] text-gray-500">
                                  Size: <span className="font-bold text-gray-700">{item.size}</span> • Qty: <span className="font-bold text-gray-700">{item.quantity}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                          
                          <button
                            onClick={() => setViewProductsModalOrder(order)}
                            className="mt-1 flex items-center gap-1.5 rounded border border-gray-300 bg-gray-50 px-2.5 py-1 text-[10px] font-bold text-gray-800 transition-colors hover:bg-black hover:text-white"
                          >
                            <Eye size={12} />
                            <span>View Products ({order.orderItems?.length || 0})</span>
                          </button>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-black">
                          ₹{order.totalPrice.toLocaleString("en-IN")}
                        </div>
                        {order.couponCode ? (
                          <div className="mt-1 flex items-center gap-1">
                            <span className="inline-flex items-center gap-1 rounded bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700 border border-green-200" title={`Coupon Code: ${order.couponCode}`}>
                              COUPON: {order.couponCode}
                              {order.discountAmount > 0 ? ` (-₹${order.discountAmount.toLocaleString("en-IN")})` : ""}
                            </span>
                          </div>
                        ) : (
                          <div className="mt-1 text-[10px] text-gray-400 font-medium">
                            No Coupon
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {order.isPaid ? (
                          <span className="rounded-full bg-green-100 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-green-800">
                            Paid
                          </span>
                        ) : (
                          <div className="flex flex-col items-start gap-1.5">
                            <span className="rounded-full bg-red-100 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-red-800">
                              Failed
                            </span>
                            <button
                              type="button"
                              onClick={() => handleMarkAsPaid(order)}
                              disabled={markingPaidId === order._id}
                              className="rounded border border-green-600 bg-green-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-green-700 transition hover:bg-green-600 hover:text-white disabled:opacity-50"
                            >
                              {markingPaidId === order._id ? "Saving..." : "Mark as Paid"}
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {!order.isPaid ? (
                          <span className="text-xs text-gray-400 font-medium">N/A</span>
                        ) : order.trackingNumber ? (
                          <div>
                            <div className="font-mono text-xs font-bold text-black">{order.trackingNumber}</div>
                            <div className="text-[10px] uppercase font-semibold text-gray-500">{order.courierName || "N/A"}</div>
                            {order.lastKnownLocation && (
                              <div className="text-[10px] text-gray-600 font-semibold truncate max-w-[140px]" title={order.lastKnownLocation}>
                                📍 {order.lastKnownLocation}
                              </div>
                            )}
                            {order.expectedDeliveryDate && (
                              <div className="text-[10px] text-blue-700 font-bold truncate max-w-[140px]" title={order.expectedDeliveryDate}>
                                📅 Est: {order.expectedDeliveryDate}
                              </div>
                            )}
                            {order.trackingUrl && (
                              <a
                                href={order.trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 block text-[10px] font-semibold text-blue-600 hover:underline truncate max-w-[130px]"
                                title={order.trackingUrl}
                              >
                                🔗 Track Link
                              </a>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                              <button
                                onClick={() => openTrackingModal(order._id)}
                                className="text-blue-600 hover:underline"
                              >
                                VIEW
                              </button>
                              {order.shipmentId && (
                                <>
                                  <span className="text-gray-300">|</span>
                                  <button
                                    onClick={() => handleSyncSingleOrder(order._id)}
                                    disabled={syncingSingleId === order._id}
                                    className="text-emerald-600 hover:underline disabled:opacity-50"
                                    title="Sync live status from iCarry"
                                  >
                                    {syncingSingleId === order._id ? "SYNCING..." : "SYNC"}
                                  </button>
                                </>
                              )}
                              <span className="text-gray-300">|</span>
                              <button
                                onClick={() => openManualTrackingModal(order)}
                                className="text-amber-700 hover:underline"
                              >
                                EDIT
                              </button>
                              <span className="text-gray-300">|</span>
                              <button
                                onClick={() => handleDeleteTracking(order._id)}
                                className="text-red-600 hover:underline"
                              >
                                DELETE
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            <span className="text-xs text-gray-400 font-medium">Not Booked</span>
                            <div className="flex flex-col gap-1 items-start">
                              <button
                                onClick={() => openBookingModal(order)}
                                className="rounded border border-black px-2 py-0.5 text-[10px] font-bold tracking-wider text-black transition-colors hover:bg-black hover:text-[#f4c84a]"
                              >
                                BOOK VIA iCARRY
                              </button>
                              <button
                                onClick={() => openManualTrackingModal(order)}
                                className="rounded border border-gray-300 bg-gray-50 px-2 py-0.5 text-[10px] font-bold tracking-wider text-gray-700 transition-colors hover:bg-gray-200 hover:text-black"
                              >
                                + ADD MANUALLY
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {!order.isPaid ? (
                          <span className="rounded-full bg-red-100 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-red-800">
                            Payment Failed
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <select
                              value={order.deliveryStatus || (order.isDelivered ? "Delivered" : "Order Received")}
                              onChange={(e) => handleStatusChange(order._id, e.target.value)}
                              className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700 outline-none focus:border-black"
                            >
                              <option value="Order Received">Order Received</option>
                              <option value="Not Picked">Not Picked</option>
                              <option value="Order Confirmed & Ready to Ship">Order Confirmed & Ready to Ship</option>
                              <option value="Order Picked Up by Delivery Partner">Order Picked Up by Delivery Partner</option>
                              <option value="In Transit">In Transit</option>
                              <option value="Near You">Near You</option>
                              <option value="Out for Delivery">Out for Delivery</option>
                              <option value="Delivered">Delivered</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                            {order.shipmentId && (
                              <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 inline-block w-max">
                                ⚡ Auto-Synced iCarry
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                        {!order.isCancelled && order.deliveryStatus !== 'Cancelled' && order.isPaid && (
                          <button
                            onClick={() => handleCancelOrder(order._id)}
                            className="text-[10px] font-bold uppercase tracking-wider text-orange-600 hover:text-orange-800 transition-colors"
                            title="Cancel Order"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tracking Modal */}
      {trackingModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-4 mb-4">
              <h2 className="font-serif text-xl font-bold">Live Tracking</h2>
              <button onClick={() => setTrackingModalOrder(null)} className="text-gray-500 hover:text-black">
                <CheckSquare size={20} className="hidden" /> {/* just importing X from lucide, but CheckSquare is there so we'll just use text for now */}
                Close
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto">
              {trackingLoading ? (
                <div className="flex justify-center p-8">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-black"></div>
                </div>
              ) : trackingData ? (
                <div className="space-y-6">
                  <div className="bg-gray-50 p-3 rounded border border-gray-200">
                    <p className="text-sm font-bold text-black">Status: <span className="text-blue-600">{trackingData.status || "Processing"}</span></p>
                    <p className="text-xs text-gray-500">Courier: {trackingData.courierName}</p>
                    {trackingData.location && <p className="text-xs text-gray-500">Current Location: {trackingData.location}</p>}
                    {trackingData.expectedDeliveryDate && (
                      <p className="text-xs font-extrabold text-blue-700 mt-1">
                        📅 Expected Delivery: {trackingData.expectedDeliveryDate}
                      </p>
                    )}
                  </div>

                  <div className="relative border-l-2 border-gray-200 ml-3 pl-4 space-y-6">
                    {trackingData.details && trackingData.details.map((event: any, idx: number) => (
                      <div key={idx} className="relative">
                        <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-black border-2 border-white"></div>
                        <p className="text-xs font-bold text-gray-500">{formatDateTime(event.datetime)}</p>
                        <p className="text-sm font-bold text-black">{event.location}</p>
                        <p className="text-sm text-gray-600">{event.notes}</p>
                      </div>
                    ))}
                    {(!trackingData.details || trackingData.details.length === 0) && (
                      <p className="text-sm text-gray-500">No detailed tracking events yet.</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500">No tracking data available.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Booking Modal */}
      {bookingModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-4 mb-4">
              <h2 className="font-serif text-xl font-bold">Book iCarry Shipment</h2>
              <button onClick={() => setBookingModalOrder(null)} className="text-gray-500 hover:text-black font-bold text-xs uppercase tracking-wider">
                Cancel
              </button>
            </div>
            
            <form onSubmit={handleConfirmBooking} className="flex-1 overflow-y-auto pr-2 pb-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                <div className="sm:col-span-2 text-sm font-bold border-b pb-2 mb-2">Address Settings</div>
                
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-orange-600 mb-1">Pickup Address *</label>
                  <select
                    required
                    value={bookingDetails.pickupAddressId}
                    onChange={e => {
                      const selectedId = e.target.value;
                      setBookingDetails(prev => ({
                        ...prev,
                        pickupAddressId: selectedId
                      }));
                      autoFetchPincodeForPickupAddress(selectedId);
                    }}
                    className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black"
                  >
                    <option value="" disabled>Select Pickup Address</option>
                    {pickupPoints.map((pt: any) => (
                      <option key={pt.icarryId} value={pt.icarryId}>
                        {pt.name}{pt.pincode ? ` (${pt.pincode})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-orange-600 mb-1">Shipper Address on Label (From Address) *</label>
                  <select value={bookingDetails.returnAddressId} onChange={e => setBookingDetails({...bookingDetails, returnAddressId: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black">
                    <option value="">Same as Pickup Address</option>
                    {pickupPoints.map((pt: any) => (
                      <option key={pt.icarryId} value={pt.icarryId}>{pt.name}</option>
                    ))}
                  </select>
                </div>



                <div className="sm:col-span-2 text-sm font-bold border-b pb-2 mb-2 mt-4">Consignee Details</div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Contact Name *</label>
                  <input required type="text" value={bookingDetails.contactName} onChange={e => setBookingDetails({...bookingDetails, contactName: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Mobile *</label>
                  <input required type="text" value={bookingDetails.mobile} onChange={e => setBookingDetails({...bookingDetails, mobile: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Street Address *</label>
                  <input required type="text" value={bookingDetails.streetAddress} onChange={e => setBookingDetails({...bookingDetails, streetAddress: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Pincode *</label>
                  <input required type="text" value={bookingDetails.pincode} onChange={e => setBookingDetails({...bookingDetails, pincode: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">City *</label>
                  <input required type="text" value={bookingDetails.city} onChange={e => setBookingDetails({...bookingDetails, city: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">State Code (e.g. MH) *</label>
                  <input required type="text" maxLength={2} value={bookingDetails.state} onChange={e => setBookingDetails({...bookingDetails, state: e.target.value.toUpperCase()})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black uppercase" />
                </div>
                
                <div className="sm:col-span-2 text-sm font-bold border-b pb-2 mb-2 mt-4">Parcel Details</div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Origin Pincode *</label>
                  <input required type="text" value={bookingDetails.origin_pincode} onChange={e => setBookingDetails({...bookingDetails, origin_pincode: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Mode *</label>
                  <select required value={bookingDetails.mode} onChange={e => setBookingDetails({...bookingDetails, mode: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black">
                    <option value="Surface">Surface</option>
                    <option value="Air">Air</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Weight (Grams) *</label>
                  <input required type="number" value={bookingDetails.weight} onChange={e => setBookingDetails({...bookingDetails, weight: parseInt(e.target.value) || 0})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Invoice Value (₹) *</label>
                  <input required type="number" value={bookingDetails.invoiceValue} onChange={e => setBookingDetails({...bookingDetails, invoiceValue: parseFloat(e.target.value) || 0})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Length (cm) *</label>
                    <input required type="number" step="any" value={bookingDetails.length} onChange={e => setBookingDetails({...bookingDetails, length: parseFloat(e.target.value) || 0})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Breadth (cm) *</label>
                    <input required type="number" step="any" value={bookingDetails.breadth} onChange={e => setBookingDetails({...bookingDetails, breadth: parseFloat(e.target.value) || 0})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Height (cm) *</label>
                    <input required type="number" step="any" value={bookingDetails.height} onChange={e => setBookingDetails({...bookingDetails, height: parseFloat(e.target.value) || 0})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                  </div>
                </div>
                
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Parcel Contents *</label>
                  <input required type="text" value={bookingDetails.contents} onChange={e => setBookingDetails({...bookingDetails, contents: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black" />
                </div>
                
                <div className="sm:col-span-2 mt-4 border-t pt-4">
                  <div className="flex items-center gap-4 mb-4">
                    <button type="button" onClick={handleGetRates} disabled={fetchingCouriers} className="bg-gray-800 text-white px-4 py-2 text-xs font-bold rounded">
                      {fetchingCouriers ? "FETCHING RATES..." : "GET RATES & COURIERS"}
                    </button>
                    {couriers.length > 0 && <span className="text-xs text-green-600 font-bold">{couriers.length} couriers found!</span>}
                  </div>
                  
                  {couriers.length > 0 && (
                    <div className="mb-4">
                      <label className="block text-xs font-bold text-gray-700 mb-1">Select Courier *</label>
                      <select required value={bookingDetails.courier_id} onChange={e => setBookingDetails({...bookingDetails, courier_id: e.target.value})} className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black">
                        {couriers.map((c: any, i: number) => (
                          <option key={i} value={c.courier_id || c.courier_group_id}>
                            {c.courier_name || c.courier_group_name} - ₹{c.courier_cost || c.total}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                
              </div>
              
              <div className="mt-6 flex justify-end gap-3 border-t pt-4">
                <button type="button" onClick={() => setBookingModalOrder(null)} className="px-4 py-2 border border-gray-300 rounded text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={bookingLoading} className="px-4 py-2 bg-black text-white rounded text-sm font-bold flex items-center justify-center min-w-[140px] hover:bg-gray-800 disabled:opacity-50 transition-colors">
                  {bookingLoading ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                  ) : (
                    "Confirm Booking"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Tracking Modal */}
      {manualTrackingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-black uppercase tracking-wider">
                  {manualTrackingOrder.trackingNumber ? "Edit Tracking Info" : "Add Tracking Manually"}
                </h3>
                <p className="text-xs text-gray-500 font-mono">Order #{manualTrackingOrder.customOrderId || manualTrackingOrder._id}</p>
              </div>
              <button
                type="button"
                onClick={() => setManualTrackingOrder(null)}
                className="text-gray-400 hover:text-black font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveManualTracking} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Tracking / AWB Number *
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. 1234567890 or AWB98765"
                  value={manualTrackingDetails.trackingNumber}
                  onChange={(e) => setManualTrackingDetails({ ...manualTrackingDetails, trackingNumber: e.target.value })}
                  className="w-full rounded border border-gray-300 p-2 text-sm font-mono outline-none focus:border-black"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Courier Partner Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. BlueDart, DTDC, Delhivery, Speed Post"
                  value={manualTrackingDetails.courierName}
                  onChange={(e) => setManualTrackingDetails({ ...manualTrackingDetails, courierName: e.target.value })}
                  className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Direct Tracking URL (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://www.bluedart.com/tracking?id=..."
                  value={manualTrackingDetails.trackingUrl}
                  onChange={(e) => setManualTrackingDetails({ ...manualTrackingDetails, trackingUrl: e.target.value })}
                  className="w-full rounded border border-gray-300 p-2 text-sm outline-none focus:border-black"
                />
                <p className="mt-1 text-[10px] text-gray-400">
                  Customer can click this link on their order tracking page.
                </p>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setManualTrackingOrder(null)}
                  className="px-4 py-2 border border-gray-300 rounded text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualTrackingSaving}
                  className="px-4 py-2 bg-black text-white rounded text-xs font-bold uppercase tracking-wider flex items-center justify-center min-w-[120px] hover:bg-gray-800 disabled:opacity-50 transition-colors"
                >
                  {manualTrackingSaving ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                  ) : (
                    "Save Details"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
     )}

      {/* View Products Modal */}
      {viewProductsModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl max-h-[90vh] flex flex-col border border-gray-100">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b pb-4 mb-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-gray-900 flex items-center gap-2">
                  <Eye className="text-black" size={22} />
                  Product Photos & Details
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Order ID: <span className="font-mono font-bold text-black">{viewProductsModalOrder.customOrderId || viewProductsModalOrder._id}</span> • {formatDate(viewProductsModalOrder.createdAt)}
                </p>
              </div>
              <button
                onClick={() => setViewProductsModalOrder(null)}
                className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-black transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Customer Summary Bar */}
            <div className="mb-4 rounded-lg bg-gray-50 p-3 text-xs text-gray-700 border border-gray-200 flex flex-col gap-2">
              <div className="flex flex-col sm:flex-row justify-between gap-2">
                <div>
                  <span className="font-bold text-black">Customer:</span> {viewProductsModalOrder.shippingAddress?.firstName} {viewProductsModalOrder.shippingAddress?.lastName} ({viewProductsModalOrder.shippingAddress?.phoneNumber})
                </div>
                <div>
                  <span className="font-bold text-black">Payment:</span> {viewProductsModalOrder.isPaid ? <span className="text-green-700 font-bold">Paid</span> : <span className="text-yellow-700 font-bold">Pending</span>} ({viewProductsModalOrder.paymentMethod})
                </div>
                <div>
                  <span className="font-bold text-black">Coupon:</span>{" "}
                  {viewProductsModalOrder.couponCode ? (
                    <span className="font-bold text-green-800 bg-green-100 px-2 py-0.5 rounded border border-green-300">
                      COUPON: {viewProductsModalOrder.couponCode} (-₹{(viewProductsModalOrder.discountAmount || 0).toLocaleString("en-IN")})
                    </span>
                  ) : (
                    <span className="text-gray-500 font-medium">No Coupon Used</span>
                  )}
                </div>
              </div>
              {viewProductsModalOrder.shippingAddress && (
                <div className="pt-2 border-t border-gray-200">
                  <span className="font-bold text-black">Delivery Address:</span>{" "}
                  {viewProductsModalOrder.shippingAddress.houseOrBuilding ? `${viewProductsModalOrder.shippingAddress.houseOrBuilding}, ` : ""}
                  {viewProductsModalOrder.shippingAddress.roadAreaColony ? `${viewProductsModalOrder.shippingAddress.roadAreaColony}, ` : ""}
                  {viewProductsModalOrder.shippingAddress.streetAddress && !viewProductsModalOrder.shippingAddress.houseOrBuilding ? `${viewProductsModalOrder.shippingAddress.streetAddress}, ` : ""}
                  {viewProductsModalOrder.shippingAddress.landmark ? `(Near: ${viewProductsModalOrder.shippingAddress.landmark}), ` : ""}
                  <span className="font-semibold text-black">
                    {viewProductsModalOrder.shippingAddress.city}, {viewProductsModalOrder.shippingAddress.state} - {viewProductsModalOrder.shippingAddress.postalCode}
                  </span>
                </div>
              )}
            </div>

            {/* Products List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Ordered Products ({viewProductsModalOrder.orderItems?.length || 0})
              </h3>
              
              <div className="divide-y divide-gray-100 border rounded-lg overflow-hidden bg-white shadow-sm">
                {viewProductsModalOrder.orderItems?.map((item: any, idx: number) => {
                  const itemTotal = (item.price || 0) * (item.quantity || 1);
                  const productId = item.product?._id || item.product;
                  
                  return (
                    <div key={idx} className="p-4 flex items-center gap-4 hover:bg-gray-50/80 transition-colors">
                      {/* Photo Thumbnail */}
                      <div 
                        onClick={() => item.image && setPreviewImage(item.image)}
                        className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-100 cursor-pointer group shadow-sm"
                        title="Click to view full photo"
                      >
                        <img
                          src={item.image || "/placeholder.png"}
                          alt={item.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                          onError={(e) => {
                            (e.target as HTMLElement).setAttribute("src", "/placeholder.png");
                          }}
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[11px] font-bold">
                          Zoom 🔍
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-sm text-black">{item.name}</h4>
                          {productId && (
                            <a
                              href={typeof item.product === 'object' && item.product?.slug ? `/shop/${item.product.slug}` : `/shop?search=${encodeURIComponent(item.name)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 text-[11px] text-blue-600 hover:underline inline-flex items-center gap-1 font-bold border border-blue-200 bg-blue-50 px-2 py-1 rounded"
                              title="View Product Page on Store"
                            >
                              <ExternalLink size={12} /> View Product
                            </a>
                          )}
                        </div>
                        
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded bg-gray-100 px-2 py-0.5 font-bold text-gray-800 border border-gray-200">
                            Size: {item.size}
                          </span>
                          <span className="rounded bg-gray-100 px-2 py-0.5 font-bold text-gray-800 border border-gray-200">
                            Qty: {item.quantity}
                          </span>
                          <span className="text-gray-500 font-medium">
                            Unit Price: ₹{(item.price || 0).toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>

                      {/* Subtotal */}
                      <div className="text-right shrink-0">
                        <div className="text-[10px] uppercase font-bold text-gray-400">Total</div>
                        <div className="font-bold text-black text-sm">
                          ₹{itemTotal.toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Summary Footer */}
            <div className="mt-4 border-t pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div className="text-xs text-gray-500">
                Total Items: <span className="font-bold text-black">{viewProductsModalOrder.orderItems?.reduce((acc: number, curr: any) => acc + (curr.quantity || 1), 0)} units</span>
              </div>
              <div className="text-right">
                {viewProductsModalOrder.discountAmount > 0 && (
                  <div className="text-xs text-green-600 font-bold mb-0.5">
                    Discount Applied ({viewProductsModalOrder.couponCode || "Coupon"}): -₹{(viewProductsModalOrder.discountAmount || 0).toLocaleString("en-IN")}
                  </div>
                )}
                <div>
                  <span className="text-xs text-gray-500 mr-2">Order Total:</span>
                  <span className="font-serif text-lg font-bold text-black">
                    ₹{(viewProductsModalOrder.totalPrice || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
            
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setViewProductsModalOrder(null)}
                className="rounded-lg bg-black px-5 py-2 text-xs font-bold text-white uppercase tracking-wider hover:bg-gray-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Image Preview / Lightbox Modal */}
      {previewImage && (
        <div 
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 cursor-pointer"
        >
          <div className="relative max-w-3xl max-h-[85vh] p-2 bg-white rounded-lg shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-3 right-3 z-10 rounded-full bg-black/70 p-1.5 text-white hover:bg-black transition-colors"
            >
              <X size={20} />
            </button>
            <img
              src={previewImage}
              alt="Product Photo Preview"
              className="max-h-[80vh] w-auto max-w-full object-contain rounded"
              onError={(e) => {
                (e.target as HTMLElement).setAttribute("src", "/placeholder.png");
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
