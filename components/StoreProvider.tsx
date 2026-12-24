"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

import { getUserProfile, isTokenExpired, clearUserSession } from "@/lib/api";

export type StoreProduct = {
  _id: string;
  name: string;
  slug: string;
  price: number;
  originalPrice?: number;
  image: string;
  team: string;
  sizes: { size: string; stock: number }[];
};

export type CartItem = StoreProduct & {
  size: string;
  quantity: number;
};

type StoreContextType = {
  cart: CartItem[];
  wishlist: StoreProduct[];

  addToCart: (product: StoreProduct, size: string) => void;
  removeFromCart: (id: string, size: string) => void;
  updateQuantity: (
    id: string,
    size: string,
    quantity: number
  ) => void;
  clearCart: () => void;

  toggleWishlist: (product: StoreProduct) => void;
  isWishlisted: (id: string) => boolean;

  cartCount: number;
  wishlistCount: number;

  isAuthenticated: boolean;
  isInitialized: boolean;
  user: any | null;
  login: (token: string, user: any) => void;
  logout: () => void;

  isLoginModalOpen: boolean;
  showLoginModal: () => void;
  closeLoginModal: () => void;

  updateUser: (userData: any) => void;
};

const StoreContext = createContext<StoreContextType | undefined>(
  undefined
);

export function StoreProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<StoreProduct[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const [user, setUser] = useState<any | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const savedCart = localStorage.getItem("jerseyspot-cart");
    const savedWishlist = localStorage.getItem(
      "jerseyspot-wishlist"
    );

    if (savedCart) {
      setCart(JSON.parse(savedCart));
    }

    if (savedWishlist) {
      setWishlist(JSON.parse(savedWishlist));
    }

    const auth = localStorage.getItem("jerseyspot-auth");
    const savedUser = localStorage.getItem("jerseyspot-user");
    const token = localStorage.getItem("jerseyspot-token");

    if (auth === "true") {
      if (!token || isTokenExpired(token)) {
        clearUserSession();
      } else {
        setIsAuthenticated(true);
        if (savedUser) {
          try {
            setUser(JSON.parse(savedUser));
          } catch (e) {}
        }

        getUserProfile()
          .then((res) => {
            if (res.success && res.user) {
              setUser(res.user);
              localStorage.setItem("jerseyspot-user", JSON.stringify(res.user));
            }
          })
          .catch(() => {});
      }
    }
    
    setIsInitialized(true);
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      setIsAuthenticated(false);
      setUser(null);
    };

    const handleWindowFocus = () => {
      const auth = localStorage.getItem("jerseyspot-auth");
      const token = localStorage.getItem("jerseyspot-token");
      if (auth === "true" && (!token || isTokenExpired(token))) {
        clearUserSession();
      }
    };

    window.addEventListener("jerseyspot-auth-expired", handleAuthExpired);
    window.addEventListener("focus", handleWindowFocus);
    return () => {
      window.removeEventListener("jerseyspot-auth-expired", handleAuthExpired);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, []);

  useEffect(() => {
    if (!isInitialized) return;
    localStorage.setItem(
      "jerseyspot-cart",
      JSON.stringify(cart)
    );
  }, [cart, isInitialized]);

  useEffect(() => {
    if (!isInitialized) return;
    localStorage.setItem(
      "jerseyspot-wishlist",
      JSON.stringify(wishlist)
    );

    if (isAuthenticated) {
      import("@/lib/api").then((m) => {
        m.updateUserProfile({
          wishlist: wishlist.map((p) => p._id),
        }).catch(() => {});
      });
    }
  }, [wishlist, isInitialized, isAuthenticated]);

  const getMaxStock = (product: StoreProduct, size: string): number => {
    const sizeEntry = product.sizes?.find((s) => s.size === size);
    return sizeEntry ? sizeEntry.stock : 0;
  };

  const addToCart = (
    product: StoreProduct,
    size: string
  ) => {
    const maxStock = getMaxStock(product, size);
    if (maxStock <= 0) return;

    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) =>
          item._id === product._id &&
          item.size === size
      );

      if (existing) {
        if (existing.quantity >= maxStock) return currentCart;
        return currentCart.map((item) =>
          item._id === product._id &&
          item.size === size
            ? {
                ...item,
                quantity: Math.min(item.quantity + 1, maxStock),
              }
            : item
        );
      }

      return [
        ...currentCart,
        {
          ...product,
          size,
          quantity: 1,
        },
      ];
    });
  };

  const removeFromCart = (
    id: string,
    size: string
  ) => {
    setCart((currentCart) =>
      currentCart.filter(
        (item) =>
          !(item._id === id && item.size === size)
      )
    );
  };

  const updateQuantity = (
    id: string,
    size: string,
    quantity: number
  ) => {
    if (quantity <= 0) {
      removeFromCart(id, size);
      return;
    }

    setCart((currentCart) =>
      currentCart.map((item) => {
        if (item._id === id && item.size === size) {
          const maxStock = getMaxStock(item, size);
          const cappedQty = maxStock > 0 ? Math.min(quantity, maxStock) : item.quantity;
          return {
            ...item,
            quantity: cappedQty,
          };
        }
        return item;
      })
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const toggleWishlist = (
    product: StoreProduct
  ) => {
    setWishlist((currentWishlist) => {
      const productId = String(product._id || (product as any).id || "");
      const exists = currentWishlist.some(
        (item) => String(item._id || (item as any).id || "") === productId
      );

      if (exists) {
        return currentWishlist.filter(
          (item) => String(item._id || (item as any).id || "") !== productId
        );
      }

      return [...currentWishlist, product];
    });
  };

  const isWishlisted = (id: string) => {
    const targetId = String(id || "");
    return wishlist.some(
      (item) => String(item._id || (item as any).id || "") === targetId
    );
  };

  const login = (token: string, userData: any) => {
    localStorage.setItem("jerseyspot-auth", "true");
    localStorage.setItem("jerseyspot-token", token);
    localStorage.setItem("jerseyspot-user", JSON.stringify(userData));
    setIsAuthenticated(true);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem("jerseyspot-auth");
    localStorage.removeItem("jerseyspot-token");
    localStorage.removeItem("jerseyspot-user");
    setIsAuthenticated(false);
    setUser(null);
  };

  const showLoginModal = () => setIsLoginModalOpen(true);
  const closeLoginModal = () => setIsLoginModalOpen(false);

  const updateUser = (userData: any) => {
    if (!user) return;
    const updatedUser = { ...user, ...userData };
    setUser(updatedUser);
    localStorage.setItem("jerseyspot-user", JSON.stringify(updatedUser));
  };

  return (
    <StoreContext.Provider
      value={{
        cart,
        wishlist,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        toggleWishlist,
        isWishlisted,
        cartCount: cart.reduce(
          (total, item) => total + item.quantity,
          0
        ),
        wishlistCount: wishlist.length,
        isAuthenticated,
        isInitialized,
        user,
        login,
        logout,
        isLoginModalOpen,
        showLoginModal,
        closeLoginModal,
        updateUser,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);

  if (!context) {
    throw new Error(
      "useStore must be used inside StoreProvider"
    );
  }

  return context;
}