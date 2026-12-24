"use client";

import { Package, ShoppingCart, IndianRupee, Users } from "lucide-react";
import { getProducts, getOrders, getUsers } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { useEffect, useState } from "react";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState([
    { name: "Total Revenue", value: "₹0", icon: IndianRupee, trend: "" },
    { name: "Active Orders", value: "0", icon: ShoppingCart, trend: "" },
    { name: "Total Products", value: "0", icon: Package, trend: "" },
    { name: "Customers", value: "0", icon: Users, trend: "" },
  ]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [monthlyRevenue, setMonthlyRevenue] = useState<
    { key: string; label: string; revenue: number; orders: number }[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [productsData, ordersData, usersData] = await Promise.all([
          getProducts(),
          getOrders(true).catch(() => ({ orders: [] })),
          getUsers().catch(() => ({ users: [] }))
        ]);
        
        const productsCount = productsData.products ? productsData.products.length : 0;
        
        let totalRevenue = 0;
        let activeOrdersCount = 0;
        let fetchedOrders = [];
        
        if (ordersData && ordersData.orders) {
           // Exclude payment failed orders from dashboard metrics and recent orders list
           const paidOrders = ordersData.orders.filter((o: any) => o.isPaid);
           fetchedOrders = paidOrders;
           
           const monthMap = new Map<string, { key: string; label: string; revenue: number; orders: number }>();

           paidOrders.forEach((o: any) => {
             const price = Number(o.totalPrice) || 0;
             totalRevenue += price;

             const date = new Date(o.paidAt || o.createdAt);
             if (!isNaN(date.getTime())) {
               const year = date.getFullYear();
               const month = date.getMonth();
               const key = `${year}-${String(month + 1).padStart(2, "0")}`;
               const label = date.toLocaleString("en-IN", { month: "long", year: "numeric" });
               const existing = monthMap.get(key) || { key, label, revenue: 0, orders: 0 };
               existing.revenue += price;
               existing.orders += 1;
               monthMap.set(key, existing);
             }
             
             const isDelivered = o.deliveryStatus === "Delivered" || o.isDelivered;
             const isCancelled = o.deliveryStatus === "Cancelled" || o.isCancelled;
             
             if (!isDelivered && !isCancelled) {
               activeOrdersCount += 1;
             }
           });

           const sortedMonths = Array.from(monthMap.values()).sort((a, b) =>
             b.key.localeCompare(a.key)
           );
           setMonthlyRevenue(sortedMonths);

           const now = new Date();
           const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
           const currentMonthTotal = monthMap.get(currentMonthKey)?.revenue || 0;
           const currentMonthTrend = `This month: ₹${currentMonthTotal.toLocaleString("en-IN")}`;

           setStats([
             { name: "Total Revenue", value: `₹${totalRevenue.toLocaleString("en-IN")}`, icon: IndianRupee, trend: currentMonthTrend },
             { name: "Active Orders", value: activeOrdersCount.toString(), icon: ShoppingCart, trend: "" },
             { name: "Total Products", value: productsCount.toString(), icon: Package, trend: "" },
             { name: "Customers", value: (usersData?.users?.length || 0).toString(), icon: Users, trend: "" },
           ]);
        } else {
           setStats([
             { name: "Total Revenue", value: "₹0", icon: IndianRupee, trend: "This month: ₹0" },
             { name: "Active Orders", value: "0", icon: ShoppingCart, trend: "" },
             { name: "Total Products", value: productsCount.toString(), icon: Package, trend: "" },
             { name: "Customers", value: (usersData?.users?.length || 0).toString(), icon: Users, trend: "" },
           ]);
        }
        
        if (fetchedOrders.length > 0) {
           setRecentOrders(fetchedOrders.slice(0, 5));
        }
        
      } catch (err) {
        console.error("Dashboard error", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div>
      <h1 className="mb-8 font-serif text-3xl font-bold tracking-wide text-black">
        Dashboard
      </h1>

      {loading ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-gray-200 bg-white">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-black"></div>
        </div>
      ) : (
        <>
          {/* STATS CARDS */}
          <div className="mb-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.name} className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold tracking-wider text-gray-500 uppercase">{stat.name}</p>
                    <div className="rounded-md bg-gray-100 p-2 text-black">
                      <Icon size={20} />
                    </div>
                  </div>
                  <div className="mt-4 flex items-baseline gap-4">
                    <p className="text-3xl font-bold text-black">{stat.value}</p>
                  </div>
                  {stat.trend && (
                    <p className="mt-2 text-xs font-medium text-gray-500">{stat.trend}</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* MONTHLY REVENUE BREAKDOWN */}
          <div className="mb-10 rounded-lg border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="font-serif text-lg font-bold text-black">Monthly Revenue</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-6 py-4">Month</th>
                    <th className="px-6 py-4">Paid Orders</th>
                    <th className="px-6 py-4 w-1/3">Share</th>
                    <th className="px-6 py-4 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {monthlyRevenue.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                        No revenue data yet.
                      </td>
                    </tr>
                  ) : (
                    (() => {
                      const maxMonthRevenue = Math.max(...monthlyRevenue.map((m) => m.revenue), 1);
                      return monthlyRevenue.map((m) => {
                        const pct = Math.round((m.revenue / maxMonthRevenue) * 100);
                        return (
                          <tr key={m.key} className="transition-colors hover:bg-gray-50">
                            <td className="px-6 py-4 font-bold text-black">{m.label}</td>
                            <td className="px-6 py-4">{m.orders}</td>
                            <td className="px-6 py-4">
                              <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-black"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </td>
                            <td className="px-6 py-4 text-right font-bold text-black">
                              ₹{m.revenue.toLocaleString("en-IN")}
                            </td>
                          </tr>
                        );
                      });
                    })()
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RECENT ORDERS TABLE */}
          <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="font-serif text-lg font-bold text-black">Recent Orders</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-6 py-4">Order ID</th>
                    <th className="px-6 py-4">Customer</th>
                    <th className="px-6 py-4">Date</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {recentOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                        No recent orders.
                      </td>
                    </tr>
                  ) : (
                    recentOrders.map((order) => (
                      <tr key={order._id} className="transition-colors hover:bg-gray-50">
                        <td className="px-6 py-4 font-bold text-black font-mono text-xs">{order.customOrderId || order._id}</td>
                        <td className="px-6 py-4">{order.shippingAddress?.firstName} {order.shippingAddress?.lastName}</td>
                        <td className="px-6 py-4 whitespace-nowrap">{formatDate(order.createdAt)}</td>
                        <td className="px-6 py-4">
                          <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${
                            (order.deliveryStatus === 'Order Received' || order.deliveryStatus === 'Processing' || order.deliveryStatus === 'Placed') ? 'bg-amber-100 text-amber-800' :
                            (order.deliveryStatus === 'Order Confirmed & Ready to Ship' || order.deliveryStatus === 'Order Confirmed & Placed') ? 'bg-purple-100 text-purple-800' :
                            (order.deliveryStatus === 'Order Picked Up by Delivery Partner' || order.deliveryStatus === 'In Transit' || order.deliveryStatus === 'Near You' || order.deliveryStatus === 'Out for Delivery') ? 'bg-blue-100 text-blue-800' :
                            order.deliveryStatus === 'Delivered' ? 'bg-green-100 text-green-800' :
                            order.deliveryStatus === 'Cancelled' ? 'bg-red-100 text-red-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {order.deliveryStatus || 'Order Received'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right font-bold text-black">₹{order.totalPrice.toLocaleString("en-IN")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
