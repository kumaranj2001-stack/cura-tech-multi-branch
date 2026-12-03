/**
 * Support, Knowledge Base, Desktop Portal & GST Filing Handler for CuraTech Pharmacy ERP.
 * Provides unified backend logic for Live Chat FAQ retrieval, WhatsApp Helpdesk metadata,
 * Desktop Application launcher generation, and statutory GST (GSTR-1 / GSTR-3B) calculations.
 */

export const WHATSAPP_SUPPORT_NUMBER = "+91 89407 12139";
export const WHATSAPP_SUPPORT_DIGITS = "918940712139";

export const SUPPORT_KNOWLEDGE_BASE = [
  {
    id: "grn-entry",
    category: "Purchases & GRN",
    title: "How to Perform Goods Receipt Note (GRN) Entries",
    summary: "Step-by-step workflow to receive supplier stock, validate batches, and submit GRNs for approval.",
    keywords: ["grn", "goods receipt", "purchase", "supplier invoice", "receive", "stock entry", "autofill", "auto-fill", "add medicine", "approval"],
    steps: [
      "Navigate to Purchases / GRN from the left sidebar.",
      "Select the registered Supplier and enter the Supplier Invoice Number and Invoice Date.",
      "Optional: Use 'Auto-fill from supplier invoice' (PDF/Excel/Image) to extract line items automatically, or add items manually.",
      "Search for the medicine in the Product Name dropdown. If it does not exist, click '+ Add New Medicine', enter Medicine Name, Classification (Narcotic / Non-Narcotic), and Minimum Stock Level, then click 'Add Medicine'.",
      "Enter Batch Number, Expiry Date, Receiving Quantity, PTR (Purchase Rate), MRP/Selling Price, and GST % for each item.",
      "Review any Agency Discount Fixation and verify totals, then click 'Submit GRN'.",
      "Once a Super Admin or Developer approves the GRN under GRN Approvals, inventory stock updates automatically across the active branch."
    ],
  },
  {
    id: "sales-order",
    category: "Billing & Sales",
    title: "How to Generate Sales Orders & Tax Invoices",
    summary: "Create GST-compliant customer bills, verify narcotic prescriptions, and share/print invoices.",
    keywords: ["sales", "sales order", "bill", "billing", "invoice", "customer", "patient", "checkout", "pos", "upi", "print", "whatsapp", "prescription", "narcotic"],
    steps: [
      "Open New Billing from the left navigation sidebar.",
      "Search for an existing Patient by name/phone, or enter new patient details directly.",
      "Search and select medicines from available batches (FEFO — earliest expiry is highlighted first) and enter selling quantity.",
      "If any medicine in the cart is classified as Narcotic (and mandatory prescription is enabled), enter Doctor Name, Registration No., Prescription Date/Number, or attach the prescription file.",
      "Apply any fixed or percentage discount if permitted, then select Payment Method (Cash, UPI QR, or POS Swipe Machine).",
      "Click 'Generate Bill' to commit the invoice and deduct batch stock atomically.",
      "Use 'Print Invoice', 'Save as PDF', or 'Share on WhatsApp' directly from the generated invoice view."
    ],
  },
  {
    id: "batch-inventory",
    category: "Inventory Control",
    title: "How to Add Multi-Product Batch Stock Directly in Inventory",
    summary: "Queue multiple medicines under a single supplier when GRN Entry & Approvals is disabled.",
    keywords: ["inventory", "batch", "stock", "multi-product", "add to list", "expiry", "low stock", "minimum stock", "filter"],
    steps: [
      "When GRN Entry & Approvals is turned off in Settings -> Feature Controls, open Inventory.",
      "Click '+ Add Medicine' to open the multi-product batch entry form.",
      "Select the Supplier once at the top level.",
      "Enter each medicine's Name, Narcotic/Non-Narcotic classification, Minimum Stock Level, Batch, Quantity, Mfg/Expiry Dates, Buying & Selling Prices, and GST %.",
      "Click 'Add to List' to queue the item into the staged product table — product fields clear automatically while keeping the selected supplier.",
      "Review, edit, or remove rows in the staged list, then click 'Save' to commit all queued items in one batch."
    ],
  },
  {
    id: "gst-filing",
    category: "Tax & Compliance",
    title: "How to Inspect & Export GST Filings (GSTR-1 & GSTR-3B)",
    summary: "Review outward GST liability, approved purchase ITC, and slab-wise tax breakdowns.",
    keywords: ["gst", "tax", "gstr1", "gstr-1", "gstr3b", "gstr-3b", "itc", "filing", "cgst", "sgst", "gstin", "return"],
    steps: [
      "Open Settings -> Support & Operational Utilities and click 'GST Filing Utility'.",
      "Select your desired Filing Period (This Month, Last Month, Current Quarter, or Custom Date Range).",
      "Inspect the GSTR-3B summary showing Outward Taxable Supplies, Output GST (CGST + SGST), Eligible Purchase ITC from Approved GRNs, and Net GST Payable.",
      "Switch between the Slab Summary (0%, 5%, 12%, 18%, 28%), GSTR-1 Invoice Register, and Approved Purchase ITC tabs to verify line-level taxes.",
      "Export GSTR-1 CSV, GSTR-3B JSON, or a branded GST Filing PDF for your accountant or GST portal upload."
    ],
  },
  {
    id: "returns-handling",
    category: "Returns & Adjustments",
    title: "How to Process Sales Returns & Short-Expiry Purchase Returns",
    summary: "Issue customer credit adjustments and track damaged or near-expiry returns to suppliers.",
    keywords: ["return", "sales return", "purchase return", "short expiry", "expired", "refund", "credit"],
    steps: [
      "For customer returns, open Sales Return, locate the original invoice or medicine batch, enter return quantity and reason, and submit.",
      "For supplier / short-expiry stock returns, open Returns, select Return Type ('purchase' or 'short-expiry'), pick the batch, and record the quantity.",
      "Stock levels and audit logs update automatically upon submission."
    ],
  },
  {
    id: "store-profile-branch",
    category: "Store & Branch Settings",
    title: "Configuring Store Profile & Multi-Branch Mode",
    summary: "Switch between multi-branch ERP and single-store pharmacy mode with invoice header customization.",
    keywords: ["branch", "multi-branch", "single store", "store profile", "address", "phone", "invoice header", "white label"],
    steps: [
      "Developers can toggle 'Multi-Branch Management' inside Settings -> Feature Controls -> Branch Controls.",
      "When Multi-Branch is disabled, all branch selectors hide and the 'Store Profile' card appears directly above Staff Management in Settings.",
      "Update Pharmacy Display Name, GSTIN, Registered Address, and Phone Number in Store Profile and click 'Save Store Profile' to update all printed invoices."
    ],
  },
  {
    id: "urgent-support",
    category: "Helpdesk & Desktop Client",
    title: "Contacting Urgent WhatsApp Helpdesk or Installing Native Desktop App",
    summary: "Escalate critical issues to +91 89407 12139 or install the native Tauri 2.0 desktop application (.exe / .dmg / .AppImage).",
    keywords: ["whatsapp", "help", "support", "contact", "phone", "desktop", "install", "app", "download", "tauri", "exe", "dmg", "print", "tray", "error", "bug"],
    steps: [
      "For urgent troubleshooting, click 'WhatsApp Helpdesk' in Settings -> Support & Operational Utilities to message +91 89407 12139 directly with your store context pre-filled.",
      "To install CuraTech as a true native desktop program (with taskbar/dock icon, System Tray, silent OS printing, and auto-updates), open 'Desktop Application Portal' and download the Windows (.exe), macOS (.dmg), or Linux (.AppImage) installer."
    ],
  },
];

