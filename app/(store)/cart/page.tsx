"use client";

import Image from "next/image";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { useEffect, useState } from "react";
import { getProduct } from "@/lib/api";

export default function CartPage() {
  const {
    cart,
    removeFromCart,
    updateQuantity,
    isInitialized,
    isAuthenticated,
    showLoginModal,
  } = useStore();

  // No forced login on cart page; users can view cart as guests.
  const [liveStockMap, setLiveStockMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (cart.length === 0) return;
    let active = true;

    const uniqueSlugs = Array.from(new Set(cart.map((item) => item.slug).filter(Boolean)));
    Promise.all(
      uniqueSlugs.map((slug) =>
        getProduct(slug, true)
          .then((res) => ({ slug, product: res?.product || null }))
          .catch(() => ({ slug, product: null }))
      )
    ).then((results) => {
      if (!active) return;
      const bySlug = new Map(results.map((r) => [r.slug, r.product]));
      const nextMap: Record<string, number> = {};
      cart.forEach((item) => {
        const liveProd = bySlug.get(item.slug);
        if (!liveProd || liveProd.stock <= 0) {
          nextMap[`${item._id}-${item.size}`] = 0;
        } else {
          const sizeObj = liveProd.sizes?.find((s: any) => s.size === item.size);
          nextMap[`${item._id}-${item.size}`] = sizeObj ? sizeObj.stock : liveProd.stock;
        }
      });
      setLiveStockMap(nextMap);
    });

    return () => {
      active = false;
    };
  }, [cart]);

  const hasStockIssue = cart.some((item) => {
    const key = `${item._id}-${item.size}`;
    if (!(key in liveStockMap)) return false;
    return liveStockMap[key] <= 0 || item.quantity > liveStockMap[key];
  });

  const subtotal = cart.reduce(
    (total, item) =>
      total + item.price * item.quantity,
    0
  );

  if (cart.length === 0) {
    return (
      <main className="min-h-screen bg-white px-5 py-20 text-center text-black">
        <h1 className="font-serif text-4xl font-bold">
          Your Cart
        </h1>

        <p className="mt-4 text-gray-500">
          Your cart is empty.
        </p>

        <Link
          href="/shop"
          className="mt-8 inline-block bg-black px-8 py-4 text-sm font-bold tracking-wider text-[#f4c84a]"
        >
          CONTINUE SHOPPING
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white px-3.5 py-8 text-black sm:px-8 sm:py-12 lg:px-12 w-full max-w-full box-border overflow-x-hidden">
      <div className="mx-auto w-full max-w-6xl min-w-0">

        <h1 className="font-serif text-3xl sm:text-4xl font-bold">
          Your Cart
        </h1>

        <div className="mt-8 sm:mt-10 grid gap-8 sm:gap-10 lg:grid-cols-[minmax(0,1fr)_350px] w-full min-w-0 max-w-full">

          {/* ITEMS */}

          <div className="space-y-6 w-full min-w-0 max-w-full">
            {cart.map((item) => (
              <div
                key={`${item._id}-${item.size}`}
                className="flex gap-4 border-b pb-6"
              >
                <div className="relative h-32 w-24 shrink-0 bg-gray-100">
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col">
                  <Link
                    href={`/shop/${item.slug}`}
                    className="font-serif font-bold hover:underline"
                  >
                    {item.name}
                  </Link>

                  <p className="mt-1 text-sm text-gray-500">
                    Size: {item.size}
                  </p>

                  {(() => {
                    const key = `${item._id}-${item.size}`;
                    if (!(key in liveStockMap)) return null;
                    const avail = liveStockMap[key];
                    if (avail <= 0) {
                      return (
                        <span className="mt-1 inline-block w-fit rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">
                          Out of Stock
                        </span>
                      );
                    }
                    if (item.quantity > avail) {
                      return (
                        <span className="mt-1 inline-block w-fit rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                          Only {avail} left in stock
                        </span>
                      );
                    }
                    return null;
                  })()}

                  <p className="mt-2 font-bold">
                    ₹{item.price.toLocaleString("en-IN")}
                  </p>

                  <div className="mt-auto flex items-center gap-3">
                    <button
                      onClick={() =>
                        updateQuantity(
                          item._id,
                          item.size,
                          item.quantity - 1
                        )
                      }
                      className="h-8 w-8 border"
                    >
                      −
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      onClick={() =>
                        updateQuantity(
                          item._id,
                          item.size,
                          item.quantity + 1
                        )
                      }
                      className="h-8 w-8 border"
                    >
                      +
                    </button>

                    <button
                      onClick={() =>
                        removeFromCart(
                          item._id,
                          item.size
                        )
                      }
                      className="ml-auto"
                      aria-label="Remove item"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* SUMMARY */}

          <div className="h-fit border p-6">
            <h2 className="font-serif text-xl font-bold">
              Order Summary
            </h2>

            <div className="mt-6 flex justify-between">
              <span>Subtotal</span>

              <span className="font-bold">
                ₹{subtotal.toLocaleString("en-IN")}
              </span>
            </div>

            <p className="mt-3 text-xs text-gray-500">
              Shipping and taxes calculated at checkout.
            </p>

            {hasStockIssue ? (
              <div className="mt-6">
                <button
                  type="button"
                  disabled
                  className="block w-full cursor-not-allowed bg-gray-300 px-6 py-4 text-center text-sm font-bold tracking-wider text-gray-500"
                >
                  PROCEED TO CHECKOUT
                </button>
                <p className="mt-2 text-center text-xs font-semibold text-red-600">
                  Please remove or adjust out-of-stock items to continue.
                </p>
              </div>
            ) : (
              <Link
                href="/checkout"
                className="mt-6 block bg-black px-6 py-4 text-center text-sm font-bold tracking-wider text-[#f4c84a]"
              >
                PROCEED TO CHECKOUT
              </Link>
            )}
          </div>

        </div>
      </div>
    </main>
  );
}