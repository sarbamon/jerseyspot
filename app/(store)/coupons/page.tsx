"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/components/StoreProvider";
import { getPublicCoupons } from "@/lib/api";
import Link from "next/link";
import { Ticket, Copy, Check } from "lucide-react";

export default function CouponsPage() {
  const { isAuthenticated, isInitialized, showLoginModal } = useStore();
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    getPublicCoupons()
      .then((res) => {
        if (res?.success && Array.isArray(res.coupons)) {
          setCoupons(res.coupons);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  if (isInitialized && !isAuthenticated) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center bg-gray-50 px-5 text-black">
        <h1 className="mb-4 font-serif text-3xl font-bold">My Coupons</h1>
        <p className="text-gray-500 mb-6">Please log in to view your coupons.</p>
        <button onClick={showLoginModal} className="bg-black px-8 py-3 text-sm font-bold uppercase tracking-wider text-[#f4c84a] transition hover:bg-gray-900">
          LOGIN
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12 text-black sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8">
          <h1 className="font-serif text-3xl font-black tracking-widest text-black">
            AVAILABLE COUPONS
          </h1>
          <Link
            href="/account"
            className="mt-4 sm:mt-0 text-xs font-bold text-gray-400 uppercase tracking-wider hover:text-black"
          >
            Back to Account
          </Link>
        </div>

        {loading ? (
          <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500">
            Loading coupons...
          </div>
        ) : coupons.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-gray-200 bg-white p-12 text-center shadow-sm">
            <Ticket size={48} className="mb-4 text-gray-400" />
            <h2 className="mb-2 text-xl font-bold">No active coupons</h2>
            <p className="mb-6 text-gray-500">Check back later for exclusive discount codes and offers.</p>
            <Link href="/shop" className="bg-black px-8 py-3 font-bold uppercase tracking-wider text-[#f4c84a] transition hover:bg-gray-800">
              START SHOPPING
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {coupons.map((coupon) => (
              <div
                key={coupon._id}
                className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-900">
                      <Ticket size={14} />
                      {coupon.discountType === "free_shipping"
                        ? "Free Delivery"
                        : coupon.discountType === "percentage"
                        ? `${coupon.discountValue}% OFF`
                        : `₹${coupon.discountValue} OFF`}
                    </span>
                    {coupon.isOneTimePerUser && (
                      <span className="text-[10px] font-bold uppercase text-gray-400">
                        1x Per User
                      </span>
                    )}
                  </div>

                  <p className="font-mono text-xl font-black tracking-wider text-black">
                    {coupon.code}
                  </p>

                  <div className="mt-2 space-y-1 text-xs text-gray-500">
                    {coupon.minOrderAmount > 0 && (
                      <p>Min. order: ₹{coupon.minOrderAmount.toLocaleString("en-IN")}</p>
                    )}
                    {coupon.maxDiscountCap && (
                      <p>Max discount: ₹{coupon.maxDiscountCap.toLocaleString("en-IN")}</p>
                    )}
                    {coupon.applyToShipping && coupon.discountType !== "free_shipping" && (
                      <p>Includes shipping discount</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(coupon.code)}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#f4c84a] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:opacity-90"
                >
                  {copiedCode === coupon.code ? (
                    <>
                      <Check size={14} />
                      COPIED!
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      COPY CODE
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
