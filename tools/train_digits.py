"""Train the offline classifier from printed glyphs. Requires NumPy and Pillow."""

import argparse
import base64
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
TRAIN_FONTS = (
    "arial.ttf", "arialbd.ttf", "ariali.ttf", "ARIALNB.TTF", "ariblk.ttf",
    "calibri.ttf", "calibrib.ttf", "cambria.ttc", "consola.ttf", "courbd.ttf",
    "georgia.ttf", "impact.ttf", "segoeui.ttf", "segoeuib.ttf",
    "tahoma.ttf", "times.ttf", "timesbd.ttf", "verdanab.ttf", "bahnschrift.ttf",
)
VALIDATION_FONTS = ("trebuc.ttf", "BOOKOSB.TTF", "comic.ttf", "lucon.ttf")
UNKNOWN = "ABCDEFGHJKLMNPQRTUVWXYZabcdefghijkmnpqrtuvwxyz€$₽¥£%&@#"
WIDTH, HEIGHT, HIDDEN = 14, 20, 64


def load_glyphs(directory, names):
    glyphs = []
    for name in names:
        font = ImageFont.truetype(str(directory / name), 59)
        shapes = {}
        for char in "0123456789" + UNKNOWN:
            image = Image.new("L", (110, 110))
            ImageDraw.Draw(image).text((55, 55), char, font=font, anchor="mm", fill=255)
            shapes[char] = image
        glyphs.append(shapes)
    return glyphs


def sample(shapes, digit, rng):
    char = str(digit) if digit < 10 else rng.choice(list(UNKNOWN))
    image = shapes[char]
    slant = rng.uniform(-0.24, 0.24)
    tilt = rng.uniform(-0.16, 0.16)
    stretch = rng.uniform(0.74, 1.28)
    image = image.transform(
        image.size, Image.Transform.AFFINE,
        (stretch, slant, 55 * (1 - stretch - slant), tilt, 1, -55 * tilt),
        resample=Image.Resampling.BILINEAR,
    )
    weight = rng.random()
    if weight < 0.2:
        image = image.filter(ImageFilter.MaxFilter(3))
    elif weight < 0.34:
        image = image.filter(ImageFilter.MinFilter(3))
    if rng.random() < 0.65:
        size = int(rng.integers(22, 68))
        image = image.resize((size, size), Image.Resampling.BILINEAR)
    image = image.filter(ImageFilter.GaussianBlur(float(rng.uniform(0, 0.9))))
    cutoff = rng.uniform(50, 165)
    binary = image.point(lambda value: 255 if value >= cutoff else 0)
    box = binary.getbbox()
    if box is None:
        return sample(shapes, digit, rng)
    left, top, right, bottom = box
    glyph = np.asarray(binary.crop(box).resize((WIDTH, HEIGHT), Image.Resampling.BOX))
    aspect = min((right - left) / (bottom - top), 1.2)
    return np.append(glyph.ravel() / 255, aspect)


def dataset(fonts, per_font, rng):
    x, y = [], []
    for shapes in fonts:
        for label in range(11):
            for _ in range(per_font * (4 if label == 10 else 1)):
                x.append(sample(shapes, label, rng))
                y.append(label)
    return np.asarray(x, dtype=np.float32), np.asarray(y)


def train(x, y, validation, rng):
    inputs = x.shape[1]
    params = [
        rng.normal(0, np.sqrt(2 / inputs), (inputs, HIDDEN)).astype(np.float32),
        np.zeros(HIDDEN, dtype=np.float32),
        rng.normal(0, np.sqrt(2 / HIDDEN), (HIDDEN, 11)).astype(np.float32),
        np.zeros(11, dtype=np.float32),
    ]
    moments = [np.zeros_like(p) for p in params]
    variances = [np.zeros_like(p) for p in params]
    vx, vy = validation
    best_accuracy = 0
    step = 0
    for epoch in range(36):
        order = rng.permutation(len(y))
        for batch in np.array_split(order, (len(y) + 127) // 128):
            step += 1
            features = x[batch]
            w1, b1, w2, b2 = params
            hidden = np.maximum(0, features @ w1 + b1)
            scores = hidden @ w2 + b2
            errors = np.exp(scores - scores.max(axis=1, keepdims=True))
            errors /= errors.sum(axis=1, keepdims=True)
            errors[np.arange(len(batch)), y[batch]] -= 1
            errors /= len(batch)
            delta = (errors @ w2.T) * (hidden > 0)
            gradients = (features.T @ delta, delta.sum(axis=0), hidden.T @ errors, errors.sum(axis=0))
            for param, moment, var, grad in zip(params, moments, variances, gradients):
                moment *= 0.9
                moment += 0.1 * grad
                var *= 0.999
                var += 0.001 * grad * grad
                rate = 0.002 * np.sqrt(1 - 0.999**step) / (1 - 0.9**step)
                param -= rate * moment / (np.sqrt(var) + 1e-8)
        predicted = (np.maximum(0, vx @ w1 + b1) @ w2 + b2).argmax(axis=1)
        digit_accuracy = (predicted[vy < 10] == vy[vy < 10]).mean()
        unknown_accuracy = (predicted[vy == 10] == 10).mean()
        accuracy = (digit_accuracy + unknown_accuracy) / 2
        if accuracy > best_accuracy:
            best_accuracy = accuracy
            best = [p.copy() for p in params]
            print(f"epoch {epoch + 1}, held-out digits {digit_accuracy:.1%}, other glyphs {unknown_accuracy:.1%}", flush=True)
    return best


def encode(array):
    scale = float(np.abs(array).max()) / 127 or 1
    data = base64.b64encode(np.rint(array / scale).astype(np.int8).tobytes()).decode()
    return f'  [{scale:.10g}, "{data}"]'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fonts", type=Path, default=Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts")
    args = parser.parse_args()
    rng = np.random.default_rng(8143)
    x, y = dataset(load_glyphs(args.fonts, TRAIN_FONTS), 90, rng)
    validation = dataset(load_glyphs(args.fonts, VALIDATION_FONTS), 75, rng)
    weights = train(x, y, validation, rng)
    # Store output units contiguously for inference.
    arrays = [weights[0].T, weights[1], weights[2].T, weights[3]]
    (ROOT / "digit-model.js").write_text(
        "// Generated by tools/train_digits.py.\n"
        f"globalThis.snapRateDigitModel = {{ width: {WIDTH}, height: {HEIGHT}, hidden: {HIDDEN}, layers: [\n"
        + ",\n".join(map(encode, arrays)) + "\n] };\n", encoding="utf-8",
    )


if __name__ == "__main__":
    main()
