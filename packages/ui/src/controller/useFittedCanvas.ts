import { useCallback, useEffect, useRef } from "react";
import { canvasSize } from "./surface";

/** Paints the whole canvas, in device pixels. */
export type Paint = (context: CanvasRenderingContext2D, width: number, height: number) => void;

/**
 * Keeps a canvas as sharp as the screen: its pixel size follows its size on the page and the
 * device pixel ratio, and `paint` runs again after each resize. Returns the ref to put on the
 * canvas and a `repaint` function.
 */
export function useFittedCanvas(paint: Paint) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const paintRef = useRef(paint);
  useEffect(() => {
    paintRef.current = paint;
  });

  const repaint = useCallback(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (element && context) paintRef.current(context, element.width, element.height);
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const fit = () => {
      const size = canvasSize(element.getBoundingClientRect(), window.devicePixelRatio);
      element.width = size.width;
      element.height = size.height;
      repaint();
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [repaint]);

  return { canvas, repaint };
}