export function queryKnowledgeBase(rawQuery = "") {
  const query = String(rawQuery || "").trim().toLowerCase();
  if (!query) {
    return {
      matched: false,
      answer: "Welcome to CuraTech Support! Ask me about GRN entries, generating sales orders/invoices, batch inventory, GST filing, or store settings.",
      articles: SUPPORT_KNOWLEDGE_BASE.slice(0, 3),
      suggestions: [
        "How to perform GRN entry?",
        "How to generate a sales order?",
        "How to inspect GST filings?",
        "How to add batch stock in inventory?",
      ],
    };
  }

  const tokens = query
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored = SUPPORT_KNOWLEDGE_BASE.map((article) => {
    let score = 0;
    const titleLower = article.title.toLowerCase();
    const summaryLower = article.summary.toLowerCase();
    const stepsLower = article.steps.join(" ").toLowerCase();

    for (const kw of article.keywords) {
      if (query.includes(kw)) score += kw.includes(" ") ? 12 : 8;
    }
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 5;
      if (summaryLower.includes(tok)) score += 3;
      if (article.keywords.some((kw) => kw.includes(tok))) score += 4;
      if (stepsLower.includes(tok)) score += 1;
    }
    return { article, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      matched: false,
      answer: `I couldn't find an exact Knowledge Base guide for "${String(rawQuery).trim()}". Here are our top operational guides, or you can message our WhatsApp Helpdesk at ${WHATSAPP_SUPPORT_NUMBER} for urgent assistance.`,
      articles: SUPPORT_KNOWLEDGE_BASE.slice(0, 3),
      suggestions: [
        "How to perform GRN entry?",
        "How to generate a sales order?",
        "How to inspect GST filings?",
        "Contact WhatsApp Helpdesk",
      ],
    };
  }

  const top = scored[0].article;
  const related = scored.slice(1, 3).map((s) => s.article);
  const formattedSteps = top.steps.map((s, idx) => `${idx + 1}. ${s}`).join("\n");

  return {
    matched: true,
    answer: `**${top.title}**\n${top.summary}\n\n${formattedSteps}`,
    primaryArticle: top,
    articles: scored.slice(0, 3).map((s) => s.article),
    suggestions: related.length
      ? related.map((r) => r.title)
      : ["How to perform GRN entry?", "How to generate a sales order?", "How to inspect GST filings?"],
  };
}

