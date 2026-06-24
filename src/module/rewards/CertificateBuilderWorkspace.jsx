import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Download,
  Eye,
  ImagePlus,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import Button from "../../components/UI/button";
import InputField from "../../components/UI/InputField";
import Modal from "../../components/UI/modal";

const CANVAS_WIDTH = 1120;
const CANVAS_HEIGHT = 792;
const STORAGE_KEY = "hris-certificate-builder-templates";
export const CERTIFICATE_BUILDER_PREFILL_KEY = "hris-certificate-builder-prefill";
export const CERTIFICATE_SAMPLE_EMPLOYEE_NAME = "Example Name";

const PLACEHOLDERS = [
  "Employee Name",
  "Award Name",
  "Department",
  "Date Issued",
  "Certificate Number",
];

const FONT_OPTIONS = [
  "Georgia",
  "Times New Roman",
  "Garamond",
  "Arial",
  "Inter",
  "Montserrat",
  "Playfair Display",
];

function createId(prefix = "item") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function renderPlaceholders(value, replacements) {
  return String(value || "").replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, token) => {
    const key = String(token || "").trim();
    return replacements[key] || `{{${key}}}`;
  });
}

function formatCertificateIssuedDate(value) {
  const date = value ? new Date(String(value).replace(" ", "T")) : new Date();

  if (Number.isNaN(date.getTime())) {
    return String(value || "");
  }

  return date.toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" });
}

function certificatePlaceholderValues(certificate = null, fallbackEmployee = {}) {
  const source = certificate || {};
  const fallbackName = CERTIFICATE_SAMPLE_EMPLOYEE_NAME;

  return {
    "Employee Name": source.employeeName || source.fullName || fallbackName,
    "Award Name": source.awardName || source.awardLevel || "Outstanding Service Award",
    Department: source.department || source.division || fallbackEmployee.department || fallbackEmployee.division || "Administrative Division",
    "Date Issued": formatCertificateIssuedDate(source.dateIssued || source.awardedAt),
    "Certificate Number": source.certificateNumber || `CERT-${new Date().getFullYear()}-001`,
  };
}

function isLoyaltyCertificate(certificate = null) {
  const layoutKey = String(certificate?.layoutId || certificate?.template || certificate?.type || "").toLowerCase();
  const awardName = String(certificate?.awardName || certificate?.awardLevel || "").toLowerCase();

  return layoutKey === "loyalty-award" || awardName.includes("loyalty");
}

function baseTextElement(overrides = {}) {
  return {
    id: createId("text"),
    type: "text",
    text: "New Text",
    x: 420,
    y: 330,
    width: 280,
    height: 54,
    fontFamily: "Georgia",
    fontSize: 34,
    color: "#111827",
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 1.2,
    opacity: 1,
    ...overrides,
  };
}

function baseImageElement(src, overrides = {}) {
  return {
    id: createId("image"),
    type: "image",
    src,
    x: 92,
    y: 88,
    width: 112,
    height: 112,
    opacity: 1,
    ...overrides,
  };
}

function baseShapeElement(overrides = {}) {
  return {
    id: createId("shape"),
    type: "shape",
    x: 150,
    y: 672,
    width: 280,
    height: 2,
    backgroundColor: "#334155",
    borderRadius: 0,
    border: "none",
    rotation: 0,
    opacity: 1,
    ...overrides,
  };
}

function createTemplateFromLayout(layout) {
  return {
    id: createId("template"),
    name: layout.name,
    layoutId: layout.id,
    background: layout.background,
    border: layout.border,
    accentColor: layout.accentColor,
    elements: layout.elements.map((element) => ({ ...element, id: createId(element.type) })),
    updatedAt: new Date().toISOString(),
  };
}

