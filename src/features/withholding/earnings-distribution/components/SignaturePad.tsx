'use client';

import Button from '@/components/ui/Button';
import { Eraser } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface SignaturePadHandle {
  /** 簽名板目前是空的 */
  isEmpty: () => boolean;
  /** 匯出 PNG data URL */
  toDataUrl: () => string;
}

/** 手寫簽名板（原生 canvas＋Pointer Events，支援滑鼠、觸控與手寫筆）。
 *  目前僅盈餘分配的董事簽署使用，故放在 feature 內；若其他流程也要用，再依 DESIGN.md 規範提升為共用元件 */
const SignaturePad = forwardRef<SignaturePadHandle, { heightClassName?: string; onChange?: (empty: boolean) => void }>(
  function SignaturePad({ heightClassName = 'h-40', onChange }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawingRef = useRef(false);
    const [empty, setEmpty] = useState(true);

    // canvas 實際像素需配合顯示大小與裝置像素比，否則線條會糊
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ratio = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * ratio;
      canvas.height = rect.height * ratio;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#3A3830';
    }, []);

    useImperativeHandle(ref, () => ({
      isEmpty: () => empty,
      toDataUrl: () => canvasRef.current?.toDataURL('image/png') ?? '',
    }));

    const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const ctx = e.currentTarget.getContext('2d');
      if (!ctx) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      const { x, y } = point(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
    };

    const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current) return;
      const ctx = e.currentTarget.getContext('2d');
      if (!ctx) return;
      const { x, y } = point(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      if (empty) {
        setEmpty(false);
        onChange?.(false);
      }
    };

    const handleUp = () => {
      drawingRef.current = false;
    };

    const handleClear = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      setEmpty(true);
      onChange?.(true);
    };

    return (
      <div className="flex flex-col gap-2">
        <div className={`relative w-full rounded-lg border-2 border-dashed border-neutral-blue-gray/50 bg-white ${heightClassName}`}>
          <canvas
            ref={canvasRef}
            aria-label="手寫簽名區"
            className="h-full w-full touch-none rounded-lg"
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerLeave={handleUp}
          />
          {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-neutral-mid">在此手寫簽名</span>}
        </div>
        <div>
          <Button size="sm" variant="ghost" icon={Eraser} onClick={handleClear} disabled={empty}>
            清除
          </Button>
        </div>
      </div>
    );
  },
);

export default SignaturePad;
