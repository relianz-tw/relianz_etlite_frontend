"use client";

import Sidebar from "@/components/sideBar";
import { PendingDot } from "@/features/vat-reconcile/SidebarTaskCard";
import { VatReconcileProvider } from "@/features/vat-reconcile/VatReconcileContext";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// 側邊欄寬度：預設 224px，桌機可拖曳調整，範圍 200-400px，僅本次瀏覽有效
const SIDEBAR_DEFAULT_WIDTH = 224;
const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 400;

// 不套用側欄殼層的公開頁面（免登入簽署頁、全螢幕嚮導版型等）
const SHELL_FREE_PATH_PREFIXES = [
  "/withholding/labor/sign", // 勞報單對外免登入簽署頁
  "/withholding/earnings-distribution/sign", // 盈餘分配議事錄董事免登入簽署頁
  "/onboarding", // 客戶開通引導流程：全螢幕嚮導版型，含 /onboarding/payment/*
  "/initialization", // 開帳精靈：全螢幕嚮導版型，付款完成後、進系統前的公司資料與期初設定
  "/test", // 開發用測試頁（如原件座標測試），不需要側欄
];

// 側邊欄殼層：桌機固定展開（不可收合，寬度可拖曳），手機採 Overlay（浮層，由頂部列選單鈕開合）
const AppShell = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);

  // 手機（Overlay 模式）下切換路由時自動收合側邊欄
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (SHELL_FREE_PATH_PREFIXES.some((p) => pathname?.startsWith(p))) {
    return <>{children}</>;
  }

  return (
    // 申報對帳資料全站共用（側欄任務卡、手機選單圓點、對帳頁），故 Provider 掛在殼層；免殼層頁面不會打對帳 API
    <VatReconcileProvider>
    <div style={{ "--sidebar-w": `${sidebarWidth}px` } as React.CSSProperties}>
      {/* 手機版固定頂部列：logo 與選單鈕同列呈現 */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-surface-cream bg-white px-4 nav:hidden print:hidden">
        <picture>
          <img
            src="/etlite/logo.png"
            alt="logo"
            className="w-[100px]"
            fetchPriority="high"
          />
        </picture>
        <button
          type="button"
          aria-label="開啟選單"
          onClick={() => setOpen(true)}
          className="relative text-neutral-dark hover:text-brand-primary"
        >
          <Menu size={22} />
          <PendingDot />
        </button>
      </header>

      <Sidebar
        open={open}
        onToggle={() => setOpen((o) => !o)}
        onWidthChange={setSidebarWidth}
        minWidth={SIDEBAR_MIN_WIDTH}
        maxWidth={SIDEBAR_MAX_WIDTH}
      />

      {/* 手機版固定頂部列高度需保留淨空；桌機側邊欄固定展開，版面依側欄目前寬度留出空間；
          列印時（如勞務報酬單）側欄與淨空皆不需要，比照 print:hidden 一併還原 */}
      <div className="pt-14 nav:ml-[var(--sidebar-w)] nav:pt-0 print:ml-0 print:pt-0">{children}</div>
    </div>
    </VatReconcileProvider>
  );
};

export default AppShell;
