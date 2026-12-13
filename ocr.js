(() => {
  'use strict';

  const { width, height, hidden, layers } = globalThis.snapRateDigitModel;
  const [inputWeights, inputBias, outputWeights, outputBias] = layers.map(([scale, data]) =>
    Float32Array.from(atob(data), (char) => ((char.charCodeAt(0) + 128) % 256 - 128) * scale)
  );
  const features = new Float32Array(width * height + 1);
  const activations = new Float32Array(hidden);

  function classify(labels, stride, box) {
    let index = 0;
    for (let y = 0; y < height; y++) {
      const top = box.y + Math.floor(y * box.h / height);
      const bottom = box.y + Math.max(top - box.y + 1, Math.round((y + 1) * box.h / height));
      for (let x = 0; x < width; x++) {
        const left = box.x + Math.floor(x * box.w / width);
        const right = box.x + Math.max(left - box.x + 1, Math.round((x + 1) * box.w / width));
        let ink = 0;
        for (let row = top; row < bottom; row++) {
          for (let col = left; col < right; col++) ink += labels[row * stride + col] === box.id;
        }
        features[index++] = ink / ((bottom - top) * (right - left));
      }
    }
    features[index] = Math.min(box.w / box.h, 1.2);

    for (let unit = 0; unit < hidden; unit++) {
      let sum = inputBias[unit];
      const offset = unit * features.length;
      for (let i = 0; i < features.length; i++) sum += features[i] * inputWeights[offset + i];
      activations[unit] = Math.max(0, sum);
    }
    let best = -Infinity;
    let runnerUp = -Infinity;
    let digit = 10;
    for (let unit = 0; unit < outputBias.length; unit++) {
      let score = outputBias[unit];
      for (let i = 0; i < hidden; i++) score += activations[i] * outputWeights[unit * hidden + i];
      if (score > best) {
        runnerUp = best;
        best = score;
        digit = unit;
      } else {
        runnerUp = Math.max(runnerUp, score);
      }
    }
    return { digit, margin: best - runnerUp };
  }

  function histogramThreshold(gray) {
    const histogram = new Uint32Array(256);
    let total = 0;
    for (const value of gray) {
      histogram[value]++;
      total += value;
    }
    let count = 0;
    let sum = 0;
    let threshold = 127;
    let best = 0;
    for (let i = 0; i < 255; i++) {
      count += histogram[i];
      sum += histogram[i] * i;
      if (!count || count === gray.length) continue;
      const difference = sum / count - (total - sum) / (gray.length - count);
      const score = count * (gray.length - count) * difference ** 2;
      if (score > best) {
        best = score;
        threshold = i;
      }
    }
    return threshold;
  }

  function makeMasks(gray, w, h) {
    const dark = new Uint8Array(gray.length);
    const light = new Uint8Array(gray.length);
    const localDark = new Uint8Array(gray.length);
    const localLight = new Uint8Array(gray.length);
    const threshold = histogramThreshold(gray);
    const stride = w + 1;
    const integral = new Int32Array(stride * (h + 1));
    const radius = Math.max(10, Math.min(42, Math.round(Math.min(w, h) / 9)));
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = 0; x < w; x++) {
        const index = y * w + x;
        const value = gray[index];
        sum += value;
        integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + sum;
        dark[index] = value <= threshold;
        light[index] = value > threshold;
      }
    }
    for (let y = 0; y < h; y++) {
      const top = Math.max(0, y - radius);
      const bottom = Math.min(h, y + radius + 1);
      for (let x = 0; x < w; x++) {
        const left = Math.max(0, x - radius);
        const right = Math.min(w, x + radius + 1);
        const sum = integral[bottom * stride + right] - integral[bottom * stride + left]
          - integral[top * stride + right] + integral[top * stride + left];
        const index = y * w + x;
        const mean = sum / ((right - left) * (bottom - top));
        localDark[index] = gray[index] < mean - 9;
        localLight[index] = gray[index] > mean + 9;
      }
    }
    return [dark, light, localDark, localLight];
  }

  function components(mask, w, h) {
    const labels = new Int32Array(mask.length);
    const runs = [null];
    let previousStart = 1;
    function root(run) {
      while (run.parent !== run.id) {
        run.parent = runs[run.parent].parent;
        run = runs[run.parent];
      }
      return run;
    }

    // Link horizontal runs, including diagonal contacts in adjacent rows.
    for (let y = 0; y < h; y++) {
      const currentStart = runs.length;
      const offset = y * w;
      let overlap = previousStart;
      let x = 0;
      while (x < w) {
        if (!mask[offset + x]) {
          x++;
          continue;
        }
        const left = x++;
        while (x < w && mask[offset + x]) x++;
        const right = x - 1;
        const id = runs.length;
        const run = { id, parent: id, y, left, right };
        runs.push(run);
        while (overlap < currentStart && runs[overlap].right < left - 1) overlap++;
        for (let i = overlap; i < currentStart && runs[i].left <= right + 1; i++) {
          const other = root(runs[i]);
          const current = root(run);
          if (other.id < current.id) current.parent = other.id;
          else other.parent = current.id;
        }
      }
      previousStart = currentStart;
    }

    const bounds = [];
    for (let i = 1; i < runs.length; i++) {
      const { left, right, y } = runs[i];
      const { id } = root(runs[i]);
      labels.fill(id, y * w + left, y * w + right + 1);
      const box = bounds[id] ??= { id, x: left, y, right, bottom: y, area: 0 };
      box.x = Math.min(box.x, left);
      box.right = Math.max(box.right, right);
      box.bottom = y;
      box.area += right - left + 1;
    }
    const boxes = bounds.filter((b) =>
      b.area >= 3 && b.x > 0 && b.y > 0 && b.right < w - 1 && b.bottom < h - 1
    );
    for (const box of boxes) {
      box.w = box.right - box.x + 1;
      box.h = box.bottom - box.y + 1;
    }
    return { labels, boxes };
  }

  function isSeparator(box, left, right) {
    const ref = Math.max(left.h, right.h);
    const baseline = (left.bottom + right.bottom) / 2;
    return box.x >= left.right - 1 && box.right <= right.x + 1
      && box.w <= ref * 0.39 && box.h <= ref * 0.53 && box.area >= Math.max(3, ref * 0.07)
      && box.bottom >= baseline - ref * 0.26 && box.y <= baseline + ref * 0.11;
  }

  function glyphContrast(gray, labels, w, h, box, polarity) {
    let ink = 0;
    let samples = 0;
    for (let y = box.y; y <= box.bottom; y++) {
      for (let x = box.x; x <= box.right; x++) {
        const index = y * w + x;
        if (labels[index] !== box.id) continue;
        ink += gray[index];
        samples++;
      }
    }
    const pad = Math.max(3, Math.round(box.h * 0.19));
    const top = Math.max(0, box.y - pad);
    const bottom = Math.min(h - 1, box.bottom + pad);
    let background = 0;
    for (let x = box.x; x <= box.right; x++) background += gray[top * w + x] + gray[bottom * w + x];
    return polarity * (ink / samples - background / (2 * box.w));
  }

  function numbersFromMask(mask, gray, w, h, polarity) {
    const { labels, boxes } = components(mask, w, h);
    const glyphs = boxes.filter((box) =>
      box.h >= 9 && box.w >= 2 && box.w <= box.h * 1.2 && box.area >= box.h * 1.2
    ).sort((a, b) => b.h - a.h).slice(0, 100);
    glyphs.sort((a, b) => a.x - b.x);
    const rightToLeft = [...glyphs].reverse();
    const digits = glyphs.filter((box) => {
      const left = rightToLeft.find((other) => other.right <= box.x + 1 && other.h > box.h * 1.85
        && box.x - other.right <= other.h * 0.55);
      const right = glyphs.find((other) => other.x >= box.right - 1 && other.h > box.h * 1.85
        && other.x - box.right <= other.h * 0.55);
      return !left || !right || !isSeparator(box, left, right);
    });
    for (const box of digits) {
      Object.assign(box, classify(labels, w, box));
      box.contrast = glyphContrast(gray, labels, w, h, box, polarity);
    }

    const groups = [];
    const readable = digits.filter((box) => box.digit !== 10 && box.contrast >= 12);
    for (const [index, box] of readable.entries()) {
      let bestGap = Infinity;
      let fit = null;
      for (const group of groups) {
        const prev = group.at(-1);
        const gap = box.x - prev.right - 1;
        const large = Math.max(box.h, prev.h);
        const small = Math.min(box.h, prev.h);
        if (gap < -small * 0.19 || gap > large * 0.95 || gap >= bestGap) continue;
        if (gap > large * 0.68 && !boxes.some((mark) => isSeparator(mark, prev, box))) {
          const second = readable[index + 1];
          const third = readable[index + 2];
          if (!second || !third || second.x - box.right > large * 0.45
            || third.x - second.right > large * 0.45
            || Math.abs(third.bottom - box.bottom) > large * 0.3) continue;
        }
        if (small < large * 0.38) continue;
        const bottomAligned = Math.abs(box.bottom - prev.bottom) <= large * 0.28;
        const raised = box.h < prev.h * 0.79 && Math.abs(box.y - prev.y) <= large * 0.24;
        if (!bottomAligned && !raised) continue;
        if (digits.some((other) => other.digit === 10 && other.h > small * 0.65
          && other.x > prev.x && other.right < box.right
          && Math.abs(other.bottom - prev.bottom) < large * 0.24)) continue;
        fit = group;
        bestGap = gap;
      }
      if (fit) fit.push(box);
      else groups.push([box]);
    }

    return groups.flatMap((group) => {
      if (group.length > 12) return [];
      const first = group[0];
      const last = group.at(-1);
      const tallest = Math.max(...group.map((box) => box.h));
      const midpointX = (first.x + last.right) / 2;
      const midpointY = (first.y + first.bottom) / 2;
      const margins = group.map((box) => Math.min(box.margin, 5));
      const confidence = margins.reduce((sum, margin) => sum + margin, 0) / group.length;
      const contrast = group.reduce((sum, box) => sum + Math.min(box.contrast, 120), 0) / group.length;
      if (confidence < 0.6 || (group.length === 1 && confidence < 1.5)) return [];

      const separators = [];
      for (let i = 1; i < group.length; i++) {
        const prev = group[i - 1];
        const next = group[i];
        const printed = boxes.some((dot) =>
          dot.id !== prev.id && dot.id !== next.id && isSeparator(dot, prev, next)
        );
        if (printed) separators.push(i);
      }
      const furthestSeparator = separators.at(-1);
      const digitsAfter = group.length - furthestSeparator;
      const cents = group.length >= 3 && group.slice(-2).every((box) => box.h <= tallest * 0.77)
        && group.at(-3).h >= tallest * 0.85;
      const decimal = digitsAfter === 1 || digitsAfter === 2 ? furthestSeparator
        : separators.length === 0 && cents ? group.length - 2 : undefined;
      const digits = group.map((box) => box.digit);
      if (decimal !== undefined) digits.splice(decimal, 0, '.');
      const value = Number(digits.join(''));
      const score = Math.log2(tallest) * 2 + Math.min(group.length, 7) * 0.5
        + confidence * 0.38 + Number(decimal !== undefined) * 0.55 + contrast / 50
        - 4 * Math.abs(midpointY / h - 0.5) - 2.5 * Math.abs(midpointX / w - 0.5);
      return [{ value, score }];
    });
  }

  function recognizePixels(rgba, w, h) {
    if (!w || !h) return { primary: null, candidates: [] };
    const gray = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      gray[i] = (77 * rgba[j] + 150 * rgba[j + 1] + 29 * rgba[j + 2]) >> 8;
    }
    const results = new Map();
    for (const [index, mask] of makeMasks(gray, w, h).entries()) {
      const byValue = new Map();
      for (const { value, score } of numbersFromMask(mask, gray, w, h, index % 2 ? 1 : -1)) {
        byValue.set(value, Math.max(byValue.get(value) ?? -Infinity, score));
      }
      for (const [value, score] of byValue) {
        const previous = results.get(value);
        results.set(value, {
          score: Math.max(previous?.score ?? -Infinity, score),
          votes: (previous?.votes ?? 0) + 1
        });
      }
    }
    const rank = ({ score, votes }) => score + Math.min(votes - 1, 2) * 0.85;
    const candidates = [...results]
      .sort((a, b) => rank(b[1]) - rank(a[1]))
      .slice(0, 4)
      .map(([value]) => value);
    return { primary: candidates[0] ?? null, candidates };
  }

  function recognizeSource(canvas, source, reticle) {
    const w = source.videoWidth || source.naturalWidth;
    const h = source.videoHeight || source.naturalHeight;
    if (!w || !h) return { primary: null, candidates: [] };
    let left = 0;
    let top = 0;
    let right = w;
    let bottom = h;
    if (reticle) {
      // Map the visible reticle through the preview's centered object-fit: cover.
      const video = source.getBoundingClientRect();
      const frame = reticle.getBoundingClientRect();
      const scale = Math.max(video.width / w, video.height / h);
      const offsetX = video.left + (video.width - w * scale) / 2;
      const offsetY = video.top + (video.height - h * scale) / 2;
      if (!scale || !frame.width || !frame.height) return { primary: null, candidates: [] };
      left = Math.max(0, (frame.left - offsetX) / scale);
      top = Math.max(0, (frame.top - offsetY) / scale);
      right = Math.min(w, (frame.right - offsetX) / scale);
      bottom = Math.min(h, (frame.bottom - offsetY) / scale);
    }
    const cropW = right - left;
    const cropH = bottom - top;
    if (cropW <= 0 || cropH <= 0) return { primary: null, candidates: [] };
    const scale = Math.min(1, (reticle ? 560 : 800) / Math.max(cropW, cropH));
    canvas.width = Math.max(1, Math.round(cropW * scale));
    canvas.height = Math.max(1, Math.round(cropH * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, left, top, cropW, cropH, 0, 0, canvas.width, canvas.height);
    return recognizePixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  }

  globalThis.snapRateOcr = { recognizeSource, recognizePixels };
})();
