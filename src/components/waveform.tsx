"use client";

import { useEffect, useRef } from "react";

export function Waveform({ values, relative }: { values: number[]; relative: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(width * ratio));
      canvas.height = Math.max(1, Math.floor(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      const min = relative ? -12 : -62;
      const max = relative ? 12 : -16;
      const yFor = (value: number) => {
        const clamped = Math.min(max, Math.max(min, value));
        return height - 6 - ((clamped - min) / (max - min)) * (height - 12);
      };

      context.strokeStyle = "rgba(243, 236, 223, 0.16)";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(0, yFor(relative ? 0 : -32));
      context.lineTo(width, yFor(relative ? 0 : -32));
      context.stroke();

      if (values.length < 2) return;
      context.beginPath();
      context.lineWidth = 1.75;
      context.strokeStyle = "#3DDC9F";
      context.lineJoin = "round";
      context.lineCap = "round";
      values.forEach((value, index) => {
        const x = (index / (values.length - 1)) * width;
        const y = yFor(value);
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [values, relative]);

  return <canvas ref={ref} className="mt-3 h-16 w-full" aria-hidden="true" />;
}
