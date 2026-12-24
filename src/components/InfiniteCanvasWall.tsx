import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import {
  ArrowUpLeft,
  Expand,
  GripHorizontal,
  ImagePlus,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { CanvasImage, Category, StickyColor, StickyNote } from '../types';
import { fetchAuthenticatedImageUrl } from '../services/api';
import { getTodayJalaliKey, toPersianDigits } from '../utils/jalali';
import {
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  modalBackdropVariants,
  modalPanelVariants,
} from '../utils/motion';
import { JalaliDatePicker } from './JalaliDatePicker';

const WORLD_WIDTH = 3200;
const WORLD_HEIGHT = 2200;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.8;

interface InfiniteCanvasWallProps {
  notes: StickyNote[];
  images: CanvasImage[];
  categories: Category[];
  onCreateNote: (payload: {
    content: string;
    color: StickyColor;
    posX: number;
    posY: number;
  }) => Promise<void>;
  onUpdateNote: (
    id: string,
    patch: {
      content?: string;
      color?: StickyColor;
      pinned?: boolean;
      posX?: number;
      posY?: number;
    }
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onUploadImage: (
    file: File | Blob,
    meta: { posX: number; posY: number; width?: number; height?: number; caption?: string }
  ) => Promise<void>;
  onUpdateImage: (
    id: string,
    patch: {
      caption?: string;
      posX?: number;
      posY?: number;
      width?: number;
      height?: number;
      pinned?: boolean;
    }
  ) => Promise<void>;
  onDeleteImage: (id: string) => Promise<void>;
  onConvertToTask: (
    note: StickyNote,
    dueDateJ: string,
    categoryId: string | null,
    removeNote: boolean
  ) => Promise<void>;
  onNotifyToast: (msg: string) => void;
}

const NOTE_PALETTES: Record<
  StickyColor,
  { label: string; bg: string; border: string; swatch: string }
> = {
  amber: {
    label: 'کهربایی',
    bg: 'bg-amber-50 dark:bg-amber-950/65',
    border: 'border-amber-300/80 dark:border-amber-700/70',
    swatch: '#F59E0B',
  },
  sage: {
    label: 'سبز ملایم',
    bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    border: 'border-emerald-300/80 dark:border-emerald-700/70',
    swatch: '#10B981',
  },
  sky: {
    label: 'آبی روشن',
    bg: 'bg-sky-50 dark:bg-sky-950/60',
    border: 'border-sky-300/80 dark:border-sky-700/70',
    swatch: '#0EA5E9',
  },
  rose: {
    label: 'رز',
    bg: 'bg-rose-50 dark:bg-rose-950/60',
    border: 'border-rose-300/80 dark:border-rose-700/70',
    swatch: '#F43F5E',
  },
  violet: {
    label: 'بنفش ملایم',
    bg: 'bg-violet-50 dark:bg-violet-950/60',
    border: 'border-violet-300/80 dark:border-violet-700/70',
    swatch: '#8B5CF6',
  },
  slate: {
    label: 'خاکستری',
    bg: 'bg-slate-100 dark:bg-slate-800/90',
    border: 'border-slate-300 dark:border-slate-600',
    swatch: '#64748B',
  },
};

function AuthCanvasImage({
  filename,
  alt,
  className = '',
}: {
  filename: string;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    fetchAuthenticatedImageUrl(filename).then((url) => {
      if (!active) return;
      if (url) {
        setBlobUrl(url);
      } else {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [filename]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-200/60 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400 ${className}`}
      >
        تصویر در دسترس نیست
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-200/40 text-xs text-slate-400 dark:bg-slate-800/60 ${className}`}
      >
        در حال بارگذاری...
      </div>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      draggable={false}
      className={className}
    />
  );
}

export function InfiniteCanvasWall({
  notes,
  images,
  categories,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onUploadImage,
  onUpdateImage,
  onDeleteImage,
  onConvertToTask,
  onNotifyToast,
}: InfiniteCanvasWallProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Camera state (pan offset in screen px & zoom scale)
  const [zoom, setZoom] = useState(0.92);
  const [pan, setPan] = useState({ x: -40, y: -30 });
  const [viewportSize, setViewportSize] = useState({ w: 1100, h: 640 });
  const [showMinimap, setShowMinimap] = useState(true);
  const [isPanning, setIsPanning] = useState(false);
  const [isDropHover, setIsDropHover] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [newColor, setNewColor] = useState<StickyColor>('amber');

  // Interactive item transforms while dragging / resizing
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [tempPos, setTempPos] = useState<Record<string, { x: number; y: number }>>({});
  const [tempSize, setTempSize] = useState<Record<string, { w: number; h: number }>>({});
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [editingCaptions, setEditingCaptions] = useState<Record<string, string>>({});

  // Lightbox & Convert-to-task modals
  const [lightboxImage, setLightboxImage] = useState<CanvasImage | null>(null);
  const [convertingNote, setConvertingNote] = useState<StickyNote | null>(null);
  const [convertDateJ, setConvertDateJ] = useState<string>(getTodayJalaliKey());
  const [convertCatId, setConvertCatId] = useState<string>(categories[0]?.id ?? '');
  const [removeAfterConvert, setRemoveAfterConvert] = useState<boolean>(true);

  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const itemDragRef = useRef<{
    type: 'note' | 'image';
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizeRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Track viewport size for accurate minimap rectangle
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({ w: el.clientWidth || 1000, h: el.clientHeight || 620 });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const getViewportCenterWorld = useCallback(() => {
    const worldX = (-pan.x + viewportSize.w / 2) / zoom;
    const worldY = (-pan.y + viewportSize.h / 2) / zoom;
    return {
      x: Math.max(40, Math.min(WORLD_WIDTH - 340, Math.round(worldX - 150))),
      y: Math.max(40, Math.min(WORLD_HEIGHT - 260, Math.round(worldY - 120))),
    };
  }, [pan.x, pan.y, viewportSize.h, viewportSize.w, zoom]);

  const handleImageFiles = useCallback(
    async (files: File[] | Blob[], worldDropPos?: { x: number; y: number }) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;
      setUploadingImage(true);
      try {
        const basePos = worldDropPos ?? getViewportCenterWorld();
        for (let i = 0; i < imageFiles.length; i++) {
          const f = imageFiles[i];
          await onUploadImage(f, {
            posX: basePos.x + i * 32,
            posY: basePos.y + i * 32,
            width: 360,
            height: 250,
            caption: '',
          });
        }
        onNotifyToast('تصویر روی بوم ذخیره شد.');
      } catch {
        onNotifyToast('آپلود تصویر با خطا مواجه شد (فرمت مجاز: PNG/JPG/WEBP/GIF تا ۸ مگابایت).');
      } finally {
        setUploadingImage(false);
      }
    },
    [getViewportCenterWorld, onNotifyToast, onUploadImage]
  );

  // Direct Clipboard Paste (Ctrl + V) for screenshots!
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const blobs: Blob[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) blobs.push(file);
        }
      }
      if (blobs.length > 0) {
        e.preventDefault();
        void handleImageFiles(blobs);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleImageFiles]);

  const clampPan = useCallback(
    (nextX: number, nextY: number, z: number) => {
      const minX = viewportSize.w - WORLD_WIDTH * z - 80;
      const minY = viewportSize.h - WORLD_HEIGHT * z - 80;
      return {
        x: Math.min(80, Math.max(minX, nextX)),
        y: Math.min(80, Math.max(minY, nextY)),
      };
    },
    [viewportSize.h, viewportSize.w]
  );

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
    const centerWorldX = (-pan.x + viewportSize.w / 2) / zoom;
    const centerWorldY = (-pan.y + viewportSize.h / 2) / zoom;
    const nextPanX = viewportSize.w / 2 - centerWorldX * clamped;
    const nextPanY = viewportSize.h / 2 - centerWorldY * clamped;
    setZoom(clamped);
    setPan(clampPan(nextPanX, nextPanY, clamped));
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      applyZoom(zoom + delta);
    } else {
      // Smooth trackpad / mouse-wheel panning
      setPan((prev) => clampPan(prev.x - e.deltaX, prev.y - e.deltaY, zoom));
    }
  };

  const handleCanvasPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.canvasBg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panDragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
    setIsPanning(true);
  };

  const handleCanvasPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pMeta = panDragRef.current;
    if (!pMeta) return;
    const dx = e.clientX - pMeta.startClientX;
    const dy = e.clientY - pMeta.startClientY;
    setPan(clampPan(pMeta.origPanX + dx, pMeta.origPanY + dy, zoom));
  };

  const handleCanvasPointerUp = () => {
    panDragRef.current = null;
    setIsPanning(false);
  };

  const startItemDrag = (
    e: PointerEvent<HTMLDivElement>,
    type: 'note' | 'image',
    id: string,
    origX: number,
    origY: number
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const key = `${type}:${id}`;
    const cur = tempPos[key] ?? { x: origX, y: origY };
    itemDragRef.current = {
      type,
      id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: cur.x,
      origY: cur.y,
    };
    setDraggingKey(key);
  };

  const moveItemDrag = (e: PointerEvent<HTMLDivElement>) => {
    const meta = itemDragRef.current;
    if (!meta) return;
    const dx = (e.clientX - meta.startClientX) / zoom;
    const dy = (e.clientY - meta.startClientY) / zoom;
    const nextX = Math.max(16, Math.min(WORLD_WIDTH - 240, meta.origX + dx));
    const nextY = Math.max(16, Math.min(WORLD_HEIGHT - 160, meta.origY + dy));
    setTempPos((prev) => ({
      ...prev,
      [`${meta.type}:${meta.id}`]: { x: nextX, y: nextY },
    }));
  };

  const endItemDrag = async () => {
    const meta = itemDragRef.current;
    if (!meta) return;
    const key = `${meta.type}:${meta.id}`;
    const finalPos = tempPos[key];
    itemDragRef.current = null;
    setDraggingKey(null);
    if (finalPos) {
      if (meta.type === 'note') {
        await onUpdateNote(meta.id, {
          posX: Math.round(finalPos.x),
          posY: Math.round(finalPos.y),
        });
      } else {
        await onUpdateImage(meta.id, {
          posX: Math.round(finalPos.x),
          posY: Math.round(finalPos.y),
        });
      }
    }
  };

  const startResizeImage = (
    e: PointerEvent<HTMLButtonElement>,
    img: CanvasImage
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const cur = tempSize[img.id] ?? { w: img.width, h: img.height };
    resizeRef.current = {
      id: img.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: cur.w,
      origH: cur.h,
    };
  };

  const moveResizeImage = (e: PointerEvent<HTMLButtonElement>) => {
    const meta = resizeRef.current;
    if (!meta) return;
    const dx = (e.clientX - meta.startClientX) / zoom;
    const dy = (e.clientY - meta.startClientY) / zoom;
    setTempSize((prev) => ({
      ...prev,
      [meta.id]: {
        w: Math.max(180, Math.min(1100, Math.round(meta.origW + dx))),
        h: Math.max(120, Math.min(900, Math.round(meta.origH + dy))),
      },
    }));
  };

  const endResizeImage = async () => {
    const meta = resizeRef.current;
    if (!meta) return;
    const finalSize = tempSize[meta.id];
    resizeRef.current = null;
    if (finalSize) {
      await onUpdateImage(meta.id, { width: finalSize.w, height: finalSize.h });
    }
  };

  const jumpToWorldPoint = (worldX: number, worldY: number) => {
    const nextPanX = viewportSize.w / 2 - worldX * zoom;
    const nextPanY = viewportSize.h / 2 - worldY * zoom;
    setPan(clampPan(nextPanX, nextPanY, zoom));
  };

  const handleDropFiles = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDropHover(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0 || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - pan.x) / zoom - 140;
    const worldY = (e.clientY - rect.top - pan.y) / zoom - 100;
    void handleImageFiles(files, {
      x: Math.max(30, Math.min(WORLD_WIDTH - 360, worldX)),
      y: Math.max(30, Math.min(WORLD_HEIGHT - 260, worldY)),
    });
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      void handleImageFiles(files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddNote = async () => {
    const center = getViewportCenterWorld();
    const jitter = (notes.length % 4) * 26;
    await onCreateNote({
      content: '',
      color: newColor,
      posX: center.x + jitter,
      posY: center.y + jitter,
    });
  };

  const handleAutoArrange = async () => {
    const sortedNotes = [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned));
    const colW = 300;
    const rowH = 240;
    const cols = 4;
    for (let i = 0; i < sortedNotes.length; i++) {
      await onUpdateNote(sortedNotes[i].id, {
        posX: 80 + (i % cols) * colW,
        posY: 80 + Math.floor(i / cols) * rowH,
      });
    }
    const startRowY = 80 + Math.ceil(sortedNotes.length / cols) * rowH + 40;
    for (let j = 0; j < images.length; j++) {
      await onUpdateImage(images[j].id, {
        posX: 80 + (j % 3) * 400,
        posY: startRowY + Math.floor(j / 3) * 320,
      });
    }
    setTempPos({});
    setZoom(0.92);
    setPan({ x: -20, y: -20 });
  };

  const handleConfirmConvert = async () => {
    if (!convertingNote) return;
    await onConvertToTask(
      convertingNote,
      convertDateJ,
      convertCatId || null,
      removeAfterConvert
    );
    setConvertingNote(null);
  };

  // Minimap geometry (scaled to 208px wide)
  const MINI_W = 208;
  const MINI_SCALE = MINI_W / WORLD_WIDTH;
  const MINI_H = Math.round(WORLD_HEIGHT * MINI_SCALE);
  const viewRectX = Math.max(0, (-pan.x / zoom) * MINI_SCALE);
  const viewRectY = Math.max(0, (-pan.y / zoom) * MINI_SCALE);
  const viewRectW = Math.min(MINI_W, (viewportSize.w / zoom) * MINI_SCALE);
  const viewRectH = Math.min(MINI_H, (viewportSize.h / zoom) * MINI_SCALE);

  const handleMinimapJump = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    jumpToWorldPoint(clickX / MINI_SCALE, clickY / MINI_SCALE);
  };

  return (
    <div className="space-y-3.5">
      {/* Canvas Top Toolbar */}
      <div className="theme-surface flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            بوم بزرگ نوت‌بوک و اسکرین‌شات
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            برای جابه‌جایی روی فضای خالی بکشید · اسکرین‌شات را با{' '}
            <kbd className="rounded border border-slate-300 px-1 py-0.5 font-mono text-[10px] dark:border-slate-600">
              Ctrl+V
            </kbd>{' '}
            مستقیم پیست یا رها کنید ({toPersianDigits(notes.length)} نوت ·{' '}
            {toPersianDigits(images.length)} تصویر)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Note Color Swatches */}
          <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3 dark:border-slate-700">
            {(Object.keys(NOTE_PALETTES) as StickyColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewColor(c)}
                title={NOTE_PALETTES[c].label}
                className={`h-4.5 w-4.5 rounded-full border-2 transition-transform ${
                  newColor === c
                    ? 'scale-115 border-slate-900 dark:border-white'
                    : 'border-transparent hover:scale-105'
                }`}
                style={{ backgroundColor: NOTE_PALETTES[c].swatch }}
              />
            ))}
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 px-1.5 py-1 text-xs dark:border-slate-700">
            <button
              type="button"
              onClick={() => applyZoom(zoom - 0.15)}
              title="کوچک‌نمایی"
              className="rounded p-1 text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: -20, y: -20 });
              }}
              title="بازگشت به ۱۰۰٪"
              className="min-w-[44px] px-1 text-center font-semibold tabular-nums text-slate-700 dark:text-slate-200"
            >
              {toPersianDigits(Math.round(zoom * 100))}٪
            </button>
            <button
              type="button"
              onClick={() => applyZoom(zoom + 0.15)}
              title="بزرگ‌نمایی"
              className="rounded p-1 text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMinimap((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showMinimap
                ? 'theme-accent-soft border-transparent'
                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>ذره‌بین / نقشه</span>
          </button>

          <button
            type="button"
            onClick={() => void handleAutoArrange()}
            className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-black/5 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>چیدمان</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            onChange={handleFileInputChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingImage}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-black/5 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>{uploadingImage ? 'در حال آپلود...' : 'افزودن عکس'}</span>
          </button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.04, y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={() => void handleAddNote()}
            className="theme-accent-bg flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>نوت جدید</span>
          </motion.button>
        </div>
      </div>

      {/* Infinite Canvas Viewport */}
      <div
        ref={viewportRef}
        dir="ltr"
        onWheel={handleWheel}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDropHover(true);
        }}
        onDragLeave={() => setIsDropHover(false)}
        onDrop={handleDropFiles}
        className={`theme-surface relative h-[calc(100vh-220px)] min-h-[580px] w-full overflow-hidden rounded-2xl border select-none ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        } ${isDropHover ? 'ring-2 ring-amber-500/80' : ''}`}
      >
        {/* Drop Overlay */}
        {isDropHover && (
          <div
            dir="rtl"
            className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[2px]"
          >
            <div className="theme-surface rounded-xl border px-6 py-4 text-sm font-semibold shadow-xl">
              تصویر یا اسکرین‌شات را اینجا رها کنید تا روی بوم ذخیره شود
            </div>
          </div>
        )}

        {/* Scaled & Translated Virtual World */}
        <div
          data-canvas-bg="true"
          style={{
            width: WORLD_WIDTH,
            height: WORLD_HEIGHT,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: '0 0',
            backgroundImage: 'radial-gradient(var(--canvas-dot) 1.3px, transparent 1.3px)',
            backgroundSize: '28px 28px',
          }}
          className="relative will-change-transform"
        >
          {/* Sticky Notes Layer */}
          {notes.map((note, idx) => {
            const palette = NOTE_PALETTES[note.color] ?? NOTE_PALETTES.amber;
            const key = `note:${note.id}`;
            const pos = tempPos[key] ?? { x: note.posX, y: note.posY };
            const isDragging = draggingKey === key;
            const textVal = editingNotes[note.id] ?? note.content;

            return (
              <div
                key={note.id}
                dir="rtl"
                style={{
                  transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                  zIndex: isDragging ? 45 : note.pinned ? 25 : 12,
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute top-0 left-0 w-68"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 14 }}
                  animate={{ opacity: 1, scale: isDragging ? 1.02 : 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min(idx * 0.045, 0.28),
                    ease: EASE_OUT_EXPO,
                  }}
                  className={`flex flex-col rounded-xl border transition-shadow ${
                    palette.bg
                  } ${palette.border} ${
                    isDragging ? 'shadow-2xl ring-2 ring-amber-500/60' : 'shadow-sm hover:shadow-md'
                  }`}
                >
                <div
                  onPointerDown={(e) => startItemDrag(e, 'note', note.id, note.posX, note.posY)}
                  onPointerMove={moveItemDrag}
                  onPointerUp={() => void endItemDrag()}
                  className="flex cursor-grab items-center justify-between border-b border-black/8 px-3 py-2 active:cursor-grabbing dark:border-white/10"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-300">
                    <GripHorizontal className="h-4 w-4" />
                    {note.pinned && (
                      <span className="theme-accent-text text-[11px] font-semibold">پین‌شده</span>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-0.5"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => void onUpdateNote(note.id, { pinned: !note.pinned })}
                      title={note.pinned ? 'برداشتن پین' : 'پین کردن'}
                      className={`rounded p-1 ${
                        note.pinned
                          ? 'theme-accent-text'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConvertingNote(note)}
                      title="تبدیل به تسک تاریخ‌دار"
                      className="rounded p-1 text-slate-500 hover:bg-black/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10"
                    >
                      <ArrowUpLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteNote(note.id)}
                      title="حذف نوت"
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={textVal}
                  onChange={(e) =>
                    setEditingNotes((prev) => ({ ...prev, [note.id]: e.target.value }))
                  }
                  onBlur={() => {
                    if (textVal !== note.content) {
                      void onUpdateNote(note.id, { content: textVal });
                    }
                  }}
                  placeholder="یادداشت سریع بنویسید..."
                  className="w-full resize-none bg-transparent p-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-400"
                />

                <div className="flex items-center justify-between border-t border-black/8 px-3 py-1.5 dark:border-white/10">
                  <div className="flex items-center gap-1">
                    {(Object.keys(NOTE_PALETTES) as StickyColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => void onUpdateNote(note.id, { color: c })}
                        className={`h-3 w-3 rounded-full ${
                          note.color === c
                            ? 'ring-1 ring-slate-900 ring-offset-1 dark:ring-white'
                            : 'opacity-60 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: NOTE_PALETTES[c].swatch }}
                        title={NOTE_PALETTES[c].label}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConvertingNote(note)}
                    className="theme-accent-text text-[11px] font-medium hover:underline"
                  >
                    تبدیل به تسک
                  </button>
                </div>
                </motion.div>
              </div>
            );
          })}

          {/* Canvas Images & Screenshots Layer */}
          {images.map((img, idx) => {
            const key = `image:${img.id}`;
            const pos = tempPos[key] ?? { x: img.posX, y: img.posY };
            const size = tempSize[img.id] ?? { w: img.width, h: img.height };
            const isDragging = draggingKey === key;
            const captionVal = editingCaptions[img.id] ?? img.caption;

            return (
              <div
                key={img.id}
                dir="rtl"
                style={{
                  transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                  width: size.w,
                  zIndex: isDragging ? 45 : img.pinned ? 24 : 11,
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute top-0 left-0"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 14 }}
                  animate={{ opacity: 1, scale: isDragging ? 1.015 : 1, y: 0 }}
                  transition={{
                    duration: 0.3,
                    delay: Math.min((notes.length + idx) * 0.045, 0.32),
                    ease: EASE_OUT_EXPO,
                  }}
                  className={`theme-surface flex flex-col overflow-hidden rounded-xl border transition-shadow ${
                    isDragging ? 'shadow-2xl ring-2 ring-amber-500/60' : 'shadow-md hover:shadow-lg'
                  }`}
                >
                {/* Drag Header */}
                <div
                  onPointerDown={(e) => startItemDrag(e, 'image', img.id, img.posX, img.posY)}
                  onPointerMove={moveItemDrag}
                  onPointerUp={() => void endItemDrag()}
                  className="flex cursor-grab items-center justify-between border-b border-black/8 px-3 py-1.5 active:cursor-grabbing dark:border-white/10"
                >
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <GripHorizontal className="h-4 w-4" />
                    <span>تصویر</span>
                  </div>
                  <div
                    className="flex items-center gap-1"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxImage(img)}
                      title="بزرگ‌نمایی (Lightbox)"
                      className="rounded p-1 text-slate-500 hover:bg-black/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onUpdateImage(img.id, { pinned: !img.pinned })}
                      title={img.pinned ? 'برداشتن پین' : 'پین کردن'}
                      className={`rounded p-1 ${
                        img.pinned ? 'theme-accent-text' : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteImage(img.id)}
                      title="حذف تصویر"
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Image Body */}
                <div
                  style={{ height: size.h }}
                  onDoubleClick={() => setLightboxImage(img)}
                  className="relative w-full cursor-zoom-in overflow-hidden bg-black/5 dark:bg-black/30"
                >
                  <AuthCanvasImage
                    filename={img.filename}
                    alt={img.caption || 'تصویر روی بوم'}
                    className="h-full w-full object-contain"
                  />
                </div>

                {/* Caption + Resize Handle */}
                <div className="relative flex items-center gap-2 border-t border-black/8 px-3 py-1.5 dark:border-white/10">
                  <input
                    type="text"
                    value={captionVal}
                    onChange={(e) =>
                      setEditingCaptions((prev) => ({ ...prev, [img.id]: e.target.value }))
                    }
                    onBlur={() => {
                      if (captionVal !== img.caption) {
                        void onUpdateImage(img.id, { caption: captionVal });
                      }
                    }}
                    placeholder="کپشن کوتاه برای تصویر..."
                    className="w-full bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-200 dark:placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onPointerDown={(e) => startResizeImage(e, img)}
                    onPointerMove={moveResizeImage}
                    onPointerUp={() => void endResizeImage()}
                    title="تغییر اندازه تصویر"
                    className="cursor-nwse-resize rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                  >
                    <Expand className="h-3.5 w-3.5" />
                  </button>
                </div>
                </motion.div>
              </div>
            );
          })}
        </div>

        {/* Floating Minimap & Quick-Jump Loupe */}
        <AnimatePresence>
          {showMinimap && (
            <motion.div
              dir="rtl"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              onPointerDown={(e) => e.stopPropagation()}
              className="theme-surface absolute bottom-4 left-4 z-40 rounded-xl border p-2.5 shadow-xl backdrop-blur-sm"
            >
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  ذره‌بین و نقشه بوم
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(0.92);
                    setPan({ x: -20, y: -20 });
                  }}
                  title="بازگشت به نقطه شروع"
                  className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>مرکز</span>
                </button>
              </div>

              {/* Scaled 2D Radar */}
              <div
                dir="ltr"
                onPointerDown={handleMinimapJump}
                style={{ width: MINI_W, height: MINI_H }}
                className="relative cursor-crosshair overflow-hidden rounded-lg border border-slate-200/80 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-950/90"
              >
                {notes.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      left: n.posX * MINI_SCALE,
                      top: n.posY * MINI_SCALE,
                      width: Math.max(8, 270 * MINI_SCALE),
                      height: Math.max(6, 190 * MINI_SCALE),
                      backgroundColor: NOTE_PALETTES[n.color]?.swatch ?? '#F59E0B',
                    }}
                    className="absolute rounded-[2px] opacity-85"
                  />
                ))}
                {images.map((im) => (
                  <div
                    key={im.id}
                    style={{
                      left: im.posX * MINI_SCALE,
                      top: im.posY * MINI_SCALE,
                      width: Math.max(10, im.width * MINI_SCALE),
                      height: Math.max(8, im.height * MINI_SCALE),
                    }}
                    className="absolute rounded-[2px] border border-cyan-500 bg-cyan-500/35"
                  />
                ))}

                {/* Current Viewport Frame */}
                <div
                  style={{
                    left: viewRectX,
                    top: viewRectY,
                    width: viewRectW,
                    height: viewRectH,
                    borderColor: 'var(--accent)',
                  }}
                  className="pointer-events-none absolute rounded-sm border-2 bg-white/10"
                />
              </div>

              {/* Quick Jump Chips for Scattered Notes/Images */}
              {(notes.length > 0 || images.length > 0) && (
                <div className="mt-2 flex max-w-[208px] flex-wrap gap-1">
                  {notes.slice(0, 4).map((n, idx) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => jumpToWorldPoint(n.posX + 130, n.posY + 100)}
                      className="max-w-[98px] truncate rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 hover:border-amber-500 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white"
                    >
                      {n.content.trim().slice(0, 14) || `نوت ${toPersianDigits(idx + 1)}`}
                    </button>
                  ))}
                  {images.slice(0, 2).map((im, idx) => (
                    <button
                      key={im.id}
                      type="button"
                      onClick={() => jumpToWorldPoint(im.posX + im.width / 2, im.posY + im.height / 2)}
                      className="max-w-[98px] truncate rounded border border-cyan-500/40 px-1.5 py-0.5 text-[10px] text-cyan-700 hover:border-cyan-500 dark:text-cyan-300"
                    >
                      {im.caption.trim().slice(0, 12) || `عکس ${toPersianDigits(idx + 1)}`}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Lightbox Modal for Full-Size Image Inspection */}
      <AnimatePresence>
        {lightboxImage && (
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm"
          >
            <motion.div
              variants={modalPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="theme-surface relative flex max-h-[90vh] max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-black/10 px-5 py-3 dark:border-white/10">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {lightboxImage.caption || 'پیش‌نمایش بزرگ تصویر'}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-black/5 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-center bg-black/5 p-4 dark:bg-black/40">
                <AuthCanvasImage
                  filename={lightboxImage.filename}
                  alt={lightboxImage.caption || 'تصویر بزرگ'}
                  className="max-h-[76vh] max-w-full rounded-lg object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Convert Sticky Note to Dated Task Modal */}
      <AnimatePresence>
        {convertingNote && (
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              variants={modalPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="theme-surface w-full max-w-md rounded-2xl border p-6 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  تبدیل یادداشت به تسک تاریخ‌دار
                </h3>
                <button
                  type="button"
                  onClick={() => setConvertingNote(null)}
                  className="rounded-md p-1 text-slate-400 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="theme-subtle mb-4 rounded-lg p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {convertingNote.content.trim() || 'یادداشت بدون متن'}
              </p>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                    تاریخ انجام (شمسی)
                  </label>
                  <JalaliDatePicker
                    value={convertDateJ}
                    onChange={(v) => v && setConvertDateJ(v)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                    دسته‌بندی
                  </label>
                  <select
                    value={convertCatId}
                    onChange={(e) => setConvertCatId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">بدون دسته</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={removeAfterConvert}
                    onChange={(e) => setRemoveAfterConvert(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>پس از تبدیل به تسک، نوت از بوم حذف شود</span>
                </label>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConvertingNote(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmConvert()}
                  className="theme-accent-bg rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  تایید و ایجاد تسک
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