export function getDesktopReleases(originUrl = "https://erp.curatechpharma.com") {
  const cleanOrigin = String(originUrl || "https://erp.curatechpharma.com").replace(/\/+$/, "");
  const version = "1.0.0";
  const releasesBase = String(
    process.env.TAURI_RELEASES_BASE_URL || "https://github.com/curatech/cura-tech-multi-branch/releases/latest/download"
  ).replace(/\/+$/, "");
  const releasePageUrl = String(
    process.env.TAURI_RELEASES_PAGE_URL || "https://github.com/curatech/cura-tech-multi-branch/releases/latest"
  );

  return {
    appName: "CuraTech Pharmacy Desktop",
    framework: "Tauri 2.0 (Native WebView + Auto-Updater)",
    version,
    updatedAt: "2026-12-03",
    appUrl: cleanOrigin,
    releasePageUrl,
    features: [
      "Standalone OS WebView window without browser URL bar or extensions",
      "System Tray integration, taskbar/dock icon, and single-instance lock",
      "Native OS print spooling for rapid counter thermal & A4 invoices",
      "Automatic over-the-air updates signed via Tauri Updater plugin",
    ],
    releases: [
      {
        id: "windows-tauri-exe",
        platform: "Windows 10 / 11 (Native .exe Installer)",
        badge: "Tauri 2.0 · Windows",
        size: "~9 MB (NSIS Setup)",
        filename: `CuraTech.Pharmacy_${version}_x64-setup.exe`,
        downloadUrl: `${releasesBase}/CuraTech.Pharmacy_${version}_x64-setup.exe`,
        releasePageUrl,
        description: "Installable Windows application with native System Tray, silent billing print spooler, single-instance lock, and automatic updates.",
        actionType: "installer",
        recommended: true,
      },
      {
        id: "macos-tauri-dmg",
        platform: "macOS 11+ (Universal .dmg)",
        badge: "Tauri 2.0 · macOS",
        size: "~12 MB (Apple Silicon + Intel)",
        filename: `CuraTech.Pharmacy_${version}_universal.dmg`,
        downloadUrl: `${releasesBase}/CuraTech.Pharmacy_${version}_universal.dmg`,
        releasePageUrl,
        description: "Universal macOS disk image for M-series & Intel Macs with Applications Dock integration and background tray menu.",
        actionType: "installer",
      },
      {
        id: "linux-tauri-appimage",
        platform: "Linux Desktop (.AppImage / .deb)",
        badge: "Tauri 2.0 · Linux",
        size: "~11 MB (x86_64 AppImage)",
        filename: `CuraTech.Pharmacy_${version}_amd64.AppImage`,
        downloadUrl: `${releasesBase}/CuraTech.Pharmacy_${version}_amd64.AppImage`,
        releasePageUrl,
        description: "Self-contained Linux executable built via GitHub Actions for Ubuntu, Fedora, and Debian counter terminals.",
        actionType: "installer",
      },
      {
        id: "pwa-browser-fallback",
        platform: "Browser Window Fallback (Chrome / Edge / Safari)",
        badge: "Instant Web App",
        size: "Zero Download",
        description: "Fallback standalone browser window for locked-down workstations where OS installers cannot be run.",
        actionType: "pwa",
      },
    ],
  };
}

