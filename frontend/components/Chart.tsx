"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type CandlestickData,
  type UTCTimestamp,
} from "lightweight-charts";

// Self-drawn candles for the OBSCURA-PERP market. The synthetic history is
// deterministic (seeded), and the latest candle's close is driven live by the
// `mark` prop, so dragging the price slider moves the chart. Entry and
// estimated-liquidation price lines overlay the series.
const COUNT = 90;
const HOUR = 3600;

// Deterministic seeded walk around the entry region so the chart is coherent
// with the position's price scale (not real BTC).
function history(base: number): CandlestickData[] {
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const now = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
  const out: CandlestickData[] = [];
  let price = base;
  for (let i = COUNT - 1; i >= 0; i--) {
    const open = price;
    const drift = (rand() - 0.5) * base * 0.03;
    const close = Math.max(base * 0.5, open + drift);
    const high = Math.max(open, close) + rand() * base * 0.01;
    const low = Math.min(open, close) - rand() * base * 0.01;
    out.push({ time: (now - i * HOUR) as UTCTimestamp, open, high, low, close });
    price = close;
  }
  return out;
}

// OBSCURA-PERP candles: seeded history built once, last candle + MARK/ENTRY/LIQ lines follow props.
export default function Chart({ mark, entry, liq }: { mark: number; entry: number; liq: number }) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const baseRef = useRef<CandlestickData | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);

  // Build the chart once.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: "#8a8e78",
        fontFamily: "var(--font-mono), monospace",
      },
      grid: {
        vertLines: { color: "rgba(233,255,58,0.05)" },
        horzLines: { color: "rgba(233,255,58,0.05)" },
      },
      rightPriceScale: { borderColor: "#262a16" },
      timeScale: { borderColor: "#262a16", timeVisible: true },
      crosshair: { vertLine: { color: "#5f634f" }, horzLine: { color: "#5f634f" } },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#b6ff4a",
      downColor: "#ff5a4d",
      borderUpColor: "#b6ff4a",
      borderDownColor: "#ff5a4d",
      wickUpColor: "#6f8f30",
      wickDownColor: "#9c443c",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const data = history(entry || 3000);
    series.setData(data);
    baseRef.current = data[data.length - 1];
    chart.timeScale().fitContent();
    chartRef.current = chart;
    seriesRef.current = series;
    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      linesRef.current = [];
    };
    // history seeds off the initial entry; live updates handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live-update the last candle to the mark, and redraw the overlay lines.
  useEffect(() => {
    const series = seriesRef.current;
    const base = baseRef.current;
    if (!series || !base) return;

    const open = base.open;
    series.update({
      time: base.time,
      open,
      high: Math.max(open, mark),
      low: Math.min(open, mark),
      close: mark,
    });

    linesRef.current.forEach((l) => series.removePriceLine(l));
    linesRef.current = [
      series.createPriceLine({
        price: mark,
        color: "#ffe500",
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: "MARK",
      }),
      series.createPriceLine({
        price: entry,
        color: "#8a8e78",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "ENTRY",
      }),
      series.createPriceLine({
        price: liq,
        color: "#ff5a4d",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "LIQ",
      }),
    ];
  }, [mark, entry, liq]);

  return <div className="tvchart" ref={box} />;
}