const LAYOUTS = [
  {
    id: "classic",
    name: "Classic Service Award",
    description: "Formal border, centered title, and signature lines.",
    accentColor: "#990000",
    background: "#ffffff",
    border: "14px solid #990000",
    elements: [
      baseTextElement({
        text: "Certificate of Recognition",
        x: 210,
        y: 105,
        width: 700,
        height: 72,
        fontSize: 48,
        color: "#990000",
        fontWeight: "700",
      }),
      baseTextElement({
        text: "This certificate is proudly presented to",
        x: 320,
        y: 220,
        width: 480,
        height: 34,
        fontFamily: "Arial",
        fontSize: 20,
        color: "#475569",
        fontWeight: "500",
      }),
      baseTextElement({
        text: "{{Employee Name}}",
        x: 210,
        y: 282,
        width: 700,
        height: 70,
        fontSize: 46,
        color: "#111827",
        fontWeight: "700",
      }),
      baseTextElement({
        text: "For outstanding dedication and service in recognition of {{Award Name}}.",
        x: 235,
        y: 384,
        width: 650,
        height: 78,
        fontFamily: "Arial",
        fontSize: 23,
        color: "#334155",
        fontWeight: "400",
      }),
      baseTextElement({
        text: "{{Department}}",
        x: 380,
        y: 478,
        width: 360,
        height: 32,
        fontFamily: "Arial",
        fontSize: 18,
        color: "#64748b",
        fontWeight: "600",
      }),
      baseShapeElement({ x: 180, y: 624, width: 260 }),
      baseTextElement({
        text: "Authorized Signatory",
        x: 180,
        y: 636,
        width: 260,
        height: 26,
        fontFamily: "Arial",
        fontSize: 14,
        color: "#475569",
        fontWeight: "700",
      }),
      baseShapeElement({ x: 680, y: 624, width: 260 }),
      baseTextElement({
        text: "{{Date Issued}}",
        x: 680,
        y: 636,
        width: 260,
        height: 26,
        fontFamily: "Arial",
        fontSize: 14,
        color: "#475569",
        fontWeight: "700",
      }),
      baseTextElement({
        text: "Certificate No. {{Certificate Number}}",
        x: 400,
        y: 700,
        width: 320,
        height: 24,
        fontFamily: "Arial",
        fontSize: 13,
        color: "#64748b",
        fontWeight: "600",
      }),
    ],
  },
  {
    id: "loyalty-award",
    name: "Loyalty Award Template",
    description: "Curved teal-and-gold design with seal, ribbons, and loyalty award copy.",
    accentColor: "#d6ad28",
    background: "#ffffff",
    border: "10px solid #07313a",
    elements: [
      baseShapeElement({
        x: 36,
        y: 36,
        width: 1038,
        height: 716,
        backgroundColor: "transparent",
        border: "7px solid #d6ad28",
        borderRadius: 2,
      }),
      baseShapeElement({ x: 50, y: 50, width: 1008, height: 688, backgroundColor: "transparent", border: "2px solid #fde68a", borderRadius: 2 }),
      baseShapeElement({ x: 810, y: -280, width: 585, height: 1130, backgroundColor: "#07313a", borderRadius: 999 }),
      baseShapeElement({ x: 747, y: -240, width: 92, height: 1090, backgroundColor: "#d6ad28", borderRadius: 999 }),
      baseShapeElement({ x: 786, y: -220, width: 44, height: 1050, backgroundColor: "#f6df76", borderRadius: 999, opacity: 0.95 }),
      baseShapeElement({
        x: 900,
        y: 188,
        width: 54,
        height: 118,
        backgroundColor: "#dc2626",
        borderRadius: 0,
        rotation: 16,
        clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)",
      }),
      baseShapeElement({
        x: 970,
        y: 188,
        width: 54,
        height: 118,
        backgroundColor: "#dc2626",
        borderRadius: 0,
        rotation: -16,
        clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)",
      }),
      baseShapeElement({ x: 866, y: 58, width: 178, height: 178, backgroundColor: "#78a6d7", borderRadius: 999 }),
      baseTextElement({
        text: "CERTIFICATE",
        x: 122,
        y: 112,
        width: 420,
        height: 72,
        fontFamily: "Georgia",
        fontSize: 52,
        color: "#14343a",
        fontWeight: "500",
        textAlign: "left",
      }),
      baseTextElement({
        text: "OF",
        x: 130,
        y: 182,
        width: 70,
        height: 38,
        fontFamily: "Georgia",
        fontSize: 25,
        color: "#111827",
        fontWeight: "700",
        textAlign: "left",
      }),
      baseTextElement({
        text: "LOYALTY",
        x: 190,
        y: 164,
        width: 380,
        height: 76,
        fontFamily: "Times New Roman",
        fontSize: 58,
        color: "#ef1f25",
        fontWeight: "700",
        textAlign: "left",
      }),
      baseTextElement({
        text: "Is awarded to",
        x: 292,
        y: 284,
        width: 210,
        height: 30,
        fontFamily: "Arial",
        fontSize: 16,
        color: "#4f6f3d",
        fontWeight: "600",
      }),
      baseTextElement({
        text: "{{Employee Name}}",
        x: 56,
        y: 328,
        width: 700,
        height: 82,
        fontFamily: "Times New Roman",
        fontSize: 54,
        color: "#17306f",
        fontWeight: "800",
      }),
      baseShapeElement({ x: 58, y: 404, width: 700, height: 4, backgroundColor: "#17306f" }),
      baseTextElement({
        text: "In grateful appreciation for your loyal and distinguished service for {{Award Name}}. Your contribution and commitment to {{Department}} and public service excellence is noteworthy.",
        x: 84,
        y: 458,
        width: 640,
        height: 98,
        fontFamily: "Arial",
        fontSize: 18,
        color: "#3f5f32",
        fontWeight: "600",
        lineHeight: 1.18,
      }),
      baseTextElement({
        text: "Given this {{Date Issued}} at DENR Region X, Macabalan, Cagayan de Oro City.",
        x: 118,
        y: 560,
        width: 580,
        height: 44,
        fontFamily: "Arial",
        fontSize: 16,
        color: "#3f5f32",
        fontWeight: "500",
      }),
      baseShapeElement({ x: 392, y: 662, width: 310, height: 3, backgroundColor: "#111827" }),
      baseTextElement({
        text: "AUTHORIZED SIGNATORY",
        x: 392,
        y: 628,
        width: 310,
        height: 40,
        fontFamily: "Arial",
        fontSize: 22,
        color: "#111827",
        fontWeight: "800",
      }),
      baseTextElement({
        text: "Approving Official",
        x: 392,
        y: 668,
        width: 310,
        height: 28,
        fontFamily: "Arial",
        fontSize: 15,
        color: "#111827",
        fontWeight: "500",
      }),
      baseTextElement({
        text: "Certificate No. {{Certificate Number}}",
        x: 700,
        y: 704,
        width: 300,
        height: 26,
        fontFamily: "Arial",
        fontSize: 13,
        color: "#475569",
        fontWeight: "700",
      }),
    ],
  },
  {
    id: "modern",
    name: "Modern Recognition",
    description: "Clean left accent panel with bold award copy.",
    accentColor: "#0f766e",
    background: "#f8fafc",
    border: "1px solid #cbd5e1",
    elements: [
      baseShapeElement({ x: 0, y: 0, width: 120, height: CANVAS_HEIGHT, backgroundColor: "#0f766e" }),
      baseShapeElement({ x: 120, y: 0, width: 12, height: CANVAS_HEIGHT, backgroundColor: "#d4af37" }),
      baseTextElement({
        text: "CERTIFICATE",
        x: 190,
        y: 120,
        width: 600,
        height: 58,
        fontFamily: "Arial",
        fontSize: 46,
        color: "#0f172a",
        fontWeight: "800",
        textAlign: "left",
      }),
      baseTextElement({
        text: "OF ACHIEVEMENT",
        x: 194,
        y: 178,
        width: 440,
        height: 34,
        fontFamily: "Arial",
        fontSize: 22,
        color: "#0f766e",
        fontWeight: "800",
        textAlign: "left",
      }),
      baseTextElement({
        text: "{{Employee Name}}",
        x: 190,
        y: 292,
        width: 700,
        height: 66,
        fontSize: 44,
        color: "#111827",
        fontWeight: "700",
        textAlign: "left",
      }),
      baseTextElement({
        text: "is recognized for {{Award Name}} and meaningful contributions to {{Department}}.",
        x: 194,
        y: 384,
        width: 650,
        height: 88,
        fontFamily: "Arial",
        fontSize: 24,
        color: "#334155",
        fontWeight: "400",
        textAlign: "left",
      }),
      baseTextElement({
        text: "{{Date Issued}}",
        x: 194,
        y: 612,
        width: 220,
        height: 28,
        fontFamily: "Arial",
        fontSize: 16,
        color: "#475569",
        fontWeight: "700",
        textAlign: "left",
      }),
      baseShapeElement({ x: 660, y: 606, width: 260 }),
      baseTextElement({
        text: "Approving Official",
        x: 660,
        y: 620,
        width: 260,
        height: 26,
        fontFamily: "Arial",
        fontSize: 14,
        color: "#475569",
        fontWeight: "700",
      }),
      baseTextElement({
        text: "No. {{Certificate Number}}",
        x: 760,
        y: 706,
        width: 220,
        height: 22,
        fontFamily: "Arial",
        fontSize: 13,
        color: "#64748b",
      }),
    ],
  },
  {
    id: "seal",
    name: "Seal and Honors",
    description: "Ceremonial seal space with gold accent framing.",
    accentColor: "#b45309",
    background: "#fffdf7",
    border: "10px double #b45309",
    elements: [
      baseShapeElement({ x: 470, y: 72, width: 180, height: 180, backgroundColor: "#fef3c7", borderRadius: 999 }),
      baseTextElement({
        text: "SEAL",
        x: 505,
        y: 142,
        width: 110,
        height: 40,
        fontFamily: "Arial",
        fontSize: 22,
        color: "#92400e",
        fontWeight: "800",
      }),
      baseTextElement({
        text: "Certificate of Appreciation",
        x: 220,
        y: 274,
        width: 680,
        height: 62,
        fontSize: 44,
        color: "#92400e",
        fontWeight: "700",
      }),
      baseTextElement({
        text: "Presented to",
        x: 445,
        y: 356,
        width: 230,
        height: 30,
        fontFamily: "Arial",
        fontSize: 18,
        color: "#78716c",
        fontWeight: "600",
      }),
      baseTextElement({
        text: "{{Employee Name}}",
        x: 205,
        y: 402,
        width: 710,
        height: 68,
        fontSize: 46,
        color: "#1f2937",
        fontWeight: "700",
      }),
      baseTextElement({
        text: "For exemplary service and achievement in {{Award Name}}.",
        x: 270,
        y: 504,
        width: 580,
        height: 72,
        fontFamily: "Arial",
        fontSize: 22,
        color: "#44403c",
      }),
      baseShapeElement({ x: 420, y: 650, width: 280, backgroundColor: "#92400e" }),
      baseTextElement({
        text: "{{Date Issued}}",
        x: 420,
        y: 664,
        width: 280,
        height: 26,
        fontFamily: "Arial",
        fontSize: 15,
        color: "#57534e",
        fontWeight: "700",
      }),
    ],
  },
];