export function buildDesktopLauncherFile(platform = "windows", originUrl = "http://localhost:5173") {
  const safeUrl = /^https?:\/\//i.test(String(originUrl || ""))
    ? String(originUrl).trim()
    : "http://localhost:5173";

  const p = String(platform || "windows").toLowerCase();
  if (p === "macos" || p === "mac") {
    const escaped = safeUrl.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return {
      filename: "CuraTech-Pharmacy.webloc",
      contentType: "application/xml; charset=utf-8",
      content: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>URL</key>\n\t<string>${escaped}</string>\n</dict>\n</plist>\n`,
    };
  }
  if (p === "linux") {
    return {
      filename: "curatech-pharmacy.desktop",
      contentType: "text/plain; charset=utf-8",
      content: `[Desktop Entry]\nVersion=1.0\nType=Application\nName=CuraTech Pharmacy ERP\nComment=CuraTech Pharmacy Management System\nExec=xdg-open ${safeUrl}\nTerminal=false\nCategories=Office;MedicalSoftware;\n`,
    };
  }
  return {
    filename: "CuraTech-Pharmacy.url",
    contentType: "text/plain; charset=utf-8",
    content: `[InternetShortcut]\nURL=${safeUrl}\n`,
  };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function computeGstFilingSummary({ invoices = [], grns = [], from = "", to = "", branchId = "" } = {}) {
  const fromMs = from ? new Date(`${from}T00:00:00`).getTime() : null;
  const toMs = to ? new Date(`${to}T23:59:59.999`).getTime() : null;

  const inRange = (dateStr) => {
    if (!dateStr) return !fromMs && !toMs;
    const ms = new Date(dateStr).getTime();
    if (!Number.isFinite(ms)) return false;
    if (fromMs !== null && ms < fromMs) return false;
    if (toMs !== null && ms > toMs) return false;
    return true;
  };

  const matchBranch = (row) => !branchId || !row?.branchId || row.branchId === branchId;

  const filteredInvoices = (Array.isArray(invoices) ? invoices : []).filter(
    (inv) => inv && matchBranch(inv) && inRange(inv.date)
  );
  const filteredApprovedGrns = (Array.isArray(grns) ? grns : []).filter(
    (g) => g && g.status === "approved" && matchBranch(g) && inRange(g.date)
  );

  const slabMap = new Map();
  for (const rate of [0, 5, 12, 18, 28]) {
    slabMap.set(rate, { rate, taxableValue: 0, cgst: 0, sgst: 0, totalTax: 0, invoiceCount: 0, itemCount: 0 });
  }

  let totalTaxableOutward = 0;
  let totalOutputTax = 0;
  let totalDiscountOutward = 0;
  let totalGrossSales = 0;

  const outwardInvoices = filteredInvoices.map((inv) => {
    const items = Array.isArray(inv.items) ? inv.items : [];
    let invTaxable = 0;
    let invTax = Number(inv.taxAmount) || 0;
    const invSlabs = new Set();

    if (items.length > 0) {
      const rawSubtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
      const discRatio = rawSubtotal > 0 && (Number(inv.discount) || 0) > 0
        ? Math.max(0, 1 - (Number(inv.discount) || 0) / rawSubtotal)
        : 1;

      let computedTaxSum = 0;
      for (const it of items) {
        const lineGross = (Number(it.qty) || 0) * (Number(it.price) || 0) * discRatio;
        const rate = Number(it.gst) || 0;
        const lineTax = (lineGross * rate) / 100;
        invTaxable += lineGross;
        computedTaxSum += lineTax;

        if (!slabMap.has(rate)) {
          slabMap.set(rate, { rate, taxableValue: 0, cgst: 0, sgst: 0, totalTax: 0, invoiceCount: 0, itemCount: 0 });
        }
        const entry = slabMap.get(rate);
        entry.taxableValue += lineGross;
        entry.cgst += lineTax / 2;
        entry.sgst += lineTax / 2;
        entry.totalTax += lineTax;
        entry.itemCount += 1;
        invSlabs.add(rate);
      }
      if (!inv.taxAmount && computedTaxSum > 0) invTax = computedTaxSum;
    } else {
      invTaxable = Math.max(0, (Number(inv.subtotal) || 0) - (Number(inv.discount) || 0));
      const entry = slabMap.get(0);
      entry.taxableValue += invTaxable;
      invSlabs.add(0);
    }

    for (const r of invSlabs) {
      const entry = slabMap.get(r);
      if (entry) entry.invoiceCount += 1;
    }

    totalTaxableOutward += invTaxable;
    totalOutputTax += invTax;
    totalDiscountOutward += Number(inv.discount) || 0;
    totalGrossSales += Number(inv.total) || invTaxable + invTax;

    return {
      id: inv.id,
      number: inv.number || inv.id,
      date: inv.date,
      patientName: inv.patientName || "Walk-in Customer",
      taxableValue: round2(invTaxable),
      cgst: round2(invTax / 2),
      sgst: round2(invTax / 2),
      taxAmount: round2(invTax),
      total: round2(Number(inv.total) || invTaxable + invTax),
      paymentMethod: inv.paymentMethod || "cash",
    };
  });

  let totalInwardTaxable = 0;
  let totalInputItc = 0;
  const purchaseItcRegister = filteredApprovedGrns.map((g) => {
    const taxable = Math.max(0, (Number(g.subtotal) || 0) - (Number(g.agencyDiscountAmt) || 0) - (Number(g.specialDiscount) || 0));
    const tax = Number(g.taxAmount) || 0;
    totalInwardTaxable += taxable;
    totalInputItc += tax;
    return {
      id: g.id,
      grnNumber: g.number || g.grnNumber || g.id,
      invoiceNumber: g.invoiceNumber || "—",
      supplierName: g.supplierName || "Supplier",
      date: g.date,
      taxableValue: round2(taxable),
      cgst: round2(tax / 2),
      sgst: round2(tax / 2),
      itcAmount: round2(tax),
      total: round2(Number(g.total) || taxable + tax),
    };
  });

  const slabs = Array.from(slabMap.values())
    .sort((a, b) => a.rate - b.rate)
    .map((s) => ({
      rate: s.rate,
      taxableValue: round2(s.taxableValue),
      cgst: round2(s.cgst),
      sgst: round2(s.sgst),
      totalTax: round2(s.totalTax),
      invoiceCount: s.invoiceCount,
      itemCount: s.itemCount,
    }));

  const netPayable = round2(Math.max(0, totalOutputTax - totalInputItc));
  const itcCarryForward = round2(Math.max(0, totalInputItc - totalOutputTax));

  return {
    period: { from: from || null, to: to || null, branchId: branchId || "all" },
    gstr3b: {
      outwardTaxableSupplies: round2(totalTaxableOutward),
      outputCgst: round2(totalOutputTax / 2),
      outputSgst: round2(totalOutputTax / 2),
      totalOutputGst: round2(totalOutputTax),
      totalDiscount: round2(totalDiscountOutward),
      totalGrossSales: round2(totalGrossSales),
      inwardTaxablePurchases: round2(totalInwardTaxable),
      eligibleInputItc: round2(totalInputItc),
      inputCgst: round2(totalInputItc / 2),
      inputSgst: round2(totalInputItc / 2),
      netGstPayable: netPayable,
      itcCarryForward,
      invoiceCount: filteredInvoices.length,
      approvedGrnCount: filteredApprovedGrns.length,
    },
    slabs,
    outwardInvoices,
    purchaseItcRegister,
  };
}
