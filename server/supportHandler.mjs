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
    title: "Contacting Urgent WhatsApp Helpdesk or Installing Desktop App",
    summary: "Escalate critical issues to +91 89407 12139 or deploy the CuraTech Desktop launcher.",
    keywords: ["whatsapp", "help", "support", "contact", "phone", "desktop", "install", "app", "download", "offline", "sync", "error", "bug"],
    steps: [
      "For urgent troubleshooting, click 'WhatsApp Helpdesk' in Settings -> Support & Operational Utilities to message +91 89407 12139 directly with your store context pre-filled.",
      "To install CuraTech as a standalone desktop window, open 'Desktop App Portal' and choose Install PWA App or download the Windows (.url) / macOS (.webloc) launcher."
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

export const DEFAULT_VERCEL_URL =
  process.env.CURATECH_APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
  "https://cura-tech-multi-branch.vercel.app";

export const GITHUB_REPO = "kumaranj2001-stack/cura-tech-multi-branch";
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const GITHUB_ACTIONS_URL = `https://github.com/${GITHUB_REPO}/actions/workflows/build-native-apps.yml`;

export async function getDesktopReleases(originUrl = DEFAULT_VERCEL_URL) {
  const cleanOrigin = String(originUrl || DEFAULT_VERCEL_URL).replace(/\/+$/, "");
  const vercelUrl = cleanOrigin.includes("vercel.app") ? cleanOrigin : DEFAULT_VERCEL_URL;

  let releaseTag = "v1.0.0";
  let releaseUrl = GITHUB_RELEASES_URL;
  let publishedAssets = [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      signal: controller.signal,
      headers: { Accept: "application/vnd.github+json", "User-Agent": "CuraTech-Pharmacy-ERP" },
    });
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      if (json?.tag_name) releaseTag = json.tag_name;
      if (json?.html_url) releaseUrl = json.html_url;
      if (Array.isArray(json?.assets)) publishedAssets = json.assets;
    }
  } catch {
    // Fallback cleanly to configured release metadata
  }

  const findAsset = (ext) =>
    publishedAssets.find((a) => typeof a?.name === "string" && a.name.toLowerCase().endsWith(ext.toLowerCase()));

  const formatSize = (bytes, fallbackLabel) =>
    bytes && bytes > 0 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : fallbackLabel;

  const winExe = findAsset(".exe");
  const winMsi = findAsset(".msi");
  const macDmg = findAsset(".dmg");
  const linuxDeb = findAsset(".deb");
  const linuxRpm = findAsset(".rpm");
  const androidApk = findAsset(".apk");

  return {
    appName: "CuraTech Pharmacy Native Suite",
    version: releaseTag.replace(/^v/i, ""),
    releaseTag,
    updatedAt: "2026-12-04",
    appUrl: vercelUrl,
    githubReleasesUrl: releaseUrl,
    githubActionsUrl: GITHUB_ACTIONS_URL,
    releases: [
      {
        id: "windows-exe",
        platform: "Windows 10 / 11 — Setup (.exe)",
        badge: "Electron · Win64",
        size: formatSize(winExe?.size, "NSIS Installer"),
        filename: winExe?.name || `CuraTech-Pharmacy-Setup-${releaseTag.replace(/^v/i, "")}.exe`,
        downloadUrl: winExe?.browser_download_url || releaseUrl,
        ready: Boolean(winExe?.browser_download_url),
        description: "Standalone Electron desktop wrapper for the Vercel web portal with window isolation, taskbar icon, and system tray.",
        actionType: "installer",
      },
      {
        id: "windows-msi",
        platform: "Windows 10 / 11 — Enterprise (.msi)",
        badge: "Electron · MSI",
        size: formatSize(winMsi?.size, "MSI Package"),
        filename: winMsi?.name || `CuraTech-Pharmacy-Setup-${releaseTag.replace(/^v/i, "")}.msi`,
        downloadUrl: winMsi?.browser_download_url || releaseUrl,
        ready: Boolean(winMsi?.browser_download_url),
        description: "Per-machine Windows Installer package for silent IT deployment across pharmacy counters.",
        actionType: "installer",
      },
      {
        id: "macos-dmg",
        platform: "macOS — Apple Silicon & Intel (.dmg)",
        badge: "Electron · macOS",
        size: formatSize(macDmg?.size, "Universal DMG"),
        filename: macDmg?.name || `CuraTech-Pharmacy-${releaseTag.replace(/^v/i, "")}.dmg`,
        downloadUrl: macDmg?.browser_download_url || releaseUrl,
        ready: Boolean(macDmg?.browser_download_url),
        description: "Native macOS Electron application bundle with Dock badge, menu tray, and auto-connect to Vercel portal.",
        actionType: "installer",
      },
      {
        id: "linux-deb",
        platform: "Linux — Ubuntu / Debian (.deb)",
        badge: "Electron · DEB",
        size: formatSize(linuxDeb?.size, "Debian Package"),
        filename: linuxDeb?.name || `CuraTech-Pharmacy-${releaseTag.replace(/^v/i, "")}-amd64.deb`,
        downloadUrl: linuxDeb?.browser_download_url || releaseUrl,
        ready: Boolean(linuxDeb?.browser_download_url),
        description: "Native Debian package with desktop entry and system tray integration for Ubuntu/Debian workstations.",
        actionType: "installer",
      },
      {
        id: "linux-rpm",
        platform: "Linux — Fedora / RHEL (.rpm)",
        badge: "Electron · RPM",
        size: formatSize(linuxRpm?.size, "RPM Package"),
        filename: linuxRpm?.name || `CuraTech-Pharmacy-${releaseTag.replace(/^v/i, "")}-x86_64.rpm`,
        downloadUrl: linuxRpm?.browser_download_url || releaseUrl,
        ready: Boolean(linuxRpm?.browser_download_url),
        description: "Native RPM package built via GitHub Actions CI for Fedora, Rocky Linux, and RHEL systems.",
        actionType: "installer",
      },
      {
        id: "android-apk",
        platform: "Android — Native App (.apk)",
        badge: "Capacitor · APK",
        size: formatSize(androidApk?.size, "Android APK"),
        filename: androidApk?.name || `CuraTech-Pharmacy-${releaseTag}.apk`,
        downloadUrl: androidApk?.browser_download_url || releaseUrl,
        ready: Boolean(androidApk?.browser_download_url),
        description: "Native Android APK compiled with Capacitor sharing the exact Firebase & Vercel backend logic.",
        actionType: "installer",
      },
      {
        id: "pwa-browser",
        platform: "Web / iOS Safari / Chrome App",
        badge: "Vercel Live",
        size: "Instant Launch",
        downloadUrl: vercelUrl,
        ready: true,
        description: "Access CuraTech directly at your Vercel link on any device, or install as an iOS Home Screen / Desktop PWA.",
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
