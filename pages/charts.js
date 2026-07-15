/*
 * SIESP - Graficos em SVG puro (sem dependencias externas).
 * Renderizam offline, seguem o tema neon e sao responsivos.
 */
(function () {
  const PALETTE = ['#9dff35', '#20d6e8', '#ffb020', '#a06bff', '#ff5d73', '#36e65f'];

  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  // Grafico de rosca (donut). segments: [{label, value}]
  function donut(segments, opts) {
    opts = opts || {};
    const size = opts.size || 180;
    const stroke = opts.stroke || 26;
    const r = (size - stroke) / 2;
    const cx = size / 2, cy = size / 2;
    const circ = 2 * Math.PI * r;
    const total = segments.reduce(function (a, s) { return a + s.value; }, 0) || 1;
    let offset = 0;
    const arcs = segments.map(function (s, i) {
      const frac = s.value / total;
      const len = frac * circ;
      const color = s.color || PALETTE[i % PALETTE.length];
      const seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + color +
        '" stroke-width="' + stroke + '" stroke-dasharray="' + len + ' ' + (circ - len) +
        '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' +
        esc(s.label) + ': ' + (opts.fmt ? opts.fmt(s.value) : s.value) + '</title></circle>';
      offset += len;
      return seg;
    }).join('');
    const center = opts.centerLabel
      ? '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" class="chart-center-val">' + esc(opts.centerLabel) + '</text>' +
        (opts.centerSub ? '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" class="chart-center-sub">' + esc(opts.centerSub) + '</text>' : '')
      : '';
    const legend = '<div class="chart-legend">' + segments.map(function (s, i) {
      const color = s.color || PALETTE[i % PALETTE.length];
      return '<span><i style="background:' + color + '"></i>' + esc(s.label) +
        ' <strong>' + (opts.fmt ? opts.fmt(s.value) : s.value) + '</strong></span>';
    }).join('') + '</div>';
    return '<div class="chart-donut-wrap"><svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" class="chart-svg">' +
      arcs + center + '</svg>' + legend + '</div>';
  }

  // Grafico de barras verticais. data: [{label, value}]
  function barsVertical(data, opts) {
    opts = opts || {};
    const w = opts.width || 520, h = opts.height || 200;
    const padB = 28, padT = 14, padL = 4;
    const max = Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1]));
    const n = data.length;
    const gap = 14;
    const bw = (w - padL * 2 - gap * (n - 1)) / n;
    const chartH = h - padB - padT;
    const bars = data.map(function (d, i) {
      const bh = Math.max(2, (d.value / max) * chartH);
      const x = padL + i * (bw + gap);
      const y = padT + (chartH - bh);
      const color = PALETTE[i % PALETTE.length];
      return '<g>' +
        '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + bh + '" rx="5" fill="' + color + '"><title>' + esc(d.label) + ': ' + (opts.fmt ? opts.fmt(d.value) : d.value) + '</title></rect>' +
        '<text x="' + (x + bw / 2) + '" y="' + (y - 5) + '" text-anchor="middle" class="chart-bar-val">' + (opts.short ? opts.short(d.value) : d.value) + '</text>' +
        '<text x="' + (x + bw / 2) + '" y="' + (h - 9) + '" text-anchor="middle" class="chart-axis">' + esc(d.label) + '</text>' +
        '</g>';
    }).join('');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg chart-bars" preserveAspectRatio="xMidYMid meet">' + bars + '</svg>';
  }

  window.SIESP = window.SIESP || {};
  window.SIESP.charts = { donut: donut, barsVertical: barsVertical, palette: PALETTE };
})();