function loadTemplates() {
  if (typeof window === "undefined") {
    return [createTemplateFromLayout(LAYOUTS[0])];
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Ignore corrupt local data and seed a fresh certificate template.
  }

  return [createTemplateFromLayout(LAYOUTS[0])];
}

function saveTemplates(templates) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

function CertificateCanvas({
  template,
  selectedId,
  placeholderValues,
  canvasRef,
  preview = false,
  onSelect,
  onPointerStart,
}) {
  return (
    <div className="certificate-builder-canvas-shell overflow-auto rounded-lg border border-slate-200 bg-slate-100 p-4">
      <div
        ref={canvasRef}
        className="certificate-page certificate-builder-canvas-page relative mx-auto overflow-hidden shadow-sm"
        style={{
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          background: template.background,
          border: template.border,
          boxSizing: "border-box",
        }}
      >
        {template.elements.map((element) => {
          const selected = selectedId === element.id && !preview;
          const commonStyle = {
            left: element.x,
            top: element.y,
            width: element.width,
            height: element.height,
            opacity: element.opacity ?? 1,
            transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
            transformOrigin: "center",
          };

          return (
            <div
              key={element.id}
              className={`group absolute select-none ${selected ? "ring-2 ring-sky-500" : preview ? "" : "ring-1 ring-transparent hover:ring-sky-200"}`}
              style={commonStyle}
              onPointerDown={(event) => {
                if (preview) {
                  return;
                }
                onSelect(element.id);
                onPointerStart(event, element, "move");
              }}
            >
              {element.type === "text" ? (
                <div
                  className="h-full w-full whitespace-pre-wrap"
                  style={{
                    width: "100%",
                    height: "100%",
                    fontFamily: element.fontFamily,
                    fontSize: element.fontSize,
                    color: element.color,
                    fontWeight: element.fontWeight,
                    textAlign: element.textAlign,
                    lineHeight: element.lineHeight,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: element.textAlign === "left" ? "flex-start" : element.textAlign === "right" ? "flex-end" : "center",
                    padding: 4,
                    boxSizing: "border-box",
                  }}
                >
                  {renderPlaceholders(element.text, placeholderValues)}
                </div>
              ) : null}

              {element.type === "image" ? (
                <img
                  src={element.src}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-contain"
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              ) : null}

              {element.type === "shape" ? (
                <div
                  className="h-full w-full"
                  style={{
                    width: "100%",
                    height: "100%",
                    backgroundColor: element.backgroundColor,
                    borderRadius: element.borderRadius,
                    border: element.border,
                    boxSizing: "border-box",
                    clipPath: element.clipPath,
                  }}
                />
              ) : null}

              {!preview && selected ? (
                <button
                  type="button"
                  aria-label="Resize selected element"
                  title="Resize"
                  className="absolute -bottom-2 -right-2 h-4 w-4 rounded-sm border border-white bg-sky-600 shadow"
                  onPointerDown={(event) => onPointerStart(event, element, "resize")}
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CertificateBuilderWorkspace({ employees = [], initialCertificate = null }) {
  const [templates, setTemplates] = useState(() => loadTemplates());
  const [activeTemplateId, setActiveTemplateId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [dragState, setDragState] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const canvasRef = useRef(null);
  const previewRef = useRef(null);
  const exportRef = useRef(null);
  const uploadInputRef = useRef(null);

  const firstEmployee = useMemo(() => employees[0] || {}, [employees]);
  const [placeholderValues, setPlaceholderValues] = useState(() =>
    certificatePlaceholderValues(initialCertificate, firstEmployee)
  );

  const activeTemplate = useMemo(
    () => templates.find((template) => template.id === activeTemplateId) || templates[0],
    [activeTemplateId, templates]
  );
  const selectedElement = activeTemplate?.elements.find((element) => element.id === selectedId) || null;

  useEffect(() => {
    if (!templates.some((template) => template.id === activeTemplateId)) {
      setActiveTemplateId(templates[0]?.id || "");
    }
  }, [activeTemplateId, templates]);

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  const applyCertificatePrefill = useCallback((certificate) => {
    if (!certificate) {
      return;
    }

    setPlaceholderValues((current) => ({
      ...current,
      ...certificatePlaceholderValues(certificate, firstEmployee),
    }));

    if (!isLoyaltyCertificate(certificate)) {
      return;
    }

    const existingTemplate = templates.find((template) => template.layoutId === "loyalty-award");
    if (existingTemplate) {
      setActiveTemplateId(existingTemplate.id);
      setSelectedId("");
      return;
    }

    const loyaltyLayout = LAYOUTS.find((layout) => layout.id === "loyalty-award");
    if (!loyaltyLayout) {
      return;
    }

    const template = createTemplateFromLayout(loyaltyLayout);
    setTemplates((current) => [template, ...current]);
    setActiveTemplateId(template.id);
    setSelectedId("");
  }, [firstEmployee, templates]);

  useEffect(() => {
    applyCertificatePrefill(initialCertificate);
  }, [applyCertificatePrefill, initialCertificate]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const storedPrefill = window.localStorage.getItem(CERTIFICATE_BUILDER_PREFILL_KEY);
    if (!storedPrefill) {
      return;
    }

    window.localStorage.removeItem(CERTIFICATE_BUILDER_PREFILL_KEY);

    try {
      applyCertificatePrefill(JSON.parse(storedPrefill));
    } catch {
      // Ignore invalid handoff data and leave the builder usable.
    }
  }, [applyCertificatePrefill]);

  const updateActiveTemplate = useCallback((updater) => {
    const targetTemplateId = activeTemplate?.id;
    if (!targetTemplateId) {
      return;
    }

    setTemplates((current) =>
      current.map((template) => {
        if (template.id !== targetTemplateId) {
          return template;
        }

        const nextTemplate = typeof updater === "function" ? updater(template) : { ...template, ...updater };
        return {
          ...nextTemplate,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  }, [activeTemplate?.id]);

  const updateElement = useCallback((elementId, updates) => {
    updateActiveTemplate((template) => ({
      ...template,
      elements: template.elements.map((element) => (
        element.id === elementId ? { ...element, ...updates } : element
      )),
    }));
  }, [updateActiveTemplate]);

  useEffect(() => {
    if (!dragState) {
      return undefined;
    }

    const handlePointerMove = (event) => {
      const deltaX = event.clientX - dragState.startClientX;
      const deltaY = event.clientY - dragState.startClientY;

      if (dragState.mode === "resize") {
        updateElement(dragState.id, {
          width: Math.max(28, Math.min(CANVAS_WIDTH - dragState.startX, dragState.startWidth + deltaX)),
          height: Math.max(18, Math.min(CANVAS_HEIGHT - dragState.startY, dragState.startHeight + deltaY)),
        });
        return;
      }

      updateElement(dragState.id, {
        x: Math.max(0, Math.min(CANVAS_WIDTH - dragState.startWidth, dragState.startX + deltaX)),
        y: Math.max(0, Math.min(CANVAS_HEIGHT - dragState.startHeight, dragState.startY + deltaY)),
      });
    };

    const handlePointerUp = () => setDragState(null);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dragState, updateElement]);

  const handlePointerStart = (event, element, mode) => {
    event.preventDefault();
    event.stopPropagation();
    setDragState({
      id: element.id,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: element.x,
      startY: element.y,
      startWidth: element.width,
      startHeight: element.height,
    });
  };

  const createFromLayout = (layout) => {
    const template = createTemplateFromLayout(layout);
    setTemplates((current) => [template, ...current]);
    setActiveTemplateId(template.id);
    setSelectedId("");

    if (layout.id === "loyalty-award") {
      setPlaceholderValues((current) => ({
        ...current,
        "Award Name": current["Award Name"] === "Outstanding Service Award"
          ? "11-Year Loyalty Award"
          : current["Award Name"] || "11-Year Loyalty Award",
      }));
    }
  };

  const duplicateTemplate = () => {
    if (!activeTemplate) {
      return;
    }

    const copyTemplate = {
      ...activeTemplate,
      id: createId("template"),
      name: `${activeTemplate.name} Copy`,
      elements: activeTemplate.elements.map((element) => ({ ...element, id: createId(element.type) })),
      updatedAt: new Date().toISOString(),
    };
    setTemplates((current) => [copyTemplate, ...current]);
    setActiveTemplateId(copyTemplate.id);
    setSelectedId("");
  };

  const deleteTemplate = () => {
    if (!activeTemplate || templates.length <= 1) {
      return;
    }

    const nextTemplates = templates.filter((template) => template.id !== activeTemplate.id);
    setTemplates(nextTemplates);
    setActiveTemplateId(nextTemplates[0]?.id || "");
    setSelectedId("");
  };

  const addText = (text = "New Text") => {
    const element = baseTextElement({ text });
    updateActiveTemplate((template) => ({
      ...template,
      elements: [...template.elements, element],
    }));
    setSelectedId(element.id);
  };

  const addShape = () => {
    const element = baseShapeElement();
    updateActiveTemplate((template) => ({
      ...template,
      elements: [...template.elements, element],
    }));
    setSelectedId(element.id);
  };

  const handleUploadImage = (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = "";

    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const element = baseImageElement(reader.result);
      updateActiveTemplate((template) => ({
        ...template,
        elements: [...template.elements, element],
      }));
      setSelectedId(element.id);
    };
    reader.readAsDataURL(file);
  };

  const deleteSelected = () => {
    if (!selectedId) {
      return;
    }

    updateActiveTemplate((template) => ({
      ...template,
      elements: template.elements.filter((element) => element.id !== selectedId),
    }));
    setSelectedId("");
  };

  const insertPlaceholder = (placeholder) => {
    if (!selectedElement || selectedElement.type !== "text") {
      addText(`{{${placeholder}}}`);
      return;
    }

    updateElement(selectedElement.id, {
      text: `${selectedElement.text || ""} {{${placeholder}}}`.trim(),
    });
  };

  const saveCurrentTemplate = () => {
    saveTemplates(templates);
  };

  const renderCanvasToPdf = async () => {
    const target = previewOpen ? previewRef.current : exportRef.current;
    if (!target) {
      return;
    }

    setExportingPdf(true);
    try {
      const canvas = await html2canvas(target, {
        scale: 2,
        backgroundColor: activeTemplate.background || "#ffffff",
        useCORS: true,
      });
      const imageData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [CANVAS_WIDTH, CANVAS_HEIGHT],
      });
      pdf.addImage(imageData, "PNG", 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      pdf.save(`${(activeTemplate.name || "certificate").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  const printCertificate = () => {
    const target = previewOpen ? previewRef.current : exportRef.current;
    if (!target) {
      return;
    }

    const printWindow = window.open("", "_blank", "noopener,noreferrer,width=1200,height=860");
    if (!printWindow) {
      return;
    }

    printWindow.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${activeTemplate.name || "Certificate"}</title>
  <style>
    @page { size: landscape; margin: 0; }
    body { margin: 0; display: grid; min-height: 100vh; place-items: center; background: #f8fafc; }
    button { display: none; }
    .certificate-page { position: relative; overflow: hidden; box-shadow: none !important; }
    .absolute { position: absolute; }
  </style>
</head>
<body>${target.outerHTML}</body>
</html>`);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 300);
  };

  if (!activeTemplate) {
    return null;
  }

  return (
    <div className="certificate-builder-workspace space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h2 className="m-0 text-xl font-semibold text-slate-950">Certificate Builder</h2>
          <p className="m-0 mt-1 text-sm text-slate-500">
            Create reusable certificate templates, place elements freely, and export printable certificates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={Eye} onClick={() => setPreviewOpen(true)}>
            Preview
          </Button>
          <Button variant="secondary" icon={Printer} onClick={printCertificate}>
            Print
          </Button>
          <Button icon={Download} loading={exportingPdf} onClick={renderCanvasToPdf}>
            PDF
          </Button>
          <Button variant="secondary" icon={Save} onClick={saveCurrentTemplate}>
            Save
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_300px]">
        <aside className="space-y-4 rounded-lg border border-slate-200 bg-white p-3">
          <div>
            <p className="m-0 text-sm font-semibold text-slate-900">Create Template</p>
            <div className="mt-3 space-y-2">
              {LAYOUTS.map((layout) => (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => createFromLayout(layout)}
                  className="w-full rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <span className="block text-sm font-semibold text-slate-900">{layout.name}</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">{layout.description}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="m-0 text-sm font-semibold text-slate-900">Saved Templates</p>
              <Button variant="icon" size="sm" icon={Copy} onClick={duplicateTemplate} aria-label="Duplicate template" title="Duplicate template" />
            </div>
            <div className="mt-3 max-h-[240px] space-y-2 overflow-auto pr-1">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => {
                    setActiveTemplateId(template.id);
                    setSelectedId("");
                  }}
                  className={`w-full rounded-lg border p-2 text-left text-sm transition ${
                    activeTemplate.id === template.id
                      ? "border-[#990000] bg-red-50 text-[#990000]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="block truncate font-semibold">{template.name}</span>
                  <span className="block text-xs text-slate-500">{new Date(template.updatedAt).toLocaleString()}</span>
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              fullWidth
              className="mt-2 text-rose-700 hover:bg-rose-50"
              disabled={templates.length <= 1}
              onClick={deleteTemplate}
            >
              Delete Template
            </Button>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <p className="m-0 text-sm font-semibold text-slate-900">Add Elements</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" icon={Type} onClick={() => addText("New Text")}>Text</Button>
              <Button variant="secondary" size="sm" icon={Sparkles} onClick={addShape}>Line</Button>
              <Button variant="secondary" size="sm" icon={ImagePlus} onClick={() => uploadInputRef.current?.click()}>
                Image
              </Button>
              <Button variant="secondary" size="sm" icon={Plus} onClick={() => addText("{{Employee Name}}")}>
                Name
              </Button>
            </div>
            <input ref={uploadInputRef} type="file" accept="image/*" className="hidden" onChange={handleUploadImage} />
          </div>
        </aside>

        <main className="min-w-0">
          <CertificateCanvas
            template={activeTemplate}
            selectedId={selectedId}
            placeholderValues={placeholderValues}
            canvasRef={canvasRef}
            onSelect={setSelectedId}
            onPointerStart={handlePointerStart}
          />
        </main>

        <aside className="space-y-4 rounded-lg border border-slate-200 bg-white p-3">
          <div>
            <label htmlFor="certificateTemplateName" className="mb-2 block text-sm font-semibold text-slate-700">
              Template Name
            </label>
            <input
              id="certificateTemplateName"
              value={activeTemplate.name}
              onChange={(event) => updateActiveTemplate({ ...activeTemplate, name: event.target.value })}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold text-slate-700">
              Background
              <input
                type="color"
                value={activeTemplate.background}
                onChange={(event) => updateActiveTemplate({ ...activeTemplate, background: event.target.value })}
                className="mt-2 h-10 w-full rounded border border-slate-200"
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Accent
              <input
                type="color"
                value={activeTemplate.accentColor}
                onChange={(event) => updateActiveTemplate({ ...activeTemplate, accentColor: event.target.value })}
                className="mt-2 h-10 w-full rounded border border-slate-200"
              />
            </label>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <p className="m-0 text-sm font-semibold text-slate-900">Dynamic Placeholders</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {PLACEHOLDERS.map((placeholder) => (
                <button
                  key={placeholder}
                  type="button"
                  onClick={() => insertPlaceholder(placeholder)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  {placeholder}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <p className="m-0 text-sm font-semibold text-slate-900">Preview Data</p>
            <div className="mt-3 space-y-3">
              {PLACEHOLDERS.map((placeholder) => (
                <InputField
                  key={placeholder}
                  label={placeholder}
                  name={`placeholder-${placeholder}`}
                  value={placeholderValues[placeholder] || ""}
                  onChange={(event) => setPlaceholderValues((current) => ({ ...current, [placeholder]: event.target.value }))}
                />
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="m-0 text-sm font-semibold text-slate-900">Element Settings</p>
              <Button variant="icon" size="sm" icon={Trash2} disabled={!selectedElement} onClick={deleteSelected} aria-label="Delete selected element" title="Delete selected element" />
            </div>

            {selectedElement ? (
              <div className="mt-3 space-y-3">
                {selectedElement.type === "text" ? (
                  <>
                    <label className="block text-sm font-semibold text-slate-700">
                      Text
                      <textarea
                        value={selectedElement.text}
                        onChange={(event) => updateElement(selectedElement.id, { text: event.target.value })}
                        rows={4}
                        className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">
                      Font
                      <select
                        value={selectedElement.fontFamily}
                        onChange={(event) => updateElement(selectedElement.id, { fontFamily: event.target.value })}
                        className="mt-2 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm outline-none"
                      >
                        {FONT_OPTIONS.map((font) => <option key={font} value={font}>{font}</option>)}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <InputField
                        label="Size"
                        name="fontSize"
                        type="number"
                        value={selectedElement.fontSize}
                        onChange={(event) => updateElement(selectedElement.id, { fontSize: Number(event.target.value) || 12 })}
                      />
                      <label className="text-sm font-semibold text-slate-700">
                        Color
                        <input
                          type="color"
                          value={selectedElement.color}
                          onChange={(event) => updateElement(selectedElement.id, { color: event.target.value })}
                          className="mt-2 h-10 w-full rounded border border-slate-200"
                        />
                      </label>
                    </div>
                    <div className="flex gap-2">
                      {[
                        ["left", AlignLeft],
                        ["center", AlignCenter],
                        ["right", AlignRight],
                      ].map(([align, Icon]) => (
                        <Button
                          key={align}
                          variant={selectedElement.textAlign === align ? "primary" : "secondary"}
                          size="sm"
                          icon={Icon}
                          onClick={() => updateElement(selectedElement.id, { textAlign: align })}
                          aria-label={`Align ${align}`}
                          title={`Align ${align}`}
                        />
                      ))}
                      <Button
                        variant={selectedElement.fontWeight === "700" ? "primary" : "secondary"}
                        size="sm"
                        onClick={() => updateElement(selectedElement.id, { fontWeight: selectedElement.fontWeight === "700" ? "400" : "700" })}
                      >
                        B
                      </Button>
                    </div>
                  </>
                ) : null}

                {selectedElement.type === "shape" ? (
                  <>
                    <label className="text-sm font-semibold text-slate-700">
                      Color
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(selectedElement.backgroundColor || "") ? selectedElement.backgroundColor : "#ffffff"}
                        onChange={(event) => updateElement(selectedElement.id, { backgroundColor: event.target.value })}
                        className="mt-2 h-10 w-full rounded border border-slate-200"
                      />
                    </label>
                    <InputField
                      label="Roundness"
                      name="borderRadius"
                      type="number"
                      value={selectedElement.borderRadius || 0}
                      onChange={(event) => updateElement(selectedElement.id, { borderRadius: Number(event.target.value) || 0 })}
                    />
                  </>
                ) : null}

                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["X", "x"],
                    ["Y", "y"],
                    ["Width", "width"],
                    ["Height", "height"],
                  ].map(([label, key]) => (
                    <InputField
                      key={key}
                      label={label}
                      name={key}
                      type="number"
                      value={Math.round(selectedElement[key])}
                      onChange={(event) => updateElement(selectedElement.id, { [key]: Number(event.target.value) || 0 })}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <p className="m-0 mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-sm text-slate-500">
                Select an element on the canvas to edit its text, size, color, and placement.
              </p>
            )}
          </div>
        </aside>
      </div>

      <Modal
        open={previewOpen}
        title="Certificate Preview"
        maxWidth="max-w-[1220px]"
        onClose={() => setPreviewOpen(false)}
        footer={(
          <>
            <Button variant="secondary" icon={Printer} onClick={printCertificate}>Print</Button>
            <Button icon={Download} loading={exportingPdf} onClick={renderCanvasToPdf}>Download PDF</Button>
          </>
        )}
      >
        <CertificateCanvas
          template={activeTemplate}
          selectedId=""
          placeholderValues={placeholderValues}
          canvasRef={previewRef}
          preview
          onSelect={() => {}}
          onPointerStart={() => {}}
        />
      </Modal>

      <div className="fixed left-[-2400px] top-0" aria-hidden="true">
        <CertificateCanvas
          template={activeTemplate}
          selectedId=""
          placeholderValues={placeholderValues}
          canvasRef={exportRef}
          preview
          onSelect={() => {}}
          onPointerStart={() => {}}
        />
      </div>
    </div>
  );
}
