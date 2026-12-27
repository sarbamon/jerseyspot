import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { StoreProvider } from "@/components/StoreProvider";
import LoginModal from "@/components/LoginModal";
import SetPasswordModal from "@/components/SetPasswordModal";
import SnowEffect from "@/components/SnowEffect";
import { getSiteConfig } from "@/lib/api";

export default async function StoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let categories: { name: string; href: string }[] = [];
  try {
    const configData = await getSiteConfig();
    if (configData.config && configData.config.categories) {
      categories = configData.config.categories;
    }
  } catch (err: any) {
    if (err?.digest === 'DYNAMIC_SERVER_USAGE' || err?.name === 'DynamicServerError' || err?.message?.includes('DYNAMIC_SERVER_USAGE')) {
      throw err;
    }
  }

  // Fallback to defaults if no categories are configured
  if (categories.length === 0) {
    categories = [
      { name: "Player Version", href: "/shop?category=player-version" },
      { name: "Fan Version", href: "/shop?category=fan-version" },
      { name: "Sets", href: "/shop?category=sets" },
      { name: "Retro", href: "/shop?category=retro" },
      { name: "Recommended", href: "/shop?category=recommended" },
    ];
  }

  return (
    <div className="store-dark flex min-h-screen flex-col bg-[#0a0a0a] text-white w-full max-w-full overflow-x-hidden">
      <SnowEffect />
      <StoreProvider>
        <Header categories={categories} />
        <div className="flex-1 w-full max-w-full min-w-0 overflow-x-hidden">{children}</div>
        <LoginModal />
        <SetPasswordModal />
        <Footer categories={categories} />
      </StoreProvider>
    </div>
  );
}
